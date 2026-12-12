import {useCallback,useEffect,useMemo,useState} from "react";
import {CalendarDays,CheckCircle2,Clock3,RefreshCw,Sprout,ChevronLeft,ChevronRight} from "lucide-react";
import {supabase} from "../lib/supabase";

const db=supabase as any;
type Recommendation={id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;field_id:string|null};
type Action={id:string;plan_id:string;title:string;status:string;due_date:string|null};
type SalesTask={id:string;order_id:string|null;title:string;status:string;due_at:string|null;notes:string|null;priority:string};
type Plan={id:string;title:string};
const todayKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const faDate=(v:string)=>new Date(v+"T12:00:00").toLocaleDateString("fa-IR",{day:"numeric",month:"long"});
const shiftDate=(value:string,days:number)=>{const d=new Date(value+"T12:00:00");d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
export default function FarmerDailyAgenda({farmId,onTaskSelect}:{farmId:string;onTaskSelect?:(task:{id:string;title:string;detail:string;fieldId:string|null})=>void}){
 const [recommendations,setRecommendations]=useState<Recommendation[]>([]),[actions,setActions]=useState<Action[]>([]),[salesTasks,setSalesTasks]=useState<SalesTask[]>([]),[plans,setPlans]=useState<Plan[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const today=todayKey();
 const [selectedDate,setSelectedDate]=useState(today);
 const weekDays=useMemo(()=>Array.from({length:7},(_,i)=>shiftDate(today,i)),[today]);
 const load=useCallback(async()=>{if(!db||!farmId){setLoading(false);return;}setLoading(true);setError("");
  const [recResult,planResult]=await Promise.all([
   db.from("expert_recommendation_actions").select("id,title,instructions,priority,starts_on,due_on,status,field_id").eq("farm_id",farmId).in("status",["approved","in_progress"]).lte("starts_on",selectedDate).or("due_on.is.null,due_on.gte."+selectedDate).order("due_on",{ascending:true}).limit(100),
   db.from("farm_improvement_plans").select("id,title").eq("farm_id",farmId).eq("status","active").limit(100)
  ]);
  if(recResult.error&&!/does not exist|schema cache/i.test(recResult.error.message))setError("دریافت برنامه امروز کامل نشد: "+recResult.error.message);
  const planRows=(planResult.data||[]) as Plan[];setPlans(planRows);setRecommendations((recResult.data||[]) as Recommendation[]);
  if(planRows.length){const result=await db.from("farm_improvement_actions").select("id,plan_id,title,status,due_date").in("plan_id",planRows.map(x=>x.id)).neq("status","completed").or("due_date.is.null,due_date.lte."+selectedDate).order("due_date",{ascending:true}).limit(100);if(result.error&&!/does not exist|schema cache/i.test(result.error.message))setError("دریافت کارهای برنامه کامل نشد: "+result.error.message);setActions((result.data||[]) as Action[]);}else setActions([]);
  const salesResult=await db.from("marketplace_sales_tasks").select("id,order_id,title,status,due_at,notes,priority").eq("farm_id",farmId).eq("task_type","delivery").neq("status","completed").neq("status","cancelled").or("due_at.is.null,due_at.lte."+new Date(selectedDate+"T23:59:59").toISOString()).order("due_at",{ascending:true}).limit(100);
  if(salesResult.error)setError("دریافت مأموریت‌های سفارش کامل نشد: "+salesResult.error.message);
  setSalesTasks((salesResult.data||[]) as SalesTask[]);
  setLoading(false);
 },[farmId,selectedDate]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{const handler=()=>void load();window.addEventListener("sarina:refresh-daily-agenda",handler);return()=>window.removeEventListener("sarina:refresh-daily-agenda",handler);},[load]);
 const planNames=useMemo(()=>new Map(plans.map(p=>[p.id,p.title])),[plans]);
 const overdue=actions.filter(a=>a.due_date&&a.due_date<selectedDate);
 const todayActions=actions.filter(a=>!a.due_date||a.due_date===selectedDate);
 const updateRecommendation=async(item:Recommendation,status:"in_progress"|"completed")=>{setBusy(true);setError("");const{error:e}=await db.from("expert_recommendation_actions").update({status,completed_at:status==="completed"?new Date().toISOString():null}).eq("id",item.id);if(e)setError("ثبت وضعیت انجام نشد: "+e.message);else{setNotice(status==="completed"?"انجام توصیه ثبت شد.":"شروع اجرای توصیه ثبت شد.");await load();}setBusy(false);};
 const completeAction=async(item:Action)=>{setBusy(true);setError("");const{error:e}=await db.from("farm_improvement_actions").update({status:"completed",completed_at:new Date().toISOString()}).eq("id",item.id);if(e)setError("ثبت انجام کار ناموفق بود: "+e.message);else{setNotice("انجام کار ثبت شد.");await load();}setBusy(false);};
 const completeSalesTask=async(item:SalesTask)=>{setBusy(true);setError("");const{error:e}=await db.from("marketplace_sales_tasks").update({status:"completed",completion_note:"آماده‌سازی و هماهنگی ارسال توسط کشاورز ثبت شد.",updated_at:new Date().toISOString()}).eq("id",item.id);if(e)setError("ثبت انجام مأموریت ارسال ناموفق بود: "+e.message);else{setNotice("انجام مأموریت سفارش ثبت شد. وضعیت پرداخت و تحویل نهایی جداگانه پیگیری می‌شود.");await load();}setBusy(false);};
 const total=overdue.length+todayActions.length+recommendations.length+salesTasks.length;
 return <section className="farmer-daily-agenda" dir="rtl" aria-label="برنامه روزانه مزرعه">
  <header className="farmer-daily-head"><div><span className="eyebrow">کارهای امروز مزرعه</span><h3><CalendarDays size={19}/> برنامه روزانه</h3><p>{selectedDate===today?"برنامه امروز":selectedDate===shiftDate(today,1)?"برنامه فردا":"برنامه انتخاب‌شده"} · {faDate(selectedDate)}</p></div><button type="button" onClick={()=>void load()} disabled={loading||busy} aria-label="تازه‌سازی برنامه"><RefreshCw size={16}/></button></header>
  <nav className="farmer-agenda-day-nav" aria-label="انتخاب روز برنامه">
   <button type="button" onClick={()=>setSelectedDate(d=>shiftDate(d,-1))} aria-label="روز قبل"><ChevronRight size={17}/></button>
   {weekDays.map((day,index)=><button type="button" key={day} className={selectedDate===day?"active":""} aria-pressed={selectedDate===day} onClick={()=>setSelectedDate(day)}><small>{["امروز","فردا","پس‌فردا"][index]||new Date(day+"T12:00:00").toLocaleDateString("fa-IR",{weekday:"short"})}</small><b>{new Date(day+"T12:00:00").toLocaleDateString("fa-IR",{day:"numeric"})}</b></button>)}
   <button type="button" onClick={()=>setSelectedDate(d=>shiftDate(d,1))} aria-label="روز بعد"><ChevronLeft size={17}/></button>
  </nav>
  <style>{`.farmer-agenda-day-nav{display:flex;align-items:stretch;gap:5px;margin:12px 0;overflow-x:auto;padding:2px 0}.farmer-agenda-day-nav button{flex:1;min-width:42px;border:1px solid #e0e9df;border-radius:10px;background:#fff;color:#55715c;padding:7px 4px;display:grid;place-items:center;gap:3px;font:inherit;cursor:pointer}.farmer-agenda-day-nav button.active{background:#e8f3e7;border-color:#4b8b58;color:#245b37}.farmer-agenda-day-nav small{font-size:9px;white-space:nowrap}.farmer-agenda-day-nav b{font-size:12px}`}</style>
  {error&&<p className="farmer-daily-message error" role="alert">{error}</p>}{notice&&<p className="farmer-daily-message" role="status">{notice}</p>}
  {loading?<div className="farmer-daily-empty">در حال دریافت برنامه این روز…</div>:total===0?<div className="farmer-daily-empty"><Sprout size={24}/><b>برای این روز کاری ثبت نشده است</b><span>هر زمان SARINA یا متخصص برای این روز اقدامی تعریف کنند، اینجا و روی نقشه دیده می‌شود.</span></div>:<>
   {overdue.length>0&&<div className="farmer-daily-group overdue"><b><Clock3 size={15}/> کارهای عقب‌افتاده</b>{overdue.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{planNames.get(item.plan_id)||"برنامه مزرعه"} · موعد {item.due_date?faDate(item.due_date):"ثبت نشده"}</small></div><button type="button" disabled={busy} onClick={()=>void completeAction(item)}><CheckCircle2 size={14}/> انجام شد</button></article>)}</div>}
   {todayActions.length>0&&<div className="farmer-daily-group"><b>کارهای برنامه‌ریزی‌شده</b>{todayActions.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{planNames.get(item.plan_id)||"برنامه مزرعه"}</small></div><button type="button" disabled={busy} onClick={()=>void completeAction(item)}><CheckCircle2 size={14}/> انجام شد</button></article>)}</div>}
   {recommendations.length>0&&<div className="farmer-daily-group"><b>توصیه‌های متخصص برای امروز</b>{recommendations.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{item.priority==="urgent"?"فوری":item.priority==="high"?"اولویت بالا":"اقدام پیشنهادی"}{item.due_on?" · موعد "+faDate(item.due_on):""}</small><p>{item.instructions}</p></div><div className="farmer-daily-actions">{item.status==="approved"&&<button type="button" disabled={busy} onClick={()=>void updateRecommendation(item,"in_progress")}>شروع کار</button>}<button type="button" disabled={busy} onClick={()=>void updateRecommendation(item,"completed")}><CheckCircle2 size={14}/> انجام شد</button><button type="button" className="map-link" onClick={()=>onTaskSelect?.({id:item.id,title:item.title,detail:item.instructions,fieldId:item.field_id})}>روی نقشه</button></div></article>)}</div>}
   {salesTasks.length>0&&<div className="farmer-daily-group"><b>سفارش‌ها و مأموریت‌های ارسال</b>{salesTasks.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{item.priority==="high"?"اولویت بالا · سفارش تأییدشده":"مأموریت فروش"}{item.due_at?" · موعد "+new Date(item.due_at).toLocaleDateString("fa-IR"):" · موعد با هماهنگی خریدار"}</small>{item.notes&&<p>{item.notes}</p>}</div><button type="button" disabled={busy} onClick={()=>void completeSalesTask(item)}><CheckCircle2 size={14}/> آماده‌سازی انجام شد</button></article>)}</div>}
  </>}
 </section>;
}
