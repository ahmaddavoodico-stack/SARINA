import {useCallback,useEffect,useMemo,useState} from "react";
import {AlertCircle,CalendarDays,CalendarPlus,CheckCircle2,Clock3,RefreshCw,Sparkles,ChevronDown,ClipboardList} from "lucide-react";
import {supabase} from "../lib/supabase";
import ExpertRecommendationFollowUp from "./ExpertRecommendationFollowUp";
import ExpertAvailabilityWorkspace from "./ExpertAvailabilityWorkspace";

const db=supabase as any;
type Task={id:string;request_id:string|null;farm_id:string|null;task_type:string;title:string;description:string|null;priority:string;status:string;scheduled_start:string|null;scheduled_end:string|null;due_at:string|null;estimated_minutes:number;source_kind:string;source_id:string|null;completion_note:string|null;original_due_at?:string|null;rescheduled_at?:string|null};
type CaseRow={id:string;subject:string;farm_id:string|null;priority:string;status:string};
type Recommendation={id:string;request_id:string;farm_id:string;title:string;priority:string;status:string;due_on:string|null};
type FarmAction={action_id:string;farm_id:string;farm_name:string;plan_title:string;plan_priority:string;action_title:string;action_description:string|null;due_date:string|null;action_status:string;is_overdue:boolean};
type FarmOption={farm_id:string;farm_name:string};
type Hours={enabled:boolean;start:string;end:string};
const weekdays=[["6","شنبه"],["0","یکشنبه"],["1","دوشنبه"],["2","سه‌شنبه"],["3","چهارشنبه"],["4","پنجشنبه"],["5","جمعه"]] as const;
const todayKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const dayKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const taskLabels:Record<string,string>={farm_visit:"بازدید مزرعه",case_review:"بررسی پرونده",follow_up:"پیگیری",farmer_response:"پاسخ به کشاورز",report:"گزارش کارشناسی",contract_follow_up:"پیگیری قرارداد",administrative:"کار اداری"};
const priorityLabels:Record<string,string>={urgent:"فوری",high:"زیاد",normal:"عادی",low:"کم"};
const statusLabels:Record<string,string>={planned:"برنامه‌ریزی‌شده",in_progress:"در حال انجام",waiting:"منتظر پاسخ",overdue:"عقب‌افتاده",completed:"تکمیل‌شده",cancelled:"لغوشده",offered:"پیشنهاد همکاری",pending:"در انتظار پاسخ",accepted:"پذیرفته‌شده"};
function weekDates(anchor:Date){const d=new Date(anchor);const offset=(d.getDay()+1)%7;d.setDate(d.getDate()-offset);return Array.from({length:7},(_,i)=>{const x=new Date(d);x.setDate(d.getDate()+i);return x;});}
export default function ExpertWeeklyPlanner({profileId,sarinaUserId,verified,assignments=[],onOpenCase}:{profileId:string;sarinaUserId:string;verified:boolean;assignments?:any[];onOpenCase?:(assignment:any)=>void}){
 const [tasks,setTasks]=useState<Task[]>([]),[cases,setCases]=useState<CaseRow[]>([]),[recommendations,setRecommendations]=useState<Recommendation[]>([]),[farmActions,setFarmActions]=useState<FarmAction[]>([]),[supervisedFarms,setSupervisedFarms]=useState<FarmOption[]>([]),[sourceTaskKeys,setSourceTaskKeys]=useState<Set<string>>(()=>new Set());
 const activeAssignments=assignments.filter(a=>!["declined","cancelled","completed"].includes(a.assignment_status)&&!["resolved","closed","cancelled","completed"].includes(a.expert_requests?.status||""));
 const urgentAssignments=activeAssignments.filter(a=>a.expert_requests?.priority==="urgent");
 const offeredAssignments=activeAssignments.filter(a=>["offered","pending"].includes(a.assignment_status));
 const [hours,setHours]=useState<Record<string,Hours>>({}),[weekAnchor,setWeekAnchor]=useState(()=>new Date()),[selectedDayKey,setSelectedDayKey]=useState(()=>dayKey(new Date())),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [taskType,setTaskType]=useState("follow_up"),[requestId,setRequestId]=useState(""),[selectedFarmId,setSelectedFarmId]=useState(""),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[priority,setPriority]=useState("normal"),[date,setDate]=useState(todayKey()),[start,setStart]=useState("09:00"),[duration,setDuration]=useState(45);
 const refresh=useCallback(async()=>{
  if(!supabase||!verified){setLoading(false);return;}setLoading(true);setNotice("");
  const [t,c,r,a,farms,sourceTasks]=await Promise.all([
   db.from("expert_weekly_tasks").select("*").eq("expert_profile_id",profileId).order("scheduled_start",{ascending:true}).limit(400),
   db.from("expert_requests").select("id,subject,farm_id,priority,status").eq("assigned_expert_profile_id",profileId).in("status",["submitted","assigned","in_progress"]).order("created_at",{ascending:true}).limit(150),
   db.from("expert_recommendation_actions").select("id,request_id,farm_id,title,priority,status,due_on").eq("expert_profile_id",profileId).in("status",["approved","in_progress","needs_review"]).order("due_on",{ascending:true}).limit(300),
   db.from("expert_availability").select("working_hours").eq("expert_profile_id",profileId).maybeSingle(),
   db.from("expert_supervised_farm_dashboard").select("farm_id,farm_name"),
   db.from("expert_weekly_tasks").select("source_kind,source_id").eq("expert_profile_id",profileId).in("source_kind",["expert_request","recommendation","system"]).not("source_id","is",null).neq("status","cancelled").limit(1000)
  ]);
  const authorizedFarmIds=Array.from(new Set([...(farms.data||[]).map((x:any)=>x.farm_id),...(c.data||[]).map((x:any)=>x.farm_id)].filter(Boolean)));
  const farmActionResult=authorizedFarmIds.length?await db.from("expert_farm_action_schedule").select("action_id,farm_id,farm_name,plan_title,plan_priority,action_title,action_description,due_date,action_status,is_overdue").in("farm_id",authorizedFarmIds).in("action_status",["planned","in_progress"]).order("due_date",{ascending:true}).limit(300):{data:[],error:null};
  const errors=[t.error,c.error,r.error,a.error,farms.error,sourceTasks.error,farmActionResult.error].filter(Boolean);
  if(errors.length)setNotice("بخشی از اطلاعات برنامه دریافت نشد: "+errors.map((e:any)=>e.message).join("؛ "));
  setTasks((t.data||[]) as Task[]);setSourceTaskKeys(new Set((sourceTasks.data||[]).map((x:any)=>String(x.source_kind)+":"+String(x.source_id))));setCases((c.data||[]) as CaseRow[]);setRecommendations((r.data||[]) as Recommendation[]);setFarmActions((farmActionResult.data||[]) as FarmAction[]);setSupervisedFarms((farms.data||[]) as FarmOption[]);
  const raw=a.data?.working_hours||{};const next:Record<string,Hours>={};
  weekdays.forEach(([k])=>{const v=raw[k]||{};next[k]={enabled:!!v.enabled,start:v.start||"09:00",end:v.end||"17:00"};});
  setHours(next);setLoading(false);
 },[profileId,verified]);
 useEffect(()=>{void refresh();},[refresh]);
 const dates=useMemo(()=>weekDates(weekAnchor),[weekAnchor]);
 const activeDay=dates.find(d=>dayKey(d)===selectedDayKey)||dates[0];
 useEffect(()=>{if(!dates.some(d=>dayKey(d)===selectedDayKey)){setSelectedDayKey(dayKey(dates[0]));setDate(dayKey(dates[0]));}},[dates,selectedDayKey]);
 const activeDayKey=String(activeDay.getDay());
 const activeHours=hours[activeDayKey]||{enabled:false,start:"09:00",end:"17:00"};
 const activeDayTasks=tasks.filter(t=>t.scheduled_start&&dayKey(new Date(t.scheduled_start))===dayKey(activeDay));
 const configured=Object.values(hours).some(x=>x.enabled);
 const weekTasks=useMemo(()=>tasks.filter(t=>t.scheduled_start&&dates.some(d=>dayKey(d)===dayKey(new Date(t.scheduled_start!)))),[tasks,dates]);
 const overdue=useMemo(()=>{const now=new Date();return tasks.filter(t=>t.status!=="completed"&&t.status!=="cancelled"&&t.status!=="waiting"&&((t.scheduled_start&&new Date(t.scheduled_start)<now&&(!t.due_at||new Date(t.due_at)<now))||(!t.scheduled_start&&!!t.due_at&&new Date(t.due_at)<now)));},[tasks]);
 const openSources=useMemo(()=>[
  ...cases.filter(c=>!["completed","cancelled","resolved","closed","withdrawn","rejected","archived"].includes(String(c.status||"").toLowerCase())&&!sourceTaskKeys.has("expert_request:"+c.id)).map(c=>({kind:"expert_request",id:c.id,request_id:c.id,farm_id:c.farm_id,title:"بررسی پرونده: "+c.subject,priority:c.priority==="urgent"?"urgent":c.priority==="high"?"high":"normal",due:null,type:"case_review"})),
  ...recommendations.filter(r=>!["completed","cancelled","rejected","expired","archived"].includes(String(r.status||"").toLowerCase())&&!sourceTaskKeys.has("recommendation:"+r.id)).map(r=>({kind:"recommendation",id:r.id,request_id:r.request_id,farm_id:r.farm_id,title:"پیگیری توصیه: "+r.title,priority:r.due_on&&r.due_on<todayKey()?"urgent":r.priority,due:r.due_on,type:"follow_up"})),
  ...farmActions.filter(a=>!sourceTaskKeys.has("system:"+a.action_id)).map(a=>({kind:"system",id:a.action_id,request_id:null,farm_id:a.farm_id,title:(a.is_overdue?"پیگیری عقب‌افتاده: ":"اقدام مزرعه: ")+a.action_title,priority:a.is_overdue?"urgent":a.plan_priority,due:a.due_date,type:"follow_up"}))
 ].sort((a,b)=>({urgent:0,high:1,normal:2,low:3}[a.priority]??2)-({urgent:0,high:1,normal:2,low:3}[b.priority]??2)||(a.due||"9999").localeCompare(b.due||"9999")),[cases,recommendations,farmActions,sourceTaskKeys]);
 const secretaryQueue=useMemo(()=>{
  const lateIds=new Set(overdue.map(t=>t.id));
  const rows=[
   ...overdue.map(t=>({key:"late-"+t.id,rank:0,title:t.title,detail:t.due_at?"موعد گذشته: "+new Date(t.due_at).toLocaleDateString("fa-IR"):"عقب‌افتاده؛ موعد مشخص نیست"})),
   ...openSources.map(x=>({key:x.kind+"-"+x.id,rank:({urgent:0,high:1,normal:2,low:3}[x.priority]??2),title:x.title.replace(/^(بررسی پرونده: |پیگیری توصیه: |پیگیری عقب‌افتاده: |اقدام مزرعه: )/,""),detail:x.due?"مهلت: "+new Date(x.due+"T12:00:00").toLocaleDateString("fa-IR"):"بدون مهلت ثبت‌شده"})),
   ...weekTasks.filter(t=>!["completed","cancelled","waiting"].includes(t.status)&&!lateIds.has(t.id)).map(t=>({key:"planned-"+t.id,rank:({urgent:0,high:1,normal:2,low:3}[t.priority]??2),title:t.title,detail:(t.status==="in_progress"?"در حال اجرا · ":"زمان‌بندی‌شده · ")+(t.scheduled_start?new Date(t.scheduled_start).toLocaleString("fa-IR",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"زمان ثبت نشده")}))
  ];
  const seen=new Set<string>();
  return rows.filter(item=>{const key=item.title.replace(/\s+/g," ").trim().toLocaleLowerCase();if(!key||seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>a.rank-b.rank).slice(0,4);
 },[overdue,openSources,weekTasks]);
 const secretaryLead=overdue.length?overdue.length.toLocaleString("fa-IR")+" کار عقب‌افتاده نیازمند تعیین تکلیف است.":openSources.length?openSources.length.toLocaleString("fa-IR")+" اقدام جدید از پرونده‌ها و برنامه‌های مزرعه آماده بررسی است.":weekTasks.some(t=>!["completed","cancelled","waiting"].includes(t.status))?"وظایف برنامه‌ریزی‌شده هفته در حال پیگیری هستند.":"کار زمان‌بندی‌نشده یا عقب‌افتاده‌ای شناسایی نشده است.";
 function nextSlot(cursor:Date,minutes:number,occupied:Task[]){const candidate=new Date(cursor);for(let i=0;i<35;i++){const key=String(candidate.getDay());const h=hours[key];if(h?.enabled){const [sh,sm]=h.start.split(":").map(Number),[eh,em]=h.end.split(":").map(Number);const dayStart=new Date(candidate);dayStart.setHours(sh,sm,0,0);const dayEnd=new Date(candidate);dayEnd.setHours(eh,em,0,0);let slot=new Date(Math.max(candidate.getTime(),dayStart.getTime()));const same=occupied.filter(x=>!["completed","cancelled","waiting"].includes(x.status)&&x.scheduled_start&&dayKey(new Date(x.scheduled_start))===dayKey(slot));for(const item of same){const end=item.scheduled_end?new Date(item.scheduled_end):new Date(new Date(item.scheduled_start!).getTime()+item.estimated_minutes*60000);if(slot<end)slot=end;}const finish=new Date(slot.getTime()+minutes*60000);if(finish<=dayEnd)return {start:slot,end:finish};}candidate.setDate(candidate.getDate()+1);candidate.setHours(0,0,0,0);}return null;}
 async function autoPlan(){if(busy)return;if(!configured){setNotice("ابتدا روزها و ساعات کاری فعال خود را مشخص و ذخیره کنید.");return;}if(!openSources.length&&!overdue.length){setNotice("در حال حاضر کار جدید یا عقب‌افتاده‌ای برای زمان‌بندی شناسایی نشد.");return;}const approved=window.confirm("منشی برای شما "+openSources.length+" وظیفه جدید و "+overdue.length+" وظیفه عقب‌افتاده را شناسایی کرده است. با توجه به ساعات کاری ثبت‌شده، آن‌ها در برنامه هفتگی زمان‌بندی شوند؟\n\nتا پیش از تأیید شما هیچ تغییری در برنامه ثبت نمی‌شود.");if(!approved)return;setBusy(true);setNotice("");let cursor=new Date();const occupied=[...tasks];let moved=0;const lateTasks=[...overdue].sort((a,b)=>({urgent:0,high:1,normal:2,low:3}[a.priority]??2)-({urgent:0,high:1,normal:2,low:3}[b.priority]??2));for(const t of lateTasks){const slot=nextSlot(cursor,t.estimated_minutes,occupied.filter(x=>x.id!==t.id));if(!slot)break;const now=new Date().toISOString();const payload={status:"planned",scheduled_start:slot.start.toISOString(),scheduled_end:slot.end.toISOString(),due_at:slot.end.toISOString(),original_due_at:t.original_due_at||t.due_at,rescheduled_at:now,updated_at:now};const {error}=await db.from("expert_weekly_tasks").update(payload).eq("id",t.id).eq("expert_profile_id",profileId);if(error){setNotice("انتقال یک وظیفه عقب‌افتاده انجام نشد: "+error.message);continue;}moved++;const index=occupied.findIndex(x=>x.id===t.id);if(index>=0)occupied[index]={...t,...payload};cursor=slot.end;}const inserts:any[]=[];for(const s of openSources){const slot=nextSlot(cursor,45,occupied);if(!slot)break;const startIso=slot.start.toISOString();const originalDue=s.due?new Date(s.due+"T17:00:00").toISOString():null;const isLate=!!originalDue&&new Date(originalDue)<new Date();inserts.push({expert_profile_id:profileId,request_id:s.request_id,farm_id:s.farm_id,task_type:s.type,title:s.title,priority:s.priority,status:"planned",scheduled_start:startIso,scheduled_end:slot.end.toISOString(),due_at:isLate?slot.end.toISOString():originalDue,original_due_at:isLate?originalDue:null,rescheduled_at:isLate?new Date().toISOString():null,estimated_minutes:45,source_kind:s.kind,source_id:s.id,created_by_user_id:sarinaUserId});occupied.push({scheduled_start:startIso,scheduled_end:slot.end.toISOString(),estimated_minutes:45} as Task);cursor=new Date(slot.end);}let insertError:string|null=null;if(inserts.length){const freshSources=await db.from("expert_weekly_tasks").select("source_kind,source_id").eq("expert_profile_id",profileId).in("source_kind",["expert_request","recommendation","system"]).not("source_id","is",null).neq("status","cancelled").limit(1000);if(freshSources.error){insertError=freshSources.error.message;}else{const existing=new Set((freshSources.data||[]).map((x:any)=>String(x.source_kind)+":"+String(x.source_id)));const uniqueInserts=inserts.filter(x=>!existing.has(String(x.source_kind)+":"+String(x.source_id)));if(uniqueInserts.length){const {error}=await db.from("expert_weekly_tasks").insert(uniqueInserts);if(error)insertError=error.message;else setSourceTaskKeys(current=>new Set([...current,...uniqueInserts.map(x=>String(x.source_kind)+":"+String(x.source_id))]));}if(uniqueInserts.length<inserts.length)setNotice("وظایفی که قبلاً برای این منبع ثبت شده بودند دوباره ایجاد نشدند.");}}setBusy(false);setNotice([moved?moved+" وظیفه عقب‌افتاده به روز کاری بعد منتقل شد": "",inserts.length?inserts.length+" وظیفه جدید زمان‌بندی شد":"",insertError?"خطا در ثبت وظایف جدید: "+insertError:""].filter(Boolean).join("؛ ")||"زمان آزاد مناسبی برای انتقال وظایف پیدا نشد.");await refresh();}
 async function addTask(e:React.FormEvent){e.preventDefault();if(!supabase||!title.trim())return;const h=hours[String(new Date(date+"T12:00:00").getDay())];if(!h?.enabled){setNotice("این روز در تقویم کاری شما فعال نیست. روز دیگری انتخاب کنید یا ابتدا ساعات کاری را تنظیم کنید.");return;}const begin=new Date(date+"T"+start+":00");const end=new Date(begin.getTime()+duration*60000);const close=new Date(date+"T"+h.end+":00");if(begin<new Date(date+"T"+h.start+":00")||end>close){setNotice("زمان انتخاب‌شده خارج از ساعات کاری این روز است.");return;}const conflict=tasks.some(t=>!["completed","cancelled","waiting"].includes(t.status)&&t.scheduled_start&&t.scheduled_end&&begin<new Date(t.scheduled_end)&&end>new Date(t.scheduled_start));if(conflict){setNotice("این بازه با وظیفه دیگری تداخل دارد؛ زمان دیگری انتخاب کنید.");return;}setBusy(true);const c=cases.find(x=>x.id===requestId);const {error}=await db.from("expert_weekly_tasks").insert({expert_profile_id:profileId,request_id:requestId||null,farm_id:selectedFarmId||c?.farm_id||null,task_type:taskType,title:title.trim(),description:description.trim()||null,priority,status:"planned",scheduled_start:begin.toISOString(),scheduled_end:end.toISOString(),due_at:end.toISOString(),estimated_minutes:duration,source_kind:"manual",created_by_user_id:sarinaUserId});setBusy(false);if(error){setNotice("ثبت وظیفه انجام نشد: "+error.message);return;}setTitle("");setDescription("");setRequestId("");setSelectedFarmId("");setNotice("وظیفه به برنامه هفتگی اضافه شد.");await refresh();}
 async function updateStatus(t:Task,status:string){if(status==="cancelled"&&!window.confirm("این نوبت از برنامه لغو می‌شود؛ پرونده یا توصیه اصلی حذف نمی‌شود و در صورت فعال بودن دوباره برای زمان‌بندی در دسترس قرار می‌گیرد. ادامه می‌دهید؟"))return;setBusy(true);const {error}=await db.from("expert_weekly_tasks").update({status,completed_at:status==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",t.id).eq("expert_profile_id",profileId);setBusy(false);if(error){setNotice("به‌روزرسانی وضعیت انجام نشد: "+error.message);return;}setNotice(status==="completed"?"وظیفه تکمیل شد؛ نتیجه و مستندات باید در پرونده مزرعه ثبت شوند.":status==="cancelled"?(t.source_kind!=="manual"?"این نوبت لغو شد؛ منبع اصلی در صورت فعال بودن دوباره برای زمان‌بندی در صف منشی قرار گرفت.":"وظیفه دستی لغو شد؛ سابقه آن حفظ شده است."):"وضعیت وظیفه به‌روزرسانی شد.");await refresh();}
 async function rescheduleTask(t:Task){if(!configured){setNotice("ابتدا تقویم کاری خود را تنظیم کنید.");return;}const slot=nextSlot(new Date(),t.estimated_minutes,tasks.filter(x=>x.id!==t.id));if(!slot){setNotice("در ۳۵ روز آینده زمان کاری آزادی پیدا نشد.");return;}setBusy(true);const {error}=await db.from("expert_weekly_tasks").update({status:"planned",scheduled_start:slot.start.toISOString(),scheduled_end:slot.end.toISOString(),due_at:slot.end.toISOString(),original_due_at:t.original_due_at||t.due_at,rescheduled_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",t.id).eq("expert_profile_id",profileId);setBusy(false);if(error){setNotice("انتقال وظیفه انجام نشد: "+error.message);return;}setNotice("وظیفه به نزدیک‌ترین زمان آزاد روز کاری منتقل شد.");await refresh();}
 async function saveHours(e:React.FormEvent){e.preventDefault();setBusy(true);const value:any={};Object.entries(hours).forEach(([k,v])=>value[k]=v);const {error}=await db.from("expert_availability").upsert({expert_profile_id:profileId,working_hours:value,updated_at:new Date().toISOString()},{onConflict:"expert_profile_id"});setBusy(false);if(error){setNotice("ذخیره تقویم کاری انجام نشد: "+error.message);return;}setNotice("روزها و ساعات کاری ذخیره شد؛ برنامه‌ریز از این پس فقط همین بازه‌ها را پیشنهاد می‌دهد.");await refresh();}
 if(!verified)return <section className="expert-operations" dir="rtl"><div className="expert-section-title"><span>تقویم و سازمان‌دهی فعالیت‌ها</span><h2>برنامه هفتگی متخصص</h2><p>نمای برنامه هفتگی از همین ابتدا در دسترس است؛ ثبت و زمان‌بندی پرونده‌ها پس از تأیید صلاحیت فعال می‌شود.</p></div><div className="expert-panel"><div className="expert-empty"><CalendarDays size={28}/><b>برنامه هفتگی آماده نمایش است</b><p>پس از تأیید صلاحیت و فعال‌شدن دسترسی پرونده‌ها، وظایف، پیگیری‌ها و زمان‌بندی‌های تخصصی در همین بخش نمایش داده می‌شوند.</p></div></div></section>;
 return <section className="expert-operations" dir="rtl">
  <div className="expert-section-title"><span>منشی هوشمند متخصص</span><h2>برنامه هفتگی متخصص</h2></div>
  {notice&&<div className="expert-alert" role="status">{notice}</div>}
  <section className="expert-panel" style={{marginBottom:16}}>
   <section className="expert-weekly-assistant">
    <div className="expert-operations-toolbar">
     <div><b><Sparkles size={16}/> منشی و موارد نیازمند اقدام</b><small>{openSources.length.toLocaleString("fa-IR")} مورد زمان‌بندی‌نشده · {overdue.length.toLocaleString("fa-IR")} کار عقب‌افتاده · {cases.length.toLocaleString("fa-IR")} پرونده فعال</small></div>
     <button className="expert-link" onClick={()=>void refresh()}><RefreshCw size={15}/> تازه‌سازی</button>
    </div>
    <div className="expert-stats expert-secretary-case-stats">
     <article><span><ClipboardList size={18}/></span><small>پرونده‌های جاری</small><strong>{activeAssignments.length.toLocaleString("fa-IR")}</strong></article>
     <article><span><AlertCircle size={18}/></span><small>پرونده‌های بحرانی</small><strong>{urgentAssignments.length.toLocaleString("fa-IR")}</strong></article>
     <article><span><Clock3 size={18}/></span><small>منتظر پاسخ</small><strong>{offeredAssignments.length.toLocaleString("fa-IR")}</strong></article>
    </div>
    <div className="expert-list expert-secretary-assignment-list">
     {activeAssignments.slice().sort((a,b)=>Number(b.expert_requests?.priority==="urgent")-Number(a.expert_requests?.priority==="urgent")||new Date(b.expert_requests?.created_at||b.offered_at).getTime()-new Date(a.expert_requests?.created_at||a.offered_at).getTime()).slice(0,5).map(a=><article key={a.id}>
      <div><b>{a.expert_requests?.subject||"پرونده بدون عنوان"}</b><p>{a.expert_requests?.priority==="urgent"?"بحرانی":a.expert_requests?.priority==="high"?"اولویت بالا":a.expert_requests?.priority==="normal"?"عادی":"اولویت ثبت‌شده"} · {statusLabels[a.assignment_status]||a.assignment_status} · {statusLabels[a.expert_requests?.status]||a.expert_requests?.status||""}</p><small>ثبت: {a.expert_requests?.created_at?new Date(a.expert_requests.created_at).toLocaleDateString("fa-IR"):a.offered_at?new Date(a.offered_at).toLocaleDateString("fa-IR"):"—"}</small></div>
      {onOpenCase&&<button type="button" className="expert-small-button" onClick={()=>onOpenCase(a)}>باز کردن پرونده</button>}
     </article>)}
     {activeAssignments.length===0&&<div className="expert-empty">در حال حاضر پرونده فعال ارجاع‌شده‌ای برای این حساب ثبت نشده است.</div>}
    </div>
    <section className="expert-secretary-summary" aria-label="جمع‌بندی منشی برنامه هفتگی">
     <b>جمع‌بندی منشی</b>
     <p>{secretaryLead}{!configured?" برای زمان‌بندی، ابتدا ساعات کاری را تنظیم کنید.":" موارد زیر بر اساس فوریت و موعد مرتب شده‌اند."}</p>
     {secretaryQueue.length?secretaryQueue.map((item,i)=><div className="specialist-action-row" key={item.key}><span className={"specialist-action-state "+(item.rank===0?"late":"planned")}><AlertCircle size={15}/></span><div className="specialist-action-copy"><strong>{i===0?"اولویت بعدی: ":""}{item.title}</strong><small>{item.detail}</small></div></div>):<p>با ثبت توصیه، درخواست یا اقدام تازه، منشی آن را در این جمع‌بندی قرار می‌دهد.</p>}
     <small className="expert-muted">منشی فقط موارد ثبت‌شده را مرتب می‌کند؛ انتخاب، تأیید و زمان‌بندی نهایی با متخصص است.</small>
    </section>
    {openSources.length>0&&<details className="expert-day-add-task" open>
     <summary><CalendarPlus size={16}/> موارد جدیدِ زمان‌بندی‌نشده ({openSources.length.toLocaleString("fa-IR")})</summary>
     <div className="expert-weekly-source-list">
      {openSources.slice(0,8).map(item=><article key={item.kind+":"+item.id} className="specialist-action-row">
       <span className={"specialist-action-state "+(item.priority==="urgent"?"late":"planned")}><AlertCircle size={16}/></span>
       <div className="specialist-action-copy"><strong>{item.title}</strong><small>{priorityLabels[item.priority]||item.priority} · {item.due?("مهلت: "+new Date(item.due+"T12:00:00").toLocaleDateString("fa-IR")):"بدون موعد ثبت‌شده"}</small></div>
      </article>)}
      {openSources.length>8&&<small className="expert-muted">{(openSources.length-8).toLocaleString("fa-IR")} مورد دیگر نیز آماده زمان‌بندی است.</small>}
     </div>
    </details>}
    {overdue.length>0&&<details className="expert-day-add-task">
     <summary><AlertCircle size={16}/> کارهای عقب‌افتاده ({overdue.length.toLocaleString("fa-IR")})</summary>
     <div className="expert-weekly-source-list">
      {overdue.slice(0,8).map(t=><article key={t.id} className="specialist-action-row">
       <span className="specialist-action-state late"><AlertCircle size={16}/></span>
       <div className="specialist-action-copy"><strong>{t.title}</strong><small>موعد فعلی: {t.due_at?new Date(t.due_at).toLocaleDateString("fa-IR"):"ثبت نشده"}{t.original_due_at?" · موعد اولیه: "+new Date(t.original_due_at).toLocaleDateString("fa-IR"):""}</small></div>
       <button className="expert-link" disabled={busy} onClick={()=>void rescheduleTask(t)}>انتقال به نزدیک‌ترین زمان آزاد</button>
      </article>)}
      {overdue.length>8&&<small className="expert-muted">{(overdue.length-8).toLocaleString("fa-IR")} مورد دیگر در فهرست عقب‌افتاده‌ها.</small>}
     </div>
    </details>}
    <details className="expert-day-add-task">
     <summary><ChevronDown size={16}/> بررسی پرونده‌ها، پیگیری توصیه‌ها و امکانات منشی</summary>
     <div className="expert-weekly-case-tools">
      <ExpertRecommendationFollowUp profileId={profileId} sarinaUserId={sarinaUserId} verified={verified}/>
     </div>
    </details>
   </section>
   <div className="expert-weekly-toolbar"><div><div className="expert-weekly-title-row"><h3>نمای هفتگی</h3><button type="button" className="expert-primary expert-secretary-plan-button" disabled={busy||!configured||(!openSources.length&&!overdue.length)} onClick={()=>void autoPlan()}><Sparkles size={16}/> تنظیم برنامه پیشنهادی منشی</button></div><small>{dates[0].toLocaleDateString("fa-IR")} تا {dates[6].toLocaleDateString("fa-IR")}</small><small>پیشنهادها بر اساس ساعات کاری و اولویت وظایف چیده می‌شوند و با تأیید متخصص ثبت می‌شوند.</small></div><div className="expert-week-switcher"><button type="button" className="expert-link" onClick={()=>setWeekAnchor(d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()-7))}>هفته قبل</button><button type="button" className="expert-link" onClick={()=>setWeekAnchor(new Date())}>این هفته</button><button type="button" className="expert-link" onClick={()=>setWeekAnchor(d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+7))}>هفته بعد</button></div></div>
   {loading?<div className="expert-empty">در حال دریافت برنامه…</div>:<>
    <div className="expert-week-grid">{dates.map(d=>{const key=dayKey(d);const list=weekTasks.filter(t=>dayKey(new Date(t.scheduled_start!))===key);const h=hours[String(d.getDay())];return <button type="button" className={"expert-week-day expert-week-day-select "+(dayKey(activeDay)===key?"selected":"")} key={key} aria-pressed={dayKey(activeDay)===key} onClick={()=>{setSelectedDayKey(key);setDate(key);}}><b>{["یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه"][d.getDay()]} · {d.toLocaleDateString("fa-IR")}</b><small>{h?.enabled?"ساعت کاری: "+h.start+" تا "+h.end:"روز غیرکاری"}</small><strong>{list.length.toLocaleString("fa-IR")} وظیفه</strong><small>{list.filter(t=>t.status==="completed").length.toLocaleString("fa-IR")} تکمیل‌شده</small></button>})}</div>
    <section className="expert-day-workspace">
     <div className="expert-weekly-toolbar"><div><h3>{["یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه"][activeDay.getDay()]} · {activeDay.toLocaleDateString("fa-IR")}</h3><small>تنظیم ساعت کاری و مدیریت وظایف همین روز</small></div><span className="expert-muted">{activeDayTasks.length.toLocaleString("fa-IR")} وظیفه ثبت‌شده</span></div>
     <details className="expert-day-add-task expert-day-entry-panel">
      <summary><ClipboardList size={16}/> ورود اطلاعات روز</summary>
      <div className="expert-day-entry-content">
     <form className="expert-day-hours" onSubmit={saveHours}>
      <label className="expert-day-working-toggle"><input type="checkbox" checked={!!activeHours.enabled} onChange={e=>setHours(old=>({...old,[activeDayKey]:{...activeHours,enabled:e.target.checked}}))}/><b>این روز، روز کاری من است</b></label>
      <label>شروع کار<input type="time" value={activeHours.start} disabled={!activeHours.enabled} onChange={e=>setHours(old=>({...old,[activeDayKey]:{...activeHours,start:e.target.value}}))}/></label>
      <label>پایان کار<input type="time" value={activeHours.end} disabled={!activeHours.enabled} onChange={e=>setHours(old=>({...old,[activeDayKey]:{...activeHours,end:e.target.value}}))}/></label>
      <button className="expert-primary" disabled={busy}>ذخیره ساعت این روز</button>
     </form>
     <ExpertAvailabilityWorkspace profileId={profileId} verified={verified}/>
     <div className="expert-day-task-list"><h4><CalendarDays size={16}/> کارهای این روز</h4>
      {activeDayTasks.length?activeDayTasks.sort((a,b)=>a.scheduled_start!.localeCompare(b.scheduled_start!)).map(t=><article key={t.id} className="specialist-action-row"><span className={"specialist-action-state "+(t.status==="completed"?"done":t.priority==="urgent"?"late":"planned")}>{t.status==="completed"?<CheckCircle2 size={16}/>:<Clock3 size={16}/>}</span><div className="specialist-action-copy"><strong>{t.title}</strong><small>{taskLabels[t.task_type]||t.task_type} · {priorityLabels[t.priority]||t.priority} · {t.estimated_minutes} دقیقه{t.original_due_at?" · منتقل‌شده از موعد "+new Date(t.original_due_at).toLocaleDateString("fa-IR"):""}</small>{t.description&&<p>{t.description}</p>}</div><div className="specialist-action-meta"><span>{new Date(t.scheduled_start!).toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"})}</span><small>{statusLabels[t.status]||t.status}</small>{t.status==="planned"&&<><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"in_progress")}>شروع کار</button><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"waiting")}>منتظر پاسخ</button><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"cancelled")}>لغو زمان‌بندی</button></>}{t.status==="in_progress"&&<><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"completed")}>ثبت انجام</button><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"waiting")}>منتظر پاسخ</button><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"cancelled")}>لغو زمان‌بندی</button></>}{t.status==="waiting"&&<><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"in_progress")}>ادامه کار</button><button type="button" className="expert-link" disabled={busy} onClick={()=>void rescheduleTask(t)}>زمان‌بندی دوباره</button><button type="button" className="expert-link" disabled={busy} onClick={()=>void updateStatus(t,"cancelled")}>لغو زمان‌بندی</button></>}{t.status==="cancelled"&&<button type="button" className="expert-link" disabled={busy} onClick={()=>void rescheduleTask(t)}>زمان‌بندی دوباره</button>}</div></article>):<div className="expert-empty">برای این روز هنوز وظیفه‌ای ثبت نشده است.</div>}
     </div>
     <details className="expert-day-add-task"><summary><CalendarPlus size={16}/> افزودن وظیفه به همین روز</summary>
      <form className="expert-form-grid" onSubmit={addTask}>
       <label>نوع وظیفه<select value={taskType} onChange={e=>setTaskType(e.target.value)}>{Object.entries(taskLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
       <label>پرونده مرتبط<select value={requestId} onChange={e=>{const id=e.target.value;setRequestId(id);const row=cases.find(x=>x.id===id);setSelectedFarmId(row?.farm_id||"");}}><option value="">بدون اتصال مستقیم به پرونده</option>{cases.map(c=><option key={c.id} value={c.id}>{c.subject}</option>)}</select></label>
       <label>مزرعه مرتبط<select value={selectedFarmId} onChange={e=>{const id=e.target.value;setSelectedFarmId(id);const linked=cases.find(x=>x.id===requestId);if(linked?.farm_id!==id)setRequestId("");}}><option value="">بدون اتصال به مزرعه</option>{Array.from(new Map([...supervisedFarms,...cases.filter(c=>c.farm_id).map(c=>({farm_id:c.farm_id as string,farm_name:c.subject}))].map(x=>[x.farm_id,x] as const)).values()).map(f=><option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}</select></label>
       <label className="expert-wide">عنوان وظیفه<input required minLength={3} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثلاً بازدید و بررسی مسیر زهکشی"/></label>
       <label className="expert-wide">شرح یا یادداشت<textarea rows={2} maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="شرح مختصر کار؛ گزارش و شواهد نهایی در پرونده مزرعه ثبت می‌شود."/></label>
       <label>ساعت شروع<input type="time" value={start} onChange={e=>setStart(e.target.value)} required/></label>
       <label>مدت (دقیقه)<input type="number" min="5" max="1440" step="5" value={duration} onChange={e=>setDuration(Number(e.target.value))}/></label>
       <label>اولویت<select value={priority} onChange={e=>setPriority(e.target.value)}>{Object.entries(priorityLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
       <button className="expert-primary" disabled={busy||!title.trim()||!activeHours.enabled}>ثبت وظیفه در {activeDay.toLocaleDateString("fa-IR")}</button>
      </form>
     </details>
      </div>
     </details>
    </section>
   </>}
  </section>

  <p className="expert-muted"><ClipboardList size={15}/> وضعیت وظیفه را روشن ثبت کنید: شروع، انتظار پاسخ، تکمیل یا لغو نوبت. لغو فقط نوبت را متوقف می‌کند و پرونده اصلی را نمی‌بندد. برنامه هفتگی محل زمان‌بندی است؛ نتیجه بازدید، تصاویر، اندازه‌گیری‌ها و گزارش کارشناسی فقط در پرونده واحد همان مزرعه ذخیره می‌شود. منشی پیشنهاد می‌دهد و متخصص تصمیم نهایی را می‌گیرد.</p>
 </section>;
}
