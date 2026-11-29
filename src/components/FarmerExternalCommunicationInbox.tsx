import {useCallback,useEffect,useState} from "react";
import {ArrowLeft,ArrowUp,Building2,LoaderCircle,RefreshCw,ShoppingBag,Store} from "lucide-react";
import {supabase} from "../lib/supabase";

type Channel="sellers"|"buyers"|"institutions";
type Props={userId:string;channel:Channel;onBack:()=>void};
const db=supabase as any;
const stamp=(v:string)=>new Date(v).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short"});
const labels:Record<Channel,{title:string;hint:string;icon:any}>={
 sellers:{title:"پیام فروشندگان",hint:"پاسخ فروشندگان تجهیزات و نهاده‌هایی که با آن‌ها ارتباط گرفته‌اید",icon:Store},
 buyers:{title:"پیام خریداران",hint:"درخواست‌ها و پیام‌های خریداران محصولات شما",icon:ShoppingBag},
 institutions:{title:"مکاتبات جهاد و سازمان‌ها",hint:"گفت‌وگوهای رسمی مرتبط با حساب شما",icon:Building2}
};
export default function FarmerExternalCommunicationInbox({userId,channel,onBack}:Props){
 const [rows,setRows]=useState<any[]>([]);
 const [active,setActive]=useState<any|null>(null);
 const [messages,setMessages]=useState<any[]>([]);
 const [draft,setDraft]=useState("");
 const [loading,setLoading]=useState(true);
 const [sending,setSending]=useState(false);
 const [notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  if(!supabase||!userId)return;
  setLoading(true);setNotice("");
  try{
   if(channel==="institutions"){
    const {data,error}=await db.from("institutional_message_threads").select("id,subject,status,organization_display_name,updated_at,created_at").eq("recipient_user_id",userId).order("updated_at",{ascending:false}).limit(100);
    if(error)throw error;setRows(data||[]);
   }else if(channel==="sellers"){
    const {data,error}=await db.from("marketplace_quote_requests").select("id,seller_id,product_id,quantity,unit_label,message,status,seller_response,created_at").eq("buyer_user_id",userId).order("created_at",{ascending:false}).limit(100);
    if(error)throw error;setRows(data||[]);
   }else{
    const {data:sellers,error:sellerError}=await db.from("marketplace_sellers").select("id").eq("owner_user_id",userId);
    if(sellerError)throw sellerError;
    const ids=(sellers||[]).map((s:any)=>s.id);
    if(!ids.length){setRows([]);return;}
    const {data,error}=await db.from("marketplace_sales_leads").select("id,seller_id,product_id,buyer_name,buyer_type,country,region,city,need_description,target_quantity,unit_label,contact_method,verification_status,stage,created_at").in("seller_id",ids).order("created_at",{ascending:false}).limit(100);
    if(error)throw error;setRows(data||[]);
   }
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت پیام‌ها انجام نشد.");}
  finally{setLoading(false);}
 },[userId,channel]);
 useEffect(()=>{setRows([]);setActive(null);setMessages([]);void refresh();},[refresh]);
 const openThread=async(row:any)=>{
  setActive(row);setMessages([]);setNotice("");
  if(channel!=="institutions")return;
  const {data,error}=await db.from("institutional_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("thread_id",row.id).order("created_at",{ascending:true}).limit(200);
  if(error){setNotice("دریافت متن مکاتبه ممکن نشد: "+error.message);return;}
  setMessages(data||[]);
 };
 const send=async()=>{
  if(!active||!draft.trim()||sending)return;
  setSending(true);setNotice("");
  try{
   if(channel==="institutions"){
    const {error}=await db.rpc("reply_institutional_message",{p_thread_id:active.id,p_message:draft.trim()});
    if(error)throw error;
    setDraft("");await openThread(active);await refresh();
   }else{
    setNotice("پاسخ درون‌برنامه‌ای برای این نوع پیام هنوز در زیرساخت بازارگاه تعریف نشده است؛ اطلاعات تماس ثبت‌شده را می‌توان از مسیر امن فروشگاه پیگیری کرد.");
   }
  }catch(e){setNotice(e instanceof Error?e.message:"ارسال پاسخ انجام نشد.");}
  finally{setSending(false);}
 };
 const meta=labels[channel];const Icon=meta.icon;
 return <section className="sarina-external-inbox" dir="rtl">
  <header className="sarina-external-inbox-head"><button type="button" onClick={onBack}><ArrowLeft size={17}/> بازگشت</button><div><b>{meta.title}</b><small>{meta.hint}</small></div><button type="button" onClick={()=>void refresh()} aria-label="به‌روزرسانی"><RefreshCw size={17}/></button></header>
  {!active?<div className="sarina-external-inbox-list">{loading?<p><LoaderCircle size={17}/> در حال دریافت پیام‌ها…</p>:rows.length===0?<p className="sarina-inbox-empty">هنوز پیام یا درخواست ثبت‌شده‌ای در این صندوق وجود ندارد.</p>:rows.map(row=><button type="button" key={row.id} onClick={()=>void openThread(row)} className="sarina-external-inbox-row"><Icon size={19}/><span><b>{channel==="institutions"?row.organization_display_name||"سازمان":channel==="sellers"?"درخواست قیمت از فروشنده":"درخواست خریدار · "+(row.buyer_name||"خریدار")}</b><small>{channel==="institutions"?row.subject:channel==="sellers"?(row.message||"درخواست قیمت"):row.need_description||"درخواست محصول"}</small><small>{stamp(row.created_at)}</small></span></button>)}</div>:<div className="sarina-external-inbox-thread"><button type="button" className="sarina-inbox-back" onClick={()=>setActive(null)}>← فهرست پیام‌ها</button><h3>{channel==="institutions"?active.subject:channel==="sellers"?"درخواست از فروشنده":"پیام خریدار"}</h3>{channel==="institutions"?messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"سازمان"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>):<article className="sarina-inbox-message"><small>{stamp(active.created_at)}</small><p>{channel==="sellers"?active.message||"درخواست قیمت":active.need_description||"درخواست خریدار"}</p>{channel==="buyers"&&<small>مقدار: {active.target_quantity??"—"} {active.unit_label||""} · روش تماس: {active.contact_method||"ثبت نشده"}</small>}{channel==="sellers"&&active.seller_response&&<p>پاسخ فروشنده: {active.seller_response}</p>}</article>}
  {channel==="institutions"&&<form onSubmit={e=>{e.preventDefault();void send();}} className="sarina-inbox-compose"><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="پاسخ خود را بنویسید…" maxLength={5000}/><button type="submit" disabled={!draft.trim()||sending}>{sending?<LoaderCircle size={17}/>:<ArrowUp size={17}/>}</button></form>}
  {channel!=="institutions"&&<p className="sarina-inbox-limitation">این صندوق فقط پیام‌ها و درخواست‌های ثبت‌شده را نمایش می‌دهد؛ گفت‌وگوی دوطرفه بازارگاه هنوز به پیام‌رسان اختصاصی متصل نشده است.</p>}
  </div>}
  {notice&&<p role="status" className="sarina-inbox-notice">{notice}</p>}
 </section>;
}
