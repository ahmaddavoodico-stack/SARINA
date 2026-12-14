import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const reply=(status:number,body:Record<string,unknown>,origin="")=>new Response(JSON.stringify(body),{status,headers:{
 "Content-Type":"application/json","Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"
}});
const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
function allowedOrigin(value:string|null){if(!value)return "";try{const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=="https:")return "";if(h==="sarina-two.vercel.app"||h==="sarina-two-sarina6.vercel.app"||(h.startsWith("sarina-")&&!h.startsWith("sarina-public-site-")&&h.endsWith("-sarina6.vercel.app")))return value;}catch{}return "";}

async function adjustReservedQty(admin:any,productId:string,sellerId:string,quantity:number,delta:1|-1){
 for(let attempt=0;attempt<5;attempt++){
  const{data:product,error}=await admin.from("marketplace_products").select("stock_qty,reserved_qty").eq("id",productId).eq("seller_id",sellerId).maybeSingle();
  if(error||!product)return{ok:false,code:"PRODUCT_STOCK_UNAVAILABLE"};
  const current=Number(product.reserved_qty||0),stock=product.stock_qty===null?null:Number(product.stock_qty);
  const next=delta===1?current+quantity:Math.max(0,current-quantity);
  if(delta===1&&(stock===null||next>stock))return{ok:false,code:"INSUFFICIENT_STOCK"};
  const{data:changed,error:writeError}=await admin.from("marketplace_products").update({reserved_qty:next}).eq("id",productId).eq("reserved_qty",current).select("id").maybeSingle();
  if(writeError)return{ok:false,code:"STOCK_RESERVATION_FAILED"};
  if(changed)return{ok:true};
 }
 return{ok:false,code:"STOCK_CHANGED_RETRY"};
}

async function reserveOrderStock(admin:any,orderId:string,sellerId:string){
 const{data:order,error:orderError}=await admin.from("marketplace_orders").select("stock_reserved_at").eq("id",orderId).maybeSingle();
 if(orderError||!order)return{ok:false,code:"ORDER_STOCK_STATE_UNAVAILABLE"};
 if(order.stock_reserved_at)return{ok:true,already:true};
 const{data:items,error:itemsError}=await admin.from("marketplace_order_items").select("product_id,quantity").eq("order_id",orderId).limit(1);
 if(itemsError||!items?.length||!items[0].product_id)return{ok:false,code:"ORDER_ITEM_NOT_FOUND"};
 const item=items[0],quantity=Number(item.quantity);
 const adjusted=await adjustReservedQty(admin,item.product_id,sellerId,quantity,1);
 if(!adjusted.ok)return adjusted;
 const{data:marked,error:markError}=await admin.from("marketplace_orders").update({stock_reserved_at:new Date().toISOString()}).eq("id",orderId).is("stock_reserved_at",null).select("id").maybeSingle();
 if(markError||!marked){
  const{data:latest}=await admin.from("marketplace_orders").select("stock_reserved_at").eq("id",orderId).maybeSingle();
  if(latest?.stock_reserved_at)return{ok:true,already:true};
  await adjustReservedQty(admin,item.product_id,sellerId,quantity,-1);
  return{ok:false,code:"STOCK_RESERVATION_FAILED"};
 }
 return{ok:true,already:false};
}

async function releaseOrderStock(admin:any,orderId:string,sellerId:string){
 const{data:order,error}=await admin.from("marketplace_orders").select("stock_reserved_at").eq("id",orderId).maybeSingle();
 if(error||!order)return{ok:false,code:"ORDER_STOCK_STATE_UNAVAILABLE"};
 if(!order.stock_reserved_at)return{ok:true,already:true};
 const{data:items,error:itemsError}=await admin.from("marketplace_order_items").select("product_id,quantity").eq("order_id",orderId).limit(1);
 if(itemsError||!items?.length||!items[0].product_id)return{ok:false,code:"ORDER_ITEM_NOT_FOUND"};
 const adjusted=await adjustReservedQty(admin,items[0].product_id,sellerId,Number(items[0].quantity),-1);
 if(!adjusted.ok)return adjusted;
 const{error:clearError}=await admin.from("marketplace_orders").update({stock_reserved_at:null}).eq("id",orderId);
 if(clearError)return{ok:false,code:"STOCK_RELEASE_MARKER_FAILED"};
 return{ok:true,already:false};
}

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
  .select("id,order_number,seller_id,status,fulfillment_status,stock_reserved_at,reservation_expires_at,buyer_contact_name,buyer_contact_phone,buyer_contact_email,buyer_contact_method,buyer_type,shipping_address,buyer_note")
  .eq("id",body.order_id).maybeSingle();
 if(orderError||!order)return reply(404,{ok:false,code:"ORDER_NOT_FOUND"},origin);
 const{data:seller,error:sellerError}=await admin.from("marketplace_sellers")
  .select("id,owner_user_id,seller_type").eq("id",order.seller_id).maybeSingle();
 if(sellerError||!seller||seller.owner_user_id!==profile.id)return reply(403,{ok:false,code:"ORDER_ACCESS_DENIED"},origin);
 if(order.status!=="pending_seller_confirmation")return reply(409,{ok:false,code:"ORDER_ALREADY_PROCESSED",status:order.status},origin);
 if(order.reservation_expires_at&&new Date(order.reservation_expires_at).getTime()<Date.now())return reply(409,{ok:false,code:"ORDER_EXPIRED"},origin);

 if(body.action==="decline"){
  const released=await releaseOrderStock(admin,order.id,seller.id);
  if(!released.ok)return reply(503,{ok:false,code:released.code},origin);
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
  .select("product_id,product_name_snapshot,quantity,unit_label")
  .eq("order_id",order.id).limit(10);
 if(itemsError||!items?.length)return reply(503,{ok:false,code:"ORDER_ITEMS_UNAVAILABLE"},origin);
 const first=items[0];
 let farmId:string|null=null;
 if(seller.seller_type==="farmer"&&first.product_id){
  const{data:offer}=await admin.from("marketplace_produce_offers")
   .select("farm_id").eq("seller_id",seller.id).eq("product_id",first.product_id)
   .eq("offer_status","published").not("farmer_approved_at","is",null)
   .order("updated_at",{ascending:false}).limit(1).maybeSingle();
  farmId=offer?.farm_id||null;
  if(!farmId)return reply(409,{ok:false,code:"FARM_LINK_REQUIRED"},origin);
 }

 const{data:claimed,error:claimError}=await admin.from("marketplace_orders")
  .update({status:"awaiting_payment",reservation_expires_at:new Date(Date.now()+24*60*60*1000).toISOString()}).eq("id",order.id).eq("status","pending_seller_confirmation")
  .select("id").maybeSingle();
 if(claimError||!claimed)return reply(409,{ok:false,code:"ORDER_ALREADY_PROCESSED"},origin);

 const reserved=await reserveOrderStock(admin,order.id,seller.id);
 if(!reserved.ok){
  await admin.from("marketplace_orders").update({status:"pending_seller_confirmation"}).eq("id",order.id).eq("status","awaiting_payment");
  return reply(reserved.code==="INSUFFICIENT_STOCK"?409:503,{ok:false,code:reserved.code},origin);
 }

 const taskTitle="آماده‌سازی و ارسال سفارش "+order.order_number;
 let taskCreated=false;
 if(seller.seller_type==="farmer"){
  const{data:existingTask,error:existingError}=await admin.from("marketplace_sales_tasks")
   .select("id").eq("order_id",order.id).eq("task_type","delivery").maybeSingle();
  if(existingError){
   await releaseOrderStock(admin,order.id,seller.id);
   await admin.from("marketplace_orders").update({status:"pending_seller_confirmation"}).eq("id",order.id);
   return reply(503,{ok:false,code:"TASK_LOOKUP_FAILED"},origin);
  }
  if(!existingTask){
   const{error:taskError}=await admin.from("marketplace_sales_tasks").insert({
    seller_id:seller.id,product_id:first.product_id,order_id:order.id,farm_id:farmId,
    title:taskTitle,task_type:"delivery",due_at:new Date().toISOString(),priority:"high",status:"planned",
    notes:"محصول: "+first.product_name_snapshot+"؛ مقدار: "+first.quantity+" "+first.unit_label+
      "؛ مقصد: "+[order.shipping_address?.country,order.shipping_address?.region,order.shipping_address?.city].filter(Boolean).join("، ")+
      ". پس از پرداخت/تسویه، بسته‌بندی، هزینه و روش حمل را با خریدار هماهنگ و ارسال را انجام دهید."
   });
   if(taskError){
    await releaseOrderStock(admin,order.id,seller.id);
    await admin.from("marketplace_orders").update({status:"pending_seller_confirmation"}).eq("id",order.id);
    return reply(503,{ok:false,code:"FULFILLMENT_TASK_CREATE_FAILED"},origin);
   }
   taskCreated=true;
  }
 }
 const{error:updateError}=await admin.from("marketplace_orders").update({
  fulfillment_status:"preparing",
  seller_note:"فروشنده سفارش را پذیرفت؛ موجودی تا ۲۴ ساعت رزرو شد. پرداخت و هماهنگی نهایی ارسال هنوز انجام نشده است."
 }).eq("id",order.id).eq("status","awaiting_payment");
 if(updateError){
  if(taskCreated)await admin.from("marketplace_sales_tasks").delete().eq("order_id",order.id).eq("task_type","delivery");
  await releaseOrderStock(admin,order.id,seller.id);
  await admin.from("marketplace_orders").update({status:"pending_seller_confirmation"}).eq("id",order.id);
  return reply(503,{ok:false,code:"ORDER_UPDATE_FAILED"},origin);
 }
 await admin.from("sarina_companion_notifications").update({
  title:"سفارش پذیرفته شد",
  message_text:"سفارش "+order.order_number+" را پذیرفتید. "+(seller.seller_type==="farmer"?"مأموریت آماده‌سازی و ارسال در برنامه روزانه ثبت شد. ":"")+"اکنون اطلاعات تماس خریدار برای هماهنگی در اختیار شماست. موجودی تا ۲۴ ساعت رزرو شد؛ پرداخت و هماهنگی نهایی حمل هنوز باید انجام شود.",
  payload:{
   order_id:order.id,order_number:order.order_number,status:"awaiting_payment",task_created:seller.seller_type==="farmer",
   buyer_name:order.buyer_contact_name,buyer_type:order.buyer_type,
   buyer_contact_method:order.buyer_contact_method,buyer_contact_phone:order.buyer_contact_phone,
   buyer_contact_email:order.buyer_contact_email,delivery_address:order.shipping_address,
   buyer_note:order.buyer_note
  }
 }).eq("source_order_id",order.id).eq("recipient_user_id",profile.id);
 return reply(200,{ok:true,status:"awaiting_payment",task_created:seller.seller_type==="farmer"},origin);
});
