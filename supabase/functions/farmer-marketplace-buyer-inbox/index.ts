import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const allowedOrigin=(value:string|null)=>{if(!value)return "";try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";if(h==="sarina-two.vercel.app"||h==="sarina-two-sarina6.vercel.app")return value;if(h.startsWith("sarina-")&&!h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;}catch{}return "";};
const reply=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const clean=(v:unknown,max=2000)=>typeof v==="string"?v.trim().slice(0,max):"";
const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 const authorization=req.headers.get("Authorization")||"";if(!authorization.startsWith("Bearer "))return reply(401,{ok:false,code:"AUTH_REQUIRED"},origin);
 let body:Record<string,unknown>;try{body=await req.json();}catch{return reply(400,{ok:false,code:"INVALID_JSON"},origin);}
 const action=clean(body.action,12)||"list",orderId=clean(body.order_id,50),message=clean(body.message,2000);
 if(action!=="list"&&action!=="send")return reply(422,{ok:false,code:"INVALID_ACTION"},origin);
 if(action==="send"&&(!isUuid(orderId)||!message))return reply(422,{ok:false,code:"INVALID_MESSAGE"},origin);
 const url=Deno.env.get("SUPABASE_URL"),publishable=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!publishable||!service)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const caller=createClient(url,publishable,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await caller.auth.getUser();if(authError||!auth.user)return reply(401,{ok:false,code:"INVALID_SESSION"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("users").select("id").eq("auth_user_id",auth.user.id).maybeSingle();
 if(profileError||!profile)return reply(403,{ok:false,code:"SARINA_PROFILE_NOT_FOUND"},origin);
 const {data:sellers,error:sellerError}=await admin.from("marketplace_sellers").select("id").eq("owner_user_id",profile.id);
 if(sellerError)return reply(503,{ok:false,code:"SELLER_LOOKUP_FAILED"},origin);
 const sellerIds=(sellers||[]).map((seller:any)=>seller.id);if(!sellerIds.length)return reply(200,{ok:true,orders:[]},origin);
 if(action==="send"){
  const {data:order,error:orderError}=await admin.from("marketplace_orders").select("id,seller_id,buyer_inbox_thread_id").eq("id",orderId).in("seller_id",sellerIds).eq("order_source","public_site").maybeSingle();
  if(orderError||!order||!order.buyer_inbox_thread_id)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
  const {data:created,error:createError}=await admin.from("marketplace_buyer_inbox_messages").insert({thread_id:order.buyer_inbox_thread_id,source_order_id:order.id,sender_type:"seller",sender_user_id:profile.id,message_text:message,source_type:"site",delivery_status:"site_only"}).select("id,sender_type,message_text,source_type,delivery_status,created_at").single();
  if(createError||!created)return reply(503,{ok:false,code:"MESSAGE_SAVE_FAILED"},origin);
  return reply(200,{ok:true,message:created,delivery_status:"site_only"},origin);
 }
 const {data:orders,error:ordersError}=await admin.from("marketplace_orders").select("id,order_number,status,buyer_inbox_thread_id,placed_at,updated_at").in("seller_id",sellerIds).eq("order_source","public_site").not("buyer_inbox_thread_id","is",null).order("updated_at",{ascending:false}).limit(100);
 if(ordersError)return reply(503,{ok:false,code:"ORDERS_LOAD_FAILED"},origin);
 const ids=(orders||[]).map((order:any)=>order.id);
 const {data:messages,error:messagesError}=ids.length?await admin.from("marketplace_buyer_inbox_messages").select("id,source_order_id,sender_type,message_text,source_type,delivery_status,created_at").in("source_order_id",ids).order("created_at",{ascending:true}).limit(1000):{data:[],error:null};
 if(messagesError)return reply(503,{ok:false,code:"MESSAGES_LOAD_FAILED"},origin);
 const grouped=new Map<string,any[]>();for(const item of messages||[])grouped.set(item.source_order_id,[...(grouped.get(item.source_order_id)||[]),item]);
 return reply(200,{ok:true,orders:(orders||[]).map((order:any)=>({...order,messages:grouped.get(order.id)||[]}))},origin);
});