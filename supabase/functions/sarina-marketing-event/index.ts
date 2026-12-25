import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ITEM_TYPES=["farmer_offer","catalog_product"];
const EVENT_TYPES=["product_view","sales_chat_open"];
const BASE_ORIGIN="https://sarina-public-site.vercel.app";
function clean(value:unknown,max:number):string{return typeof value==="string"?value.trim().replace(/\s+/g," ").slice(0,max):"";}
function safeToken(value:unknown,max:number):string{return clean(value,max).replace(/[^\p{L}\p{N}_. -]/gu,"");}
function allowedOrigin(origin:string):boolean{
 if(origin===BASE_ORIGIN)return true;
 return (Deno.env.get("SARINA_MARKETING_ALLOWED_ORIGINS")||"").split(",").map(x=>x.trim()).filter(Boolean).includes(origin);
}
function response(body:Record<string,unknown>,status=200,origin=""):Response{
 const headers=new Headers({"content-type":"application/json; charset=utf-8","cache-control":"no-store","vary":"Origin"});
 if(origin){headers.set("access-control-allow-origin",origin);headers.set("access-control-allow-methods","POST, OPTIONS");headers.set("access-control-allow-headers","authorization, apikey, x-client-info, content-type");}
 return new Response(JSON.stringify(body),{status,headers});
}
async function sha256(value:string):Promise<string>{
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 if(req.method==="OPTIONS")return allowedOrigin(origin)?response({ok:true},200,origin):response({error:"Origin not allowed"},403);
 if(!allowedOrigin(origin))return response({error:"Origin not allowed"},403);
 if(req.method!=="POST")return response({error:"Method not allowed"},405,origin);
 const declared=Number(req.headers.get("content-length")||"0");
 if(declared>4096)return response({error:"Request too large"},413,origin);
 let body:Record<string,unknown>;
 try{const raw=await req.text();if(raw.length>4096)return response({error:"Request too large"},413,origin);body=JSON.parse(raw);}catch{return response({error:"Invalid JSON"},400,origin);}
 const eventType=clean(body.event_type,32),itemType=clean(body.item_type,32),itemId=clean(body.item_id,64),visitor=clean(body.visitor_id,64);
 if(!EVENT_TYPES.includes(eventType)||!ITEM_TYPES.includes(itemType)||!UUID.test(itemId)||!UUID.test(visitor))return response({error:"Invalid event"},400,origin);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!serviceKey)return response({error:"Service unavailable"},503,origin);
 const campaignCode=clean(body.campaign_code,32).toLowerCase();
 const locale=safeToken(body.locale,12)||"en";
 const source=safeToken(body.source,80)||"direct";
 const medium=safeToken(body.medium,80)||"direct";
 const campaign=safeToken(body.campaign,120);
 const content=safeToken(body.content,120);
 const referrerHost=safeToken(body.referrer_host,160);
 const visitorHash=await sha256(visitor+":"+serviceKey);
 const client=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await client.rpc("sarina_marketing_record_event",{
  p_campaign_code:/^[a-f0-9]{12}$/.test(campaignCode)?campaignCode:null,
  p_item_type:itemType,p_item_id:itemId,p_event_type:eventType,p_visitor_hash:visitorHash,
  p_locale:locale,p_source:source,p_medium:medium,p_campaign:campaign,p_content:content,p_referrer_host:referrerHost
 });
 if(error){console.error("sarina-marketing-event: record failed",error.code||"db_error");return response({error:"Event could not be recorded"},503,origin);}
 return response({ok:true,recorded:data===true},200,origin);
});
