import {useCallback,useEffect,useState} from "react";
import {ArrowLeft,ArrowUp,Building2,LoaderCircle,MessageCircle,RefreshCw,ShoppingBag,Store} from "lucide-react";
import {supabase} from "../lib/supabase";

type Channel="sellers"|"buyers"|"institutions"|"all";
type Props={userId:string;channel:Channel;onBack:()=>void};
const db=supabase as any;
const stamp=(v:string)=>new Date(v).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short"});
const labels:Record<Channel,{title:string;hint:string;icon:any}>={
 sellers:{title:"پیام شرکت‌ها و تأمین‌کنندگان",hint:"گفت‌وگو درباره درخواست‌های قیمت و سفارش‌های شما",icon:Store},
 buyers:{title:"پیام خریداران",hint:"تقاضاهای ثبت‌شده، مذاکره و پاسخ خریداران",icon:ShoppingBag},
 institutions:{title:"مکاتبات سازمان‌ها",hint:"گفت‌وگوهای رسمی مرتبط با حساب شما",icon:Building2},
 all:{title:"صندوق پیام‌های من",hint:"پیام‌های سازمان‌ها، شرکت‌ها و خریداران",icon:MessageCircle}
};
export default function FarmerExternalCommunicationInbox({userId,channel,onBack}:Props){
 const[rows,setRows]=useState<any[]>([]);const[active,setActive]=useState<any|null>(null);const[messages,setMessages]=useState<any[]>([]);
 const[draft,setDraft]=useState("");const[replyTo,setReplyTo]=useState<any|null>(null);const[loading,setLoading]=useState(true);const[sending,setSending]=useState(false);const[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  if(!supabase||!userId)return;setLoading(true);setNotice("");
  try{
   const [sellerResult,buyerConversations]=await Promise.all([
    db.from("marketplace_sellers").select("id").eq("owner_user_id",userId),
    db.from("marketplace_conversations").select("id,produce_offer_id,buyer_requirement_id,buyer_user_id,seller_id,updated_at,created_at").not("produce_offer_id","is",null).order("updated_at",{ascending:false}).limit(100)
   ]);
   if(sellerResult.error)throw sellerResult.error;if(buyerConversations.error)throw buyerConversations.error;
   const sellerIds=(sellerResult.data||[]).map((x:any)=>x.id);
   let sellerQuotes:any[]=[],leads:any[]=[],sellerConversations:any[]=[],outreach:any[]=[],publicOrderInbox:any[]=[];
   if(sellerIds.length){
    if(channel==="all"||channel==="buyers"){
     const {data:buyerInbox,error:buyerInboxError}=await supabase.functions.invoke("farmer-marketplace-buyer-inbox",{body:{action:"list"}});
     if(buyerInboxError||!buyerInbox?.ok)throw buyerInboxError||new Error("دریافت صندوق سفارش‌های خریداران انجام نشد.");
     publicOrderInbox=(buyerInbox.threads||[]).map((thread:any)=>({...thread,id:thread.id,kind:"public_order_inbox",order_number:thread.orders?.[0]?.order_number||"گفت‌وگو",buyer_name:thread.buyer?.display_name||"خریدار",placed_at:thread.orders?.[0]?.placed_at||thread.last_message_at}));
    }
    const [q,l,c,o]=await Promise.all([
     db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,created_at,updated_at").in("seller_id",sellerIds).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_sales_leads").select("id,seller_id,product_id,buyer_name,buyer_type,country,region,city,need_description,target_quantity,unit_label,contact_method,verification_status,stage,buyer_profile_id,buyer_inbox_thread_id,created_at").in("seller_id",sellerIds).order("created_at",{ascending:false}).limit(100),
     db.from("marketplace_conversations").select("id,produce_offer_id,buyer_requirement_id,buyer_user_id,seller_id,updated_at,created_at").in("seller_id",sellerIds).not("produce_offer_id","is",null).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_external_outreach").select("id,offer_id,seller_id,recipient_name,channel,destination,subject,message_draft,status,reply_text,created_at,updated_at").in("seller_id",sellerIds).order("updated_at",{ascending:false}).limit(100)
    ]);
    if(q.error)throw q.error;if(l.error)throw l.error;if(c.error)throw c.error;if(o.error)throw o.error;
    sellerQuotes=q.data||[];leads=l.data||[];sellerConversations=c.data||[];outreach=o.data||[];
   }
   const ownQuotes=channel==="all"||channel==="sellers"?await db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,created_at,updated_at").eq("buyer_user_id",userId).order("updated_at",{ascending:false}).limit(100):{data:[],error:null};
   if(ownQuotes.error)throw ownQuotes.error;
   const institutionResult=channel==="all"||channel==="institutions"
    ?await db.from("institutional_message_threads").select("id,subject,status,organization_display_name,updated_at,created_at").eq("recipient_user_id",userId).order("updated_at",{ascending:false}).limit(100)
    :{data:[],error:null};
   if(institutionResult.error)throw institutionResult.error;
   const items:any[]=[];
   if(channel==="all"||channel==="institutions")items.push(...(institutionResult.data||[]).map((x:any)=>({...x,channel:"institutions",kind:"institution"})));
   if(channel==="all"||channel==="sellers"){
    items.push(...(ownQuotes.data||[]).map((x:any)=>({...x,channel:"sellers",kind:"quote",direction:"outgoing"})));
    items.push(...sellerQuotes.filter((x:any)=>x.buyer_user_id!==userId).map((x:any)=>({...x,channel:"sellers",kind:"quote",direction:"incoming"})));
   }
   if(channel==="all"||channel==="buyers"){
    items.push(...sellerQuotes.filter((x:any)=>x.buyer_user_id!==userId).map((x:any)=>({...x,channel:"buyers",kind:"quote",direction:"incoming"})));
    items.push(...leads.filter((x:any)=>!x.buyer_profile_id||!x.buyer_inbox_thread_id).map((x:any)=>({...x,channel:"buyers",kind:"lead"})));
    items.push(...publicOrderInbox.map((x:any)=>({...x,channel:"buyers",kind:"public_order_inbox"})));
    items.push(...sellerConversations.map((x:any)=>({...x,channel:"buyers",kind:"produce_conversation",direction:"farmer"})));
    items.push(...(buyerConversations.data||[]).map((x:any)=>({...x,channel:"buyers",kind:"produce_conversation",direction:sellerIds.includes(x.seller_id)?"farmer":"buyer"})));
    items.push(...outreach.map((x:any)=>({...x,channel:"buyers",kind:"external_outreach"})));
   }
   const unique=new Map<string,any>();items.sort((a,b)=>new Date(b.updated_at||b.created_at).getTime()-new Date(a.updated_at||a.created_at).getTime()).forEach(x=>unique.set(x.channel+":"+x.kind+":"+x.id,x));
   setRows(Array.from(unique.values()));
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت پیام‌ها انجام نشد.");}
  finally{setLoading(false);}
 },[userId,channel]);
 useEffect(()=>{setRows([]);setActive(null);setMessages([]);void refresh();},[refresh]);

 const loadConversation=async(conversationId:string)=>{
  const {data,error}=await db.from("marketplace_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("conversation_id",conversationId).order("created_at",{ascending:true}).limit(300);
  if(error)throw error;setMessages(data||[]);await db.rpc("mark_marketplace_messages_read",{p_conversation_id:conversationId});
 };
 const loadQuoteMessages=async(row:any)=>{
  const {data:conversation,error}=await db.from("marketplace_conversations").select("id").eq("quote_request_id",row.id).maybeSingle();
  if(error)throw error;if(!conversation){setMessages([]);return;}await loadConversation(conversation.id);
 };
 useEffect(()=>{
  const client=supabase;if(!active||!client)return;
  const shouldWatch=active.kind==="produce_conversation"||(active.kind==="quote"&&["sellers","buyers"].includes(active.channel||channel));
  if(!shouldWatch)return;
  const conversationId=active.kind==="produce_conversation"?active.id:null;
  let alive=true;let realtime:any=null;
  (async()=>{
   let id=conversationId;
   if(!id){const {data,error}=await db.from("marketplace_conversations").select("id").eq("quote_request_id",active.id).maybeSingle();if(error){if(alive)setNotice(error.message);return;}id=data?.id;}
   if(!id||!alive)return;
   realtime=client.channel("marketplace-inbox-"+id).on("postgres_changes",{event:"INSERT",schema:"public",table:"marketplace_messages",filter:"conversation_id=eq."+id},async()=>{if(!alive)return;try{await loadConversation(id!);}catch(e){if(alive)setNotice(e instanceof Error?e.message:"به‌روزرسانی گفتگو انجام نشد.");}}).subscribe();
  })();
  return()=>{alive=false;if(realtime)void client.removeChannel(realtime);};
 },[active?.id,active?.kind,active?.channel,channel,userId]);

 const openThread=async(row:any)=>{
  setActive(row);setMessages([]);setDraft("");setReplyTo(null);setNotice("");
  try{
   if(row.kind==="institution"){
    const {data,error}=await db.from("institutional_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("thread_id",row.id).order("created_at",{ascending:true}).limit(200);
    if(error)throw error;setMessages(data||[]);
   }else if(row.kind==="quote")await loadQuoteMessages(row);
   else if(row.kind==="produce_conversation")await loadConversation(row.id);
   else if(row.kind==="lead"){
    const {data,error}=await db.rpc("sarina_sales_gateway_get_seller_thread",{p_lead_id:row.id});
    if(error)throw error;setMessages(data||[]);
   }else if(row.kind==="public_order_inbox"){
    setMessages(row.messages||[]);
   }
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت متن گفت‌وگو ممکن نشد.");}
 };
 const send=async()=>{
  if(!active||!draft.trim()||sending)return;setSending(true);setNotice("");
  try{
   if(active.kind==="institution"){
    const {error}=await db.rpc("reply_institutional_message",{p_thread_id:active.id,p_message:draft.trim()});if(error)throw error;
   }else if(active.kind==="quote"){
    const {error}=await db.rpc("send_marketplace_message",{p_quote_request_id:active.id,p_message:draft.trim()});if(error)throw error;
   }else if(active.kind==="produce_conversation"){
    const {error}=await db.rpc("send_marketplace_produce_message",{p_conversation_id:active.id,p_message:draft.trim()});if(error)throw error;
   }else if(active.kind==="public_order_inbox"){
    const {data,error}=await db.functions.invoke("farmer-marketplace-buyer-inbox",{body:{action:"send",thread_id:active.thread_id||active.id,order_id:active.orders?.[0]?.id||null,reply_to_message_id:replyTo?.id||null,message:draft.trim()}});
    if(error||!data?.ok)throw error||new Error("ثبت پیام انجام نشد.");
    setMessages(current=>[...current,data.message]);setReplyTo(null);
   }else if(active.kind==="external_outreach"){
    const {error}=await db.from("marketplace_external_outreach").update({reply_text:draft.trim(),reply_received_at:new Date().toISOString(),status:"reply_recorded",updated_at:new Date().toISOString()}).eq("id",active.id);if(error)throw error;
   }else{
    setNotice("این سرنخ هنوز به حساب خریدار متصل نیست؛ گفت‌وگو پس از ثبت درخواست از حساب خریدار فعال می‌شود.");return;
   }
   setDraft("");setReplyTo(null);if(active.kind!=="public_order_inbox")await openThread(active);await refresh();
  }catch(e){setNotice(e instanceof Error?e.message:"ارسال یا ثبت پیام انجام نشد.");}
  finally{setSending(false);}
 };
 const meta=labels[channel];
 const activeTitle=active?.kind==="institution"?active?.subject:active?.kind==="quote"?(active?.direction==="incoming"?"پیام خریدار درباره درخواست قیمت":"گفت‌وگو درباره درخواست قیمت"):active?.kind==="produce_conversation"?"مذاکره درباره محصول کشاورز":active?.kind==="public_order_inbox"?"گفت‌وگو با "+(active?.buyer_name||"خریدار"):active?.kind==="external_outreach"?"مکاتبه با خریدار بیرونی":"پیام خریدار";
 return <section className="sarina-external-inbox" dir="rtl">
  <header className="sarina-external-inbox-head"><button type="button" onClick={onBack}><ArrowLeft size={17}/> بازگشت به گفت‌وگو</button><div><b>{meta.title}</b><small>{meta.hint}</small></div><button type="button" onClick={()=>active?void openThread(active):void refresh()} aria-label="به‌روزرسانی"><RefreshCw size={17}/></button></header>
  {!active?<div className="sarina-external-inbox-list">{loading?<p><LoaderCircle size={17}/> در حال دریافت پیام‌ها…</p>:rows.length===0?<p className="sarina-inbox-empty">{channel==="sellers"?"هنوز گفت‌وگویی با شرکت یا فروشنده‌ای ندارید.":channel==="buyers"?"هنوز تقاضا یا گفت‌وگویی با خریداران ثبت نشده است.":channel==="institutions"?"هنوز سازمانی انتخاب نکرده‌اید.":"هنوز پیام یا گفت‌وگویی در صندوق شما وجود ندارد."}</p>:rows.map(row=>{
   const rowChannel=(row.channel||channel) as Exclude<Channel,"all">;const RowIcon=labels[rowChannel].icon;
   const title=row.kind==="institution"?row.organization_display_name||"سازمان":row.kind==="quote"?(row.direction==="incoming"?"پیام خریدار":"درخواست قیمت از شرکت"):row.kind==="produce_conversation"?"گفت‌وگوی عرضه محصول":row.kind==="external_outreach"?row.recipient_name:row.kind==="public_order_inbox"?"گفت‌وگو با "+(row.buyer_name||"خریدار"):"درخواست خریدار · "+(row.buyer_name||"خریدار");
   const detail=row.kind==="institution"?row.subject:row.kind==="quote"?(row.seller_response||row.message||"درخواست قیمت ثبت‌شده"):row.kind==="produce_conversation"?"مذاکره امن متصل به پرونده محصول":row.kind==="external_outreach"?(row.reply_text||row.message_draft||"پیش‌نویس مکاتبه"):row.kind==="public_order_inbox"?(row.orders?.length||0)+" فاکتور · "+(row.messages?.length||0)+" پیام":(row.need_description||"درخواست محصول");
   return <button type="button" key={row.channel+":"+row.kind+":"+row.id} onClick={()=>void openThread(row)} className="sarina-external-inbox-row"><RowIcon size={19}/><span><b>{title}</b><small><span className="sarina-inbox-channel-label">{labels[rowChannel].title}</span> · {detail}</small><small>{stamp(row.updated_at||row.created_at)}</small></span></button>;
  })}</div>:<div className="sarina-external-inbox-thread"><button type="button" className="sarina-inbox-back" onClick={()=>setActive(null)}>← فهرست پیام‌ها</button><h3>{activeTitle}
  </h3>
  {active.kind==="institution"&&messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"سازمان"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}
  {active.kind==="quote"&&<><article className="sarina-inbox-message"><small>{active.direction==="incoming"?"درخواست ثبت‌شده از سوی خریدار":"درخواست ثبت‌شده از سوی شما"} · {stamp(active.created_at)}</small><p>{active.message||"درخواست قیمت"}</p>{active.seller_response&&<p>پاسخ ثبت‌شده فروشنده: {active.seller_response}</p>}</article>{messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"طرف مقابل"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}</>}
  {active.kind==="produce_conversation"&&messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"طرف مقابل"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}
  {active.kind==="external_outreach"&&<article className="sarina-inbox-message"><small>پیش‌نویس تأییدشده برای ارسال دستی · {stamp(active.created_at)}</small><b>{active.subject}</b><p>{active.message_draft}</p>{active.reply_text&&<><small>پاسخ ثبت‌شده خریدار</small><p>{active.reply_text}</p></>}</article>}
  {active.kind==="public_order_inbox"&&<><article className="sarina-inbox-message"><small>گفت‌وگوی خریدار · {stamp(active.placed_at||active.last_message_at)}</small><p>خریدار: {active.buyer_name||"خریدار"}</p><p>تعداد فاکتورها: {active.orders?.length||0}</p>{(active.orders||[]).map((order:any)=><p key={order.id}>فاکتور/سفارش: {order.order_number} · {order.status}</p>)}</article>{messages.map(m=>{const parent=messages.find(x=>x.id===m.reply_to_message_id);return <article key={m.id} className="sarina-inbox-message"><small>{m.sender_type==="seller"?"شما":m.sender_type==="buyer"?"خریدار":"SARINA"} · {stamp(m.created_at)}</small>{parent&&<blockquote className="sarina-inbox-reply-quote">پاسخ به: {parent.message_text}</blockquote>}<p>{m.message_text}</p><button type="button" className="sarina-inbox-reply-action" onClick={()=>setReplyTo(m)}>پاسخ به این پیام</button></article>;})}</>}
  {active.kind==="lead"&&<><article className="sarina-inbox-message"><small>{stamp(active.created_at)}</small><p>{active.need_description||"درخواست خریدار"}</p><small>مقدار: {active.target_quantity??"—"} {active.unit_label||""} · روش تماس: {active.contact_method||"ثبت نشده"}</small></article>{messages.map(m=><article key={m.message_id||m.id} className="sarina-inbox-message"><small>{m.actor==="seller"?"پاسخ فروشنده":"پیام مشتری"} · {stamp(m.created_at)}</small><p>{m.content}</p></article>)}</>}
  {(active.kind==="institution"||active.kind==="quote"||active.kind==="produce_conversation"||active.kind==="external_outreach"||active.kind==="lead"||active.kind==="public_order_inbox")&&<form onSubmit={e=>{e.preventDefault();void send();}} className="sarina-inbox-compose">{active.kind==="public_order_inbox"&&replyTo&&<div className="sarina-inbox-reply-preview"><span>پاسخ به: {replyTo.message_text}</span><button type="button" onClick={()=>setReplyTo(null)}>×</button></div>}<input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={active.kind==="external_outreach"?"پاسخ دریافت‌شده از کانال بیرونی را ثبت کنید…":active.kind==="lead"?"پاسخ فروشنده به مشتری را بنویسید…":active.kind==="public_order_inbox"?"پیام شما به خریدار…":"پیام خود را بنویسید…"} maxLength={5000}/><button type="submit" disabled={!draft.trim()||sending}>{sending?<LoaderCircle size={17}/>:<ArrowUp size={17}/>}</button></form>}
  {active.kind==="lead"&&<p className="sarina-inbox-limitation">پاسخ در پرونده امن سارینا ذخیره می‌شود. تحویل خودکار به وب‌سایت مشتری از مسیر دریافت پیام انجام می‌شود؛ اتصال ارسال خودکار بله هنوز فعال نشده است.</p>}
  {active.kind==="external_outreach"&&<p className="sarina-inbox-limitation">پاسخ بیرونی به‌صورت دستی ثبت می‌شود؛ همگام‌سازی خودکار ایمیل یا پیام‌رسان هنوز فعال نیست.</p>}
  </div>}
  {notice&&<p role="status" className="sarina-inbox-notice">{notice}</p>}
 </section>;
}
