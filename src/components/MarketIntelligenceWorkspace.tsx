import {useCallback,useEffect,useState} from "react";
import {ArrowLeft,CheckCircle2,ClipboardCheck,Globe2,Leaf,Package,RefreshCw,ShieldCheck,Truck} from "lucide-react";
import {supabase} from "../lib/supabase";
import ManusReportInbox from "./ManusReportInbox";

type OfferRow={id:string;farm_id:string;product_id:string;offer_status:string;availability_state:string;expected_quantity:number|null;reserved_quantity:number;unit_label:string;expected_ready_date:string|null;quality_evidence_status:string;farmer_approved_at:string|null};
type ProductRow={id:string;name:string;description:string|null;status:string;origin_country:string|null;origin_region:string|null;image_urls:unknown};
type ProductCard=OfferRow&{product:ProductRow;farmName:string};

const db=supabase as any;
const offerLabels:Record<string,string>={draft:"پیش‌نویس",pending_review:"در انتظار بررسی فروشندگی",published:"منتشرشده برای خریداران",paused:"متوقف‌شده",closed:"بسته‌شده"};
const qualityLabels:Record<string,string>={farmer_declared:"اظهار کشاورز · نیازمند بررسی",not_provided:"اطلاعات کیفیت ثبت نشده",documented:"مدرک ثبت شده · نیازمند راستی‌آزمایی",specialist_verified:"بررسی‌شده توسط متخصص"};
const availabilityLabels:Record<string,string>={pre_harvest:"عرضه برنامه‌ریزی‌شده پیش از برداشت",ready_for_packaging:"قابل برنامه‌ریزی برای بسته‌بندی",ready_for_delivery:"آماده تحویل"};
const dateLabel=(value:string|null)=>value?new Date(value+"T12:00:00").toLocaleDateString("fa-IR"):"هنوز مشخص نشده";

export default function MarketIntelligenceWorkspace({userId,onOpenSpecialist}:{userId:string|null;onOpenSpecialist?:()=>void}){
 const[products,setProducts]=useState<ProductCard[]>([]);
 const[loading,setLoading]=useState(true);
 const[error,setError]=useState("");
 const[refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{
  if(!supabase||!userId){setProducts([]);setLoading(false);return;}
  setError("");
  const sellerResult=await db.from("marketplace_sellers").select("id").eq("owner_user_id",userId).eq("seller_type","farmer").eq("is_produce_market_profile",true).limit(1).maybeSingle();
  if(sellerResult.error){setError("دریافت فروشگاه محصولات مزرعه انجام نشد.");setLoading(false);return;}
  if(!sellerResult.data){setProducts([]);setLoading(false);return;}
  const [offerResult,farmResult]=await Promise.all([
   db.from("marketplace_produce_offers").select("id,farm_id,product_id,offer_status,availability_state,expected_quantity,reserved_quantity,unit_label,expected_ready_date,quality_evidence_status,farmer_approved_at").eq("seller_id",sellerResult.data.id).order("created_at",{ascending:false}).limit(50),
   db.from("farms").select("id,farm_name").eq("owner_user_id",userId).eq("status","active")
  ]);
  if(offerResult.error||farmResult.error){setError("دریافت اطلاعات محصولات و مزارع کامل نشد.");setLoading(false);return;}
  const offers=(offerResult.data||[]) as OfferRow[];
  const productIds=[...new Set(offers.map(x=>x.product_id))];
  if(!productIds.length){setProducts([]);setLoading(false);return;}
  const productResult=await db.from("marketplace_products").select("id,name,description,status,origin_country,origin_region,image_urls").in("id",productIds);
  if(productResult.error){setError("دریافت مشخصات محصولات انجام نشد.");setLoading(false);return;}
  const productMap=new Map((productResult.data||[]).map((p:ProductRow)=>[p.id,p]));
  const farmMap=new Map((farmResult.data||[]).map((f:any)=>[f.id,f.farm_name]));
  setProducts(offers.flatMap(offer=>{const product=productMap.get(offer.product_id);return product?[{...offer,product,farmName:farmMap.get(offer.farm_id)||"مزرعه ثبت‌شده"}]:[];}));
  setLoading(false);
 },[userId]);
 useEffect(()=>{void load();},[load]);
 async function refresh(){setRefreshing(true);setLoading(true);await load();setRefreshing(false);}
 return <section dir="rtl" style={{display:"grid",gap:18}}>
  <header className="page-heading">
   <span className="eyebrow">SARINA · EXPORT INTELLIGENCE</span>
   <h1>هوشمندی صادرات</h1>
   <p>از شناخت بازار تا آمادگی محصول؛ سارینا مسیر را روشن می‌کند و متخصص، اقدامات تخصصی را پیگیری می‌کند.</p>
  </header>

  <article className="panel" style={{padding:20,display:"grid",gap:10,background:"linear-gradient(135deg,#f0f8ef 0%,#fbf8ee 100%)",border:"1px solid #dcebd9"}}>
   <div style={{display:"flex",alignItems:"center",gap:9,color:"#2d6a42",fontWeight:700}}><Globe2 size={21}/> همراه شما در مسیر بازارهای داخلی و جهانی</div>
   <h2 style={{fontSize:22,margin:0,color:"#244d35"}}>شما لازم نیست متخصص صادرات باشید.</h2>
   <p style={{lineHeight:1.9,margin:0,color:"#45624d"}}>Manus بازار و منابع را بررسی می‌کند؛ SARINA نتیجه را ساده و متناسب با محصول شما توضیح می‌دهد؛ متخصص کیفیت، مدارک و اقدامات لازم را پیگیری می‌کند. تصمیم نهایی همیشه با شماست.</p>
   <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
    {["تحقیق مستند بازار","توضیح ساده و مرحله‌ای","پیگیری انسانی متخصص"].map(item=><span key={item} style={{padding:"6px 10px",borderRadius:18,background:"#ffffffc9",color:"#356447",fontSize:12}}>{item}</span>)}
   </div>
  </article>

  <section className="panel" style={{padding:18,display:"grid",gap:14}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
    <div><span className="eyebrow">پرونده محصولات شما</span><h2 style={{margin:"4px 0"}}>برای کدام محصول مسیر صادرات را بررسی کنیم؟</h2></div>
    <button className="admin-refresh" type="button" onClick={()=>void refresh()} disabled={loading||refreshing}><RefreshCw size={15}/> تازه‌سازی</button>
   </div>
   {error&&<div className="notice warning" role="alert">{error}</div>}
   {loading?<div className="empty-state">در حال دریافت محصولات مزرعه شما...</div>:products.length===0?<div className="empty-state"><Package size={30}/><strong>هنوز محصولی در فروشگاه محصولات مزرعه ثبت نشده است</strong><p>پس از ثبت محصول یا عرضه کشاورزی، مسیر بررسی بازار و آمادگی صادرات آن در اینجا نمایش داده می‌شود.</p></div>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,270px),1fr))",gap:12}}>
    {products.map(item=><article key={item.id} style={{border:"1px solid var(--border,#dce5dc)",borderRadius:14,padding:15,display:"grid",gap:9}}>
     <div style={{display:"flex",alignItems:"center",gap:9}}><span className="round-icon"><Leaf size={19}/></span><div><strong>{item.product.name}</strong><small style={{display:"block",color:"var(--muted,#64748b)"}}>{item.farmName}</small></div></div>
     <div style={{display:"flex",gap:7,flexWrap:"wrap"}}><span className="admin-status-chip">{offerLabels[item.offer_status]||item.offer_status}</span><span className="admin-status-chip">{availabilityLabels[item.availability_state]||item.availability_state}</span></div>
     <div style={{fontSize:13,lineHeight:1.8,color:"var(--muted,#64748b)"}}>
      <div>مقدار برنامه‌ریزی‌شده: {item.expected_quantity===null?"ثبت نشده":item.expected_quantity.toLocaleString("fa-IR")+" "+item.unit_label}</div>
      <div>زمان آمادگی: {dateLabel(item.expected_ready_date)}</div>
      <div>وضعیت شواهد کیفیت: {qualityLabels[item.quality_evidence_status]||"نیازمند بررسی"}</div>
     </div>
     <div style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:9,display:"grid",gap:6}}>
      <strong style={{fontSize:13}}>قدم بعدی در مسیر صادرات</strong>
      <div style={{display:"flex",alignItems:"center",gap:7,fontSize:13}}><CheckCircle2 size={15} color="#64804f"/> ثبت محصول در پرونده بازار</div>
      <div style={{display:"flex",alignItems:"center",gap:7,fontSize:13}}><ClipboardCheck size={15} color="#9a8245"/> بررسی کیفیت، استاندارد و مدارک توسط متخصص</div>
      <div style={{display:"flex",alignItems:"center",gap:7,fontSize:13}}><Truck size={15} color="#9a8245"/> بررسی بسته‌بندی و مسیر حمل‌ونقل</div>
     </div>
     {onOpenSpecialist&&<button type="button" onClick={onOpenSpecialist} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:7,width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit",cursor:"pointer"}}>پیگیری با متخصص <ArrowLeft size={15}/></button>}
    </article>)}
   </div>}
  </section>

  <section className="panel" style={{padding:18,display:"grid",gap:10}}>
   <div style={{display:"flex",alignItems:"center",gap:9}}><ShieldCheck size={20} color="#64804f"/><div><span className="eyebrow">متخصص همراه محصول</span><h2 style={{margin:"3px 0"}}>پیگیری تخصصی، نه فقط آموزش</h2></div></div>
   <p style={{lineHeight:1.9,margin:0}}>متخصص باید آمادگی کیفی محصول، مدارک و استانداردهای لازم را بررسی کند، موارد ناقص را مشخص کند و نتیجه هر اقدام را در پرونده ثبت کند. تا وقتی مسئولیت یک پرونده به متخصص واگذار و پذیرفته نشده باشد، SARINA آن را «در حال پیگیری» نشان نمی‌دهد.</p>
   {onOpenSpecialist&&<button type="button" onClick={onOpenSpecialist} style={{justifySelf:"start",display:"inline-flex",alignItems:"center",gap:7,padding:"9px 12px",borderRadius:10,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit",cursor:"pointer"}}>ورود به گفت‌وگو با متخصصان <ArrowLeft size={15}/></button>}
  </section>

  <details className="panel" style={{padding:16}}>
   <summary style={{cursor:"pointer",fontWeight:700}}>گزارش‌های پژوهشی و جزئیات تخصصی Manus</summary>
   <p style={{lineHeight:1.8,color:"var(--muted,#64748b)"}}>گزارش کامل، منابع، یافته‌ها و بررسی ساختاری SARINA در این بخش قرار دارد؛ متن تخصصی برای مراجعه و بررسی حفظ می‌شود و جایگزین توضیح ساده مراحل کار نیست.</p>
   <ManusReportInbox/>
  </details>

  <div className="notice" role="note" style={{lineHeight:1.9}}>
   <strong>اصل اعتماد:</strong> فرصت بازار با خریدار قطعی یکی نیست. قیمت خرده‌فروشی، آمار تجارت کلی و برآوردها از پیشنهاد خرید یا قیمت صادراتی جدا می‌مانند. الزامات قانونی فقط با منبع رسمی، تاریخ و انطباق محصول و کشور مبدأ/مقصد قابل تأیید هستند. پیش‌نویس Manus تا بررسی انسانی، توصیه تأییدشده محسوب نمی‌شود.
  </div>
 </section>;
}
