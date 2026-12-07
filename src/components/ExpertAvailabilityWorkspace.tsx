import {useEffect,useState} from "react";
import {CalendarClock,RefreshCw,ShieldCheck,Users} from "lucide-react";
import {supabase} from "../lib/supabase";

type Availability={availability_status:string;pause_new_cases:boolean;vacation_start:string|null;vacation_end:string|null;substitute_expert_profile_id:string|null;max_open_cases:number;status_note:string|null};
type Expert={id:string;public_name:string};
type CaseRow={id:string;subject:string;requester_user_id:string;farm_id:string|null};
const db=supabase as any;
const dateTime=(value:string|null)=>{if(!value)return "";const date=new Date(value);if(Number.isNaN(date.getTime()))return "";const pad=(part:number)=>String(part).padStart(2,"0");return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;};
export default function ExpertAvailabilityWorkspace({profileId,verified}:{profileId:string;verified:boolean}){
 const [availability,setAvailability]=useState<Availability>({availability_status:"available",pause_new_cases:false,vacation_start:null,vacation_end:null,substitute_expert_profile_id:null,max_open_cases:10,status_note:null});
 const [experts,setExperts]=useState<Expert[]>([]),[cases,setCases]=useState<CaseRow[]>([]);
 const [vacationStart,setVacationStart]=useState(""),[vacationEnd,setVacationEnd]=useState("");
 const [selectedCase,setSelectedCase]=useState(""),[replacement,setReplacement]=useState(""),[reason,setReason]=useState("مرخصی یا عدم امکان پاسخ‌گویی متخصص فعلی");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState("");
 async function refresh(){
  if(!supabase)return;setLoading(true);
  const [a,e,c]=await Promise.all([
   db.from("expert_availability").select("availability_status,pause_new_cases,vacation_start,vacation_end,substitute_expert_profile_id,max_open_cases,status_note").eq("expert_profile_id",profileId).maybeSingle(),
   db.from("expert_profiles").select("id,public_name").eq("verification_status","verified").in("profile_visibility",["directory","public"]).neq("id",profileId).order("public_name"),
   db.from("expert_requests").select("id,subject,requester_user_id,farm_id").eq("assigned_expert_profile_id",profileId).in("status",["submitted","assigned","in_progress","waiting_user"]).order("created_at",{ascending:false}).limit(60)
  ]);
  if(a.error)setNotice(a.error.message);else if(a.data){setAvailability(v=>({...v,...a.data}));setVacationStart(dateTime(a.data.vacation_start));setVacationEnd(dateTime(a.data.vacation_end));}
  if(e.error)setNotice(e.error.message);else setExperts(e.data||[]);
  if(c.error)setNotice(c.error.message);else setCases(c.data||[]);
  setLoading(false);
 }
 useEffect(()=>{void refresh();},[profileId]);
 async function saveAvailability(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;
  if(Boolean(vacationStart)!==Boolean(vacationEnd)){setNotice("برای ثبت مرخصی، زمان شروع و پایان را هر دو مشخص کنید.");return;}
  if(vacationStart&&vacationEnd&&new Date(vacationEnd).getTime()<=new Date(vacationStart).getTime()){setNotice("پایان مرخصی باید بعد از زمان شروع آن باشد.");return;}
  setBusy(true);setNotice("");
  const payload={expert_profile_id:profileId,availability_status:availability.availability_status,pause_new_cases:availability.pause_new_cases,vacation_start:vacationStart?new Date(vacationStart).toISOString():null,vacation_end:vacationEnd?new Date(vacationEnd).toISOString():null,substitute_expert_profile_id:availability.substitute_expert_profile_id||null,max_open_cases:Number(availability.max_open_cases),status_note:availability.status_note||null,updated_at:new Date().toISOString()};
  const {error}=await db.from("expert_availability").upsert(payload,{onConflict:"expert_profile_id"});
  setBusy(false);if(error){setNotice(error.message);return;}setNotice("وضعیت حضور، ظرفیت پذیرش و جانشین پیشنهادی ذخیره شد.");await refresh();
 }
 async function requestHandover(e:React.FormEvent){
  e.preventDefault();if(!supabase||!selectedCase||!replacement)return;const c=cases.find(x=>x.id===selectedCase);if(!c)return;
  setBusy(true);setNotice("");
  const {error}=await db.from("expert_case_handovers").insert({request_id:c.id,requester_user_id:c.requester_user_id,from_expert_profile_id:profileId,to_expert_profile_id:replacement,status:"awaiting_farmer_consent",reason:reason.trim()||null});
  setBusy(false);if(error){setNotice(error.message);return;}setNotice("درخواست جانشینی برای تأیید کشاورز ارسال شد؛ تا پیش از رضایت کشاورز و پذیرش متخصص جایگزین، دسترسی پرونده تغییر نمی‌کند.");setSelectedCase("");setReplacement("");await refresh();
 }
 if(!verified)return null;
 return <details className="expert-day-add-task expert-availability-workspace">
  <summary><CalendarClock size={16}/> تنظیم حضور، مرخصی و جانشینی</summary>
  {notice&&<div className="expert-alert" role="status">{notice}</div>}
  <div className="expert-operations-toolbar"><div><b>ظرفیت و وضعیت دسترسی متخصص</b><small>این تنظیمات در زمان‌بندی و ارجاع پرونده‌های جدید لحاظ می‌شوند.</small></div><button type="button" className="expert-link" onClick={()=>void refresh()}><RefreshCw size={15}/> تازه‌سازی</button></div>
  {loading?<div className="expert-empty">در حال دریافت وضعیت حضور...</div>:<>
   <form className="expert-panel expert-form-grid" onSubmit={saveAvailability}>
    <label>وضعیت حضور<select value={availability.availability_status} onChange={e=>setAvailability({...availability,availability_status:e.target.value})}><option value="available">آماده دریافت پرونده</option><option value="busy">مشغول؛ ظرفیت محدود</option><option value="away">غیرقابل‌دسترس / مرخصی</option></select></label>
    <label>حداکثر پرونده فعال<input type="number" min="1" max="100" value={availability.max_open_cases} onChange={e=>setAvailability({...availability,max_open_cases:Number(e.target.value)})}/></label>
    <label>شروع مرخصی<input type="datetime-local" value={vacationStart} onChange={e=>setVacationStart(e.target.value)}/></label>
    <label>پایان مرخصی<input type="datetime-local" value={vacationEnd} onChange={e=>setVacationEnd(e.target.value)}/></label>
    <label>جانشین پیشنهادی<select value={availability.substitute_expert_profile_id||""} onChange={e=>setAvailability({...availability,substitute_expert_profile_id:e.target.value||null})}><option value="">بدون جانشین پیشنهادی</option>{experts.map(x=><option key={x.id} value={x.id}>{x.public_name}</option>)}</select></label>
    <label>پیام وضعیت برای کشاورزان<input value={availability.status_note||""} onChange={e=>setAvailability({...availability,status_note:e.target.value})} placeholder="مثلاً در بازه مرخصی پاسخ‌گویی محدود است"/></label>
    <label className="expert-wide expert-check-row"><input type="checkbox" checked={availability.pause_new_cases} onChange={e=>setAvailability({...availability,pause_new_cases:e.target.checked})}/> توقف ارجاع پرونده‌های جدید در این بازه</label>
    <div className="expert-wide"><button className="expert-primary" disabled={busy}><CalendarClock size={15}/> ذخیره وضعیت حضور</button></div>
   </form>
   <div className="expert-section-title expert-operations-subtitle"><span>تحویل مسئولانه پرونده</span><h3>درخواست جانشینی برای پرونده باز</h3><p>انتقال خودکار یا پنهانی انجام نمی‌شود؛ رضایت کشاورز و پذیرش متخصص جایگزین الزامی است.</p></div>
   <form className="expert-panel expert-form-grid" onSubmit={requestHandover}>
    <label>پرونده<select required value={selectedCase} onChange={e=>setSelectedCase(e.target.value)}><option value="">انتخاب پرونده</option>{cases.map(c=><option key={c.id} value={c.id}>{c.subject}</option>)}</select></label>
    <label>متخصص جایگزین<select required value={replacement} onChange={e=>setReplacement(e.target.value)}><option value="">انتخاب متخصص تأییدشده</option>{experts.map(x=><option key={x.id} value={x.id}>{x.public_name}</option>)}</select></label>
    <label className="expert-wide">دلیل درخواست<input value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></label>
    <div className="expert-wide"><button className="expert-primary" disabled={busy||!cases.length}><Users size={15}/> ارسال برای تأیید کشاورز</button></div>
   </form>
   <p className="expert-muted"><ShieldCheck size={15}/> سوابق درخواست، رضایت کشاورز و پذیرش متخصص جدید برای ممیزی حفظ می‌شود.</p>
  </>}
 </details>;
}
