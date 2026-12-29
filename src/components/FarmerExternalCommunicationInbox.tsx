import {useCallback,useEffect,useState} from "react";
import {ArrowUp,Building2,LoaderCircle,MessageCircle,RefreshCw,ShoppingBag,Store} from "lucide-react";
import {supabase} from "../lib/supabase";
import VoiceMessageControls from "./VoiceMessageControls";

type Channel="sellers"|"buyers"|"institutions"|"all";
type Props={userId:string;channel:Channel;onOpenSarina?:()=>void;onOpenSpecialists?:()=>void;sarinaUnreadCount?:number};
const db=supabase as any;
const inboxSnapshotCache=new Map<string,{rows:any[];savedAt:number}>();
const stamp=(v:string)=>new Date(v).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short"});
const labels:Record<Channel,{title:string;hint:string;icon:any}>={
 sellers:{title:"پیام شرکت‌ها و تأمین‌کنندگان",hint:"گفت‌وگو درباره درخواست‌های قیمت و سفارش‌های شما",icon:Store},
 buyers:{title:"پیام خریداران",hint:"تقاضاهای ثبت‌شده، مذاکره و پاسخ خریداران",icon:ShoppingBag},
 institutions:{title:"مکاتبات سازمان‌ها",hint:"گفت‌وگوهای رسمی مرتبط با حساب شما",icon:Building2},
 all:{title:"صندوق پیام‌های من",hint:"پیام‌های سازمان‌ها، شرکت‌ها و خریداران",icon:MessageCircle}
};
export default function FarmerExternalCommunicationInbox({userId,channel,onOpenSarina,onOpenSpecialists,sarinaUnreadCount=0}:Props){
 const[rows,setRows]=useState<any[]>([]);const[active,setActive]=useState<any|null>(null);const[activeBuyerKey,setActiveBuyerKey]=useState<string|null>(null);const[messages,setMessages]=useState<any[]>([]);
 const[draft,setDraft]=useState("");const[replyTo,setReplyTo]=useState<any|null>(null);const[loading,setLoading]=useState(true);const[sending,setSending]=useState(false);const[notice,setNotice]=useState("");const[specialistUnread,setSpecialistUnread]=useState(0);
 const refresh=useCallback(async(force=false)=>{
  if(!supabase||!userId)return;
  const cacheKey=userId+":"+channel;const cached=inboxSnapshotCache.get(cacheKey);
  if(!force&&cached&&Date.now()-cached.savedAt<45000){setRows(cached.rows);setLoading(false);return;}
  setLoading(true);setNotice("");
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
     publicOrderInbox=(buyerInbox.threads||[]).map((thread:any)=>({...thread,id:thread.id,thread_id:thread.id,kind:"public_order_inbox",order_number:thread.orders?.[0]?.order_number||"گفت‌وگو",buyer_name:thread.buyer?.display_name||"خریدار",buyer_profile_id:thread.buyer_profile_id,updated_at:thread.last_message_at,created_at:thread.last_message_at,placed_at:thread.orders?.[0]?.placed_at||thread.last_message_at,messages:[]}));
    }
    const [q,l,c,o]=await Promise.all([
     db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,request_kind,requested_delivery_date,offer_quantity,offer_unit_price,offer_currency,offer_unit_label,offer_delivery_date,offer_notes,offer_status,order_id,created_at,updated_at").in("seller_id",sellerIds).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_sales_leads").select("id,seller_id,product_id,buyer_name,buyer_type,country,region,city,need_description,target_quantity,unit_label,contact_method,verification_status,stage,buyer_profile_id,buyer_inbox_thread_id,created_at").in("seller_id",sellerIds).order("created_at",{ascending:false}).limit(100),
     db.from("marketplace_conversations").select("id,produce_offer_id,buyer_requirement_id,buyer_user_id,seller_id,updated_at,created_at").in("seller_id",sellerIds).not("produce_offer_id","is",null).order("updated_at",{ascending:false}).limit(100),
     db.from("marketplace_external_outreach").select("id,offer_id,seller_id,recipient_name,channel,destination,subject,message_draft,status,reply_text,created_at,updated_at").in("seller_id",sellerIds).order("updated_at",{ascending:false}).limit(100)
    ]);
    if(q.error)throw q.error;if(l.error)throw l.error;if(c.error)throw c.error;if(o.error)throw o.error;
    sellerQuotes=q.data||[];leads=l.data||[];sellerConversations=c.data||[];outreach=o.data||[];
   }
   const ownQuotes=channel==="all"||channel==="sellers"?await db.from("marketplace_quote_requests").select("id,seller_id,product_id,buyer_user_id,quantity,unit_label,message,status,seller_response,request_kind,requested_delivery_date,created_at,updated_at").eq("buyer_user_id",userId).order("updated_at",{ascending:false}).limit(100):{data:[],error:null};
   if(ownQuotes.error)throw ownQuotes.error;
   const institutionResult=channel==="all"||channel==="institutions"
    ?await db.from("institutional_message_threads").select("id,subject,status,organization_display_name,updated_at,created_at").eq("recipient_user_id",userId).order("updated_at",{ascending:false}).limit(100)
    :{data:[],error:null};
   if(institutionResult.error)throw institutionResult.error;
   const items:any[]=[];
   if(channel==="all"||channel==="institutions")items.push(...(institutionResult.data||[]).map((x:any)=>({...x,channel:"institutions",kind:"institution"})));
   if(channel==="all"||channel==="sellers"){
    items.push(...(ownQuotes.data||[]).map((x:any)=>({...x,channel:"sellers",kind:"quote",direction:"outgoing"})));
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
   const normalizedRows=Array.from(unique.values());
   const buyerIds=[...new Set(normalizedRows.map((x:any)=>x.buyer_profile_id||x.buyer_user_id).filter(Boolean))];
   const sellerIdsForNames=[...new Set(normalizedRows.map((x:any)=>x.seller_id).filter(Boolean))];
   const [buyerProfiles,sellerProfiles]=await Promise.all([
    buyerIds.length?db.from("users").select("id,full_name").in("id",buyerIds):Promise.resolve({data:[],error:null}),
    sellerIdsForNames.length?db.from("marketplace_sellers").select("id,display_name").in("id",sellerIdsForNames):Promise.resolve({data:[],error:null})
   ]);
   const buyerNameMap=new Map((buyerProfiles.data||[]).map((x:any)=>[x.id,x.full_name]));
   const quoteIds=[...new Set(normalizedRows.filter((x:any)=>x.kind==="quote").map((x:any)=>x.id))];
   const quoteConversations=quoteIds.length?await db.from("marketplace_conversations").select("id,quote_request_id").in("quote_request_id",quoteIds):{data:[],error:null};
   const quoteConversationMap=new Map((quoteConversations.data||[]).map((x:any)=>[x.quote_request_id,x.id]));
   const marketConversationIds=[...new Set([...normalizedRows.filter((x:any)=>x.kind==="produce_conversation").map((x:any)=>x.id),...(quoteConversations.data||[]).map((x:any)=>x.id)])];
   const institutionIds=[...new Set(normalizedRows.filter((x:any)=>x.kind==="institution").map((x:any)=>x.id))];
   const [unreadMarketResult,unreadInstitutionResult,specialistUnreadResult]=await Promise.all([
    marketConversationIds.length?db.from("marketplace_messages").select("id,conversation_id").in("conversation_id",marketConversationIds).neq("sender_user_id",userId).is("read_at",null):Promise.resolve({data:[],error:null}),
    institutionIds.length?db.from("institutional_messages").select("id,thread_id").in("thread_id",institutionIds).neq("sender_user_id",userId).is("read_at",null):Promise.resolve({data:[],error:null}),
    db.from("expert_case_notifications").select("id").eq("recipient_user_id",userId).eq("event_type","new_message").is("read_at",null)
   ]);
   const marketUnreadMap=new Map<string,number>();for(const m of unreadMarketResult.data||[])marketUnreadMap.set(m.conversation_id,(marketUnreadMap.get(m.conversation_id)||0)+1);
   const institutionUnreadMap=new Map<string,number>();for(const m of unreadInstitutionResult.data||[])institutionUnreadMap.set(m.thread_id,(institutionUnreadMap.get(m.thread_id)||0)+1);
   setSpecialistUnread((specialistUnreadResult.data||[]).length);

   const sellerNameMap=new Map((sellerProfiles.data||[]).map((x:any)=>[x.id,x.display_name]));
   const nextRows=normalizedRows.map((x:any)=>{
    const conversationId=x.kind==="quote"?quoteConversationMap.get(x.id):x.kind==="produce_conversation"?x.id:null;
    const unreadCount=x.kind==="institution"?(institutionUnreadMap.get(x.id)||0):conversationId?(marketUnreadMap.get(conversationId)||0):x.kind==="public_order_inbox"?(x.unread_count||0):0;
    return {...x,buyer_name:x.buyer_name||buyerNameMap.get(x.buyer_profile_id||x.buyer_user_id)||"خریدار",seller_name:sellerNameMap.get(x.seller_id)||"شرکت یا تأمین‌کننده",unread_count:unreadCount};
   });
   inboxSnapshotCache.set(cacheKey,{rows:nextRows,savedAt:Date.now()});setRows(nextRows);
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت پیام‌ها انجام نشد.");}
  finally{setLoading(false);}
 },[userId,channel]);
 useEffect(()=>{setRows([]);setActive(null);setActiveBuyerKey(null);setMessages([]);void refresh();},[refresh]);
 useEffect(()=>{
  const client=supabase;if(!client||!userId)return;
  const live=client.channel("farmer-inbox-live-"+userId)
   .on("postgres_changes",{event:"*",schema:"public",table:"marketplace_messages"},()=>{void refresh(true);})
   .on("postgres_changes",{event:"*",schema:"public",table:"institutional_messages"},()=>{void refresh(true);})
   .on("postgres_changes",{event:"*",schema:"public",table:"expert_case_notifications",filter:"recipient_user_id=eq."+userId},()=>{void refresh(true);})
   .subscribe();
  return()=>{void client.removeChannel(live);};
 },[userId,refresh]);
 useEffect(()=>{
  if(channel!=="buyers"&&channel!=="all")return;
  const timer=window.setInterval(()=>{void refresh(true);},60000);
  return()=>window.clearInterval(timer);
 },[userId,channel,refresh]);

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
    const {data,error}=await db.functions.invoke("farmer-marketplace-buyer-inbox",{body:{action:"thread",thread_id:row.thread_id||row.id}});
    if(error||!data?.ok)throw error||new Error("دریافت پیام‌های این خریدار انجام نشد.");
    const detail=data.thread||{};setMessages(detail.messages||[]);
    setActive((current:any)=>current?.id===row.id?{...current,...detail,orders:detail.orders||row.orders||[],unread_count:0}:current);
    setRows(current=>current.map((item:any)=>item.id===row.id?{...item,unread_count:0}:item));
    setReplyTo(null);
    await refresh(true);
   }
  }catch(e){setNotice(e instanceof Error?e.message:"دریافت متن گفت‌وگو ممکن نشد.");}
 };
 const respondToProductionOffer=async(decision:"accept"|"decline")=>{
  if(!active||active.kind!=="quote"||active.direction!=="outgoing"||sending)return;
  setSending(true);setNotice("");
  try{
   const {data,error}=await db.rpc("respond_marketplace_custom_production_offer",{p_quote_request_id:active.id,p_decision:decision});
   if(error)throw error;
   const next={...active,offer_status:decision==="accept"?"accepted":"declined",status:decision==="accept"?"accepted":"declined",order_id:decision==="accept"?(data||active.order_id):active.order_id};
   setActive(next);
   setNotice(decision==="accept"?"پیشنهاد پذیرفته شد و سفارش در سامانه ثبت شد.":"پیشنهاد رد شد و پاسخ شما برای فروشنده ارسال شد.");
   await openThread(next);
   await refresh(true);
  }catch(e){setNotice(e instanceof Error?e.message:"ثبت پاسخ به پیشنهاد انجام نشد.");}
  finally{setSending(false);}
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
    const {data,error}=await db.functions.invoke("farmer-marketplace-buyer-inbox",{body:{action:"send",thread_id:active.thread_id||active.id,order_id:replyTo?.source_order_id||null,reply_to_message_id:replyTo?.id||null,message:draft.trim()}});
    if(error||!data?.ok)throw error||new Error("ثبت پیام انجام نشد.");
    setMessages(current=>[...current,data.message]);setReplyTo(null);
   }else if(active.kind==="external_outreach"){
    const {error}=await db.from("marketplace_external_outreach").update({reply_text:draft.trim(),reply_received_at:new Date().toISOString(),status:"reply_recorded",updated_at:new Date().toISOString()}).eq("id",active.id);if(error)throw error;
   }else{
    setNotice("این سرنخ هنوز به حساب خریدار متصل نیست؛ گفت‌وگو پس از ثبت درخواست از حساب خریدار فعال می‌شود.");return;
   }
   setDraft("");setReplyTo(null);if(active.kind!=="public_order_inbox")await openThread(active);await refresh(true);
  }catch(e){setNotice(e instanceof Error?e.message:"ارسال یا ثبت پیام انجام نشد.");}
  finally{setSending(false);}
 };
 const sendVoice=async(payload:{audio:Blob;mimeType:string})=>{
  if(!active||active.kind!=="public_order_inbox"||sending)return;
  setSending(true);setNotice("");
  try{
   const form=new FormData();
   form.set("action","send");form.set("thread_id",active.thread_id||active.id);
   if(replyTo?.source_order_id)form.set("order_id",replyTo.source_order_id);
   if(replyTo?.id)form.set("reply_to_message_id",replyTo.id);
   const ext=payload.mimeType.includes("ogg")?"ogg":payload.mimeType.includes("mp4")?"m4a":"webm";
   form.set("audio",new File([payload.audio],"farmer-voice."+ext,{type:payload.mimeType}));
   const {data,error}=await db.functions.invoke("farmer-marketplace-buyer-inbox",{body:form});
   if(error||!data?.ok)throw error||new Error("ارسال پیام صوتی انجام نشد.");
   setMessages(current=>[...current,data.message]);setReplyTo(null);
   await refresh(true);
  }catch(e){setNotice(e instanceof Error?e.message:"ارسال پیام صوتی انجام نشد.");}
  finally{setSending(false);}
 };
 const meta=labels[channel];
 const buyerIdentity=(row:any)=>String(row.buyer_profile_id||row.buyer_user_id||((row.recipient_name||"").trim()? "external:"+String(row.recipient_name).trim().toLocaleLowerCase("fa-IR"):"")||("unlinked:"+row.kind+":"+row.id));
 const buyerRows=rows.filter((row:any)=>row.channel==="buyers");
 const buyerCards=buyerRows.length?Array.from(buyerRows.reduce((groups:Map<string,any>,row:any)=>{
  const key=buyerIdentity(row);
  const current=groups.get(key)||{key,title:row.buyer_name||row.recipient_name||"خریدار",rows:[],updated_at:row.updated_at||row.created_at};
  current.rows.push(row);current.unread_count=(current.unread_count||0)+(row.unread_count||0);
  if(new Date(row.updated_at||row.created_at).getTime()>new Date(current.updated_at||0).getTime()){current.updated_at=row.updated_at||row.created_at;current.title=row.buyer_name||row.recipient_name||current.title;}
  groups.set(key,current);return groups;
 },new Map<string,any>()).values()).map((group:any)=>({...group,rows:group.rows.sort((a:any,b:any)=>new Date(b.updated_at||b.created_at).getTime()-new Date(a.updated_at||a.created_at).getTime())})).sort((a:any,b:any)=>new Date(b.updated_at).getTime()-new Date(a.updated_at).getTime()):[];
 const selectedBuyer=buyerCards.find((group:any)=>group.key===activeBuyerKey)||null;
 const buyerTimeline=active?.kind==="public_order_inbox"?[
  ...(active.orders||[]).map((order:any)=>({type:"order",id:"order:"+order.id,created_at:order.placed_at||order.updated_at,order})),
  ...messages.map((message:any)=>({type:"message",id:"message:"+message.id,created_at:message.created_at,message}))
 ].sort((a:any,b:any)=>new Date(a.created_at||0).getTime()-new Date(b.created_at||0).getTime()):[];
 const sellerRows=rows.filter((row:any)=>row.channel==="sellers");
 const sellerCards=sellerRows.length?Array.from(sellerRows.reduce((groups:Map<string,any>,row:any)=>{
  const key=String(row.seller_id||"unlinked:"+row.kind+":"+row.id);
  const current=groups.get(key)||{key,title:row.seller_name||"شرکت یا تأمین‌کننده",rows:[],updated_at:row.updated_at||row.created_at};
  current.rows.push(row);current.unread_count=(current.unread_count||0)+(row.unread_count||0);
  if(new Date(row.updated_at||row.created_at).getTime()>new Date(current.updated_at||0).getTime())current.updated_at=row.updated_at||row.created_at;
  groups.set(key,current);return groups;
 },new Map<string,any>()).values()).map((group:any)=>({...group,rows:group.rows.sort((a:any,b:any)=>new Date(b.updated_at||b.created_at).getTime()-new Date(a.updated_at||a.created_at).getTime())})).sort((a:any,b:any)=>new Date(b.updated_at).getTime()-new Date(a.updated_at).getTime()):[];
 const selectedSeller=sellerCards.find((group:any)=>group.key===activeBuyerKey)||null;
 const institutionRows=rows.filter((row:any)=>row.channel==="institutions");
 const activeTitle=active?.kind==="institution"?active?.subject:active?.kind==="quote"?(active?.request_kind==="custom_production"?"گفت‌وگو درباره تولید سفارشی":active?.direction==="incoming"?"پیام خریدار درباره درخواست قیمت":"گفت‌وگو درباره درخواست قیمت"):active?.kind==="produce_conversation"?"مذاکره درباره محصول کشاورز":active?.kind==="public_order_inbox"?"گفت‌وگو با "+(active?.buyer_name||"خریدار"):active?.kind==="external_outreach"?"مکاتبه با خریدار بیرونی":"پیام خریدار";
 return <section className="sarina-external-inbox" dir="rtl">
  <header className="sarina-external-inbox-head"><div><b>{meta.title}</b><small>{meta.hint}</small></div><button type="button" onClick={()=>active?void openThread(active):void refresh(true)} aria-label="به‌روزرسانی"><RefreshCw size={17}/></button></header>
  {!active&&!activeBuyerKey?<><div className="sarina-external-inbox-list sarina-inbox-pinned">{onOpenSarina&&<button type="button" className="sarina-external-inbox-row sarina-inbox-sarina-card" onClick={onOpenSarina}><MessageCircle size={21}/><span><b>SARINA</b><small>گفت‌وگوی مستقیم با همراه کشاورز</small><small>دستیار و هماهنگ‌کننده شما</small></span><strong>اصلی</strong>{sarinaUnreadCount>0&&<strong className="sarina-inbox-unread-badge">{sarinaUnreadCount.toLocaleString("fa-IR")}</strong>}</button>}</div><div className="sarina-external-inbox-list">{loading?<p><LoaderCircle size={17}/> در حال دریافت پیام‌ها…</p>:channel==="buyers"?<><h4 className="sarina-inbox-category-title">خریداران</h4>{buyerCards.length===0?<p className="sarina-inbox-empty">هنوز تقاضا یا گفت‌وگویی با خریداران ثبت نشده است.</p>:buyerCards.map((group:any)=><button type="button" key={group.key} onClick={()=>{setActiveBuyerKey(group.key);void openThread(group.rows.find((row:any)=>row.kind==="public_order_inbox")||group.rows[0]);}} className="sarina-external-inbox-row"><ShoppingBag size={19}/><span><b>{group.title}</b><small>{group.rows.length.toLocaleString("fa-IR")} درخواست یا سفارش · آخرین فعالیت {stamp(group.updated_at)}</small></span>{group.unread_count>0&&<strong className="sarina-inbox-unread-badge">{group.unread_count.toLocaleString("fa-IR")}</strong>}</button>)}</>:channel==="sellers"?<><h4 className="sarina-inbox-category-title">فروشندگان و تأمین‌کنندگان</h4>{sellerCards.length===0?<p className="sarina-inbox-empty">هنوز گفت‌وگویی با شرکت یا تأمین‌کننده‌ای ندارید.</p>:sellerCards.map((group:any)=><button type="button" key={group.key} onClick={()=>{setActiveBuyerKey(group.key);void openThread(group.rows[0]);}} className="sarina-external-inbox-row"><Store size={19}/><span><b>{group.title}</b><small>{group.rows.length.toLocaleString("fa-IR")} درخواست یا گفت‌وگو · آخرین فعالیت {stamp(group.updated_at)}</small></span>{group.unread_count>0&&<strong className="sarina-inbox-unread-badge">{group.unread_count.toLocaleString("fa-IR")}</strong>}</button>)}</>:channel==="institutions"?<><h4 className="sarina-inbox-category-title">سازمان‌ها</h4>{institutionRows.length===0?<p className="sarina-inbox-empty">هنوز مکاتبه‌ای با سازمان‌ها ندارید.</p>:institutionRows.map((row:any)=><button type="button" key={row.id} onClick={()=>void openThread(row)} className="sarina-external-inbox-row"><Building2 size={19}/><span><b>{row.organization_display_name||"سازمان"}</b><small>{row.subject} · {stamp(row.updated_at||row.created_at)}</small></span>{row.unread_count>0&&<strong className="sarina-inbox-unread-badge">{row.unread_count.toLocaleString("fa-IR")}</strong>}</button>)}</>:rows.length===0?<>{<p className="sarina-inbox-empty">هنوز گفت‌وگویی در صندوق شما وجود ندارد.</p>}{onOpenSpecialists&&<><h4 className="sarina-inbox-category-title">متخصصان</h4><button type="button" onClick={onOpenSpecialists} className="sarina-external-inbox-row"><MessageCircle size={19}/><span><b>گفت‌وگوهای متخصصان پرونده</b><small>مشاوره و پیگیری تخصصی مزرعه</small></span>{specialistUnread>0&&<strong className="sarina-inbox-unread-badge">{specialistUnread.toLocaleString("fa-IR")}</strong>}</button></>}</>:<>{buyerCards.length>0&&<><h4 className="sarina-inbox-category-title">خریداران</h4>{buyerCards.map((group:any)=><button type="button" key={group.key} onClick={()=>{setActiveBuyerKey(group.key);void openThread(group.rows.find((row:any)=>row.kind==="public_order_inbox")||group.rows[0]);}} className="sarina-external-inbox-row"><ShoppingBag size={19}/><span><b>{group.title}</b><small>{group.rows.length.toLocaleString("fa-IR")} درخواست یا سفارش · آخرین فعالیت {stamp(group.updated_at)}</small></span>{group.unread_count>0&&<strong className="sarina-inbox-unread-badge">{group.unread_count.toLocaleString("fa-IR")}</strong>}</button>)}</>}{sellerCards.length>0&&<><h4 className="sarina-inbox-category-title">فروشندگان و تأمین‌کنندگان</h4>{sellerCards.map((group:any)=><button type="button" key={group.key} onClick={()=>setActiveBuyerKey(group.key)} className="sarina-external-inbox-row"><Store size={19}/><span><b>{group.title}</b><small>{group.rows.length.toLocaleString("fa-IR")} درخواست یا گفت‌وگو · آخرین فعالیت {stamp(group.updated_at)}</small></span>{group.unread_count>0&&<strong className="sarina-inbox-unread-badge">{group.unread_count.toLocaleString("fa-IR")}</strong>}</button>)}</>}{institutionRows.length>0&&<><h4 className="sarina-inbox-category-title">سازمان‌ها</h4>{institutionRows.map((row:any)=><button type="button" key={row.id} onClick={()=>void openThread(row)} className="sarina-external-inbox-row"><Building2 size={19}/><span><b>{row.organization_display_name||"سازمان"}</b><small>{row.subject} · {stamp(row.updated_at||row.created_at)}</small></span>{row.unread_count>0&&<strong className="sarina-inbox-unread-badge">{row.unread_count.toLocaleString("fa-IR")}</strong>}</button>)}</>}{onOpenSpecialists&&<><h4 className="sarina-inbox-category-title">متخصصان</h4><button type="button" onClick={onOpenSpecialists} className="sarina-external-inbox-row"><MessageCircle size={19}/><span><b>گفت‌وگوهای متخصصان پرونده</b><small>مشاوره و پیگیری تخصصی مزرعه</small></span>{specialistUnread>0&&<strong className="sarina-inbox-unread-badge">{specialistUnread.toLocaleString("fa-IR")}</strong>}</button></>}</>}</div></>:!active&&activeBuyerKey&&selectedSeller?<div className="sarina-external-inbox-thread"><button type="button" className="sarina-inbox-back" onClick={()=>setActiveBuyerKey(null)}>← فهرست شرکت‌ها</button><h3>{selectedSeller?.title||"شرکت یا تأمین‌کننده"}</h3><p className="sarina-inbox-limitation">درخواست‌ها و گفت‌وگوهای این تأمین‌کننده در یک کارت دسته‌بندی شده‌اند؛ برای ورود به هر مکالمه، مورد مربوط را انتخاب کنید.</p>{(selectedSeller?.rows||[]).map((row:any)=><button type="button" key={row.kind+":"+row.id} className="sarina-external-inbox-row" onClick={()=>void openThread(row)}><Store size={18}/><span><b>{row.kind==="quote"?(row.request_kind==="custom_production"?"درخواست تولید سفارشی":"درخواست قیمت"):row.kind==="produce_conversation"?"مذاکره محصول":row.kind==="external_outreach"?"مکاتبه بیرونی":"گفت‌وگو"}</b><small>{row.message||row.subject||row.seller_response||row.status||"مکالمه"}</small><small>{stamp(row.updated_at||row.created_at)}</small></span></button>)}</div>:!active&&activeBuyerKey?<div className="sarina-external-inbox-thread"><button type="button" className="sarina-inbox-back" onClick={()=>setActiveBuyerKey(null)}>← فهرست کارت‌های خریداران</button><h3>{selectedBuyer?.title||"گفت‌وگوی خریدار"}</h3><p className="sarina-inbox-limitation">درخواست‌ها و سفارش‌های این خریدار جداگانه نگهداری می‌شوند؛ برای مشاهده پیام‌ها، مورد موردنظر را انتخاب کنید.</p>{(selectedBuyer?.rows||[]).map((row:any)=><button type="button" key={row.kind+":"+row.id} className="sarina-external-inbox-row" onClick={()=>void openThread(row)}><ShoppingBag size={18}/><span><b>{row.kind==="public_order_inbox"?"سفارش "+row.order_number:row.kind==="quote"?(row.request_kind==="custom_production"?"درخواست تولید سفارشی":"درخواست قیمت"):row.kind==="produce_conversation"?"مذاکره محصول":row.kind==="lead"?"درخواست خرید":"مکاتبه"}</b><small>{row.need_description||row.message||row.status||"گفت‌وگو"}</small><small>{stamp(row.updated_at||row.created_at)}</small></span></button>)}</div>:<div className="sarina-external-inbox-thread"><button type="button" className="sarina-inbox-back" onClick={()=>{setActive(null);setActiveBuyerKey(null);}}>← بازگشت به فهرست گفت‌وگوها</button><h3>{active?.buyer_name||active?.recipient_name||activeTitle}</h3>
  {selectedSeller&&selectedSeller.rows.length>1&&<div className="sarina-inbox-related"><small>گفت‌وگوهای دیگر این تأمین‌کننده</small>{selectedSeller.rows.filter((row:any)=>row.id!==active.id||row.kind!==active.kind).map((row:any)=><button type="button" key={row.kind+":"+row.id} onClick={()=>void openThread(row)}>{row.kind==="quote"?(row.request_kind==="custom_production"?"درخواست تولید سفارشی":"درخواست قیمت"):row.kind==="external_outreach"?"مکاتبه بیرونی":"گفت‌وگوی محصول"}</button>)}</div>}
  {active.kind==="institution"&&messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"سازمان"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}
  {active.kind==="quote"&&<><article className="sarina-inbox-message"><small>{active.request_kind==="custom_production"?"درخواست تولید سفارشی": "درخواست قیمت"} · {active.direction==="incoming"?"از سوی خریدار":"ثبت‌شده توسط شما"} · {stamp(active.created_at)}</small><p>{active.message||"درخواست قیمت"}</p>{active.quantity!=null&&<small>مقدار: {Number(active.quantity).toLocaleString("fa-IR")} {active.unit_label||""}</small>}{active.requested_delivery_date&&<small>زمان موردنظر خریدار: {new Date(active.requested_delivery_date+"T12:00:00").toLocaleDateString("fa-IR")}</small>}{active.seller_response&&<p>پاسخ ثبت‌شده فروشنده: {active.seller_response}</p>}</article>{active.request_kind==="custom_production"&&active.offer_status==="pending"&&active.direction==="outgoing"&&<article className="sarina-inbox-message sarina-production-offer"><strong>پیشنهاد نهایی فروشنده</strong><p>مقدار: {Number(active.offer_quantity).toLocaleString("fa-IR")} {active.offer_unit_label||active.unit_label||""}</p><p>قیمت هر واحد: {Number(active.offer_unit_price).toLocaleString("fa-IR")} {active.offer_currency||""}</p><p>مبلغ کل: {(Number(active.offer_quantity)*Number(active.offer_unit_price)).toLocaleString("fa-IR")} {active.offer_currency||""}</p><p>تاریخ تحویل: {active.offer_delivery_date?new Date(active.offer_delivery_date+"T12:00:00").toLocaleDateString("fa-IR"):"—"}</p>{active.offer_notes&&<p>{active.offer_notes}</p>}<p>با پذیرش، سفارش ثبت و ظرفیت تولید برای آن رزرو می‌شود. پرداخت و هماهنگی ارسال در مرحله بعد انجام خواهد شد.</p><div className="specialist-store-row-actions"><button type="button" disabled={sending} onClick={()=>void respondToProductionOffer("accept")}>پذیرش پیشنهاد و ثبت سفارش</button><button type="button" disabled={sending} onClick={()=>void respondToProductionOffer("decline")}>رد پیشنهاد</button></div></article>}{active.request_kind==="custom_production"&&active.offer_status==="accepted"&&<article className="sarina-inbox-message"><strong>سفارش ثبت‌شده</strong><p>شناسه سفارش: {active.order_id||"ثبت‌شده"} · وضعیت: در انتظار پرداخت</p></article>}{messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"طرف مقابل"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}</>}
  {active.kind==="produce_conversation"&&messages.map(m=><article key={m.id} className="sarina-inbox-message"><small>{m.sender_user_id===userId?"شما":"طرف مقابل"} · {stamp(m.created_at)}</small><p>{m.message_text}</p></article>)}
  {active.kind==="external_outreach"&&<article className="sarina-inbox-message"><small>پیش‌نویس تأییدشده برای ارسال دستی · {stamp(active.created_at)}</small><b>{active.subject}</b><p>{active.message_draft}</p>{active.reply_text&&<><small>پاسخ ثبت‌شده خریدار</small><p>{active.reply_text}</p></>}</article>}
  {active.kind==="public_order_inbox"&&<>{buyerTimeline.map((event:any)=>event.type==="order"?<article key={event.id} className="sarina-inbox-message"><small>فاکتور / سفارش · {stamp(event.order.placed_at||event.order.updated_at)}</small><b>شماره سفارش: {event.order.order_number||"ثبت‌شده"}</b><p>وضعیت: {event.order.status||"در حال بررسی"}</p>{event.order.total_amount!=null&&<p>مبلغ: {Number(event.order.total_amount).toLocaleString("fa-IR")} {event.order.currency||""}</p>}</article>:<article key={event.id} className="sarina-inbox-message"><small>{event.message.sender_type==="seller"?"شما":event.message.sender_type==="buyer"?"خریدار":"SARINA"} · {stamp(event.message.created_at)}</small>{messages.find((x:any)=>x.id===event.message.reply_to_message_id)&&<blockquote className="sarina-inbox-reply-quote">پاسخ به: {messages.find((x:any)=>x.id===event.message.reply_to_message_id).message_text}</blockquote>}{event.message.message_type==="voice"&&event.message.media_url?<audio controls preload="metadata" src={event.message.media_url} style={{width:"100%",maxWidth:360}}/>:<p>{event.message.message_text}</p>}<button type="button" className="sarina-inbox-reply-action" onClick={()=>setReplyTo(event.message)}>پاسخ به این پیام</button></article>)}</>}
  {active.kind==="lead"&&<><article className="sarina-inbox-message"><small>{stamp(active.created_at)}</small><p>{active.need_description||"درخواست خریدار"}</p><small>مقدار: {active.target_quantity??"—"} {active.unit_label||""} · روش تماس: {active.contact_method||"ثبت نشده"}</small></article>{messages.map(m=><article key={m.message_id||m.id} className="sarina-inbox-message"><small>{m.actor==="seller"?"پاسخ فروشنده":"پیام مشتری"} · {stamp(m.created_at)}</small><p>{m.content}</p></article>)}</>}
  {(active.kind==="institution"||active.kind==="quote"||active.kind==="produce_conversation"||active.kind==="external_outreach"||active.kind==="lead"||active.kind==="public_order_inbox")&&(active.kind!=="public_order_inbox"||!active.export_inquiry_status||active.export_inquiry_status==="approved")&&<form onSubmit={e=>{e.preventDefault();void send();}} className="sarina-inbox-compose">{active.kind==="public_order_inbox"&&replyTo&&<div className="sarina-inbox-reply-preview"><span>پاسخ به: {replyTo.message_text}</span><button type="button" onClick={()=>setReplyTo(null)}>×</button></div>}<input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={active.kind==="external_outreach"?"پاسخ دریافت‌شده از کانال بیرونی را ثبت کنید…":active.kind==="lead"?"پاسخ فروشنده به مشتری را بنویسید…":active.kind==="public_order_inbox"?"پیام شما به خریدار…":"پیام خود را بنویسید…"} maxLength={5000}/>{active.kind==="public_order_inbox"&&<VoiceMessageControls transcribeOnSend={false} onVoiceMessage={sendVoice} onTranscription={()=>{}} onVoiceReplyAudio={()=>{}} onAudioGenerationComplete={()=>{}} disabled={sending}/>}<button type="submit" disabled={!draft.trim()||sending}>{sending?<LoaderCircle size={17}/>:<ArrowUp size={17}/>}</button></form>}
  {active.kind==="public_order_inbox"&&active.export_inquiry_status&&active.export_inquiry_status!=="approved"&&<p className="sarina-inbox-limitation">گفت‌وگوی مستقیم با خریدار پس از تأیید امکان‌سنجی توسط کشاورز و متخصص محصول فعال می‌شود. در این مرحله SARINA درخواست را پیگیری می‌کند.</p>}
  {active.kind==="lead"&&<p className="sarina-inbox-limitation">پاسخ در پرونده امن سارینا ذخیره می‌شود. تحویل خودکار به وب‌سایت مشتری از مسیر دریافت پیام انجام می‌شود؛ اتصال ارسال خودکار بله هنوز فعال نشده است.</p>}
  {active.kind==="external_outreach"&&<p className="sarina-inbox-limitation">پاسخ بیرونی به‌صورت دستی ثبت می‌شود؛ همگام‌سازی خودکار ایمیل یا پیام‌رسان هنوز فعال نیست.</p>}
  </div>}
  {notice&&<p role="status" className="sarina-inbox-notice">{notice}</p>}
 </section>;
}
