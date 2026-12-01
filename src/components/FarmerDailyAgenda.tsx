import {useCallback,useEffect,useMemo,useState} from "react";
import {CalendarDays,CheckCircle2,Clock3,RefreshCw,Sprout} from "lucide-react";
import {supabase} from "../lib/supabase";

const db=supabase as any;
type Recommendation={id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;field_id:string|null};
type Action={id:string;plan_id:string;title:string;status:string;due_date:string|null};
type Plan={id:string;title:string};
const todayKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const faDate=(v:string)=>new Date(v+"T12:00:00").toLocaleDateString("fa-IR",{day:"numeric",month:"long"});
export default function FarmerDailyAgenda({farmId,onTaskSelect}:{farmId:string;onTaskSelect?:(task:{id:string;title:string;detail:string;fieldId:string|null})=>void}){
 const [recommendations,setRecommendations]=useState<Recommendation[]>([]),[actions,setActions]=useState<Action[]>([]),[plans,setPlans]=useState<Plan[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const today=todayKey();
 const load=useCallback(async()=>{if(!db||!farmId){setLoading(false);return;}setLoading(true);setError("");
  const [recResult,planResult]=await Promise.all([
   db.from("expert_recommendation_actions").select("id,title,instructions,priority,starts_on,due_on,status,field_id").eq("farm_id",farmId).in("status",["approved","in_progress"]).lte("starts_on",today).or("due_on.is.null,due_on.gte."+today).order("due_on",{ascending:true}).limit(100),
   db.from("farm_improvement_plans").select("id,title").eq("farm_id",farmId).eq("status","active").limit(100)
  ]);
  if(recResult.error&&!/does not exist|schema cache/i.test(recResult.error.message))setError("دریافت برنامه امروز کامل نشد: "+recResult.error.message);
  const planRows=(planResult.data||[]) as Plan[];setPlans(planRows);setRecommendations((recResult.data||[]) as Recommendation[]);
  if(planRows.length){const result=await db.from("farm_improvement_actions").select("id,plan_id,title,status,due_date").in("plan_id",planRows.map(x=>x.id)).neq("status","completed").or("due_date.is.null,due_date.lte."+today).order("due_date",{ascending:true}).limit(100);if(result.error&&!/does not exist|schema cache/i.test(result.error.message))setError("دریافت کارهای برنامه کامل نشد: "+result.error.message);setActions((result.data||[]) as Action[]);}else setActions([]);
  setLoading(false);
 },[farmId,today]);
 useEffect(()=>{void load();},[load]);
 const planNames=useMemo(()=>new Map(plans.map(p=>[p.id,p.title])),[plans]);
 const overdue=actions.filter(a=>a.due_date&&a.due_date<today);
 const todayActions=actions.filter(a=>!a.due_date||a.due_date===today);
 const updateRecommendation=async(item:Recommendation,status:"in_progress"|"completed")=>{setBusy(true);setError("");const{error:e}=await db.from("expert_recommendation_actions").update({status,completed_at:status==="completed"?new Date().toISOString():null}).eq("id",item.id);if(e)setError("ثبت وضعیت انجام نشد: "+e.message);else{setNotice(status==="completed"?"انجام توصیه ثبت شد.":"شروع اجرای توصیه ثبت شد.");await load();}setBusy(false);};
 const completeAction=async(item:Action)=>{setBusy(true);setError("");const{error:e}=await db.from("farm_improvement_actions").update({status:"completed",completed_at:new Date().toISOString()}).eq("id",item.id);if(e)setError("ثبت انجام کار ناموفق بود: "+e.message);else{setNotice("انجام کار ثبت شد.");await load();}setBusy(false);};
 const total=overdue.length+todayActions.length+recommendations.length;
 return <section className="farmer-daily-agenda" dir="rtl" aria-label="برنامه روزانه مزرعه">
  <header className="farmer-daily-head"><div><span className="eyebrow">کارهای امروز مزرعه</span><h3><CalendarDays size={19}/> برنامه روزانه</h3><p>{faDate(today)} · کارهای ثبت‌شده در پرونده همین مزرعه</p></div><button type="button" onClick={()=>void load()} disabled={loading||busy} aria-label="تازه‌سازی برنامه"><RefreshCw size={16}/></button></header>
  {error&&<p className="farmer-daily-message error" role="alert">{error}</p>}{notice&&<p className="farmer-daily-message" role="status">{notice}</p>}
  {loading?<div className="farmer-daily-empty">در حال دریافت کارهای امروز…</div>:total===0?<div className="farmer-daily-empty"><Sprout size={24}/><b>برای امروز کاری ثبت نشده است</b><span>هر زمان SARINA یا متخصص اقدامی برای مزرعه تعریف کنند، اینجا و روی نقشه دیده می‌شود.</span></div>:<>
   {overdue.length>0&&<div className="farmer-daily-group overdue"><b><Clock3 size={15}/> کارهای عقب‌افتاده</b>{overdue.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{planNames.get(item.plan_id)||"برنامه مزرعه"} · موعد {item.due_date?faDate(item.due_date):"ثبت نشده"}</small></div><button type="button" disabled={busy} onClick={()=>void completeAction(item)}><CheckCircle2 size={14}/> انجام شد</button></article>)}</div>}
   {todayActions.length>0&&<div className="farmer-daily-group"><b>کارهای برنامه‌ریزی‌شده</b>{todayActions.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{planNames.get(item.plan_id)||"برنامه مزرعه"}</small></div><button type="button" disabled={busy} onClick={()=>void completeAction(item)}><CheckCircle2 size={14}/> انجام شد</button></article>)}</div>}
   {recommendations.length>0&&<div className="farmer-daily-group"><b>توصیه‌های متخصص برای امروز</b>{recommendations.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>{item.priority==="urgent"?"فوری":item.priority==="high"?"اولویت بالا":"اقدام پیشنهادی"}{item.due_on?" · موعد "+faDate(item.due_on):""}</small><p>{item.instructions}</p></div><div className="farmer-daily-actions">{item.status==="approved"&&<button type="button" disabled={busy} onClick={()=>void updateRecommendation(item,"in_progress")}>شروع کار</button>}<button type="button" disabled={busy} onClick={()=>void updateRecommendation(item,"completed")}><CheckCircle2 size={14}/> انجام شد</button><button type="button" className="map-link" onClick={()=>onTaskSelect?.({id:item.id,title:item.title,detail:item.instructions,fieldId:item.field_id})}>روی نقشه</button></div></article>)}</div>}
  </>}
 </section>;
}
