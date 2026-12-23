import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const allowedOrigin=(value:string|null)=>{if(!value)return "";try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";if(h==="sarina-public-site.vercel.app"||h==="sarina-public-site-sarina6.vercel.app")return value;if(h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;}catch{}return "";};
const respond=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store, private","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const clean=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
const normalizePhone=(v:string)=>v.replace(/[^0-9]/g,"").replace(/^00/,"");
const sha256=async(value:string)=>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");};
async function resolveChannelSession(admin:any,token:string){
 if(token.length<40||token.length>160)return {session:null,error:null};
 const hash=await sha256(token);
 const {data:session,error}=await admin.from("marketplace_channel_sessions").select("id,channel,channel_identity_id,sarina_user_id,expires_at,revoked_at").eq("token_hash",hash).maybeSingle();
 if(error)return {session:null,error};
 if(!session||session.revoked_at||new Date(session.expires_at).getTime()<=Date.now())return {session:null,error:null};
 const [{data:user,error:userError},{data:identity,error:identityError}]=await Promise.all([
  admin.from("users").select("id,account_status,full_name").eq("id",session.sarina_user_id).maybeSingle(),
  admin.from("marketplace_channel_identities").select("id,external_user_id,identity_status,display_name").eq("id",session.channel_identity_id).eq("channel",session.channel).maybeSingle()
 ]);
 if(userError||identityError)return {session:null,error:userError||identityError};
 if(!user||user.account_status!=="active"||!identity||identity.identity_status!=="active")return {session:null,error:null};
 return {session:{...session,external_user_id:identity.external_user_id,account_name:user.full_name||"",channel_display_name:identity.display_name||"",token_hash:hash},error:null};
}
async function attachLegacyBuyerSession(admin:any,tokenHash:string,profileId:string,expiresAt:string){
 const {error}=await admin.from("marketplace_buyer_sessions").upsert({token_hash:tokenHash,buyer_profile_id:profileId,expires_at:expiresAt,last_seen_at:new Date().toISOString()},{onConflict:"token_hash"});
 return error;
}
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return respond(405,{ok:false,error:"درخواست معتبر نیست."},origin);
 if(!origin)return respond(403,{ok:false,error:"مبدأ درخواست مجاز نیست."});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return respond(400,{ok:false,error:"اطلاعات ارسالی معتبر نیست."},origin);}
 const action=clean(body.action,24),token=clean(body.session_token,160),channelToken=clean(body.channel_session_token,160);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return respond(503,{ok:false,error:"سرویس ورود موقتاً در دسترس نیست."},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 if(action==="resume_channel"){
  const resolved=await resolveChannelSession(admin,channelToken);
  if(resolved.error)return respond(503,{ok:false,error:"بررسی هویت پیام‌رسان انجام نشد."},origin);
  if(!resolved.session)return respond(401,{ok:false,error:"نشست پیام‌رسان معتبر نیست؛ دوباره وارد مینی‌اپ شوید."},origin);
  const {data:profile,error:profileError}=await admin.from("marketplace_buyer_profiles").select("id,first_name,last_name,display_name,contact_phone,identity_status").eq("sarina_user_id",resolved.session.sarina_user_id).maybeSingle();
  if(profileError)return respond(503,{ok:false,error:"پرونده خریدار در دسترس نیست."},origin);
  if(!profile)return respond(200,{ok:true,profile_required:true,suggested_name:resolved.session.account_name||resolved.session.channel_display_name||""},origin);
  const sessionError=await attachLegacyBuyerSession(admin,resolved.session.token_hash,profile.id,resolved.session.expires_at);
  if(sessionError)return respond(503,{ok:false,error:"اتصال نشست خرید انجام نشد."},origin);
  return respond(200,{ok:true,session_token:channelToken,buyer:profile,identity_status:profile.identity_status},origin);
 }
 if(action==="register"){
  const firstName=clean(body.first_name,80),lastName=clean(body.last_name,80),phone=clean(body.phone,40),normalized=normalizePhone(phone);
  if(firstName.length<2||lastName.length<2)return respond(422,{ok:false,error:"نام و نام خانوادگی را کامل وارد کنید."},origin);
  if(normalized.length<7||normalized.length>20)return respond(422,{ok:false,error:"شماره تماس معتبر وارد کنید."},origin);
  if(channelToken){
   const resolved=await resolveChannelSession(admin,channelToken);
   if(resolved.error)return respond(503,{ok:false,error:"بررسی هویت پیام‌رسان انجام نشد."},origin);
   if(!resolved.session)return respond(401,{ok:false,error:"نشست پیام‌رسان معتبر نیست؛ دوباره مینی‌اپ را باز کنید."},origin);
   const displayName=firstName+" "+lastName;
   const {data:existing,error:lookupError}=await admin.from("marketplace_buyer_profiles").select("id").eq("sarina_user_id",resolved.session.sarina_user_id).maybeSingle();
   if(lookupError)return respond(503,{ok:false,error:"پرونده خریدار در دسترس نیست."},origin);
   let profile:any=null;
   if(existing){
    const {data:updated,error:updateError}=await admin.from("marketplace_buyer_profiles").update({first_name:firstName,last_name:lastName,display_name:displayName,contact_phone:phone,phone_normalized:normalized,preferred_reply_channel:resolved.session.channel,channel_linked_at:new Date().toISOString(),channel_external_user_id:resolved.session.external_user_id,updated_at:new Date().toISOString()}).eq("id",existing.id).select("id,first_name,last_name,display_name,contact_phone,identity_status").single();
    if(updateError||!updated)return respond(updateError?.code==="23505"?409:503,{ok:false,error:updateError?.code==="23505"?"این شماره تماس قبلاً در پرونده خریدار دیگری ثبت شده است.":"به‌روزرسانی پرونده خریدار انجام نشد."},origin);
    profile=updated;
   }else{
    const {data:created,error:createError}=await admin.from("marketplace_buyer_profiles").insert({sarina_user_id:resolved.session.sarina_user_id,first_name:firstName,last_name:lastName,display_name:displayName,contact_phone:phone,phone_normalized:normalized,identity_status:"unverified",preferred_reply_channel:resolved.session.channel,channel_linked_at:new Date().toISOString(),channel_external_user_id:resolved.session.external_user_id}).select("id,first_name,last_name,display_name,contact_phone,identity_status").single();
    if(createError||!created)return respond(createError?.code==="23505"?409:503,{ok:false,error:createError?.code==="23505"?"این شماره تماس قبلاً در پرونده خریدار دیگری ثبت شده است.":"ساخت پرونده خریدار انجام نشد."},origin);
    profile=created;
   }
   const sessionError=await attachLegacyBuyerSession(admin,resolved.session.token_hash,profile.id,resolved.session.expires_at);
   if(sessionError)return respond(503,{ok:false,error:"اتصال نشست خرید انجام نشد."},origin);
   return respond(200,{ok:true,session_token:channelToken,buyer:profile,identity_status:"unverified"},origin);
  }
  // Existing public-site test path; Telegram Mini Apps never use this branch.
  const code=clean(body.verification_code,120),displayName=firstName+" "+lastName;
  if(!code)return respond(422,{ok:false,error:"کد تأیید آزمایشی را وارد کنید."},origin);
  const {data:existing,error:lookupError}=await admin.from("marketplace_buyer_profiles").select("id").eq("phone_normalized",normalized).maybeSingle();
  if(lookupError)return respond(503,{ok:false,error:"پرونده خریدار در دسترس نیست."},origin);
  let profile:any=null;
  if(existing){const {data:updated,error}=await admin.from("marketplace_buyer_profiles").update({first_name:firstName,last_name:lastName,display_name:displayName,contact_phone:phone,updated_at:new Date().toISOString()}).eq("id",existing.id).select("id,first_name,last_name,display_name,contact_phone,identity_status").single();if(error||!updated)return respond(503,{ok:false,error:"به‌روزرسانی پرونده خریدار انجام نشد."},origin);profile=updated;}
  else{const {data:created,error}=await admin.from("marketplace_buyer_profiles").insert({first_name:firstName,last_name:lastName,display_name:displayName,contact_phone:phone,phone_normalized:normalized,identity_status:"unverified",preferred_reply_channel:"site"}).select("id,first_name,last_name,display_name,contact_phone,identity_status").single();if(error||!created)return respond(503,{ok:false,error:"ساخت پرونده خریدار انجام نشد."},origin);profile=created;}
  const sessionToken=crypto.randomUUID()+crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
  const {error:sessionError}=await admin.from("marketplace_buyer_sessions").insert({token_hash:await sha256(sessionToken),buyer_profile_id:profile.id,expires_at:new Date(Date.now()+30*24*60*60*1000).toISOString()});
  if(sessionError)return respond(503,{ok:false,error:"ایجاد نشست خریدار انجام نشد."},origin);
  return respond(200,{ok:true,session_token:sessionToken,buyer:profile,identity_status:"unverified",test_verification:true},origin);
 }
 if(action==="get"||action==="logout"){
  if(token.length<60||token.length>160)return respond(401,{ok:false,error:"نشست خریدار معتبر نیست."},origin);
  const hash=await sha256(token);
  const {data:session,error:sessionError}=await admin.from("marketplace_buyer_sessions").select("token_hash,buyer_profile_id,expires_at").eq("token_hash",hash).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(sessionError)return respond(503,{ok:false,error:"بررسی نشست خریدار انجام نشد."},origin);
  const {data:channelSession,error:channelError}=await admin.from("marketplace_channel_sessions").select("id,expires_at,revoked_at").eq("token_hash",hash).maybeSingle();
  if(channelError)return respond(503,{ok:false,error:"بررسی نشست پیام‌رسان انجام نشد."},origin);
  if(channelSession&&(channelSession.revoked_at||new Date(channelSession.expires_at).getTime()<=Date.now()))return respond(401,{ok:false,error:"نشست خریدار پایان یافته است."},origin);
  if(action==="logout"){await admin.from("marketplace_buyer_sessions").delete().eq("token_hash",hash);if(channelSession)await admin.from("marketplace_channel_sessions").update({revoked_at:new Date().toISOString()}).eq("id",channelSession.id);return respond(200,{ok:true},origin);}
  if(!session)return respond(401,{ok:false,error:"نشست خریدار پایان یافته است."},origin);
  const {data:buyer,error:buyerError}=await admin.from("marketplace_buyer_profiles").select("id,first_name,last_name,display_name,contact_phone,identity_status").eq("id",session.buyer_profile_id).maybeSingle();
  if(buyerError||!buyer)return respond(401,{ok:false,error:"پرونده خریدار پیدا نشد."},origin);
  await admin.from("marketplace_buyer_sessions").update({last_seen_at:new Date().toISOString()}).eq("token_hash",hash);
  return respond(200,{ok:true,buyer,identity_status:buyer.identity_status,test_verification:!channelSession},origin);
 }
 return respond(422,{ok:false,error:"عملیات ورود معتبر نیست."},origin);
});
