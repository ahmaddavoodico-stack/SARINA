import {useCallback,useEffect,useMemo,useState} from "react";
import {BarChart3,Check,Copy,ExternalLink,Link2,Megaphone,MessageCircle,MousePointerClick,Plus,RefreshCw,Target} from "lucide-react";
import {supabase} from "../lib/supabase";

type Product = {item_type:"farmer_offer"|"catalog_product";item_id:string;title:string;seller_name:string;image_urls:unknown};
type Campaign = {id:string;campaign_code:string;name:string;item_type:"farmer_offer"|"catalog_product";item_id:string;source:string;medium:string;campaign:string;content:string;language:string;created_at:string;product_views:number;chat_opens:number;conversations:number};
const sourceOptions=[["instagram","اینستاگرام"],["facebook","فیسبوک"],["telegram","تلگرام"],["bale","بله"],["eitaa","ایتا"],["whatsapp","واتس‌اپ"],["other","سایر"]];
const mediumOptions=[["paid_social","تبلیغ پولی"],["organic_social","انتشار عادی"],["referral","ارجاع"],["messaging","پیام‌رسان"]];
const imageOf=(value:unknown)=>Array.isArray(value)?value.find((x):x is string=>typeof x==="string"&&x.startsWith("https://"))||"": "";
const numberText=(value:number)=>Number(value||0).toLocaleString("fa-IR");
const productKey=(p:Product)=>p.item_type+":"+p.item_id;

export default function AdminAdIntelligenceWorkspace(){
 const[products,setProducts]=useState<Product[]>([]);
 const[campaigns,setCampaigns]=useState<Campaign[]>([]);
 const[selected,setSelected]=useState("");
 const[name,setName]=useState("");
 const[source,setSource]=useState("instagram");
 const[medium,setMedium]=useState("paid_social");
 const[language,setLanguage]=useState("auto");
 const[content,setContent]=useState("");
 const[loading,setLoading]=useState(true);
 const[saving,setSaving]=useState(false);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");
 const[copied,setCopied]=useState("");
 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال پایگاه داده در دسترس نیست.");setLoading(false);return;}
  setLoading(true);setError("");
  const [p,c]=await Promise.all([
   (supabase as any).rpc("admin_list_marketing_products"),
   (supabase as any).rpc("admin_list_marketing_campaigns")
  ]);
  if(p.error||c.error){setError("دریافت اطلاعات مرکز تبلیغات ناموفق بود. دسترسی مدیر و اتصال پایگاه داده را بررسی کنید.");}
  else{
   const nextProducts=(p.data||[]) as Product[];
   setProducts(nextProducts);
   setCampaigns((c.data||[]) as Campaign[]);
   if(!selected&&nextProducts.length)setSelected(productKey(nextProducts[0]));
  }
  setLoading(false);
 },[selected]);
 useEffect(()=>{void load();},[]);
 const chosen=useMemo(()=>products.find(p=>productKey(p)===selected)||null,[products,selected]);
 const totals=useMemo(()=>campaigns.reduce((a,c)=>({views:a.views+Number(c.product_views||0),chats:a.chats+Number(c.chat_opens||0),conversations:a.conversations+Number(c.conversations||0)}),{views:0,chats:0,conversations:0}),[campaigns]);
 function linkFor(c:Campaign){
  const url=new URL((c.item_type==="farmer_offer"?"/offer/":"/product/")+c.item_id,window.location.origin);
  if(c.language!=="auto")url.searchParams.set("lang",c.language);
  url.searchParams.set("utm_source",c.source);
  url.searchParams.set("utm_medium",c.medium);
  url.searchParams.set("utm_campaign",c.campaign);
  if(c.content)url.searchParams.set("utm_content",c.content);
  url.searchParams.set("utm_id",c.campaign_code);
  return url.toString();
 }
 async function createCampaign(){
  if(!supabase||!chosen||name.trim().length<2)return;
  setSaving(true);setError("");setNotice("");
  const {data,error:rpcError}=await (supabase as any).rpc("admin_create_marketing_campaign",{
   p_name:name.trim(),p_item_type:chosen.item_type,p_item_id:chosen.item_id,
   p_source:source,p_medium:medium,p_campaign:name.trim(),p_content:content.trim(),p_language:language
  });
  setSaving(false);
  if(rpcError){setError("ساخت کمپین انجام نشد. فقط محصول منتشرشده و تأییدشده قابل تبلیغ است.");return;}
  setName("");setContent("");setNotice("کمپین ساخته شد و لینک اختصاصی آن آماده است.");
  await load();
 }
 async function copyLink(c:Campaign){
  try{await navigator.clipboard.writeText(linkFor(c));setCopied(c.id);setNotice("لینک اختصاصی کمپین کپی شد.");window.setTimeout(()=>setCopied(""),1800);}
  catch{setError("کپی خودکار ممکن نشد؛ لینک را از گزینه بازکردن صفحه بردارید.");}
 }
 return <main dir="rtl" style={{maxWidth:1180,margin:"0 auto",padding:"12px 0 36px",color:"#183629"}}>
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:14,flexWrap:"wrap",marginBottom:20}}>
   <div><span style={{fontSize:12,fontWeight:800,color:"#27834e",letterSpacing:1}}>SARINA · MARKETING INTELLIGENCE</span><h1 style={{fontSize:27,margin:"7px 0"}}>مرکز تبلیغات محصولات</h1><p style={{margin:0,color:"#617267",lineHeight:1.9}}>ساخت لینک اختصاصی، سنجش بازدید و مشاهده تبدیل مخاطب به گفت‌وگوی فروش.</p></div>
   <button type="button" onClick={()=>void load()} disabled={loading} style={{display:"inline-flex",alignItems:"center",gap:8,border:"1px solid #d7e3da",borderRadius:11,padding:"10px 14px",background:"#fff",color:"#244a35",font:"inherit",cursor:"pointer"}}><RefreshCw size={16}/> به‌روزرسانی</button>
  </header>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:12,marginBottom:18}}>
   {[{label:"بازدید محصول از کمپین‌ها",value:totals.views,icon:MousePointerClick},{label:"بازشدن گفت‌وگوی فروش",value:totals.chats,icon:MessageCircle},{label:"شروع گفت‌وگوی ثبت‌شده",value:totals.conversations,icon:BarChart3}].map((x)=><article key={x.label} style={{background:"#fff",border:"1px solid #e1e9e3",borderRadius:16,padding:16,boxShadow:"0 5px 18px rgba(20,50,30,.04)"}}><x.icon size={20} color="#2b8a52"/><div style={{fontSize:12,color:"#6a7a70",marginTop:10}}>{x.label}</div><strong style={{display:"block",fontSize:25,marginTop:4}}>{numberText(x.value)}</strong></article>)}
  </div>
  <section style={{background:"#fff",border:"1px solid #dfe9e1",borderRadius:18,padding:18,marginBottom:20}}>
   <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14}}><span style={{width:38,height:38,borderRadius:12,background:"#eaf6ed",display:"grid",placeItems:"center",color:"#27834e"}}><Plus size={20}/></span><div><h2 style={{fontSize:18,margin:0}}>ساخت کمپین جدید</h2><small style={{color:"#6a7a70"}}>برای هر محصول و هر مسیر تبلیغاتی، یک لینک مستقل بساز.</small></div></div>
   {products.length===0&&!loading?<p style={{color:"#8b5b28"}}>در حال حاضر محصول منتشرشده و تأییدشده‌ای برای تبلیغ در دسترس نیست.</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12}}>
    <label style={{display:"grid",gap:6,fontSize:13,fontWeight:700}}>محصول یا عرضه<select value={selected} onChange={e=>setSelected(e.target.value)} style={fieldStyle}>{products.map(p=><option key={productKey(p)} value={productKey(p)}>{p.title} · {p.seller_name}</option>)}</select></label>
    <label style={{display:"grid",gap:6,fontSize:13,fontWeight:700}}>نام کمپین<input value={name} onChange={e=>setName(e.target.value)} maxLength={120} placeholder="مثلاً خرمای برحی – بازار روسیه" style={fieldStyle}/></label>
    <label style={{display:"grid",gap:6,fontSize:13,fontWeight:700}}>کانال تبلیغ<select value={source} onChange={e=>setSource(e.target.value)} style={fieldStyle}>{sourceOptions.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></label>
    <label style={{display:"grid",gap:6,fontSize:13,fontWeight:700}}>نوع انتشار<select value={medium} onChange={e=>setMedium(e.target.value)} style={fieldStyle}>{mediumOptions.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></label>
    <label style={{display:"grid",gap:6,fontSize:13,fontWeight:700}}>زبان مقصد<select value={language} onChange={e=>setLanguage(e.target.value)} style={fieldStyle}><option value="auto">تشخیص خودکار زبان مخاطب</option><option value="fa">فارسی</option><option value="en">English</option><option value="ar">العربية</option><option value="ru">Русский</option><option value="zh-CN">中文</option></select></label>
    <label style={{display:"grid",gap:6,fontSize:13,fontWeight:700}}>شناسه محتوا / نسخه آگهی<input value={content} onChange={e=>setContent(e.target.value)} maxLength={120} placeholder="مثلاً video-01 یا story-02" style={fieldStyle}/></label>
   </div>}
   {chosen&&<div style={{display:"flex",alignItems:"center",gap:12,marginTop:14,padding:10,borderRadius:12,background:"#f7faf7"}}>{imageOf(chosen.image_urls)&&<img src={imageOf(chosen.image_urls)} alt="" style={{width:54,height:54,objectFit:"cover",borderRadius:10}}/>}<div><strong>{chosen.title}</strong><div style={{fontSize:12,color:"#66786c"}}>{chosen.seller_name} · {chosen.item_type==="farmer_offer"?"عرض محصول کشاورز":"محصول کاتالوگ"}</div></div></div>}
   <button type="button" onClick={()=>void createCampaign()} disabled={saving||!chosen||name.trim().length<2} style={{marginTop:15,display:"inline-flex",alignItems:"center",gap:8,border:0,borderRadius:11,padding:"11px 17px",background:"#247a47",color:"#fff",font:"inherit",fontWeight:800,cursor:"pointer",opacity:saving||!chosen||name.trim().length<2?.55:1}}><Target size={17}/>{saving?"در حال ساخت...":"ساخت کمپین و لینک اختصاصی"}</button>
  </section>
  {error&&<div role="alert" style={{padding:12,borderRadius:10,background:"#fff2ef",color:"#a33d2c",marginBottom:12}}>{error}</div>}
  {notice&&<div role="status" style={{padding:12,borderRadius:10,background:"#edf8ef",color:"#246a3b",marginBottom:12}}>{notice}</div>}
  <section style={{background:"#fff",border:"1px solid #dfe9e1",borderRadius:18,padding:18}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:14}}><div><h2 style={{fontSize:18,margin:0}}>کمپین‌های ثبت‌شده</h2><small style={{color:"#6a7a70"}}>عملکرد واقعی لینک‌ها از زمان فعال‌شدن ردیابی</small></div><Megaphone color="#27834e"/></div>
   {loading?<p style={{color:"#6a7a70"}}>در حال دریافت داده‌ها...</p>:campaigns.length===0?<div style={{padding:26,textAlign:"center",color:"#6a7a70"}}><Link2 size={26}/><p>هنوز کمپینی ساخته نشده است.</p></div>:<div style={{display:"grid",gap:12}}>{campaigns.map(c=><article key={c.id} style={{border:"1px solid #e5ece6",borderRadius:14,padding:14}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><strong>{c.name}</strong><div style={{fontSize:12,color:"#718075",marginTop:4}}>{c.source} · {c.medium} · {c.language==="auto"?"زبان خودکار":c.language} · {new Date(c.created_at).toLocaleDateString("fa-IR")}</div></div><span style={{fontSize:11,color:"#557060",background:"#f1f7f2",padding:"5px 9px",borderRadius:20}}>کد {c.campaign_code}</span></div>
    <div style={{display:"flex",gap:10,flexWrap:"wrap",margin:"13px 0",fontSize:13}}><span><MousePointerClick size={14} style={{verticalAlign:"middle"}}/> بازدید: <b>{numberText(c.product_views)}</b></span><span><MessageCircle size={14} style={{verticalAlign:"middle"}}/> بازشدن چت: <b>{numberText(c.chat_opens)}</b></span><span><BarChart3 size={14} style={{verticalAlign:"middle"}}/> شروع گفتگو: <b>{numberText(c.conversations)}</b></span></div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={()=>void copyLink(c)} style={actionStyle}><Copy size={15}/>{copied===c.id?"کپی شد":"کپی لینک تبلیغ"}</button><a href={linkFor(c)} target="_blank" rel="noreferrer" style={{...actionStyle,textDecoration:"none"}}><ExternalLink size={15}/> مشاهده صفحه محصول</a></div>
   </article>)}</div>}
  </section>
  <p style={{fontSize:12,color:"#75847a",lineHeight:1.9,marginTop:14}}>حریم خصوصی: شناسه بازدیدکننده به‌صورت هش ذخیره می‌شود؛ نام، شماره تماس و موقعیت دقیق بازدیدکننده جمع‌آوری نمی‌شود. آمار فروش قطعی در مرحله بعد به سفارش‌های بازارگاه متصل خواهد شد.</p>
 </main>;
}

const fieldStyle:React.CSSProperties={width:"100%",boxSizing:"border-box",minHeight:43,padding:"9px 11px",border:"1px solid #d9e3db",borderRadius:10,background:"#fff",color:"#234333",font:"inherit",fontWeight:500};
const actionStyle:React.CSSProperties={display:"inline-flex",alignItems:"center",gap:7,border:"1px solid #dce6de",borderRadius:9,padding:"8px 11px",background:"#f8fbf8",color:"#24573a",font:"inherit",fontSize:12,fontWeight:700,cursor:"pointer"};
