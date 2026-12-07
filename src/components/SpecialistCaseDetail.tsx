import {useCallback,useEffect,useMemo,useState} from "react";
import {AlertCircle,BookOpen,ClipboardList,FileLock2,Plus,RefreshCw,Send,ShieldCheck,Sparkles} from "lucide-react";
import {supabase} from "../lib/supabase";
import PartnershipPactPanel from "./PartnershipPactPanel";

type AssignmentStatus="offered"|"accepted"|"declined"|string;
type CaseMessage={id:string;sender_user_id:string;message_text:string|null;created_at:string};
type CaseRow={id:string;subject:string;problem_description:string;request_type:string;priority:string;status:string;created_at:string;updated_at:string;farm_id:string|null;consented_context_snapshot:Record<string,unknown>};
type AssistantRow={assistant_status:string;completeness_status:string;missing_information:string[];assistant_summary:string|null;received_at:string;reviewed_at:string|null;last_reminded_at:string|null;reminder_count:number;escalated_at:string|null};
type Note={id:string;note_type:string;body:string;source_refs:any;created_at:string;author_user_id:string};
type Report={id:string;summary:string;recommendations:string|null;limitations:string|null;created_at:string};
type ImpactSignal={id:string;title:string;message:string;evidence_summary:Record<string,unknown>;attribution_confidence:string;signal_status:string;generated_at:string;impact_record_id:string|null;expert_profile_id:string};
type TestRow={id:string;sampled_at:string;laboratory_name:string|null;ph:number|null;ec_ds_m:number|null;notes:string|null;report_file_ref:string|null;[key:string]:any};
type Props={requestId:string;userId:string;verified:boolean;assignmentStatus:AssignmentStatus;messages:CaseMessage[]};
const db=supabase as any;
const faDate=(value:string|null|undefined)=>value?new Date(value).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"}):"—";
const statusLabel=(value:string)=>({submitted:"ثبت‌شده",assigned:"ارجاع‌شده",in_progress:"در حال بررسی",waiting_user:"منتظر پاسخ کشاورز",waiting_farmer:"منتظر پاسخ کشاورز",waiting_expert:"منتظر پاسخ متخصص",resolved:"حل‌شده",closed:"بسته‌شده",received:"دریافت‌شده",initial_review:"بررسی اولیه",needs_information:"نیازمند اطلاعات تکمیلی",awaiting_expert:"در انتظار نظر متخصص",expert_reviewed:"بررسی متخصص انجام شد",unread:"خوانده‌نشده",seen:"دیده‌شده",actioned:"در حال پیگیری",dismissed:"بایگانی‌شده"} as Record<string,string>)[value]||value||"ثبت نشده";
const contextEntries=(value:unknown,prefix=""):Array<{key:string;value:string}>=>{
 if(value===null||value===undefined)return [];
 if(typeof value!=="object"||Array.isArray(value))return [{key:prefix||"مقدار",value:Array.isArray(value)?value.map(String).join("، "):String(value)}];
 return Object.entries(value as Record<string,unknown>).flatMap(([key,item])=>contextEntries(item,prefix?prefix+" / "+key:key));
};
const elapsed=(start:string,end:string)=>{const ms=Math.max(0,new Date(end).getTime()-new Date(start).getTime());const hours=Math.floor(ms/3600000);const days=Math.floor(hours/24);return days?days+" روز و "+(hours%24)+" ساعت":hours?hours+" ساعت":Math.max(1,Math.floor(ms/60000))+" دقیقه";};

export default function SpecialistCaseDetail({requestId,userId,verified,assignmentStatus,messages}:Props){
 const [tab,setTab]=useState<"case"|"secretary"|"assistant"|"pact">("case");
 const [request,setRequest]=useState<CaseRow|null>(null),[assistant,setAssistant]=useState<AssistantRow|null>(null);
 const [notes,setNotes]=useState<Note[]>([]),[reports,setReports]=useState<Report[]>([]),[impactSignals,setImpactSignals]=useState<ImpactSignal[]>([]);
 const [soilTests,setSoilTests]=useState<TestRow[]>([]),[waterTests,setWaterTests]=useState<TestRow[]>([]);
 const [noteText,setNoteText]=useState(""),[noteType,setNoteType]=useState("observation");
 const [missingText,setMissingText]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[notice,setNotice]=useState("");
 const [notesUnavailable,setNotesUnavailable]=useState(false),[soilAccess,setSoilAccess]=useState<"loading"|"available"|"restricted"|"none">("loading"),[waterAccess,setWaterAccess]=useState<"loading"|"available"|"restricted"|"none">("loading");
 const refresh=useCallback(async()=>{
  if(!supabase)return;setLoading(true);setNotice("");
  const [r,a,n,p]=await Promise.all([
   db.from("expert_requests").select("id,subject,problem_description,request_type,priority,status,created_at,updated_at,farm_id,consented_context_snapshot").eq("id",requestId).maybeSingle(),
   db.from("expert_case_assistant_cases").select("assistant_status,completeness_status,missing_information,assistant_summary,received_at,reviewed_at,last_reminded_at,reminder_count,escalated_at").eq("request_id",requestId).maybeSingle(),
   db.from("expert_case_notes").select("id,note_type,body,source_refs,created_at,author_user_id").eq("request_id",requestId).order("created_at",{ascending:false}).limit(100),
   db.from("expert_request_reports").select("id,summary,recommendations,limitations,created_at").eq("request_id",requestId).order("created_at",{ascending:false}).limit(20)
  ]);
  if(r.error)setNotice("اطلاعات اصلی پرونده بارگذاری نشد: "+r.error.message);else setRequest(r.data);
  if(a.error)setNotice(old=>old||"وضعیت دستیار پرونده در دسترس نیست: "+a.error.message);else{setAssistant(a.data);setMissingText((a.data?.missing_information||[]).join("\n"));}
  if(n.error){setNotesUnavailable(true);setNotes([]);}else{setNotesUnavailable(false);setNotes(n.data||[]);}
  if(p.error)setNotice(old=>old||"گزارش‌های پرونده بارگذاری نشد: "+p.error.message);else setReports(p.data||[]);
  setImpactSignals([]);
  if(r.data){
   const consultation=await db.from("expert_consultations").select("id").eq("request_id",requestId).order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(consultation.error)setNotice(old=>old||"پیام هوشمند مرتبط با پرونده در دسترس نیست: "+consultation.error.message);
   else if(consultation.data?.id){
    const records=await db.from("expert_impact_records").select("id,expert_profile_id").eq("consultation_id",consultation.data.id);
    if(records.error)setNotice(old=>old||"سوابق اثرگذاری این پرونده در دسترس نیست: "+records.error.message);
    else if((records.data||[]).length){
     const signalRows=await db.from("expert_impact_signals").select("id,title,message,evidence_summary,attribution_confidence,signal_status,generated_at,impact_record_id,expert_profile_id").in("impact_record_id",records.data.map((item:any)=>item.id)).order("generated_at",{ascending:false});
     if(signalRows.error)setNotice(old=>old||"پیام هوشمند این پرونده بارگذاری نشد: "+signalRows.error.message);
     else setImpactSignals(signalRows.data||[]);
    }
   }
  }
  if(r.data?.farm_id){
   const [soil,water]=await Promise.all([
    db.from("soil_tests").select("id,sampled_at,laboratory_name,ph,ec_ds_m,soil_texture,organic_matter_pct,calcium_carbonate_pct,nitrogen_mg_kg,phosphorus_mg_kg,potassium_mg_kg,report_file_ref,notes").eq("farm_id",r.data.farm_id).order("sampled_at",{ascending:false}).limit(10),
    db.from("water_tests").select("id,sampled_at,laboratory_name,water_source,ph,ec_ds_m,tds_mg_l,sar,chloride_mg_l,bicarbonate_mg_l,boron_mg_l,report_file_ref,notes").eq("farm_id",r.data.farm_id).order("sampled_at",{ascending:false}).limit(10)
   ]);
   setSoilTests(soil.data||[]);setWaterTests(water.data||[]);
   setSoilAccess(soil.error?"restricted":soil.data?.length?"available":"none");
   setWaterAccess(water.error?"restricted":water.data?.length?"available":"none");
  }else{setSoilAccess("none");setWaterAccess("none");}
  setLoading(false);
 },[requestId]);
 useEffect(()=>{void refresh();},[refresh]);
 const firstExpertMessage=useMemo(()=>messages.filter(m=>m.sender_user_id===userId).sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime())[0],[messages,userId]);
 const latestMessage=useMemo(()=>[...messages].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime())[0],[messages]);
 const sourceEntries=useMemo(()=>contextEntries(request?.consented_context_snapshot||{}),[request]);
 async function addNote(e:React.FormEvent){
  e.preventDefault();if(!supabase||!noteText.trim()||!verified||assignmentStatus!=="accepted")return;
  setSaving(true);setNotice("");
  const {error}=await db.from("expert_case_notes").insert({request_id:requestId,author_user_id:userId,note_type:noteType,body:noteText.trim(),source_refs:[]});
  setSaving(false);
  if(error){setNotice(error.message.includes("expert_case_notes")?"زیرساخت یادداشت کارشناسی هنوز روی پایگاه داده فعال نشده است. پس از اجرای migration، ثبت یادداشت فعال می‌شود.":error.message);return;}
  setNoteText("");await refresh();setNotice("یادداشت کارشناسی مستقل در پرونده ثبت شد.");
 }
 async function markImpactSignalSeen(signal:ImpactSignal){
  const {error}=await db.from("expert_impact_signals").update({signal_status:"seen",acknowledged_at:new Date().toISOString()}).eq("id",signal.id);
  if(error){setNotice(error.message);return;}
  setImpactSignals(old=>old.map(item=>item.id===signal.id?{...item,signal_status:"seen"}:item));
 }
 async function requestImpactAchievement(signal:ImpactSignal){
  if(!signal.impact_record_id||!signal.expert_profile_id||!supabase)return;
  setSaving(true);setNotice("");
  const {error}=await db.from("expert_recognition_requests").insert({expert_profile_id:signal.expert_profile_id,signal_id:signal.id,impact_record_id:signal.impact_record_id,request_type:"professional_achievement",expert_note:"درخواست بررسی و ثبت دستاورد حرفه‌ای براساس اعلان شواهد‌محور SARINA."});
  if(error){setSaving(false);setNotice(error.message);return;}
  const updated=await db.from("expert_impact_signals").update({signal_status:"actioned",acknowledged_at:new Date().toISOString()}).eq("id",signal.id);
  setSaving(false);
  if(updated.error)setNotice("درخواست ثبت شد، اما وضعیت پیام به‌روزرسانی نشد: "+updated.error.message);
  else setImpactSignals(old=>old.map(item=>item.id===signal.id?{...item,signal_status:"actioned"}:item));
  setNotice("درخواست ثبت دستاورد حرفه‌ای برای بررسی ارسال شد.");
 }
 async function requestInformation(e:React.FormEvent){
  e.preventDefault();if(!supabase||!assistant||!verified||assignmentStatus!=="accepted")return;
  const items=missingText.split(/[\n،,؛;]/).map(x=>x.trim()).filter(Boolean);
  if(!items.length){setNotice("حداقل یک مورد اطلاعات یا مدرک موردنیاز را وارد کنید.");return;}
  setSaving(true);setNotice("");
  const {error}=await db.from("expert_case_assistant_cases").update({assistant_status:"needs_information",completeness_status:"missing_information",missing_information:items,reviewed_at:new Date().toISOString(),reviewed_by_user_id:userId}).eq("request_id",requestId);
  setSaving(false);
  if(error){setNotice(error.message);return;}
  setAssistant(old=>old?{...old,assistant_status:"needs_information",completeness_status:"missing_information",missing_information:items,reviewed_at:new Date().toISOString()}:old);
  setNotice("درخواست اطلاعات تکمیلی برای کشاورز ثبت و اعلان پرونده ارسال شد. پاسخ کشاورز در مکالمه انسانی همین پرونده دریافت می‌شود.");
 }
 if(loading)return <section className="expert-panel specialist-case-detail" dir="rtl">در حال بارگذاری جزئیات پرونده...</section>;
 if(!request)return <section className="expert-panel specialist-case-detail" dir="rtl"><b>جزئیات پرونده در دسترس نیست.</b>{notice&&<p>{notice}</p>}</section>;
 const canWork=verified&&assignmentStatus==="accepted";
 const waitingForFarmer=["waiting_user","waiting_farmer"].includes(request.status)||assistant?.assistant_status==="needs_information"||assistant?.completeness_status==="missing_information";
 const tabs=[{id:"case",label:"پرونده کارشناسی",icon:ClipboardList},{id:"secretary",label:"خلاصه منشی سارینا",icon:BookOpen},{id:"assistant",label:"دستیار هوشمند",icon:Sparkles},{id:"pact",label:"پیمان همکاری",icon:ShieldCheck}] as const;
 return <section className="specialist-case-detail" dir="rtl">
  <header className="specialist-detail-heading"><div><span className="eyebrow">پرونده کارشناسی SARINA</span><h2>{request.subject}</h2><p>{request.problem_description}</p></div><div className="specialist-detail-status"><b>{statusLabel(request.status)}</b><small>اولویت: {request.priority==="urgent"?"فوری":request.priority==="high"?"زیاد":request.priority==="low"?"کم":"عادی"}</small></div></header>
  <nav className="specialist-detail-tabs" aria-label="بخش‌های پرونده">{tabs.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}><Icon size={15}/>{item.label}</button>;})}</nav>
  {notice&&<div className="expert-alert" role="status">{notice}</div>}
  {assignmentStatus==="offered"&&<div className="specialist-workflow-state waiting"><div className="specialist-workflow-kicker">پرونده تازه ارجاع‌شده</div><b>مسئول اقدام بعدی: متخصص دریافت‌کننده</b><p>موضوع و شواهد را مرور کنید و برای آغاز رسیدگی، ارجاع را از صندوق ورودی بپذیرید. تا پیش از پذیرش، اقدام کارشناسی و ارسال گزارش غیرفعال است.</p></div>}
  {assignmentStatus==="accepted"&&waitingForFarmer&&<div className="specialist-workflow-state waiting"><div className="specialist-workflow-kicker">منتظر اطلاعات تکمیلی کشاورز</div><b>مسئول اقدام بعدی: کشاورز</b><p>درخواست اطلاعات در پرونده ثبت شده است. پس از دریافت پاسخ، پرونده باید دوباره توسط متخصص بررسی شود.</p>{(assistant?.missing_information??[]).length>0&&<ul>{(assistant?.missing_information??[]).map((item,i)=><li key={i}>{item}</li>)}</ul>}</div>}
  {tab==="case"&&<>
   <div className="specialist-detail-metrics">
    <article><small>تاریخ ثبت پرونده</small><b>{faDate(request.created_at)}</b></article>
    <article><small>زمان تا اولین پاسخ متخصص</small><b>{firstExpertMessage?elapsed(request.created_at,firstExpertMessage.created_at):"هنوز ثبت نشده"}</b></article>
    <article><small>وضعیت پیگیری مکالمه</small><b>{latestMessage?.sender_user_id!==userId&&latestMessage?"منتظر پاسخ متخصص":"بدون پیام معوق"}</b></article>
   </div>
   <div className="specialist-detail-grid">
    <article className="expert-panel"><h3><BookOpen size={16}/> اطلاعات ثبت‌شده با رضایت کشاورز</h3><p className="specialist-source-note">منشأ: تصویر ثابت اطلاعاتی که هنگام ثبت درخواست و با محدوده رضایت ثبت شده است (consented_context_snapshot).</p>
     {sourceEntries.length?<dl className="specialist-source-list">{sourceEntries.map((item,i)=><div key={item.key+i}><dt>{item.key.replaceAll("_"," ")}</dt><dd>{item.value}</dd></div>)}</dl>:<p className="expert-muted">در این پرونده، داده زمینه‌ایِ دارای رضایت ثبت نشده است؛ اطلاعات حدسی نمایش داده نمی‌شود.</p>}
    </article>
    <article className="expert-panel"><h3><ShieldCheck size={16}/> سوابق و منشأ پرونده</h3><dl className="specialist-source-list"><div><dt>نوع درخواست</dt><dd>{request.request_type}</dd></div><div><dt>شناسه مزرعه</dt><dd>{request.farm_id||"به پرونده متصل نیست"}</dd></div><div><dt>منشأ شرح</dt><dd>متن ثبت‌شده مستقیم توسط کشاورز</dd></div><div><dt>آخرین به‌روزرسانی</dt><dd>{faDate(request.updated_at)}</dd></div></dl>
     <p className="specialist-source-note">داده‌های زمینه‌ای صرفاً برای محدوده رضایت ثبت‌شده قابل استفاده‌اند. پرونده جامع کشاورز با این نمای کارشناسی یکی نیست.</p>
    </article>
   </div>
   <div className="specialist-detail-grid">
    <article className="expert-panel"><h3>آزمایش خاک</h3>{soilAccess==="available"?soilTests.map(t=><div className="specialist-test-row" key={t.id}><b>{faDate(t.sampled_at)} · {t.laboratory_name||"آزمایشگاه ثبت نشده"}</b><span>pH: {t.ph??"—"} · EC: {t.ec_ds_m??"—"} dS/m · بافت: {t.soil_texture||"—"}</span><small>ماده آلی: {t.organic_matter_pct??"—"}٪ · آهک: {t.calcium_carbonate_pct??"—"}٪</small></div>):<p className="expert-muted">{soilAccess==="restricted"?"دسترسی به نتایج آزمایش خاک با مجوز فعلی ممکن نیست.":"آزمایش خاکی در محدوده دسترسی فعلی برای این مزرعه ثبت نشده است."}</p>}</article>
    <article className="expert-panel"><h3>آزمایش آب</h3>{waterAccess==="available"?waterTests.map(t=><div className="specialist-test-row" key={t.id}><b>{faDate(t.sampled_at)} · {t.laboratory_name||"آزمایشگاه ثبت نشده"}</b><span>pH: {t.ph??"—"} · EC: {t.ec_ds_m??"—"} dS/m · SAR: {t.sar??"—"}</span><small>TDS: {t.tds_mg_l??"—"} mg/L · بور: {t.boron_mg_l??"—"} mg/L</small></div>):<p className="expert-muted">{waterAccess==="restricted"?"دسترسی به نتایج آزمایش آب با مجوز فعلی ممکن نیست.":"آزمایش آبی در محدوده دسترسی فعلی برای این مزرعه ثبت نشده است."}</p>}</article>
   </div>
   <div className="specialist-detail-grid">
    <article className="expert-panel"><h3>یادداشت کارشناسی مستقل</h3><p className="specialist-source-note">یادداشت‌ها فقط برای متخصصان مجاز پرونده‌اند و با مکالمه کشاورز یا گزارش نهایی ادغام نمی‌شوند.</p>
     {notesUnavailable&&<p className="specialist-locked-note"><FileLock2 size={15}/> زیرساخت یادداشت در انتظار اجرای migration این مرحله است.</p>}
     {notes.map(n=><div className="specialist-note-row" key={n.id}><b>{({observation:"مشاهده",assessment:"ارزیابی",follow_up:"پیگیری",decision:"تصمیم"} as Record<string,string>)[n.note_type]||n.note_type}</b><p>{n.body}</p><small>{faDate(n.created_at)}</small></div>)}
     <form className="specialist-detail-form" onSubmit={addNote}><select value={noteType} onChange={e=>setNoteType(e.target.value)}><option value="observation">مشاهده</option><option value="assessment">ارزیابی</option><option value="follow_up">پیگیری</option><option value="decision">تصمیم</option></select><textarea value={noteText} onChange={e=>setNoteText(e.target.value)} maxLength={8000} rows={3} placeholder="یادداشت تخصصی محرمانه برای پرونده..." required/><button className="expert-primary" disabled={!canWork||saving||notesUnavailable}><Plus size={14}/> ثبت یادداشت</button></form>
    </article>
    <article className="expert-panel"><h3>درخواست اطلاعات و مدارک تکمیلی</h3><p className="specialist-source-note">با ثبت درخواست، اعلان خودکار به کشاورز ارسال می‌شود و از او خواسته می‌شود پاسخ را در مکالمه انسانی پرونده بفرستد.</p>
     <form className="specialist-detail-form" onSubmit={requestInformation}><textarea value={missingText} onChange={e=>setMissingText(e.target.value)} rows={4} placeholder={"هر مورد را در یک خط بنویسید؛ مثلاً:\nسن درخت\nتاریخ آخرین آبیاری\nنتیجه EC آب"} required/><button className="expert-primary" disabled={!canWork||saving||!assistant}><Send size={14}/> ارسال درخواست تکمیلی</button></form>
     {((assistant?.missing_information??[]).length>0)&&<p className="specialist-source-note">موارد در انتظار: {(assistant?.missing_information??[]).join("، ")}</p>}
    </article>
   </div>
   <article className="expert-panel"><h3>گزارش‌های ثبت‌شده</h3>{reports.length?reports.map(r=><div className="specialist-note-row" key={r.id}><b>{faDate(r.created_at)}</b><p>{r.summary}</p>{r.recommendations&&<small>توصیه‌ها: {r.recommendations}</small>}{r.limitations&&<small>محدودیت‌ها: {r.limitations}</small>}</div>):<p className="expert-muted">گزارش نهایی برای این پرونده ثبت نشده است.</p>}</article>
   <article className="expert-panel"><h3><AlertCircle size={16}/> پیگیری و یادآوری</h3><div className="specialist-detail-metrics"><article><small>تعداد یادآوری‌های ثبت‌شده</small><b>{assistant?.reminder_count??0}</b></article><article><small>آخرین یادآوری</small><b>{faDate(assistant?.last_reminded_at)}</b></article><article><small>وضعیت پیگیری</small><b>{latestMessage&&latestMessage.sender_user_id!==userId?"نیازمند پاسخ متخصص":"در انتظار اقدام بعدی"}</b></article></div><p className="specialist-source-note">این نما وضعیت پیگیری و سوابق یادآوری موجود را نشان می‌دهد. زمان‌بندی خودکار یادآوری‌ها هنوز به سرویس زمان‌بندی متصل نشده و در این نسخه ادعای ارسال خودکار نداریم.</p></article>
   <article className="expert-panel"><h3><FileLock2 size={16}/> تصاویر و مستندات</h3><p className="specialist-locked-note">نمایش و دریافت فایل‌ها موقتاً غیرفعال است. مخزن فعلی اسناد کشاورز خصوصی است، اما سیاست Storage و جدول farm_documents هنوز فقط دسترسی مالک مزرعه را می‌دهند؛ تا تکمیل سیاست رضایت‌محور و آزمون signed URL، فایل‌ها برای متخصص باز نمی‌شوند.</p></article>
  </>}
  {tab==="secretary"&&<div className="specialist-secretary-summary" aria-live="polite">
   <article className="expert-panel"><div className="specialist-workflow-kicker">خلاصه ساختاریافته · بر پایه سوابق موجود</div><h3>موضوع و درخواست کشاورز</h3><b>{request.subject}</b><p>{request.problem_description}</p><div className="specialist-detail-metrics"><article><small>وضعیت پرونده</small><b>{statusLabel(request.status)}</b></article><article><small>فوریت ثبت‌شده</small><b>{request.priority==="urgent"?"بحرانی":request.priority==="high"?"بالا":request.priority==="low"?"کم":"عادی"}</b></article><article><small>زمان ثبت</small><b>{faDate(request.created_at)}</b></article><article><small>آخرین تغییر پرونده</small><b>{faDate(request.updated_at)}</b></article></div></article>
   <div className="specialist-detail-grid">
    <article className="expert-panel"><h3>اطلاعات مزرعه با رضایت کشاورز</h3><p className="specialist-source-note">منشأ: snapshot رضایت‌محور ثبت‌شده هنگام درخواست؛ داده‌های خارج از این محدوده در خلاصه وارد نمی‌شوند.</p>{sourceEntries.length?<dl className="specialist-source-list">{sourceEntries.map((item,i)=><div key={item.key+i}><dt>{item.key.replaceAll("_"," ")}</dt><dd>{item.value}</dd></div>)}</dl>:<p className="expert-muted">اطلاعات زمینه‌ایِ دارای رضایت در این درخواست ثبت نشده است.</p>}</article>
    <article className="expert-panel"><h3>آزمایش‌های ثبت‌شده</h3><div className="specialist-test-row"><b>خاک · {soilTests[0]?faDate(soilTests[0].sampled_at):"ثبت نشده"}</b>{soilTests[0]?<span>pH: {soilTests[0].ph??"—"} · EC: {soilTests[0].ec_ds_m??"—"} dS/m · بافت: {soilTests[0].soil_texture||"—"}</span>:<small>{soilAccess==="restricted"?"دسترسی به آزمایش خاک مجاز نیست.":"آزمایش خاکی در محدوده دسترسی ثبت نشده است."}</small>}</div><div className="specialist-test-row"><b>آب · {waterTests[0]?faDate(waterTests[0].sampled_at):"ثبت نشده"}</b>{waterTests[0]?<span>pH: {waterTests[0].ph??"—"} · EC: {waterTests[0].ec_ds_m??"—"} dS/m · SAR: {waterTests[0].sar??"—"}</span>:<small>{waterAccess==="restricted"?"دسترسی به آزمایش آب مجاز نیست.":"آزمایش آبی در محدوده دسترسی ثبت نشده است."}</small>}</div><p className="specialist-source-note">منشأ: نتایج آزمایش ثبت‌شده برای شناسه مزرعه متصل به پرونده.</p></article>
   </div>
   <div className="specialist-detail-grid">
    <article className="expert-panel"><h3>خلاصه دستیار پرونده</h3><p>{assistant?.assistant_summary||"خلاصه‌ای در جدول دستیار پرونده ثبت نشده است."}</p><small>وضعیت دستیار: {statusLabel(assistant?.assistant_status||"received")} · دریافت: {faDate(assistant?.received_at)}</small><div className="specialist-source-note">موارد نیازمند اطلاعات: {(assistant?.missing_information||[]).length?(assistant?.missing_information||[]).join("، "):"موردی ثبت نشده است."}</div></article>
    <article className="expert-panel"><h3><Sparkles size={16}/> پیام هوشمند SARINA درباره همین پرونده</h3><p className="specialist-source-note">فقط پیام‌هایی نمایش داده می‌شوند که از طریق سابقه اثرگذاری به همین مشاوره متصل باشند؛ این گزارش تحلیلی است و جایگزین گفت‌وگوی انسانی نمی‌شود.</p>{impactSignals.length?impactSignals.map(signal=><div className="specialist-note-row" key={signal.id}><b>{signal.title}</b><p>{signal.message}</p><small>اطمینان انتساب: {signal.attribution_confidence} · {faDate(signal.generated_at)}</small>{Object.keys(signal.evidence_summary||{}).length>0&&<pre>{JSON.stringify(signal.evidence_summary,null,2)}</pre>}<div className="expert-case-actions"><span className="specialist-source-note">وضعیت: {statusLabel(signal.signal_status)}</span>{signal.signal_status==="unread"&&<button type="button" className="expert-small-button" onClick={()=>void markImpactSignalSeen(signal)}>علامت‌گذاری به‌عنوان دیده‌شده</button>}<button type="button" className="expert-small-button accept" disabled={saving||!signal.impact_record_id||signal.signal_status==="actioned"} onClick={()=>void requestImpactAchievement(signal)}>درخواست ثبت دستاورد</button></div></div>):<p className="expert-muted">هنوز پیام تحلیلیِ متصل به این پرونده ثبت نشده است.</p>}</article>
    <article className="expert-panel"><h3>آخرین وضعیت مکالمه</h3>{latestMessage?<><p>{latestMessage.message_text||"پیام بدون متن"}</p><small>{latestMessage.sender_user_id===userId?"آخرین پیام از طرف متخصص":"آخرین پیام از طرف کشاورز"} · {faDate(latestMessage.created_at)}</small></>:<p className="expert-muted">هنوز پیامی در مکالمه این پرونده ثبت نشده است.</p>}</article>
   </div>
   <div className="specialist-detail-grid">
    <article className="expert-panel"><h3>یادداشت‌های تخصصی اخیر</h3>{notes.slice(0,3).map(n=><div className="specialist-note-row" key={n.id}><b>{({observation:"مشاهده",assessment:"ارزیابی",follow_up:"پیگیری",decision:"تصمیم"} as Record<string,string>)[n.note_type]||n.note_type}</b><p>{n.body}</p><small>{faDate(n.created_at)}</small></div>)}{notes.length===0&&<p className="expert-muted">یادداشت تخصصی ثبت نشده است.</p>}</article>
    <article className="expert-panel"><h3>گزارش‌های کارشناسی اخیر</h3>{reports.slice(0,2).map(r=><div className="specialist-note-row" key={r.id}><b>{faDate(r.created_at)}</b><p>{r.summary}</p>{r.recommendations&&<small>توصیه‌ها: {r.recommendations}</small>}</div>)}{reports.length===0&&<p className="expert-muted">گزارش نهایی ثبت نشده است.</p>}</article>
   </div>
   <p className="specialist-source-note"><ShieldCheck size={14}/> این خلاصه هنگام بارگذاری و تازه‌سازی از سوابق مجاز موجود ساخته می‌شود؛ جایگزین پرونده اصلی نیست و تشخیص یا توصیه علمی جدید تولید نمی‌کند. برای مشاهده آخرین تغییرات، از «تازه‌سازی جزئیات» استفاده کنید.</p>
  </div>}
  {tab==="pact"&&<PartnershipPactPanel requestId={requestId} canCreateOffer={canWork} canAccept={canWork} partyRole="expert"/>}
  {tab==="assistant"&&<div className="specialist-detail-grid">
   <article className="expert-panel"><h3><Sparkles size={16}/> خلاصه دستیار پرونده</h3><p className="specialist-source-note">منشأ مستقیم: فیلد assistant_summary از جدول expert_case_assistant_cases. این نمایش به‌تنهایی به معنی فراخوانی مدل زبانی در همین لحظه نیست.</p><p>{assistant?.assistant_summary||"خلاصه‌ای در پرونده ثبت نشده است."}</p><small>وضعیت: {statusLabel(assistant?.assistant_status||"received")} · دریافت اولیه: {faDate(assistant?.received_at)}</small><p className="specialist-source-note">کامل بودن اطلاعات: {assistant?.completeness_status==="appears_complete"?"اطلاعات اولیه ثبت شده؛ کامل بودن تخصصی تأیید نشده":assistant?.completeness_status==="missing_information"?"اطلاعات تکمیلی لازم است":"هنوز ارزیابی نشده"}</p></article>
   <article className="expert-panel"><h3>منشأ و محدودیت اطلاعات</h3><p>هر مقدار در بخش اطلاعات زمینه‌ای از snapshot رضایت‌محور درخواست آمده است. دستیار نباید داده مفقود را حدس بزند و متخصص باید شواهد را مستقلاً ارزیابی کند.</p><small>منشأ: expert_requests.consented_context_snapshot · آخرین بازبینی: {faDate(assistant?.reviewed_at)}</small></article>
  </div>}
  <div className="specialist-detail-footer"><button className="expert-link" type="button" onClick={()=>void refresh()}><RefreshCw size={14}/> تازه‌سازی جزئیات</button><span><ShieldCheck size={14}/> دسترسی بر اساس نقش، ارجاع پذیرفته‌شده و RLS کنترل می‌شود.</span></div>
 </section>;
}
