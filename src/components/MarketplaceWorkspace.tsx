import {useEffect,useMemo,useState} from "react";
import {BadgeCheck,ChevronLeft,ChevronRight,Leaf,PackageSearch,RefreshCw,Search,Share2,ShieldCheck,ShoppingBag,ShoppingCart,Store} from "lucide-react";
import {supabase} from "../lib/supabase";
import MarketplaceBuyerWorkspace,{invalidateMarketplaceBuyerCache} from "./MarketplaceBuyerWorkspace";
import MarketplaceShareCard from "./MarketplaceShareCard";
import SarinaSalesChat from "./SarinaSalesChat";

type Category={id:string;code:string;name_fa:string;name_en:string;market_section:string;sort_order:number};
type Product={id:string;seller_id:string;category_id:string;market_section:string;name:string;description:string|null;specifications:Record<string,unknown>;pricing_model:string;price:number|string|null;currency:string;unit_label:string;minimum_order_qty:number|string;stock_qty:number|string|null;reserved_qty:number|string;supply_mode:string;production_capacity_qty:number|string|null;production_lead_time_days:number|null;production_minimum_qty:number|string|null;production_notes:string|null;origin_country:string|null;origin_region:string|null;quality_grade:string|null;image_urls:unknown;regulated:boolean;regulatory_status:string;regulatory_reviewed_at:string|null;is_sarina_premium:boolean};
type Seller={id:string;display_name:string;seller_type:string;country_code:string|null;region:string|null;city:string|null;verification_status:string};
type FarmCrop={crop_id:string;crop_label:string|null;variety_label:string|null;crop_role:string};
type ProductFit={score:number;cropMatches:string[];topicMatches:string[]};
type FarmerOfferPublic={id:string;product_id:string;category_id:string;name:string;description:string|null;image_urls:unknown;origin_country:string|null;origin_region:string|null;availability_state:string;expected_quantity:number|null;unit_label:string;quantity_source:string;quantity_confidence:string;expected_ready_date:string|null;packaging_capabilities:string[];quality_claims:string|null;quality_evidence_status:string;buyer_disclosure_level:string;producer_label:string|null;created_at:string};
type FeaturedMarketSlide={kind:"farmer"|"catalog";id:string;name:string;description:string|null;image_urls:unknown;origin_country:string|null;origin_region:string|null;unit_label:string;expected_quantity?:number|null;availability_state?:string;price?:number|string|null;currency?:string;seller_label?:string|null};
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

export default function MarketplaceWorkspace({userId,role}:{userId:string|null;role?:string}){
 const[view,setView]=useState<"catalog"|"buyer">("catalog");
 const[selectedSellerId,setSelectedSellerId]=useState<string|null>(null);
 const[selectedSellerName,setSelectedSellerName]=useState<string>("");
 const[farmerOffers,setFarmerOffers]=useState<FarmerOfferPublic[]>([]);
 const[sourceFilter,setSourceFilter]=useState<"all"|"farmers"|"companies">("all");
 const[farmerSlide,setFarmerSlide]=useState(0);
 const[sharedItem,setSharedItem]=useState<{type:"farmer_offer"|"catalog_product";id:string}|null>(()=>{const value=new URLSearchParams(window.location.search).get("market_share")||"";const parts=value.split(".");return (parts[0]==="farmer_offer"||parts[0]==="catalog_product")&&/^[0-9a-f-]{36}$/i.test(parts[1]||"")?{type:parts[0],id:parts[1]}:null;});
 const[categories,setCategories]=useState<Category[]>([]);
 const[products,setProducts]=useState<Product[]>([]);
 const[sellers,setSellers]=useState<Record<string,Seller>>({});
 const[categoryId,setCategoryId]=useState("all");
 const[search,setSearch]=useState("");
 const[sortMode,setSortMode]=useState<"relevance"|"price_asc"|"price_desc">("relevance");
 const[loading,setLoading]=useState(true);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");
 const[cartBusy,setCartBusy]=useState(false);
 const[quoteProductId,setQuoteProductId]=useState<string|null>(null);
 const[quoteQuantity,setQuoteQuantity]=useState("1");
const[quoteMessage,setQuoteMessage]=useState("");
 const[quoteRequestKind,setQuoteRequestKind]=useState<"price_quote"|"custom_production">("price_quote");
 const[requestedDeliveryDate,setRequestedDeliveryDate]=useState("");
 const[refreshedAt,setRefreshedAt]=useState<Date|null>(null);
 const[farmCropLabels,setFarmCropLabels]=useState<string[]>([]);
 const[approvedRecommendationText,setApprovedRecommendationText]=useState<string[]>([]);
 const[farmProfileStatus,setFarmProfileStatus]=useState<"ready"|"no_farms"|"no_crops"|"unavailable">("unavailable");

 async function load(){
  if(!supabase){setError("اتصال پایگاه داده در این محیط پیکربندی نشده است.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const client=supabase as any;
   const [categoryResult,productResult,farmerOfferResult]=await Promise.all([
    client.from("marketplace_categories").select("id,code,name_fa,name_en,market_section,sort_order").eq("is_active",true).order("sort_order",{ascending:true}),
client.from("marketplace_products").select("id,seller_id,category_id,market_section,name,description,specifications,pricing_model,price,currency,unit_label,minimum_order_qty,stock_qty,reserved_qty,supply_mode,production_capacity_qty,production_lead_time_days,production_minimum_qty,production_notes,origin_country,origin_region,quality_grade,image_urls,regulated,regulatory_status,regulatory_reviewed_at,is_sarina_premium").eq("status","published").order("published_at",{ascending:false}).limit(80),
   client.from("marketplace_produce_offers_public").select("id,product_id,name,description,image_urls,origin_country,origin_region,availability_state,expected_quantity,unit_label,quantity_source,quantity_confidence,expected_ready_date,packaging_capabilities,quality_claims,quality_evidence_status,buyer_disclosure_level,producer_label,created_at").order("created_at",{ascending:false}).limit(60)
   ]);
   if(categoryResult.error)throw categoryResult.error;
   if(productResult.error)throw productResult.error;
   if(farmerOfferResult.error)throw farmerOfferResult.error;
   const rawFarmerOffers=(farmerOfferResult.data||[]) as FarmerOfferPublic[];
   const offerProductIds=[...new Set(rawFarmerOffers.map(item=>item.product_id).filter(Boolean))];
   const offerCategoryResult=offerProductIds.length?await client.from("marketplace_products").select("id,category_id").in("id",offerProductIds):{data:[],error:null};
   if(offerCategoryResult.error)throw offerCategoryResult.error;
   const offerCategoryByProduct=Object.fromEntries((offerCategoryResult.data||[]).map((item:any)=>[item.id,item.category_id]));
   setFarmerOffers(rawFarmerOffers.map(item=>({...item,category_id:offerCategoryByProduct[item.product_id]||""})));
   const nextProducts=(productResult.data||[]) as Product[];
   const sellerIds=[...new Set(nextProducts.map(item=>item.seller_id).filter(Boolean))];
   let nextSellers:Record<string,Seller>={};
   if(userId&&sellerIds.length){
    const {data,error:sellerError}=await client.from("marketplace_sellers").select("id,display_name,seller_type,country_code,region,city,verification_status").in("id",sellerIds);
    if(sellerError)throw sellerError;
    nextSellers=Object.fromEntries(((data||[]) as Seller[]).map(seller=>[seller.id,seller]));
   }
   setCategories((categoryResult.data||[]) as Category[]);
   // Anonymous product rows are already constrained by the published-product RLS policy.
   // Seller verification and private seller fields are not queried for anonymous visitors.
   setProducts(userId?nextProducts.filter(item=>nextSellers[item.seller_id]?.verification_status==="verified"):nextProducts);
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
 const visibleFarmerCategories=useMemo(()=>categories.filter(item=>item.market_section==="farmer_products"),[categories]);
 const productFits=useMemo(()=>Object.fromEntries(products.map(item=>[item.id,getProductFit(item,farmCropLabels,approvedRecommendationText)])) as Record<string,ProductFit>,[products,farmCropLabels,approvedRecommendationText]);
 const visibleProducts=useMemo(()=>products.filter(item=>(!selectedSellerId||item.seller_id===selectedSellerId)&&item.market_section==="company_supplies"&&(categoryId==="all"||item.category_id===categoryId)&&matchText([item.name,item.description,item.origin_country,item.origin_region].filter(Boolean).join(" ")).includes(matchText(search))).sort((a,b)=>{if(sortMode!=="relevance"){const ap=a.price===null?Number.POSITIVE_INFINITY:Number(a.price);const bp=b.price===null?Number.POSITIVE_INFINITY:Number(b.price);return sortMode==="price_asc"?ap-bp:bp-ap;}return (productFits[b.id]?.score||0)-(productFits[a.id]?.score||0);}),[products,categoryId,search,productFits,selectedSellerId,sortMode]);
 const visibleFarmerOffers=useMemo(()=>farmerOffers.filter(item=>(categoryId==="all"||item.category_id===categoryId)&&[item.name,item.description,item.origin_country,item.origin_region,item.producer_label,item.quality_claims].filter(Boolean).join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())),[farmerOffers,categoryId,search]);
 const featuredSlides=useMemo<FeaturedMarketSlide[]>(()=>[
  ...farmerOffers.slice(0,8).map(offer=>({kind:"farmer" as const,id:offer.id,name:offer.name,description:offer.description,image_urls:offer.image_urls,origin_country:offer.origin_country,origin_region:offer.origin_region,unit_label:offer.unit_label,expected_quantity:offer.expected_quantity,availability_state:offer.availability_state})),
  ...products.filter(product=>product.market_section==="company_supplies").slice(0,8).map(product=>({kind:"catalog" as const,id:product.id,name:product.name,description:product.description,image_urls:product.image_urls,origin_country:product.origin_country,origin_region:product.origin_region,unit_label:product.unit_label,price:product.price,currency:product.currency,seller_label:sellers[product.seller_id]?.display_name||"فروشنده تأییدشده"}))
 ],[farmerOffers,products,sellers]);
 useEffect(()=>{if(sourceFilter!=="all"||featuredSlides.length<2)return;const timer=window.setInterval(()=>setFarmerSlide(index=>(index+1)%featuredSlides.length),6500);return()=>window.clearInterval(timer);},[sourceFilter,featuredSlides.length]);
 async function shareMarketplaceItem(type:"farmer_offer"|"catalog_product",id:string,title:string,description?:string|null){const url=new URL(window.location.href);url.searchParams.set("market_share",type+"."+id);const shareUrl=url.toString();const image=type==="farmer_offer"?safeImage(farmerOffers.find(item=>item.id===id)?.image_urls):safeImage(products.find(item=>item.id===id)?.image_urls);const text=[title,description||"",image,shareUrl].filter(Boolean).join(" | ");try{if(navigator.share){await navigator.share({title,text,url:shareUrl});}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);setNotice("پیوند، تصویر و توضیحات محصول برای هم‌رسانی کپی شد.");}else{window.prompt("پیوند محصول را کپی کنید",shareUrl);}}catch(error){if(error instanceof Error&&error.name!=="AbortError")setError("هم‌رسانی محصول انجام نشد.");}}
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
   invalidateMarketplaceBuyerCache(userId);
   setNotice("محصول به سبد خرید اضافه شد.");
  }catch(e){setError(e instanceof Error?e.message:"افزودن محصول به سبد انجام نشد.");}
  finally{setCartBusy(false);}
 }
 async function submitQuote(product:Product,requestKind: "price_quote"|"custom_production"=quoteRequestKind){
  if(!supabase||!userId)return;
  const quantity=Number(quoteQuantity);
  const minimum=requestKind==="custom_production"?Math.max(Number(product.minimum_order_qty)||1,Number(product.production_minimum_qty)||0):Number(product.minimum_order_qty);
  if(!Number.isFinite(quantity)||quantity<minimum){setError("مقدار درخواستی کمتر از حداقل مقدار مجاز این محصول است.");return;}
  if(requestKind==="custom_production"&&product.production_capacity_qty!==null&&quantity>Number(product.production_capacity_qty)){setError("مقدار درخواستی از ظرفیت اعلام‌شده تولید بیشتر است.");return;}
  if(quoteMessage.trim().length<3){setError(requestKind==="custom_production"?"لطفاً توضیح کوتاهی درباره سفارش تولید بنویسید.":"برای درخواست قیمت، توضیح کوتاهی بنویسید.");return;}
  setCartBusy(true);setError("");setNotice("");
  try{
   const rpcName=requestKind==="custom_production"?"create_marketplace_production_request":"create_marketplace_quote_request";
   const args={p_seller_id:product.seller_id,p_product_id:product.id,p_quantity:quantity,p_unit_label:product.unit_label,p_message:quoteMessage.trim(),...(requestKind==="custom_production"?{p_requested_delivery_date:requestedDeliveryDate||null}:{})};
   const {error}=await (supabase as any).rpc(rpcName,args);if(error)throw error;
   setQuoteProductId(null);setQuoteMessage("");setQuoteQuantity("1");setRequestedDeliveryDate("");
   setNotice(requestKind==="custom_production"?"درخواست تولید سفارشی ثبت شد؛ ادامه هماهنگی در صندوق گفت‌وگو با فروشنده انجام می‌شود.":"درخواست استعلام قیمت ثبت شد؛ پاسخ فروشنده در صندوق گفت‌وگو نمایش داده می‌شود.");
  }catch(e){setError(e instanceof Error?e.message:"ثبت درخواست انجام نشد.");}
  finally{setCartBusy(false);}
 }
 return <section className="marketplace-workspace" dir="rtl">
  <div className="marketplace-mode-tabs" role="tablist" aria-label="بخش‌های بازارگاه">
   <button type="button" role="tab" aria-selected={view==="catalog"} className={view==="catalog"?"active":""} onClick={()=>setView("catalog")}><ShoppingBag size={17}/>مشاهده بازارگاه</button>
   <button type="button" role="tab" aria-selected={view==="buyer"} className={view==="buyer"?"active":""} onClick={()=>{if(!userId){setNotice("برای استفاده از سبد خرید و ادامه فرایند تجاری، ابتدا در SARINA ثبت‌نام کنید یا وارد حساب شوید.");setView("catalog");return;}setView("buyer");}}><ShoppingCart size={17}/>{userId?"سبد خرید":"ورود برای خرید"}</button>
  </div>
  {view==="buyer"?<MarketplaceBuyerWorkspace userId={userId||""}/>:<>
  <div className="marketplace-heading">
   <div><span className="marketplace-eyebrow">{selectedSellerId?"ویترین فروشنده":"بازار مطمئن کشاورزی"}</span><h1>{selectedSellerId?(selectedSellerName||sellers[selectedSellerId]?.display_name||"فروشگاه فروشنده"):"بازارگاه SARINA"}</h1><p>{selectedSellerId?"محصولات منتشرشده و تأییدشده این فروشنده را یک‌جا ببینید.":"محصولات کشاورزان، شرکت‌ها و متخصصان را در یک بازارگاه ببینید، مقایسه کنید و با دیگران به اشتراک بگذارید."}</p></div>
   <div className="marketplace-heading-actions">{selectedSellerId&&<button type="button" className="marketplace-refresh" onClick={()=>setSelectedSellerId(null)}>بازگشت به بازارگاه</button>}<button className="marketplace-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/>{loading?"در حال به‌روزرسانی":"به‌روزرسانی"}</button></div>
  </div>
  <div className="marketplace-trust-note"><ShieldCheck size={18}/><span>محصولات کشاورزان پس از تأیید کشاورز و احراز فروشندگی نمایش داده می‌شوند. اطلاعات هویتی و تماس فقط مطابق اجازه صاحب محصول ارائه می‌شود.</span></div>
  <div className="marketplace-source-filters" role="group" aria-label="فیلتر نوع فروشنده"><button type="button" className={sourceFilter==="all"?"active":""} onClick={()=>{setSourceFilter("all");setCategoryId("all");}}>همه محصولات</button><button type="button" className={sourceFilter==="farmers"?"active":""} onClick={()=>{setSourceFilter("farmers");setCategoryId("all");}}>محصولات کشاورزان</button><button type="button" className={sourceFilter==="companies"?"active":""} onClick={()=>{setSourceFilter("companies");setCategoryId("all");}}>شرکت‌ها و متخصصان</button></div>
  {sourceFilter==="all"&&featuredSlides.length>0&&<section className="marketplace-farmer-hero" aria-label="محصولات منتخب بازارگاه"><div className="marketplace-farmer-hero-head"><div><span>از مزرعه تا بازار</span><strong>محصولات منتخب بازارگاه</strong></div><small>{(farmerSlide%featuredSlides.length+1).toLocaleString("fa-IR")} از {featuredSlides.length.toLocaleString("fa-IR")}</small></div>{(()=>{const item=featuredSlides[farmerSlide%featuredSlides.length];const image=safeImage(item.image_urls);return <div className="marketplace-farmer-hero-slide"><div className="marketplace-farmer-hero-image">{image?<img src={image} alt={item.name}/>:<Leaf size={48}/>}</div><div className="marketplace-farmer-hero-copy"><h3>{item.name}</h3><p>{item.description||(item.kind==="farmer"?"محصول عرضه‌شده مستقیم از کشاورز":"محصول عرضه‌شده توسط فروشنده تأییدشده")}</p><div className="marketplace-farmer-hero-facts">{item.kind==="farmer"?<><span>{item.expected_quantity??"مقدار اعلام نشده"} {item.unit_label}</span><span>{item.availability_state==="pre_harvest"?"پیش از برداشت":item.availability_state==="ready_for_packaging"?"آماده بسته‌بندی":"آماده تحویل"}</span></>:<><span>{item.price===null||item.price===undefined?"قیمت با استعلام":formatPrice(item.price,item.currency||"",item.unit_label)}</span><span>{item.seller_label||"فروشنده تأییدشده"}</span></>}<span>{[item.origin_region,item.origin_country].filter(Boolean).join("، ")||"مبدأ اعلام نشده"}</span></div><div className="marketplace-farmer-hero-actions"><button type="button" onClick={()=>setSourceFilter(item.kind==="farmer"?"farmers":"companies")}>{item.kind==="farmer"?"دیدن آلبوم کشاورزان":"دیدن محصولات شرکت‌ها"}</button><button type="button" className="share" onClick={()=>void shareMarketplaceItem(item.kind==="farmer"?"farmer_offer":"catalog_product",item.id,item.name,item.description)}><Share2 size={15}/> هم‌رسانی</button></div></div></div>})()}<div className="marketplace-farmer-hero-nav"><button type="button" aria-label="محصول قبلی" onClick={()=>setFarmerSlide(index=>(index-1+featuredSlides.length)%featuredSlides.length)}><ChevronRight size={18}/></button><div>{featuredSlides.slice(0,8).map((item,index)=><button type="button" key={item.kind+"-"+item.id} aria-label={"نمایش "+item.name} className={index===farmerSlide?"active":""} onClick={()=>setFarmerSlide(index)} />)}</div><button type="button" aria-label="محصول بعدی" onClick={()=>setFarmerSlide(index=>(index+1)%featuredSlides.length)}><ChevronLeft size={18}/></button></div></section>}
  {error&&<div className="marketplace-error" role="alert">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}
  <div className="marketplace-tabs" role="status"><span>{sourceFilter==="farmers"?<><Leaf size={18}/> آلبوم محصولات کشاورزان</>:<><Store size={18}/> محصولات شرکت‌ها و متخصصان تأییدشده</>}</span></div>
  <div className="marketplace-category-rail" aria-label="دسته‌بندی محصولات">
   <button type="button" className={categoryId==="all"?"active":""} aria-pressed={categoryId==="all"} onClick={()=>setCategoryId("all")}><span>🌾</span><b>همه محصولات</b></button>
   {(sourceFilter==="farmers"?visibleFarmerCategories:visibleCategories).map(item=><button type="button" key={item.id} className={categoryId===item.id?"active":""} aria-pressed={categoryId===item.id} onClick={()=>setCategoryId(item.id)}><span>{categorySymbol(item)}</span><b>{item.name_fa}</b></button>)}
  </div>
  {sourceFilter!=="farmers"&&<><div className="marketplace-farm-fit-note"><div><strong>انتخاب‌های مرتبط با مزرعه شما</strong><p>{farmCropLabels.length?`کشت‌های ثبت‌شده: ${farmCropLabels.join("، ")}`:farmProfileStatus==="no_farms"?"برای پیشنهاد دقیق‌تر، ابتدا مزرعه خود را ثبت کنید.":farmProfileStatus==="no_crops"?"کشت فعال یا برنامه‌ریزی‌شده‌ای در پرونده مزرعه ثبت نشده است.":"اطلاعات مزرعه فعلاً برای تطبیق در دسترس نیست."}</p></div><span>{approvedRecommendationText.length?"توصیه‌های تأییدشده متخصص نیز در تطبیق لحاظ می‌شوند.":"با ثبت توصیه تأییدشده متخصص، نیازهای فنی هم در اولویت‌بندی لحاظ می‌شود."}</span></div>
  <div className="marketplace-export-note"><BadgeCheck size={18}/><div><strong>اطلاعات روشن و قابل پیگیری</strong><p>اظهار کشاورز، برآورد مقدار، مدارک کیفیت و تأیید متخصص از یکدیگر تفکیک می‌شوند. هیچ برآوردی به‌عنوان موجودی قطعی یا کیفیت تأییدشده معرفی نمی‌شود.</p></div></div></>}
  <div className="marketplace-filters">
   <label className="marketplace-search"><Search size={17}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="نام محصول، دسته یا منطقه را جست‌وجو کنید..."/></label>
   {sourceFilter!=="farmers"&&<label className="marketplace-sort"><span>مرتب‌سازی</span><select value={sortMode} onChange={event=>setSortMode(event.target.value as typeof sortMode)}><option value="relevance">مرتبط‌ترین</option><option value="price_asc">ارزان‌ترین</option><option value="price_desc">گران‌ترین</option></select></label>}
   <span className="marketplace-result-count">{(sourceFilter==="farmers"?visibleFarmerOffers.length:visibleProducts.length).toLocaleString("fa-IR")} نتیجه</span>
  </div>
  {error&&<div className="marketplace-error" role="alert">{error}</div>}
  {sourceFilter==="farmers"?<>{loading?<div className="marketplace-empty"><PackageSearch size={30}/><strong>در حال دریافت محصولات کشاورزان...</strong></div>:visibleFarmerOffers.length===0?<div className="marketplace-empty"><Leaf size={32}/><strong>{search?"محصول کشاورزی با این جست‌وجو پیدا نشد":"هنوز محصول منتشرشده‌ای از کشاورزان برای نمایش وجود ندارد"}</strong><p>پس از تأیید کشاورز و فروشندگی، محصول به‌صورت خودکار در همین آلبوم نمایش داده می‌شود.</p></div>:<div className="marketplace-farmer-album">{visibleFarmerOffers.map(offer=>{const image=safeImage(offer.image_urls);return <article className="marketplace-farmer-card" key={offer.id}><div className="marketplace-farmer-card-image">{image?<img src={image} alt={offer.name} loading="lazy"/>:<div><Leaf size={32}/><span>محصول کشاورز</span></div>}</div><div className="marketplace-farmer-card-body"><span className="marketplace-farmer-tag">تولید کشاورز</span><h3>{offer.name}</h3><p>{offer.description||"توضیحات تکمیلی محصول ثبت نشده است."}</p><div className="marketplace-farmer-card-facts"><span>مقدار: <b>{offer.expected_quantity??"نامشخص"} {offer.unit_label}</b></span><span>وضعیت: <b>{offer.availability_state==="pre_harvest"?"پیش از برداشت":offer.availability_state==="ready_for_packaging"?"آماده بسته‌بندی":"آماده تحویل"}</b></span><span>کیفیت: <b>{offer.quality_evidence_status==="specialist_verified"?"تأیید متخصص":offer.quality_evidence_status==="documented"?"دارای مدرک":offer.quality_evidence_status==="farmer_declared"?"اظهار کشاورز":"ثبت نشده"}</b></span></div><small className="marketplace-farmer-origin">{[offer.origin_region,offer.origin_country].filter(Boolean).join("، ")||"مبدأ اعلام نشده"}{offer.producer_label?" · "+offer.producer_label:" · کشاورز تأییدشده"}</small><div className="marketplace-farmer-card-actions"><button type="button" onClick={()=>void shareMarketplaceItem("farmer_offer",offer.id,offer.name,offer.description)}><Share2 size={15}/> هم‌رسانی محصول</button><button type="button" className="secondary" onClick={()=>setSharedItem({type:"farmer_offer",id:offer.id})}>جزئیات محصول</button></div></div></article>;})}</div>}</>:loading?<div className="marketplace-empty"><PackageSearch size={30}/><strong>در حال دریافت فهرست محصولات...</strong><p>اطلاعات فقط از جداول و دسترسی‌های موجود خوانده می‌شود.</p></div>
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
<div className="marketplace-product-footer"><strong>{product.pricing_model==="request_quote"?"قیمت با استعلام":formatPrice(product.price,product.currency,product.unit_label)}</strong><small>حداقل سفارش: {Number(product.minimum_order_qty).toLocaleString("fa-IR")} {product.unit_label}</small>{product.supply_mode!=="ready_stock"&&<small>امکان تولید سفارشی{product.production_lead_time_days!==null?" · آماده‌سازی حدود "+Number(product.production_lead_time_days).toLocaleString("fa-IR")+" روز":""}</small>}</div>
      <div className="marketplace-public-actions"><button className="marketplace-share-inline" type="button" aria-label="هم‌رسانی محصول" onClick={()=>void shareMarketplaceItem("catalog_product",product.id,product.name,product.description)}><Share2 size={14}/><span>هم‌رسانی</span></button><button className="marketplace-share-inline detail" type="button" onClick={()=>setSharedItem({type:"catalog_product",id:product.id})}>مشاهده جزئیات</button></div>
       {product.pricing_model==="fixed"&&product.supply_mode!=="made_to_order"&&<button className="marketplace-action" type="button" disabled={cartBusy} onClick={()=>userId?void addToCart(product):setNotice("برای افزودن محصول به سبد خرید، ابتدا در SARINA ثبت‌نام کنید یا وارد حساب شوید.")}>{cartBusy?"در حال ثبت...":userId?"افزودن به سبد خرید":"ورود برای خرید"}</button>}
       {(product.pricing_model==="request_quote"||product.supply_mode!=="ready_stock")&&<>
        <button className="marketplace-action secondary" type="button" disabled={cartBusy} onClick={()=>{if(!userId){setNotice("برای ثبت درخواست و گفت‌وگو با خانواده تولیدکننده، ابتدا در SARINA وارد شوید.");return;}const custom=product.supply_mode!=="ready_stock";setQuoteRequestKind(custom?"custom_production":"price_quote");setQuoteProductId(quoteProductId===product.id?null:product.id);setQuoteQuantity(String(custom?Math.max(Number(product.minimum_order_qty)||1,Number(product.production_minimum_qty)||0):product.minimum_order_qty));setRequestedDeliveryDate("");setQuoteMessage("");setError("");}}>{quoteProductId===product.id?"بستن فرم":product.supply_mode!=="ready_stock"?"درخواست تولید سفارشی":userId?"درخواست قیمت":"ورود برای استعلام قیمت"}</button>
        {quoteProductId===product.id&&<div className="marketplace-quote-form"><label>مقدار موردنیاز<input type="number" min={quoteRequestKind==="custom_production"?Math.max(Number(product.minimum_order_qty)||1,Number(product.production_minimum_qty)||0):Number(product.minimum_order_qty)} max={quoteRequestKind==="custom_production"&&product.production_capacity_qty!==null?Number(product.production_capacity_qty):undefined} step="0.01" value={quoteQuantity} onChange={e=>setQuoteQuantity(e.target.value)}/></label>{quoteRequestKind==="custom_production"&&<><label>زمان موردنظر برای تحویل (اختیاری)<input type="date" min={new Date().toISOString().slice(0,10)} value={requestedDeliveryDate} onChange={e=>setRequestedDeliveryDate(e.target.value)}/></label><small>ظرفیت اعلامی: {product.production_capacity_qty===null?"ثبت نشده":Number(product.production_capacity_qty).toLocaleString("fa-IR")+" "+product.unit_label}{product.production_notes?" · "+product.production_notes:""}</small></>}<label>{quoteRequestKind==="custom_production"?"توضیح سفارش":"توضیح درخواست"}<textarea rows={2} value={quoteMessage} onChange={e=>setQuoteMessage(e.target.value)} placeholder={quoteRequestKind==="custom_production"?"مثلاً ۳۰ شیشه رب خانگی با بسته‌بندی نیم‌کیلویی؛ لطفاً زمان و قیمت را اعلام کنید.":"مقدار، زمان و شرایط موردنیاز را بنویسید."}/></label><button type="button" disabled={cartBusy} onClick={()=>void submitQuote(product,quoteRequestKind)}>{quoteRequestKind==="custom_production"?"ارسال درخواست تولید سفارشی":"ارسال درخواست قیمت"}</button></div>}
       </>}
     </div>
    </article>;
   })}</div>}
  <div className="marketplace-footnote"><ShieldCheck size={15}/><span>اطلاعات تماس خصوصی فروشنده در پیوند هم‌رسانی منتشر نمی‌شود؛ لینک فقط اطلاعات عمومی و مجاز محصول را نمایش می‌دهد.</span>{refreshedAt&&<small>آخرین دریافت: {refreshedAt.toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"})}</small>}</div>
  </>}
  {role==="public"&&<SarinaSalesChat/>}
  {sharedItem&&<div className="market-share-modal-backdrop"><MarketplaceShareCard itemType={sharedItem.type} itemId={sharedItem.id} onSellerClick={sharedItem.type==="catalog_product"?sellerLabel=>{const product=products.find(item=>item.id===sharedItem.id);if(product)setSelectedSellerId(product.seller_id);setSelectedSellerName(sellerLabel);setSharedItem(null);const url=new URL(window.location.href);url.searchParams.delete("market_share");window.history.replaceState({}, "", url.toString());}:undefined} onClose={()=>{setSharedItem(null);const url=new URL(window.location.href);url.searchParams.delete("market_share");window.history.replaceState({}, "", url.toString());}}/></div>}
 </section>;
}
