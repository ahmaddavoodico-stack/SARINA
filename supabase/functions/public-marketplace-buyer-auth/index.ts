import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const allowedOrigin=(value:string|null)=>{
 if(!value)return "";
 try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";
  if(h==="sarina-public-site.vercel.app"||h==="sarina-public-site-sarina6.vercel.app")return value;
  if(h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;
 }catch{} return "";
};
const respond=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const clean=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
const normalizePhone=(v:string)=>v.replace(/[^0-9]/g,"").replace(/^00/,"");
const sha256=async(value:string)=>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");};
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return respond(405,{ok:false,error:"درخواست معتبر نیست."},origin);
 if(!origin)return respond(403,{ok:false,error:"مبدأ درخواست مجاز نیست."});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return respond(400,{ok:false,error:"اطلاعات ارسالی معتبر نیست."},origin);}
 const action=clean(body.action,12),token=clean(body.session_token,160);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return respond(503,{ok:false,error:"سرویس ورود موقتاً در دسترس نیست."},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 if(action==="register"){
  const firstName=clean(body.first_name,80),lastName=clean(body.last_name,80),phone=clean(body.phone,40);
  const code=clean(body.verification_code,120),normalized=normalizePhone(phone);
  if(firstName.length<2||lastName.length<2)return respond(422,{ok:false,error:"نام و نام خانوادگی را کامل وارد کنید."},origin);
  if(normalized.length<7||normalized.length>20)return respond(422,{ok:false,error:"شماره تماس معتبر وارد کنید."},origin);
  if(!code)return respond(422,{ok:false,error:"کد تأیید آزمایشی را وارد کنید."},origin);
  let profile:any=null;
  const {data:existing,error:lookupError}=await admin.from("marketplace_buyer_profiles")
   .select("id,display_name,contact_phone,phone_normalized,identity_status").eq("phone_normalized",normalized).maybeSingle();
  if(lookupError)return respond(503,{ok:false,error:"پرونده خریدار در دسترس نیست."},origin);
  const displayName=firstName+" "+lastName;
  if(existing){
   const {data:updated,error:updateError}=await admin.from("marketplace_buyer_profiles")
    .update({first_name:firstName,last_name:lastName,display_name:displayName,contact_phone:phone,updated_at:new Date().toISOString()})
    .eq("id",existing.id).select("id,first_name,last_name,display_name,contact_phone,identity_status").single();
   if(updateError||!updated)return respond(503,{ok:false,error:"به‌روزرسانی پرونده خریدار انجام نشد."},origin);
   profile=updated;
  }else{
   const {data:created,error:createError}=await admin.from("marketplace_buyer_profiles")
    .insert({first_name:firstName,last_name:lastName,display_name:displayName,contact_phone:phone,phone_normalized:normalized,identity_status:"unverified",preferred_reply_channel:"site"})
    .select("id,first_name,last_name,display_name,contact_phone,identity_status").single();
   if(createError||!created)return respond(503,{ok:false,error:"ساخت پرونده خریدار انجام نشد."},origin);
   profile=created;
  }
  const sessionToken=crypto.randomUUID()+crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
  const tokenHash=await sha256(sessionToken),expiresAt=new Date(Date.now()+30*24*60*60*1000).toISOString();
  const {error:sessionError}=await admin.from("marketplace_buyer_sessions").insert({token_hash:tokenHash,buyer_profile_id:profile.id,expires_at:expiresAt});
  if(sessionError)return respond(503,{ok:false,error:"ایجاد نشست خریدار انجام نشد."},origin);
  return respond(200,{ok:true,session_token:sessionToken,buyer:profile,identity_status:"unverified",test_verification:true},origin);
 }
 if(action==="get"||action==="logout"){
  if(token.length<60||token.length>160)return respond(401,{ok:false,error:"نشست خریدار معتبر نیست."},origin);
  const hash=await sha256(token);
  const {data:session,error:sessionError}=await admin.from("marketplace_buyer_sessions")
   .select("token_hash,buyer_profile_id,expires_at").eq("token_hash",hash).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(sessionError)return respond(503,{ok:false,error:"بررسی نشست خریدار انجام نشد."},origin);
  if(action==="logout"){
   await admin.from("marketplace_buyer_sessions").delete().eq("token_hash",hash);
   return respond(200,{ok:true},origin);
  }
  if(!session)return respond(401,{ok:false,error:"نشست خریدار پایان یافته است."},origin);
  const {data:buyer,error:buyerError}=await admin.from("marketplace_buyer_profiles")
   .select("id,first_name,last_name,display_name,contact_phone,identity_status").eq("id",session.buyer_profile_id).maybeSingle();
  if(buyerError||!buyer)return respond(401,{ok:false,error:"پرونده خریدار پیدا نشد."},origin);
  await admin.from("marketplace_buyer_sessions").update({last_seen_at:new Date().toISOString()}).eq("token_hash",hash);
  return respond(200,{ok:true,buyer,identity_status:"unverified",test_verification:true},origin);
 }
 return respond(422,{ok:false,error:"عملیات ورود معتبر نیست."},origin);
});
