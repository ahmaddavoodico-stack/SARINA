import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders={"content-type":"application/json; charset=utf-8"};
const json=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
const titleFor=(type:string)=>({
 new_message:"پیام جدید در SARINA",
 recommendation_created:"توصیه جدید مزرعه",
 recommendation_updated:"به‌روزرسانی توصیه مزرعه",
 case_update:"به‌روزرسانی پرونده مزرعه"
} as Record<string,string>)[type]||"اعلان جدید SARINA";
const bodyFor=(type:string)=>({
 new_message:"یک پیام جدید برای شما ارسال شده است.",
 recommendation_created:"یک توصیه تخصصی تازه برای بررسی آماده است.",
 recommendation_updated:"وضعیت یکی از توصیه‌های مزرعه شما تغییر کرده است.",
 case_update:"پرونده شما به‌روزرسانی شده است."
} as Record<string,string>)[type]||"یک رویداد جدید در حساب شما ثبت شده است.";

Deno.serve(async(req)=>{
 if(req.method!=="POST")return json({error:"method_not_allowed"},405);
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const url=Deno.env.get("SUPABASE_URL");
 const publicKey=Deno.env.get("VAPID_PUBLIC_KEY");
 const privateKey=Deno.env.get("VAPID_PRIVATE_KEY");
 const subject=Deno.env.get("VAPID_SUBJECT")||"mailto:notifications@sarina.app";
 if(!serviceKey||!url)return json({error:"server_not_configured"},503);
 if(req.headers.get("authorization")!=="Bearer "+serviceKey)return json({error:"unauthorized"},401);
 if(!publicKey||!privateKey)return json({error:"push_provider_not_configured"},503);
 let payload:any;
 try{payload=await req.json();}catch{return json({error:"invalid_json"},400);}
 const record=payload?.record;
 if(payload?.type!=="INSERT"||payload?.table!=="expert_case_notifications"||!record?.recipient_user_id||!record?.id)return json({ok:true,ignored:true});
 const eventType=String(record.event_type||"");
 if(!["new_message","recommendation_created","recommendation_updated","case_update"].includes(eventType))return json({ok:true,ignored:true});
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const{data:subscriptions,error:lookupError}=await admin.from("sarina_push_subscriptions")
  .select("id,endpoint,p256dh,auth_key")
  .eq("user_id",record.recipient_user_id).eq("enabled",true);
 if(lookupError)return json({error:"subscription_lookup_failed"},500);
 if(!subscriptions?.length)return json({ok:true,sent:0});
 try{webpush.setVapidDetails(subject,publicKey,privateKey);}catch{return json({error:"invalid_vapid_configuration"},503);}
 const notice=JSON.stringify({title:titleFor(eventType),body:bodyFor(eventType),tag:"sarina-"+record.id,url:"/"});
 const results=await Promise.allSettled(subscriptions.map(async(sub:any)=>{
  try{
   await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth_key}},notice,{TTL:3600,urgency:"normal"});
   await admin.from("sarina_push_subscriptions").update({last_success_at:new Date().toISOString()}).eq("id",sub.id);
   return "sent";
  }catch(error){
   const status=Number((error as any)?.statusCode||0);
   if(status===404||status===410)await admin.from("sarina_push_subscriptions").delete().eq("id",sub.id);
   throw error;
  }
 }));
 const sent=results.filter(x=>x.status==="fulfilled").length;
 const failed=results.length-sent;
 return json({ok:true,sent,failed,removedExpired:0});
});
