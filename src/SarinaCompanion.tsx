import {useEffect,useRef,useState} from "react";
import type {FormEvent} from "react";
import {ArrowUp,ChevronDown,ChevronLeft,CircleHelp,ClipboardList,Leaf,MessageCircle,PlayCircle,Sparkles,UserRound,X,PanelRightClose,PanelRightOpen} from "lucide-react";
import {supabase} from "./lib/supabase";
import {loadChatAudio,moveChatAudio,pruneChatAudio,saveChatAudio} from "./lib/sarina-chat-audio";
import SarinaCharacter from "./components/SarinaCharacter";
import PwaInstall from "./PwaInstall";
import VoiceMessageControls from "./components/VoiceMessageControls";
import FarmerSpecialistChatInbox from "./components/FarmerSpecialistChatInbox";
import "./components/sarina-communication-center.css";

type ChatMessage={id:string|number;role:"farmer"|"sarina";text:string;internalText?:string;audioUrl?:string;created_at?:string};
type NavTarget="learning"|"experts"|"expert-chat";
type SarinaRole="admin"|"expert"|"farmer"|"organization"|"livestock_keeper";
type SarinaCompanionProps={isAdmin?:boolean;role?:SarinaRole;userId?:string;unreadCount?:number;onNavigate?:(destination:NavTarget)=>void};
type VoicePayload={audio:Blob;mimeType:string};

function welcomeAudioAlreadyGenerated(userId?:string){try{return localStorage.getItem("sarina-welcome-audio-v1:"+(userId||"anonymous"))==="done";}catch{return false;}}

const guideItems=[
 {title:"فیلم معرفی SARINA",description:"آشنایی کوتاه با امکانات سامانه",icon:PlayCircle,target:"learning" as NavTarget},
 {title:"راهنمای ثبت مزرعه",description:"شروع کار و ثبت اطلاعات مزرعه",icon:ClipboardList,target:"learning" as NavTarget},
 {title:"پرسش‌های متداول",description:"پاسخ به سؤال‌های رایج کاربران",icon:CircleHelp,target:"learning" as NavTarget}
];

export default function SarinaCompanion({isAdmin=false,role="farmer",userId,unreadCount=0,onNavigate}:SarinaCompanionProps){
 const[open,setOpen]=useState(false);
 const[drawerOpen,setDrawerOpen]=useState(true);
 const[conversationMode,setConversationMode]=useState<"sarina"|"specialist">("sarina");
 const[draft,setDraft]=useState("");
 const[messages,setMessages]=useState<ChatMessage[]>([]);
 const[conversationId,setConversationId]=useState<string|null>(null);
 const[historyLoaded,setHistoryLoaded]=useState(false);
 const[welcomeAudioUrl,setWelcomeAudioUrl]=useState<string|undefined>(undefined);
 const welcomeAudioId="sarina-welcome-"+(userId||"anonymous");
 const welcomeAudioTargetRef=useRef(false);
 const welcomeText="سلام! به سارینا خوش آمدید. من همراه شما در مسیر مراقبت از مزرعه هستم. هر زمان پرسشی داشتید یا به راهنمایی نیاز داشتید، کافی است با من صحبت کنید. هیچ کشاورزی تنها نیست.";
 const showNotice=false;
 const[busy,setBusy]=useState(false);
 const[status,setStatus]=useState("");
 const messagesRef=useRef<ChatMessage[]>([]);
 const pendingVoiceIdRef=useRef<number|null>(null);

 function commitMessages(next:ChatMessage[]){messagesRef.current=next;setMessages(next);}
 useEffect(()=>{
  let active=true;
  async function restoreHistory(){
   try{await pruneChatAudio();}catch{/* Chat history text remains available if IndexedDB is unavailable. */}
   if(!supabase){if(active)setHistoryLoaded(true);return;}
   try{
    const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"conversation_history"}});
    if(error||!data?.ok)throw error||new Error("CHAT_HISTORY_UNAVAILABLE");
    if(!active)return;
    setConversationId(typeof data.conversation_id==="string"?data.conversation_id:null);
    try{const welcomeBlob=await loadChatAudio(welcomeAudioId);if(welcomeBlob){setWelcomeAudioUrl(URL.createObjectURL(welcomeBlob));localStorage.setItem("sarina-welcome-audio-v1:"+(userId||"anonymous"),"done");}}catch{/* Welcome audio is optional when local storage is unavailable. */}
    const restored=Array.isArray(data.messages)?await Promise.all(data.messages.map(async(item:any)=>{
     const id=String(item.id);
     let audioUrl:string|undefined;
     try{const blob=await loadChatAudio(id);if(blob)audioUrl=URL.createObjectURL(blob);}catch{/* Text history remains available if local audio storage is unavailable. */}
     return {id,role:item.role==="farmer"?"farmer":"sarina",text:audioUrl&&item.role==="farmer"?"پیام صوتی":typeof item.text==="string"?item.text:"",audioUrl,created_at:item.created_at} as ChatMessage;
    })):[];
    commitMessages(restored);
   }catch{
    if(active)setStatus("بازیابی تاریخچه گفتگو ممکن نشد؛ پیام تازه را می‌توانید ارسال کنید.");
   }finally{if(active)setHistoryLoaded(true);}
  }
  void restoreHistory();
  return()=>{active=false;};
 },[]);

 // The floating companion is mounted while closed. Only mark replies read once the user actually opens it.
 useEffect(()=>{
  if(!open||!historyLoaded||!supabase)return;
  void supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"conversation_mark_read"}});
 },[open,historyLoaded]);

 useEffect(()=>()=>{for(const message of messagesRef.current){if(message.audioUrl)URL.revokeObjectURL(message.audioUrl);}},[]);
 function closePanel(){setOpen(false);}
 function toggleOpen(){if(!open&&role==="farmer"&&userId&&unreadCount>0)setConversationMode("specialist");setOpen(value=>!value);}
 function go(target:NavTarget){closePanel();onNavigate?.(target);}

 async function requestSarinaReply(nextMessages:ChatMessage[]){
  if(!supabase)return;
  setBusy(true);setStatus("سارینا در حال آماده‌کردن پاسخ شماست…");
  try{
   const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{
    mode:"conversation",
    conversation_id:conversationId,
    messages:nextMessages.map(message=>({role:message.role==="farmer"?"user":"assistant",content:message.internalText||message.text})).filter(message=>message.content.trim()).slice(-8)
   }});
   if(error||!data?.ok||typeof data.answer!=="string")throw new Error(typeof data?.code==="string"?data.code:"SARINA_CHAT_REQUEST_FAILED");
   if(typeof data.conversation_id==="string")setConversationId(data.conversation_id);
   const latestUserMessage=[...nextMessages].reverse().find(message=>message.role==="farmer");
   if(latestUserMessage&&typeof data.user_message_id==="string"){
    try{await moveChatAudio(latestUserMessage.id,data.user_message_id);}catch{/* Voice playback cache is optional; text remains persisted. */}
   }
   const normalizedMessages=latestUserMessage&&typeof data.user_message_id==="string"
    ?messagesRef.current.map(message=>message.id===latestUserMessage.id?{...message,id:data.user_message_id}:message)
    :messagesRef.current;
   commitMessages([...normalizedMessages,{id:typeof data.assistant_message_id==="string"?data.assistant_message_id:Date.now()+1,role:"sarina" as const,text:data.answer}].slice(-12));
   // The reply is now visible in the open panel; record its first human view and start the 24-hour TTL.
   try{await supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"conversation_mark_read"}});}catch{/* Never block the delivered answer on an optional read receipt. */}
   setStatus("پاسخ سارینا · گفت‌وگوی امن و ثبت مصرف");
  }catch(error){
   const code=error instanceof Error?error.message:"SARINA_CHAT_REQUEST_FAILED";
   setStatus(code.includes("AI_MONTHLY_BUDGET_EXHAUSTED")?"سقف بودجه ماهانه هوش مصنوعی تکمیل شده است؛ پاسخ‌گویی پس از دوره بعدی دوباره فعال می‌شود.":code.includes("RATE_LIMITED")?"برای حفظ کیفیت و کنترل هزینه، کمی بعد دوباره پیام بدهید.":code.includes("ACTIVE_ACCOUNT_REQUIRED")?"برای گفتگو با سارینا، حساب کاربری باید فعال باشد.": "فعلاً ارتباط با پاسخ‌گوی سارینا برقرار نشد. لطفاً کمی بعد دوباره تلاش کنید.");
  }finally{setBusy(false);}
 }

 async function sendText(text:string){
  const normalized=text.trim();
  if(!normalized||busy||!historyLoaded)return;
  const next=[...messagesRef.current,{id:Date.now(),role:"farmer" as const,text:normalized}].slice(-12);
  commitMessages(next);setDraft("");
  await requestSarinaReply(next);
 }
 async function send(e:FormEvent){e.preventDefault();await sendText(draft);}

 async function receiveVoiceMessage(payload:VoicePayload){
  const id=Date.now();
  try{await saveChatAudio(id,payload.audio);}catch{/* Continue with the live voice message if local persistence is unavailable. */}
  const audioUrl=URL.createObjectURL(payload.audio);
  const next=[...messagesRef.current,{id,role:"farmer" as const,text:"پیام صوتی · در حال تبدیل گفتار به متن…",audioUrl}].slice(-12);
  commitMessages(next);
  pendingVoiceIdRef.current=id;
  setStatus("پیام صوتی ضبط شد؛ در حال تبدیل محلی گفتار به متن در سرویس SARINA...");
 }
 async function receiveVoiceReplyAudio(payload:VoicePayload){
  if(welcomeAudioTargetRef.current){
   await saveChatAudio(welcomeAudioId,payload.audio);
   const audioUrl=URL.createObjectURL(payload.audio);
   setWelcomeAudioUrl(audioUrl);
   try{localStorage.setItem("sarina-welcome-audio-v1:"+(userId||"anonymous"),"done");}catch{/* IndexedDB audio remains the durable local copy. */}
   welcomeAudioTargetRef.current=false;
   return;
  }
  const latest=[...messagesRef.current].reverse().find(message=>message.role==="sarina");
  if(!latest)return;
  try{await saveChatAudio(latest.id,payload.audio);}catch{/* Text reply remains persisted if local audio storage is unavailable. */}
  const audioUrl=URL.createObjectURL(payload.audio);
  const next=messagesRef.current.map(message=>message.id===latest.id?{...message,audioUrl}:message);
  commitMessages(next);
 }
 function receiveTranscription(text:string){
  const id=pendingVoiceIdRef.current;
  // Keep the recognized transcript internal: the farmer sees their audio message, not a text dump.
  const next=messagesRef.current.map(message=>message.id===id?{...message,text:"پیام صوتی",internalText:text}:message);
  pendingVoiceIdRef.current=null;
  commitMessages(next);
  setStatus("سارینا در حال آماده‌کردن پاسخ پیام صوتی شماست…");void requestSarinaReply(next);
 }

 const latestSarinaReplyMessage=[...messages].reverse().find(message=>message.role==="sarina");
 const welcomeAudioNeeded=role==="farmer"&&!welcomeAudioUrl&&!welcomeAudioAlreadyGenerated(userId);
 const latestSarinaReply=welcomeAudioNeeded?welcomeText:latestSarinaReplyMessage?.text;
 if(welcomeAudioNeeded)welcomeAudioTargetRef.current=true;
 return <div className="sarina-companion" dir="rtl">
  {open&&<section className={"sarina-chat-panel"+(!isAdmin?" farmer-mode":"")} aria-label="مرکز ارتباط و راهنمایی سارینا">
   {!isAdmin&&drawerOpen&&<aside className="sarina-guide-drawer">
    <header><div><strong>راهنمای سریع SARINA</strong><span>برای شروع، یکی را انتخاب کنید</span></div><button type="button" onClick={()=>setDrawerOpen(false)} aria-label="جمع‌کردن راهنما"><PanelRightClose size={18}/></button></header>
    <div className="sarina-guide-highlight"><span className="sarina-guide-leaf"><Leaf size={22}/></span><b>به SARINA خوش آمدید</b><p>با چند راهنمای کوتاه، بدون نیاز به پرسش‌های پیچیده شروع کنید.</p></div>
    <div className="sarina-guide-list">{guideItems.map(item=><button key={item.title} type="button" onClick={()=>go(item.target)}><item.icon size={19}/><span><b>{item.title}</b><small>{item.description}</small></span><ChevronLeft size={15}/></button>)}</div>
    <div className="sarina-guide-contact"><span>گفتگوها</span><button type="button" onClick={()=>setDrawerOpen(false)}><Leaf size={18}/><span><b>گفت‌وگو با سارینا</b><small>راهنمایی اولیه و پرسش‌های شما</small></span></button>{role==="farmer"&&<button type="button" onClick={()=>{if(userId){setConversationMode("specialist");setDrawerOpen(false);}else go("expert-chat");}}><MessageCircle size={18}/><span><b>گفت‌وگوی پرونده با متخصص</b><small>پیام‌ها و دستورهای به‌روزشده مزرعه</small></span><ChevronLeft size={15}/></button>}{role==="expert"&&<button type="button" onClick={()=>go("expert-chat")}><UserRound size={18}/><span><b>صندوق پیام کشاورزان</b><small>پرونده‌های ارجاع‌شده و پذیرفته‌شده</small></span>{unreadCount>0&&<i className="sarina-contact-unread">{unreadCount>99?"99+":unreadCount.toLocaleString("fa-IR")}</i>}<ChevronLeft size={15}/></button>}{role!=="expert"&&role!=="farmer"&&<button type="button" onClick={()=>go("experts")}><UserRound size={18}/><span><b>ارتباط با متخصص</b><small>مشاوره تخصصی و انسانی</small></span><ChevronLeft size={15}/></button>}</div>
    <PwaInstall/>
    <button className="sarina-guide-collapse" type="button" onClick={()=>setDrawerOpen(false)}><ChevronDown size={15}/> بستن پنل راهنما</button>
   </aside>}
   <div className="sarina-chat-main">
    <header className="sarina-chat-header">
     {!isAdmin&&!drawerOpen&&<button type="button" className="sarina-guide-open" onClick={()=>setDrawerOpen(true)} aria-label="بازکردن راهنمای سریع"><PanelRightOpen size={18}/></button>}
     <SarinaCharacter className="sarina-avatar"/>
     <div className="sarina-chat-identity"><strong>{conversationMode==="specialist"?"گفت‌وگوی پرونده":"سارینا"}</strong><span><i/>{conversationMode==="specialist"?"سارینا و متخصص پرونده":isAdmin?"دستیار مدیر":role==="expert"?"ارتباطات متخصص":role==="organization"?"ارتباطات سازمانی":role==="livestock_keeper"?"ارتباطات دامدار":"همراه کشاورزی شما"}</span></div>
     {role==="farmer"&&userId&&<button type="button" className="sarina-mode-switch" onClick={()=>setConversationMode(value=>value==="sarina"?"specialist":"sarina")}>{conversationMode==="specialist"?"گفت‌وگو با سارینا":"پیام‌های متخصص"}</button>}
     <button type="button" className="sarina-chat-close" onClick={closePanel} aria-label="بستن گفتگو"><X size={18}/></button>
    </header>
    {conversationMode==="specialist"&&role==="farmer"&&userId?<div className="sarina-specialist-chat-view"><FarmerSpecialistChatInbox userId={userId} mode="farmer" compact/></div>:<>
    <div className="sarina-chat-body">
     <div className="sarina-welcome-message"><span className="sarina-sparkle"><Sparkles size={15}/></span><strong>سلام! به SARINA خوش آمدید 🌱</strong>{welcomeAudioUrl&&<audio controls autoPlay preload="auto" src={welcomeAudioUrl} aria-label="پیام خوشامدگویی صوتی سارینا"/>}<p>{isAdmin?"من نقش مدیر مرکزی شما را می‌شناسم. می‌توانم درباره کاربران، نقش‌ها، درخواست‌ها و وضعیت سامانه کمک کنم؛ لازم نیست اطلاعات مزرعه شخصی‌تان را وارد کنید.":role==="expert"?"می‌توانی درباره مسائل تخصصی و همکاری حرفه‌ای گفتگو کنی. اطلاعات پرونده‌ها و کاربران فقط در محدوده ارجاع و مجوزت استفاده می‌شود.":role==="organization"?"می‌توانی درباره برنامه‌ها و خدمات سازمانی گفتگو کنی. اطلاعات فقط در محدوده دسترسی حساب سازمانی استفاده می‌شود.":role==="livestock_keeper"?"می‌توانی درباره دامداری، سلامت گله و مدیریت مزرعه پرسش کنی. برای راهنمایی دقیق‌تر، اطلاعات مرتبط را با من در میان بگذار.":"من همراه کشاورزی شما هستم. برای آشنایی بهتر با امکانات سارینا، می‌توانید از راهنمای سریع کنار گفتگو استفاده کنید. هیچ کشاورزی تنها نیست."}</p></div>
     {messages.map(message=><div key={message.id} className={"sarina-message "+(message.role==="farmer"?"from-farmer":"from-sarina")}><b className="sarina-message-sender">{message.role==="farmer"?"شما":"SARINA"}</b>{message.audioUrl&&<audio controls preload="metadata" src={message.audioUrl} aria-label={"پیام صوتی از "+(message.role==="farmer"?"شما":"SARINA")}/>}{message.text}</div>)}
     {showNotice&&<div className="sarina-prototype-note">{role==="farmer"?"پیامت در این پیش‌نمایش ثبت شد. اتصال پاسخ‌گوی هوشمند برای این نقش هنوز فعال نشده است.":"گفت‌وگوی عمومی این نقش هنوز به منبع پیام‌رسانی تأییدشده متصل نشده است؛ از نمایش یا ثبت پیام غیرواقعی خودداری می‌شود."}</div>}
     {status&&<div className="sarina-prototype-note" role="status">{status}</div>}
    </div>
    <form className={"sarina-chat-compose"+(isAdmin?" sarina-chat-compose-admin":"")} onSubmit={send}>
     <VoiceMessageControls onVoiceMessage={receiveVoiceMessage} onTranscription={receiveTranscription} textToSpeak={welcomeAudioNeeded?welcomeText:latestSarinaReplyMessage?.audioUrl?undefined:latestSarinaReply} speechRequestId={welcomeAudioNeeded?welcomeAudioId:latestSarinaReplyMessage?.id} speechLanguage="fa" autoGenerateAudio onVoiceReplyAudio={receiveVoiceReplyAudio} onAudioGenerationComplete={(success)=>{if(welcomeAudioTargetRef.current&&!success)welcomeAudioTargetRef.current=false;}} disabled={busy||!historyLoaded}/>
     <input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="اینجا برای سارینا بنویس..." aria-label="پیام شما به سارینا" maxLength={2000} disabled={busy||!historyLoaded}/>
     <button type="submit" disabled={!draft.trim()||busy||!historyLoaded} aria-label="ارسال پیام">{busy?<span className="sarina-chat-spinner"/>:<ArrowUp size={18}/>}</button>
    </form>
    <div className="sarina-chat-foot">{isAdmin?"گفت‌وگوی امن با هوش مرکزی SARINA":"گفت‌وگوی مستقیم با سارینا"} <Leaf size={12}/></div>
    </>}
   </div>
  </section>}
  <div className="sarina-launcher-wrap">
   <button type="button" className="sarina-launcher-copy" onClick={toggleOpen} aria-expanded={open}><span className="sarina-launcher-title">Add to Chat</span><span className="sarina-launcher-subtitle">{isAdmin?"دستیار مدیر":"ارتباط و راهنمایی"}</span></button>
   <button type="button" className={"sarina-launcher-avatar"+(open?" is-open":"")} onClick={toggleOpen} aria-label={open?"بستن مرکز ارتباط":"بازکردن مرکز ارتباط SARINA"} aria-expanded={open}><SarinaCharacter className="sarina-avatar" large/><span className="sarina-online-dot"/></button>
   <span className="sarina-launcher-chevron">{open?<ChevronDown size={15}/>:<MessageCircle size={15}/>}</span>{unreadCount>0&&<span className="sarina-unread-badge" role="status" aria-label={`${unreadCount} پیام خوانده‌نشده`}>{unreadCount>99?"99+":unreadCount.toLocaleString("fa-IR")}</span>}
  </div>
 </div>;
}
