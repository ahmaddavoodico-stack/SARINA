import {useEffect,useRef,useState} from "react";
import {MessageCircle,Send,X,ShieldCheck,LoaderCircle} from "lucide-react";
import {trackMarketingEvent} from "../lib/marketing-attribution";

declare global { interface Window { turnstile?: {render:(el:string|HTMLElement,opts:Record<string,unknown>)=>string;remove:(id:string)=>void}; } }
type ChatMessage={role:"customer"|"sarina"|"seller";text:string;at?:string};
type MatchedProduct={id:string;name:string;seller_name:string;price:number|null;currency:string;unit_label:string;minimum_order_qty:number;origin_country:string|null;origin_region:string|null};
const endpoint=(import.meta.env.VITE_SUPABASE_URL as string|undefined)?.replace(/\/$/,"")+"/functions/v1/sarina-sales-gateway";
const siteKey=import.meta.env.VITE_TURNSTILE_SITE_KEY as string|undefined;
const consentVersion="sales-v1";

export default function SarinaSalesChat(){
 const[open,setOpen]=useState(false),[consent,setConsent]=useState(false),[followConsent,setFollowConsent]=useState(false);
 const[verified,setVerified]=useState(""),[token,setToken]=useState(""),[draft,setDraft]=useState("");
 const[messages,setMessages]=useState<ChatMessage[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const[initialized,setInitialized]=useState(false),[after,setAfter]=useState("");const[products,setProducts]=useState<MatchedProduct[]>([]);
 const widgetRef=useRef<string|null>(null),mountRef=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{if(!open)return;const path=location.pathname.split("/").filter(Boolean);const itemType=path[0]==="offer"?"farmer_offer":"catalog_product";const itemId=path[1]||"";trackMarketingEvent("sales_chat_open",itemType,itemId);},[open]);
 useEffect(()=>{if(!open||initialized||!siteKey||!mountRef.current)return;let disposed=false;
  const render=()=>{if(disposed||!window.turnstile||!mountRef.current)return;widgetRef.current=window.turnstile.render(mountRef.current,{sitekey:siteKey,callback:(value:string)=>setVerified(value),"expired-callback":()=>setVerified(""),"error-callback":()=>setError("بررسی امنیتی انجام نشد؛ دوباره تلاش کن.")});};
  if(window.turnstile)render();else{let script=document.querySelector<HTMLScriptElement>('script[data-sarina-turnstile]');if(!script){script=document.createElement("script");script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";script.async=true;script.defer=true;script.dataset.sarinaTurnstile="true";document.head.appendChild(script);}script.addEventListener("load",render);}
  return()=>{disposed=true;if(widgetRef.current&&window.turnstile){window.turnstile.remove(widgetRef.current);widgetRef.current=null;}};
 },[open,initialized]);
 async function call(body:Record<string,unknown>,auth?:string,idempotency?:string){
  if(!endpoint||endpoint.startsWith("undefined"))throw new Error("نشانی سرویس گفت‌وگوی سارینا پیکربندی نشده است.");
  const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:"Bearer "+auth}:{}),...(idempotency?{"Idempotency-Key":idempotency}:{})},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(typeof data.error==="string"?data.error:"سرویس موقتاً در دسترس نیست.");return data;
 }
 async function start(){
  if(!consent||!verified||busy)return;setBusy(true);setError("");
  try{const data=await call({action:"create_session",channel:"web",data_processing_consent:true,follow_up_consent:followConsent,consent_version:consentVersion,turnstile_token:verified,attribution:(()=>{let saved:any={};try{saved=JSON.parse(localStorage.getItem("sarina_market_attribution")||"{}");}catch{}const q=new URLSearchParams(location.search);return {source:q.get("utm_source")||saved.last_touch?.source||"sarina_store",medium:q.get("utm_medium")||saved.last_touch?.medium||"direct",campaign:q.get("utm_campaign")||saved.last_touch?.campaign||null,campaign_id:q.get("utm_id")||saved.last_touch?.campaign_id||null,referrer_host:document.referrer?(()=>{try{return new URL(document.referrer).hostname;}catch{return "";}})():"",content:q.get("utm_content")||location.pathname};})()});
   setToken(data.session_token);setInitialized(true);setMessages([{role:"sarina",text:"سلام، من سارینا هستم. برای اینکه محصول مناسب‌تری پیشنهاد بدهم، اول بگو دنبال چه محصول یا خدمتی هستی؟"}]);
  }catch(e){setError(e instanceof Error?e.message:"شروع گفت‌وگو انجام نشد.");}finally{setBusy(false);}
 }
 async function send(){
  const text=draft.trim();if(!text||!token||busy)return;setDraft("");setMessages(old=>[...old,{role:"customer",text}]);setBusy(true);setError("");
  try{const data=await call({action:"message",text},token,crypto.randomUUID());if(data.assistant_reply)setMessages(old=>[...old,{role:"sarina",text:data.assistant_reply}]);if(Array.isArray(data.products))setProducts(data.products as MatchedProduct[]);}
  catch(e){setError(e instanceof Error?e.message:"ارسال پیام انجام نشد.");setDraft(text);}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(!token)return;let alive=true;const poll=async()=>{try{const data=await call({action:"poll",after:after||null},token);if(!alive)return;const incoming=(data.messages||[]) as Array<{content:string;created_at:string}>;if(incoming.length){setMessages(old=>[...old,...incoming.map(m=>({role:"seller" as const,text:m.content,at:m.created_at}))]);setAfter(incoming[incoming.length-1].created_at);}}catch{/* temporary poll failures are retried on the next cycle */}};
  void poll();const timer=window.setInterval(()=>void poll(),6000);return()=>{alive=false;window.clearInterval(timer);};
 },[token,after]);
 return <div className="sarina-sales-chat" dir="rtl">
  {open&&<section className="sarina-sales-chat-panel" aria-label="گفت‌وگوی فروش سارینا">
   <header><span><MessageCircle size={18}/> همراه خرید سارینا</span><button type="button" onClick={()=>setOpen(false)} aria-label="بستن"><X size={19}/></button></header>
   {!initialized?<div className="sarina-sales-chat-start"><ShieldCheck size={26}/><strong>برای انتخاب آگاهانه کنارتم</strong><p>پیامت برای کشف نیاز و پیشنهاد محصولات تأییدشده پردازش می‌شود. اطلاعات تماس یا هویتت بدون اجازه جداگانه دریافت نمی‌شود.</p>
    <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> با پردازش پیام‌ها برای پاسخ‌گویی موافقم.</label>
    <label><input type="checkbox" checked={followConsent} onChange={e=>setFollowConsent(e.target.checked)}/> اجازه می‌دهم در صورت درخواست خودم، فروشنده از همین گفت‌وگو پیگیری کند. (اختیاری)</label>
    {siteKey?<><div ref={mountRef}/><button type="button" disabled={!consent||!verified||busy} onClick={()=>void start()}>{busy?<LoaderCircle size={16}/>:"شروع گفت‌وگو"}</button></>:<p className="sarina-sales-chat-error">راه‌اندازی بررسی امنیتی هنوز کامل نشده است.</p>}
   </div>:<><div className="sarina-sales-chat-messages">{messages.map((m,i)=><div key={i} className={"sarina-sales-chat-message "+m.role}><small>{m.role==="customer"?"شما":m.role==="seller"?"فروشنده":"سارینا"}</small><p>{m.text}</p></div>)}{busy&&<span className="sarina-sales-chat-typing">سارینا در حال بررسی…</span>}</div>{products.length>0&&<div className="sarina-sales-chat-products"><strong>محصولات منطبق از کاتالوگ تأییدشده</strong>{products.map(p=><article key={p.id}><b>{p.name}</b><span>{p.seller_name}</span><small>{p.price===null?"قیمت نیازمند استعلام":Number(p.price).toLocaleString("fa-IR")+" "+p.currency+" / "+p.unit_label}</small><small>حداقل سفارش: {p.minimum_order_qty} {p.unit_label}</small><small>{[p.origin_region,p.origin_country].filter(Boolean).join("، ")||"مبدأ اعلام نشده"}</small></article>)}</div>}<form onSubmit={e=>{e.preventDefault();void send();}}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="نیازت رو برام بنویس…" maxLength={4000}/><button type="submit" disabled={!draft.trim()||busy} aria-label="ارسال"><Send size={18}/></button></form></>}
   {error&&<p className="sarina-sales-chat-error" role="alert">{error}</p>}
   <footer>قیمت، موجودی و تحویل فقط پس از تأیید فروشنده قطعی است.</footer>
  </section>}
  <button type="button" className="sarina-sales-chat-launch" onClick={()=>setOpen(v=>!v)} aria-label={open?"بستن گفت‌وگو":"گفت‌وگو با سارینا"}><MessageCircle size={20}/><span>از سارینا بپرس</span></button>
 </div>;
}
