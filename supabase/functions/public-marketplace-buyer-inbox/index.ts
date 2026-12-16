import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
function allowedOrigin(value:string|null):string {
 if(!value)return "";
 try { const u=new URL(value),h=u.hostname.toLowerCase(); if(u.protocol!=="https:")return "";
  if(h==="sarina-public-site.vercel.app"||h==="sarina-public-site-sarina6.vercel.app")return value;
  if(h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;
 } catch {} return "";
}
const respond=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const clean=(v:unknown,max=2000)=>typeof v==="string"?v.trim().slice(0,max):"";
const sha256=async(value:string)=>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");};
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return respond(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return respond(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return respond(400,{ok:false,code:"INVALID_JSON"},origin);}
 const token=clean(body.tracking_token,120),sessionToken=clean(body.buyer_session_token,160),action=clean(body.action,12)||"list";
 const message=clean(body.message,2000),orderId=clean(body.order_id,50),leadId=clean(body.lead_id,50),threadId=clean(body.thread_id,50);
 const buyerAction=action==="buyer_list"||action==="buyer_send";
 if(action!=="list"&&action!=="send"&&!buyerAction)return respond(422,{ok:false,code:"INVALID_ACTION"},origin);
 if(buyerAction&&sessionToken.length<60)return respond(401,{ok:false,code:"BUYER_SESSION_REQUIRED"},origin);
 if(!buyerAction&&(token.length<60||token.length>100))return respond(422,{ok:false,code:"INVALID_TRACKING_TOKEN"},origin);
 if((action==="send"||action==="buyer_send")&&!message)return respond(422,{ok:false,code:"EMPTY_MESSAGE"},origin);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return respond(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 if(buyerAction){
  const sessionHash=await sha256(sessionToken);
  const {data:session,error:sessionError}=await admin.from("marketplace_buyer_sessions")
   .select("buyer_profile_id").eq("token_hash",sessionHash).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(sessionError||!session)return respond(401,{ok:false,code:"BUYER_SESSION_INVALID"},origin);
  if(action==="buyer_send"){
   let targetThreadId="",sourceOrderId:string|null=null;
   if(leadId){
    const {data:lead,error:leadError}=await admin.from("marketplace_sales_leads")
     .select("id,buyer_inbox_thread_id").eq("id",leadId).eq("buyer_profile_id",session.buyer_profile_id).maybeSingle();
    if(leadError||!lead?.buyer_inbox_thread_id||lead.buyer_inbox_thread_id!==threadId)return respond(404,{ok:false,code:"BUYER_INQUIRY_NOT_FOUND"},origin);
    targetThreadId=lead.buyer_inbox_thread_id;
   }else{
    const {data:order,error:orderError}=await admin.from("marketplace_orders")
     .select("id,order_number,buyer_inbox_thread_id").eq("id",orderId).eq("buyer_profile_id",session.buyer_profile_id).maybeSingle();
    if(orderError||!order||!order.buyer_inbox_thread_id)return respond(404,{ok:false,code:"BUYER_ORDER_NOT_FOUND"},origin);
    targetThreadId=order.buyer_inbox_thread_id;sourceOrderId=order.id;
   }
   const since=new Date(Date.now()-60*60*1000).toISOString();
   let rateQuery=admin.from("marketplace_buyer_inbox_messages").select("id",{count:"exact",head:true})
    .eq("thread_id",targetThreadId).eq("sender_type","buyer").gte("created_at",since);
   if(sourceOrderId)rateQuery=rateQuery.eq("source_order_id",sourceOrderId);
   const {count,error:rateError}=await rateQuery;
   if(rateError)return respond(503,{ok:false,code:"RATE_CHECK_FAILED"},origin);
   if((count||0)>=30)return respond(429,{ok:false,code:"MESSAGE_RATE_LIMIT"},origin);
   const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
    thread_id:targetThreadId,source_order_id:sourceOrderId,sender_type:"buyer",message_text:message,
    source_type:"site",delivery_status:"site_only"
   }).select("id,thread_id,sender_type,message_text,source_type,delivery_status,created_at").single();
   if(createError||!created)return respond(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);
   return respond(200,{ok:true,message:created},origin);
  }
  const {data:orders,error:ordersError}=await admin.from("marketplace_orders")
   .select("id,order_number,status,buyer_inbox_thread_id,placed_at,updated_at,seller_id")
   .eq("buyer_profile_id",session.buyer_profile_id).not("buyer_inbox_thread_id","is",null)
   .order("updated_at",{ascending:false}).limit(100);
  if(ordersError)return respond(503,{ok:false,code:"BUYER_ORDERS_LOAD_FAILED"},origin);
  const orderIds=(orders||[]).map((item:any)=>item.id);
  const {data:orderMessages,error:orderMessagesError}=orderIds.length?await admin.from("marketplace_buyer_inbox_messages")
   .select("id,source_order_id,thread_id,sender_type,message_text,source_type,delivery_status,created_at")
   .in("source_order_id",orderIds).order("created_at",{ascending:true}).limit(1000):{data:[],error:null};
  if(orderMessagesError)return respond(503,{ok:false,code:"BUYER_MESSAGES_LOAD_FAILED"},origin);
  const orderGrouped=new Map<string,any[]>();
  for(const item of orderMessages||[]){const key=item.source_order_id;orderGrouped.set(key,[...(orderGrouped.get(key)||[]),item]);}
  const {data:leads,error:leadsError}=await admin.from("marketplace_sales_leads")
   .select("id,buyer_inbox_thread_id,stage,created_at,updated_at,need_description,seller_id")
   .eq("buyer_profile_id",session.buyer_profile_id).not("buyer_inbox_thread_id","is",null)
   .order("updated_at",{ascending:false}).limit(100);
  if(leadsError)return respond(503,{ok:false,code:"BUYER_INQUIRIES_LOAD_FAILED"},origin);
  const leadThreadIds=(leads||[]).map((item:any)=>item.buyer_inbox_thread_id).filter(Boolean);
  const {data:leadMessages,error:leadMessagesError}=leadThreadIds.length?await admin.from("marketplace_buyer_inbox_messages")
   .select("id,thread_id,sender_type,message_text,source_type,delivery_status,created_at")
   .in("thread_id",leadThreadIds).order("created_at",{ascending:true}).limit(1000):{data:[],error:null};
  if(leadMessagesError)return respond(503,{ok:false,code:"BUYER_INQUIRY_MESSAGES_LOAD_FAILED"},origin);
  const leadGrouped=new Map<string,any[]>();
  for(const item of leadMessages||[]){const key=item.thread_id;leadGrouped.set(key,[...(leadGrouped.get(key)||[]),item]);}
  const orderRows=(orders||[]).map((item:any)=>({...item,messages:orderGrouped.get(item.id)||[]}));
  const leadRows=(leads||[]).map((item:any)=>({id:item.id,thread_id:item.buyer_inbox_thread_id,is_lead:true,
   order_number:"درخواست خرید",status:item.stage,updated_at:item.updated_at||item.created_at,
   messages:leadGrouped.get(item.buyer_inbox_thread_id)||[]}));
  return respond(200,{ok:true,orders:[...orderRows,...leadRows]},origin);
 }
 const hash=await sha256(token);
 const {data:order,error:orderError}=await admin.from("marketplace_orders").select("id,order_number,status,buyer_inbox_thread_id,updated_at")
  .eq("public_tracking_token_hash",hash).eq("order_source","public_site").maybeSingle();
 if(orderError||!order||!order.buyer_inbox_thread_id)return respond(404,{ok:false,code:"ORDER_OR_INBOX_NOT_FOUND"},origin);
 if(action==="send"){
  const since=new Date(Date.now()-60*60*1000).toISOString();
  const {count,error:rateError}=await admin.from("marketplace_buyer_inbox_messages").select("id",{count:"exact",head:true})
   .eq("source_order_id",order.id).eq("sender_type","buyer").gte("created_at",since);
  if(rateError)return respond(503,{ok:false,code:"RATE_CHECK_FAILED"},origin);
  if((count||0)>=30)return respond(429,{ok:false,code:"MESSAGE_RATE_LIMIT"},origin);
  const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
   thread_id:order.buyer_inbox_thread_id,source_order_id:order.id,sender_type:"buyer",message_text:message,
   source_type:"site",delivery_status:"site_only"}).select("id,sender_type,message_text,source_type,delivery_status,created_at").single();
  if(createError||!created)return respond(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);
  return respond(200,{ok:true,message:created,delivery_status:"site_only"},origin);
 }
 const {data:messages,error:messagesError}=await admin.from("marketplace_buyer_inbox_messages")
  .select("id,sender_type,message_text,source_type,delivery_status,created_at").eq("source_order_id",order.id)
  .order("created_at",{ascending:true}).limit(100);
 if(messagesError)return respond(503,{ok:false,code:"MESSAGE_LOAD_FAILED"},origin);
 return respond(200,{ok:true,order:{order_number:order.order_number,status:order.status,updated_at:order.updated_at},
  messages:messages||[],reply_channel:"site",external_delivery_enabled:false},origin);
});
