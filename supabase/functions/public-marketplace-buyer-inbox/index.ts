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
const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const sha256=async(value:string)=>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");};
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return respond(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return respond(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return respond(400,{ok:false,code:"INVALID_JSON"},origin);}
 const token=clean(body.tracking_token,120),sessionToken=clean(body.buyer_session_token,160),action=clean(body.action,16)||"list";
 const message=clean(body.message,2000),threadId=clean(body.thread_id,50),sellerId=clean(body.seller_id,50),orderId=clean(body.order_id,50),leadId=clean(body.lead_id,50);
 const sourceOrderId=clean(body.source_order_id,50),replyToMessageId=clean(body.reply_to_message_id,50);
 const buyerAction=action==="buyer_list"||action==="buyer_send";
 if(action!=="list"&&action!=="send"&&!buyerAction)return respond(422,{ok:false,code:"INVALID_ACTION"},origin);
 if(buyerAction&&sessionToken.length<60)return respond(401,{ok:false,code:"BUYER_SESSION_REQUIRED"},origin);
 if(!buyerAction&&(token.length<60||token.length>100))return respond(422,{ok:false,code:"INVALID_TRACKING_TOKEN"},origin);
 if((action==="send"||action==="buyer_send")&&(!message||message.length>2000))return respond(422,{ok:false,code:"EMPTY_MESSAGE"},origin);
 if(action==="buyer_send"&&!isUuid(threadId)&&!isUuid(orderId)&&!isUuid(leadId))return respond(422,{ok:false,code:"SELLER_THREAD_REQUIRED"},origin);
 if(replyToMessageId&&!isUuid(replyToMessageId))return respond(422,{ok:false,code:"INVALID_REPLY_TARGET"},origin);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return respond(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 if(buyerAction){
  const sessionHash=await sha256(sessionToken);
  const {data:session,error:sessionError}=await admin.from("marketplace_buyer_sessions")
   .select("buyer_profile_id").eq("token_hash",sessionHash).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(sessionError||!session)return respond(401,{ok:false,code:"BUYER_SESSION_INVALID"},origin);
  const {data:channelSession,error:channelSessionError}=await admin.from("marketplace_channel_sessions")
   .select("id,channel_identity_id,revoked_at,expires_at").eq("token_hash",sessionHash).maybeSingle();
  if(channelSessionError)return respond(503,{ok:false,code:"BUYER_CHANNEL_SESSION_CHECK_FAILED"},origin);
  if(channelSession){
   if(channelSession.revoked_at||new Date(channelSession.expires_at).getTime()<=Date.now())return respond(401,{ok:false,code:"BUYER_CHANNEL_SESSION_INVALID"},origin);
   const {data:channelIdentity,error:channelIdentityError}=await admin.from("marketplace_channel_identities").select("identity_status").eq("id",channelSession.channel_identity_id).maybeSingle();
   if(channelIdentityError||channelIdentity?.identity_status!=="active")return respond(401,{ok:false,code:"BUYER_CHANNEL_IDENTITY_INACTIVE"},origin);
  }
  if(action==="buyer_send"){
   let thread:any=null;
   const sourceOrderCandidate=sourceOrderId||orderId;
   if(isUuid(threadId)&&isUuid(sellerId)){
    const {data,error}=await admin.from("marketplace_buyer_inbox_threads")
     .select("id,seller_id,buyer_profile_id,buyer_channel_identity_id").eq("id",threadId).eq("seller_id",sellerId)
     .eq("buyer_profile_id",session.buyer_profile_id).maybeSingle();
    if(error||!data)return respond(404,{ok:false,code:"BUYER_SELLER_THREAD_NOT_FOUND"},origin);
    thread=data;
   }else if(isUuid(sourceOrderCandidate)){
    const {data,error}=await admin.from("marketplace_orders").select("id,buyer_inbox_thread_id,seller_id")
     .eq("id",sourceOrderCandidate).eq("buyer_profile_id",session.buyer_profile_id).maybeSingle();
    if(error||!data?.buyer_inbox_thread_id||data.buyer_inbox_thread_id!==threadId)return respond(404,{ok:false,code:"BUYER_ORDER_NOT_FOUND"},origin);
    thread={id:data.buyer_inbox_thread_id,seller_id:data.seller_id,buyer_profile_id:session.buyer_profile_id};
   }else if(isUuid(leadId)){
    const {data,error}=await admin.from("marketplace_sales_leads").select("id,buyer_inbox_thread_id,seller_id")
     .eq("id",leadId).eq("buyer_profile_id",session.buyer_profile_id).maybeSingle();
    if(error||!data?.buyer_inbox_thread_id||data.buyer_inbox_thread_id!==threadId)return respond(404,{ok:false,code:"BUYER_INQUIRY_NOT_FOUND"},origin);
    thread={id:data.buyer_inbox_thread_id,seller_id:data.seller_id,buyer_profile_id:session.buyer_profile_id};
   }
   if(!thread)return respond(404,{ok:false,code:"BUYER_SELLER_THREAD_NOT_FOUND"},origin);
   const {data:exportRows,error:exportRowsError}=await admin.from("marketplace_export_inquiries").select("status").eq("buyer_inbox_thread_id",thread.id);
   if(exportRowsError)return respond(503,{ok:false,code:"EXPORT_THREAD_STATUS_FAILED"},origin);
   if((exportRows||[]).length&&(exportRows||[]).some((item:any)=>item.status!=="approved"))return respond(403,{ok:false,code:"EXPORT_FEASIBILITY_NOT_APPROVED"},origin);
   let buyerSourceType="site";
   if(thread.buyer_channel_identity_id){
    const {data:identity}=await admin.from("marketplace_channel_identities").select("channel,identity_status").eq("id",thread.buyer_channel_identity_id).maybeSingle();
    if(identity?.identity_status==="active"&&["telegram","bale","site"].includes(identity.channel))buyerSourceType=identity.channel;
   }
   let sourceOrder:string|null=null;
   if(isUuid(sourceOrderCandidate)){
    const {data:order,error}=await admin.from("marketplace_orders").select("id,buyer_inbox_thread_id")
     .eq("id",sourceOrderCandidate).eq("buyer_profile_id",session.buyer_profile_id).eq("buyer_inbox_thread_id",thread.id).maybeSingle();
    if(error||!order)return respond(404,{ok:false,code:"BUYER_ORDER_NOT_FOUND"},origin);
    sourceOrder=order.id;
   }
   if(replyToMessageId){
    const {data:parent,error:parentError}=await admin.from("marketplace_buyer_inbox_messages")
     .select("id,thread_id").eq("id",replyToMessageId).eq("thread_id",thread.id).maybeSingle();
    if(parentError||!parent)return respond(404,{ok:false,code:"REPLY_TARGET_NOT_FOUND"},origin);
   }
   const since=new Date(Date.now()-60*60*1000).toISOString();
   const {count,error:rateError}=await admin.from("marketplace_buyer_inbox_messages").select("id",{count:"exact",head:true})
    .eq("thread_id",thread.id).eq("sender_type","buyer").gte("created_at",since);
   if(rateError)return respond(503,{ok:false,code:"RATE_CHECK_FAILED"},origin);
   if((count||0)>=30)return respond(429,{ok:false,code:"MESSAGE_RATE_LIMIT"},origin);
   const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
    thread_id:thread.id,source_order_id:sourceOrder,sender_type:"buyer",message_text:message,
    reply_to_message_id:replyToMessageId||null,source_type:buyerSourceType,delivery_status:"site_only"
   }).select("id,thread_id,source_order_id,sender_type,message_text,reply_to_message_id,source_type,delivery_status,created_at").single();
   if(createError||!created)return respond(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);
   return respond(200,{ok:true,message:created},origin);
  }
  const {data:orders,error:ordersError}=await admin.from("marketplace_orders")
   .select("id,order_number,status,buyer_inbox_thread_id,placed_at,updated_at,seller_id,total_amount,currency,subtotal,shipping_amount")
   .eq("buyer_profile_id",session.buyer_profile_id).not("buyer_inbox_thread_id","is",null)
   .order("updated_at",{ascending:false}).limit(100);
  if(ordersError)return respond(503,{ok:false,code:"BUYER_ORDERS_LOAD_FAILED"},origin);
  const orderIds=(orders||[]).map((item:any)=>item.id);
  const {data:leads,error:leadsError}=await admin.from("marketplace_sales_leads")
   .select("id,buyer_inbox_thread_id,stage,created_at,updated_at,need_description,seller_id,buyer_name")
   .eq("buyer_profile_id",session.buyer_profile_id).not("buyer_inbox_thread_id","is",null)
   .order("updated_at",{ascending:false}).limit(100);
  if(leadsError)return respond(503,{ok:false,code:"BUYER_INQUIRIES_LOAD_FAILED"},origin);
  const {data:buyerThreads,error:threadsError}=await admin.from("marketplace_buyer_inbox_threads")
   .select("id,seller_id,buyer_profile_id,last_message_at,status")
   .eq("buyer_profile_id",session.buyer_profile_id).order("last_message_at",{ascending:false}).limit(100);
  if(threadsError)return respond(503,{ok:false,code:"BUYER_THREADS_LOAD_FAILED"},origin);
  const threadIds=[...new Set([...(buyerThreads||[]).map((x:any)=>x.id),...(orders||[]).map((x:any)=>x.buyer_inbox_thread_id),...(leads||[]).map((x:any)=>x.buyer_inbox_thread_id)].filter(Boolean))];
  const sellerIds=[...new Set([...(buyerThreads||[]).map((x:any)=>x.seller_id),...(orders||[]).map((x:any)=>x.seller_id),...(leads||[]).map((x:any)=>x.seller_id)].filter(Boolean))];
  const [sellerResult,messageResult,invoiceResult,itemResult]=await Promise.all([
   sellerIds.length?admin.from("marketplace_sellers").select("id,display_name,contact_phone,city,region").in("id",sellerIds):Promise.resolve({data:[],error:null}),
   threadIds.length?admin.from("marketplace_buyer_inbox_messages").select("id,thread_id,source_order_id,sender_type,message_text,reply_to_message_id,source_type,delivery_status,created_at").in("thread_id",threadIds).order("created_at",{ascending:true}).limit(2000):Promise.resolve({data:[],error:null}),
   orderIds.length?admin.from("marketplace_invoices").select("id,order_id,invoice_number,status,currency,subtotal,tax_amount,tax_status,total_amount,issued_at,created_at,lines_snapshot,packaging_amount,labor_amount,shipping_amount,shipping_status,buyer_confirmed_at,seller_confirmed_at").in("order_id",orderIds):Promise.resolve({data:[],error:null}),
   orderIds.length?admin.from("marketplace_order_items").select("id,order_id,product_id,product_name_snapshot,product_snapshot,quantity,unit_label,unit_price,line_total,packaging_amount,labor_amount").in("order_id",orderIds):Promise.resolve({data:[],error:null})
  ]);
  if(sellerResult.error||messageResult.error||invoiceResult.error||itemResult.error)return respond(503,{ok:false,code:"BUYER_INBOX_DETAILS_LOAD_FAILED"},origin);
  const sellerById=new Map((sellerResult.data||[]).map((x:any)=>[x.id,x]));
  const messagesByThread=new Map<string,any[]>();
  for(const item of messageResult.data||[])messagesByThread.set(item.thread_id,[...(messagesByThread.get(item.thread_id)||[]),item]);
  const invoicesByOrder=new Map<string,any>();
  for(const item of invoiceResult.data||[])invoicesByOrder.set(item.order_id,item);
  const itemsByOrder=new Map<string,any[]>();
  for(const item of itemResult.data||[])itemsByOrder.set(item.order_id,[...(itemsByOrder.get(item.order_id)||[]),item]);
  const threadMap=new Map<string,any>();
  const ensure=(id:string,seller_id:string,base:any={})=>{if(!threadMap.has(id))threadMap.set(id,{id,thread_id:id,seller_id,seller:sellerById.get(seller_id)||null,orders:[],leads:[],messages:messagesByThread.get(id)||[],...base});return threadMap.get(id);};
  for(const thread of buyerThreads||[])ensure(thread.id,thread.seller_id,{status:thread.status,last_message_at:thread.last_message_at});
  for(const order of orders||[])ensure(order.buyer_inbox_thread_id,order.seller_id).orders.push({...order,invoice:invoicesByOrder.get(order.id)||null,items:itemsByOrder.get(order.id)||[]});
  for(const lead of leads||[])ensure(lead.buyer_inbox_thread_id,lead.seller_id).leads.push(lead);
  const threads=Array.from(threadMap.values()).map((thread:any)=>({...thread,
   last_message_at:thread.messages.at(-1)?.created_at||thread.last_message_at||thread.orders[0]?.updated_at||thread.leads[0]?.updated_at||null
  })).sort((a:any,b:any)=>new Date(b.last_message_at||0).getTime()-new Date(a.last_message_at||0).getTime());
  const messagesFor=(threadId:string)=>messagesByThread.get(threadId)||[];
  const legacyOrders=(orders||[]).map((order:any)=>({...order,seller:sellerById.get(order.seller_id)||null,
   invoice:invoicesByOrder.get(order.id)||null,items:itemsByOrder.get(order.id)||[],
   messages:messagesFor(order.buyer_inbox_thread_id).filter((m:any)=>m.source_order_id===order.id)}));
  const legacyLeads=(leads||[]).map((lead:any)=>({...lead,
   messages:messagesFor(lead.buyer_inbox_thread_id).filter((m:any)=>!m.source_order_id)}));
  return respond(200,{ok:true,threads,orders:legacyOrders,leads:legacyLeads},origin);
 }
 const hash=await sha256(token);
 const {data:order,error:orderError}=await admin.from("marketplace_orders").select("id,order_number,status,buyer_inbox_thread_id,updated_at")
  .eq("public_tracking_token_hash",hash).eq("order_source","public_site").maybeSingle();
 if(orderError||!order||!order.buyer_inbox_thread_id)return respond(404,{ok:false,code:"ORDER_OR_INBOX_NOT_FOUND"},origin);
 if(action==="send"){
  if(replyToMessageId){
   const {data:parent,error:parentError}=await admin.from("marketplace_buyer_inbox_messages").select("id")
    .eq("id",replyToMessageId).eq("thread_id",order.buyer_inbox_thread_id).maybeSingle();
   if(parentError||!parent)return respond(404,{ok:false,code:"REPLY_TARGET_NOT_FOUND"},origin);
  }
  const since=new Date(Date.now()-60*60*1000).toISOString();
  const {count,error:rateError}=await admin.from("marketplace_buyer_inbox_messages").select("id",{count:"exact",head:true})
   .eq("thread_id",order.buyer_inbox_thread_id).eq("sender_type","buyer").gte("created_at",since);
  if(rateError)return respond(503,{ok:false,code:"RATE_CHECK_FAILED"},origin);
  if((count||0)>=30)return respond(429,{ok:false,code:"MESSAGE_RATE_LIMIT"},origin);
  const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({
   thread_id:order.buyer_inbox_thread_id,source_order_id:order.id,sender_type:"buyer",message_text:message,
   reply_to_message_id:replyToMessageId||null,source_type:"site",delivery_status:"site_only"
  }).select("id,thread_id,source_order_id,sender_type,message_text,reply_to_message_id,source_type,delivery_status,created_at").single();
  if(createError||!created)return respond(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);
  return respond(200,{ok:true,message:created,delivery_status:"site_only"},origin);
 }
 const {data:messages,error:messagesError}=await admin.from("marketplace_buyer_inbox_messages")
  .select("id,thread_id,source_order_id,sender_type,message_text,reply_to_message_id,source_type,delivery_status,created_at").eq("thread_id",order.buyer_inbox_thread_id)
  .order("created_at",{ascending:true}).limit(500);
 if(messagesError)return respond(503,{ok:false,code:"MESSAGE_LOAD_FAILED"},origin);
 return respond(200,{ok:true,order:{order_number:order.order_number,status:order.status,updated_at:order.updated_at},
  messages:messages||[],reply_channel:"site",external_delivery_enabled:false},origin);
});
