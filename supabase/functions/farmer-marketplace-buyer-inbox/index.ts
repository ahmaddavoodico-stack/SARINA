import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const allowedOrigin=(value:string|null)=>{
 if(!value)return "";
 try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";
  if(h==="sarina-two.vercel.app"||h==="sarina-two-sarina6.vercel.app"||h==="sarina-public-site.vercel.app"||h==="sarina-public-site-sarina6.vercel.app")return value;
  if(h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;
  if(h.startsWith("sarina-")&&!h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;
 }catch{} return "";
};
const reply=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const clean=(v:unknown,max=2000)=>typeof v==="string"?v.trim().slice(0,max):"";
const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
async function sendBaleReply(chatId:string,message:string,unreadCount:number):Promise<void>{
 const token=Deno.env.get("SARINA_BALE_BOT_TOKEN")??"";
 if(!token)throw new Error("BALE_BOT_NOT_CONFIGURED");
 const response=await fetch("https://tapi.bale.ai/bot"+token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},signal:AbortSignal.timeout(10000),body:JSON.stringify({chat_id:chatId,text:message.slice(0,3500),reply_markup:{inline_keyboard:[[{text:unreadCount?"🧾 سوابق خرید ("+unreadCount+")":"🧾 سوابق خرید",callback_data:"service:sellers"}]]}})});
 let result:Record<string,unknown>={};try{result=await response.json();}catch{throw new Error("BALE_INVALID_RESPONSE");}
 if(!response.ok||result.ok!==true)throw new Error("BALE_SEND_FAILED");
}
async function sendTelegramReply(chatId:string,message:string):Promise<void>{
 const token=Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN")??"";
 if(!token)throw new Error("TELEGRAM_BOT_NOT_CONFIGURED");
 const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},
  signal:AbortSignal.timeout(10000),body:JSON.stringify({chat_id:chatId,text:message.slice(0,3500),disable_web_page_preview:true})});
 let result:Record<string,unknown>={};try{result=await response.json();}catch{throw new Error("TELEGRAM_INVALID_RESPONSE");}
 if(!response.ok||result.ok!==true)throw new Error("TELEGRAM_SEND_FAILED");
}
async function sendTelegramVoiceReply(chatId:string,audio:Blob,fileName:string):Promise<void>{
 const token=Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN")??"";
 if(!token)throw new Error("TELEGRAM_BOT_NOT_CONFIGURED");
 const form=new FormData();form.set("chat_id",chatId);form.set("voice",audio,fileName||"sarina-voice.ogg");
 const response=await fetch("https://api.telegram.org/bot"+token+"/sendVoice",{method:"POST",body:form,signal:AbortSignal.timeout(20000)});
 let result:Record<string,unknown>={};try{result=await response.json();}catch{throw new Error("TELEGRAM_INVALID_RESPONSE");}
 if(!response.ok||result.ok!==true)throw new Error("TELEGRAM_VOICE_SEND_FAILED");
}
async function sendBaleVoiceReply(chatId:string,audio:Blob,fileName:string):Promise<void>{
 const token=Deno.env.get("SARINA_BALE_BOT_TOKEN")??"";
 if(!token)throw new Error("BALE_BOT_NOT_CONFIGURED");
 const form=new FormData();form.set("chat_id",chatId);form.set("voice",audio,fileName||"sarina-voice.ogg");
 const response=await fetch("https://tapi.bale.ai/bot"+token+"/sendVoice",{method:"POST",body:form,signal:AbortSignal.timeout(20000)});
 let result:Record<string,unknown>={};try{result=await response.json();}catch{throw new Error("BALE_INVALID_RESPONSE");}
 if(!response.ok||result.ok!==true)throw new Error("BALE_VOICE_SEND_FAILED");
}
async function getBuyerHistoryUnreadCount(admin:any,identityId:string,chatId:string):Promise<number>{
 const {data:identity,error:identityError}=await admin.from("marketplace_channel_identities")
  .select("buyer_history_last_viewed_at").eq("id",identityId).maybeSingle();
 if(identityError||!identity)throw new Error("BUYER_BADGE_STATE_FAILED");
 const lastViewedAt=identity.buyer_history_last_viewed_at||new Date(0).toISOString();
 const {data:threads,error:threadsError}=await admin.from("marketplace_buyer_inbox_threads")
  .select("id").eq("buyer_channel_identity_id",identityId);
 if(threadsError)throw new Error("BUYER_BADGE_THREADS_FAILED");
 const threadIds=(threads||[]).map((row:any)=>row.id).filter(Boolean);
 let unreadMessages=0;
 if(threadIds.length){
  const {count,error}=await admin.from("marketplace_buyer_inbox_messages")
   .select("id",{count:"exact",head:true}).in("thread_id",threadIds).eq("sender_type","seller").is("read_at",null);
  if(error)throw new Error("BUYER_BADGE_MESSAGES_FAILED");
  unreadMessages=count||0;
 }
 const {data:conversations,error:conversationsError}=await admin.from("marketplace_channel_conversations")
  .select("source_order_id").eq("channel","bale").eq("channel_identity_id",identityId)
  .eq("external_chat_id",chatId).not("source_order_id","is",null);
 if(conversationsError)throw new Error("BUYER_BADGE_ORDERS_FAILED");
 const orderIds=[...new Set((conversations||[]).map((row:any)=>row.source_order_id).filter(Boolean))];
 let newOrders=0;
 if(orderIds.length){
  const {count,error}=await admin.from("marketplace_orders").select("id",{count:"exact",head:true})
   .in("id",orderIds).eq("order_source","public_site").gt("placed_at",lastViewedAt);
  if(error)throw new Error("BUYER_BADGE_ORDER_COUNT_FAILED");
  newOrders=count||0;
 }
 return unreadMessages+newOrders;
}
const mediaBucket="marketplace-message-media";
const mediaExtension=(mime:string)=>mime.includes("ogg")?"ogg":mime.includes("mp4")?"m4a":mime.includes("mpeg")?"mp3":mime.includes("wav")?"wav":mime.includes("aac")?"aac":"webm";
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 const authorization=req.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer "))return reply(401,{ok:false,code:"AUTH_REQUIRED"},origin);
 let body:Record<string,unknown>={},voiceFile:File|null=null;
 try{
  if((req.headers.get("content-type")||"").toLowerCase().includes("multipart/form-data")){
   const form=await req.formData();form.forEach((value,key)=>{if(key!=="audio"&&typeof value==="string")body[key]=value;});
   const candidate=form.get("audio");if(candidate instanceof File)voiceFile=candidate;
  }else body=await req.json();
 }catch{return reply(400,{ok:false,code:"INVALID_REQUEST_BODY"},origin);}
 const action=clean(body.action,24)||"list",orderId=clean(body.order_id,50),leadId=clean(body.lead_id,50),inquiryId=clean(body.inquiry_id,50);
 const threadId=clean(body.thread_id,50),message=clean(body.message,2000),replyToMessageId=clean(body.reply_to_message_id,50);
 if(action!=="list"&&action!=="thread"&&action!=="send"&&action!=="specialist_thread"&&action!=="specialist_send")return reply(422,{ok:false,code:"INVALID_ACTION"},origin);
 if((action==="send"&&((!message&&!voiceFile)||!isUuid(threadId)))||(action==="thread"&&!isUuid(threadId))||(action==="specialist_thread"&&!isUuid(inquiryId))||(action==="specialist_send"&&(!message||!isUuid(inquiryId))))return reply(422,{ok:false,code:"INVALID_MESSAGE"},origin);
 if(voiceFile&&(!voiceFile.type.toLowerCase().startsWith("audio/")||voiceFile.size<1||voiceFile.size>20*1024*1024))return reply(422,{ok:false,code:"INVALID_VOICE_FILE"},origin);
 if(replyToMessageId&&!isUuid(replyToMessageId))return reply(422,{ok:false,code:"INVALID_REPLY_TARGET"},origin);
 const url=Deno.env.get("SUPABASE_URL"),publishable=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!publishable||!service)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const caller=createClient(url,publishable,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await caller.auth.getUser();
 if(authError||!auth.user)return reply(401,{ok:false,code:"INVALID_SESSION"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("users").select("id").eq("auth_user_id",auth.user.id).maybeSingle();
 if(profileError||!profile)return reply(403,{ok:false,code:"SARINA_PROFILE_NOT_FOUND"},origin);
   if(action==="specialist_thread"||action==="specialist_send"){
   const {data:expertProfile,error:expertError}=await admin.from("expert_profiles").select("id,verification_status")
    .eq("user_id",profile.id).eq("verification_status","verified").maybeSingle();
   if(expertError||!expertProfile)return reply(403,{ok:false,code:"VERIFIED_EXPORT_SPECIALIST_REQUIRED"},origin);
   const {data:inquiry,error:inquiryError}=await admin.from("marketplace_export_inquiries")
    .select("id,export_case_id,seller_id,buyer_profile_id,buyer_channel_identity_id,buyer_inbox_thread_id,expert_request_id,specialist_profile_id,status,product_id")
    .eq("id",inquiryId).eq("specialist_profile_id",expertProfile.id).maybeSingle();
   if(inquiryError||!inquiry?.expert_request_id)return reply(404,{ok:false,code:"ASSIGNED_EXPORT_INQUIRY_NOT_FOUND"},origin);
   const {data:assignment,error:assignmentError}=await admin.from("expert_request_assignments")
    .select("assignment_status").eq("request_id",inquiry.expert_request_id).eq("expert_profile_id",expertProfile.id).maybeSingle();
   if(assignmentError||assignment?.assignment_status!=="accepted")return reply(403,{ok:false,code:"EXPORT_SPECIALIST_ASSIGNMENT_NOT_ACCEPTED"},origin);
   const {data:thread,error:threadError}=await admin.from("marketplace_buyer_inbox_threads")
    .select("id,seller_id,buyer_profile_id,buyer_channel_identity_id,last_message_at,status")
    .eq("id",inquiry.buyer_inbox_thread_id).eq("seller_id",inquiry.seller_id).maybeSingle();
   if(threadError||!thread)return reply(404,{ok:false,code:"EXPORT_BUYER_THREAD_NOT_FOUND"},origin);
   if(action==="specialist_thread"){
    const [messagesResult,buyerResult]=await Promise.all([
     admin.from("marketplace_buyer_inbox_messages").select("id,thread_id,source_order_id,sender_type,sender_user_id,message_text,reply_to_message_id,source_type,delivery_status,created_at,read_at,message_type,media_storage_path,media_mime_type,media_file_name")
      .eq("thread_id",thread.id).order("created_at",{ascending:true}).limit(300),
     admin.from("marketplace_buyer_profiles").select("id,display_name").eq("id",thread.buyer_profile_id).maybeSingle()
    ]);
    if(messagesResult.error||buyerResult.error)return reply(503,{ok:false,code:"SPECIALIST_THREAD_LOAD_FAILED"},origin);
    const unread=(messagesResult.data||[]).filter((x:any)=>x.sender_type==="buyer"&&!x.read_at).map((x:any)=>x.id);
    if(unread.length){
     const {error:readError}=await admin.from("marketplace_buyer_inbox_messages").update({read_at:new Date().toISOString()})
      .in("id",unread).eq("thread_id",thread.id).eq("sender_type","buyer").is("read_at",null);
     if(readError)return reply(503,{ok:false,code:"SPECIALIST_THREAD_MARK_READ_FAILED"},origin);
    }
    return reply(200,{ok:true,inquiry,thread:{...thread,buyer:buyerResult.data||null,messages:messagesResult.data||[]}},origin);
   }
   if(inquiry.status!=="approved")return reply(403,{ok:false,code:"EXPORT_FEASIBILITY_NOT_APPROVED"},origin);
   if(replyToMessageId){
    const {data:parent,error:parentError}=await admin.from("marketplace_buyer_inbox_messages").select("id")
     .eq("id",replyToMessageId).eq("thread_id",thread.id).maybeSingle();
    if(parentError||!parent)return reply(404,{ok:false,code:"REPLY_TARGET_NOT_FOUND"},origin);
   }
   const since=new Date(Date.now()-60*60*1000).toISOString();
   const {count,error:rateError}=await admin.from("marketplace_buyer_inbox_messages").select("id",{count:"exact",head:true})
    .eq("thread_id",thread.id).eq("sender_type","seller").gte("created_at",since);
   if(rateError)return reply(503,{ok:false,code:"RATE_CHECK_FAILED"},origin);
   if((count||0)>=30)return reply(429,{ok:false,code:"MESSAGE_RATE_LIMIT"},origin);
   let sourceChannel="site",deliveryStatus="site_only",identity:any=null;
   if(thread.buyer_channel_identity_id){
    const {data,error}=await admin.from("marketplace_channel_identities").select("id,external_chat_id,channel,identity_status")
     .eq("id",thread.buyer_channel_identity_id).maybeSingle();
    if(error)deliveryStatus="failed";
    identity=data;
    sourceChannel=identity?.channel||"site";
   }
   const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
    thread_id:thread.id,source_order_id:null,sender_type:"seller",sender_user_id:profile.id,
    message_text:message,reply_to_message_id:replyToMessageId||null,source_type:sourceChannel,
    delivery_status:"queued",message_type:"text"
   }).select("id,thread_id,source_order_id,sender_type,sender_user_id,message_text,reply_to_message_id,source_type,delivery_status,created_at,message_type").single();
   if(createError||!created)return reply(503,{ok:false,code:"SPECIALIST_MESSAGE_SAVE_FAILED"},origin);
   if(identity?.identity_status==="active"&&identity.external_chat_id){
    try{
     if(identity.channel==="telegram")await sendTelegramReply(identity.external_chat_id,message);
     else if(identity.channel==="bale")await sendBaleReply(identity.external_chat_id,message,await getBuyerHistoryUnreadCount(admin,identity.id,identity.external_chat_id));
     else deliveryStatus="site_only";
     if(identity.channel==="telegram"||identity.channel==="bale")deliveryStatus="sent";
    }catch(error){deliveryStatus="failed";console.warn("SPECIALIST_BUYER_MESSAGE_DELIVERY_FAILED",error instanceof Error?error.message:"UNKNOWN");}
   }else if(identity?.channel)deliveryStatus="not_connected";
   const {data:updatedMessage}=await admin.from("marketplace_buyer_inbox_messages")
    .update({delivery_status:deliveryStatus,source_type:sourceChannel}).eq("id",created.id)
    .select("id,thread_id,source_order_id,sender_type,sender_user_id,message_text,reply_to_message_id,source_type,delivery_status,created_at,message_type").single();
   await admin.from("marketplace_export_inquiry_events").insert({
    inquiry_id:inquiry.id,actor_user_id:profile.id,actor_role:"specialist",event_type:"specialist_message_sent",
    payload:{message_id:created.id,delivery_status:deliveryStatus}
   });
   return reply(200,{ok:true,message:updatedMessage||created,delivery_status:deliveryStatus},origin);
  }
const {data:sellers,error:sellerError}=await admin.from("marketplace_sellers").select("id").eq("owner_user_id",profile.id);
 if(sellerError)return reply(503,{ok:false,code:"SELLER_LOOKUP_FAILED"},origin);
 const sellerIds=(sellers||[]).map((seller:any)=>seller.id);
 if(!sellerIds.length)return reply(200,{ok:true,threads:[],orders:[],leads:[]},origin);
 if(action==="thread"){
  const {data:thread,error:threadError}=await admin.from("marketplace_buyer_inbox_threads")
   .select("id,seller_id,buyer_profile_id,last_message_at,status").eq("id",threadId).in("seller_id",sellerIds).maybeSingle();
  if(threadError||!thread)return reply(404,{ok:false,code:"BUYER_SELLER_THREAD_NOT_FOUND"},origin);
  const [ordersResult,leadsResult,messagesResult,profileResult,exportInquiryResult]=await Promise.all([
   admin.from("marketplace_orders").select("id,order_number,status,buyer_inbox_thread_id,placed_at,updated_at,seller_id,total_amount,currency")
    .eq("buyer_inbox_thread_id",thread.id).eq("seller_id",thread.seller_id).order("updated_at",{ascending:false}).limit(100),
   admin.from("marketplace_sales_leads").select("id,seller_id,buyer_profile_id,buyer_inbox_thread_id,buyer_name,stage,need_description,target_quantity,unit_label,created_at,updated_at")
    .eq("buyer_inbox_thread_id",thread.id).eq("seller_id",thread.seller_id).order("updated_at",{ascending:false}).limit(100),
   admin.from("marketplace_buyer_inbox_messages").select("id,thread_id,source_order_id,sender_type,sender_user_id,message_text,reply_to_message_id,source_type,delivery_status,created_at,read_at,message_type,media_storage_path,media_mime_type,media_file_name")
    .eq("thread_id",thread.id).order("created_at",{ascending:false}).limit(300),
   thread.buyer_profile_id?admin.from("marketplace_buyer_profiles").select("id,display_name,contact_phone").eq("id",thread.buyer_profile_id).maybeSingle():Promise.resolve({data:null,error:null}),
   admin.from("marketplace_export_inquiries").select("status").eq("buyer_inbox_thread_id",thread.id).order("created_at",{ascending:false}).limit(10)
  ]);
  if(ordersResult.error||leadsResult.error||messagesResult.error||profileResult.error||exportInquiryResult.error)return reply(503,{ok:false,code:"BUYER_THREAD_DETAILS_LOAD_FAILED"},origin);
  const unreadBuyerMessageIds=(messagesResult.data||[]).filter((item:any)=>item.sender_type==="buyer"&&!item.read_at).map((item:any)=>item.id);
  const readAt=new Date().toISOString();
  if(unreadBuyerMessageIds.length){
   const {error:markReadError}=await admin.from("marketplace_buyer_inbox_messages").update({read_at:readAt})
    .in("id",unreadBuyerMessageIds).eq("thread_id",thread.id).eq("sender_type","buyer").is("read_at",null);
   if(markReadError)return reply(503,{ok:false,code:"BUYER_THREAD_MARK_READ_FAILED"},origin);
  }
  const messages=(messagesResult.data||[]).reverse();
  const hydratedMessages=await Promise.all(messages.map(async(item:any)=>{
   let mediaUrl:string|null=null;
   if(item.media_storage_path){const {data:signed}=await admin.storage.from(mediaBucket).createSignedUrl(item.media_storage_path,3600);mediaUrl=signed?.signedUrl||null;}
   return {...item,read_at:item.read_at||(item.sender_type==="buyer"&&unreadBuyerMessageIds.includes(item.id)?readAt:null),media_url:mediaUrl};
  }));
  const exportStatuses=(exportInquiryResult.data||[]).map((item:any)=>item.status);
  const exportInquiryStatus=exportStatuses.length?(exportStatuses.every((status:string)=>status==="approved")?"approved":exportStatuses.find((status:string)=>status!=="approved")):null;
  return reply(200,{ok:true,thread:{...thread,buyer:profileResult.data||null,orders:ordersResult.data||[],leads:leadsResult.data||[],messages:hydratedMessages,export_inquiry_status:exportInquiryStatus}},origin);
 }
 if(action==="send"){
  const {data:thread,error:threadError}=await admin.from("marketplace_buyer_inbox_threads")
   .select("id,seller_id,buyer_profile_id,buyer_channel_identity_id").eq("id",threadId).in("seller_id",sellerIds).maybeSingle();
  if(threadError||!thread)return reply(404,{ok:false,code:"BUYER_SELLER_THREAD_NOT_FOUND"},origin);
  const {data:exportInquiries,error:exportInquiryError}=await admin.from("marketplace_export_inquiries").select("status").eq("buyer_inbox_thread_id",thread.id);
  if(exportInquiryError)return reply(503,{ok:false,code:"EXPORT_THREAD_STATUS_FAILED"},origin);
  if((exportInquiries||[]).length&&(exportInquiries||[]).some((item:any)=>item.status!=="approved"))return reply(403,{ok:false,code:"EXPORT_FEASIBILITY_NOT_APPROVED"},origin);
  let sourceOrder:string|null=null;
  if(isUuid(orderId)){
   const {data:order,error:orderError}=await admin.from("marketplace_orders").select("id,buyer_inbox_thread_id")
    .eq("id",orderId).eq("seller_id",thread.seller_id).eq("buyer_inbox_thread_id",thread.id).maybeSingle();
   if(orderError||!order)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
   sourceOrder=order.id;
  }else if(isUuid(leadId)){
   const {data:lead,error:leadError}=await admin.from("marketplace_sales_leads").select("id,buyer_inbox_thread_id")
    .eq("id",leadId).eq("seller_id",thread.seller_id).eq("buyer_inbox_thread_id",thread.id).maybeSingle();
   if(leadError||!lead)return reply(404,{ok:false,code:"BUYER_INQUIRY_NOT_FOUND"},origin);
  }
  if(replyToMessageId){
   const {data:parent,error:parentError}=await admin.from("marketplace_buyer_inbox_messages").select("id")
    .eq("id",replyToMessageId).eq("thread_id",thread.id).maybeSingle();
   if(parentError||!parent)return reply(404,{ok:false,code:"REPLY_TARGET_NOT_FOUND"},origin);
  }
  let mediaPath:string|null=null;
  if(voiceFile){
   const ext=mediaExtension(voiceFile.type.toLowerCase()),path=thread.id+"/"+crypto.randomUUID()+"."+ext;
   const {error:uploadError}=await admin.storage.from(mediaBucket).upload(path,voiceFile,{contentType:voiceFile.type,upsert:false});
   if(uploadError)return reply(503,{ok:false,code:"VOICE_UPLOAD_FAILED"},origin);
   mediaPath=path;
  }
  const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
   thread_id:thread.id,source_order_id:sourceOrder,sender_type:"seller",sender_user_id:profile.id,
   message_text:voiceFile?"پیام صوتی":message,reply_to_message_id:replyToMessageId||null,
   source_type:"site",delivery_status:"site_only",message_type:voiceFile?"voice":"text",
   media_storage_path:mediaPath,media_mime_type:voiceFile?.type||null,media_file_name:voiceFile?.name||null
  }).select("id,thread_id,source_order_id,sender_type,message_text,reply_to_message_id,source_type,delivery_status,created_at,message_type,media_storage_path,media_mime_type,media_file_name").single();
  if(createError||!created){if(mediaPath)await admin.storage.from(mediaBucket).remove([mediaPath]);return reply(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);}
  let deliveryStatus="site_only",sourceChannel="site";
  if(thread.buyer_channel_identity_id){
   const {data:identity,error:identityError}=await admin.from("marketplace_channel_identities")
    .select("id,external_chat_id,channel,identity_status").eq("id",thread.buyer_channel_identity_id).maybeSingle();
   sourceChannel=identity?.channel||"site";
   if(identityError)deliveryStatus="failed";
   else if(identity?.channel==="bale"&&identity.identity_status==="active"){
    try{
     if(voiceFile&&mediaPath){
      const {data:audio,error:downloadError}=await admin.storage.from(mediaBucket).download(mediaPath);
      if(downloadError||!audio)throw new Error("VOICE_MEDIA_NOT_FOUND");
      await sendBaleVoiceReply(identity.external_chat_id,audio,created.media_file_name||("sarina-voice."+mediaExtension(voiceFile.type)));
      await sendBaleReply(identity.external_chat_id,"پیام صوتی جدید از کشاورز دریافت کردی.",await getBuyerHistoryUnreadCount(admin,identity.id,identity.external_chat_id));
     }else await sendBaleReply(identity.external_chat_id,message,await getBuyerHistoryUnreadCount(admin,identity.id,identity.external_chat_id));
     deliveryStatus="sent";
    }catch(error){deliveryStatus="failed";console.warn("FARMER_BALE_MESSAGE_DELIVERY_FAILED",error instanceof Error?error.message:"UNKNOWN");}
   }else if(identity?.channel==="telegram"&&identity.identity_status==="active"){
    try{
     if(voiceFile&&mediaPath){
      const {data:audio,error:downloadError}=await admin.storage.from(mediaBucket).download(mediaPath);
      if(downloadError||!audio)throw new Error("VOICE_MEDIA_NOT_FOUND");
      await sendTelegramVoiceReply(identity.external_chat_id,audio,created.media_file_name||("sarina-voice."+mediaExtension(voiceFile.type)));
     }else await sendTelegramReply(identity.external_chat_id,message);
     deliveryStatus="sent";
    }catch(error){deliveryStatus="failed";console.warn("FARMER_TELEGRAM_MESSAGE_DELIVERY_FAILED",error instanceof Error?error.message:"UNKNOWN");}
   }else deliveryStatus="not_connected";
  }else{
   const {data:ordersForThread}=await admin.from("marketplace_orders").select("buyer_reply_channel")
    .eq("buyer_inbox_thread_id",thread.id).eq("seller_id",thread.seller_id).order("updated_at",{ascending:false}).limit(1);
   if(["telegram","whatsapp"].includes(String(ordersForThread?.[0]?.buyer_reply_channel||"")))deliveryStatus="not_connected";
  }
  const {data:updatedMessage}=await admin.from("marketplace_buyer_inbox_messages").update({delivery_status:deliveryStatus,source_type:sourceChannel})
   .eq("id",created.id).select("id,thread_id,source_order_id,sender_type,message_text,reply_to_message_id,source_type,delivery_status,created_at,message_type,media_storage_path,media_mime_type,media_file_name").single();
  let mediaUrl:string|null=null;
  if(mediaPath){const {data:signed}=await admin.storage.from(mediaBucket).createSignedUrl(mediaPath,3600);mediaUrl=signed?.signedUrl||null;}
  return reply(200,{ok:true,message:{...(updatedMessage||created),media_url:mediaUrl},delivery_status:deliveryStatus},origin);
 }
 const [ordersResult,leadsResult,threadsResult]=await Promise.all([
  admin.from("marketplace_orders").select("id,order_number,status,buyer_inbox_thread_id,placed_at,updated_at,seller_id,total_amount,currency").in("seller_id",sellerIds).not("buyer_inbox_thread_id","is",null).order("updated_at",{ascending:false}).limit(200),
  admin.from("marketplace_sales_leads").select("id,seller_id,buyer_profile_id,buyer_inbox_thread_id,buyer_name,stage,need_description,target_quantity,unit_label,created_at,updated_at").in("seller_id",sellerIds).not("buyer_profile_id","is",null).not("buyer_inbox_thread_id","is",null).order("updated_at",{ascending:false}).limit(200),
  admin.from("marketplace_buyer_inbox_threads").select("id,seller_id,buyer_profile_id,last_message_at,status").in("seller_id",sellerIds).order("last_message_at",{ascending:false}).limit(200)
 ]);
 if(ordersResult.error||leadsResult.error||threadsResult.error)return reply(503,{ok:false,code:"BUYER_INBOX_LOAD_FAILED"},origin);
 const threads=threadsResult.data||[],threadIds=threads.map((x:any)=>x.id);
 const profileIds=[...new Set(threads.map((x:any)=>x.buyer_profile_id).filter(Boolean))];
 const [unreadResult,profilesResult]=await Promise.all([
  threadIds.length?admin.from("marketplace_buyer_inbox_messages").select("thread_id").in("thread_id",threadIds).eq("sender_type","buyer").is("read_at",null):Promise.resolve({data:[],error:null}),
  profileIds.length?admin.from("marketplace_buyer_profiles").select("id,display_name,contact_phone").in("id",profileIds):Promise.resolve({data:[],error:null})
 ]);
 if(unreadResult.error||profilesResult.error)return reply(503,{ok:false,code:"BUYER_THREAD_SUMMARY_LOAD_FAILED"},origin);
 const unreadByThread=new Map<string,number>();
 for(const item of unreadResult.data||[])unreadByThread.set(item.thread_id,(unreadByThread.get(item.thread_id)||0)+1);
 const profileById=new Map((profilesResult.data||[]).map((x:any)=>[x.id,x]));
 const ordersByThread=new Map<string,any[]>(),leadsByThread=new Map<string,any[]>();
 for(const item of ordersResult.data||[])ordersByThread.set(item.buyer_inbox_thread_id,[...(ordersByThread.get(item.buyer_inbox_thread_id)||[]),item]);
 for(const item of leadsResult.data||[])leadsByThread.set(item.buyer_inbox_thread_id,[...(leadsByThread.get(item.buyer_inbox_thread_id)||[]),item]);
 const rows=threads.map((thread:any)=>({...thread,buyer:profileById.get(thread.buyer_profile_id)||null,
  orders:ordersByThread.get(thread.id)||[],leads:leadsByThread.get(thread.id)||[],unread_count:unreadByThread.get(thread.id)||0}));
 const legacyOrders=(ordersResult.data||[]).map((order:any)=>({...order,messages:[]}));
 const legacyLeads=(leadsResult.data||[]).map((lead:any)=>({...lead,messages:[]}));
 return reply(200,{ok:true,threads:rows,orders:legacyOrders,leads:legacyLeads},origin);
});
