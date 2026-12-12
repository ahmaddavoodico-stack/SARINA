import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

function allowedOrigin(value:string|null):string{
 if(!value)return "";
 try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";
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
const sha256=async(value:string)=>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");};

Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return reply(400,{ok:false,code:"INVALID_JSON"},origin);}
 const token=typeof body.tracking_token==="string"?body.tracking_token.trim():"";
 if(token.length<60||token.length>100)return reply(422,{ok:false,code:"INVALID_TRACKING_TOKEN"},origin);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!service)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const hash=await sha256(token);
 const {data:order,error}=await admin.from("marketplace_orders")
  .select("id,order_number,status,payment_status,fulfillment_status,updated_at")
  .eq("public_tracking_token_hash",hash).eq("order_source","public_site").maybeSingle();
 if(error||!order)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
 const {data:items}=await admin.from("marketplace_order_items")
  .select("product_name_snapshot,quantity,unit_label").eq("order_id",order.id).limit(10);
 return reply(200,{ok:true,order_number:order.order_number,status:order.status,payment_status:order.payment_status,fulfillment_status:order.fulfillment_status,updated_at:order.updated_at,items:items||[]},origin);
});
