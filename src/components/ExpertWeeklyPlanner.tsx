import {useCallback,useEffect,useMemo,useState} from "react";
import {AlertCircle,CalendarDays,CalendarPlus,CheckCircle2,Clock3,RefreshCw,Sparkles,ChevronDown,ClipboardList} from "lucide-react";
import {supabase} from "../lib/supabase";
import ExpertCaseOperationsWorkspace from "./ExpertCaseOperationsWorkspace";
import ExpertRecommendationFollowUp from "./ExpertRecommendationFollowUp";

const db=supabase as any;
type Task={id:string;request_id:string|null;farm_id:string|null;task_type:string;title:string;description:string|null;priority:string;status:string;scheduled_start:string|null;scheduled_end:string|null;due_at:string|null;estimated_minutes:number;source_kind:string;source_id:string|null;completion_note:string|null};
type CaseRow={id:string;subject:string;farm_id:string|null;priority:string;status:string};
type Recommendation={id:string;request_id:string;farm_id:string;title:string;priority:string;status:string;due_on:string|null};
type FarmAction={action_id:string;farm_id:string;farm_name:string;plan_title:string;plan_priority:string;action_title:string;action_description:string|null;due_date:string|null;action_status:string;is_overdue:boolean};
type Hours={enabled:boolean;start:string;end:string};
const weekdays=[["6","شنبه"],["0","یکشنبه"],["1","دوشنبه"],["2","سه‌شنبه"],["3","چهارشنبه"],["4","پنجشنبه"],["5","جمعه"]] as const;
const todayKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const dayKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const taskLabels:Record<string,string>={farm_visit:"بازدید مزرعه",case_review:"بررسی پرونده",follow_up:"پیگیری",farmer_response:"پاسخ به کشاورز",report:"گزارش کارشناسی",contract_follow_up:"پیگیری قرارداد",administrative:"کار اداری"};
const priorityLabels:Record<string,string>={urgent:"فوری",high:"زیاد",normal:"عادی",low:"کم"};
const statusLabels:Record<string,string>={planned:"برنامه‌ریزی‌شده",in_progress:"در حال انجام",waiting:"منتظر پاسخ",overdue:"عقب‌افتاده",completed:"تکمیل‌شده",cancelled:"لغوشده"};
function weekDates(anchor:Date){const d=new Date(anchor);const offset=(d.getDay()+1)%7;d.setDate(d.getDate()-offset);return Array.from({length:7},(_,i)=>{const x=new Date(d);x.setDate(d.getDate()+i);return x;});}
export default function ExpertWeeklyPlanner({profileId,sarinaUserId,verified}:{profileId:string;sarinaUserId:string;verified:boolean}){
 const [tasks,setTasks]=useState<Task[]>([]),[cases,setCases]=useState<CaseRow[]>([]),[recommendations,setRecommendations]=useState<Recommendation[]>([]),[farmActions,setFarmActions]=useState<FarmAction[]>([]);
 const [hours,setHours]=useState<Record<string,Hours>>({}),[weekAnchor,setWeekAnchor]=useState(()=>new Date()),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [taskType,setTaskType]=useState("follow_up"),[requestId,setRequestId]=useState(""),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[priority,setPriority]=useState("normal"),[date,setDate]=useState(todayKey()),[start,setStart]=useState("09:00"),[duration,setDuration]=useState(45);
 const refresh=useCallback(async()=>{
  if(!supabase||!verified){setLoading(false);return;}setLoading(true);setNotice("");
  const [t,c,r,a,farms]=await Promise.all([
   db.from("expert_weekly_tasks").select("*").eq("expert_profile_id",profileId).neq("status","cancelled").order("scheduled_start",{ascending:true}).limit(400),
   db.from("expert_requests").select("id,subject,farm_id,priority,status").eq("assigned_expert_profile_id",profileId).in("status",["submitted","assigned","in_progress","waiting_user"]).order("created_at",{ascending:true}).limit(150),
   db.from("expert_recommendation_actions").select("id,request_id,farm_id,title,priority,status,due_on").eq("expert_profile_id",profileId).in("status",["approved","in_progress","needs_review"]).order("due_on",{ascending:true}).limit(300),
   db.from("expert_availability").select("working_hours").eq("expert_profile_id",profileId).maybeSingle(),
   db.from("expert_supervised_farm_dashboard").select("farm_id")
  ]);
  const authorizedFarmIds=Array.from(new Set([...(farms.data||[]).map((x:any)=>x.farm_id),...(c.data||[]).map((x:any)=>x.farm_id)].filter(Boolean)));
  const farmActionResult=authorizedFarmIds.length?await db.from("expert_farm_action_schedule").select("action_id,farm_id,farm_name,plan_title,plan_priority,action_title,action_description,due_date,action_status,is_overdue").in("farm_id",authorizedFarmIds).in("action_status",["planned","in_progress"]).order("due_date",{ascending:true}).limit(300):{data:[],error:null};
  const errors=[t.error,c.error,r.error,a.error,farms.error,farmActionResult.error].filter(Boolean);
  if(errors.length)setNotice("بخشی از اطلاعات برنامه دریافت نشد: "+errors.map((e:any)=>e.message).join("؛ "));
  setTasks((t.data||[]) as Task[]);setCases((c.data||[]) as CaseRow[]);setRecommendations((r.data||[]) as Recommendation[]);setFarmActions((farmActionResult.data||[]) as FarmAction[]);
  const raw=a.data?.working_hours||{};const next:Record<string,Hours>={};
  weekdays.forEach(([k])=>{const v=raw[k]||{};next[k]={enabled:!!v.enabled,start:v.start||"09:00",end:v.end||"17:00"};});
  setHours(next);setLoading(false);
 },[profileId,verified]);
 useEffect(()=>{void refresh();},[refresh]);
 const dates=useMemo(()=>weekDates(weekAnchor),[weekAnchor]);
 const configured=Object.values(hours).some(x=>x.enabled);
 const weekTasks=useMemo(()=>tasks.filter(t=>t.scheduled_start&&dates.some(d=>dayKey(d)===dayKey(new Date(t.scheduled_start!)))),[tasks,dates]);
 const overdue=useMemo(()=>tasks.filter(t=>t.status!=="completed"&&t.status!=="cancelled"&&((t.due_at&&new Date(t.due_at)<new Date())||(!t.due_at&&t.scheduled_start&&new Date(t.scheduled_start)<new Date()))),[tasks]);
 const openSources=useMemo(()=>[
  ...cases.filter(c=>!tasks.some(t=>t.source_kind==="expert_request"&&t.source_id===c.id)).map(c=>({kind:"expert_request",id:c.id,request_id:c.id,farm_id:c.farm_id,title:"بررسی پرونده: "+c.subject,priority:c.priority==="urgent"?"urgent":c.priority==="high"?"high":"normal",due:null,type:"case_review"})),
  ...recommendations.filter(r=>!tasks.some(t=>t.source_kind==="recommendation"&&t.source_id===r.id)).map(r=>({kind:"recommendation",id:r.id,request_id:r.request_id,farm_id:r.farm_id,title:"پیگیری توصیه: "+r.title,priority:r.due_on&&r.due_on<todayKey()?"urgent":r.priority,due:r.due_on,type:"follow_up"})),
  ...farmActions.filter(a=>!tasks.some(t=>t.source_kind==="system"&&t.source_id===a.action_id)).map(a=>({kind:"system",id:a.action_id,request_id:null,farm_id:a.farm_id,title:(a.is_overdue?"پیگیری عقب‌افتاده: ":"اقدام مزرعه: ")+a.action_title,priority:a.is_overdue?"urgent":a.plan_priority,due:a.due_date,type:"follow_up"}))
 ].sort((a,b)=>({urgent:0,high:1,normal:2,low:3}[a.priority]??2)-({urgent:0,high:1,normal:2,low:3}[b.priority]??2)||(a.due||"9999").localeCompare(b.due||"9999")),[cases,recommendations,farmActions,tasks]);
 function nextSlot(cursor:Date,minutes:number,occupied:Task[]){const candidate=new Date(cursor);for(let i=0;i<35;i++){const key=String(candidate.getDay());const h=hours[key];if(h?.enabled){const [sh,sm]=h.start.split(":").map(Number),[eh,em]=h.end.split(":").map(Number);const dayStart=new Date(candidate);dayStart.setHours(sh,sm,0,0);const dayEnd=new Date(candidate);dayEnd.setHours(eh,em,0,0);let slot=new Date(Math.max(candidate.getTime(),dayStart.getTime()));const same=occupied.filter(x=>x.scheduled_start&&dayKey(new Date(x.scheduled_start))===dayKey(slot));for(const item of same){const end=item.scheduled_end?new Date(item.scheduled_end):new Date(new Date(item.scheduled_start!).getTime()+item.estimated_minutes*60000);if(slot<end)slot=end;}const finish=new Date(slot.getTime()+minutes*60000);if(finish<=dayEnd)return {start:slot,end:finish};}candidate.setDate(candidate.getDate()+1);candidate.setHours(0,0,0,0);}return null;}
 async function autoPlan(){if(!configured){setNotice("ابتدا روزها و ساعات کاری فعال خود را مشخص و ذخیره کنید.");return;}if(!openSources.length){setNotice("در حال حاضر کار جدیدی برای زمان‌بندی خودکار شناسایی نشد.");return;}setBusy(true);setNotice("");let cursor=new Date();cursor.setHours(0,0,0,0);const inserts:any[]=[];const occupied=[...tasks];for(const s of openSources){const slot=nextSlot(cursor,45,occupied);if(!slot)break;const startIso=slot.start.toISOString();const due=s.due?new Date(s.due+"T17:00:00").toISOString():null;inserts.push({expert_profile_id:profileId,request_id:s.request_id,farm_id:s.farm_id,task_type:s.type,title:s.title,priority:s.priority,status:"planned",scheduled_start:startIso,scheduled_end:slot.end.toISOString(),due_at:due,estimated_minutes:45,source_kind:s.kind,source_id:s.id,created_by_user_id:sarinaUserId});occupied.push({scheduled_start:startIso,scheduled_end:slot.end.toISOString(),estimated_minutes:45} as Task);cursor=new Date(slot.end);}
  if(inserts.length){const {error}=await db.from("expert_weekly_tasks").insert(inserts);if(error)setNotice("تنظیم برنامه انجام نشد: "+error.message);else setNotice(inserts.length+" وظیفه براساس روزها و ساعات کاری شما زمان‌بندی شد.");}else setNotice("در بازه قابل برنامه‌ریزی، زمان کاری خالی پیدا نشد.");setBusy(false);await refresh();}
 async function addTask(e:React.FormEvent){e.preventDefault();if(!supabase||!title.trim())return;const h=hours[String(new Date(date+"T12:00:00").getDay())];if(!h?.enabled){setNotice("این روز در تقویم کاری شما فعال نیست. روز دیگری انتخاب کنید یا ابتدا ساعات کاری را تنظیم کنید.");return;}const begin=new Date(date+"T"+start+":00");const end=new Date(begin.getTime()+duration*60000);const close=new Date(date+"T"+h.end+":00");if(begin<new Date(date+"T"+h.start+":00")||end>close){setNotice("زمان انتخاب‌شده خارج از ساعات کاری این روز است.");return;}setBusy(true);const c=cases.find(x=>x.id===requestId);const {error}=await db.from("expert_weekly_tasks").insert({expert_profile_id:profileId,request_id:requestId||null,farm_id:c?.farm_id||null,task_type:taskType,title:title.trim(),description:description.trim()||null,priority,status:"planned",scheduled_start:begin.toISOString(),scheduled_end:end.toISOString(),due_at:end.toISOString(),estimated_minutes:duration,source_kind:"manual",created_by_user_id:sarinaUserId});setBusy(false);if(error){setNotice("ثبت وظیفه انجام نشد: "+error.message);return;}setTitle("");setDescription("");setRequestId("");setNotice("وظیفه به برنامه هفتگی اضافه شد.");await refresh();}
 async function updateStatus(t:Task,status:string){setBusy(true);const {error}=await db.from("expert_weekly_tasks").update({status,completed_at:status==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",t.id).eq("expert_profile_id",profileId);setBusy(false);if(error){setNotice("به‌روزرسانی وضعیت انجام نشد: "+error.message);return;}setNotice(status==="completed"?"وظیفه تکمیل شد؛ نتیجه و مستندات باید در پرونده مزرعه ثبت شوند.":"وضعیت وظیفه به‌روزرسانی شد.");await refresh();}
 async function rescheduleTask(t:Task){if(!configured){setNotice("ابتدا تقویم کاری خود را تنظیم کنید.");return;}const slot=nextSlot(new Date(),t.estimated_minutes,tasks.filter(x=>x.id!==t.id));if(!slot){setNotice("در ۳۵ روز آینده زمان کاری آزادی پیدا نشد.");return;}setBusy(true);const {error}=await db.from("expert_weekly_tasks").update({status:"planned",scheduled_start:slot.start.toISOString(),scheduled_end:slot.end.toISOString(),due_at:slot.end.toISOString(),updated_at:new Date().toISOString()}).eq("id",t.id).eq("expert_profile_id",profileId);setBusy(false);if(error){setNotice("انتقال وظیفه انجام نشد: "+error.message);return;}setNotice("وظیفه به نزدیک‌ترین زمان آزاد روز کاری منتقل شد.");await refresh();}
 async function saveHours(e:React.FormEvent){e.preventDefault();setBusy(true);const value:any={};Object.entries(hours).forEach(([k,v])=>value[k]=v);const {error}=await db.from("expert_availability").upsert({expert_profile_id:profileId,working_hours:value,updated_at:new Date().toISOString()},{onConflict:"expert_profile_id"});setBusy(false);if(error){setNotice("ذخیره تقویم کاری انجام نشد: "+error.message);return;}setNotice("روزها و ساعات کاری ذخیره شد؛ برنامه‌ریز از این پس فقط همین بازه‌ها را پیشنهاد می‌دهد.");await refresh();}
 if(!verified)return <section className="expert-panel">برنامه‌ریز پس از تأیید صلاحیت متخصص فعال می‌شود.</section>;
 return <section className="expert-operations" dir="rtl">
  <div className="expert-section-title"><span>منشی هوشمند متخصص</span><h2>برنامه هفتگی و کارتابل اجرایی</h2><p>منشی پرونده‌ها، توصیه‌ها و موعدها را جمع‌آوری می‌کند و بر اساس تقویم کاری شما برنامه پیشنهادی می‌چیند. تصمیم کارشناسی و تأیید نهایی همیشه با شماست.</p></div>
  {notice&&<div className="expert-alert" role="status">{notice}</div>}
  <section className="expert-panel" style={{marginBottom:16}}>
   <div className="expert-operations-toolbar"><div><b><Sparkles size={16}/> جمع‌بندی منشی</b><small>{openSources.length.toLocaleString("fa-IR")} مورد هنوز وارد برنامه نشده · {overdue.length.toLocaleString("fa-IR")} وظیفه عقب‌افتاده · {cases.length.toLocaleString("fa-IR")} پرونده فعال</small></div><button className="expert-link" onClick={()=>void refresh()}><RefreshCw size={15}/> تازه‌سازی</button></div>
   <p className="expert-muted">{!configured?"برای چیدمان خودکار، ابتدا روزها و ساعات کاری فعال را در تنظیمات تقویم مشخص کنید.":openSources.length? "موارد جدید شناسایی شده‌اند. منشی آن‌ها را در نزدیک‌ترین زمان آزاد روزهای کاری شما می‌چیند.":"همه موارد شناسایی‌شده در برنامه قرار دارند؛ وضعیت و موعدها همچنان پایش می‌شوند."}</p>
   <button className="expert-primary" disabled={busy||!configured||!openSources.length} onClick={()=>void autoPlan()}><Sparkles size={16}/> تنظیم برنامه پیشنهادی منشی</button>
  </section>
  <section className="expert-panel" style={{marginBottom:16}}>
   <h3><CalendarDays size={18}/> تقویم کاری متخصص</h3>
   <form onSubmit={saveHours}>
    <div className="expert-form-grid">{weekdays.map(([k,label])=><div key={k} className="expert-panel" style={{padding:10,margin:0}}><label style={{display:"flex",gap:8,alignItems:"center"}}><input type="checkbox" checked={!!hours[k]?.enabled} onChange={e=>setHours(old=>({...old,[k]:{...(old[k]||{start:"09:00",end:"17:00"}),enabled:e.target.checked}}))}/><b>{label}</b></label><div style={{display:"flex",gap:6,marginTop:8}}><input aria-label={"شروع "+label} type="time" value={hours[k]?.start||"09:00"} onChange={e=>setHours(old=>({...old,[k]:{...(old[k]||{enabled:false,end:"17:00"}),start:e.target.value}}))}/><input aria-label={"پایان "+label} type="time" value={hours[k]?.end||"17:00"} onChange={e=>setHours(old=>({...old,[k]:{...(old[k]||{enabled:false,start:"09:00"}),end:e.target.value}}))}/></div></div>)}</div>
    <button className="expert-primary" disabled={busy}>ذخیره روزها و ساعات کاری</button>
   </form>
  </section>
  <section className="expert-panel" style={{marginBottom:16}}>
   <h3><CalendarPlus size={18}/> افزودن وظیفه به برنامه</h3>
   <form className="expert-form-grid" onSubmit={addTask}>
    <label>نوع وظیفه<select value={taskType} onChange={e=>setTaskType(e.target.value)}>{Object.entries(taskLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label>پرونده یا مزرعه مرتبط<select value={requestId} onChange={e=>setRequestId(e.target.value)}><option value="">بدون اتصال به پرونده</option>{cases.map(c=><option key={c.id} value={c.id}>{c.subject}</option>)}</select></label>
    <label className="expert-wide">عنوان وظیفه<input required minLength={3} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثلاً بازدید و بررسی مسیر زهکشی"/></label>
    <label className="expert-wide">شرح یا یادداشت<textarea rows={2} maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="شرح مختصر کار؛ گزارش و شواهد نهایی در پرونده مزرعه ثبت می‌شود."/></label>
    <label>روز انجام<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label>
    <label>ساعت شروع<input type="time" value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label>مدت (دقیقه)<input type="number" min="5" max="1440" step="5" value={duration} onChange={e=>setDuration(Number(e.target.value))}/></label>
    <label>اولویت<select value={priority} onChange={e=>setPriority(e.target.value)}>{Object.entries(priorityLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <button className="expert-primary" disabled={busy||!title.trim()}>ثبت وظیفه</button>
   </form>
  </section>
  <section className="expert-panel" style={{marginBottom:16}}>
   <div className="expert-operations-toolbar"><div><h3>نمای هفتگی</h3><small>{dates[0].toLocaleDateString("fa-IR")} تا {dates[6].toLocaleDateString("fa-IR")}</small></div><div style={{display:"flex",gap:6}}><button type="button" className="expert-link" onClick={()=>setWeekAnchor(d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()-7))}>هفته قبل</button><button type="button" className="expert-link" onClick={()=>setWeekAnchor(new Date())}>این هفته</button><button type="button" className="expert-link" onClick={()=>setWeekAnchor(d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+7))}>هفته بعد</button></div></div>
   {loading?<div className="expert-empty">در حال دریافت برنامه…</div>:dates.map(d=>{const list=weekTasks.filter(t=>dayKey(new Date(t.scheduled_start!))===dayKey(d));return <div key={dayKey(d)} style={{padding:"12px 0",borderBottom:"1px solid var(--expert-border,#e5ebe5)"}}><b>{["یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه"][d.getDay()]} · {d.toLocaleDateString("fa-IR")}</b>{list.length?list.sort((a,b)=>a.scheduled_start!.localeCompare(b.scheduled_start!)).map(t=><article key={t.id} className="specialist-action-row" style={{marginTop:8}}><span className={"specialist-action-state "+(t.status==="completed"?"done":t.priority==="urgent"?"late":"planned")}>{t.status==="completed"?<CheckCircle2 size={16}/>:<Clock3 size={16}/>}</span><div className="specialist-action-copy"><strong>{t.title}</strong><small>{taskLabels[t.task_type]||t.task_type} · {priorityLabels[t.priority]||t.priority} · {t.estimated_minutes} دقیقه</small>{t.description&&<p>{t.description}</p>}</div><div className="specialist-action-meta"><span>{new Date(t.scheduled_start!).toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"})}</span><small>{statusLabels[t.status]||t.status}</small>{t.status!=="completed"&&<button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"completed")}>ثبت انجام</button>}</div></article>):<small className="expert-muted">وظیفه‌ای زمان‌بندی نشده است.</small>}</div>})}
  </section>
  <section className="expert-panel" style={{marginBottom:16}}>
   <h3><AlertCircle size={18}/> کارهای عقب‌افتاده</h3>
   {overdue.length?overdue.map(t=><article key={t.id} className="specialist-action-row"><span className="specialist-action-state late"><AlertCircle size={16}/></span><div className="specialist-action-copy"><strong>{t.title}</strong><small>{t.due_at?new Date(t.due_at).toLocaleDateString("fa-IR"):"موعد گذشته"}</small></div><button className="expert-link" disabled={busy} onClick={()=>void rescheduleTask(t)}>انتقال به روز کاری بعدی</button></article>):<div className="expert-empty">کار عقب‌افتاده‌ای ثبت نشده است.</div>}
  </section>
  <details className="expert-panel" style={{marginBottom:16}}>
   <summary style={{cursor:"pointer",fontWeight:700,display:"flex",alignItems:"center",gap:8}}><ChevronDown size={17}/> مدیریت پرونده‌ها، پیگیری تخصصی، حضور و جانشینی</summary>
   <div style={{paddingTop:14}}><ExpertCaseOperationsWorkspace profileId={profileId} verified={verified}/><ExpertRecommendationFollowUp profileId={profileId} sarinaUserId={sarinaUserId} verified={verified}/></div>
  </details>
  <p className="expert-muted"><ClipboardList size={15}/> برنامه هفتگی محل زمان‌بندی است؛ نتیجه بازدید، تصاویر، اندازه‌گیری‌ها و گزارش کارشناسی فقط در پرونده واحد همان مزرعه ذخیره می‌شود. منشی پیشنهاد می‌دهد و متخصص تصمیم نهایی را می‌گیرد.</p>
 </section>;
}
