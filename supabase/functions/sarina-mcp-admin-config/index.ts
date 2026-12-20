import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const corsHeaders = {"Access-Control-Allow-Origin":"https://sarina-two.vercel.app","Vary":"Origin","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
async function sha256Hex(value:string):Promise<string>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(digest),(b)=>b.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");if(origin&&origin!=="https://sarina-two.vercel.app")return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders});if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
 const authorization=req.headers.get("Authorization")??"";if(!authorization.startsWith("Bearer "))return reply(401,{ok:false,code:"AUTH_REQUIRED"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!serviceKey)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"});
 let body:Record<string,unknown>;try{const p=await req.json();if(!p||typeof p!=="object"||Array.isArray(p))return reply(400,{ok:false,code:"INVALID_JSON"});body=p as Record<string,unknown>;}catch{return reply(400,{ok:false,code:"INVALID_JSON"});}
 const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data:authData,error:authError}=await userClient.auth.getUser();if(authError||!authData.user)return reply(401,{ok:false,code:"INVALID_SESSION"});
 const {data:adminCheck,error:adminError}=await userClient.rpc("is_sarina_admin");if(adminError||adminCheck!==true)return reply(403,{ok:false,code:"ADMIN_REQUIRED"});
 const adminClient=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 if(body.action==="status"){const {data,error}=await adminClient.from("sarina_mcp_access_config").select("updated_at").eq("id",1).maybeSingle();if(error)return reply(503,{ok:false,code:"STATUS_READ_FAILED"});return reply(200,{ok:true,configured:Boolean(data),updated_at:data?.updated_at??null});}
 if(body.action!=="configure"||typeof body.token!=="string")return reply(422,{ok:false,code:"INVALID_REQUEST"});
 const token=body.token.trim();if(token.length<32||token.length>512||/\\s/.test(token))return reply(422,{ok:false,code:"TOKEN_FORMAT_INVALID"});
 const tokenHash=await sha256Hex(token);const {error:saveError}=await adminClient.from("sarina_mcp_access_config").upsert({id:1,token_sha256:tokenHash,updated_by:authData.user.id,updated_at:new Date().toISOString()},{onConflict:"id"});
 if(saveError){console.error("SARINA MCP credential hash save failed",saveError.message);return reply(503,{ok:false,code:"TOKEN_SAVE_FAILED"});}
 return reply(200,{ok:true,configured:true,updated_at:new Date().toISOString()});
});