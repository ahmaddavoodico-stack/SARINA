import {useCallback,useEffect,useMemo,useState} from "react";
import type {FormEvent} from "react";
import {BadgeCheck,Calculator,PackagePlus,RefreshCw,Store,Truck} from "lucide-react";
import {supabase} from "../lib/supabase";
import ProductImagePicker from "./ProductImagePicker";
import FarmHouseholdProductsPanel from "./FarmHouseholdProductsPanel";
import FarmerOfferPricingPanel from "./FarmerOfferPricingPanel";
import ExportInquiryWorkspace from "./ExportInquiryWorkspace";

type Seller={id:string;display_name:string;description:string|null;country_code:string|null;region:string|null;city:string|null;contact_email:string|null;contact_phone:string|null;verification_status:string;verification_notes:string|null};
type Category={id:string;code:string;name_fa:string;market_section:string};
type Product={id:string;name:string;description:string|null;category_id:string;status:string;pricing_model:string;price:number|string|null;currency:string;unit_label:string;minimum_order_qty:number|string;minimum_export_qty:number|string|null;stock_qty:number|string|null;supply_mode:string;production_capacity_qty:number|string|null;production_lead_time_days:number|null;production_minimum_qty:number|string|null;production_notes:string|null;image_urls:unknown;specifications:Record<string,unknown>;origin_country:string|null;origin_region:string|null;quality_grade:string|null;harvest_at:string|null;created_at:string};
type Order={id:string;order_number:string;status:string;payment_status:string;fulfillment_status:string;total_amount:number|string;currency:string;placed_at:string};
type Quote={id:string;product_id:string|null;quantity:number|string|null;unit_label:string|null;message:string;status:string;seller_response:string|null;request_kind?:string;requested_delivery_date?:string|null;offer_quantity?:number|string|null;offer_unit_price?:number|string|null;offer_currency?:string|null;offer_unit_label?:string|null;offer_delivery_date?:string|null;offer_notes?:string|null;offer_status?:string|null;order_id?:string|null;created_at:string};
type OfferDraft={quantity:string;price:string;date:string;notes:string};

const db=supabase as any;
const supplyModeLabels:Record<string,string>={ready_stock:"فقط موجودی آماده",made_to_order:"تولید پس از سفارش",stock_and_made_to_order:"موجودی آماده + تولید سفارشی"};
const currencyLabels:Record<string,string>={IRR:"ریال",USD:"دلار",EUR:"یورو",AED:"درهم",TRY:"لیر",AZN:"منات"};
const statusLabels:Record<string,string>={pending:"در انتظار بررسی",verified:"تأییدشده",rejected:"نیازمند اصلاح",suspended:"تعلیق‌شده",draft:"پیش‌نویس",published:"منتشرشده",archived:"بایگانی‌شده",open:"در انتظار پاسخ",responded:"پاسخ داده‌شده",accepted:"پذیرفته‌شده",declined:"ردشده",closed:"بسته‌شده",awaiting_payment:"در انتظار پرداخت",paid:"پرداخت‌شده",cancelled:"لغوشده",processing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده"};

export default function FarmerStoreWorkspace({userId,enabled}:{userId:string;enabled:boolean}){
 const [seller,setSeller]=useState<Seller|null>(null);
 const [farmIds,setFarmIds]=useState<string[]>([]);
 const [categories,setCategories]=useState<Category[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [orders,setOrders]=useState<Order[]>([]);
 const [quotes,setQuotes]=useState<Quote[]>([]);
 const [quoteDrafts,setQuoteDrafts]=useState<Record<string,string>>({});
 const [offerDrafts,setOfferDrafts]=useState<Record<string,OfferDraft>>({});
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [sellerForm,setSellerForm]=useState({display_name:"",description:"",country_code:"",region:"",city:"",contact_email:"",contact_phone:""});
 const [productForm,setProductForm]=useState({name:"",description:"",category_id:"",pricing_model:"fixed",price:"",currency:"USD",unit_label:"unit",minimum_order_qty:"1",minimum_export_qty:"",stock_qty:"",supply_mode:"ready_stock",production_capacity_qty:"",production_lead_time_days:"",production_minimum_qty:"",production_notes:"",image_url:"",gallery_post_id:"",origin_country:"",origin_region:"",quality_grade:"",harvest_at:"",variety:""});
 const [showProductForm,setShowProductForm]=useState(false);
 const [pricingProductId,setPricingProductId]=useState<string|null>(null);
 const [editingProductId,setEditingProductId]=useState<string|null>(null);

 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال پایگاه داده در این محیط پیکربندی نشده است.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const own=await db.from("marketplace_sellers").select("id,display_name,description,country_code,region,city,contact_email,contact_phone,verification_status,verification_notes").eq("owner_user_id",userId).eq("seller_type","farmer").maybeSingle();
   if(own.error)throw own.error;
   setSeller(own.data as Seller|null);
   const farm=await db.from("farms").select("id").eq("owner_user_id",userId).order("created_at",{ascending:false});if(farm.error)throw farm.error;setFarmIds((farm.data||[]).map((row:any)=>row.id));
   const cats=await db.from("marketplace_categories").select("id,code,name_fa,market_section").eq("market_section","farmer_products").eq("is_active",true).order("sort_order",{ascending:true});
   if(cats.error)throw cats.error;
   setCategories((cats.data||[]) as Category[]);
   if(own.data){
    setSellerForm({display_name:own.data.display_name||"",description:own.data.description||"",country_code:own.data.country_code||"",region:own.data.region||"",city:own.data.city||"",contact_email:own.data.contact_email||"",contact_phone:own.data.contact_phone||""});
    const [p,o,q]=await Promise.all([
     db.from("marketplace_products").select("id,name,description,category_id,status,pricing_model,price,currency,unit_label,minimum_order_qty,minimum_export_qty,stock_qty,supply_mode,production_capacity_qty,production_lead_time_days,production_minimum_qty,production_notes,image_urls,specifications,origin_country,origin_region,quality_grade,harvest_at,created_at").eq("seller_id",own.data.id).order("created_at",{ascending:false}).limit(100),
     db.from("marketplace_orders").select("id,order_number,status,payment_status,fulfillment_status,total_amount,currency,placed_at").eq("seller_id",own.data.id).order("placed_at",{ascending:false}).limit(50),
     db.from("marketplace_quote_requests").select("id,product_id,quantity,unit_label,message,status,seller_response,request_kind,requested_delivery_date,offer_quantity,offer_unit_price,offer_currency,offer_unit_label,offer_delivery_date,offer_notes,offer_status,order_id,created_at").eq("seller_id",own.data.id).order("created_at",{ascending:false}).limit(50)
    ]);
    if(p.error)throw p.error;if(o.error)throw o.error;if(q.error)throw q.error;
    setProducts((p.data||[]) as Product[]);setOrders((o.data||[]) as Order[]);setQuotes((q.data||[]) as Quote[]);
   }else{setProducts([]);setOrders([]);setQuotes([]);}
  }catch(e){setError(e instanceof Error?e.message:"دریافت اطلاعات فروشگاه انجام نشد.");}
  finally{setLoading(false);}
 },[userId]);

 useEffect(()=>{if(enabled)void load();else setLoading(false);},[enabled,load]);
 const verified=seller?.verification_status==="verified";
 const publishedCount=useMemo(()=>products.filter(p=>p.status==="published").length,[products]);

 async function createSeller(e:FormEvent){
  e.preventDefault();if(!supabase||!enabled)return;
  setBusy(true);setError("");setNotice("");
  try{
   const displayName=sellerForm.display_name.trim();
    const {data:available,error:availabilityError}=await db.rpc("marketplace_check_seller_name_available",{p_name:displayName,p_exclude_seller_id:null});
    if(availabilityError)throw availabilityError;
    if(available!==true)throw new Error("این نام فروشگاه قبلاً در SARINA ثبت شده است؛ لطفاً نام یکتای دیگری انتخاب کن.");
    const {error}=await db.from("marketplace_sellers").insert({seller_type:"farmer",owner_user_id:userId,display_name:displayName,description:sellerForm.description.trim()||null,country_code:sellerForm.country_code.trim().toUpperCase()||null,region:sellerForm.region.trim()||null,city:sellerForm.city.trim()||null,contact_email:sellerForm.contact_email.trim()||null,contact_phone:sellerForm.contact_phone.trim()||null}).select("id").single();
    if(error?.code==="23505")throw new Error("این نام فروشگاه هم‌زمان توسط حساب دیگری ثبت شد؛ لطفاً نام یکتای دیگری انتخاب کن.");
    if(error)throw error;
   setNotice("درخواست ایجاد فروشگاه ثبت شد. پس از بررسی و تأیید فروشنده، امکان انتشار محصولات فعال می‌شود.");
   await load();
  }catch(e){setError((e as any)?.code==="23505"?"این نام فروشگاه قبلاً ثبت شده است؛ لطفاً نام یکتای دیگری انتخاب کن.":e instanceof Error?e.message:"ثبت درخواست فروشگاه انجام نشد.");}
  finally{setBusy(false);}
 }

 async function saveProduct(e:FormEvent){
  e.preventDefault();if(!supabase||!seller)return;
  const price=productForm.pricing_model==="fixed"?Number(productForm.price):null;
  if(productForm.pricing_model==="fixed"&&(!Number.isFinite(price)||price!<=0)){setError("برای فروش با قیمت ثابت، مبلغ معتبر وارد کنید.");return;}
  if(productForm.pricing_model==="fixed"&&productForm.supply_mode==="ready_stock"&&productForm.stock_qty.trim()===""){setError("برای فروش فوری با قیمت ثابت، مقدار موجودی را وارد کنید.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   let imageUrls: string[]=[];
   if(productForm.image_url.trim()){const url=new URL(productForm.image_url.trim());if(url.protocol!=="https:")throw new Error("نشانی تصویر باید با HTTPS آغاز شود.");imageUrls=[url.toString()];}
   const payload={seller_id:seller.id,category_id:productForm.category_id,market_section:"farmer_products",name:productForm.name.trim(),description:productForm.description.trim()||null,specifications:{variety:productForm.variety.trim()||null},origin_country:productForm.origin_country.trim().toUpperCase()||seller.country_code||null,origin_region:productForm.origin_region.trim()||null,quality_grade:productForm.quality_grade.trim()||null,harvest_at:productForm.harvest_at||null,pricing_model:productForm.pricing_model,price,currency:productForm.currency,unit_label:productForm.unit_label.trim()||"unit",minimum_order_qty:Number(productForm.minimum_order_qty)||1,minimum_export_qty:productForm.minimum_export_qty.trim()===""?null:Number(productForm.minimum_export_qty),stock_qty:productForm.stock_qty.trim()===""?null:Number(productForm.stock_qty),supply_mode:productForm.supply_mode,production_capacity_qty:productForm.production_capacity_qty.trim()===""?null:Number(productForm.production_capacity_qty),production_lead_time_days:productForm.production_lead_time_days.trim()===""?null:Number(productForm.production_lead_time_days),production_minimum_qty:productForm.production_minimum_qty.trim()===""?null:Number(productForm.production_minimum_qty),production_notes:productForm.production_notes.trim()||null,image_urls:imageUrls};
   const result=editingProductId
    ?await db.from("marketplace_products").update(payload).eq("id",editingProductId).eq("seller_id",seller.id).select("id").single()
    :await db.from("marketplace_products").insert({...payload,status:"draft",regulated:false,regulatory_metadata:{}}).select("id").single();
   if(result.error)throw result.error;
   const savedProductId=editingProductId||result.data?.id;if(!savedProductId)throw new Error("شناسه محصول ذخیره‌شده دریافت نشد.");
   const {error:unlinkError}=await db.from("marketplace_product_gallery_images").delete().eq("product_id",savedProductId);if(unlinkError)throw unlinkError;
   if(productForm.gallery_post_id){const {error:linkError}=await db.from("marketplace_product_gallery_images").insert({product_id:savedProductId,gallery_post_id:productForm.gallery_post_id});if(linkError)throw linkError;}
   setProductForm({name:"",description:"",category_id:"",pricing_model:"fixed",price:"",currency:"USD",unit_label:"unit",minimum_order_qty:"1",minimum_export_qty:"",stock_qty:"",supply_mode:"ready_stock",production_capacity_qty:"",production_lead_time_days:"",production_minimum_qty:"",production_notes:"",image_url:"",gallery_post_id:"",origin_country:"",origin_region:"",quality_grade:"",harvest_at:"",variety:""});
   setEditingProductId(null);setShowProductForm(false);setNotice(editingProductId?"تغییرات محصول ذخیره شد.":"محصول به‌صورت پیش‌نویس ذخیره شد.");await load();
  }catch(e){const detail=e&&typeof e==="object"&&"message" in e?String((e as any).message):e instanceof Error?e.message:"";setError(detail?"ثبت محصول انجام نشد: "+detail:"ثبت محصول انجام نشد.");}
  finally{setBusy(false);}
 }

 async function editProduct(product:Product){
  const {data:galleryLink}=await db.from("marketplace_product_gallery_images").select("gallery_post_id").eq("product_id",product.id).limit(1).maybeSingle();
  const image=Array.isArray(product.image_urls)?product.image_urls.find(x=>typeof x==="string") as string|undefined:"";
  setEditingProductId(product.id);setProductForm({name:product.name,description:product.description||"",category_id:product.category_id,pricing_model:product.pricing_model,price:product.price===null?"":String(product.price),currency:product.currency,unit_label:product.unit_label,minimum_order_qty:String(product.minimum_order_qty),minimum_export_qty:product.minimum_export_qty===null?"":String(product.minimum_export_qty),stock_qty:product.stock_qty===null?"":String(product.stock_qty),supply_mode:product.supply_mode||"ready_stock",production_capacity_qty:product.production_capacity_qty===null?"":String(product.production_capacity_qty),production_lead_time_days:product.production_lead_time_days===null?"":String(product.production_lead_time_days),production_minimum_qty:product.production_minimum_qty===null?"":String(product.production_minimum_qty),production_notes:product.production_notes||"",image_url:image||"",gallery_post_id:galleryLink?.gallery_post_id||"",origin_country:product.origin_country||"",origin_region:product.origin_region||"",quality_grade:product.quality_grade||"",harvest_at:product.harvest_at||"",variety:typeof product.specifications?.variety==="string"?product.specifications.variety:""});setShowProductForm(true);
 }
 async function submitProductionOffer(quote:Quote){
  if(!supabase||!seller)return;
  const product=products.find(p=>p.id===quote.product_id);
  const draft=offerDrafts[quote.id]||{quantity:String(quote.quantity||""),price:product?.price===null||product?.price===undefined?"":String(product.price),date:quote.requested_delivery_date||"",notes:""};
  const quantity=Number(draft.quantity),price=Number(draft.price);
  if(!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(price)||price<=0||!draft.date){setError("مقدار، قیمت واحد و تاریخ تحویل را کامل و معتبر وارد کنید.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const {error}=await db.rpc("submit_marketplace_custom_production_offer",{p_quote_request_id:quote.id,p_offer_quantity:quantity,p_unit_price:price,p_delivery_date:draft.date,p_notes:draft.notes.trim()||null});
   if(error)throw error;
   setNotice("پیشنهاد ساختاریافته برای خریدار ارسال شد و در همان گفت‌وگو قابل مشاهده است.");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"ارسال پیشنهاد تولید سفارشی انجام نشد.");}
  finally{setBusy(false);}
 }
 async function respondToQuote(quote:Quote,decision:"responded"|"declined"){
  if(!supabase||!seller)return;
  const response=(quoteDrafts[quote.id]||"").trim();
  if(decision==="responded"&&response.length<3){setError("برای پاسخ به درخواست، توضیح کوتاهی بنویسید.");return;}
  setBusy(true);setError("");setNotice("");
  try{const {error}=await db.rpc("respond_marketplace_quote_request",{p_quote_request_id:quote.id,p_message:response,p_decision:decision});if(error)throw error;setNotice(decision==="responded"?"پاسخ شما در گفت‌وگوی خریدار ثبت شد.":"رد درخواست همراه با پیام در گفت‌وگوی خریدار ثبت شد.");await load();}
  catch(e){setError(e instanceof Error?e.message:"ثبت پاسخ درخواست قیمت انجام نشد.");}
  finally{setBusy(false);}
 }

 async function updateProductStatus(product:Product,status:"published"|"draft"){
  if(!supabase||!seller)return;
  setBusy(true);setError("");setNotice("");
  try{const {error}=await db.from("marketplace_products").update({status,published_at:status==="published"?new Date().toISOString():null}).eq("id",product.id).eq("seller_id",seller.id);if(error)throw error;setNotice(status==="published"?"درخواست انتشار محصول ثبت شد.":"محصول به پیش‌نویس بازگردانده شد.");await load();}
  catch(e){setError(e instanceof Error?e.message:"تغییر وضعیت محصول انجام نشد.");}
  finally{setBusy(false);}
 }

 if(!enabled)return <section className="specialist-store" dir="rtl"><FarmHouseholdProductsPanel userId={userId} onPublished={()=>void load()}/><div className="specialist-store-empty"><Store size={34}/><h2>فروش محصولات کشاورزی</h2><p>برای عرضه در بازارگاه، ثبت‌نام فروشندگی جداگانه لازم است؛ اما ثبت و مدیریت محصولات جانبی خانواده در پرونده مزرعه در دسترس شماست.</p></div></section>;
 return <section className="specialist-store" dir="rtl">
  <FarmHouseholdProductsPanel userId={userId} onPublished={()=>void load()}/>
  <div className="specialist-store-heading"><div><span>محصولات تولیدی مزرعه شما</span><h2><Store size={24}/> فروشگاه من</h2><p>محصولات تولیدی خود را ثبت کنید و پس از تأیید فروشندگی، آن‌ها را در بازارگاه SARINA عرضه کنید.</p></div><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> به‌روزرسانی</button></div>
  <div className="specialist-store-trust"><BadgeCheck size={18}/><span>ایجاد فروشگاه به‌معنای تأیید فروشندگی نیست. انتشار کالا پس از تأیید فروشنده و بررسی الزامات محصول انجام می‌شود؛ پرداخت آنلاین هنوز فعال نیست.</span></div>
  {error&&<div className="specialist-store-alert" role="alert">{error}</div>}{notice&&<div className="specialist-store-notice">{notice}</div>}
  {loading?<div className="specialist-store-empty">در حال دریافت اطلاعات فروشگاه...</div>:!seller?<div className="specialist-store-panel"><h3>ثبت‌نام فروشنده محصولات کشاورزی</h3><p>اطلاعات اولیه فروشگاه را ثبت کنید. درخواست شما در وضعیت «در انتظار بررسی» قرار می‌گیرد.</p><form className="specialist-store-form" onSubmit={createSeller}>
   <label>نام نمایشی مزرعه یا تولیدکننده<input required minLength={2} maxLength={120} value={sellerForm.display_name} onChange={e=>setSellerForm({...sellerForm,display_name:e.target.value})} placeholder="نامی که خریداران می‌بینند"/></label>
   <label>معرفی فروشگاه<textarea rows={3} value={sellerForm.description} onChange={e=>setSellerForm({...sellerForm,description:e.target.value})} placeholder="محصولات تولیدی و ظرفیت عرضه مزرعه"/></label>
   <label>کشور (کد دوحرفی)<input maxLength={2} value={sellerForm.country_code} onChange={e=>setSellerForm({...sellerForm,country_code:e.target.value})} placeholder="مثلاً IR یا AZ"/></label>
   <label>استان / منطقه<input value={sellerForm.region} onChange={e=>setSellerForm({...sellerForm,region:e.target.value})}/></label>
   <label>شهر<input value={sellerForm.city} onChange={e=>setSellerForm({...sellerForm,city:e.target.value})}/></label>
   <label>ایمیل تماس<input type="email" value={sellerForm.contact_email} onChange={e=>setSellerForm({...sellerForm,contact_email:e.target.value})}/></label>
   <label>تلفن تماس<input value={sellerForm.contact_phone} onChange={e=>setSellerForm({...sellerForm,contact_phone:e.target.value})}/></label>
   <button type="submit" disabled={busy}>{busy?"در حال ثبت...":"ثبت درخواست ایجاد فروشگاه"}</button>
  </form></div>:<>
   <div className="specialist-store-stats"><article><small>وضعیت فروشندگی</small><strong>{statusLabels[seller.verification_status]||seller.verification_status}</strong></article><article><small>محصولات منتشرشده</small><strong>{publishedCount.toLocaleString("fa-IR")}</strong></article><article><small>کل محصولات</small><strong>{products.length.toLocaleString("fa-IR")}</strong></article><article><small>سفارش‌های دریافتی</small><strong>{orders.length.toLocaleString("fa-IR")}</strong></article></div>
   {seller.verification_status!=="verified"&&<div className="specialist-store-pending"><strong>فروشگاه شما هنوز تأیید نشده است</strong><p>{seller.verification_notes||"پس از بررسی اطلاعات فروشگاه، نتیجه در همین بخش نمایش داده می‌شود. تا آن زمان می‌توانید محصولات را به‌صورت پیش‌نویس ثبت کنید."}</p></div>}
   <div className="specialist-store-actions"><div><h3>محصولات فروشگاه</h3><p>محصولات اینجا پس از تأیید و انتشار در بخش محصولات کشاورزان نمایش داده می‌شوند.</p></div><button type="button" onClick={()=>{setShowProductForm(v=>!v);if(showProductForm){setEditingProductId(null);setProductForm({name:"",description:"",category_id:"",pricing_model:"fixed",price:"",currency:"USD",unit_label:"unit",minimum_order_qty:"1",minimum_export_qty:"",stock_qty:"",supply_mode:"ready_stock",production_capacity_qty:"",production_lead_time_days:"",production_minimum_qty:"",production_notes:"",image_url:"",gallery_post_id:"",origin_country:"",origin_region:"",quality_grade:"",harvest_at:"",variety:""});}}}><PackagePlus size={16}/>{showProductForm?"بستن فرم":"افزودن محصول"}</button></div>
   {showProductForm&&<form className="specialist-store-form specialist-store-panel" onSubmit={saveProduct}><h3>{editingProductId?"ویرایش محصول":"ثبت محصول جدید"}</h3>
    <label>نام محصول<input required minLength={2} maxLength={160} value={productForm.name} onChange={e=>setProductForm({...productForm,name:e.target.value})}/></label>
    <label>دسته‌بندی<select required value={productForm.category_id} onChange={e=>setProductForm({...productForm,category_id:e.target.value})}><option value="">انتخاب دسته‌بندی</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_fa}</option>)}</select></label>
    <label>شرح محصول<textarea rows={3} value={productForm.description} onChange={e=>setProductForm({...productForm,description:e.target.value})}/></label>
    <label>منطقه تولید<input value={productForm.origin_region} onChange={e=>setProductForm({...productForm,origin_region:e.target.value})} placeholder="استان، شهرستان یا منطقه"/></label>
    <label>کد کشور مبدأ<input maxLength={2} value={productForm.origin_country} onChange={e=>setProductForm({...productForm,origin_country:e.target.value})} placeholder="مثلاً IR"/></label>
    <label>رقم یا گونه محصول<input value={productForm.variety} onChange={e=>setProductForm({...productForm,variety:e.target.value})} placeholder="مثلاً رقم خرما یا نوع محصول"/></label>
    <label>درجه کیفیت اعلامی فروشنده<input value={productForm.quality_grade} onChange={e=>setProductForm({...productForm,quality_grade:e.target.value})} placeholder="درجه یا توصیف کیفیت"/></label>
    <label>تاریخ برداشت (اختیاری)<input type="date" value={productForm.harvest_at} onChange={e=>setProductForm({...productForm,harvest_at:e.target.value})}/></label>
    <div className="specialist-store-field"><span>تصویر محصول</span><ProductImagePicker sellerId={seller.id} farmIds={farmIds} value={productForm.image_url} selectedGalleryPostId={productForm.gallery_post_id} onGalleryPostChange={gallery_post_id=>setProductForm(current=>({...current,gallery_post_id}))} categoryCode={categories.find(c=>c.id===productForm.category_id)?.code} onChange={image_url=>setProductForm(current=>({...current,image_url}))} disabled={busy}/></div>
    <label>مدل قیمت<select value={productForm.pricing_model} onChange={e=>setProductForm({...productForm,pricing_model:e.target.value})}><option value="fixed">قیمت ثابت</option><option value="request_quote">استعلام قیمت</option></select></label>
    {productForm.pricing_model==="fixed"&&<label>قیمت<input type="number" min="0.01" step="0.01" required value={productForm.price} onChange={e=>setProductForm({...productForm,price:e.target.value})}/></label>}
    <label>ارز<select value={productForm.currency} onChange={e=>setProductForm({...productForm,currency:e.target.value})}>{Object.keys(currencyLabels).map(k=><option key={k} value={k}>{currencyLabels[k]} ({k})</option>)}</select></label>
    <label>واحد فروش<input required value={productForm.unit_label} onChange={e=>setProductForm({...productForm,unit_label:e.target.value})} placeholder="کیلوگرم، بسته، عدد..."/></label>
    <label>حداقل مقدار سفارش داخلی<input type="number" min="0.01" step="0.01" required value={productForm.minimum_order_qty} onChange={e=>setProductForm({...productForm,minimum_order_qty:e.target.value})}/></label>
    <label>حداقل مقدار صادراتی (واحد فروش)<input type="number" min="0.01" step="0.01" value={productForm.minimum_export_qty} onChange={e=>setProductForm({...productForm,minimum_export_qty:e.target.value})} placeholder="برای فعال‌کردن درخواست صادرات وارد کنید"/><small>این مقدار مستقل از حداقل سفارش داخلی است. تا زمانی که تعیین نشود، درخواست صادراتی این محصول پذیرفته نمی‌شود.</small></label>
    <label>موجودی آماده {productForm.pricing_model==="fixed"?"(برای فروش فوری؛ در تولید سفارشی می‌تواند صفر باشد)":"(اختیاری)"}<input type="number" min="0" step="0.01" required={productForm.pricing_model==="fixed"&&productForm.supply_mode==="ready_stock"} value={productForm.stock_qty} onChange={e=>setProductForm({...productForm,stock_qty:e.target.value})}/></label>
    <label>نحوه تأمین محصول<select value={productForm.supply_mode} onChange={e=>setProductForm({...productForm,supply_mode:e.target.value})}><option value="ready_stock">فقط موجودی آماده</option><option value="made_to_order">تولید پس از سفارش</option><option value="stock_and_made_to_order">موجودی آماده + تولید سفارشی</option></select></label>
    {productForm.supply_mode!=="ready_stock"&&<>
     <label>ظرفیت تولید در هر نوبت<input type="number" min="0" step="0.01" value={productForm.production_capacity_qty} onChange={e=>setProductForm({...productForm,production_capacity_qty:e.target.value})} placeholder="مثلاً ۱۰۰"/></label>
     <label>زمان آماده‌سازی (روز)<input type="number" min="0" max="365" step="1" value={productForm.production_lead_time_days} onChange={e=>setProductForm({...productForm,production_lead_time_days:e.target.value})} placeholder="مثلاً ۷"/></label>
     <label>حداقل مقدار تولید سفارشی<input type="number" min="0.01" step="0.01" value={productForm.production_minimum_qty} onChange={e=>setProductForm({...productForm,production_minimum_qty:e.target.value})}/></label>
     <label>توضیح کوتاه درباره تولید<textarea rows={2} value={productForm.production_notes} onChange={e=>setProductForm({...productForm,production_notes:e.target.value})} placeholder="مثلاً تولید پس از تأیید سفارش آغاز می‌شود."/></label>
    </>}
    <button type="submit" disabled={busy||!categories.length}>{busy?"در حال ذخیره...":editingProductId?"ذخیره تغییرات":"ذخیره پیش‌نویس محصول"}</button>
   </form>}
   <div className="specialist-store-list">{products.map(p=><article key={p.id}><div><strong>{p.name}</strong><p>{p.description||"بدون توضیحات"} · {p.pricing_model==="request_quote"?"قیمت با استعلام":Number(p.price||0).toLocaleString("fa-IR")+" "+(currencyLabels[p.currency]||p.currency)} / {p.unit_label}</p><small>{[p.origin_region,p.origin_country].filter(Boolean).length?"مبدأ اعلامی: "+[p.origin_region,p.origin_country].filter(Boolean).join(" · "):"مبدأ ثبت نشده"}{p.quality_grade?" · کیفیت اعلامی: "+p.quality_grade:""}</small><small>{statusLabels[p.status]||p.status} · {supplyModeLabels[p.supply_mode||"ready_stock"]} · {new Date(p.created_at).toLocaleDateString("fa-IR")}</small>
    {p.supply_mode!=="ready_stock"&&<small>ظرفیت تولید: {p.production_capacity_qty===null?"ثبت نشده":Number(p.production_capacity_qty).toLocaleString("fa-IR")+" "+p.unit_label} · زمان آماده‌سازی: {p.production_lead_time_days===null?"ثبت نشده":Number(p.production_lead_time_days).toLocaleString("fa-IR")+" روز"}</small>}</div><div className="specialist-store-row-actions"><button type="button" disabled={busy} onClick={()=>editProduct(p)}>ویرایش</button><button type="button" disabled={busy} aria-expanded={pricingProductId===p.id} onClick={()=>setPricingProductId(current=>current===p.id?null:p.id)}><Calculator size={14}/> قیمت منصفانه</button>{p.status==="published"?<button type="button" disabled={busy} onClick={()=>void updateProductStatus(p,"draft")}>بازگردانی به پیش‌نویس</button>:<button type="button" disabled={busy||!verified} title={!verified?"انتشار پس از تأیید فروشنده فعال می‌شود":""} onClick={()=>void updateProductStatus(p,"published")}>انتشار در بازارگاه</button>}</div>{pricingProductId===p.id&&<FarmerOfferPricingPanel productId={p.id} sellerId={seller.id} unitLabel={p.unit_label} defaultCurrency={p.currency}/>}</article>)}{products.length===0&&<div className="specialist-store-empty">هنوز محصولی ثبت نشده است. می‌توانید اولین محصول را به‌صورت پیش‌نویس اضافه کنید.</div>}</div>
   <div className="specialist-store-actions"><div><h3>درخواست‌های خریداران</h3><p>پاسخ شما مستقیماً در گفت‌وگوی همان خریدار ثبت می‌شود و می‌توانید ادامه مذاکره را از صندوق پیام‌ها دنبال کنید.</p></div></div>
   <div className="specialist-store-quotes">{quotes.map(q=><article key={q.id}><div><strong>{products.find(p=>p.id===q.product_id)?.name||"درخواست عمومی قیمت"}</strong><small>{new Date(q.created_at).toLocaleDateString("fa-IR")} · {q.request_kind==="custom_production"?"درخواست تولید سفارشی":"استعلام قیمت"} · {statusLabels[q.status]||q.status}</small>
    {q.requested_delivery_date&&<small>تاریخ درخواستی خریدار: {new Date(q.requested_delivery_date+"T12:00:00").toLocaleDateString("fa-IR")}</small>}</div><p>{q.message}</p>{q.quantity&&<small>مقدار درخواستی: {Number(q.quantity).toLocaleString("fa-IR")} {q.unit_label||""}</small>}{q.request_kind==="custom_production"&&q.offer_status==="pending"?<div className="specialist-store-quote-response"><strong>پیشنهاد شما در انتظار پاسخ خریدار است.</strong><p>{Number(q.offer_quantity).toLocaleString("fa-IR")} {q.offer_unit_label} · {Number(q.offer_unit_price).toLocaleString("fa-IR")} {currencyLabels[q.offer_currency||""]||q.offer_currency} برای هر واحد</p><p>زمان تحویل: {q.offer_delivery_date?new Date(q.offer_delivery_date+"T12:00:00").toLocaleDateString("fa-IR"):"—"}</p>{q.offer_notes&&<p>{q.offer_notes}</p>}</div>:q.request_kind==="custom_production"&&q.status==="accepted"?<p className="specialist-store-quote-response">پیشنهاد پذیرفته شد و سفارش ثبت شده است. شناسه سفارش: {q.order_id||"ثبت‌شده"}</p>:q.request_kind==="custom_production"&&!q.offer_status&&["open","responded"].includes(q.status)?(()=>{const product=products.find(p=>p.id===q.product_id);const draft=offerDrafts[q.id]||{quantity:String(q.quantity||""),price:product?.price===null||product?.price===undefined?"":String(product.price),date:q.requested_delivery_date||"",notes:""};return <div className="specialist-store-offer-form"><strong>پیشنهاد تولید سفارشی</strong><label>مقدار پیشنهادی<input type="number" min="0.01" step="0.01" value={draft.quantity} onChange={e=>setOfferDrafts(current=>({...current,[q.id]:{...draft,quantity:e.target.value}}))}/></label><label>قیمت هر واحد ({currencyLabels[product?.currency||""]||product?.currency||"ارز محصول"})<input type="number" min="0.01" step="0.01" value={draft.price} onChange={e=>setOfferDrafts(current=>({...current,[q.id]:{...draft,price:e.target.value}}))}/></label><label>تاریخ پیشنهادی تحویل<input type="date" min={new Date().toISOString().slice(0,10)} value={draft.date} onChange={e=>setOfferDrafts(current=>({...current,[q.id]:{...draft,date:e.target.value}}))}/></label><label>توضیحات تکمیلی (اختیاری)<textarea rows={2} maxLength={1500} value={draft.notes} onChange={e=>setOfferDrafts(current=>({...current,[q.id]:{...draft,notes:e.target.value}}))} placeholder="شرایط تولید یا تحویل..."/></label><div className="specialist-store-row-actions"><button type="button" disabled={busy} onClick={()=>void submitProductionOffer(q)}>ارسال پیشنهاد برای خریدار</button><button type="button" disabled={busy} onClick={()=>void respondToQuote(q,"declined")}>رد درخواست</button></div></div>;})():q.status==="open"?<><textarea rows={2} value={quoteDrafts[q.id]||""} onChange={e=>setQuoteDrafts({...quoteDrafts,[q.id]:e.target.value})} placeholder="پاسخ خود را بنویسید."/><div className="specialist-store-row-actions"><button type="button" disabled={busy} onClick={()=>void respondToQuote(q,"responded")}>ارسال پاسخ</button><button type="button" disabled={busy} onClick={()=>void respondToQuote(q,"declined")}>رد درخواست</button></div></>:q.seller_response&&<p className="specialist-store-quote-response">{q.seller_response}</p>}</article>)}{quotes.length===0&&<div className="specialist-store-empty">هنوز درخواست استعلام قیمتی دریافت نکرده‌اید.</div>}</div>
   <div className="specialist-store-actions"><div><h3><Truck size={18}/> سفارش‌های دریافتی</h3><p>سفارش‌های مربوط به فروشگاه شما پس از ثبت توسط خریداران در این بخش دیده می‌شوند.</p></div></div>
   <div className="specialist-store-list">{orders.map(o=><article key={o.id}><div><strong>سفارش {o.order_number}</strong><p>{Number(o.total_amount).toLocaleString("fa-IR")} {currencyLabels[o.currency]||o.currency}</p><small>{statusLabels[o.status]||o.status} · پرداخت: {statusLabels[o.payment_status]||o.payment_status} · {new Date(o.placed_at).toLocaleDateString("fa-IR")}</small></div></article>)}{orders.length===0&&<div className="specialist-store-empty">هنوز سفارشی برای این فروشگاه ثبت نشده است.</div>}</div>
    <ExportInquiryWorkspace mode="farmer" userId={userId}/>
  </>}
 </section>;
}
