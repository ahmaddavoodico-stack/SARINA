import {useEffect,useMemo,useState} from "react";
import {BadgeCheck,Leaf,PackageSearch,RefreshCw,Search,ShieldCheck,ShoppingBag,ShoppingCart,Store} from "lucide-react";
import {supabase} from "../lib/supabase";
import MarketplaceBuyerWorkspace from "./MarketplaceBuyerWorkspace";
import FarmerProduceMarketWorkspace from "./FarmerProduceMarketWorkspace";

type Category={id:string;code:string;name_fa:string;name_en:string;market_section:string;sort_order:number};
type Product={id:string;seller_id:string;category_id:string;market_section:string;name:string;description:string|null;specifications:Record<string,unknown>;pricing_model:string;price:number|string|null;currency:string;unit_label:string;minimum_order_qty:number|string;stock_qty:number|string|null;reserved_qty:number|string;origin_country:string|null;origin_region:string|null;quality_grade:string|null;image_urls:unknown;regulated:boolean;regulatory_status:string;regulatory_reviewed_at:string|null;is_sarina_premium:boolean};
type Seller={id:string;display_name:string;seller_type:string;country_code:string|null;region:string|null;city:string|null;verification_status:string};
type FarmCrop={crop_id:string;crop_label:string|null;variety_label:string|null;crop_role:string};
type ProductFit={score:number;cropMatches:string[];topicMatches:string[]};
function matchText(value:string){return value.toLocaleLowerCase().replace(/[ي]/g,"ی").replace(/[ك]/g,"ک").replace(/[ـ\u064B-\u065F]/g,"").replace(/[،؛,;.!؟?()\[\]{}]/g," ").replace(/\s+/g," ").trim();}
function getProductFit(product:Product,crops:string[],recommendations:string[]):ProductFit{
 const specs=product.specifications||{};
 const compatible=Array.isArray(specs.compatible_crops)?specs.compatible_crops.filter((x):x is string=>typeof x==="string"):[];
 const topics=Array.isArray(specs.support_topics)?specs.support_topics.filter((x):x is string=>typeof x==="string"):[];
 const cropMatches=compatible.filter(tag=>{const target=matchText(tag);return target.length>1&&crops.some(crop=>{const value=matchText(crop);return value.length>1&&(value.includes(target)||target.includes(value));});}).slice(0,3);
 const topicMatches=topics.filter(topic=>{const target=matchText(topic);return target.length>2&&recommendations.some(text=>text.includes(target));}).slice(0,3);
 return {score:cropMatches.length*3+topicMatches.length*2,cropMatches,topicMatches};
}

const currencyLabels:Record<string,string>={IRR:"ریال",USD:"دلار",EUR:"یورو",AED:"درهم",TRY:"لیر",AZN:"منات"};

function categorySymbol(category:Category){
 const value=(category.name_fa+" "+category.code).toLocaleLowerCase();
 if(/seed|بذر|نهال/.test(value))return "🌱";
 if(/fert|nutri|کود|تغذیه/.test(value))return "🪴";
 if(/crop_protection|protect|سم|آفت|حفاظت/.test(value))return "🛡️";
 if(/irrig|water|آبیاری|آب/.test(value))return "💧";
 if(/equip|machine|تجهیز|ماشین|ابزار/.test(value))return "🚜";
 if(/soil|خاک/.test(value))return "🟤";
 return "🌿";
}
function safeImage(value:unknown):string|null{
 const candidate=Array.isArray(value)?value.find(item=>typeof item==="string"):null;
 if(typeof candidate!=="string")return null;
 try{const url=new URL(candidate);return url.protocol==="https:"?url.toString():null;}catch{return null;}
}
function formatPrice(value:number|string|null,currency:string,unit:string){
 if(value===null||value===undefined)return "قیمت با استعلام";
 const amount=Number(value);if(!Number.isFinite(amount))return "قیمت با استعلام";
 return amount.toLocaleString("fa-IR",{maximumFractionDigits:2})+" "+(currencyLabels[currency]||currency)+" / "+unit;
}

export default function MarketplaceWorkspace({userId,role="farmer"}:{userId:string|null;role?:string}){
 const[view,setView]=useState<"catalog"|"buyer"|"produce">("catalog");
 const[categories,setCategories]=useState<Category[]>([]);
 const[products,setProducts]=useState<Product[]>([]);
 const[sellers,setSellers]=useState<Record<string,Seller>>({});
 const[categoryId,setCategoryId]=useState("all");
 const[search,setSearch]=useState("");
 const[loading,setLoading]=useState(true);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");
 const[cartBusy,setCartBusy]=useState(false);
 const[quoteProductId,setQuoteProductId]=useState<string|null>(null);
 const[quoteQuantity,setQuoteQuantity]=useState("1");
 const[quoteMessage,setQuoteMessage]=useState("");
 const[refreshedAt,setRefreshedAt]=useState<Date|null>(null);
 const[farmCropLabels,setFarmCropLabels]=useState<string[]>([]);
 const[approvedRecommendationText,setApprovedRecommendationText]=useState<string[]>([]);
 const[farmProfileStatus,setFarmProfileStatus]=useState<"ready"|"no_farms"|"no_crops"|"unavailable">("unavailable");

 async function load(){
  if(!supabase){setError("اتصال پایگاه داده در این محیط پیکربندی نشده است.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const client=supabase as any;
   const [categoryResult,productResult]=await Promise.all([
    client.from("marketplace_categories").select("id,code,name_fa,name_en,market_section,sort_order").eq("is_active",true).order("sort_order",{ascending:true}),
    client.from("marketplace_products").select("id,seller_id,category_id,market_section,name,description,specifications,pricing_model,price,currency,unit_label,minimum_order_qty,stock_qty,reserved_qty,origin_country,origin_region,quality_grade,image_urls,regulated,regulatory_status,regulatory_reviewed_at,is_sarina_premium").eq("status","published").order("published_at",{ascending:false}).limit(80)
   ]);
   if(categoryResult.error)throw categoryResult.error;
   if(productResult.error)throw productResult.error;
   const nextProducts=(productResult.data||[]) as Product[];
   const sellerIds=[...new Set(nextProducts.map(item=>item.seller_id).filter(Boolean))];
   let nextSellers:Record<string,Seller>={};
   if(sellerIds.length){
    const {data,error:sellerError}=await client.from("marketplace_sellers").select("id,display_name,seller_type,country_code,region,city,verification_status").in("id",sellerIds);
    if(sellerError)throw sellerError;
    nextSellers=Object.fromEntries(((data||[]) as Seller[]).map(seller=>[seller.id,seller]));
   }
   setCategories((categoryResult.data||[]) as Category[]);
   setProducts(nextProducts.filter(item=>nextSellers[item.seller_id]?.verification_status==="verified"));
   setSellers(nextSellers);

   let nextCrops:string[]=[];
   let nextRecommendationText:string[]=[];
   let profileStatus:"ready"|"no_farms"|"no_crops"|"unavailable"="unavailable";
   if(userId){
    const farmResult=await client.from("farms").select("id").eq("owner_user_id",userId).eq("status","active").limit(50);
    if(!farmResult.error){
     const farmIds=(farmResult.data||[]).map((farm:any)=>farm.id as string);
     if(!farmIds.length)profileStatus="no_farms";
     else{
      const [cropResult,recommendationResult]=await Promise.all([
       client.from("crop_cycles").select("farm_id,crop_id,crop_label,variety_label,crop_role,status").in("farm_id",farmIds).in("status",["active","planned"]).limit(300),
       client.from("expert_recommendation_actions").select("farm_id,title,instructions,priority").in("farm_id",farmIds).eq("status","approved").limit(100)
      ]);
      if(!cropResult.error){
       const cycleRows=(cropResult.data||[]) as FarmCrop[];
       nextCrops=[...new Set(cycleRows.flatMap(item=>[item.crop_label,item.variety_label]).filter((value):value is string=>Boolean(value?.trim())))];
       const cropIds=[...new Set(cycleRows.map(item=>item.crop_id).filter(Boolean))];
       if(cropIds.length){
        const catalog=await client.from("crop_catalog").select("id,common_name,local_names").in("id",cropIds);
        if(!catalog.error){
         const catalogNames=(catalog.data||[]).flatMap((item:any)=>[item.common_name,...(item.local_names&&typeof item.local_names==="object"&&!Array.isArray(item.local_names)?Object.values(item.local_names):Array.isArray(item.local_names)?item.local_names:[])]).filter((value:any):value is string=>typeof value==="string"&&value.trim().length>0);
         nextCrops=[...new Set([...nextCrops,...catalogNames])];
        }
       }
      }
      if(!recommendationResult.error)nextRecommendationText=((recommendationResult.data||[]) as {title:string;instructions:string}[]).map(item=>matchText([item.title,item.instructions].filter(Boolean).join(" "))).filter(Boolean);
      profileStatus=nextCrops.length?"ready":"no_crops";
     }
    }
   }
   setFarmCropLabels(nextCrops);
   setApprovedRecommendationText(nextRecommendationText);
   setFarmProfileStatus(profileStatus);
   setRefreshedAt(new Date());
  }catch(err){
   setError(err instanceof Error?err.message:"دریافت اطلاعات بازارگاه با مشکل روبه‌رو شد.");
  }finally{setLoading(false);}
 }
 useEffect(()=>{if(view==="catalog")void load();},[view]);
 const visibleCategories=useMemo(()=>categories.filter(item=>item.market_section==="company_supplies"),[categories]);
 const productFits=useMemo(()=>Object.fromEntries(products.map(item=>[item.id,getProductFit(item,farmCropLabels,approvedRecommendationText)])) as Record<string,ProductFit>,[products,farmCropLabels,approvedRecommendationText]);
 const visibleProducts=useMemo(()=>products.filter(item=>item.market_section==="company_supplies"&&(categoryId==="all"||item.category_id===categoryId)&&[item.name,item.description,item.origin_country,item.origin_region].filter(Boolean).join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a,b)=>(productFits[b.id]?.score||0)-(productFits[a.id]?.score||0)),[products,categoryId,search,productFits]);
 const categoryNames=useMemo(()=>Object.fromEntries(categories.map(item=>[item.id,item.name_fa])),[categories]);

 async function addToCart(product:Product){
  if(!supabase||!userId){setError("برای افزودن محصول به سبد، ابتدا وارد حساب شوید.");return;}
  const quantity=Math.max(1,Number(product.minimum_order_qty)||1);
  const available=product.stock_qty===null?0:Number(product.stock_qty)-Number(product.reserved_qty||0);
  if(available<quantity){setError("موجودی قابل عرضه برای حداقل سفارش این محصول کافی نیست.");return;}
  setCartBusy(true);setError("");setNotice("");
  try{
   const client=supabase as any;
   const {data:existing,error:readError}=await client.from("marketplace_cart_items").select("id,quantity").eq("buyer_user_id",userId).eq("product_id",product.id).maybeSingle();
   if(readError)throw readError;
   const nextQuantity=Number(existing?.quantity||0)+quantity;
   if(nextQuantity>available)throw new Error("مجموع مقدار این محصول در سبد از موجودی قابل عرضه بیشتر می‌شود.");
   const result=existing?await client.from("marketplace_cart_items").update({quantity:nextQuantity}).eq("id",existing.id):await client.from("marketplace_cart_items").insert({buyer_user_id:userId,product_id:product.id,quantity});
   if(result.error)throw result.error;
   setNotice("محصول به سبد خرید اضافه شد.");
  }catch(e){setError(e instanceof Error?e.message:"افزودن محصول به سبد انجام نشد.");}
  finally{setCartBusy(false);}
 }
 async function submitQuote(product:Product){
  if(!supabase||!userId)return;
  const quantity=Number(quoteQuantity);
  if(!Number.isFinite(quantity)||quantity<Number(product.minimum_order_qty)){setError("مقدار درخواست قیمت نباید از حداقل سفارش محصول کمتر باشد.");return;}
  if(quoteMessage.trim().length<3){setError("برای درخواست قیمت، توضیح کوتاهی بنویسید.");return;}
  setCartBusy(true);setError("");setNotice("");
  try{const {error}=await (supabase as any).rpc("create_marketplace_quote_request",{p_seller_id:product.seller_id,p_product_id:product.id,p_quantity:quantity,p_unit_label:product.unit_label,p_message:quoteMessage.trim()});if(error)throw error;setQuoteProductId(null);setQuoteMessage("");setQuoteQuantity("1");setNotice("درخواست استعلام قیمت ثبت شد؛ پاسخ فروشنده در بخش سبد خرید نمایش داده می‌شود.");}
  catch(e){setError(e instanceof Error?e.message:"ثبت درخواست قیمت انجام نشد.");}
  finally{setCartBusy(false);}
 }
 return <section className="marketplace-workspace" dir="rtl">
  <div className="marketplace-mode-tabs" role="tablist" aria-label="بخش‌های بازارگاه">
   <button type="button" role="tab" aria-selected={view==="catalog"} className={view==="catalog"?"active":""} onClick={()=>setView("catalog")}><ShoppingBag size={17}/>مشاهده بازارگاه</button>
   <button type="button" role="tab" aria-selected={view==="buyer"} className={view==="buyer"?"active":""} onClick={()=>setView("buyer")}><ShoppingCart size={17}/>سبد خرید</button>
   
   {role==="farmer"&&<button type="button" role="tab" aria-selected={view==="produce"} className={view==="produce"?"active":""} onClick={()=>setView("produce")}><Leaf size={17}/>محصولات من</button>}
  </div>
  {view==="buyer"?<MarketplaceBuyerWorkspace userId={userId||""}/>:view==="produce"&&role==="farmer"?<FarmerProduceMarketWorkspace userId={userId||""}/>:<>
  <div className="marketplace-heading">
   <div><span className="marketplace-eyebrow">بازار مطمئن کشاورزی</span><h1>بازارگاه SARINA</h1><p>محصولات و نهاده‌های شرکت‌ها و فروشگاه‌های متخصصان تأییدشده را متناسب با نیاز مزرعه بررسی کنید.</p></div>
   <button className="marketplace-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/>{loading?"در حال به‌روزرسانی":"به‌روزرسانی"}</button>
  </div>
  <div className="marketplace-trust-note"><ShieldCheck size={18}/><span>فقط محصولات منتشرشده از فروشندگان تأییدشده نمایش داده می‌شوند. افزودن به سبد و استعلام قیمت در دسترس است؛ ثبت سفارش و پرداخت در فاز بعدی فعال می‌شود.</span></div>
  {error&&<div className="marketplace-error" role="alert">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}
  <div className="marketplace-tabs" role="status"><span><Store size={18}/> فروشگاه‌های شرکت‌ها و متخصصان تأییدشده</span></div>
  <div className="marketplace-category-rail" aria-label="دسته‌بندی محصولات">
   <button type="button" className={categoryId==="all"?"active":""} aria-pressed={categoryId==="all"} onClick={()=>setCategoryId("all")}><span>🌾</span><b>همه محصولات</b></button>
   {visibleCategories.map(item=><button type="button" key={item.id} className={categoryId===item.id?"active":""} aria-pressed={categoryId===item.id} onClick={()=>setCategoryId(item.id)}><span>{categorySymbol(item)}</span><b>{item.name_fa}</b></button>)}
  </div>
  <div className="marketplace-farm-fit-note"><div><strong>انتخاب‌های مرتبط با مزرعه شما</strong><p>{farmCropLabels.length?`کشت‌های ثبت‌شده: ${farmCropLabels.join("، ")}`:farmProfileStatus==="no_farms"?"برای پیشنهاد دقیق‌تر، ابتدا مزرعه خود را ثبت کنید.":farmProfileStatus==="no_crops"?"کشت فعال یا برنامه‌ریزی‌شده‌ای در پرونده مزرعه ثبت نشده است.":"اطلاعات مزرعه فعلاً برای تطبیق در دسترس نیست."}</p></div><span>{approvedRecommendationText.length?"توصیه‌های تأییدشده متخصص نیز در تطبیق لحاظ می‌شوند.":"با ثبت توصیه تأییدشده متخصص، نیازهای فنی هم در اولویت‌بندی لحاظ می‌شود."}</span></div>
  <div className="marketplace-export-note"><BadgeCheck size={18}/><div><strong>بررسی سازگاری با بازار صادراتی</strong><p>سازگاری یک نهاده با محصول و کشور مقصد باید جداگانه و بر پایه مقررات رسمی ارزیابی شود. در این نسخه هنوز ارزیابی مقصد برای محصولات ثبت نشده است؛ بنابراین هیچ محصولی به‌طور خودکار «مناسب صادرات» تلقی نمی‌شود.</p></div></div>
  <div className="marketplace-filters">
   <label className="marketplace-search"><Search size={17}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="جست‌وجوی نام محصول، منطقه یا مبدأ..."/></label>
  </div>
  {error&&<div className="marketplace-error" role="alert">{error}</div>}
  {loading?<div className="marketplace-empty"><PackageSearch size={30}/><strong>در حال دریافت فهرست محصولات...</strong><p>اطلاعات فقط از جداول و دسترسی‌های موجود خوانده می‌شود.</p></div>
   :visibleProducts.length===0?<div className="marketplace-empty"><ShoppingBag size={34}/><strong>{search||categoryId!=="all"?"محصولی با این فیلتر پیدا نشد":"هنوز محصول منتشرشده‌ای برای نمایش وجود ندارد"}</strong><p>با تأیید فروشندگان و انتشار محصولات، فهرست این بخش به‌صورت خودکار نمایش داده خواهد شد.</p></div>
   :<div className="marketplace-grid">{visibleProducts.map(product=>{
    const seller=sellers[product.seller_id];const image=safeImage(product.image_urls);const category=categoryNames[product.category_id]||"سایر محصولات";const fit=productFits[product.id]||{score:0,cropMatches:[],topicMatches:[]};
    return <article className="marketplace-product-card" key={product.id}>
     <div className="marketplace-product-media">{image?<img src={image} alt={product.name} loading="lazy"/>:<div className="marketplace-product-placeholder"><Leaf size={34}/><span>SARINA</span></div>}{product.is_sarina_premium&&<span className="marketplace-premium">منتخب سارینا</span>}</div>
     <div className="marketplace-product-body">
      <div className="marketplace-product-meta"><span>{category}</span>{fit.score>0&&<span className="marketplace-fit-badge">مرتبط با مزرعه شما</span>}{product.regulated&&<span className={product.regulatory_status==="verified"?"marketplace-regulatory-ok":"marketplace-regulatory-pending"}>{product.regulatory_status==="verified"?"بررسی مجوز ثبت شده":"نیازمند بررسی مجوز"}</span>}</div>
      <h3>{product.name}</h3>
      <p>{product.description||"توضیحات تکمیلی این محصول هنوز ثبت نشده است."}</p>{fit.cropMatches.length>0&&<small className="marketplace-fit-reason">سازگار با کشت ثبت‌شده: {fit.cropMatches.join("، ")}</small>}{fit.topicMatches.length>0&&<small className="marketplace-fit-reason">مرتبط با توصیه تأییدشده متخصص</small>}
      <div className="marketplace-seller"><Store size={14}/><span>{seller?.display_name||"فروشنده تأییدشده"}</span>{seller?.seller_type==="specialist"&&<small className="marketplace-seller-type">متخصص تأییدشده</small>}{seller?.seller_type==="company"&&<small className="marketplace-seller-type">شرکت تأییدشده</small>}{seller?.verification_status==="verified"&&<BadgeCheck size={14}/>}</div>
      <div className="marketplace-origin">{[product.origin_region,product.origin_country].filter(Boolean).length?"مبدأ اعلامی فروشنده: "+[product.origin_region,product.origin_country].filter(Boolean).join("، "):"مبدأ ثبت نشده"}{product.quality_grade?" · کیفیت اعلامی فروشنده: "+product.quality_grade:""}</div>
      <div className="marketplace-product-footer"><strong>{product.pricing_model==="request_quote"?"قیمت با استعلام":formatPrice(product.price,product.currency,product.unit_label)}</strong><small>حداقل سفارش: {Number(product.minimum_order_qty).toLocaleString("fa-IR")} {product.unit_label}</small></div>
      {product.pricing_model==="fixed"?<button className="marketplace-action" type="button" disabled={!userId||cartBusy} onClick={()=>void addToCart(product)}>{cartBusy?"در حال ثبت...":"افزودن به سبد خرید"}</button>:<>
       <button className="marketplace-action secondary" type="button" disabled={!userId||cartBusy} onClick={()=>{setQuoteProductId(quoteProductId===product.id?null:product.id);setQuoteQuantity(String(product.minimum_order_qty));setQuoteMessage("");setError("");}}>{quoteProductId===product.id?"بستن فرم":"درخواست قیمت"}</button>
       {quoteProductId===product.id&&<div className="marketplace-quote-form"><label>مقدار موردنیاز<input type="number" min={Number(product.minimum_order_qty)} step="0.01" value={quoteQuantity} onChange={e=>setQuoteQuantity(e.target.value)}/></label><label>توضیح درخواست<textarea rows={2} value={quoteMessage} onChange={e=>setQuoteMessage(e.target.value)} placeholder="مقدار، زمان و شرایط موردنیاز را بنویسید."/></label><button type="button" disabled={cartBusy} onClick={()=>void submitQuote(product)}>ارسال درخواست قیمت</button></div>}
      </>}
     </div>
    </article>;
   })}</div>}
  <div className="marketplace-footnote"><ShieldCheck size={15}/><span>وضعیت تأیید فروشنده و بررسی مجوز محصول، جایگزین بررسی تخصصی و مقررات کشور مقصد صادرات نیست.</span>{refreshedAt&&<small>آخرین دریافت: {refreshedAt.toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"})}</small>}</div>
  </>}
 </section>;
}
