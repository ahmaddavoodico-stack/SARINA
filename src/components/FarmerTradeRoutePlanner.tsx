import {useCallback,useEffect,useMemo,useState} from "react";
import {ClipboardCheck,Globe2,Plus,RefreshCw,Save,Truck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={productId:string;sellerId:string;unitLabel:string;defaultCurrency?:string};
type Route={id:string;product_id:string;destination_country:string;target_buyer_type:string;shipment_mode:string;incoterm:string|null;hs_code:string|null;target_quantity:number|null;unit_label:string|null;status:string;notes:string|null};
type CheckItem={id:string;category:string;item_code:string;title:string;status:string;source_url:string|null;provider_name:string|null;notes:string|null};
type CostForm={farmgate_cost:string;grading_cost:string;packaging_cost:string;certification_cost:string;storage_cost:string;inland_transport_cost:string;international_freight_cost:string;customs_cost:string;insurance_cost:string;other_cost:string;contingency_percent:string;platform_fee_percent:string;target_margin_percent:string;currency:string;notes:string};
const db=supabase as any;
const emptyCost=(currency:string):CostForm=>({farmgate_cost:"0",grading_cost:"0",packaging_cost:"0",certification_cost:"0",storage_cost:"0",inland_transport_cost:"0",international_freight_cost:"0",customs_cost:"0",insurance_cost:"0",other_cost:"0",contingency_percent:"0",platform_fee_percent:"0",target_margin_percent:"15",currency,notes:""});
const n=(v:string)=>{const x=Number(v);return Number.isFinite(x)&&x>=0?x:0;};
const costKeys=["farmgate_cost","grading_cost","packaging_cost","certification_cost","storage_cost","inland_transport_cost","international_freight_cost","customs_cost","insurance_cost","other_cost"] as const;
const checks=[
 {category:"regulatory",item_code:"official_import_rules",title:"بررسی مقررات رسمی واردات محصول در کشور مقصد"},
 {category:"customs",item_code:"hs_classification",title:"تأیید کد تعرفه گمرکی و طبقه‌بندی دقیق محصول"},
 {category:"food_safety",item_code:"food_safety_phytosanitary",title:"بررسی الزامات بهداشت غذا، قرنطینه و گواهی‌های گیاهی"},
 {category:"packaging",item_code:"labeling_packaging",title:"بررسی زبان برچسب، وزن، بسته‌بندی و ماندگاری"},
 {category:"customs",item_code:"tariff_origin_restrictions",title:"بررسی تعرفه، مبدأ کالا و محدودیت‌های تجاری"},
 {category:"payment",item_code:"payment_banking",title:"بررسی امکان قانونی و عملی دریافت وجه و خدمات بانکی"},
 {category:"logistics",item_code:"freight_insurance",title:"استعلام مسیر حمل، بیمه و هزینه تحویل"},
];
const money=(value:number,currency:string)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:4}).format(value)+" "+currency;

export default function FarmerTradeRoutePlanner({productId,sellerId,unitLabel,defaultCurrency="USD"}:Props){
 const[routeForm,setRouteForm]=useState({country:"",buyerType:"importer",mode:"not_decided",incoterm:"",hsCode:"",quantity:"",notes:""});
 const[routes,setRoutes]=useState<Route[]>([]);const[selectedId,setSelectedId]=useState("");
 const[items,setItems]=useState<CheckItem[]>([]);const[cost,setCost]=useState<CostForm>(()=>emptyCost(defaultCurrency));
 const[loading,setLoading]=useState(true);const[busy,setBusy]=useState(false);const[error,setError]=useState("");const[notice,setNotice]=useState("");
 const selected=routes.find(x=>x.id===selectedId)||null;
 const load=useCallback(async()=>{
  if(!supabase||!productId||!sellerId){setLoading(false);return;}
  setLoading(true);setError("");
  try{const {data,error}=await db.from("marketplace_trade_routes").select("id,product_id,destination_country,target_buyer_type,shipment_mode,incoterm,hs_code,target_quantity,unit_label,status,notes").eq("product_id",productId).eq("seller_id",sellerId).order("updated_at",{ascending:false});
   if(error)throw error;const rows=(data||[]) as Route[];setRoutes(rows);setSelectedId(old=>old&&rows.some(x=>x.id===old)?old:rows[0]?.id||"");
  }catch(e){setError(e instanceof Error?e.message:"دریافت مسیرهای تجاری انجام نشد.");}
  finally{setLoading(false);}
 },[productId,sellerId]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  let live=true;
  if(!selected){setItems([]);setCost(emptyCost(defaultCurrency));return;}
  (async()=>{
   const [checkResult,costResult]=await Promise.all([
    db.from("marketplace_trade_checklist_items").select("id,category,item_code,title,status,source_url,provider_name,notes").eq("route_id",selected.id).eq("seller_id",sellerId).order("created_at"),
    db.from("marketplace_trade_cost_models").select("currency,farmgate_cost,grading_cost,packaging_cost,certification_cost,storage_cost,inland_transport_cost,international_freight_cost,customs_cost,insurance_cost,other_cost,contingency_percent,platform_fee_percent,target_margin_percent,notes").eq("product_id",productId).eq("seller_id",sellerId).eq("destination_country",selected.destination_country).order("created_at",{ascending:false}).limit(1).maybeSingle()
   ]);
   if(!live)return;if(checkResult.error)throw checkResult.error;if(costResult.error)throw costResult.error;
   let checklistRows=checkResult.data||[];
   if(checklistRows.length<checks.length){
    const seeded=await db.from("marketplace_trade_checklist_items").upsert(checks.map(x=>({...x,route_id:selected.id,seller_id:sellerId,status:"to_check"})),{onConflict:"route_id,item_code",ignoreDuplicates:true});
    if(seeded.error)throw seeded.error;
    const refreshed=await db.from("marketplace_trade_checklist_items").select("id,category,item_code,title,status,source_url,provider_name,notes").eq("route_id",selected.id).eq("seller_id",sellerId).order("created_at");
    if(refreshed.error)throw refreshed.error;checklistRows=refreshed.data||[];
   }
   setItems(checklistRows as CheckItem[]);
   const d=costResult.data;
   if(d){setCost({currency:d.currency||defaultCurrency,...Object.fromEntries(costKeys.map(k=>[k,String(d[k]??0)])) as Pick<CostForm,typeof costKeys[number]>,contingency_percent:String(d.contingency_percent??0),platform_fee_percent:String(d.platform_fee_percent??0),target_margin_percent:String(d.target_margin_percent??15),notes:d.notes||""});}
   else setCost(emptyCost(defaultCurrency));
  })().catch(e=>{if(live)setError(e instanceof Error?e.message:"دریافت هزینه‌های مسیر انجام نشد.");});
  return()=>{live=false;};
 },[selectedId,selected?.id,selected?.destination_country,productId,sellerId,defaultCurrency]);
 const baseCost=useMemo(()=>costKeys.reduce((sum,key)=>sum+n(cost[key]),0),[cost]);
 const calculated=baseCost*(1+n(cost.contingency_percent)/100);
 const denominator=1-(n(cost.platform_fee_percent)+n(cost.target_margin_percent))/100;
 const suggested=denominator>0?calculated/denominator:0;
 const completed=items.filter(x=>x.status==="done").length;
 async function createRoute(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;
  const country=routeForm.country.trim();if(country.length<2){setError("نام کشور مقصد را وارد کن.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const existing=await db.from("marketplace_trade_routes").select("id").eq("product_id",productId).eq("seller_id",sellerId).eq("destination_country",country).in("status",["researching","preparing","ready_for_quote","in_negotiation"]).limit(1).maybeSingle();
   if(existing.error)throw existing.error;
   if(existing.data?.id){setSelectedId(existing.data.id);setNotice("برای این محصول و کشور، مسیر فعال از قبل وجود دارد؛ همان پرونده باز شد.");return;}
   const {data,error}=await db.from("marketplace_trade_routes").insert({seller_id:sellerId,product_id:productId,destination_country:country,target_buyer_type:routeForm.buyerType,shipment_mode:routeForm.mode,incoterm:routeForm.incoterm.trim()||null,hs_code:routeForm.hsCode.trim()||null,target_quantity:routeForm.quantity?Number(routeForm.quantity):null,unit_label:unitLabel,status:"researching",notes:routeForm.notes.trim()||null}).select("id").single();
   if(error)throw error;
   const inserted=await db.from("marketplace_trade_checklist_items").insert(checks.map(x=>({...x,route_id:data.id,seller_id:sellerId,status:"to_check"})));
   if(inserted.error)throw new Error("مسیر ساخته شد اما چک‌لیست بررسی کامل نشد: "+inserted.error.message);
   setNotice("پرونده مسیر ساخته شد. موارد قانونی، پرداخت و حمل همگی در وضعیت نیازمند بررسی هستند و هیچ الزام مقصدی از پیش قطعی فرض نشده است.");
   setRouteForm({country:"",buyerType:"importer",mode:"not_decided",incoterm:"",hsCode:"",quantity:"",notes:""});
   await load();setSelectedId(data.id);
  }catch(e){setError(e instanceof Error?e.message:"ساخت مسیر تجاری انجام نشد.");}
  finally{setBusy(false);}
 }
 function editEvidence(itemId:string,key:"source_url"|"provider_name"|"notes",value:string){
  setItems(old=>old.map(x=>x.id===itemId?{...x,[key]:value}:x));
 }
 async function updateCheck(item:CheckItem,status:string){
  if(status==="done"&&(!/^https?:\/\//i.test(item.source_url||"")||!item.provider_name?.trim())){
   setError("برای تکمیل این مورد، نشانی منبع معتبر و نام مرجع یا ارائه‌دهنده مدرک را ثبت کن.");return;
  }
  setBusy(true);setError("");setNotice("");
  try{
   const {error}=await db.from("marketplace_trade_checklist_items").update({status,source_url:item.source_url||null,provider_name:item.provider_name?.trim()||null,notes:item.notes||null,updated_at:new Date().toISOString()}).eq("id",item.id).eq("route_id",selectedId).eq("seller_id",sellerId);
   if(error)throw error;
   const next=items.map(x=>x.id===item.id?{...x,status}:x);setItems(next);
   const complete=next.length>0&&next.every(x=>x.status==="done"||x.status==="not_applicable");
   const routeUpdate=await db.from("marketplace_trade_routes").update({status:complete?"ready_for_quote":"preparing",updated_at:new Date().toISOString()}).eq("id",selectedId).eq("seller_id",sellerId);if(routeUpdate.error)throw routeUpdate.error;
   setRoutes(old=>old.map(x=>x.id===selectedId?{...x,status:complete?"ready_for_quote":"preparing"}:x));
  }
  catch(e){setError(e instanceof Error?e.message:"به‌روزرسانی چک‌لیست انجام نشد.");}
  finally{setBusy(false);}
 }
 async function saveCost(){
  if(!selected||!supabase)return;
  if(!/^[A-Z]{3}$/.test(cost.currency)){setError("کد ارز باید سه حرف بزرگ باشد؛ مانند USD یا EUR.");return;}
  if(n(cost.contingency_percent)>100||n(cost.platform_fee_percent)>50||n(cost.target_margin_percent)>80){setError("درصد ذخیره هزینه، کارمزد یا حاشیه سود از سقف مجاز بیشتر است.");return;}
  if(denominator<=0){setError("مجموع کارمزد و حاشیه سود باید کمتر از ۱۰۰ درصد باشد.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const payload={seller_id:sellerId,product_id:productId,destination_country:selected.destination_country,currency:cost.currency,unit_label:unitLabel,...Object.fromEntries(costKeys.map(k=>[k,n(cost[k])])),contingency_percent:n(cost.contingency_percent),platform_fee_percent:n(cost.platform_fee_percent),target_margin_percent:n(cost.target_margin_percent),calculated_unit_cost:calculated,suggested_unit_price:suggested,assumptions:{calculation:"(sum_of_declared_unit_costs * (1 + contingency_percent/100)) / (1 - (platform_fee_percent + target_margin_percent)/100)",unit:unitLabel,source:"farmer_entered_assumptions",not_a_market_quote:true},notes:cost.notes.trim()||null};
   const {error}=await db.from("marketplace_trade_cost_models").insert(payload);if(error)throw error;
   setNotice("نسخه تازه برآورد هزینه برای این مقصد ذخیره شد. قیمت پیشنهادی فقط محاسبه بر اساس اعداد واردشده است، نه استعلام یا قیمت قطعی بازار.");
  }catch(e){setError(e instanceof Error?e.message:"ذخیره برآورد هزینه مسیر انجام نشد.");}
  finally{setBusy(false);}
 }
 const field=(label:string,key:typeof costKeys[number])=><label>{label} / واحد<input type="number" min="0" step="0.01" value={cost[key]} onChange={e=>setCost(old=>({...old,[key]:e.target.value}))}/></label>;
 return <section className="farmer-produce-subsection farmer-trade-routes">
  <h4><Globe2 size={17}/> مسیر بازار و آمادگی صادرات</h4>
  <p>برای هر کشور یک پرونده مستقل بساز. SARINA مواردی را که باید از مراجع رسمی یا شرکت حمل استعلام شوند مشخص می‌کند؛ تا پیش از دریافت مدرک، هیچ الزام یا امکان صادرات قطعی تلقی نمی‌شود.</p>
  <form className="farmer-produce-form" onSubmit={createRoute}>
   <label>کشور مقصد<input required value={routeForm.country} onChange={e=>setRouteForm(x=>({...x,country:e.target.value}))} placeholder="مثلاً هند یا مالزی"/></label>
   <label>نوع خریدار هدف<select value={routeForm.buyerType} onChange={e=>setRouteForm(x=>({...x,buyerType:e.target.value}))}><option value="importer">واردکننده</option><option value="wholesaler">عمده‌فروش</option><option value="retailer">خرده‌فروش</option><option value="processor">فرآوری‌کننده</option><option value="distributor">توزیع‌کننده</option></select></label>
   <label>روش حمل<select value={routeForm.mode} onChange={e=>setRouteForm(x=>({...x,mode:e.target.value}))}><option value="not_decided">هنوز مشخص نیست</option><option value="road">زمینی</option><option value="sea">دریایی</option><option value="air">هوایی</option><option value="rail">ریلی</option><option value="multimodal">ترکیبی</option></select></label>
   <label>شرط تحویل پیشنهادی<input value={routeForm.incoterm} onChange={e=>setRouteForm(x=>({...x,incoterm:e.target.value.toUpperCase()}))} placeholder="مثلاً FCA / FOB / CIF"/></label>
   <label>کد تعرفه HS<input value={routeForm.hsCode} onChange={e=>setRouteForm(x=>({...x,hsCode:e.target.value}))} placeholder="فقط در صورت اطلاع"/></label>
   <label>مقدار هدف<input type="number" min="0" value={routeForm.quantity} onChange={e=>setRouteForm(x=>({...x,quantity:e.target.value}))}/></label>
   <label className="farmer-produce-wide">یادداشت مسیر<textarea rows={2} value={routeForm.notes} onChange={e=>setRouteForm(x=>({...x,notes:e.target.value}))}/></label>
   <button className="marketplace-action" type="submit" disabled={busy}><Plus size={15}/> ایجاد پرونده مقصد</button>
  </form>
  {loading?<small>در حال دریافت مسیرها...</small>:routes.length===0?<small>هنوز مقصدی برای این محصول ثبت نشده است.</small>:<>
   <label>پرونده مقصد<select value={selectedId} onChange={e=>setSelectedId(e.target.value)}>{routes.map(x=><option key={x.id} value={x.id}>{x.destination_country} · {x.status==="researching"?"در حال بررسی":x.status==="preparing"?"در حال آماده‌سازی":x.status==="ready_for_quote"?"آماده استعلام":x.status==="in_negotiation"?"در مذاکره":x.status}</option>)}</select></label>
   {selected&&<><div className="farmer-trade-route-summary"><b><Truck size={15}/> {selected.destination_country}</b><small>حمل: {selected.shipment_mode} · شرط تحویل: {selected.incoterm||"تعیین نشده"} · HS: {selected.hs_code||"نیازمند تأیید"}</small><small>پیشرفت بررسی: {completed} از {items.length} مورد تکمیل‌شده</small></div>
    <div className="farmer-trade-checklist"><b><ClipboardCheck size={16}/> چک‌لیست بررسی مقصد</b>{items.map(item=><div className="farmer-trade-check" key={item.id}><div className="farmer-trade-check-content"><span>{item.title}</span><input aria-label="نشانی مدرک یا منبع رسمی" type="url" placeholder="نشانی منبع رسمی (https://...)" value={item.source_url||""} onChange={e=>editEvidence(item.id,"source_url",e.target.value)}/><input aria-label="نام مرجع صادرکننده" placeholder="نام مرجع / صادرکننده مدرک" value={item.provider_name||""} onChange={e=>editEvidence(item.id,"provider_name",e.target.value)}/></div><select value={item.status} disabled={busy} onChange={e=>void updateCheck(item,e.target.value)}><option value="to_check">نیازمند بررسی</option><option value="in_progress">در حال بررسی</option><option value="done">تکمیل با مدرک</option><option value="not_applicable">نامرتبط</option></select></div>)}</div>
    <div className="farmer-trade-costs"><b>محاسبه هزینه و قیمت هدف · {selected.destination_country}</b><p>همه مبالغ برای هر {unitLabel} هستند. هزینه‌های واقعی را از تأمین‌کننده یا سند معتبر وارد کن.</p>
     <div className="farmer-produce-form">
      <label>ارز<input maxLength={3} value={cost.currency} onChange={e=>setCost(x=>({...x,currency:e.target.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,3)}))}/></label>
      {field("بهای دریافتی در مزرعه","farmgate_cost")}{field("درجه‌بندی و سورت","grading_cost")}{field("بسته‌بندی","packaging_cost")}{field("گواهی و آزمایش","certification_cost")}{field("انبارداری","storage_cost")}{field("حمل داخلی","inland_transport_cost")}{field("حمل بین‌المللی","international_freight_cost")}{field("گمرک و تشریفات","customs_cost")}{field("بیمه","insurance_cost")}{field("سایر هزینه‌ها","other_cost")}
      <label>ذخیره هزینه پیش‌بینی‌نشده (%)<input type="number" min="0" max="100" step="0.1" value={cost.contingency_percent} onChange={e=>setCost(x=>({...x,contingency_percent:e.target.value}))}/></label>
      <label>کارمزد شفاف سامانه (%)<input type="number" min="0" max="50" step="0.1" value={cost.platform_fee_percent} onChange={e=>setCost(x=>({...x,platform_fee_percent:e.target.value}))}/></label>
      <label>حاشیه سود هدف کشاورز (%)<input type="number" min="0" max="80" step="0.1" value={cost.target_margin_percent} onChange={e=>setCost(x=>({...x,target_margin_percent:e.target.value}))}/></label>
      <label className="farmer-produce-wide">فرض‌ها و یادداشت‌ها<textarea rows={2} value={cost.notes} onChange={e=>setCost(x=>({...x,notes:e.target.value}))}/></label>
     </div>
     <div className="farmer-produce-facts"><span>جمع هزینه پایه / واحد: <b>{money(baseCost,cost.currency)}</b></span><span>هزینه با ذخیره پیش‌بینی‌نشده: <b>{money(calculated,cost.currency)}</b></span><span>قیمت هدف محاسباتی / واحد: <b>{money(suggested,cost.currency)}</b></span></div>
     <small>این خروجی قیمت بازار نیست. تعرفه، مالیات، هزینه بانکی، محدودیت مبدأ و نرخ ارز فقط وقتی لحاظ می‌شوند که داده معتبرشان ثبت شود. «تکمیل با مدرک» در چک‌لیست یعنی سندی ثبت و بررسی شده است؛ بدون سند، آن مورد را تکمیل نکن.</small>
     <button type="button" className="marketplace-action" disabled={busy||denominator<=0} onClick={()=>void saveCost()}><Save size={15}/> ذخیره نسخه برآورد هزینه</button>
    </div>
   </>}
  </>}
  {error&&<div className="marketplace-error">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}
  <button type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={14}/> تازه‌سازی مسیرها</button>
 </section>;
}
