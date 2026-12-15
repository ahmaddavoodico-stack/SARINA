import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

function allowedOrigin(value:string|null):string{
 if(!value)return "";
 try{
  const u=new URL(value),h=u.hostname.toLowerCase();
  if(u.protocol!=="https:")return "";
  if(h==="sarina-public-site.vercel.app"||h==="sarina-public-site-sarina6.vercel.app")return value;
  if(h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app"))return value;
 }catch{}
 return "";
}
const reply=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"
}});
const sha256=async(value:string)=>{
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");
};

Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{
  "Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"
 }});
 if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 let body:Record<string,unknown>;
 try{body=await req.json();}catch{return reply(400,{ok:false,code:"INVALID_JSON"},origin);}
 const token=typeof body.tracking_token==="string"?body.tracking_token.trim():"";
 if(token.length<60||token.length>100)return reply(422,{ok:false,code:"INVALID_TRACKING_TOKEN"},origin);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const hash=await sha256(token);
 const {data:order,error}=await admin.from("marketplace_orders")
  .select("id,order_number,seller_id,status,stock_reserved_at")
  .eq("public_tracking_token_hash",hash).eq("order_source","public_site").maybeSingle();
 if(error||!order)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
 const cancellable=["awaiting_invoice_confirmation","pending_seller_confirmation","awaiting_payment"];
 if(!cancellable.includes(order.status))return reply(409,{ok:false,code:"ORDER_NOT_CANCELLABLE",status:order.status},origin);
 const {data:changed,error:cancelError}=await admin.from("marketplace_orders")
  .update({status:"cancelled",fulfillment_status:"not_arranged",seller_note:"خریدار سفارش را لغو کرد."})
  .eq("id",order.id).eq("status",order.status).select("id,status").maybeSingle();
 if(cancelError)return reply(503,{ok:false,code:"ORDER_CANCELLATION_FAILED"},origin);
 if(!changed)return reply(409,{ok:false,code:"ORDER_ALREADY_PROCESSED"},origin);
 const {data:seller}=await admin.from("marketplace_sellers").select("owner_user_id").eq("id",order.seller_id).maybeSingle();
 if(seller?.owner_user_id){
  await admin.from("sarina_companion_notifications").update({
   title:"سفارش توسط خریدار لغو شد",
   message_text:"خریدار سفارش "+order.order_number+" را لغو کرد. در صورت وجود رزرو، مقدار آن به موجودی قابل‌عرضه بازگشت.",
   payload:{order_id:order.id,order_number:order.order_number,status:"cancelled",buyer_response:"cancelled"}
  }).eq("source_order_id",order.id).eq("recipient_user_id",seller.owner_user_id);
 }
 return reply(200,{ok:true,status:"cancelled",order_number:order.order_number},origin);
});
