import {useCallback,useEffect,useMemo,useState} from "react";
import {Activity,Award,CalendarDays,CheckCircle2,ChevronLeft,ChevronRight,ClipboardList,FolderOpen,Map as MapIcon,RefreshCw,Search,TrendingUp,X} from "lucide-react";
import type {Session} from "@supabase/supabase-js";
import {supabase} from "./lib/supabase";
import {SpecialistFarmMapView} from "./components/FarmerMapFirstHome";
import FarmEnvironmentalAssessment from "./FarmEnvironmentalAssessment";
import SpecialistFarmAchievements from "./components/SpecialistFarmAchievements";
import ExpertWeeklyPlanner from "./components/ExpertWeeklyPlanner";
import ExportInquiryWorkspace from "./components/ExportInquiryWorkspace";

type SupervisedFarm={
 service_contract_id:string;farm_id:string;farmer_user_id:string;farm_name:string;
 total_area:number|null;area_unit:string;country_id:string|null;contract_status:string;
 service_start_at:string|null;service_end_at:string|null;active_plan_count:number;
 overdue_action_count:number;actions_due_this_week_count:number;
 latest_productivity_measurement_at:string|null;latest_farm_observation_at:string|null;
 access_source?:"service_contract"|"accepted_case";
};
type Measurement={
 farm_id:string;farm_name:string;metric_code:string;label_fa:string|null;label_en:string|null;
 default_unit:string|null;observed_at:string;period_start:string|null;period_end:string|null;
 metric_value:number|string;unit_code:string;source_type:string;confidence_score:number|null;
 quality_label:string;notes:string|null;
};
type ScheduledAction={
 action_id:string;plan_id:string;farm_id:string;farm_name:string;farmer_user_id:string;
 plan_title:string;plan_origin:string;plan_priority:string;plan_status:string;
 requires_expert_review:boolean;action_title:string;action_description:string|null;
 due_date:string|null;action_status:string;completed_at:string|null;outcome_notes:string|null;
 is_overdue:boolean;is_due_this_week:boolean;
};
const faDate=(value:string|null|undefined)=>value?new Date(value).toLocaleDateString("fa-IR"):"ثبت نشده";
const priorityText=(value:string)=>({urgent:"فوری",high:"زیاد",normal:"عادی",low:"کم"} as Record<string,string>)[value]||value;
const unitText=(value:string)=>value||"واحد ثبت نشده";

export default function SpecialistWorkspace({session,profileId,sarinaUserId,verified=false,embedded=false,assignments=[],onOpenCase}:{session:Session;profileId?:string|null;sarinaUserId:string;verified?:boolean;onOpenGreenCredits?:()=>void;embedded?:boolean;assignments?:any[];onOpenCase?:(assignment:any)=>void}){
 const[farms,setFarms]=useState<SupervisedFarm[]>([]);
 const[measurements,setMeasurements]=useState<Measurement[]>([]);
 const[actions,setActions]=useState<ScheduledAction[]>([]);
 const[,setUrgentFarmIds]=useState<string[]>([]);
 const[selectedFarm,setSelectedFarm]=useState("");
 const[farmSearch,setFarmSearch]=useState("");
 const[farmSearchOpen,setFarmSearchOpen]=useState(false);
 const[selectedGroup,setSelectedGroup]=useState<"suggested"|"supervised">("suggested");
 const[selectedMetric,setSelectedMetric]=useState("");
 const[loading,setLoading]=useState(true);
 const[refreshing,setRefreshing]=useState(false);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");

 const load=useCallback(async()=>{
  if(!supabase)return;
  setError("");setNotice("");
  const client=supabase as any;
  const [farmResult,measurementResult,actionResult,assignmentResult]=await Promise.all([
   client.from("expert_supervised_farm_dashboard").select("*").order("farm_name",{ascending:true}),
   client.from("expert_farm_productivity_timeline").select("*").order("observed_at",{ascending:false}).limit(600),
   client.from("expert_farm_action_schedule").select("*").order("due_date",{ascending:true}).limit(300),
   profileId&&verified?client.from("expert_request_assignments").select("id,request_id,assignment_status,responded_at,offered_at").eq("expert_profile_id",profileId).eq("assignment_status","accepted").limit(100):Promise.resolve({data:[],error:null})
  ]);
  const problems=[farmResult.error,measurementResult.error,actionResult.error,assignmentResult.error].filter(Boolean);
  let supervised=(farmResult.data??[]) as SupervisedFarm[];
  if(farmResult.error){setError("دریافت فهرست مزارع تحت نظارت ممکن نشد: "+farmResult.error.message);supervised=[];}
  // Accepted case assignments also grant read-only access to the linked farm,
  // even when a separate service contract has not yet been created.
  const requestIds=[...new Set((assignmentResult.data??[]).map((row:any)=>row.request_id).filter(Boolean))] as string[];
  if(requestIds.length){
   const requests=await client.from("expert_requests").select("id,farm_id,requester_user_id,status").in("id",requestIds).not("farm_id","is",null).not("status","in","(resolved,closed,cancelled,completed)");
   if(requests.error){setNotice("دریافت پرونده‌های پذیرفته‌شده ممکن نشد: "+requests.error.message);}
   else{
    const eligible=(requests.data??[]) as Array<{id:string;farm_id:string;requester_user_id:string;status:string}>;
    const missingFarmIds=[...new Set(eligible.map(row=>row.farm_id).filter(id=>!supervised.some(farm=>farm.farm_id===id)))];
    if(missingFarmIds.length){
     const farmRows=await client.from("farms").select("id,farm_name,total_area,area_unit,country_id").in("id",missingFarmIds);
     if(farmRows.error)setNotice("نقشه بعضی پرونده‌های پذیرفته‌شده در محدوده مجاز بارگذاری نشد: "+farmRows.error.message);
     else{
      const assignmentByFarm=new Map<string,typeof eligible[number]>();
      for(const row of eligible)if(!assignmentByFarm.has(row.farm_id))assignmentByFarm.set(row.farm_id,row);
      const caseFarms=(farmRows.data??[]).map((farm:any)=>{
       const request=assignmentByFarm.get(farm.id);if(!request)return null;
       return {service_contract_id:request.id,farm_id:farm.id,farmer_user_id:request.requester_user_id,farm_name:farm.farm_name,total_area:farm.total_area,area_unit:farm.area_unit,country_id:farm.country_id,contract_status:"case_assigned",service_start_at:null,service_end_at:null,active_plan_count:0,overdue_action_count:0,actions_due_this_week_count:0,latest_productivity_measurement_at:null,latest_farm_observation_at:null,access_source:"accepted_case" as const};
      }).filter(Boolean) as SupervisedFarm[];
      supervised=[...supervised,...caseFarms];
     }
    }
   }
  }
  if(assignmentResult.error)setNotice("فهرست پرونده‌های ارجاع‌شده در دسترس نیست: "+assignmentResult.error.message);
  const uniqueFarms=supervised.filter((farm,index,array)=>array.findIndex(item=>item.farm_id===farm.farm_id)===index);
  setFarms(uniqueFarms);
  const farmIds=uniqueFarms.map(farm=>farm.farm_id);
  if(farmIds.length){
   const urgentCases=await client.from("expert_requests").select("farm_id,priority").in("farm_id",farmIds).in("status",["submitted","assigned","in_progress","waiting_user"]).in("priority",["urgent","critical"]);
   setUrgentFarmIds(urgentCases.error?[]:[...new Set((urgentCases.data??[]).map((row:any)=>row.farm_id).filter(Boolean))] as string[]);
  }else setUrgentFarmIds([]);
  setSelectedFarm(current=>uniqueFarms.some(farm=>farm.farm_id===current)?current:(uniqueFarms[0]?.farm_id||""));
  if(measurementResult.error){setMeasurements([]);setNotice(old=>old||"اطلاعات نمودار بهره‌وری در دسترس نیست: "+measurementResult.error.message);}
  else setMeasurements((measurementResult.data??[]) as Measurement[]);
  if(actionResult.error){setActions([]);setNotice(old=>old||"برنامه اقدامات بارگذاری نشد: "+actionResult.error.message);}
  else setActions((actionResult.data??[]) as ScheduledAction[]);
  if(!farmResult.error&&!problems.length)setNotice(old=>old||"اطلاعات از قراردادهای معتبر و پرونده‌های پذیرفته‌شده SARINA دریافت شد.");
  setLoading(false);setRefreshing(false);
 },[]);

 useEffect(()=>{setLoading(true);void load();},[session.user.id,load]);

 const suggestedFarms=useMemo(()=>farms.filter(f=>f.access_source==="accepted_case"),[farms]);
 const supervisedFarms=useMemo(()=>farms.filter(f=>f.access_source!=="accepted_case"),[farms]);
 const activeGroupFarms=selectedGroup==="suggested"?suggestedFarms:supervisedFarms;
 const activeFarmId=activeGroupFarms.some(f=>f.farm_id===selectedFarm)?selectedFarm:(activeGroupFarms[0]?.farm_id||"");
 const activeFarm=activeGroupFarms.find(f=>f.farm_id===activeFarmId)||null;
 const farmSearchResults=useMemo(()=>{
  const query=farmSearch.trim().toLocaleLowerCase();
  if(!query)return [];
  return activeGroupFarms.filter(f=>[f.farm_name,f.farm_id,f.farmer_user_id].some(value=>String(value||"").toLocaleLowerCase().includes(query))).slice(0,8);
 },[activeGroupFarms,farmSearch]);
 const activeFarmIndex=activeGroupFarms.findIndex(f=>f.farm_id===activeFarmId);
 const changeGroup=(group:"suggested"|"supervised")=>{setSelectedGroup(group);const next=group==="suggested"?suggestedFarms:supervisedFarms;setSelectedFarm(next[0]?.farm_id||"");};
 const shiftFarm=(direction:number)=>{const next=activeGroupFarms[activeFarmIndex+direction];if(next)setSelectedFarm(next.farm_id);};
 const farmMeasurements=useMemo(()=>measurements.filter(m=>m.farm_id===activeFarmId),[measurements,activeFarmId]);
 const metrics=useMemo(()=>Array.from(new Map(farmMeasurements.map(m=>[m.metric_code,{code:m.metric_code,label:m.label_fa||m.label_en||m.metric_code,unit:m.unit_code||m.default_unit||""}])).values()),[farmMeasurements]);
 const metricCode=metrics.some(m=>m.code===selectedMetric)?selectedMetric:(metrics[0]?.code||"");
 const chartRows=useMemo(()=>farmMeasurements.filter(m=>m.metric_code===metricCode).slice().sort((a,b)=>new Date(a.observed_at).getTime()-new Date(b.observed_at).getTime()).slice(-24),[farmMeasurements,metricCode]);
 const chartPoints=useMemo(()=>{
  if(!chartRows.length)return "";
  const values=chartRows.map(r=>Number(r.metric_value)).filter(Number.isFinite);
  if(!values.length)return "";
  const min=Math.min(...values),max=Math.max(...values),range=max-min||1;
  return chartRows.map((r,i)=>{
   const x=30+(i*(540/Math.max(chartRows.length-1,1)));
   const y=166-((Number(r.metric_value)-min)/range)*126;
   return x.toFixed(1)+","+y.toFixed(1);
  }).join(" ");
 },[chartRows]);
 const summary=useMemo(()=>{
  const supervisedIds=new Set(supervisedFarms.map(f=>f.farm_id));
  const overdue=actions.filter(a=>supervisedIds.has(a.farm_id)&&a.is_overdue&&a.action_status!=="completed");
  const due=actions.filter(a=>supervisedIds.has(a.farm_id)&&a.is_due_this_week&&a.action_status!=="completed");
  const stale=supervisedFarms.filter(f=>!f.latest_farm_observation_at||Date.now()-new Date(f.latest_farm_observation_at).getTime()>14*86400000);
  return {overdue,due,stale};
 },[actions,supervisedFarms]);
 const handleRefresh=async()=>{setRefreshing(true);await load();};

 return <section className="specialist-workspace" dir="rtl">
  {!embedded&&<div className="specialist-heading">
   <div><span className="eyebrow">SARINA · Farm Productivity Intelligence</span><h1>داشبورد متخصص</h1><p>نمای مزارع پیشنهادی و تحت نظارت، پرونده مزرعه و روند بهره‌وری.</p></div>
   <button className="specialist-refresh" onClick={()=>void handleRefresh()} disabled={loading||refreshing}><RefreshCw size={15} className={refreshing?"spin":""}/>{refreshing?"در حال به‌روزرسانی":"به‌روزرسانی اطلاعات"}</button>
  </div>}
  {error&&<div className="notice warning" role="alert">{error}</div>}
  {notice&&!error&&<div className="specialist-data-note"><CheckCircle2 size={15}/>{notice}</div>}
  {loading?<div className="empty-state">در حال دریافت مزارع و برنامه‌های تحت نظارت...</div>:<>
    <section className="specialist-dashboard-card" aria-label="جست‌وجوی مزارع" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:16,background:"var(--expert-surface, #fff)",marginBottom:16}}>
     <div className="specialist-dashboard-card-title" style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,color:"#36764a"}}><Search size={19}/><h2>جست‌وجوی مزارع</h2></div>
     
     <div className="specialist-farm-search-field">
      <Search size={18} aria-hidden="true"/>
      <input id="specialist-farm-search-input" aria-label="جست‌وجوی مزارع" type="search" value={farmSearch} onChange={event=>{setFarmSearch(event.target.value);setFarmSearchOpen(true);}} onFocus={()=>setFarmSearchOpen(true)} placeholder="نام مزرعه، شناسه مزرعه یا شناسه کشاورز..." autoComplete="off"/>
      {farmSearch&&<button type="button" onClick={()=>{setFarmSearch("");setFarmSearchOpen(false);}} aria-label="پاک کردن جست‌وجو"><X size={16}/></button>}
     </div>
     {farmSearchOpen&&farmSearch.trim()&&<div className="specialist-farm-search-results" role="listbox" aria-label="نتایج جست‌وجوی مزارع">
      {farmSearchResults.length?farmSearchResults.map(f=><button type="button" role="option" aria-selected={f.farm_id===activeFarmId} key={f.farm_id} onClick={()=>{setSelectedFarm(f.farm_id);setFarmSearch(f.farm_name);setFarmSearchOpen(false);}}>
       <strong>{f.farm_name||"مزرعه بدون نام"}</strong><small>شناسه مزرعه: {f.farm_id.slice(0,8)} · شناسه کشاورز: {f.farmer_user_id.slice(0,8)}</small>
      </button>):<p>مزرعه‌ای با این نام یا شناسه در این فهرست پیدا نشد.</p>}
     </div>}
    </section>
    <section className="specialist-dashboard-card specialist-map-groups" dir="rtl" aria-label="فیلتر مزارع" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:12,background:"var(--expert-surface, #fff)",marginBottom:16}}>
     <div className="specialist-map-switcher-tabs" role="tablist" aria-label="فیلتر مزارع نقشه">
      <button type="button" role="tab" aria-selected={selectedGroup==="suggested"} className={selectedGroup==="suggested"?"active":""} onClick={()=>{changeGroup("suggested");setFarmSearch("");setFarmSearchOpen(false);}}><span className="specialist-map-filter-title" style={{display:"inline-flex",alignItems:"center",gap:6}}><ClipboardList size={15}/> درخواست‌های مطالعه</span><strong className="specialist-map-filter-count">{suggestedFarms.length.toLocaleString("fa-IR")}</strong></button>
      <button type="button" role="tab" aria-selected={selectedGroup==="supervised"} className={selectedGroup==="supervised"?"active":""} onClick={()=>{changeGroup("supervised");setFarmSearch("");setFarmSearchOpen(false);}} title="مزارعی که قرارداد خدمات آن‌ها با توافق طرفین فعال شده است"><span className="specialist-map-filter-title"><FolderOpen size={15}/> مزارع تحت قرارداد</span><strong className="specialist-map-filter-count">{supervisedFarms.length.toLocaleString("fa-IR")}</strong></button>
     </div>
    </section>

    <section className="specialist-dashboard-card specialist-map-card" aria-label="نقشه ایزومتریک مزارع" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:12,background:"var(--expert-surface, #fff)",marginBottom:16}}>
     <div className="specialist-dashboard-card-title" style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,color:"#36764a"}}><MapIcon size={19}/><h2>نقشه ایزومتریک مزارع</h2></div>
    <div className="specialist-map-stage" dir="rtl">
     <SpecialistFarmMapView farmId={activeFarmId} stage={selectedGroup}/>
     <nav className="specialist-map-pager-bottom" aria-label="ورق‌زدن نقشه مزارع" dir="ltr">
      <button type="button" onClick={()=>shiftFarm(-1)} disabled={activeFarmIndex<=0} aria-label="مزرعه قبلی"><ChevronLeft size={19}/></button>
      <span>{activeGroupFarms.length?((activeFarmIndex+1).toLocaleString("fa-IR")+" از "+activeGroupFarms.length.toLocaleString("fa-IR")):"۰ مزرعه"}</span>
      <button type="button" onClick={()=>shiftFarm(1)} disabled={activeFarmIndex<0||activeFarmIndex>=activeGroupFarms.length-1} aria-label="مزرعه بعدی"><ChevronRight size={19}/></button>
     </nav>
    </div>
    </section>
    
    <section className="specialist-dashboard-card specialist-productivity-section" aria-label="نمودار بهره‌وری" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:16,background:"var(--expert-surface, #fff)",marginBottom:16,width:"min(100%, 560px)",maxWidth:"100%",marginRight:"auto",marginLeft:0,boxSizing:"border-box"}}>
     <div className="specialist-dashboard-card-title" style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,color:"#36764a"}}><TrendingUp size={19}/><h2>نمودار بهره‌وری</h2></div>
     <article className="specialist-panel specialist-chart-panel">
       <div className="specialist-panel-head"><div><span className="eyebrow">روند اندازه‌گیری‌ها</span><h2>نمودار بهره‌وری مزرعه</h2></div><span className="specialist-panel-icon"><TrendingUp size={18}/></span></div>
       {metrics.length>0&&<label className="specialist-metric-select">شاخص مورد بررسی<select value={metricCode} onChange={e=>setSelectedMetric(e.target.value)}>{metrics.map(m=><option key={m.code} value={m.code}>{m.label} · {m.unit}</option>)}</select></label>}
       {chartRows.length<2?<div className="specialist-chart-empty"><Activity size={25}/><strong>برای رسم روند، دست‌کم دو اندازه‌گیری لازم است.</strong><span>پس از ثبت داده‌های دوره‌ای، نمودار رشد اینجا نمایش داده می‌شود.</span></div>:<>
        <div className="specialist-chart-value"><strong>{Number(chartRows[chartRows.length-1].metric_value).toLocaleString("fa-IR")}</strong><span>{unitText(chartRows[chartRows.length-1].unit_code)}</span></div>
        <svg className="specialist-line-chart" viewBox="0 0 600 190" role="img" aria-label="نمودار روند اندازه‌گیری شاخص بهره‌وری">
         <defs><linearGradient id="specialist-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#6d9c72" stopOpacity=".25"/><stop offset="100%" stopColor="#6d9c72" stopOpacity="0"/></linearGradient></defs>
         {[40,82,124,166].map(y=><line key={y} x1="30" x2="570" y1={y} y2={y} stroke="#e8eee7" strokeDasharray="4 5"/>)} 
         <polyline points={chartPoints} fill="none" stroke="#3d7955" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
         {chartRows.map((r,i)=>{const x=30+(i*(540/Math.max(chartRows.length-1,1)));const vals=chartRows.map(z=>Number(z.metric_value)).filter(Number.isFinite);const min=Math.min(...vals),range=Math.max(...vals)-min||1;const y=166-((Number(r.metric_value)-min)/range)*126;return <circle key={r.observed_at+i} cx={x} cy={y} r="4" fill="#fff" stroke="#3d7955" strokeWidth="2"/>;})}
        </svg>
        <div className="specialist-chart-dates"><span>{faDate(chartRows[0].observed_at)}</span><span>{faDate(chartRows[chartRows.length-1].observed_at)}</span></div>
        <p className="specialist-chart-note">نقاط نمودار از اندازه‌گیری‌های ثبت‌شده می‌آیند؛ این روند به‌تنهایی اثبات‌کننده اثر یک اقدام خاص نیست.</p>
       </>}
       {metrics.length===0&&<div className="specialist-chart-empty"><Activity size={25}/><strong>هنوز اندازه‌گیری بهره‌وری ثبت نشده است.</strong><span>با ثبت خط پایه و اندازه‌گیری‌های دوره‌ای، نمودار فعال می‌شود.</span></div>}
      </article>
    </section>
    
    <details className="specialist-dashboard-card specialist-summary-card" aria-label="خلاصه پرونده" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:16,background:"var(--expert-surface, #fff)",marginBottom:16}}>
     <summary className="specialist-dashboard-card-title" style={{display:"flex",alignItems:"center",gap:10,marginBottom:0,color:"#36764a",cursor:"pointer",listStyle:"none"}}><FolderOpen size={19}/><h2 style={{margin:0}}>خلاصه پرونده</h2><span style={{marginInlineStart:"auto",fontSize:12,color:"#718174"}}>برای مشاهده باز کنید⌄</span></summary>
     <div className="specialist-map-summary-content">
     {activeFarm&&<div className="specialist-farm-facts"><article className="specialist-panel">
       <div className="specialist-panel-head"><div><span className="eyebrow">پرونده مزرعه</span><h2>{activeFarm.farm_name}</h2></div><span className="specialist-panel-icon"><ClipboardList size={18}/></span></div>
       <div className="specialist-facts">
        <div><small>مساحت</small><strong>{activeFarm.total_area?Number(activeFarm.total_area).toLocaleString("fa-IR")+" "+activeFarm.area_unit:"ثبت نشده"}</strong></div>
        <div><small>شروع همکاری</small><strong>{faDate(activeFarm.service_start_at)}</strong></div>
        <div><small>آخرین اندازه‌گیری بهره‌وری</small><strong>{faDate(activeFarm.latest_productivity_measurement_at)}</strong></div>
        <div><small>آخرین مشاهده مزرعه</small><strong>{faDate(activeFarm.latest_farm_observation_at)}</strong></div>
       </div>
       <p className="specialist-panel-foot">{activeFarm.access_source==="accepted_case"?"این پرونده در مرحله مطالعه و کمک موردی است؛ بدون توافق طرفین، نظارت قراردادی آغاز نمی‌شود.":"اطلاعات این بخش از پرونده اصلی مزرعه و قرارداد خدمات خوانده می‌شود؛ تغییرات پرونده از مسیرهای مجاز SARINA ثبت می‌شوند."}</p>
      </article></div>}
     <SpecialistFarmCaseSummary farmId={activeFarmId} actions={actions.filter(action=>action.farm_id===activeFarmId)} onActionSaved={()=>void load()}/>
     {activeFarm&&<FarmEnvironmentalAssessment key={activeFarmId} farmId={activeFarmId} farmName={activeFarm.farm_name} readOnly/>}
     {activeFarm&&<SpecialistProductAdvocacyPanel farmId={activeFarmId} farmName={activeFarm.farm_name} onSaved={()=>void load()}/>
      <ExportInquiryWorkspace mode="specialist" farmId={activeFarmId}/>}
     <div className="specialist-kpis"><article className="specialist-kpi"><span className="blue"><Activity size={19}/></span><small>مزارع نیازمند ثبت مشاهده</small><strong>{summary.stale.length.toLocaleString("fa-IR")}</strong><em>شاخص پایش پرونده‌های تحت نظارت</em></article></div>
      </div>
    </details>
    {profileId&&<section id="specialist-weekly-plan" className="specialist-dashboard-card specialist-weekly-section" aria-label="برنامه هفتگی" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:16,background:"var(--expert-surface, #fff)",marginBottom:16}}><div className="specialist-dashboard-card-title" style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,color:"#36764a"}}><CalendarDays size={19}/><h2>برنامه هفتگی</h2></div><ExpertWeeklyPlanner profileId={profileId} sarinaUserId={sarinaUserId} verified={verified} assignments={assignments} onOpenCase={onOpenCase}/></section>}
    {profileId&&activeFarm&&<section className="specialist-dashboard-card specialist-honors-card" aria-label="آلبوم افتخارات" style={{border:"1px solid var(--expert-border, #dce5dc)",borderRadius:18,padding:16,background:"var(--expert-surface, #fff)",marginBottom:16}}><div className="specialist-dashboard-card-title" style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,color:"#36764a"}}><Award size={19}/><h2>آلبوم افتخارات</h2></div><SpecialistFarmAchievements farmId={activeFarmId} farmName={activeFarm.farm_name} profileId={profileId} verified points={chartRows} metricLabel={metrics.find(m=>m.code===metricCode)?.label||metricCode||"شاخص بهره‌وری"}/></section>}
    

  </>}
 </section>;
}

type FarmCaseSummaryData={observations:any[];soil:any|null;water:any|null;recommendations:any[];cases:any[];context:any[]};
function SpecialistFarmCaseSummary({farmId,actions,onActionSaved}:{farmId:string;actions:ScheduledAction[];onActionSaved:()=>void}){
 const [data,setData]=useState<FarmCaseSummaryData>({observations:[],soil:null,water:null,recommendations:[],cases:[],context:[]});
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase||!farmId){setLoading(false);return;}
   setLoading(true);setError("");
   const db=supabase as any;
   const [obs,soil,water,recs,cases,context]=await Promise.all([
    db.from("farm_observations").select("id,observation_type,observed_at,description,severity").eq("farm_id",farmId).order("observed_at",{ascending:false}).limit(4),
    db.from("soil_tests").select("id,sampled_at,soil_texture,ph,ec_ds_m,organic_matter_pct,calcium_carbonate_pct").eq("farm_id",farmId).order("sampled_at",{ascending:false}).limit(1),
    db.from("water_tests").select("id,sampled_at,water_source,ph,ec_ds_m,tds_mg_l,sar,chloride_mg_l").eq("farm_id",farmId).order("sampled_at",{ascending:false}).limit(1),
    db.from("farm_recommendations").select("id,title,recommendation_text,recommendation_type,confidence_level,risk_level,status,valid_until,created_at,requires_expert_review").eq("farm_id",farmId).in("status",["suggested","accepted","in_progress","needs_review"]).order("created_at",{ascending:false}).limit(8),
    db.from("expert_requests").select("id,subject,problem_description,priority,status,created_at").eq("farm_id",farmId).in("status",["submitted","assigned","in_progress","waiting_user"]).order("created_at",{ascending:false}).limit(4),
    db.from("farm_productivity_context_observations").select("id,factor_code,numeric_value,text_value,unit_code,observed_at,source_type,quality_label,confidence_score,notes").eq("farm_id",farmId).order("observed_at",{ascending:false}).limit(20)
   ]);
   if(!active)return;
   const failures=[obs.error,soil.error,water.error,recs.error,cases.error,context.error].filter(Boolean);
   if(failures.length)setError("بخشی از داده‌های پرونده به‌دلیل محدودیت دسترسی یا نبود منبع بارگذاری نشد؛ اطلاعات موجود نمایش داده شده است.");
   setData({observations:obs.error?[]:obs.data||[],soil:soil.error?null:soil.data?.[0]||null,water:water.error?null:water.data?.[0]||null,recommendations:recs.error?[]:recs.data||[],cases:cases.error?[]:cases.data||[],context:context.error?[]:context.data||[]});
   setLoading(false);
  }
  void load();return()=>{active=false;};
 },[farmId]);
 const value=(v:any,unit="")=>v===null||v===undefined||v===""?"ثبت نشده":String(v)+(unit?" "+unit:"");
 const severity=(v:string)=>({critical:"بحرانی",high:"زیاد",medium:"متوسط",low:"کم"} as Record<string,string>)[v]||v||"ثبت نشده";
 const date=(v:string)=>v?faDate(v):"تاریخ ثبت نشده";
 const shortText=(v:any,max=190)=>{const text=String(v||"").replace(/\s+/g," ").trim();return text.slice(0,max)+(text.length>max?"…":"");};
 const priorityRank=(v:string)=>(({critical:0,urgent:0,high:1,medium:2,normal:2,low:3} as Record<string,number>)[String(v||"").toLowerCase()]??3);
 const secretaryItems=[
  ...data.recommendations.filter(x=>!["completed","cancelled","rejected","expired","archived"].includes(String(x.status||"").toLowerCase())).map(x=>({key:"rec-"+x.id,rank:Math.min(priorityRank(x.risk_level),x.requires_expert_review?1:3),sortDate:x.valid_until||x.created_at||"",title:x.title||"راهکار پیشنهادی SARINA",body:shortText(x.recommendation_text),state:x.requires_expert_review||x.status==="needs_review"?"نیازمند بازبینی متخصص":x.status==="accepted"?"پذیرفته‌شده":x.status==="in_progress"?"در حال اجرا":"پیشنهاد اولیه",date:x.valid_until?("اعتبار تا "+date(x.valid_until)):""})),
  ...data.observations.map(x=>({key:"obs-"+x.id,rank:priorityRank(x.severity),sortDate:"",title:x.observation_type||"مشاهده مزرعه",body:shortText(x.description,150),state:"شدت "+severity(x.severity),date:date(x.observed_at)})),
  ...data.cases.filter(x=>!["completed","cancelled","resolved","closed","withdrawn","rejected","archived"].includes(String(x.status||"").toLowerCase())).map(x=>({key:"case-"+x.id,rank:priorityRank(x.priority),sortDate:"",title:x.subject||"درخواست مرتبط با مزرعه",body:shortText(x.problem_description,150),state:x.status==="waiting_user"?"منتظر پاسخ کشاورز":x.status==="submitted"?"در انتظار بررسی متخصص":x.status==="assigned"||x.status==="in_progress"?"در حال پیگیری":priorityText(x.priority||"normal"),date:date(x.created_at)})),
  ...actions.filter(x=>["planned","in_progress"].includes(x.action_status)).map(x=>({key:"action-"+x.action_id,rank:x.is_overdue?0:priorityRank(x.plan_priority),sortDate:x.due_date||"",title:x.action_title||x.plan_title,body:shortText(x.action_description,150),state:x.is_overdue?"اقدام عقب‌افتاده":x.action_status==="in_progress"?"در حال اجرا":"در برنامه عملیاتی",date:x.due_date?("موعد "+date(x.due_date)):""}))
 ].sort((a,b)=>a.rank-b.rank||((a.sortDate||"9999").localeCompare(b.sortDate||"9999")));
 const seenSecretaryItems=new Set<string>();
 const topSecretaryItems=secretaryItems.filter(item=>{
  const key=(item.title+" "+item.body).replace(/\s+/g," ").trim().toLocaleLowerCase();
  if(!key||seenSecretaryItems.has(key))return false;
  seenSecretaryItems.add(key);return true;
 }).slice(0,4);
 const soilSentence=data.soil?["خاک",data.soil.soil_texture?("بافت "+data.soil.soil_texture):"",data.soil.ph!=null?("pH "+data.soil.ph):"",data.soil.ec_ds_m!=null?("EC "+data.soil.ec_ds_m+" dS/m"):"",data.soil.calcium_carbonate_pct!=null?("آهک "+data.soil.calcium_carbonate_pct+"٪"):""].filter(Boolean).join("؛ "):"آزمایش خاک ثبت نشده است";
 const waterSentence=data.water?["آب",data.water.water_source||"",data.water.ph!=null?("pH "+data.water.ph):"",data.water.ec_ds_m!=null?("EC "+data.water.ec_ds_m+" dS/m"):"",data.water.sar!=null?("SAR "+data.water.sar):""].filter(Boolean).join("؛ "):"آزمایش آب ثبت نشده است";
 const analyticalInsights=(()=>{
  const items:Array<{key:string;level:"urgent"|"review"|"info";title:string;reason:string;evidence:string;next:string}>=[];
  const now=Date.now(),yearMs=365*86400000;
  if(!data.soil)items.push({key:"soil-missing",level:"review",title:"خلأ اطلاعات آزمایش خاک",reason:"بدون آزمایش معتبر خاک، ارزیابی تغذیه، شوری و محدودیت‌های خاک با اطمینان کافی ممکن نیست.",evidence:"در پرونده آزمایش خاک ثبت نشده است.",next:"بررسی کنید آیا نمونه‌برداری لازم است و در صورت نیاز آزمایش خاک ثبت شود."});
  else if(data.soil.sampled_at&&now-new Date(data.soil.sampled_at).getTime()>yearMs)items.push({key:"soil-stale",level:"review",title:"بازبینی تازگی آزمایش خاک",reason:"آخرین آزمایش خاک بیش از یک سال قدمت دارد؛ ممکن است وضعیت فعلی مزرعه را کامل نشان ندهد.",evidence:"تاریخ نمونه‌برداری: "+date(data.soil.sampled_at),next:"متخصص تناسب آزمایش قبلی با وضعیت فعلی و نیاز به نمونه‌برداری مجدد را ارزیابی کند."});
  if(!data.water)items.push({key:"water-missing",level:"review",title:"خلأ اطلاعات کیفیت آب",reason:"بدون داده آزمایش آب، بررسی اثر احتمالی کیفیت آب بر خاک و گیاه ناقص می‌ماند.",evidence:"در پرونده آزمایش آب ثبت نشده است.",next:"منبع آب و نیاز به آزمایش EC، SAR و یون‌های اصلی بررسی شود."});
  else if(data.water.sampled_at&&now-new Date(data.water.sampled_at).getTime()>yearMs)items.push({key:"water-stale",level:"review",title:"بازبینی تازگی آزمایش آب",reason:"آخرین آزمایش آب بیش از یک سال قدمت دارد و ممکن است تغییرات منبع آب را منعکس نکند.",evidence:"تاریخ نمونه‌برداری: "+date(data.water.sampled_at),next:"متخصص اعتبار فعلی آزمایش را بررسی کند و در صورت تغییر منبع یا شرایط، نمونه جدید درخواست شود."});
  const severe=data.observations.filter(o=>["critical","high"].includes(String(o.severity||"").toLowerCase())&&o.observed_at&&now-new Date(o.observed_at).getTime()<=30*86400000);
  if(severe.length>=2)items.push({key:"repeated-severe-observations",level:"urgent",title:"چند مشاهده با شدت بالا در بازه اخیر",reason:"تکرار مشاهدات شدید می‌تواند نیازمند بازبینی سریع‌تر روند پرونده باشد؛ این الگو به‌تنهایی علت را مشخص نمی‌کند.",evidence:severe.length+" مشاهده با شدت زیاد یا بحرانی در ۳۰ روز اخیر ثبت شده است.",next:"متخصص مشاهدات را کنار هم بررسی کند و در صورت نیاز اطلاعات تکمیلی یا بازدید درخواست کند."});
  const pending=data.recommendations.filter(x=>x.requires_expert_review||x.status==="needs_review");
  if(pending.length)items.push({key:"recommendations-review",level:"review",title:"پیشنهادهای نیازمند بازبینی متخصص",reason:"برخی پیشنهادهای ثبت‌شده هنوز به ارزیابی تخصصی نیاز دارند و نباید به‌عنوان دستور اجرایی تلقی شوند.",evidence:pending.length+" پیشنهاد نیازمند بازبینی است.",next:"مبنای شواهد، ریسک و اعتبار زمانی هر پیشنهاد بررسی و تصمیم متخصص ثبت شود."});
  const overdue=actions.filter(x=>x.is_overdue&&x.action_status!=="completed"&&x.action_status!=="cancelled");
  if(overdue.length)items.push({key:"overdue-actions",level:"urgent",title:"اقدام عملیاتی عقب‌افتاده",reason:"تأخیر در اقدام ممکن است پیگیری مسئله را مختل کند؛ ابتدا مشخص شود هنوز لازم و قابل اجراست یا خیر.",evidence:overdue.length+" اقدام از موعد خود گذشته است.",next:"متخصص موعد و ضرورت اقدام را بازبینی و در صورت نیاز برنامه را اصلاح کند."});
  const latestContext=data.context[0];
  if(latestContext)items.push({key:"context-freshness",level:"info",title:"داده‌های زمینه‌ای مزرعه در تحلیل لحاظ شده‌اند",reason:"اطلاعات زمینه‌ای ثبت‌شده می‌تواند در کنار آزمایش‌ها و مشاهدات، تصویر کامل‌تری از شرایط مزرعه بسازد.",evidence:"آخرین عامل ثبت‌شده: "+String(latestContext.factor_code||"نامشخص")+" · "+date(latestContext.observed_at),next:"در صورت تغییر شرایط مزرعه، داده‌های زمینه‌ای به‌روزرسانی شوند."});
  const rank={urgent:0,review:1,info:2};
  return items.sort((a,b)=>rank[a.level]-rank[b.level]).slice(0,5);
 })();
 return <section className="specialist-case-summary" dir="rtl">
  <div className="specialist-panel-head"><div><span className="eyebrow">پرونده و تحلیل کمکی</span><h2>خلاصه وضعیت مزرعه</h2></div><span className="specialist-panel-icon"><ClipboardList size={18}/></span></div>
   <p className="specialist-case-source-note">این مزرعه نزد متخصص مسئول یک پرونده اختصاصی دارد. درخواست‌های تازه، اطلاعات تکمیلی، آزمایش‌ها، پیام‌ها و گزارش‌های کارشناسی باید به‌عنوان بخش‌ها و سوابق همان پرونده پیگیری شوند؛ نه پرونده‌های موازی برای یک مزرعه.</p>
  {!farmId?<div className="specialist-chart-empty"><ClipboardList size={25}/><strong>هنوز کشاورزی را انتخاب نکرده‌اید</strong><span>پس از انتخاب کشاورز، خلاصه پرونده، آزمایش‌ها، مشاهدات و پیشنهادهای دستیار در این بخش نمایش داده می‌شود.</span></div>:loading?<div className="specialist-chart-empty">در حال گردآوری اطلاعات پرونده…</div>:<>
   {error&&<p className="specialist-case-source-note">{error}</p>}
   <section className="specialist-case-subsection specialist-secretary-summary" aria-label="جمع‌بندی منشی پرونده">
    <b>تحلیل منشی · نکات مغفول و پیشنهاد بررسی</b>
    {analyticalInsights.length?analyticalInsights.map(item=><div className="specialist-case-row" key={item.key}><span>{item.level==="urgent"?"توجه فوری":item.level==="review"?"بازبینی":"نکته تکمیلی"}</span><div><strong>{item.title}</strong><p>{item.reason}</p><small>شواهد: {item.evidence}</small><p><b>قدم پیشنهادی:</b> {item.next}</p></div></div>):<p>در داده‌های فعلی، هشدار قاعده‌محور مشخصی پیدا نشد. این به معنی نبود مشکل نیست؛ تحلیل با ورود داده‌های تازه کامل‌تر می‌شود.</p>}
    <SpecialistSecretaryLearning farmId={farmId} insights={analyticalInsights}/>
    <p className="specialist-case-source-note">این تحلیل در نسخه فعلی بر قواعد شفاف و داده‌های ثبت‌شده تکیه دارد؛ تشخیص قطعی، انتخاب راهکار و صدور دستور اجرایی فقط با متخصص است.</p>
    <b>جمع‌بندی منشی · اولویت و اقدام بعدی</b>
    <p>{soilSentence}.</p><p>{waterSentence}.</p>
    {topSecretaryItems.length?topSecretaryItems.map((item,i)=><div className="specialist-case-row" key={item.key}><span>{i===0?"اولویت اول":i===1?"اولویت دوم":"پیگیری"}</span><div><strong>{item.title}</strong>{item.body&&<p>{item.body}</p>}<small>{item.state}{item.date?" · "+item.date:""}</small></div></div>):<p>هنوز توصیه، مشاهده یا درخواست فعالی برای اولویت‌بندی ثبت نشده است؛ با ورود اطلاعات جدید، جمع‌بندی به‌روزرسانی می‌شود.</p>}
    <p className="specialist-case-source-note">منشی فقط داده‌های ثبت‌شده را خلاصه می‌کند؛ تشخیص نهایی و تأیید اقدام با متخصص است. راهکارها تا زمان تأیید، دستور اجرایی محسوب نمی‌شوند.</p>
   </section>
   <details className="specialist-case-subsection">
    <summary>جزئیات آزمایش‌ها و سوابق پرونده</summary>
    <div className="specialist-case-facts">
     <article><b>آخرین آزمایش خاک</b>{data.soil?<><strong>{date(data.soil.sampled_at)}</strong><span>بافت: {value(data.soil.soil_texture)} · pH: {value(data.soil.ph)}</span><span>EC: {value(data.soil.ec_ds_m,"dS/m")} · ماده آلی: {value(data.soil.organic_matter_pct,"%")}</span><span>آهک: {value(data.soil.calcium_carbonate_pct,"%")}</span></>:<span>هنوز آزمایش خاکی ثبت نشده است.</span>}</article>
     <article><b>آخرین آزمایش آب</b>{data.water?<><strong>{date(data.water.sampled_at)}</strong><span>منبع: {value(data.water.water_source)} · pH: {value(data.water.ph)}</span><span>EC: {value(data.water.ec_ds_m,"dS/m")} · TDS: {value(data.water.tds_mg_l,"mg/L")}</span><span>SAR: {value(data.water.sar)} · کلر: {value(data.water.chloride_mg_l,"mg/L")}</span></>:<span>هنوز آزمایش آبی ثبت نشده است.</span>}</article>
    </div>
    <div className="specialist-case-subsection"><b>مشاهدات اخیر مزرعه</b>{data.observations.length?data.observations.map(o=><div className="specialist-case-row" key={o.id}><span>{o.observation_type||"مشاهده"}</span><div><strong>{o.description||"بدون شرح"}</strong><small>{date(o.observed_at)} · شدت {severity(o.severity)}</small></div></div>):<p>مشاهده‌ای برای این مزرعه ثبت نشده است.</p>}</div>
    <div className="specialist-case-subsection"><b>درخواست‌ها و سوابق مرتبط با پرونده واحد</b>{data.cases.length?data.cases.map(x=><div className="specialist-case-row" key={x.id}><span>{priorityText(x.priority||"normal")}</span><div><strong>{x.subject||"پرونده مشاوره"}</strong><small>{x.problem_description||"شرح تکمیلی ثبت نشده"} · {date(x.created_at)}</small></div></div>):<p>پرونده فعال دیگری در محدوده دسترسی این متخصص پیدا نشد.</p>}</div>
    <div className="specialist-case-subsection specialist-case-recommendations"><b>پیشنهادهای ثبت‌شده دستیار SARINA</b>{data.recommendations.length?data.recommendations.map(x=><div className="specialist-case-recommendation" key={x.id}><strong>{x.title}</strong><p>{x.recommendation_text}</p><small>وضعیت: {x.requires_expert_review?"نیازمند بازبینی متخصص":x.status==="accepted"?"پذیرفته‌شده":x.status==="in_progress"?"در حال اجرا":"پیشنهاد اولیه"} · اطمینان: {value(x.confidence_level)} · ریسک: {value(x.risk_level)} · اعتبار تا: {date(x.valid_until)}</small></div>):<p>هنوز پیشنهاد ثبت‌شده‌ای برای نمایش در این پرونده وجود ندارد. این بخش بدون تولید توصیه حدسی خالی می‌ماند.</p>}</div>
   </details>
   <p className="specialist-case-source-note">منابع: پرونده مزرعه، آزمایش‌های ثبت‌شده، مشاهدات کشاورز و پیشنهادهای ذخیره‌شده در SARINA. پیشنهادها جایگزین تصمیم متخصص نیستند و به‌تنهایی وارد برنامه هفتگی کشاورز نمی‌شوند.</p>
   <SpecialistWeeklyAvailability farmId={farmId}/>
   <SpecialistActionComposer farmId={farmId} onSaved={onActionSaved}/>
  </>}
 </section>;
}



type SecretaryInsight={key:string;level:"urgent"|"review"|"info";title:string;reason:string;evidence:string;next:string};
type SecretaryLearningEvent={id:string;insight_key:string;source_fingerprint:string;event_type:"decision"|"outcome";decision_event_id:string|null;decision:string|null;outcome:string|null;note:string|null;created_at:string};
function secretaryFingerprint(insight:SecretaryInsight){
 const input=insight.key+"|"+insight.evidence;
 let hash=2166136261;
 for(let i=0;i<input.length;i++){hash^=input.charCodeAt(i);hash=Math.imul(hash,16777619);}
 return insight.key+":"+((hash>>>0).toString(16).padStart(8,"0"));
}
function SpecialistSecretaryLearning({farmId,insights}:{farmId:string;insights:SecretaryInsight[]}){
 const [events,setEvents]=useState<SecretaryLearningEvent[]>([]);
 const [reviewerId,setReviewerId]=useState("");
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [outcomeNotes,setOutcomeNotes]=useState<Record<string,string>>({});
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const db=supabase as any;
 const load=useCallback(async()=>{
  if(!db||!farmId){setLoading(false);return;}
  setLoading(true);setError("");
  const [userResult,eventResult]=await Promise.all([
   db.rpc("current_sarina_user_id"),
   db.from("specialist_secretary_learning_events").select("id,insight_key,source_fingerprint,event_type,decision_event_id,decision,outcome,note,created_at").eq("farm_id",farmId).order("created_at",{ascending:false}).limit(150)
  ]);
  if(userResult.error||typeof userResult.data!=="string")setError("شناسه متخصص برای ثبت ارزیابی پیدا نشد.");
  else setReviewerId(userResult.data);
  if(eventResult.error)setError("سوابق ارزیابی منشی بارگذاری نشد؛ دسترسی متخصص یا اتصال را بررسی کنید.");
  else setEvents((eventResult.data||[]) as SecretaryLearningEvent[]);
  setLoading(false);
 },[farmId]);
 useEffect(()=>{void load();},[load]);
 const saveDecision=async(insight:SecretaryInsight,decision:"accepted"|"rejected"|"deferred"|"needs_more_info")=>{
  if(!reviewerId||!db)return;
  const fingerprint=secretaryFingerprint(insight),note=(notes[fingerprint]||"").trim();
  if(decision==="rejected"&&note.length<5){setError("برای رد پیشنهاد، لطفاً دلیل کوتاهی با حداقل ۵ نویسه ثبت کنید.");return;}
  setSaving(fingerprint);setError("");setNotice("");
  const {error:insertError}=await db.from("specialist_secretary_learning_events").insert({
   farm_id:farmId,insight_key:insight.key,source_fingerprint:fingerprint,event_type:"decision",
   decision,insight_title:insight.title,reason:insight.reason,
   evidence_snapshot:{evidence:insight.evidence,level:insight.level,rule_version:"secretary-rules-v1"},
   suggested_next_step:insight.next,note:note||null,reviewer_user_id:reviewerId
  });
  setSaving("");
  if(insertError){setError(insertError.code==="23505"?"برای همین نسخه از پیشنهاد قبلاً تصمیم ثبت شده است.":"ثبت تصمیم انجام نشد؛ ممکن است دسترسی پرونده تغییر کرده باشد.");await load();return;}
  setNotice("ارزیابی متخصص ثبت شد؛ این تصمیم به‌عنوان بازخورد ذخیره می‌شود، نه حقیقت قطعی علمی.");
  await load();
 };
 const saveOutcome=async(insight:SecretaryInsight,decisionEvent:SecretaryLearningEvent,outcome:"positive"|"no_effect"|"negative"|"mixed"|"not_observed")=>{
  if(!reviewerId||!db)return;
  const fingerprint=secretaryFingerprint(insight),note=(outcomeNotes[fingerprint]||"").trim();
  if(note.length<5){setError("برای ثبت نتیجه، شرح کوتاهی از شواهد یا وضعیت اجرا لازم است.");return;}
  setSaving(fingerprint);setError("");setNotice("");
  const {error:insertError}=await db.from("specialist_secretary_learning_events").insert({
   farm_id:farmId,insight_key:insight.key,source_fingerprint:fingerprint,event_type:"outcome",
   decision_event_id:decisionEvent.id,outcome,insight_title:insight.title,reason:insight.reason,
   evidence_snapshot:{evidence:insight.evidence,level:insight.level,rule_version:"secretary-rules-v1"},
   suggested_next_step:insight.next,note,reviewer_user_id:reviewerId
  });
  setSaving("");
  if(insertError){setError("ثبت نتیجه انجام نشد؛ دسترسی یا ارتباط را بررسی کنید.");return;}
  setNotice("نتیجه مشاهده‌شده ثبت شد. این داده برای ارزیابی بعدی پیشنهادها نگهداری می‌شود.");
  await load();
 };
 const decisionLabel=(v:string|null)=>({accepted:"پذیرفته شد",rejected:"رد شد",deferred:"به زمان دیگری موکول شد",needs_more_info:"اطلاعات بیشتری لازم است"} as Record<string,string>)[v||""]||"";
 const outcomeLabel=(v:string|null)=>({positive:"نتیجه مثبت",no_effect:"اثر مشخصی مشاهده نشد",negative:"نتیجه منفی",mixed:"نتیجه ترکیبی",not_observed:"هنوز قابل ارزیابی نیست"} as Record<string,string>)[v||""]||"";
 if(!insights.length)return null;
 return <div className="specialist-secretary-learning" aria-label="ثبت ارزیابی و یادگیری منشی">
  <strong>بازخورد متخصص و پیگیری نتیجه</strong>
  <p className="specialist-case-source-note">تصمیم متخصص و نتیجه واقعی مزرعه جداگانه ثبت می‌شوند؛ هیچ‌کدام به‌تنهایی تأیید علمی قطعی محسوب نمی‌شوند.</p>
  {loading?<small>در حال دریافت سوابق ارزیابی…</small>:insights.map(insight=>{
   const fingerprint=secretaryFingerprint(insight);
   const decision=events.find(event=>event.event_type==="decision"&&event.insight_key===insight.key&&event.source_fingerprint===fingerprint);
   const outcomes=decision?events.filter(event=>event.event_type==="outcome"&&event.decision_event_id===decision.id):[];
   const latestOutcome=outcomes[0];
   return <div className="specialist-secretary-learning-item" key={fingerprint}>
    {decision?<div><small>تصمیم ثبت‌شده: <b>{decisionLabel(decision.decision)}</b></small>{decision.note&&<p>{decision.note}</p>}
      {decision.decision==="accepted"&&<div className="specialist-secretary-outcome">
       <small>{latestOutcome?"آخرین نتیجه: "+outcomeLabel(latestOutcome.outcome):"پس از اجرا، نتیجه مزرعه را ثبت کنید."}</small>
       {latestOutcome&&<p>{latestOutcome.note}</p>}
       <textarea value={outcomeNotes[fingerprint]||""} onChange={event=>setOutcomeNotes(old=>({...old,[fingerprint]:event.target.value}))} placeholder="چه اقدامی انجام شد و چه شواهدی از نتیجه دارید؟" rows={2}/>
       <div className="specialist-secretary-buttons">
        {(["positive","no_effect","negative","mixed","not_observed"] as const).map(value=><button type="button" key={value} disabled={saving===fingerprint} onClick={()=>void saveOutcome(insight,decision,value)}>{outcomeLabel(value)}</button>)}
       </div>
      </div>}
    </div>:<div>
      <small>آیا این نکته در بررسی تخصصی شما مفید است؟</small>
      <textarea value={notes[fingerprint]||""} onChange={event=>setNotes(old=>({...old,[fingerprint]:event.target.value}))} placeholder="دلیل تصمیم یا نکته تکمیلی (برای رد پیشنهاد الزامی است)" rows={2}/>
      <div className="specialist-secretary-buttons">
       <button type="button" disabled={saving===fingerprint} onClick={()=>void saveDecision(insight,"accepted")}>تأیید و بررسی</button>
       <button type="button" disabled={saving===fingerprint} onClick={()=>void saveDecision(insight,"rejected")}>رد با دلیل</button>
       <button type="button" disabled={saving===fingerprint} onClick={()=>void saveDecision(insight,"deferred")}>فعلاً بعداً</button>
       <button type="button" disabled={saving===fingerprint} onClick={()=>void saveDecision(insight,"needs_more_info")}>اطلاعات بیشتر</button>
      </div>
    </div>}
   </div>;
  })}
  {error&&<p role="alert" className="specialist-case-source-note">{error}</p>}
  {notice&&<p role="status" className="specialist-case-source-note">{notice}</p>}
 </div>;
}


type AssignedCaseOption={requestId:string;consultationId:string;subject:string;priority:string};function SpecialistActionComposer({farmId,onSaved}:{farmId:string;onSaved:()=>void}){ const [options,setOptions]=useState<AssignedCaseOption[]>([]); const [userId,setUserId]=useState("");
 const [profileId,setProfileId]=useState("");
 const [requestId,setRequestId]=useState("");
 const [title,setTitle]=useState("");
 const [instructions,setInstructions]=useState("");
 const [priority,setPriority]=useState("normal");
 const [startsOn,setStartsOn]=useState(()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+1)%7)+7);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");});
 const [dueOn,setDueOn]=useState(""); const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [review,setReview]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [notifyFarmer,setNotifyFarmer]=useState(true);
 const [notificationSender,setNotificationSender]=useState<"sarina"|"specialist">("sarina");
 const [pendingNotificationActionId,setPendingNotificationActionId]=useState("");
 const [sendingNotification,setSendingNotification]=useState(false);
 useEffect(()=>{
  let active=true;
  async function loadAssignments(){
   setLoading(true);setError("");setNotice("");setReview(false);setOptions([]);setRequestId("");
   if(!supabase||!farmId){setLoading(false);return;}
   const db=supabase as any;
   const auth=await db.auth.getUser();
   if(auth.error||!auth.data?.user){if(active){setError("نشست کاربری معتبر نیست؛ دوباره وارد حساب متخصص شوید.");setLoading(false);}return;}
   const {data:currentUserId,error:userIdError}=await db.rpc("current_sarina_user_id");
   if(userIdError||typeof currentUserId!=="string"){if(active){setError("شناسه کاربری معتبر SARINA برای این حساب پیدا نشد.");setLoading(false);}return;}
   const profileResult=await db.from("expert_profiles").select("id").eq("user_id",currentUserId).eq("verification_status","verified").order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(profileResult.error||!profileResult.data){if(active){setError("پروفایل تخصصی تأییدشده‌ای برای این حساب پیدا نشد.");setLoading(false);}return;}
   const specialistProfileId=profileResult.data.id;
   const assignmentResult=await db.from("expert_request_assignments").select("request_id").eq("expert_profile_id",specialistProfileId).eq("assignment_status","accepted");
   if(assignmentResult.error){if(active){setError("دریافت پرونده‌های واگذارشده ممکن نشد: "+assignmentResult.error.message);setLoading(false);}return;}
   const requestIds=(assignmentResult.data||[]).map((x:any)=>x.request_id).filter(Boolean);
   if(!requestIds.length){if(active){setUserId(currentUserId);setProfileId(specialistProfileId);setOptions([]);setLoading(false);}return;}
   const requestsResult=await db.from("expert_requests").select("id,subject,priority").eq("farm_id",farmId).in("id",requestIds).in("status",["submitted","assigned","in_progress","waiting_user"]);
   if(requestsResult.error){if(active){setError("دریافت پرونده‌های فعال ممکن نشد: "+requestsResult.error.message);setLoading(false);}return;}
   const validRequests=requestsResult.data||[];
   if(!validRequests.length){if(active){setUserId(currentUserId);setProfileId(specialistProfileId);setOptions([]);setLoading(false);}return;}
   const consultationResult=await db.from("expert_consultations").select("id,request_id,created_at").in("request_id",validRequests.map((x:any)=>x.id)).order("created_at",{ascending:false});
   if(consultationResult.error){if(active){setError("دریافت نشست‌های مشاوره پرونده ممکن نشد: "+consultationResult.error.message);setLoading(false);}return;}
   const latestByRequest=new Map<string,string>();
   for(const consultation of consultationResult.data||[])if(!latestByRequest.has(consultation.request_id))latestByRequest.set(consultation.request_id,consultation.id);
   const nextOptions=validRequests.filter((r:any)=>latestByRequest.has(r.id)).map((r:any)=>({requestId:r.id,consultationId:latestByRequest.get(r.id) as string,subject:r.subject||"پرونده مشاوره",priority:r.priority||"normal"}));
   if(active){setUserId(currentUserId);setProfileId(specialistProfileId);setOptions(nextOptions);setRequestId(nextOptions[0]?.requestId||"");setLoading(false);}
  }
  void loadAssignments();return()=>{active=false;};
 },[farmId]);
 const selected=options.find(x=>x.requestId===requestId)||null;
 const valid=!!selected&&title.trim().length>=3&&instructions.trim().length>=3&&startsOn.length===10&&(!dueOn||dueOn>=startsOn);
 const deliverFarmerNotification=async(actionId:string)=>{
  if(!supabase||!userId)return false;
  setSendingNotification(true);setError("");setNotice("");
  let deliveryError:unknown=null;
  if(notificationSender==="sarina"){
   const {data,error}=await (supabase as any).functions.invoke("sarina-action-notification",{body:{action_id:actionId}});
   if(error||!data?.ok)deliveryError=error||new Error("ثبت پیام دستیار تأیید نشد.");
  }else{
   const db=supabase as any;
   const {data:action,error:actionError}=await db.from("expert_recommendation_actions").select("consultation_id,title,approved_at").eq("id",actionId).maybeSingle();
   if(actionError||!action)deliveryError=actionError||new Error("اقدام تأییدشده برای ارسال پیام پیدا نشد.");
   else{
    const messageText="سلام، برنامه مزرعه شما به‌روزرسانی شد و دستور جدید متخصص «"+String(action.title||"اقدام جدید").slice(0,180)+"» در برنامه هفتگی شما قرار گرفت. لطفاً موارد ثبت‌شده را بررسی کنید.";
    const {data:existing,error:lookupError}=await db.from("expert_consultation_messages").select("id").eq("consultation_id",action.consultation_id).eq("sender_user_id",userId).eq("message_text",messageText).gte("created_at",action.approved_at).limit(1).maybeSingle();
    if(lookupError)deliveryError=lookupError;
    else if(!existing){
     const {error:sendError}=await db.from("expert_consultation_messages").insert({consultation_id:action.consultation_id,sender_user_id:userId,message_text:messageText,content_parts:[]});
     if(sendError)deliveryError=sendError;
    }
   }
  }
  setSendingNotification(false);
  if(deliveryError){
   setPendingNotificationActionId(actionId);
   setError("اقدام در برنامه هفتگی ثبت شد، اما پیام اطلاع‌رسانی هنوز به چت‌باکس کشاورز نرسیده است. می‌توانی ارسال را دوباره امتحان کنی.");
   return false;
  }
  setPendingNotificationActionId("");
  setNotice(notificationSender==="sarina"?"پیام دستیار سارینا در چت‌باکس کشاورز ثبت شد.":"پیام شما به‌عنوان متخصص در چت‌باکس کشاورز ارسال شد.");
  return true;
 };
 const submit=async()=>{
  if(!valid||!supabase||!selected||!userId||!profileId)return;
  setSaving(true);setError("");setNotice("");setPendingNotificationActionId("");
  const {data:createdAction,error:insertError}=await (supabase as any).from("expert_recommendation_actions").insert({
   request_id:selected.requestId,consultation_id:selected.consultationId,farm_id:farmId,
   expert_profile_id:profileId,author_user_id:userId,title:title.trim(),instructions:instructions.trim(),
   priority,starts_on:startsOn,due_on:dueOn||null,status:"approved",approved_at:new Date().toISOString()
  }).select("id").single();
  setSaving(false);
  if(insertError||!createdAction?.id){setError("اقدام ثبت نشد: "+(insertError?.message||"شناسه اقدام دریافت نشد."));return;}
  setTitle("");setInstructions("");setPriority("normal");setDueOn("");setReview(false);
  onSaved();
  if(notifyFarmer){
   await deliverFarmerNotification(createdAction.id);
  }else{
   setNotice("اقدام به برنامه هفتگی اضافه شد. اعلان سیستمی در صندوق اعلان‌های کشاورز ثبت شده است.");
  }
 };
 return <div className="specialist-action-composer" dir="rtl">
  <div className="specialist-action-composer-head"><div><span className="eyebrow">تصمیم متخصص</span><h3>تکمیل برنامه هفتگی کشاورز</h3></div><span>تأیید انسانی الزامی است</span></div>
  {loading?<p className="specialist-action-composer-note">در حال بررسی پرونده‌های واگذارشده و نشست‌های مشاوره…</p>:error&&!options.length?<p className="specialist-action-composer-error" role="alert">{error}</p>:options.length===0?<p className="specialist-action-composer-note">برای این مزرعه پرونده فعالِ پذیرفته‌شده‌ای که به حساب متخصص واگذار شده و نشست مشاوره معتبر داشته باشد پیدا نشد؛ ثبت اقدام از این مسیر غیرفعال است.</p>:<>
   {notice&&<p className="specialist-action-composer-success" role="status">{notice}</p>}
   <label>پرونده مرتبط
    <select value={requestId} onChange={e=>{setRequestId(e.target.value);setReview(false);}}>
     {options.map(x=><option key={x.requestId} value={x.requestId}>{x.subject}</option>)}
    </select>
   </label>
   <label>عنوان اقدام
    <input value={title} onChange={e=>{setTitle(e.target.value);setReview(false);}} maxLength={180} placeholder="مثلاً بازدید و بررسی مسیر زهکشی"/>
   </label>
   <label>شرح دقیق اقدام و دستور اجرایی
    <textarea value={instructions} onChange={e=>{setInstructions(e.target.value);setReview(false);}} rows={3} maxLength={4000} placeholder="چه کاری، چگونه و با چه نکته احتیاطی انجام شود؟"/>
   </label>
   <div className="specialist-action-form-grid">
    <label>اولویت
     <select value={priority} onChange={e=>{setPriority(e.target.value);setReview(false);}}>
      <option value="low">کم</option><option value="normal">عادی</option><option value="high">زیاد</option><option value="urgent">فوری</option>
     </select>
    </label>
    <label>تاریخ آغاز
     <input type="date" value={startsOn} onChange={e=>{setStartsOn(e.target.value);setReview(false);}}/>
    </label>
    <label>مهلت انجام
     <input type="date" min={startsOn} value={dueOn} onChange={e=>{setDueOn(e.target.value);setReview(false);}}/>
    </label>
   </div>
   {error&&<p className="specialist-action-composer-error" role="alert">{error}</p>}
   {pendingNotificationActionId&&<button type="button" className="specialist-action-notify-retry" onClick={()=>void deliverFarmerNotification(pendingNotificationActionId)} disabled={sendingNotification}>{sendingNotification?"در حال ارسال پیام…":"ارسال دوباره پیام سارینا به کشاورز"}</button>}
   <label className="specialist-action-notify-option"><input type="checkbox" checked={notifyFarmer} onChange={e=>setNotifyFarmer(e.target.checked)} disabled={saving||sendingNotification}/> <span><b>اعلام به کشاورز</b><small>پس از ثبت موفق دستور، پیام در چت‌باکس کشاورز نمایش داده می‌شود.</small>{notifyFarmer&&<select value={notificationSender} onChange={e=>setNotificationSender(e.target.value as "sarina"|"specialist")} disabled={saving||sendingNotification}><option value="sarina">ارسال توسط دستیار سارینا</option><option value="specialist">ارسال توسط خود متخصص</option></select>}</span></label>
   {!review?<button className="specialist-action-review-button" disabled={!valid||saving} onClick={()=>setReview(true)}>بازبینی اقدام پیش از تأیید</button>:<div className="specialist-action-review">
    <b>بازبینی نهایی</b><strong>{title}</strong><p>{instructions}</p>
    <small>پرونده: {selected?.subject} · اولویت: {priorityText(priority)} · آغاز: {faDate(startsOn)} · مهلت: {dueOn?faDate(dueOn):"تعیین نشده"} · {!notifyFarmer?"فقط ثبت اعلان سیستمی":notificationSender==="sarina"?"ارسال پیام توسط دستیار سارینا":"ارسال پیام توسط متخصص"}</small>
    <div><button type="button" onClick={()=>setReview(false)} disabled={saving}>بازگشت و ویرایش</button><button type="button" onClick={()=>void submit()} disabled={!valid||saving}>{saving?"در حال ثبت…":"تأیید نهایی و افزودن به برنامه کشاورز"}</button></div>
   </div>}
   <p className="specialist-action-composer-note">با تأیید نهایی، اقدام با نام متخصص ثبت می‌شود و به برنامه هفتگی مزرعه می‌رود. پیام چت فقط در صورت انتخاب «اعلام به کشاورز» ارسال می‌شود؛ فرستنده را می‌توانی بین دستیار سارینا و خود متخصص تعیین کنی.</p>
  </>}
 </div>;
}

function SpecialistWeeklyAvailability({farmId}:{farmId:string}){
 const[rows,setRows]=useState<Array<{weekday_index:number;is_working_day:boolean;start_time:string|null;end_time:string|null}>>([]);
 const[loading,setLoading]=useState(true),[error,setError]=useState("");
 const weekStart=useMemo(()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+1)%7)+7);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");},[]);
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase||!farmId){setRows([]);setLoading(false);return;}
   setLoading(true);setError("");
   const{data,error}=await (supabase as any).from("farm_weekly_working_hours").select("weekday_index,is_working_day,start_time,end_time").eq("farm_id",farmId).eq("week_start_date",weekStart).order("weekday_index");
   if(!active)return;
   if(error){setError("ساعات کاری هفته آینده در دسترس نیست.");setRows([]);}
   else setRows((data??[]) as Array<{weekday_index:number;is_working_day:boolean;start_time:string|null;end_time:string|null}>);
   setLoading(false);
  }
  void load();return()=>{active=false;};
 },[farmId,weekStart]);
 const names=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
 const working=rows.filter(x=>x.is_working_day);
 return <section className="specialist-weekly-availability" dir="rtl">
  <div><span className="eyebrow">FARMER AVAILABILITY</span><h3>روزها و ساعات کاری هفته آینده</h3><p>برای زمان‌بندی اقدام‌ها، برنامه کاری ثبت‌شده کشاورز را در نظر بگیرید.</p></div>
  {loading?<small>در حال دریافت برنامه کاری…</small>:error?<small>{error}</small>:working.length?<div className="specialist-weekly-availability-days">{working.map(day=><span key={day.weekday_index}><b>{names[day.weekday_index]}</b><small>{String(day.start_time||"").slice(0,5)} تا {String(day.end_time||"").slice(0,5)}</small></span>)}</div>:<small>کشاورز هنوز روزها و ساعات کاری هفته آینده را تنظیم نکرده است.</small>}
 </section>;
}


type ProductSupportStage="quality"|"standards"|"documents"|"packaging"|"logistics"|"dispatch";
const productSupportStages:Array<{value:ProductSupportStage;label:string;title:string;instructions:string;proof:string}>= [
 {value:"quality",label:"ارزیابی کیفیت و درجه‌بندی",title:"ارزیابی کیفیت و درجه‌بندی محصول",instructions:"مشخصات محصول، رقم، یکنواختی، عیوب ظاهری، زمان برداشت و مقدار قابل عرضه را بررسی کنید. موارد تأییدشده را از اظهارات کشاورز و موارد نیازمند آزمایش جدا ثبت کنید.",proof:"گزارش ارزیابی، عکس‌های نمونه و نتایج آزمایش در صورت وجود"},
 {value:"standards",label:"تعیین استاندارد بازار مقصد",title:"بررسی استانداردهای موردنیاز بازار مقصد",instructions:"با توجه به بازار هدف و نوع محصول، استانداردها و الزامات معتبر را از منابع رسمی شناسایی کنید. نام مرجع، عنوان الزام، لینک منبع و تاریخ بررسی را ثبت کنید؛ مورد نامطمئن را قطعی اعلام نکنید.",proof:"منبع رسمی، نام مرجع صادرکننده و تاریخ بررسی"},
 {value:"documents",label:"آزمایش‌ها و مدارک",title:"پیگیری آزمایش‌ها و مدارک محصول",instructions:"آزمایش‌ها و مدارک لازم را مشخص کنید، آزمایشگاه یا سازمان صلاحیت‌دار را به کشاورز معرفی کنید و در صورت داشتن اختیار معتبر، پیگیری اداری را انجام دهید. صدور گواهی فقط توسط مرجع صلاحیت‌دار انجام می‌شود.",proof:"رسید درخواست، گزارش آزمایش یا گواهی صادرشده"},
 {value:"packaging",label:"بسته‌بندی و آماده‌سازی",title:"بررسی بسته‌بندی و آماده‌سازی محصول",instructions:"نوع بسته‌بندی، وزن خالص، ابعاد، برچسب، شرایط نگهداری و تناسب آن با حمل و خریدار را بررسی کنید. پیش از هزینه‌کرد، گزینه‌ها و هزینه‌ها را برای تأیید کشاورز توضیح دهید.",proof:"مشخصات بسته‌بندی، نمونه برچسب و تأیید کشاورز"},
 {value:"logistics",label:"هماهنگی حمل و قرارداد",title:"بررسی شرکت حمل‌ونقل و شرایط قرارداد",instructions:"گزینه‌های حمل معتبر را مقایسه کنید؛ هزینه، بیمه، مسئولیت‌ها، زمان، شرایط تحویل و مدارک را شفاف کنید. قرارداد یا تعهدی از طرف کشاورز بدون اجازه صریح او امضا یا پذیرفته نشود.",proof:"پیشنهاد قیمت مکتوب، مشخصات شرکت و پیش‌نویس قرارداد"},
 {value:"dispatch",label:"نظارت بر ارسال و تحویل",title:"همراهی در آماده‌سازی و ارسال محموله",instructions:"چک‌لیست نهایی محموله، تطبیق مقدار و بسته‌بندی، مدارک همراه، شرایط تحویل و رسید دریافت را بررسی و نتیجه را ثبت کنید. اطلاعات تماس و محل دقیق مزرعه فقط در محدوده رضایت کشاورز به اشتراک گذاشته شود.",proof:"چک‌لیست بارگیری، اسناد حمل و رسید تحویل"}
];
function SpecialistProductAdvocacyPanel({farmId,farmName,onSaved}:{farmId:string;farmName:string;onSaved:()=>void}){
 const [profileId,setProfileId]=useState("");
 const [userId,setUserId]=useState("");
 const [requests,setRequests]=useState<Array<{id:string;subject:string;consultationId:string}>>([]);
 const [requestId,setRequestId]=useState("");
 const [stage,setStage]=useState<ProductSupportStage>("quality");
 const [instructions,setInstructions]=useState(productSupportStages[0].instructions);
 const [dueOn,setDueOn]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const selectedStage=productSupportStages.find(item=>item.value===stage)||productSupportStages[0];
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase||!farmId){setLoading(false);return;}
   setLoading(true);setError("");
   const db=supabase as any;
   const userResult=await db.rpc("current_sarina_user_id");
   if(userResult.error||typeof userResult.data!=="string"){if(active){setError("شناسه حساب متخصص تأیید نشد.");setLoading(false);}return;}
   const currentUserId=userResult.data;
   const profileResult=await db.from("expert_profiles").select("id,user_id").eq("user_id",currentUserId).eq("verification_status","verified").order("created_at",{ascending:false}).limit(1).maybeSingle();
   const ownProfile=profileResult.data;
   if(profileResult.error||!ownProfile){if(active){setError("پروفایل تخصصی تأییدشده پیدا نشد.");setLoading(false);}return;}
   const assignmentResult=await db.from("expert_request_assignments").select("request_id").eq("expert_profile_id",ownProfile.id).eq("assignment_status","accepted");
   if(assignmentResult.error){if(active){setError("دریافت پرونده‌های پذیرفته‌شده ممکن نشد.");setLoading(false);}return;}
   const ids=[...new Set((assignmentResult.data||[]).map((row:any)=>row.request_id).filter(Boolean))];
   if(!ids.length){if(active){setUserId(currentUserId);setProfileId(ownProfile.id);setRequests([]);setLoading(false);}return;}
   const requestResult=await db.from("expert_requests").select("id,subject").eq("farm_id",farmId).in("id",ids).in("status",["submitted","assigned","in_progress","waiting_user"]);
   if(requestResult.error){if(active){setError("پرونده فعال این مزرعه بارگذاری نشد.");setLoading(false);}return;}
   const rows=requestResult.data||[];
   if(!rows.length){if(active){setUserId(currentUserId);setProfileId(ownProfile.id);setRequests([]);setLoading(false);}return;}
   const consultationResult=await db.from("expert_consultations").select("id,request_id,created_at").in("request_id",rows.map((row:any)=>row.id)).order("created_at",{ascending:false});
   if(consultationResult.error){if(active){setError("گفتگوی معتبر برای پرونده پیدا نشد.");setLoading(false);}return;}
   const latest=new Map<string,string>();
   for(const row of consultationResult.data||[])if(!latest.has(row.request_id))latest.set(row.request_id,row.id);
   const options=rows.filter((row:any)=>latest.has(row.id)).map((row:any)=>({id:row.id,subject:row.subject||"پرونده محصول",consultationId:latest.get(row.id)!}));
   if(active){setUserId(currentUserId);setProfileId(ownProfile.id);setRequests(options);setRequestId(options[0]?.id||"");setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[farmId]);
 const save=async()=>{
  const selected=requests.find(row=>row.id===requestId);
  if(!supabase||!selected||!profileId||!userId||instructions.trim().length<12)return;
  setSaving(true);setError("");setNotice("");
  const db=supabase as any;
  const {data:created,error:insertError}=await db.from("expert_recommendation_actions").insert({
   request_id:selected.id,consultation_id:selected.consultationId,farm_id:farmId,expert_profile_id:profileId,author_user_id:userId,
   title:"حمایت از محصول · "+selectedStage.title,instructions:instructions.trim(),priority:"normal",starts_on:new Date().toISOString().slice(0,10),due_on:dueOn||null,status:"approved",approved_at:new Date().toISOString(),
   evidence:[{domain:"product_advocacy",stage,required_evidence:selectedStage.proof,farmer_approval_required_for_external_commitments:true}]
  }).select("id").single();
  if(insertError||!created?.id){setSaving(false);setError("وظیفه ثبت نشد: "+(insertError?.message||"خطای نامشخص"));return;}
  const {data:notification,error:notificationError}=await db.functions.invoke("sarina-action-notification",{body:{action_id:created.id}});
  setSaving(false);
  if(notificationError||!notification?.ok){setNotice("وظیفه در کارتابل متخصص ثبت شد؛ اما پیام چت‌باکس کشاورز ارسال نشد. از مسیر برنامه اقدامات می‌توانید پیگیری کنید.");}
  else setNotice("وظیفه ثبت شد و پیام آن در چت‌باکس کشاورز قرار گرفت.");
  setInstructions(selectedStage.instructions);setDueOn("");onSaved();
 };
 return <section className="specialist-product-advocacy" dir="rtl" style={{border:"1px solid #cfe2d1",borderRadius:18,padding:16,background:"linear-gradient(180deg,#f7fcf7,#fff)",marginTop:16}}>
  <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}><span aria-hidden="true" style={{fontSize:24}}>🌱</span><div><span className="eyebrow">PRODUCT ADVOCACY · SARINA</span><h3 style={{margin:"3px 0"}}>حمایت تخصصی از محصول تا بازار</h3></div></div>
  <p style={{fontSize:13,color:"#52665a",lineHeight:1.9,margin:"4px 0 14px"}}>شما حامی تخصصی محصول {farmName} هستید. سارینا نیاز بازار را به وظایف روشن تبدیل می‌کند؛ شما ارزیابی و پیگیری تخصصی را انجام می‌دهید و نتیجه را به کشاورز توضیح می‌دهید.</p>
  {loading?<p>در حال بررسی پرونده و دسترسی متخصص…</p>:error?<p role="alert" style={{color:"#a33"}}>{error}</p>:requests.length===0?<p style={{fontSize:13,color:"#6b7280"}}>برای ثبت وظیفه فروش، ابتدا باید درخواست مرتبط این مزرعه به متخصص واگذار و پذیرفته شده و گفتگوی معتبر آن ایجاد شده باشد.</p>:<>
   <label style={{display:"grid",gap:6,fontSize:13,marginBottom:10}}>پرونده مرتبط
    <select value={requestId} onChange={event=>setRequestId(event.target.value)} style={{minHeight:42,borderRadius:9,padding:8,border:"1px solid #cbd8cc",background:"#fff"}}>{requests.map(row=><option key={row.id} value={row.id}>{row.subject}</option>)}</select>
   </label>
   <label style={{display:"grid",gap:6,fontSize:13,marginBottom:10}}>مرحله حمایت از محصول
    <select value={stage} onChange={event=>{const next=event.target.value as ProductSupportStage;setStage(next);setInstructions(productSupportStages.find(item=>item.value===next)?.instructions||"");}} style={{minHeight:42,borderRadius:9,padding:8,border:"1px solid #cbd8cc",background:"#fff"}}>{productSupportStages.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select>
   </label>
   <label style={{display:"grid",gap:6,fontSize:13,marginBottom:10}}>شرح وظیفه و نتیجه مورد انتظار
    <textarea value={instructions} onChange={event=>setInstructions(event.target.value)} rows={4} maxLength={4000} style={{borderRadius:9,padding:10,border:"1px solid #cbd8cc",background:"#fff",lineHeight:1.8}}/>
   </label>
   <label style={{display:"grid",gap:6,fontSize:13,marginBottom:12}}>مهلت پیگیری (اختیاری)
    <input type="date" value={dueOn} onChange={event=>setDueOn(event.target.value)} min={new Date().toISOString().slice(0,10)} style={{minHeight:40,borderRadius:9,padding:8,border:"1px solid #cbd8cc",background:"#fff"}}/>
   </label>
   <div style={{background:"#eef7ef",borderRadius:10,padding:10,fontSize:12,lineHeight:1.8,marginBottom:12}}><b>مدرک مورد انتظار:</b> {selectedStage.proof}<br/>هیچ مراجعه، قرارداد حمل، افشای اطلاعات یا تعهد تجاری به‌جای کشاورز بدون اختیار و رضایت صریح او انجام نمی‌شود.</div>
   <button type="button" onClick={()=>void save()} disabled={saving||instructions.trim().length<12||!requestId} style={{width:"100%",minHeight:44,border:0,borderRadius:10,background:"#287345",color:"#fff",fontWeight:700,cursor:"pointer"}}>{saving?"در حال ثبت وظیفه…":"ثبت وظیفه و اطلاع‌رسانی به کشاورز"}</button>
   {notice&&<p role="status" style={{fontSize:13,color:"#27633a",marginTop:10}}>{notice}</p>}
   {error&&<p role="alert" style={{fontSize:13,color:"#a33",marginTop:10}}>{error}</p>}
  </>}
 </section>;
}
