import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import * as WebPush from "npm:@portable/web-push@0.2.0";

const json=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8"}});
const titleFor=(type:string)=>({new_message:"پیام جدید در SARINA",recommendation_created:"توصیه جدید مزرعه",recommendation_updated:"به‌روزرسانی توصیه مزرعه",case_update:"به‌روزرسانی پرونده مزرعه"} as Record<string,string>)[type]||"اعلان جدید SARINA";
const bodyFor=(type:string)=>({new_message:"یک پیام جدید برای شما ارسال شده است.",recommendation_created:"یک توصیه تخصصی تازه برای بررسی آماده است.",recommendation_updated:"وضعیت یکی از توصیه‌های مزرعه شما تغییر کرده است.",case_update:"پرونده شما به‌روزرسانی شده است."} as Record<string,string>)[type]||"یک رویداد جدید در حساب شما ثبت شده است.";

Deno.serve(async(req)=>{
 if(req.method!=="POST")return json({error:"method_not_allowed"},405);
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),url=Deno.env.get("SUPABASE_URL");
 const publicKey=Deno.env.get("VAPID_PUBLIC_KEY"),privateKey=Deno.env.get("VAPID_PRIVATE_KEY"),subject=Deno.env.get("VAPID_SUBJECT")||"mailto:notifications@sarina.app";
 if(!serviceKey||!url)return json({error:"server_not_configured"},503);
 if(req.headers.get("authorization")!=="Bearer "+serviceKey)return json({error:"unauthorized"},401);
 if(!publicKey||!privateKey)return json({error:"push_provider_not_configured"},503);
 let payload:any;try{payload=await req.json();}catch{return json({error:"invalid_json"},400);}
 const record=payload?.record,oldRecord=payload?.old_record,table=String(payload?.table||"");
 if(!["expert_case_notifications","sarina_companion_notifications"].includes(table)||!record?.recipient_user_id||!record?.id)return json({ok:true,ignored:true});
 if(table==="expert_case_notifications"&&payload?.type!=="INSERT")return json({ok:true,ignored:true});
 if(table==="sarina_companion_notifications"){
  if(!["INSERT","UPDATE"].includes(String(payload?.type)))return json({ok:true,ignored:true});
  if(payload.type==="UPDATE"&&oldRecord&&record.read_at===oldRecord.read_at&&record.title===oldRecord.title&&record.message_text===oldRecord.message_text&&JSON.stringify(record.payload)===JSON.stringify(oldRecord.payload))return json({ok:true,ignored:true});
  if(record.read_at)return json({ok:true,ignored:true});
 }
 const eventType=String(table==="expert_case_notifications"?record.event_type:record.notification_type||"");
 if(!["new_message","recommendation_created","recommendation_updated","case_update","order_received","market_research_result","catalog_result"].includes(eventType))return json({ok:true,ignored:true});
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const{data:subscriptions,error:lookupError}=await admin.from("sarina_push_subscriptions").select("id,endpoint,p256dh,auth_key").eq("user_id",record.recipient_user_id).eq("enabled",true);
 if(lookupError)return json({error:"subscription_lookup_failed"},500);
 if(!subscriptions?.length)return json({ok:true,sent:0});
 const title=table==="sarina_companion_notifications"&&typeof record.title==="string"?record.title.slice(0,80):titleFor(eventType);
 const safeBody=eventType==="order_received"?"یک رویداد تازه درباره سفارش شما ثبت شده است.":eventType==="market_research_result"?"نتیجه بررسی بازار شما آماده مشاهده است.":eventType==="catalog_result"?"نتیجه بررسی محصولات شما آماده مشاهده است.":bodyFor(eventType);
 const notice=JSON.stringify({title,body:safeBody,tag:"sarina-"+record.id,url:"/"});
 const results=await Promise.allSettled(subscriptions.map(async(sub:any)=>{
  const result=await WebPush.send({subscription:{endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth_key}},payload:notice,vapid:{subject,publicKey,privateKey},ttl:3600,urgency:"normal"});
  if(result.kind==="gone"){await admin.from("sarina_push_subscriptions").delete().eq("id",sub.id);return "gone";}
  await admin.from("sarina_push_subscriptions").update({last_success_at:new Date().toISOString()}).eq("id",sub.id);
  return "sent";
 }));
 const sent=results.filter(x=>x.status==="fulfilled"&&x.value==="sent").length;
 const gone=results.filter(x=>x.status==="fulfilled"&&x.value==="gone").length;
 return json({ok:true,sent,gone,failed:results.length-sent-gone});
});
