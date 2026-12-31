import {useEffect,useMemo,useState} from "react";
import {Boxes,Coins,FlaskConical,RefreshCw,ShoppingCart,UserRound} from "lucide-react";
import type {ReactNode} from "react";
import {supabase} from "../lib/supabase";

type MoneyRow={currency:string;amount:number};
type QuantityRow={unit:string;amount:number};
type Summary={inventory:QuantityRow[];sold:QuantityRow[];revenue:MoneyRow[];fertilizer:MoneyRow[];pesticide:MoneyRow[];specialist:MoneyRow[];partialInvoices:number};
const db=supabase as any;
const numberFa=(v:number)=>Number(v||0).toLocaleString("fa-IR",{maximumFractionDigits:2});
const currencyNames:Record<string,string>={IRR:"ریال",IRT:"تومان",USD:"دلار",EUR:"یورو",AED:"درهم"};
const currencyName=(c:string)=>currencyNames[c]||c;
function groupMoney(rows:{currency:string|null;amount:number|null}[]):MoneyRow[]{const map=new Map<string,number>();for(const row of rows){const currency=(row.currency||"نامشخص").toUpperCase();if(row.amount===null||!Number.isFinite(Number(row.amount)))continue;map.set(currency,(map.get(currency)||0)+Number(row.amount));}return [...map].map(([currency,amount])=>({currency,amount}));}
function groupQuantity(rows:{unit:string|null;amount:number|null}[]):QuantityRow[]{const map=new Map<string,number>();for(const row of rows){const unit=(row.unit||"واحد نامشخص").trim();if(row.amount===null||!Number.isFinite(Number(row.amount)))continue;map.set(unit,(map.get(unit)||0)+Number(row.amount));}return [...map].map(([unit,amount])=>({unit,amount}));}
function moneyText(rows:MoneyRow[]){return rows.length?rows.map(x=>numberFa(x.amount)+" "+currencyName(x.currency)).join("، "):"اطلاعاتی ثبت نشده";}
function quantityText(rows:QuantityRow[]){return rows.length?rows.map(x=>numberFa(x.amount)+" "+x.unit).join("، "):"اطلاعاتی ثبت نشده";}
function isFertilizer(text:string){return /کود|fertiliz|fertiliser|fertilizer|manure|compost/i.test(text);}
function isPesticide(text:string){return /سم|آفت.?کش|قارچ.?کش|علف.?کش|pesticid|insecticid|fungicid|herbicid|spray/i.test(text);}
export default function FarmFinancialSummary({farmId}:{farmId:string}){
 const [summary,setSummary]=useState<Summary|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(){
  if(!farmId||!supabase){setSummary(null);setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const [offerResult,activityResult,contractResult]=await Promise.all([
    db.from("marketplace_produce_offers").select("id,seller_id,product_id,expected_quantity,reserved_quantity,unit_label,offer_status").eq("farm_id",farmId).limit(300),
    db.from("crop_activities").select("activity_type,input_name,description,cost_amount,cost_currency").eq("farm_id",farmId).not("cost_amount","is",null).limit(1000),
    db.from("service_contracts").select("id,service_type").eq("farm_id",farmId).in("service_type",["human_expert","hybrid","field_service"]).in("status",["accepted","active","completed"]).limit(300)
   ]);
   if(offerResult.error)throw offerResult.error;
   if(activityResult.error)throw activityResult.error;
   if(contractResult.error)throw contractResult.error;
   const offers=(offerResult.data||[]) as any[];
   const activeOffers=offers.filter(x=>x.offer_status==="published");
   const productIds=[...new Set(activeOffers.map(x=>x.product_id).filter(Boolean))];
   let stockByProduct=new Map<string,{stock:number|null;reserved:number;unit:string|null}>();
   if(productIds.length){
    const {data:products,error:productsError}=await db.from("marketplace_products").select("id,stock_qty,reserved_qty,unit_label").in("id",productIds).limit(500);
    if(productsError)throw productsError;
    for(const product of (products||[]) as any[])stockByProduct.set(product.id,{stock:product.stock_qty===null?null:Number(product.stock_qty),reserved:Number(product.reserved_qty||0),unit:product.unit_label||null});
   }
   const uniqueOffers=[...new Map(activeOffers.map(x=>[x.product_id||x.id,x])).values()];
   const inventory=groupQuantity(uniqueOffers.map(x=>{const stock=stockByProduct.get(x.product_id);return {unit:stock?.unit||x.unit_label,amount:stock?.stock!==null&&stock?.stock!==undefined?Math.max(0,stock.stock-stock.reserved):x.expected_quantity===null?null:Math.max(0,Number(x.expected_quantity)-Number(x.reserved_quantity||0))};}));
   const offerIds=offers.map(x=>x.id);
   const sellerIds=[...new Set(offers.map(x=>x.seller_id).filter(Boolean))];
   let sold:QuantityRow[]=[],revenue:MoneyRow[]=[];
   if(sellerIds.length&&offerIds.length){
    const {data:orders,error:ordersError}=await db.from("marketplace_orders").select("id,status,payment_status,currency").in("seller_id",sellerIds).in("status",["confirmed","processing","shipped","delivered"]).limit(1500);
    if(ordersError)throw ordersError;
    const orderRows=(orders||[]) as any[],orderIds=orderRows.map(x=>x.id);
    if(orderIds.length){
     const {data:items,error:itemsError}=await db.from("marketplace_order_items").select("order_id,produce_offer_id,product_id,quantity,unit_label,line_total").in("order_id",orderIds).limit(3000);
     if(itemsError)throw itemsError;
     const orderById=new Map(orderRows.map(x=>[x.id,x]));
     const soldItems=(items||[]) as any[];
     const farmItems=soldItems.filter(x=>(x.produce_offer_id&&offerIds.includes(x.produce_offer_id))||(x.product_id&&productIds.includes(x.product_id)));
     const retainedItems=farmItems.filter(x=>!["refunded","failed"].includes(orderById.get(x.order_id)?.payment_status));
     sold=groupQuantity(retainedItems.map(x=>({unit:x.unit_label,amount:x.quantity})));
     revenue=groupMoney(retainedItems.filter(x=>orderById.get(x.order_id)?.payment_status!=="partially_refunded").map(x=>({currency:orderById.get(x.order_id)?.currency||null,amount:x.line_total})));
    }
   }
   const activities=(activityResult.data||[]) as any[];
   const fertilizer=groupMoney(activities.filter(x=>isFertilizer([x.activity_type,x.input_name,x.description].filter(Boolean).join(" "))&&!isPesticide([x.activity_type,x.input_name,x.description].filter(Boolean).join(" "))).map(x=>({currency:x.cost_currency,amount:x.cost_amount})));
   const pesticide=groupMoney(activities.filter(x=>isPesticide([x.activity_type,x.input_name,x.description].filter(Boolean).join(" "))).map(x=>({currency:x.cost_currency,amount:x.cost_amount})));
   const contractIds=((contractResult.data||[]) as any[]).map(x=>x.id);
   let specialist:MoneyRow[]=[],partialInvoices=0;
   if(contractIds.length){
    const {data:invoices,error:invoiceError}=await db.from("contract_invoices").select("id,status,total_amount,currency_code").in("contract_id",contractIds).in("status",["issued","partially_paid","overdue"]).limit(1000);
    if(invoiceError)throw invoiceError;
    const invoiceRows=(invoices||[]) as any[];
    partialInvoices=invoiceRows.filter(x=>x.status==="partially_paid").length;
    const invoiceIds=invoiceRows.map(x=>x.id);
    let paidByInvoice=new Map<string,number>();
    if(invoiceIds.length){
     const {data:allocations,error:allocationError}=await db.from("contract_settlement_allocations").select("invoice_id,amount,status,recipient_type,allocation_kind").in("invoice_id",invoiceIds).eq("status","paid").eq("recipient_type","expert").in("allocation_kind",["expert_fee","result_share"]).limit(2000);
     if(allocationError)throw allocationError;
     for(const row of (allocations||[]) as any[])paidByInvoice.set(row.invoice_id,(paidByInvoice.get(row.invoice_id)||0)+Number(row.amount||0));
    }
    specialist=groupMoney(invoiceRows.map(x=>({currency:x.currency_code,amount:Math.max(0,Number(x.total_amount||0)-Number(paidByInvoice.get(x.id)||0))})));
   }
   setSummary({inventory,sold,revenue,fertilizer,pesticide,specialist,partialInvoices});
  }catch(e){setError(e instanceof Error?e.message:"دریافت اطلاعات مالی مزرعه انجام نشد.");setSummary(null);}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[farmId]);
 const profit=useMemo(()=>{
  if(!summary)return [];
  const costs=[...summary.fertilizer,...summary.pesticide,...summary.specialist];
  return summary.revenue.map(r=>{const same=costs.filter(c=>c.currency===r.currency).reduce((s,c)=>s+c.amount,0);const hasAnyOtherCurrency=costs.some(c=>c.currency!==r.currency);return {currency:r.currency,amount:r.amount-same,complete:!hasAnyOtherCurrency};});
 },[summary]);
 if(!farmId)return null;
 return <section dir="rtl" style={{marginTop:14,padding:14,border:"1px solid #e0e9df",borderRadius:18,background:"linear-gradient(145deg,#fbfdf9,#f2f7f0)",boxShadow:"0 5px 16px rgba(35,75,48,.045)"}}>
  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:12}}>
   <div style={{display:"flex",alignItems:"center",gap:9}}><span style={{width:34,height:34,borderRadius:11,background:"#e3f0e2",color:"#28633d",display:"grid",placeItems:"center"}}><Coins size={18}/></span><div><strong style={{display:"block",fontSize:14,color:"#28543b"}}>درآمد و عملکرد مالی</strong><small style={{color:"#758477",fontSize:10}}>بر پایه فروش و هزینه‌های ثبت‌شده این مزرعه</small></div></div>
   <button type="button" onClick={()=>void load()} disabled={loading} aria-label="به‌روزرسانی اطلاعات مالی" style={{border:0,background:"transparent",color:"#52715a",padding:6}}><RefreshCw size={16}/></button>
  </div>
  {loading?<div style={{padding:16,textAlign:"center",color:"#718274",fontSize:12}}>در حال محاسبه اطلاعات مالی…</div>:error?<div role="alert" style={{padding:10,borderRadius:10,background:"#fff2ef",color:"#9b4538",fontSize:11}}>{error}</div>:summary&&<>
   <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
    <Metric icon={<Boxes size={16}/>} label="موجودی محصول" value={quantityText(summary.inventory)}/>
    <Metric icon={<ShoppingCart size={16}/>} label="مقدار فروش" value={quantityText(summary.sold)}/>
    <Metric icon={<UserRound size={16}/>} label="مانده فاکتورهای متخصص" value={moneyText(summary.specialist)}/>
    <Metric icon={<FlaskConical size={16}/>} label="هزینه کود و سم" value={moneyText([...summary.fertilizer,...summary.pesticide])}/>
   </div>
   <div style={{marginTop:10,padding:"11px 12px",borderRadius:12,background:"#fff",border:"1px solid #e4ece2"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><span style={{fontSize:11,color:"#718074"}}>درآمد فروش ثبت‌شده</span><strong style={{fontSize:13,color:"#315d3b"}}>{moneyText(summary.revenue)}</strong></div>
    <div style={{height:1,background:"#edf1eb",margin:"9px 0"}}/>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><span style={{fontSize:12,fontWeight:800,color:"#315d3b"}}>سود ناخالص برآوردی</span><strong style={{fontSize:16,color:"#24734a"}}>{profit.length?profit.map(x=>numberFa(x.amount)+" "+currencyName(x.currency)+(x.complete?"":" *")).join("، "):"قابل محاسبه نیست"}</strong></div>
    <small style={{display:"block",marginTop:7,color:"#829083",fontSize:9,lineHeight:1.8}}>محاسبه: درآمد فروش منهای فاکتورهای باز متخصص و هزینه‌های ثبت‌شده کود و سم. این رقم فقط بر اساس داده‌های موجود است و سایر هزینه‌ها را شامل نمی‌شود.</small>
    {summary.partialInvoices>0&&<small style={{display:"block",color:"#9a6a28",fontSize:9,marginTop:4}}>فاکتور پرداخت‌ناقص وجود دارد؛ مبالغ تخصیص‌یافته به متخصص از بدهی کسر شده‌اند.</small>}
    {profit.some(x=>!x.complete)&&<small style={{display:"block",color:"#9a6a28",fontSize:9,marginTop:4}}>* برخی هزینه‌ها با ارز متفاوت ثبت شده‌اند و در این محاسبه تبدیل ارز انجام نشده است.</small>}
   </div>
  </>}
 </section>;
}
function Metric({icon,label,value}:{icon:ReactNode;label:string;value:string}){return <div style={{padding:"10px 11px",borderRadius:12,background:"#fff",border:"1px solid #e7eee5",minWidth:0}}><div style={{display:"flex",alignItems:"center",gap:6,color:"#69816c",fontSize:10,marginBottom:6}}>{icon}<span>{label}</span></div><strong style={{display:"block",fontSize:12,color:"#2d4d36",lineHeight:1.7,overflowWrap:"anywhere"}}>{value}</strong></div>}
