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
function faDate(value?:string|null,locale="fa"){if(!value)return "—";const d=new Date(value+"T12:00:00");return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat(locale).format(d);}
const money=(value:any,currency?:string,unit?:string,locale="fa")=>value===null||value===undefined?(locale==="fa"?"قیمت با استعلام":"Quote required"):new Intl.NumberFormat(locale).format(Number(value))+" "+(currency||"")+" / "+(unit||"");

export default function MarketplaceShareCard({itemType,itemId,onLogin,onClose,onSellerClick,locale="fa"}:{itemType:"farmer_offer"|"catalog_product";itemId:string;onLogin?:()=>void;onClose?:()=>void;onSellerClick?:(sellerLabel:string)=>void;locale?:string}){
 const rtl=["fa","ar","ur"].includes(locale);
 const t:Record<string,Record<string,string>>={
 fa:{loading:"در حال دریافت اطلاعات محصول...",missing:"این محصول دیگر برای نمایش عمومی در دسترس نیست یا انتشار آن لغو شده است.",market:"بازگشت به بازارگاه",brand:"بازارگاه محصولات کشاورزی",category:"محصول کشاورزی",origin:"مبدأ",noImage:"تصویر محصول ثبت نشده",noDescription:"توضیحات تکمیلی این محصول ثبت نشده است.",quantity:"مقدار قابل عرضه",status:"وضعیت",pre:"پیش از برداشت",ready:"آماده برنامه‌ریزی بسته‌بندی",delivery:"آماده تحویل",date:"آمادگی مورد انتظار",evidence:"شواهد کیفیت",verified:"تأیید متخصص",documented:"دارای مدرک",farmer:"اظهار کشاورز",claims:"ویژگی‌های اعلامی",packaging:"امکانات بسته‌بندی",quality:"کیفیت اعلامی",price:"قیمت",share:"هم‌رسانی محصول",store:"مشاهده ویترین فروشنده",buy:"ورود برای گفت‌وگو و خرید",privacy:"اطلاعات هویتی و تماس خصوصی فروشنده نمایش داده نمی‌شود. اطلاعات کیفیت و مقدار، مطابق وضعیت ثبت‌شده و سطح شواهد آن معرفی شده است.",shared:"هم‌رسانی باز شد.",copied:"پیوند محصول و توضیحات کپی شد.",shareError:"هم‌رسانی انجام نشد؛ دوباره تلاش کنید."},
 en:{loading:"Loading product details...",missing:"This product is no longer publicly available.",market:"Back to marketplace",brand:"Agricultural marketplace",category:"Farm product",origin:"Origin",noImage:"No product image provided",noDescription:"No additional product description has been provided.",quantity:"Available quantity",status:"Status",pre:"Pre-harvest",ready:"Preparing for packaging",delivery:"Ready for delivery",date:"Expected readiness",evidence:"Quality evidence",verified:"Specialist verified",documented:"Documented",farmer:"Grower stated",claims:"Declared attributes",packaging:"Packaging capabilities",quality:"Declared quality",price:"Price",share:"Share product",store:"View seller storefront",buy:"Sign in to contact and buy",privacy:"Private seller identity and contact details are not shown. Quality and quantity are presented according to their recorded evidence level.",shared:"Share opened.",copied:"Product link and details copied.",shareError:"Could not share. Please try again."},
 ru:{loading:"Загрузка информации о товаре...",missing:"Этот товар больше недоступен для публичного просмотра.",market:"Назад на рынок",brand:"Рынок сельхозпродукции",category:"Фермерский продукт",origin:"Происхождение",noImage:"Изображение товара не добавлено",noDescription:"Дополнительное описание не предоставлено.",quantity:"Доступное количество",status:"Статус",pre:"До сбора урожая",ready:"Подготовка к упаковке",delivery:"Готово к доставке",date:"Ожидаемая готовность",evidence:"Подтверждение качества",verified:"Проверено специалистом",documented:"Документально подтверждено",farmer:"Заявлено фермером",claims:"Заявленные свойства",packaging:"Возможности упаковки",quality:"Заявленное качество",price:"Цена",share:"Поделиться товаром",store:"Витрина продавца",buy:"Войти для связи и покупки",privacy:"Личные данные продавца не отображаются. Качество и количество указаны с учетом уровня подтверждения.",shared:"Открыто меню отправки.",copied:"Ссылка и описание скопированы.",shareError:"Не удалось поделиться. Повторите попытку."},
 ar:{loading:"جارٍ تحميل تفاصيل المنتج...",missing:"هذا المنتج لم يعد متاحاً للعرض العام.",market:"العودة إلى السوق",brand:"سوق المنتجات الزراعية",category:"منتج زراعي",origin:"المنشأ",noImage:"لا توجد صورة للمنتج",noDescription:"لا يوجد وصف إضافي للمنتج.",quantity:"الكمية المتاحة",status:"الحالة",pre:"قبل الحصاد",ready:"قيد تجهيز التعبئة",delivery:"جاهز للتسليم",date:"موعد الجاهزية المتوقع",evidence:"أدلة الجودة",verified:"تم التحقق من متخصص",documented:"موثق",farmer:"مصرح به من المزارع",claims:"الخصائص المعلنة",packaging:"إمكانات التعبئة",quality:"الجودة المعلنة",price:"السعر",share:"مشاركة المنتج",store:"عرض متجر البائع",buy:"سجّل الدخول للتواصل والشراء",privacy:"لا تظهر بيانات البائع الخاصة. تُعرض الجودة والكمية وفقاً للأدلة المسجلة.",shared:"تم فتح المشاركة.",copied:"تم نسخ الرابط والتفاصيل.",shareError:"تعذرت المشاركة، حاول مرة أخرى."},
 "zh-CN":{loading:"正在加载产品信息…",missing:"该产品目前无法公开查看。",market:"返回市场",brand:"农产品市场",category:"农产品",origin:"产地",noImage:"尚未提供产品图片",noDescription:"暂无更多产品说明。",quantity:"可供数量",status:"状态",pre:"收获前",ready:"准备包装",delivery:"可交付",date:"预计备货日期",evidence:"质量依据",verified:"专家已核验",documented:"有文件记录",farmer:"农户声明",claims:"已声明属性",packaging:"包装能力",quality:"声明质量",price:"价格",share:"分享产品",store:"查看卖家店铺",buy:"登录后联系并购买",privacy:"不显示卖家的私人身份和联系方式。质量和数量依据已记录的证据等级展示。",shared:"已打开分享。",copied:"产品链接和说明已复制。",shareError:"分享失败，请重试。"}
 };
 const words=t[locale]||t.en;
 const[data,setData]=useState<ShareCardData|null>(null);const[loading,setLoading]=useState(true);const[error,setError]=useState("");const[shareNotice,setShareNotice]=useState("");
 useEffect(()=>{let active=true;(async()=>{if(!supabase){setError(words.missing);setLoading(false);return;}const{data,error}=await (supabase as any).rpc("get_marketplace_public_share_card",{p_item_type:itemType,p_item_id:itemId});if(!active)return;if(error||!data){setError(words.missing);setLoading(false);return;}setData(data as ShareCardData);setLoading(false);})();return()=>{active=false;};},[itemType,itemId]);
 const shareUrl=()=>{const url=new URL(window.location.origin+(itemType==="catalog_product"?"/product/":"/offer/")+itemId);url.searchParams.set("lang",locale);url.searchParams.set("utm_source","sarina_share");url.searchParams.set("utm_medium","share");return url.toString();};
 async function share(){const url=shareUrl();const text=[data?.title,data?.description||"",...images.slice(0,3),url].filter(Boolean).join(" | ");try{if(navigator.share){await navigator.share({title:data?.title||"محصول در بازارگاه SARINA",text,url});setShareNotice(words.shared);}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);setShareNotice(words.copied);}else{window.prompt(words.share,url);}}catch(e){if(e instanceof Error&&e.name!=="AbortError")setShareNotice(words.shareError);}}
 useEffect(()=>{
  if(!data)return;
  const canonical=window.location.origin+window.location.pathname;
  const pageTitle=`${data.title} | SARINA`;
  const description=(data.description||"مشاهده مشخصات و اطلاعات عمومی محصول در بازارگاه SARINA.").replace(/\s+/g," ").slice(0,300);
  document.documentElement.lang=locale;document.documentElement.dir=rtl?"rtl":"ltr";document.title=pageTitle;
  const setMeta=(selector:string,attribute:string,value:string)=>{
   let element=document.head.querySelector(selector) as HTMLMetaElement|null;
   if(!element){element=document.createElement("meta");const [key,val]=selector.match(/\[(name|property)="([^"]+)"\]/)?.slice(1)||[];if(key)element.setAttribute(key,val);document.head.appendChild(element);}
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
  const schema={ "@context":"https://schema.org","@type":"Product","name":data.title,"description":description,"image":safeImages(data.images), "category":data.category||undefined,"brand":{"@type":"Brand","name":"SARINA"}, "offers":data.price!==null&&data.price!==undefined?{"@type":"Offer","price":Number(data.price),"priceCurrency":data.currency||undefined,"url":canonical}:undefined};
  let script=document.getElementById("sarina-product-jsonld") as HTMLScriptElement|null;
  if(!script){script=document.createElement("script");script.id="sarina-product-jsonld";script.type="application/ld+json";document.head.appendChild(script);}script.textContent=JSON.stringify(schema).replace(/</g,"\\u003c");
 },[data,locale]);
 const images=safeImages(data?.images);
 return <section className="market-share-card" dir={rtl?"rtl":"ltr"} aria-label={words.category}>
  {onClose&&<button type="button" className="market-share-close" onClick={onClose}>{words.market}</button>}
  {loading?<div className="market-share-state"><LoaderCircle className="spin" size={25}/> {words.loading}</div>:error?<div className="market-share-state"><Package size={28}/><strong>{error}</strong><button type="button" onClick={()=>window.location.href=window.location.origin}>{words.market}</button></div>:data&&<>
   <div className="market-share-brand"><span><Leaf size={18}/> SARINA</span><small>{words.brand}</small></div>
   <div className="market-share-layout">
    <div className="market-share-gallery">{images.length?images.map((src,i)=><img key={src+i} src={src} alt={data.title} loading="lazy"/>):<div className="market-share-placeholder"><Leaf size={45}/><span>{words.noImage}</span></div>}</div>
    <div className="market-share-info"><span className="market-share-category">{data.category||words.category}</span><h1>{data.title}</h1><p>{data.description||words.noDescription}</p>
     {data.seller_label&&<div className="market-share-seller"><ShieldCheck size={16}/>{data.seller_label}<BadgeCheck size={15}/></div>}
     <div className="market-share-facts">
      {(data.origin_region||data.origin_country)&&<span><MapPin size={14}/>{words.origin}: {[data.origin_region,data.origin_country].filter(Boolean).join("، ")}</span>}
      {data.item_type==="farmer_offer"?<><span>{words.quantity}: <b>{data.expected_quantity??"نامشخص"} {data.unit_label||"واحد"}</b></span><span>{words.status}: <b>{data.availability_state==="pre_harvest"?words.pre:data.availability_state==="ready_for_packaging"?words.ready:words.delivery}</b></span><span>{words.date}: <b>{faDate(data.expected_ready_date,locale)}</b></span><span>{words.evidence}: <b>{data.quality_evidence_status==="specialist_verified"?words.verified:data.quality_evidence_status==="documented"?words.documented:words.farmer}</b></span>{data.quality_claims&&<span>{words.claims}: <b>{data.quality_claims}</b></span>}{(data.packaging_capabilities||[]).length>0&&<span>{words.packaging}: <b>{data.packaging_capabilities?.join("، ")}</b></span>}</>:<><span>{words.quality}: <b>{data.quality_grade||"—"}</b></span><span>{words.price}: <b>{money(data.price,data.currency,data.unit_label,locale)}</b></span></>}
     </div>
     <div className="market-share-actions"><button type="button" onClick={()=>void share()}><Share2 size={17}/> {words.share}</button>{onSellerClick&&data.seller_label&&<button type="button" className="secondary" onClick={()=>onSellerClick(data.seller_label||"فروشنده SARINA")}>{words.store} <ArrowLeft size={16}/></button>}{onLogin&&<button type="button" className="secondary" onClick={onLogin}>{words.buy} <ArrowLeft size={16}/></button>}</div>
     {shareNotice&&<small className="market-share-notice" role="status">{shareNotice}</small>}
     <small className="market-share-disclaimer">{words.privacy}</small>
    </div>
   </div>
  </>}
 </section>;
}
