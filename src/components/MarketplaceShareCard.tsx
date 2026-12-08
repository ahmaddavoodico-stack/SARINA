import {useEffect,useState} from "react";
import {ArrowLeft,BadgeCheck,Leaf,LoaderCircle,MapPin,Package,Share2,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type ShareCardData={
 item_type:"farmer_offer"|"catalog_product";item_id:string;title:string;description:string|null;images:unknown;category:string|null;
 seller_label:string|null;seller_type?:string|null;origin_region:string|null;origin_country:string|null;
 availability_state?:string;expected_quantity?:number|null;unit_label?:string;quantity_source?:string;quantity_confidence?:string;
 expected_ready_date?:string|null;packaging_capabilities?:string[];quality_claims?:string|null;quality_evidence_status?:string;
 quality_grade?:string|null;pricing_model?:string;price?:number|null;currency?:string;minimum_order_qty?:number|null;
};
function safeImages(value:unknown):string[]{if(!Array.isArray(value))return[];return value.filter((v):v is string=>typeof v==="string"&&/^https:\/\//i.test(v)).slice(0,8);}
function faDate(value?:string|null){if(!value)return "ثبت نشده";const d=new Date(value+"T12:00:00");return Number.isNaN(d.getTime())?"ثبت نشده":d.toLocaleDateString("fa-IR");}
const money=(value:any,currency?:string,unit?:string)=>value===null||value===undefined?"قیمت با استعلام":Number(value).toLocaleString("fa-IR")+" "+(currency||"")+" / "+(unit||"واحد");

export default function MarketplaceShareCard({itemType,itemId,onLogin,onClose,onSellerClick}:{itemType:"farmer_offer"|"catalog_product";itemId:string;onLogin?:()=>void;onClose?:()=>void;onSellerClick?:(sellerLabel:string)=>void}){
 const[data,setData]=useState<ShareCardData|null>(null);const[loading,setLoading]=useState(true);const[error,setError]=useState("");const[shareNotice,setShareNotice]=useState("");
 useEffect(()=>{let active=true;(async()=>{if(!supabase){setError("اتصال بازارگاه در دسترس نیست.");setLoading(false);return;}const{data,error}=await (supabase as any).rpc("get_marketplace_public_share_card",{p_item_type:itemType,p_item_id:itemId});if(!active)return;if(error||!data){setError("این محصول دیگر برای نمایش عمومی در دسترس نیست یا انتشار آن لغو شده است.");setLoading(false);return;}setData(data as ShareCardData);setLoading(false);})();return()=>{active=false;};},[itemType,itemId]);
 const shareUrl=()=>window.location.origin+(itemType==="catalog_product"?"/product/":"/offer/")+itemId;
 async function share(){const url=shareUrl();const text=[data?.title,data?.description||"",...images.slice(0,3),url].filter(Boolean).join(" | ");try{if(navigator.share){await navigator.share({title:data?.title||"محصول در بازارگاه SARINA",text,url});setShareNotice("هم‌رسانی باز شد.");}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);setShareNotice("پیوند محصول و توضیحات کپی شد.");}else{window.prompt("پیوند محصول را کپی کنید",url);}}catch(e){if(e instanceof Error&&e.name!=="AbortError")setShareNotice("هم‌رسانی انجام نشد؛ دوباره تلاش کنید.");}}
 useEffect(()=>{
  if(!data)return;
  const canonical=window.location.origin+window.location.pathname;
  const pageTitle=`${data.title} | SARINA`;
  const description=(data.description||"مشاهده مشخصات و اطلاعات عمومی محصول در بازارگاه SARINA.").replace(/\\s+/g," ").slice(0,300);
  document.documentElement.lang="fa";document.documentElement.dir="rtl";document.title=pageTitle;
  const setMeta=(selector:string,attribute:string,value:string)=>{
   let element=document.head.querySelector(selector) as HTMLMetaElement|null;
   if(!element){element=document.createElement("meta");const [key,val]=selector.match(/\\[(name|property)="([^"]+)"\\]/)?.slice(1)||[];if(key)element.setAttribute(key,val);document.head.appendChild(element);}
   element.setAttribute(attribute,value);
  };
  setMeta('meta[name="description"]',"content",description);
  setMeta('meta[property="og:type"]',"content","product");
  setMeta('meta[property="og:title"]',"content",pageTitle);
  setMeta('meta[property="og:description"]',"content",description);
  setMeta('meta[property="og:url"]',"content",canonical);
  setMeta('meta[name="twitter:card"]',"content","summary_large_image");
  setMeta('meta[name="twitter:title"]',"content",pageTitle);
  setMeta('meta[name="twitter:description"]',"content",description);
  const image=safeImages(data.images)[0];if(image){setMeta('meta[property="og:image"]',"content",image);setMeta('meta[name="twitter:image"]',"content",image);}
  let link=document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement|null;
  if(!link){link=document.createElement("link");link.rel="canonical";document.head.appendChild(link);}link.href=canonical;
  const schema={ "@context":"https://schema.org","@type":"Product","name":data.title,"description":description,"image":safeImages(data.images), "category":data.category||undefined,"brand":{"@type":"Brand","name":"SARINA"}, "offers":data.price!==null&&data.price!==undefined?{"@type":"Offer","price":Number(data.price),"priceCurrency":data.currency||undefined,"url":canonical,"availability":"https://schema.org/InStock"}:undefined};
  let script=document.getElementById("sarina-product-jsonld") as HTMLScriptElement|null;
  if(!script){script=document.createElement("script");script.id="sarina-product-jsonld";script.type="application/ld+json";document.head.appendChild(script);}script.textContent=JSON.stringify(schema);
 },[data]);
 const images=safeImages(data?.images);
 return <section className="market-share-card" dir="rtl" aria-label="نمایش محصول هم‌رسانی‌شده">
  {onClose&&<button type="button" className="market-share-close" onClick={onClose}>بازگشت به بازارگاه</button>}
  {loading?<div className="market-share-state"><LoaderCircle className="spin" size={25}/> در حال دریافت اطلاعات محصول...</div>:error?<div className="market-share-state"><Package size={28}/><strong>{error}</strong><button type="button" onClick={()=>window.location.href=window.location.origin}>رفتن به بازارگاه</button></div>:data&&<>
   <div className="market-share-brand"><span><Leaf size={18}/> SARINA</span><small>بازارگاه محصولات کشاورزی</small></div>
   <div className="market-share-layout">
    <div className="market-share-gallery">{images.length?images.map((src,i)=><img key={src+i} src={src} alt={data.title} loading="lazy"/>):<div className="market-share-placeholder"><Leaf size={45}/><span>تصویر محصول ثبت نشده</span></div>}</div>
    <div className="market-share-info"><span className="market-share-category">{data.category||"محصول کشاورزی"}</span><h1>{data.title}</h1><p>{data.description||"توضیحات تکمیلی این محصول ثبت نشده است."}</p>
     {data.seller_label&&<div className="market-share-seller"><ShieldCheck size={16}/>{data.seller_label}<BadgeCheck size={15}/></div>}
     <div className="market-share-facts">
      {(data.origin_region||data.origin_country)&&<span><MapPin size={14}/>{[data.origin_region,data.origin_country].filter(Boolean).join("، ")}</span>}
      {data.item_type==="farmer_offer"?<><span>مقدار قابل عرضه: <b>{data.expected_quantity??"نامشخص"} {data.unit_label||"واحد"}</b></span><span>وضعیت: <b>{data.availability_state==="pre_harvest"?"پیش از برداشت":data.availability_state==="ready_for_packaging"?"آماده برنامه‌ریزی بسته‌بندی":"آماده تحویل"}</b></span><span>آمادگی مورد انتظار: <b>{faDate(data.expected_ready_date)}</b></span><span>شواهد کیفیت: <b>{data.quality_evidence_status==="specialist_verified"?"تأیید متخصص":data.quality_evidence_status==="documented"?"دارای مدرک":"اظهار کشاورز"}</b></span>{data.quality_claims&&<span>ویژگی‌های اعلامی: <b>{data.quality_claims}</b></span>}{(data.packaging_capabilities||[]).length>0&&<span>امکانات بسته‌بندی: <b>{data.packaging_capabilities?.join("، ")}</b></span>}</>:<><span>کیفیت اعلامی: <b>{data.quality_grade||"ثبت نشده"}</b></span><span>قیمت: <b>{money(data.price,data.currency,data.unit_label)}</b></span></>}
     </div>
     <div className="market-share-actions"><button type="button" onClick={()=>void share()}><Share2 size={17}/> هم‌رسانی محصول</button>{onSellerClick&&data.seller_label&&<button type="button" className="secondary" onClick={()=>onSellerClick(data.seller_label||"فروشنده SARINA")}>مشاهده ویترین فروشنده <ArrowLeft size={16}/></button>}{onLogin&&<button type="button" className="secondary" onClick={onLogin}>ورود برای گفت‌وگو و خرید <ArrowLeft size={16}/></button>}</div>
     {shareNotice&&<small className="market-share-notice" role="status">{shareNotice}</small>}
     <small className="market-share-disclaimer">اطلاعات هویتی و تماس خصوصی فروشنده نمایش داده نمی‌شود. اطلاعات کیفیت و مقدار، مطابق وضعیت ثبت‌شده و سطح شواهد آن معرفی شده است.</small>
    </div>
   </div>
  </>}
 </section>;
}
