import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const allowedOrigin=(value:string|null)=>{
 if(!value)return "";
 try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";
  if(h==="sarina-two.vercel.app"||h==="sarina-two-sarina6.vercel.app")return value;
  if(h.startsWith("sarina-")&&!h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;
 }catch{} return "";
};
const reply=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const clean=(v:unknown,max=2000)=>typeof v==="string"?v.trim().slice(0,max):"";
const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

async function sendBaleReply(chatId: string, message: string): Promise<void> {
 const token=Deno.env.get("SARINA_BALE_BOT_TOKEN")??"";
 if(!token)throw new Error("BALE_BOT_NOT_CONFIGURED");
 const response=await fetch("https://tapi.bale.ai/bot"+token+"/sendMessage",{
  method:"POST",headers:{"content-type":"application/json"},
  signal:AbortSignal.timeout(10000),
  body:JSON.stringify({chat_id:chatId,text:message.slice(0,3500)})
 });
 let result:Record<string,unknown>={};
 try{result=await response.json();}catch{throw new Error("BALE_INVALID_RESPONSE");}
 if(!response.ok||result.ok!==true)throw new Error("BALE_SEND_FAILED");
}
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 const authorization=req.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer "))return reply(401,{ok:false,code:"AUTH_REQUIRED"},origin);
 let body:Record<string,unknown>;try{body=await req.json();}catch{return reply(400,{ok:false,code:"INVALID_JSON"},origin);}
 const action=clean(body.action,12)||"list",orderId=clean(body.order_id,50),leadId=clean(body.lead_id,50),threadId=clean(body.thread_id,50),message=clean(body.message,2000);
 if(action!=="list"&&action!=="send")return reply(422,{ok:false,code:"INVALID_ACTION"},origin);
 if(action==="send"&&(!message||(!isUuid(orderId)&&!isUuid(leadId))))return reply(422,{ok:false,code:"INVALID_MESSAGE"},origin);
 const url=Deno.env.get("SUPABASE_URL"),publishable=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!publishable||!service)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const caller=createClient(url,publishable,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await caller.auth.getUser();
 if(authError||!auth.user)return reply(401,{ok:false,code:"INVALID_SESSION"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("users").select("id").eq("auth_user_id",auth.user.id).maybeSingle();
 if(profileError||!profile)return reply(403,{ok:false,code:"SARINA_PROFILE_NOT_FOUND"},origin);
 const {data:sellers,error:sellerError}=await admin.from("marketplace_sellers").select("id").eq("owner_user_id",profile.id);
 if(sellerError)return reply(503,{ok:false,code:"SELLER_LOOKUP_FAILED"},origin);
 const sellerIds=(sellers||[]).map((seller:any)=>seller.id);
 if(!sellerIds.length)return reply(200,{ok:true,orders:[],leads:[]},origin);
 if(action==="send"){
  if(leadId){
   const {data:lead,error:leadError}=await admin.from("marketplace_sales_leads")
    .select("id,seller_id,buyer_inbox_thread_id,buyer_profile_id").eq("id",leadId).in("seller_id",sellerIds).maybeSingle();
   if(leadError||!lead?.buyer_profile_id||!lead.buyer_inbox_thread_id||lead.buyer_inbox_thread_id!==threadId)return reply(404,{ok:false,code:"BUYER_INQUIRY_NOT_FOUND"},origin);
   const {data:leadMessage,error:leadMessageError}=await admin.from("marketplace_buyer_inbox_messages").insert({
    thread_id:lead.buyer_inbox_thread_id,source_order_id:null,sender_type:"seller",sender_user_id:profile.id,
    message_text:message,source_type:"site",delivery_status:"site_only"
   }).select("id,thread_id,sender_type,message_text,source_type,delivery_status,created_at").single();
   if(leadMessageError||!leadMessage)return reply(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);
   return reply(200,{ok:true,message:leadMessage,delivery_status:"site_only"},origin);
  }
  const {data:order,error:orderError}=await admin.from("marketplace_orders")
   .select("id,seller_id,buyer_inbox_thread_id,buyer_reply_channel").eq("id",orderId).in("seller_id",sellerIds).not("buyer_inbox_thread_id","is",null).maybeSingle();
  if(orderError||!order||!order.buyer_inbox_thread_id)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
  const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
   thread_id:order.buyer_inbox_thread_id,source_order_id:order.id,sender_type:"seller",sender_user_id:profile.id,
   message_text:message,source_type:"site",delivery_status:"site_only"
  }).select("id,sender_type,message_text,source_type,delivery_status,created_at").single();
  if(createError||!created)return reply(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);

  let deliveryStatus="site_only";
  const channel=String(order.buyer_reply_channel||"site");
  if(channel==="bale"){
   const {data:conversation,error:conversationError}=await admin.from("marketplace_channel_conversations")
    .select("id,external_chat_id").eq("source_order_id",order.id).eq("channel","bale").eq("status","open")
    .order("last_message_at",{ascending:false}).limit(1).maybeSingle();
   if(conversationError)deliveryStatus="failed";
   else if(!conversation)deliveryStatus="not_connected";
   else{
    const {data:queued,error:queueError}=await admin.from("marketplace_channel_outbox").insert({
     channel:"bale",conversation_id:conversation.id,source_order_id:order.id,source_message_id:created.id,
     recipient_external_chat_id:conversation.external_chat_id,message_text:message,idempotency_key:"farmer-reply:"+created.id
    }).select("id").single();
    if(queueError||!queued)deliveryStatus="failed";
    else{
     try{
      await sendBaleReply(conversation.external_chat_id,message);
      await admin.from("marketplace_channel_outbox").update({
       delivery_status:"sent",attempt_count:1,sent_at:new Date().toISOString(),updated_at:new Date().toISOString()
      }).eq("id",queued.id);
      deliveryStatus="sent";
     }catch(error){
      const code=error instanceof Error?error.message:"BALE_SEND_FAILED";
      await admin.from("marketplace_channel_outbox").update({
       delivery_status:"failed",attempt_count:1,last_error_code:code.slice(0,80),updated_at:new Date().toISOString()
      }).eq("id",queued.id);
      deliveryStatus="failed";
     }
    }
   }
  }else if(channel==="telegram"||channel==="whatsapp")deliveryStatus="not_connected";
  const {data:updatedMessage}=await admin.from("marketplace_buyer_inbox_messages")
   .update({delivery_status:deliveryStatus}).eq("id",created.id)
   .select("id,sender_type,message_text,source_type,delivery_status,created_at").single();
  return reply(200,{ok:true,message:updatedMessage||{...created,delivery_status:deliveryStatus},delivery_status:deliveryStatus},origin);
 }

 const {data:orders,error:ordersError}=await admin.from("marketplace_orders")
  .select("id,order_number,status,buyer_user_id,buyer_inbox_thread_id,placed_at,updated_at")
  .in("seller_id",sellerIds).not("buyer_inbox_thread_id","is",null)
  .order("updated_at",{ascending:false}).limit(100);
 if(ordersError)return reply(503,{ok:false,code:"ORDERS_LOAD_FAILED"},origin);
 const orderIds=(orders||[]).map((order:any)=>order.id);
 const {data:messages,error:messagesError}=orderIds.length?await admin.from("marketplace_buyer_inbox_messages")
  .select("id,source_order_id,sender_type,message_text,source_type,delivery_status,created_at")
  .in("source_order_id",orderIds).order("created_at",{ascending:true}).limit(1000):{data:[],error:null};
 if(messagesError)return reply(503,{ok:false,code:"MESSAGES_LOAD_FAILED"},origin);
 const grouped=new Map<string,any[]>();
 for(const item of messages||[]){const key=item.source_order_id;grouped.set(key,[...(grouped.get(key)||[]),item]);}
 const {data:leads,error:leadsError}=await admin.from("marketplace_sales_leads")
  .select("id,seller_id,buyer_profile_id,buyer_inbox_thread_id,buyer_name,stage,need_description,created_at,updated_at")
  .in("seller_id",sellerIds).not("buyer_profile_id","is",null).not("buyer_inbox_thread_id","is",null)
  .order("updated_at",{ascending:false}).limit(100);
 if(leadsError)return reply(503,{ok:false,code:"LEADS_LOAD_FAILED"},origin);
 const threadIds=(leads||[]).map((lead:any)=>lead.buyer_inbox_thread_id).filter(Boolean);
 const {data:leadMessages,error:leadMessagesError}=threadIds.length?await admin.from("marketplace_buyer_inbox_messages")
  .select("id,thread_id,sender_type,message_text,source_type,delivery_status,created_at")
  .in("thread_id",threadIds).order("created_at",{ascending:true}).limit(1000):{data:[],error:null};
 if(leadMessagesError)return reply(503,{ok:false,code:"LEAD_MESSAGES_LOAD_FAILED"},origin);
 const leadGrouped=new Map<string,any[]>();
 for(const item of leadMessages||[]){const key=item.thread_id;leadGrouped.set(key,[...(leadGrouped.get(key)||[]),item]);}
 const buyerIds=[...new Set([...(orders||[]).map((item:any)=>item.buyer_user_id),...(leads||[]).map((item:any)=>item.buyer_profile_id)].filter(Boolean))];
 const {data:buyerProfiles,error:buyerProfilesError}=buyerIds.length?await admin.from("users").select("id,full_name").in("id",buyerIds):{data:[],error:null};
 if(buyerProfilesError)return reply(503,{ok:false,code:"BUYER_PROFILES_LOAD_FAILED"},origin);
 const buyerNames=new Map((buyerProfiles||[]).map((item:any)=>[item.id,item.full_name]));
 const leadRows=(leads||[]).map((lead:any)=>({id:lead.id,buyer_profile_id:lead.buyer_profile_id,buyer_name:lead.buyer_name||buyerNames.get(lead.buyer_profile_id)||"خریدار",thread_id:lead.buyer_inbox_thread_id,is_lead:true,
  order_number:"درخواست خرید",status:lead.stage,updated_at:lead.updated_at||lead.created_at,
  buyer_name:lead.buyer_name,messages:leadGrouped.get(lead.buyer_inbox_thread_id)||[]}));
 return reply(200,{ok:true,orders:(orders||[]).map((order:any)=>({...order,buyer_name:buyerNames.get(order.buyer_user_id)||"خریدار",messages:grouped.get(order.id)||[]})),leads:leadRows},origin);
});