import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const reply=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"
}});
const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
function allowedOrigin(value:string|null){if(!value)return "";try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";if(h==="sarina-two.vercel.app"||h==="sarina-two-sarina6.vercel.app"||(h.startsWith("sarina-")&&!h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app")))return value;}catch{}return "";}

Deno.serve(async(req:Request)=>{
 const origin=allowedOrigin(req.headers.get("origin"));
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply(405,{ok:false,code:"METHOD_NOT_ALLOWED"},origin);
 if(!origin)return reply(403,{ok:false,code:"ORIGIN_NOT_ALLOWED"});
 const authorization=req.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer "))return reply(401,{ok:false,code:"AUTH_REQUIRED"},origin);
 let body:Record<string,unknown>;try{body=await req.json();}catch{return reply(400,{ok:false,code:"INVALID_JSON"},origin);}
 if(!isUuid(body.order_id)||!(body.action==="accept"||body.action==="decline"))return reply(422,{ok:false,code:"INVALID_REQUEST"},origin);

 const url=Deno.env.get("SUPABASE_URL");
 const publishable=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
 const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!publishable||!service)return reply(503,{ok:false,code:"SERVER_CONFIGURATION_ERROR"},origin);
 const caller=createClient(url,publishable,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const{data:auth,error:authError}=await caller.auth.getUser();
 if(authError||!auth.user)return reply(401,{ok:false,code:"INVALID_SESSION"},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const{data:profile,error:profileError}=await admin.from("users").select("id").eq("auth_user_id",auth.user.id).maybeSingle();
 if(profileError||!profile)return reply(403,{ok:false,code:"SARINA_PROFILE_NOT_FOUND"},origin);
 const{data:order,error:orderError}=await admin.from("marketplace_orders")
  .select("id,order_number,seller_id,status,fulfillment_status,stock_reserved_at,offer_quantity_reserved_at,reservation_expires_at,buyer_contact_name,buyer_contact_phone,buyer_contact_email,buyer_contact_method,buyer_type,buyer_reply_channel,buyer_inbox_thread_id,shipping_address,buyer_note,total_amount,subtotal,currency,packaging_amount,labor_amount")
  .eq("id",body.order_id).maybeSingle();
 if(orderError||!order)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
 const{data:seller,error:sellerError}=await admin.from("marketplace_sellers")
  .select("id,owner_user_id,seller_type").eq("id",order.seller_id).maybeSingle();
 if(sellerError||!seller||seller.owner_user_id!==profile.id)return reply(403,{ok:false,code:"ORDER_ACCESS_DENIED"},origin);
 if(order.status!=="pending_seller_confirmation")return reply(409,{ok:false,code:"ORDER_ALREADY_PROCESSED",status:order.status},origin);
 if(order.reservation_expires_at&&new Date(order.reservation_expires_at).getTime()<Date.now())return reply(409,{ok:false,code:"ORDER_EXPIRED"},origin);

 if(body.action==="decline"){
  const{data:changed,error:updateError}=await admin.from("marketplace_orders").update({
   status:"cancelled",fulfillment_status:"not_arranged",
   seller_note:"فروشنده امکان پذیرش این سفارش را تأیید نکرد."
  }).eq("id",order.id).eq("status","pending_seller_confirmation").select("id").maybeSingle();
  if(updateError||!changed)return reply(409,{ok:false,code:"ORDER_ALREADY_PROCESSED"},origin);
  await admin.from("sarina_companion_notifications").update({
   title:"وضعیت سفارش به‌روزرسانی شد",
   message_text:"سفارش "+order.order_number+" پذیرفته نشد. اگر امکان تأمین یا ارسال فراهم شد، می‌توانید با خریدار دوباره هماهنگ کنید.",
   payload:{order_id:order.id,order_number:order.order_number,status:"cancelled",seller_response:"declined"}
  }).eq("source_order_id",order.id).eq("recipient_user_id",profile.id);
  return reply(200,{ok:true,status:"cancelled",task_created:false},origin);
 }

 const{data:items,error:itemsError}=await admin.from("marketplace_order_items")
  .select("product_id,produce_offer_id,product_name_snapshot,quantity,unit_label,unit_price,line_total,packaging_amount,labor_amount")
  .eq("order_id",order.id).limit(10);
 if(itemsError||!items?.length)return reply(503,{ok:false,code:"ORDER_ITEMS_UNAVAILABLE"},origin);
 const first=items[0];
 let farmId:string|null=null;
 if(seller.seller_type==="farmer"&&first.product_id){
  if(!first.produce_offer_id)return reply(409,{ok:false,code:"PRODUCE_OFFER_LINK_REQUIRED"},origin);
  const{data:offer}=await admin.from("marketplace_produce_offers")
   .select("farm_id").eq("id",first.produce_offer_id).eq("seller_id",seller.id).eq("product_id",first.product_id)
   .eq("offer_status","published").not("farmer_approved_at","is",null).maybeSingle();
  farmId=offer?.farm_id||null;
  if(!farmId)return reply(409,{ok:false,code:"FARM_LINK_REQUIRED"},origin);
 }

 const isBaleBuyer=order.buyer_reply_channel==="bale"||order.buyer_contact_method==="bale";
 const acceptedStatus=isBaleBuyer?"awaiting_invoice_confirmation":"awaiting_payment";
 const expiresAt=new Date(Date.now()+24*60*60*1000).toISOString();
 const acceptedAt=new Date().toISOString();
 const{data:claimed,error:claimError}=await admin.from("marketplace_orders")
  .update({status:acceptedStatus,seller_approved_at:acceptedAt,reservation_expires_at:expiresAt}).eq("id",order.id).eq("status","pending_seller_confirmation")
  .select("id,stock_reserved_at,offer_quantity_reserved_at").maybeSingle();
 if(claimError){
  const detail=String(claimError.message||"");
  const insufficient=detail.includes("INSUFFICIENT_PRODUCE_QUANTITY")||detail.includes("INSUFFICIENT_PRODUCT_STOCK");
  return reply(insufficient?409:503,{ok:false,code:insufficient?"INSUFFICIENT_STOCK":"INVENTORY_RESERVATION_FAILED"},origin);
 }
 if(!claimed)return reply(409,{ok:false,code:"ORDER_ALREADY_PROCESSED"},origin);
 if(!claimed.stock_reserved_at||(seller.seller_type==="farmer"&&!claimed.offer_quantity_reserved_at)){
  await admin.from("marketplace_orders").update({status:"pending_seller_confirmation",seller_approved_at:null})
   .eq("id",order.id).eq("status",acceptedStatus);
  return reply(503,{ok:false,code:"INVENTORY_RESERVATION_NOT_CONFIRMED"},origin);
 }
 let invoiceNumber:string|null=null;
 if(isBaleBuyer){
  invoiceNumber="SAR-INV-"+order.order_number;
  const invoiceLines=items.map((item:any)=>({
   product_name:String(item.product_name_snapshot||"محصول"),
   quantity:Number(item.quantity||0),unit_label:String(item.unit_label||"واحد"),
   unit_price:Number(item.unit_price||0),line_total:Number(item.line_total||0),
   packaging_amount:Number(item.packaging_amount||0),labor_amount:Number(item.labor_amount||0)
  }));
  const{error:invoiceError}=await admin.from("marketplace_invoices").upsert({
   order_id:order.id,invoice_number:invoiceNumber,status:"issued",currency:order.currency||"IRR",
   subtotal:Number(order.subtotal??order.total_amount??0),tax_amount:0,tax_status:"not_configured",
   total_amount:Number(order.total_amount||0),issued_at:acceptedAt,lines_snapshot:invoiceLines,
   shipping_address_snapshot:{},packaging_amount:Number(order.packaging_amount||0),
   labor_amount:Number(order.labor_amount||0),shipping_amount:0,shipping_status:"pending_quote",
   seller_confirmed_at:acceptedAt,expires_at:expiresAt
  },{onConflict:"order_id"});
  if(invoiceError){
   await admin.from("marketplace_orders").update({status:"pending_seller_confirmation",seller_approved_at:null})
    .eq("id",order.id).eq("status",acceptedStatus);
   await admin.from("marketplace_invoices").delete().eq("order_id",order.id);
   return reply(503,{ok:false,code:"ORDER_STATEMENT_CREATE_FAILED"},origin);
  }
 }

 const taskTitle=(isBaleBuyer?"بررسی و هماهنگی سفارش ":"آماده‌سازی و ارسال سفارش ")+order.order_number;
 let taskCreated=false;
 if(seller.seller_type==="farmer"){
  const{data:existingTask,error:existingError}=await admin.from("marketplace_sales_tasks")
   .select("id").eq("order_id",order.id).eq("task_type","delivery").maybeSingle();
  if(existingError){
   await admin.from("marketplace_orders").update({status:"pending_seller_confirmation",seller_approved_at:null}).eq("id",order.id).eq("status",acceptedStatus);
   if(invoiceNumber)await admin.from("marketplace_invoices").delete().eq("order_id",order.id);
   return reply(503,{ok:false,code:"TASK_LOOKUP_FAILED"},origin);
  }
  if(!existingTask){
   const{error:taskError}=await admin.from("marketplace_sales_tasks").insert({
    seller_id:seller.id,product_id:first.product_id,order_id:order.id,farm_id:farmId,
    title:taskTitle,task_type:"delivery",due_at:new Date().toISOString(),priority:"high",status:"planned",
    notes:"محصول: "+first.product_name_snapshot+"؛ مقدار: "+first.quantity+" "+first.unit_label+
      (isBaleBuyer
        ? ". سفارش توسط کشاورز پذیرفته و صورت سفارش برای تأیید خریدار صادر شده است. راه ارتباطی خریدار از طریق بله و صندوق پیام SARINA اکنون در اختیار شماست؛ پس از تأیید صورت سفارش، پرداخت، بسته‌بندی و ارسال را مستقیماً با خریدار هماهنگ کنید."
        : ". سفارش توسط فروشنده پذیرفته شده است؛ آماده‌سازی، پرداخت، بسته‌بندی و ارسال را طبق مسیر معمول سفارش پیگیری کنید.")
   });
   if(taskError){
    await admin.from("marketplace_orders").update({status:"pending_seller_confirmation",seller_approved_at:null}).eq("id",order.id).eq("status",acceptedStatus);
    if(invoiceNumber)await admin.from("marketplace_invoices").delete().eq("order_id",order.id);
    return reply(503,{ok:false,code:"FULFILLMENT_TASK_CREATE_FAILED"},origin);
   }
   taskCreated=true;
  }
 }
 const{error:updateError}=await admin.from("marketplace_orders").update({
  fulfillment_status:isBaleBuyer?"not_arranged":"preparing",
  seller_note:isBaleBuyer
   ?"فروشنده سفارش را پذیرفت؛ صورت سفارش برای تأیید خریدار صادر شد و موجودی تا ۲۴ ساعت رزرو است. پرداخت و هماهنگی ارسال هنوز انجام نشده است."
   :"فروشنده سفارش را پذیرفت؛ موجودی تا ۲۴ ساعت رزرو شد. پرداخت و هماهنگی نهایی ارسال هنوز انجام نشده است."
 }).eq("id",order.id).eq("status",acceptedStatus);
 if(updateError){
  if(taskCreated)await admin.from("marketplace_sales_tasks").delete().eq("order_id",order.id).eq("task_type","delivery");
  await admin.from("marketplace_orders").update({status:"pending_seller_confirmation",seller_approved_at:null})
   .eq("id",order.id).eq("status",acceptedStatus);
  if(invoiceNumber)await admin.from("marketplace_invoices").delete().eq("order_id",order.id);
  return reply(503,{ok:false,code:"ORDER_UPDATE_FAILED"},origin);
 }
 await admin.from("sarina_companion_notifications").update({
  title:isBaleBuyer?"سفارش پذیرفته شد؛ صورت سفارش صادر شد":"سفارش پذیرفته شد",
  message_text:isBaleBuyer
   ?"سفارش "+order.order_number+" را پذیرفتید. صورت سفارش برای تأیید خریدار صادر شد. راه ارتباطی خریدار از طریق بله و صندوق پیام SARINA اکنون در اختیار شماست. موجودی تا ۲۴ ساعت رزرو شد؛ پس از تأیید خریدار، پرداخت و ارسال را مستقیماً با او هماهنگ کنید."
   :"سفارش "+order.order_number+" را پذیرفتید. موجودی تا ۲۴ ساعت رزرو شد؛ پرداخت و هماهنگی نهایی حمل هنوز باید انجام شود.",
  payload:{
   order_id:order.id,order_number:order.order_number,status:acceptedStatus,
   ...(invoiceNumber?{invoice_number:invoiceNumber}:{}),task_created:seller.seller_type==="farmer",
   buyer_name:order.buyer_contact_name,buyer_type:order.buyer_type,
   buyer_contact_method:order.buyer_contact_method,buyer_reply_channel:order.buyer_reply_channel,buyer_inbox_thread_id:order.buyer_inbox_thread_id,buyer_contact_phone:order.buyer_contact_phone,
   buyer_contact_email:order.buyer_contact_email,delivery_address:order.shipping_address,
   buyer_note:order.buyer_note
  }
 }).eq("source_order_id",order.id).eq("recipient_user_id",profile.id);
 return reply(200,{ok:true,status:acceptedStatus,...(invoiceNumber?{invoice_number:invoiceNumber}:{}),task_created:seller.seller_type==="farmer"},origin);
});
