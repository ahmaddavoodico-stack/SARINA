import {useEffect,useMemo,useState} from "react";
import type {FormEvent} from "react";
import type {Session} from "@supabase/supabase-js";
import {CalendarDays,CheckCircle2,ChevronLeft,ChevronRight,Clock3,Plus,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Farm={id:string;farm_name:string};
type Plan={id:string;farm_id:string;title:string;status:string;origin:string};
type Task={id:string;plan_id:string;title:string;status:string;due_date:string|null};
type Recommendation={id:string;request_id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;expert_profile_id:string;farmer_note:string|null};
type WorkDay={weekday_index:number;is_working_day:boolean;start_time:string;end_time:string};
const db=supabase as any;
const dayNames=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
const dateKey=(d:Date)=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const addDays=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const saturdayOf=(value:Date)=>{const d=new Date(value);d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+1)%7));return d;};
const defaultWorkDays=():WorkDay[]=>dayNames.map((_,weekday_index)=>({weekday_index,is_working_day:false,start_time:"08:00",end_time:"16:00"}));
const faDate=(value:string)=>new Date(value+"T12:00:00").toLocaleDateString("fa-IR",{day:"numeric",month:"short"});
const priorityLabel=(v:string)=>({low:"کم",normal:"عادی",high:"بالا",urgent:"فوری"} as Record<string,string>)[v]||"عادی";

export default function WeeklyPlanWorkspace({session}:{session:Session}){
 const[farms,setFarms]=useState<Farm[]>([]);
 const[plans,setPlans]=useState<Plan[]>([]);
 const[actions,setActions]=useState<Task[]>([]);
 const[recommendations,setRecommendations]=useState<Recommendation[]>([]);
 const[workDays,setWorkDays]=useState<WorkDay[]>(defaultWorkDays);
 const[noteDrafts,setNoteDrafts]=useState<Record<string,string>>({});
 const[farmId,setFarmId]=useState("");
 const[planId,setPlanId]=useState("");
 const[taskTitle,setTaskTitle]=useState("");
 const[dueDate,setDueDate]=useState(dateKey(new Date()));
 const[weekStart,setWeekStart]=useState(()=>saturdayOf(new Date()));
 const[activeTab,setActiveTab]=useState<"current"|"settings">("current");
 const[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const weekEnd=useMemo(()=>addDays(weekStart,6),[weekStart]);
 const weekStartKey=dateKey(weekStart),weekEndKey=dateKey(weekEnd);
 const currentWeekKey=dateKey(saturdayOf(new Date()));
 const weekLabel=weekStartKey===currentWeekKey?"هفته جاری":faDate(weekStartKey)+" تا "+faDate(weekEndKey);
 const weekDays=useMemo(()=>Array.from({length:7},(_,i)=>addDays(weekStart,i)),[weekStart]);

 async function load(preferredFarmId=farmId,selectedWeek=weekStart){
  if(!db)return;
  setLoading(true);setError("");
  const startKey=dateKey(selectedWeek),endKey=dateKey(addDays(selectedWeek,6));
  try{
   const{data:fd,error:fe}=await db.from("farms").select("id,farm_name").order("created_at",{ascending:false});
   if(fe)throw fe;
   const farmRows=(fd??[]) as Farm[];setFarms(farmRows);
   const nextFarm=farmRows.some(x=>x.id===preferredFarmId)?preferredFarmId:farmRows[0]?.id??"";
   if(nextFarm!==farmId)setFarmId(nextFarm);
   if(!nextFarm){setPlans([]);setActions([]);setRecommendations([]);setWorkDays(defaultWorkDays());setPlanId("");return;}
   const[planResult,scheduleResult]=await Promise.all([
    db.from("farm_improvement_plans").select("id,farm_id,title,status,origin").eq("farm_id",nextFarm).eq("origin","farmer").eq("status","active").order("created_at",{ascending:false}).limit(100),
    db.from("farm_weekly_working_hours").select("weekday_index,is_working_day,start_time,end_time").eq("farm_id",nextFarm).eq("week_start_date",startKey)
   ]);
   if(planResult.error)throw planResult.error;
   const planRows=(planResult.data??[]) as Plan[];setPlans(planRows);setPlanId(old=>planRows.some(x=>x.id===old)?old:planRows[0]?.id??"");
   if(planRows.length){
    const{data:actionRows,error:actionError}=await db.from("farm_improvement_actions").select("id,plan_id,title,status,due_date").in("plan_id",planRows.map(x=>x.id)).or("due_date.is.null,due_date.lte."+endKey).order("due_date",{ascending:true}).limit(300);
    if(actionError)throw actionError;setActions((actionRows??[]) as Task[]);
   }else setActions([]);
   const{data:rd,error:re}=await db.from("expert_recommendation_actions").select("id,request_id,title,instructions,priority,starts_on,due_on,status,expert_profile_id,farmer_note").eq("farm_id",nextFarm).in("status",["approved","in_progress","completed","needs_review"]).lte("starts_on",endKey).order("due_on",{ascending:true}).limit(150);
   if(re)throw re;
   const recs=(rd??[]) as Recommendation[];setRecommendations(recs);
   setNoteDrafts(old=>{const next={...old};recs.forEach(x=>{if(next[x.id]===undefined)next[x.id]=x.farmer_note||"";});return next;});
   if(scheduleResult.error)throw scheduleResult.error;
   const byDay=new Map<number,any>((scheduleResult.data??[]).map((x:any)=>[Number(x.weekday_index),x]));
   setWorkDays(dayNames.map((_,weekday_index)=>{const row=byDay.get(weekday_index);return row?{weekday_index,is_working_day:!!row.is_working_day,start_time:String(row.start_time||"08:00").slice(0,5),end_time:String(row.end_time||"16:00").slice(0,5)}:{weekday_index,is_working_day:false,start_time:"08:00",end_time:"16:00"};}));
  }catch(e){setError(e instanceof Error?e.message:"بارگذاری برنامه هفتگی انجام نشد.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load(farmId,weekStart);},[session.user.id,farmId,weekStart]);
 const changeWeek=(direction:number)=>{const next=addDays(weekStart,direction*7);const nextStart=dateKey(next),nextEnd=dateKey(addDays(next,6));setWeekStart(next);setDueDate(old=>old>=nextStart&&old<=nextEnd?old:nextStart);};
 const openSettings=()=>{if(dateKey(weekStart)<=currentWeekKey){const next=addDays(saturdayOf(new Date()),7);setWeekStart(next);setDueDate(dateKey(next));}setActiveTab("settings");};
 async function addTask(e:FormEvent){
  e.preventDefault();if(!planId||!taskTitle.trim())return;
  setSaving(true);setError("");setNotice("");
  try{
   const{data:user,error:userError}=await db.from("users").select("id").eq("auth_user_id",session.user.id).single();
   if(userError)throw userError;
   const{error:insertError}=await db.from("farm_improvement_actions").insert({plan_id:planId,title:taskTitle.trim(),due_date:dueDate,created_by:user.id});
   if(insertError)throw insertError;
   setTaskTitle("");setNotice("کار به برنامه مزرعه افزوده شد.");await load(farmId,weekStart);
  }catch(e){setError(e instanceof Error?e.message:"ثبت کار جدید انجام نشد.");}
  finally{setSaving(false);}
 }
 async function completeTask(id:string){
  setSaving(true);setError("");const{error:e}=await db.from("farm_improvement_actions").update({status:"completed",completed_at:new Date().toISOString()}).eq("id",id);
  if(e)setError(e.message);else{setNotice("انجام کار ثبت شد.");await load(farmId,weekStart);}setSaving(false);
 }
 async function updateRecommendation(item:Recommendation,status:"in_progress"|"completed"|"needs_review"){
  setSaving(true);setError("");setNotice("");
  const{error:e}=await db.from("expert_recommendation_actions").update({status,farmer_note:(noteDrafts[item.id]||"").trim()||null,completed_at:status==="completed"?new Date().toISOString():null}).eq("id",item.id);
  if(e)setError(e.message);else{setNotice(status==="completed"?"تکمیل توصیه ثبت شد و برای متخصص اعلان ارسال می‌شود.":status==="needs_review"?"درخواست بازبینی برای متخصص ثبت شد.":"شروع اجرای توصیه ثبت شد.");await load(farmId,weekStart);}setSaving(false);
 }
 function changeWorkDay(index:number,patch:Partial<WorkDay>){
  setWorkDays(old=>old.map(x=>x.weekday_index===index?{...x,...patch}:x));
 }
 async function saveWorkDays(){
  if(!farmId)return;
  const invalid=workDays.find(x=>x.is_working_day&&(!x.start_time||!x.end_time||x.end_time<=x.start_time));
  if(invalid){setError("ساعت پایان هر روز کاری باید بعد از ساعت شروع باشد.");return;}
  setSaving(true);setError("");setNotice("");
  try{
   const{data:user,error:userError}=await db.from("users").select("id").eq("auth_user_id",session.user.id).single();
   if(userError)throw userError;
   const rows=workDays.map(x=>({farm_id:farmId,week_start_date:weekStartKey,weekday_index:x.weekday_index,is_working_day:x.is_working_day,start_time:x.is_working_day?x.start_time:null,end_time:x.is_working_day?x.end_time:null,created_by:user.id,updated_at:new Date().toISOString()}));
   const{error:saveError}=await db.from("farm_weekly_working_hours").upsert(rows,{onConflict:"farm_id,week_start_date,weekday_index"});
   if(saveError)throw saveError;
   setNotice("روزها و ساعات کاری این هفته ذخیره شد و برای متخصص مسئول پرونده قابل مشاهده است.");
   await load(farmId,weekStart);
  }catch(e){setError(e instanceof Error?e.message:"ذخیره تنظیم برنامه انجام نشد.");}
  finally{setSaving(false);}
 }
 const tasks=actions.filter(x=>x.due_date&&x.due_date>=weekStartKey&&x.due_date<=weekEndKey);
 const overdueTasks=actions.filter(x=>x.status!=="completed"&&x.due_date&&x.due_date<weekStartKey);
 const unscheduledTasks=actions.filter(x=>x.status!=="completed"&&!x.due_date);
 const overdueRecommendations=recommendations.filter(x=>x.status!=="completed"&&x.due_on&&x.due_on<weekStartKey);
 const recommendationDay=(item:Recommendation)=>{
  if(item.due_on&&item.due_on>=weekStartKey&&item.due_on<=weekEndKey)return item.due_on;
  if(item.starts_on>=weekStartKey&&item.starts_on<=weekEndKey)return item.starts_on;
  return weekStartKey;
 };
 const done=tasks.filter(x=>x.status==="completed").length+recommendations.filter(x=>x.status==="completed").length;
 const total=tasks.length+overdueTasks.length+unscheduledTasks.length+recommendations.length;
 const shiftTaskDate=(value:string)=>setDueDate(value);
 return <section className="weekly-plan-workspace" dir="rtl">
  <div className="page-heading"><span className="eyebrow">SARINA · WEEKLY FARM ROUTINE</span><h1>برنامه هفتگی من</h1><p>برنامه روزانه مزرعه، اقدامات تأییدشده متخصص و ساعات کاری را در یک مسیر دنبال کنید.</p></div>
  {error&&<div className="notice warning" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
  {loading?<div className="empty-state">در حال دریافت برنامه مزرعه...</div>:!farms.length?<div className="empty-state"><CalendarDays size={34}/><strong>برای تنظیم برنامه، ابتدا مزرعه‌تان را ثبت کنید</strong><p>پس از ثبت مزرعه، برنامه متخصص و کارهای مزرعه در اینجا نمایش داده می‌شوند.</p></div>:<>
   <div className="weekly-toolbar">
    <label>مزرعه<select value={farmId} onChange={e=>setFarmId(e.target.value)}>{farms.map(x=><option key={x.id} value={x.id}>{x.farm_name||"مزرعه بدون نام"}</option>)}</select></label>
    <div className="weekly-progress"><span>{total.toLocaleString("fa-IR")} اقدام در این هفته</span><strong>{done.toLocaleString("fa-IR")} تکمیل‌شده</strong><div><i style={{width:(total?Math.round(done/total*100):0)+"%"}}/></div></div>
   </div>
   <div className="weekly-tabs" role="tablist" aria-label="بخش‌های برنامه هفتگی">
    <button type="button" role="tab" aria-selected={activeTab==="current"} className={activeTab==="current"?"active":""} onClick={()=>setActiveTab("current")}><CalendarDays size={16}/> هفته جاری</button>
    <button type="button" role="tab" aria-selected={activeTab==="settings"} className={activeTab==="settings"?"active":""} onClick={openSettings}><Clock3 size={16}/> تنظیم برنامه</button>
   </div>
   <div className="weekly-week-navigator">
    <button type="button" onClick={()=>changeWeek(-1)} aria-label="هفته قبل"><ChevronRight size={19}/></button>
    <div><strong>{weekLabel}</strong><small>{faDate(weekStartKey)} – {faDate(weekEndKey)}</small></div>
    <button type="button" onClick={()=>changeWeek(1)} aria-label="هفته بعد"><ChevronLeft size={19}/></button>
   </div>
   {activeTab==="current"?<>
    {(overdueTasks.length>0||overdueRecommendations.length>0||unscheduledTasks.length>0)&&<section className="weekly-overdue-actions">
     <h2>اقدامات باز و عقب‌افتاده</h2>
     {overdueRecommendations.map(item=><article className="weekly-task weekly-expert-task" key={"overdue-rec-"+item.id}>
      <span className="weekly-task-origin"><ShieldCheck size={13}/> متخصص</span><span className="weekly-task-copy"><b>{item.title}</b><small>موعد گذشته · {item.due_on?faDate(item.due_on):"بدون موعد"}</small><p>{item.instructions}</p></span>
      <div className="weekly-task-actions">{item.status==="approved"&&<button type="button" disabled={saving} onClick={()=>void updateRecommendation(item,"in_progress")}>شروع</button>}<button type="button" disabled={saving} onClick={()=>void updateRecommendation(item,"completed")}>انجام شد</button></div>
     </article>)}
     {overdueTasks.map(item=><article className="weekly-task" key={"overdue-task-"+item.id}><span className="weekly-task-copy"><b>{item.title}</b><small>کار عقب‌افتاده · موعد {item.due_date?faDate(item.due_date):"ثبت نشده"}</small></span><button type="button" disabled={saving} onClick={()=>void completeTask(item.id)}>انجام شد</button></article>)}
     {unscheduledTasks.map(item=><article className="weekly-task" key={"unscheduled-task-"+item.id}><span className="weekly-task-copy"><b>{item.title}</b><small>کار بدون موعد · {plans.find(p=>p.id===item.plan_id)?.title||"برنامه مزرعه"}</small></span><button type="button" disabled={saving} onClick={()=>void completeTask(item.id)}>انجام شد</button></article>)}
    </section>}
    <div className="weekly-days">{weekDays.map((day,index)=>{const k=dateKey(day),dayTasks=tasks.filter(x=>x.due_date===k),dayRecommendations=recommendations.filter(x=>recommendationDay(x)===k);return <article className={"weekly-day "+(k===dateKey(new Date())?"is-today":"")} key={k}>
     <header><strong>{dayNames[index]}</strong><span>{faDate(k)}</span></header>
     {dayTasks.length===0&&dayRecommendations.length===0?<p className="weekly-empty">کاری ثبت نشده</p>:<>
      {dayRecommendations.map(item=><div className={"weekly-task weekly-expert-task "+(item.status==="completed"?"done":"")} key={item.id}>
       <span className="weekly-task-origin"><ShieldCheck size={13}/> متخصص</span><span className="weekly-task-copy"><b>{item.title}</b><small>{priorityLabel(item.priority)} · {item.status==="completed"?"تکمیل‌شده":item.status==="needs_review"?"در انتظار بازبینی":item.status==="in_progress"?"در حال اجرا":"در انتظار اجرا"}</small></span>
       {item.status!=="completed"&&item.status!=="needs_review"&&<div className="weekly-task-actions"><button type="button" disabled={saving} onClick={()=>void updateRecommendation(item,"in_progress")}>شروع</button><button type="button" disabled={saving} onClick={()=>void updateRecommendation(item,"completed")}>انجام شد</button><button type="button" disabled={saving} onClick={()=>void updateRecommendation(item,"needs_review")}>بازبینی</button></div>}
      </div>)}
      {dayTasks.map(item=><div className={"weekly-task "+(item.status==="completed"?"done":"")} key={item.id}><button type="button" className="weekly-task-check" disabled={saving||item.status==="completed"} onClick={()=>void completeTask(item.id)} aria-label="ثبت انجام کار"><CheckCircle2 size={18}/></button><span className="weekly-task-copy"><b>{item.title}</b><small>کار مزرعه · {item.status==="completed"?"انجام‌شده":"در انتظار انجام"}</small></span></div>)}
     </>}
    </article>;})}</div>
    <section className="weekly-personal-tasks">
     <div className="weekly-section-heading"><div><span className="eyebrow">FARM TASKS</span><h2>افزودن کار مزرعه</h2><p>کارهای شخصی را به برنامه فعال مزرعه متصل کنید.</p></div></div>
     <form className="weekly-add-form" onSubmit={addTask}><div><strong>کار جدید</strong><small>به برنامه بهبود فعلی اضافه می‌شود.</small></div><select aria-label="برنامه مرتبط" value={planId} onChange={e=>setPlanId(e.target.value)} required><option value="">انتخاب برنامه</option>{plans.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select><input aria-label="عنوان کار" value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="مثلاً بازدید و بررسی رطوبت خاک" maxLength={180} required/><input aria-label="موعد انجام" type="date" min={weekStartKey} max={weekEndKey} value={dueDate} onChange={e=>shiftTaskDate(e.target.value)} required/><button className="primary-button" disabled={saving||!plans.length||!taskTitle.trim()}><Plus size={15}/> افزودن کار</button></form>
     {!plans.length&&<div className="notice warning">برنامه بهبود شخصی فعالی ندارید. توصیه‌های متخصص در همین برنامه نمایش داده می‌شوند و برای افزودن کار شخصی باید ابتدا برنامه بهبود بسازید.</div>}
    </section>
    <div className="weekly-footnote">اقدامات متخصص فقط پس از تأیید نهایی او در این برنامه نمایش داده می‌شوند. کشاورز می‌تواند اجرا، نتیجه یا درخواست بازبینی را ثبت کند؛ وضعیت برای متخصص مسئول پرونده قابل پیگیری است.</div>
   </>:<section className="weekly-settings-panel">
    <div className="weekly-section-heading"><div><span className="eyebrow">WORKING HOURS</span><h2>روزها و ساعات کاری مزرعه</h2><p>روزهایی را که امکان اجرای برنامه دارید انتخاب کنید. متخصص با توجه به این زمان‌ها اقدامات هفته را آماده می‌کند.</p></div></div>
    <div className="weekly-working-days">{workDays.map((day,index)=><article className={"weekly-working-day "+(day.is_working_day?"enabled":"")} key={day.weekday_index}>
     <label className="weekly-working-toggle"><input type="checkbox" checked={day.is_working_day} onChange={e=>changeWorkDay(index,{is_working_day:e.target.checked})}/><strong>{dayNames[index]}</strong></label>
     {day.is_working_day?<div className="weekly-time-range"><label>از<input type="time" value={day.start_time} onChange={e=>changeWorkDay(index,{start_time:e.target.value})}/></label><label>تا<input type="time" value={day.end_time} onChange={e=>changeWorkDay(index,{end_time:e.target.value})}/></label></div>:<small className="weekly-day-off">روز غیرکاری</small>}
    </article>)}</div>
    <div className="weekly-settings-actions"><span>تنظیمات فقط برای همین هفته و همین مزرعه ذخیره می‌شود.</span><button type="button" className="primary-button" disabled={saving} onClick={()=>void saveWorkDays()}>{saving?"در حال ذخیره…":"ذخیره ساعات کاری"}</button></div>
   </section>}
  </>}
 </section>;
}
