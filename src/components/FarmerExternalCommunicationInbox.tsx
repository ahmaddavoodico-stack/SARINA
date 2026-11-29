import {useCallback,useEffect,useState} from "react";
import {ArrowLeft,ArrowUp,Building2,LoaderCircle,MessageCircle,RefreshCw,ShoppingBag,Store} from "lucide-react";
import {supabase} from "../lib/supabase";

type Channel="sellers"|"buyers"|"institutions"|"all";
type Props={userId:string;channel:Channel;onBack:()=>void};
const db=supabase as any;
const stamp=(v:string)=>new Date(v).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short"});
const labels:Record<Channel,{title:string;hint:string;icon:any}>={
 sellers:{title:"پیام شرکت‌ها و تأمین‌کنندگان",hint:"گفت‌وگو درباره درخواست‌های قیمت و سفارش‌های شما",icon:Store},
 buyers:{title:"پیام خریداران",hint:"درخواست‌های خریداران و سرنخ‌های فروش محصولات شما",icon:ShoppingBag},
 institutions:{title:"مکاتبات سازمان‌ها",hint:"گفت‌وگوهای رسمی مرتبط با حساب شما",icon:Building2},
 all:{title:"صندوق پیام‌های من",hint:"پیام‌های سازمان‌ها، شرکت‌ها و خریداران",icon:MessageCircle}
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
   if(channel==="all"){
    const [institutionResult,buyerRequests,sellerAccountResult]=await Promise.all([
     db.from("institutional_message_threads").select("id,subject,status,organization_display_name,updated_at,created_at").eq("recipient_user_id",userId).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,created_at,updated_at").eq("buyer_user_id",userId).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_sellers").select("id").eq("owner_user_id",userId)
    ]);
    if(institutionResult.error)throw institutionResult.error;
    if(buyerRequests.error)throw buyerRequests.error;
    if(sellerAccountResult.error)throw sellerAccountResult.error;
    const sellerIds=(sellerAccountResult.data||[]).map((seller:any)=>seller.id);
    let sellerRequests:any[]=[];
    let buyerLeadRows:any[]=[];
    if(sellerIds.length){
     const [requests,leads]=await Promise.all([
      db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,created_at,updated_at").in("seller_id",sellerIds).order("updated_at",{ascending:false}).limit(100),
      db.from("marketplace_sales_leads").select("id,seller_id,product_id,buyer_name,buyer_type,country,region,city,need_description,target_quantity,unit_label,contact_method,verification_status,stage,created_at").in("seller_id",sellerIds).order("created_at",{ascending:false}).limit(100)
     ]);
     if(requests.error)throw requests.error;
     if(leads.error)throw leads.error;
     sellerRequests=requests.data||[];
     buyerLeadRows=leads.data||[];
    }
    const ownRequests=(buyerRequests.data||[]).map((row:any)=>({...row,channel:"sellers",direction:"outgoing"}));
    const incomingRequests=sellerRequests.filter((row:any)=>row.buyer_user_id!==userId).map((row:any)=>({...row,channel:"sellers",direction:"incoming"}));
    const combined=[
     ...(institutionResult.data||[]).map((row:any)=>({...row,channel:"institutions"})),
     ...ownRequests,
     ...incomingRequests,
     ...buyerLeadRows.map((row:any)=>({...row,channel:"buyers",direction:"lead"}))
    ].sort((a:any,b:any)=>new Date(b.updated_at||b.created_at).getTime()-new Date(a.updated_at||a.created_at).getTime());
    const unique=new Map<string,any>();
    combined.forEach((row:any)=>unique.set(row.channel+":"+row.id,row));
    setRows(Array.from(unique.values()));
   }else if(channel==="institutions"){
    const {data,error}=await db.from("institutional_message_threads").select("id,subject,status,organization_display_name,updated_at,created_at").eq("recipient_user_id",userId).order("updated_at",{ascending:false}).limit(100);
    if(error)throw error;setRows(data||[]);
   }else if(channel==="sellers"){
    const {data,error}=await db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,created_at,updated_at").eq("buyer_user_id",userId).order("updated_at",{ascending:false}).limit(100);
    if(error)throw error;setRows((data||[]).map((row:any)=>({...row,direction:"outgoing"})));
   }else{
    const {data:sellers,error:sellerError}=await db.from("marketplace_sellers").select("id").eq("owner_user_id",userId);
    if(sellerError)throw sellerError;
    const ids=(sellers||[]).map((s:any)=>s.id);
    if(!ids.length){setRows([]);return;}
    const [requests,leads]=await Promise.all([
     db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,created_at,updated_at").in("seller_id",ids).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_sales_leads").select("id,seller_id,product_id,buyer_name,buyer_type,country,region,city,need_description,target_quantity,unit_label,contact_method,verification_status,stage,created_at").in("seller_id",ids).order("created_at",{ascending:false}).limit(100)
    ]);
    if(requests.error)throw requests.error;if(leads.error)throw leads.error;
    setRows([...(requests.data||[]).filter((row:any)=>row.buyer_user_id!==userId).map((row:any)=>({...row,direction:"incoming"})),...(leads.data||[]).map((row:any)=>({...row,direction:"lead"}))]);
   }
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت پیام‌ها انجام نشد.");}
  finally{setLoading(false);}
 },[userId,channel]);
 useEffect(()=>{setRows([]);setActive(null);setMessages([]);void refresh();},[refresh]);
 const loadMarketplaceMessages=async(row:any)=>{
  const {data:conversation,error:conversationError}=await db.from("marketplace_conversations").select("id").eq("quote_request_id",row.id).maybeSingle();
  if(conversationError)throw conversationError;
  if(!conversation){setMessages([]);return;}
  const {data,error}=await db.from("marketplace_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("conversation_id",conversation.id).order("created_at",{ascending:true}).limit(300);
  if(error)throw error;
  setMessages(data||[]);
  await db.rpc("mark_marketplace_messages_read",{p_conversation_id:conversation.id});
 };
 useEffect(()=>{
  const client=supabase;
  if(!active||(active.channel||channel)!=="sellers"||!client)return;
  let alive=true;
  let realtime:any=null;
  (async()=>{
   const {data:conversation,error}=await db.from("marketplace_conversations").select("id").eq("quote_request_id",active.id).maybeSingle();
   if(error){if(alive)setNotice(error.message);return;}
   if(!conversation||!alive)return;
   realtime=client.channel("marketplace-chat-"+conversation.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"marketplace_messages",filter:"conversation_id=eq."+conversation.id},async()=>{
     const {data,error:messageError}=await db.from("marketplace_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("conversation_id",conversation.id).order("created_at",{ascending:true}).limit(300);
     if(!alive)return;
     if(messageError){setNotice(messageError.message);return;}
     setMessages(data||[]);
     await db.rpc("mark_marketplace_messages_read",{p_conversation_id:conversation.id});
    }).subscribe();
  })();
  return ()=>{alive=false;if(realtime)void client.removeChannel(realtime);};
 },[active?.id,active?.channel,channel,userId]);
 const openThread=async(row:any)=>{
  setActive(row);setMessages([]);setDraft("");setNotice("");
  const activeChannel=(row.channel||channel) as Channel;
  try{
   if(activeChannel==="institutions"){
    const {data,error}=await db.from("institutional_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("thread_id",row.id).order("created_at",{ascending:true}).limit(200);
    if(error)throw error;setMessages(data||[]);
   }else if(activeChannel==="sellers"){
    await loadMarketplaceMessages(row);
   }
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت متن گفت‌وگو ممکن نشد.");}
 };
 const send=async()=>{
  if(!active||!draft.trim()||sending)return;
  setSending(true);setNotice("");
  try{
   const activeChannel=(active.channel||channel) as Channel;
   if(activeChannel==="institutions"){
    const {error}=await db.rpc("reply_institutional_message",{p_thread_id:active.id,p_message:draft.trim()});
    if(error)throw error;
   }else if(activeChannel==="sellers"){
    const {error}=await db.rpc("send_marketplace_message",{p_quote_request_id:active.id,p_message:draft.trim()});
    if(error)throw error;
   }else{
    setNotice("این سرنخ خریدار هنوز به حساب کاربری تأییدشده و درخواست گفت‌وگوی بازارگاه متصل نیست.");
    return;
   }
   setDraft("");await openThread(active);await refresh();
  }catch(e){setNotice(e instanceof Error?e.message:"ارسال پیام انجام نشد.");}
  finally{setSending(false);}
 };
 const meta=labels[channel];
 const activeChannel=(active?.channel||channel) as Channel;
 const activeTitle=activeChannel==="institutions"?active?.subject:activeChannel==="sellers"?(active?.direction==="incoming"?"پیام خریدار درباره درخواست قیمت":"گفت‌وگو درباره درخواست قیمت"):"پیام خریدار";
 return <section className="sarina-external-inbox" dir="rtl">
  <header className="sarina-external-inbox-head"><button type="button" onClick={onBack}><ArrowLeft size={17}/> بازگشت به گفت‌وگو</button><div><b>{meta.title}</b><small>{meta.hint}</small></div><button type="button" onClick={()=>active?void openThread(active):void refresh()} aria-label="به‌روزرسانی"><RefreshCw size={17}/></button></header>
  {!active?<div className="sarina-external-inbox-list">{loading?<p><LoaderCircle size={17}/> در حال دریافت پیام‌ها…</p>:rows.length===0?<p className="sarina-inbox-empty">{channel==="sellers"?"هنوز گفت‌وگویی با شرکت یا فروشنده‌ای ندارید. برای ارسال یا دریافت پیام شرکت‌ها، از بخش فروشگاه اقدام کنید.":channel==="buyers"?"پیام خریداری وجود ندارد.":channel==="institutions"?"هنوز سازمانی انتخاب نکرده‌اید.":"هنوز پیام یا گفت‌وگویی در صندوق شما وجود ندارد."}</p>:rows.map(row=>{const rowChannel=(row.channel||channel) as Exclude<Channel,"all">;const RowIcon=labels[rowChannel].icon;const title=rowChannel==="institutions"?row.organization_display_name||"سازمان":rowChannel==="sellers"?(row.direction==="incoming"?"پیام خریدار":"درخواست قیمت از شرکت"):"درخواست خریدار · "+(row.buyer_name||"خریدار");const detail=rowChannel==="institutions"?row.subject:rowChannel==="sellers"?(row.seller_response||row.message||"درخواست قیمت ثبت‌شده"):row.need_description||"درخواست محصول";return <button type="button" key={row.channel+":"+row.id} onClick={()=>void openThread(row)} className="sarina-external-inbox-row"><RowIcon size={19}/><span><b>{title}</b><small><span className="sarina-inbox-channel-label">{labels[rowChannel].title}</span> · {detail}</small><small>{stamp(row.updated_at||row.created_at)}</small></span></button>;})}</div>:<div className="sarina-external-inbox-thread"><button type="button" className="sarina-inbox-back" onClick={()=>setActive(null)}>← فهرست پیام‌ها</button><h3>{activeTitle}</h3>{activeChannel==="institutions"?messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"سازمان"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>):activeChannel==="sellers"? <><article className="sarina-inbox-message"><small>{active.direction==="incoming"?"درخواست ثبت‌شده از سوی شما":"درخواست ثبت‌شده از سوی خریدار"} · {stamp(active.created_at)}</small><p>{active.message||"درخواست قیمت"}</p>{active.seller_response&&<p>پاسخ ثبت‌شده فروشنده: {active.seller_response}</p>}</article>{messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"طرف مقابل"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}</>:<article className="sarina-inbox-message"><small>{stamp(active.created_at)}</small><p>{active.need_description||"درخواست خریدار"}</p><small>مقدار: {active.target_quantity??"—"} {active.unit_label||""} · روش تماس: {active.contact_method||"ثبت نشده"}</small></article>}
  {(activeChannel==="institutions"||activeChannel==="sellers")&&<form onSubmit={e=>{e.preventDefault();void send();}} className="sarina-inbox-compose"><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="پیام خود را بنویسید…" maxLength={5000}/><button type="submit" disabled={!draft.trim()||sending}>{sending?<LoaderCircle size={17}/>:<ArrowUp size={17}/>}</button></form>}
  {activeChannel==="buyers"&&<p className="sarina-inbox-limitation">این سرنخ بازار هنوز به حساب خریدار متصل نشده است؛ گفت‌وگوی امن پس از ثبت درخواست از حساب خریدار فعال می‌شود.</p>}
  </div>}
  {notice&&<p role="status" className="sarina-inbox-notice">{notice}</p>}
 </section>;
}
