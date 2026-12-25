import {useEffect,useMemo,useState} from "react";
import {ArrowRight,Leaf} from "lucide-react";
import MarketplaceShareCard from "./components/MarketplaceShareCard";
import SarinaSalesChat from "./components/SarinaSalesChat";
import {trackMarketingEvent} from "./lib/marketing-attribution";

const PRODUCT_ID=/^[0-9a-f-]{36}$/i;
const supported=["fa","en","ar","ru","zh-CN"];
const normalizeLocale=(raw:string)=>{const value=(raw||"").replace("_","-");const lower=value.toLowerCase();if(lower.startsWith("zh"))return "zh-CN";if(lower.startsWith("ar"))return "ar";const exact=supported.find(x=>x.toLowerCase()===lower);if(exact)return exact;const base=lower.split("-")[0];return supported.find(x=>x.toLowerCase()===base)||"en";};
const copy:Record<string,Record<string,string>>={
 fa:{market:"بازارگاه SARINA",tagline:"هیچ کشاورزی تنها نیست",more:"مشاهده سایر محصولات در SARINA",footer:"خرید مستقیم و آگاهانه از تولیدکنندگان",language:"زبان"},
 en:{market:"SARINA Marketplace",tagline:"No farmer is alone",more:"Explore more products on SARINA",footer:"Buy directly and confidently from growers",language:"Language"},
 ar:{market:"سوق SARINA",tagline:"لا مزارع وحيد",more:"اكتشف المزيد من المنتجات في SARINA",footer:"اشترِ مباشرة من المنتجين بثقة",language:"اللغة"},
 ru:{market:"Маркетплейс SARINA",tagline:"Ни один фермер не одинок",more:"Другие товары на SARINA",footer:"Покупайте напрямую у производителей",language:"Язык"},
 "zh-CN":{market:"SARINA 农产品市场",tagline:"没有农民是孤单的",more:"在 SARINA 浏览更多产品",footer:"直接向生产者购买",language:"语言"}
};
const rtl=(locale:string)=>["fa","ar","ur"].includes(locale);
function detectLocale(){
 try{const saved=localStorage.getItem("sarina_market_locale");if(saved)return normalizeLocale(saved);}catch{}
 const linked=new URLSearchParams(location.search).get("lang");if(linked)return normalizeLocale(linked);
 return normalizeLocale(navigator.languages?.[0]||navigator.language||"en");
}
function captureAttribution(){
 const params=new URLSearchParams(location.search);
 const referrerHost=(()=>{try{return document.referrer?new URL(document.referrer).hostname.replace(/^www\./,""):"";}catch{return "";}})();
 const source=(params.get("utm_source")||referrerHost.split(".")[0]||"direct").slice(0,80);
 const touch={source,medium:(params.get("utm_medium")||"referral").slice(0,80),campaign:(params.get("utm_campaign")||"").slice(0,120),campaign_id:(params.get("utm_id")||"").slice(0,32),content:(params.get("utm_content")||"").slice(0,120),referrer_host:referrerHost,landing_path:location.pathname,seen_at:new Date().toISOString()};
 try{const old=JSON.parse(localStorage.getItem("sarina_market_attribution")||"null");localStorage.setItem("sarina_market_attribution",JSON.stringify({first_touch:old?.first_touch||touch,last_touch:touch}));}catch{}
}
export default function PublicProductPage(){
 const path=window.location.pathname.split("/").filter(Boolean);
 const itemType=path[0]==="offer"?"farmer_offer":"catalog_product";
 const itemId=path[1]||"";
 const[locale,setLocale]=useState(detectLocale);
 const labels=useMemo(()=>copy[locale]||copy.en,[locale]);
 useEffect(()=>{trackMarketingEvent("product_view",itemType,itemId);},[itemType,itemId]);
 useEffect(()=>{const params=new URLSearchParams(location.search);if(!params.has("lang"))params.set("lang",locale);if(!params.has("utm_source")){let host="";try{host=document.referrer?new URL(document.referrer).hostname.toLowerCase():"";}catch{}const source=host.includes("instagram")?"instagram":host.includes("facebook")?"facebook":host.includes("t.me")||host.includes("telegram")?"telegram":host.includes("bale")?"bale":host.includes("eitaa")?"eitaa":host.includes("whatsapp")||host==="wa.me"?"whatsapp":host?host.split(".")[0]:"direct";params.set("utm_source",source);if(!params.has("utm_medium"))params.set("utm_medium",host?"referral":"direct");}history.replaceState(null,"",location.pathname+"?"+params.toString()+location.hash);captureAttribution();document.documentElement.lang=locale;document.documentElement.dir=rtl(locale)?"rtl":"ltr";document.title="SARINA | "+labels.market;try{localStorage.setItem("sarina_market_locale",locale);}catch{}},[locale,labels.market]);
 function changeLocale(value:string){const next=normalizeLocale(value);setLocale(next);const url=new URL(location.href);url.searchParams.set("lang",next);history.replaceState(null,"",url.pathname+url.search+url.hash);}
 if(!PRODUCT_ID.test(itemId))return <main dir={rtl(locale)?"rtl":"ltr"} className="market-share-card"><h1>{locale==="fa"?"صفحه محصول پیدا نشد":"Product page not found"}</h1><a href="/?marketplace=public">{labels.market}</a></main>;
 return <main className="public-product-page" dir={rtl(locale)?"rtl":"ltr"}>
  <header className="public-product-header"><a href={"/?marketplace=public&lang="+encodeURIComponent(locale)} aria-label={labels.market}><ArrowRight size={18}/> {labels.market}</a><span><Leaf size={17}/> {labels.tagline}</span><label className="public-product-language">{labels.language}<select value={locale} onChange={e=>changeLocale(e.target.value)} aria-label={labels.language}>{supported.map(code=><option key={code} value={code}>{code}</option>)}</select></label></header>
  <MarketplaceShareCard itemType={itemType} itemId={itemId} locale={locale}/>
  <footer className="public-product-footer"><a href={"/?marketplace=public&lang="+encodeURIComponent(locale)}>{labels.more}</a><span>{labels.footer}</span></footer>
  <SarinaSalesChat/>
 </main>;
}
