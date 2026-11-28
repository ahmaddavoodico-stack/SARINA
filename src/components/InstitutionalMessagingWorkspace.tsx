import {useCallback,useEffect,useMemo,useState} from "react";
import type {FormEvent} from "react";
import type {Session} from "@supabase/supabase-js";
import {MessageCircle,RefreshCw,Send,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type AuthorityOrganization={id:string;display_name:string;canSend:boolean};
type InstitutionalThread={id:string;organization_id:string;subject:string;recipient_code:string;recipient_kind:string;updated_at:string;status:string;organization_display_name:string|null};
type InstitutionalMessage={id:string;sender_user_id:string;message_text:string;created_at:string;read_at:string|null};
const authorityTypes=["government","regulator","support_agency","public_institution"];
const db=supabase as any;
const workspaceCss=".institutional-messaging{margin:18px 0;padding:18px;border:1px solid #d9e7d9;border-radius:18px;background:#f8fbf7;color:#294b34;display:grid;gap:13px}.im-head{display:flex;align-items:center;gap:10px}.im-head>svg{width:24px;height:24px;color:#477d50}.im-head b{display:block;font-size:16px}.im-head small{display:block;color:#718173;font-size:11px;line-height:1.8;margin-top:4px}.im-org{display:grid;gap:6px;font-size:12px;font-weight:700}.im-org select,.im-compose input,.im-compose textarea{width:100%;border:1px solid #d7e4d7;border-radius:10px;background:white;padding:10px 12px;color:#294b34;font:inherit;font-size:12px;box-sizing:border-box}.im-layout{display:grid;grid-template-columns:minmax(190px,.75fr) minmax(0,1.5fr);gap:12px;min-height:300px}.im-list,.im-chat{background:#fff;border:1px solid #e0e9df;border-radius:13px;padding:10px;min-width:0}.im-list{display:flex;flex-direction:column;gap:7px;max-height:440px;overflow:auto}.im-thread{border:1px solid #e3ebe2;background:#fbfdfb;border-radius:10px;padding:10px;text-align:right;color:inherit;font:inherit;cursor:pointer}.im-thread.active{border-color:#6c9d70;background:#f0f7ef}.im-thread b,.im-thread small{display:block}.im-thread b{font-size:12px}.im-thread small{font-size:10px;color:#7a897a;margin-top:5px}.im-chat{display:flex;flex-direction:column;gap:10px}.im-messages{display:flex;flex-direction:column;gap:8px;max-height:260px;overflow:auto}.im-message{max-width:88%;padding:9px 11px;border-radius:12px;background:#f0f5ef;align-self:flex-start;font-size:12px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.im-message.mine{background:#e7f2e7;align-self:flex-end}.im-message small{display:block;color:#7b887b;font-size:9px;margin-top:5px}.im-compose{display:grid;gap:8px;border-top:1px solid #e7eee6;padding-top:10px}.im-compose textarea{resize:vertical;min-height:70px}.im-compose button{border:0;border-radius:10px;background:#2e6940;color:white;padding:11px 14px;font:inherit;font-size:12px;font-weight:700;display:flex;justify-content:center;align-items:center;gap:7px;cursor:pointer}.im-compose button:disabled{opacity:.5}.im-empty{padding:13px;border:1px dashed #d1dfd0;border-radius:11px;color:#728173;font-size:12px;line-height:1.9}.im-notice{padding:10px 12px;border-radius:10px;background:#edf6ed;color:#356640;font-size:11px}.im-error{padding:10px 12px;border-radius:10px;background:#fff3e8;color:#895d2c;font-size:11px;line-height:1.8}@media(max-width:620px){.im-layout{grid-template-columns:1fr}.im-list{max-height:180px}.im-messages{max-height:220px}}";

export default function InstitutionalMessagingWorkspace({session}:{session:Session}){
 const [organizations,setOrganizations]=useState<AuthorityOrganization[]>([]);
 const [userId,setUserId]=useState("");
 const [threads,setThreads]=useState<InstitutionalThread[]>([]);
 const [organizationId,setOrganizationId]=useState("");
 const [threadId,setThreadId]=useState("");
 const [messages,setMessages]=useState<InstitutionalMessage[]>([]);
 const [recipientCode,setRecipientCode]=useState("");
 const [subject,setSubject]=useState("");
 const [draft,setDraft]=useState("");
 const [loading,setLoading]=useState(true);
 const [sending,setSending]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const selectedOrganization=useMemo(()=>organizations.find(x=>x.id===organizationId)??null,[organizations,organizationId]);
 const selectedThread=useMemo(()=>threads.find(x=>x.id===threadId)??null,[threads,threadId]);

 const refresh=useCallback(async(preferredThreadId?:string)=>{
  if(!supabase){setError("اتصال پایگاه داده در این محیط فعال نیست.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const {data:currentId,error:userError}=await db.rpc("current_sarina_user_id");
   if(userError||!currentId)throw new Error("شناسه کاربر سازمانی دریافت نشد.");
   setUserId(currentId);
   const {data:members,error:memberError}=await db.from("organization_members").select("organization_id").eq("user_id",currentId).eq("status","active");
   if(memberError)throw memberError;
   const memberIds=[...new Set((members??[]).map((x:any)=>x.organization_id).filter(Boolean))];
   if(!memberIds.length){setOrganizations([]);setThreads([]);setThreadId("");setMessages([]);return;}
   const {data:orgRows,error:orgError}=await db.from("organizations").select("id,display_name,organization_type").in("id",memberIds).eq("status","verified").in("organization_type",authorityTypes);
   if(orgError)throw orgError;
   const eligibleIds=(orgRows??[]).map((x:any)=>x.id);
   if(!eligibleIds.length){setOrganizations([]);setThreads([]);setThreadId("");setMessages([]);return;}
   const {data:caps,error:capError}=await db.from("organization_capabilities").select("organization_id,capability_code").in("organization_id",eligibleIds).in("capability_code",["communications.read","communications.send"]).eq("is_enabled",true);
   if(capError)throw capError;
   const capMap=new Map<string,Set<string>>();
   for(const cap of caps??[]){const set=capMap.get(cap.organization_id)??new Set<string>();set.add(cap.capability_code);capMap.set(cap.organization_id,set);}
   const allowed:AuthorityOrganization[]=(orgRows??[]).filter((x:any)=>capMap.get(x.id)?.has("communications.read")).map((x:any)=>({id:String(x.id),display_name:String(x.display_name??""),canSend:capMap.get(x.id)?.has("communications.send")??false}));
   setOrganizations(allowed);
   const ids=allowed.map(x=>x.id);
   if(!ids.length){setThreads([]);setThreadId("");setMessages([]);setOrganizationId("");return;}
   const nextOrg=ids.includes(organizationId)?organizationId:ids[0];
   setOrganizationId(nextOrg);
   const {data:rows,error:threadError}=await db.from("institutional_message_threads").select("id,organization_id,subject,recipient_code,recipient_kind,updated_at,status,organization_display_name").in("organization_id",ids).order("updated_at",{ascending:false});
   if(threadError)throw threadError;
   const nextThreads=(rows??[]) as InstitutionalThread[];
   setThreads(nextThreads);
   const nextThread=preferredThreadId&&nextThreads.some(x=>x.id===preferredThreadId)?preferredThreadId:(nextThreads.find(x=>x.organization_id===nextOrg)?.id??"");
   setThreadId(nextThread);
   if(!nextThread)setMessages([]);
  }catch(e){setError(e instanceof Error?e.message:"بارگذاری پیام‌های سازمانی انجام نشد.");}
  finally{setLoading(false);}
 },[session.user.id,organizationId]);

 const loadMessages=useCallback(async(id:string)=>{
  if(!supabase||!id){setMessages([]);return;}
  const {data,error:messageError}=await db.from("institutional_messages").select("id,sender_user_id,message_text,created_at,read_at").eq("thread_id",id).order("created_at",{ascending:true});
  if(messageError){setError("دریافت پیام‌های این گفت‌وگو مجاز یا ممکن نبود.");return;}
  setMessages((data??[]) as InstitutionalMessage[]);
 },[]);

 useEffect(()=>{void refresh();},[refresh]);
 useEffect(()=>{if(threadId)void loadMessages(threadId);else setMessages([]);},[threadId,loadMessages]);
 useEffect(()=>{if(selectedThread){setRecipientCode(selectedThread.recipient_code);setSubject(selectedThread.subject);}},[selectedThread?.id]);

 function selectThread(thread:InstitutionalThread){
  setThreadId(thread.id);setOrganizationId(thread.organization_id);setRecipientCode(thread.recipient_code);setSubject(thread.subject);setNotice("");setError("");
 }
 async function send(e:FormEvent){
  e.preventDefault();
  if(!supabase||!selectedOrganization?.canSend||!recipientCode.trim()||!subject.trim()||!draft.trim())return;
  setSending(true);setError("");setNotice("");
  try{
   const {data,error:rpcError}=await db.rpc("send_institutional_message",{p_organization_id:organizationId,p_public_code:recipientCode.trim().toUpperCase(),p_subject:subject.trim(),p_message:draft.trim()});
   if(rpcError)throw new Error("ارسال انجام نشد؛ مجوز سازمان، محدوده مأموریت و رضایت معتبر مخاطب باید تأیید شود.");
   const row=Array.isArray(data)?data[0]:data;
   setDraft("");setNotice("پیام از مسیر رسمی و با کنترل مجوز و رضایت مخاطب ارسال شد.");
   await refresh(row?.thread_id);
  }catch(e){setError(e instanceof Error?e.message:"ارسال پیام انجام نشد.");}
  finally{setSending(false);}
 }

 if(loading)return <section className="institutional-messaging" dir="rtl"><p>در حال بررسی مجوزهای ارتباطی سازمان...</p></section>;
 if(!organizations.length)return <section className="institutional-messaging" dir="rtl"><style>{workspaceCss}</style><div className="im-head"><ShieldCheck/><div><b>پیام‌رسانی رسمی سازمان</b><small>این بخش فقط برای نهاد رسمی تأییدشده با عضویت فعال و مجوز ارتباطات نمایش داده می‌شود.</small></div></div><p className="im-empty">برای این حساب، سازمان رسمیِ دارای مجوز «communications.read» پیدا نشد. شرکت‌های تجاری از مسیر فروشگاه سازمانی استفاده می‌کنند؛ گفت‌وگوی عمومی شرکت هنوز متصل نشده است.</p></section>;

 return <section className="institutional-messaging" dir="rtl">
  <style>{workspaceCss}</style>
  <header className="im-head"><MessageCircle/><div><b>پیام‌رسانی رسمی سازمان</b><small>ارتباط متنی با کشاورزان و متخصصان فقط با کد عمومی، رضایت معتبر و محدوده مجاز سازمان</small></div><button type="button" onClick={()=>void refresh(threadId)} aria-label="به‌روزرسانی پیام‌ها"><RefreshCw size={16}/></button></header>
  <label className="im-org">سازمان فعال<select value={organizationId} onChange={e=>{setOrganizationId(e.target.value);setThreadId(threads.find(t=>t.organization_id===e.target.value)?.id??"");}}>{organizations.map(o=><option key={o.id} value={o.id}>{o.display_name}</option>)}</select></label>
  {notice&&<div className="im-notice">{notice}</div>}{error&&<div className="im-error">{error}</div>}
  <div className="im-layout">
   <nav className="im-list" aria-label="گفت‌وگوهای رسمی">{threads.filter(t=>t.organization_id===organizationId).map(t=><button type="button" key={t.id} className={"im-thread"+(t.id===threadId?" active":"")} onClick={()=>selectThread(t)}><b>{t.recipient_kind==="expert"?"متخصص":"کشاورز"} · {t.recipient_code}</b><small>{t.subject}</small><small>{new Date(t.updated_at).toLocaleDateString("fa-IR")}</small></button>)}{!threads.some(t=>t.organization_id===organizationId)&&<div className="im-empty">هنوز گفت‌وگوی رسمی ثبت نشده است. برای شروع، کد عمومی مخاطب را در فرم روبه‌رو وارد کنید.</div>}</nav>
   <div className="im-chat">
    {selectedThread&&<div className="im-empty"><b>{selectedThread.subject}</b><br/>کد مخاطب: {selectedThread.recipient_code}</div>}
    <div className="im-messages">{messages.map(m=><article key={m.id} className={"im-message"+(m.sender_user_id===userId?" mine":"")}><span>{m.message_text}</span><small>{m.sender_user_id===userId?"سازمان":"مخاطب"} · {new Date(m.created_at).toLocaleString("fa-IR")}</small></article>)}</div>
    <form className="im-compose" onSubmit={send}>
     <input value={recipientCode} onChange={e=>setRecipientCode(e.target.value.toUpperCase())} placeholder="کد عمومی مخاطب: SRN-... یا EXP-..." disabled={!selectedOrganization?.canSend} aria-label="کد عمومی مخاطب"/>
     <input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="موضوع پیام" maxLength={180} disabled={!selectedOrganization?.canSend} aria-label="موضوع پیام"/>
     <textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder="پیام متنی..." maxLength={5000} disabled={!selectedOrganization?.canSend}/>
     <button type="submit" disabled={sending||!selectedOrganization?.canSend||!recipientCode.trim()||!subject.trim()||!draft.trim()}><Send size={15}/>{sending?"در حال ارسال...":"ارسال از مسیر رسمی"}</button>
    </form>
    {!selectedOrganization?.canSend&&<div className="im-empty">مجوز ارسال برای این سازمان فعال نیست؛ امکان مشاهده گفت‌وگوهای مجاز باقی می‌ماند.</div>}
   </div>
  </div>
  <p className="im-head"><small>پیام‌رسان فعلی متنی است. ارسال و دریافت صدا یا فایل در این مسیر هنوز به زیرساخت جداگانه و مجوزهای مربوط نیاز دارد.</small></p>
 </section>;
}
