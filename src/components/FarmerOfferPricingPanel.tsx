import {useEffect,useMemo,useState} from "react";
import {Calculator,Save,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={offerId?:string;productId?:string;sellerId:string;unitLabel:string;defaultCurrency?:string};
type FormState={
 currency_code:string;price_basis:string;minimum_farmer_net_per_unit:string;target_farmer_net_per_unit:string;
 packaging_cost_per_unit:string;inland_transport_cost_per_unit:string;export_document_cost_per_unit:string;
 international_freight_cost_per_unit:string;other_cost_per_unit:string;payment_risk_pct:string;platform_fee_pct:string;notes:string;
};
const defaults=(currency="USD"):FormState=>({currency_code:currency,price_basis:"farm_gate",minimum_farmer_net_per_unit:"0",target_farmer_net_per_unit:"0",packaging_cost_per_unit:"0",inland_transport_cost_per_unit:"0",export_document_cost_per_unit:"0",international_freight_cost_per_unit:"0",other_cost_per_unit:"0",payment_risk_pct:"0",platform_fee_pct:"0",notes:""});
const db=supabase as any;
const numeric=(v:string)=>{const n=Number(v);return Number.isFinite(n)&&n>=0?n:0;};
const money=(n:number,currency:string)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:4}).format(n)+" "+currency;

export default function FarmerOfferPricingPanel({offerId,productId,sellerId,unitLabel,defaultCurrency="USD"}:Props){
 const targetKey=productId?"product_id":"offer_id";const targetId=productId||offerId||"";
 const[form,setForm]=useState<FormState>(()=>defaults(defaultCurrency));
 const[loading,setLoading]=useState(true);const[saving,setSaving]=useState(false);const[error,setError]=useState("");const[notice,setNotice]=useState("");
 useEffect(()=>{
  let live=true;setLoading(true);setError("");setNotice("");setForm(defaults(unitLabel));
  (async()=>{
   if(!supabase){if(live){setLoading(false);setError("اتصال امن به سامانه آماده نیست.");}return;}
   const {data,error}=await db.from("marketplace_offer_pricing_profiles").select("currency_code,price_basis,minimum_farmer_net_per_unit,target_farmer_net_per_unit,packaging_cost_per_unit,inland_transport_cost_per_unit,export_document_cost_per_unit,international_freight_cost_per_unit,other_cost_per_unit,payment_risk_pct,platform_fee_pct,notes").eq(targetKey,targetId).maybeSingle();
   if(!live)return;
   if(error){setError("دریافت برآورد قیمت انجام نشد: "+error.message);}
   else if(data){setForm({currency_code:data.currency_code||"USD",price_basis:data.price_basis||"farm_gate",minimum_farmer_net_per_unit:String(data.minimum_farmer_net_per_unit??0),target_farmer_net_per_unit:String(data.target_farmer_net_per_unit??0),packaging_cost_per_unit:String(data.packaging_cost_per_unit??0),inland_transport_cost_per_unit:String(data.inland_transport_cost_per_unit??0),export_document_cost_per_unit:String(data.export_document_cost_per_unit??0),international_freight_cost_per_unit:String(data.international_freight_cost_per_unit??0),other_cost_per_unit:String(data.other_cost_per_unit??0),payment_risk_pct:String(data.payment_risk_pct??0),platform_fee_pct:String(data.platform_fee_pct??0),notes:data.notes||""});}
   setLoading(false);
  })().catch(e=>{if(live){setError(e instanceof Error?e.message:"خطا در دریافت اطلاعات قیمت.");setLoading(false);}});
  return()=>{live=false;};
 },[targetKey,targetId,unitLabel,defaultCurrency]);
 const costs=useMemo(()=>["packaging_cost_per_unit","inland_transport_cost_per_unit","export_document_cost_per_unit","international_freight_cost_per_unit","other_cost_per_unit"].reduce((sum,key)=>sum+numeric(form[key as keyof FormState] as string),0),[form]);
 const pct=numeric(form.payment_risk_pct)+numeric(form.platform_fee_pct);
 const minNet=numeric(form.minimum_farmer_net_per_unit),targetNet=numeric(form.target_farmer_net_per_unit);
 const denominator=1-pct/100;
 const floorQuote=denominator>0?(minNet+costs)/denominator:0;
 const targetQuote=denominator>0?(targetNet+costs)/denominator:0;
 function set<K extends keyof FormState>(key:K,value:string){setForm(old=>({...old,[key]:value}));}
 async function save(){
  if(!supabase)return;
  if(!/^[A-Z]{3}$/.test(form.currency_code)){setError("کد ارز باید سه حرف انگلیسی بزرگ باشد؛ مانند USD یا EUR.");return;}
  if(targetNet<minNet){setError("درآمد هدف کشاورز نمی‌تواند کمتر از حداقل دریافتی او باشد.");return;}
  if(numeric(form.payment_risk_pct)>50||numeric(form.platform_fee_pct)>30){setError("ذخیره ریسک پرداخت حداکثر ۵۰ و کارمزد سامانه حداکثر ۳۰ درصد است.");return;}
  if(pct>=90){setError("مجموع درصد ریسک پرداخت و کارمزد باید کمتر از ۹۰ درصد باشد.");return;}
  setSaving(true);setError("");setNotice("");
  try{
   const payload={...(productId?{product_id:productId}:{offer_id:offerId}),seller_id:sellerId,currency_code:form.currency_code,unit_label:unitLabel,price_basis:form.price_basis,
    minimum_farmer_net_per_unit:minNet,target_farmer_net_per_unit:targetNet,
    packaging_cost_per_unit:numeric(form.packaging_cost_per_unit),inland_transport_cost_per_unit:numeric(form.inland_transport_cost_per_unit),
    export_document_cost_per_unit:numeric(form.export_document_cost_per_unit),international_freight_cost_per_unit:numeric(form.international_freight_cost_per_unit),
    other_cost_per_unit:numeric(form.other_cost_per_unit),payment_risk_pct:numeric(form.payment_risk_pct),platform_fee_pct:numeric(form.platform_fee_pct),
    notes:form.notes.trim()||null,updated_at:new Date().toISOString()};
   const {error}=await db.from("marketplace_offer_pricing_profiles").upsert(payload,{onConflict:targetKey});
   if(error)throw error;
   setNotice("فرض‌های هزینه و قیمت در پرونده خصوصی همین محصول ذخیره شد؛ هیچ قیمت عمومی یا پیشنهادی برای خریدار منتشر نشده است.");
  }catch(e){setError(e instanceof Error?e.message:"ذخیره برآورد قیمت انجام نشد.");}
  finally{setSaving(false);}
 }
 const field=(label:string,key: keyof FormState,step="0.01")=><label>{label}<input type="number" min="0" step={step} value={form[key]} onChange={e=>set(key,e.target.value)} /></label>;
 return <section className="farmer-produce-subsection farmer-fair-pricing" aria-label="برآورد قیمت منصفانه">
  <h4><Calculator size={17}/> برآورد قیمت منصفانه برای کشاورز</h4>
  <p>این بخش فقط برای خود کشاورز است. هزینه‌ها و حداقل دریافتی را وارد کن تا کف قیمت قابل قبول و قیمت هدف محاسبه شود؛ هیچ‌کدام بدون تأیید تو به خریدار نمایش داده نمی‌شود.</p>
  {loading?<small>در حال دریافت برآورد ذخیره‌شده...</small>:<>
   <div className="farmer-produce-form">
    <label>ارز محاسبه<input maxLength={3} value={form.currency_code} onChange={e=>set("currency_code",e.target.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,3))} placeholder="USD"/></label>
    <label>مبنای تحویل<select value={form.price_basis} onChange={e=>set("price_basis",e.target.value)}><option value="farm_gate">درب مزرعه</option><option value="EXW">EXW</option><option value="FCA">FCA</option><option value="FOB">FOB</option><option value="CIF">CIF</option><option value="DAP">DAP</option><option value="other">سایر / نیازمند توافق</option></select></label>
    {field("حداقل دریافتی خالص کشاورز به‌ازای هر "+unitLabel,"minimum_farmer_net_per_unit")}
    {field("دریافتی هدف کشاورز به‌ازای هر "+unitLabel,"target_farmer_net_per_unit")}
    {field("هزینه بسته‌بندی / واحد","packaging_cost_per_unit")}
    {field("حمل داخلی / واحد","inland_transport_cost_per_unit")}
    {field("اسناد و تشریفات صادرات / واحد","export_document_cost_per_unit")}
    {field("حمل بین‌المللی / واحد","international_freight_cost_per_unit")}
    {field("سایر هزینه‌های مستقیم / واحد","other_cost_per_unit")}
    {field("ذخیره ریسک پرداخت (%)","payment_risk_pct","0.1")}
    {field("کارمزد شفاف سامانه (%)","platform_fee_pct","0.1")}
    <label className="farmer-produce-wide">یادداشت و فرض‌های قیمت<textarea rows={2} maxLength={2000} value={form.notes} onChange={e=>set("notes",e.target.value)} placeholder="مثلاً هزینه حمل هنوز استعلام نشده یا قیمت فقط برای بسته‌بندی ۵ کیلویی است."/></label>
   </div>
   <div className="farmer-produce-facts">
    <span>مجموع هزینه‌های ثبت‌شده / واحد: <b>{money(costs,form.currency_code)}</b></span>
    <span>کف قیمت فروش / واحد: <b>{money(floorQuote,form.currency_code)}</b></span>
    <span>قیمت هدف فروش / واحد: <b>{money(targetQuote,form.currency_code)}</b></span>
    <span>درآمد خالص هدف کشاورز / واحد: <b>{money(targetNet,form.currency_code)}</b></span>
   </div>
   <small><ShieldCheck size={14}/> محاسبه بر اساس اعداد واردشده است، نه قیمت قطعی بازار. مالیات، تعرفه مقصد، بازرسی، بیمه، هزینه بانکی و هزینه‌های ثبت‌نشده فقط در صورت واردکردن لحاظ می‌شوند. قیمت‌های بازار باید جداگانه با تاریخ، منبع، ارز، واحد و شرط تحویل اعتبارسنجی شوند.</small>
   {error&&<div className="marketplace-error">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}
   <button type="button" className="marketplace-action" disabled={saving} onClick={()=>void save()}><Save size={15}/>{saving?"در حال ذخیره...":"ذخیره محاسبه خصوصی"}</button>
  </>}
 </section>;
}
