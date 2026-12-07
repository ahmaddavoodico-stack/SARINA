import {useEffect,useMemo,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {Activity,CalendarDays,MessageCircle,RefreshCw,Sprout,Target,TrendingUp} from "lucide-react";
import {supabase} from "./lib/supabase";
import {FarmProductivityScoreCard} from "./components/FarmProductivitySummary";
type Farm={id:string;farm_name:string;total_area:number|null;area_unit:string};
type Metric={metric_code:string;label_fa:string;default_unit:string;metric_family:string;sort_order:number};
type Measurement={id:string;metric_code:string;metric_value:number;unit_code:string;observed_at:string;source_type:string;quality_label:string;confidence_score:number|null;notes:string|null};
type Baseline={id:string;baseline_date:string;status:string;completeness_percent:number;missing_metric_codes:string[]};
type ContextRow={id:string;factor_code:string;numeric_value:number|null;text_value:string|null;unit_code:string|null;observed_at:string;source_type:string;quality_label:string};
type Plan={id:string;title:string;description:string|null;status:string;target_date:string|null};
const db=supabase as any;
const sourceLabel=(v:string)=>({farmer_reported:"گزارش کشاورز",measured:"اندازه‌گیری",laboratory:"آزمایشگاه",official:"منبع رسمی",remote_estimate:"برآورد سنجش‌ازدور",modelled:"مدل محاسباتی",inferred:"استنباطی"} as Record<string,string>)[v]||"منبع ثبت‌شده";
const qualityLabel=(v:string)=>({high:"اطمینان بالا",medium:"اطمینان متوسط",low:"اطمینان پایین",unknown:"اطمینان نامشخص"} as Record<string,string>)[v]||"نامشخص";
const contextLabel=(v:string)=>({weather_temperature:"دمای هوا",rainfall:"بارندگی",extreme_weather:"رخداد جوی",irrigation_volume:"حجم آب آبیاری",irrigation_method:"روش آبیاری",irrigation_water_ec:"شوری آب آبیاری",fertilizer_n:"کود نیتروژنی",fertilizer_p:"کود فسفری",fertilizer_k:"کود پتاسیمی",pesticide_use:"مصرف سموم",soil_moisture:"رطوبت خاک",soil_ec:"شوری خاک",soil_ph:"اسیدیته خاک",pest_pressure:"فشار آفت",disease_pressure:"فشار بیماری",crop_stage:"مرحله رشد",cultivar:"رقم محصول",action_adherence:"اجرای توصیه‌ها",labor_hours:"ساعت کار"} as Record<string,string>)[v]||v;
const dateFa=(v:string)=>new Date(v).toLocaleDateString("fa-IR");
export default function ProductivityWorkspace({session}:{session:Session}){
 const[farms,setFarms]=useState<Farm[]>([]),[farmId,setFarmId]=useState(""),[metrics,setMetrics]=useState<Metric[]>([]),[measurements,setMeasurements]=useState<Measurement[]>([]),[baselines,setBaselines]=useState<Baseline[]>([]),[contexts,setContexts]=useState<ContextRow[]>([]),[plans,setPlans]=useState<Plan[]>([]);
 const[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(preferred?:string){
  if(!db)return;setLoading(true);setError("");
  try{
   const [{data:farmsData,error:farmsError},{data:metricData,error:metricError}]=await Promise.all([
    db.from("farms").select("id,farm_name,total_area,area_unit").order("created_at",{ascending:false}),
    db.from("farm_productivity_metric_definitions").select("metric_code,label_fa,default_unit,metric_family,sort_order").eq("is_active",true).order("sort_order")
   ]);
   if(farmsError)throw farmsError;if(metricError)throw metricError;
   const farmRows=(farmsData??[]) as Farm[],metricRows=(metricData??[]) as Metric[];
   setFarms(farmRows);setMetrics(metricRows);
   const selected=farmRows.some(f=>f.id===(preferred??farmId))?(preferred??farmId):farmRows[0]?.id??"";
   setFarmId(selected);
   if(!selected){setMeasurements([]);setBaselines([]);setContexts([]);setPlans([]);return;}
   const [m,b,c,p]=await Promise.all([
    db.from("farm_productivity_measurements").select("id,metric_code,metric_value,unit_code,observed_at,source_type,quality_label,confidence_score,notes").eq("farm_id",selected).order("observed_at",{ascending:false}).limit(300),
    db.from("farm_productivity_baselines").select("id,baseline_date,status,completeness_percent,missing_metric_codes").eq("farm_id",selected).order("baseline_date",{ascending:false}).limit(10),
    db.from("farm_productivity_context_observations").select("id,factor_code,numeric_value,text_value,unit_code,observed_at,source_type,quality_label").eq("farm_id",selected).order("observed_at",{ascending:false}).limit(100),
    db.from("farm_improvement_plans").select("id,title,description,status,target_date").eq("farm_id",selected).order("created_at",{ascending:false}).limit(30)
   ]);
   for(const result of [m,b,c,p])if(result.error)throw result.error;
   setMeasurements((m.data??[]) as Measurement[]);setBaselines((b.data??[]) as Baseline[]);setContexts((c.data??[]) as ContextRow[]);setPlans((p.data??[]) as Plan[]);
  }catch(e){setError(e instanceof Error?e.message:"دریافت وضعیت بهره‌وری انجام نشد.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[session.user.id]);
 useEffect(()=>{
  const handler=(event:Event)=>{
   const updatedFarmId=(event as CustomEvent<{farmId?:string}>).detail?.farmId||farmId;
   if(!updatedFarmId||updatedFarmId===farmId)void load(updatedFarmId);
  };
  window.addEventListener("sarina:productivity-updated",handler);
  return()=>window.removeEventListener("sarina:productivity-updated",handler);
 },[farmId,session.user.id]);
 const latestByMetric=useMemo(()=>{const map=new Map<string,Measurement>();for(const row of measurements)if(!map.has(row.metric_code))map.set(row.metric_code,row);return map;},[measurements]);
 const latestBaseline=baselines[0]??null;
 const openSarina=()=>window.dispatchEvent(new CustomEvent("sarina:open-productivity",{detail:{farmId}}));
 return <section dir="rtl">
  <div className="page-heading"><span className="eyebrow">SARINA · Farm Productivity</span><h1>بهره‌وری مزرعه</h1><p>سارینا اطلاعات موردنیاز را در جریان گفت‌وگو تکمیل می‌کند؛ اینجا فقط وضعیت، شاخص‌ها و روند پیشرفت مزرعه را می‌بینید.</p></div>
  {error&&<div className="notice warning" role="alert">{error}</div>}
  {loading?<div className="empty-state">در حال دریافت پرونده بهره‌وری...</div>:farms.length===0?<div className="empty-state"><Sprout size={32}/><strong>هنوز مزرعه‌ای ثبت نشده است</strong><p>ابتدا با راهنمایی سارینا پرونده مزرعه را ایجاد کنید.</p><button className="primary-button" onClick={openSarina}>گفت‌وگو با سارینا <MessageCircle size={16}/></button></div>:<>
   <div className="productivity-farm-select"><label>مزرعه مورد بررسی<select value={farmId} onChange={e=>void load(e.target.value)}>{farms.map(f=><option key={f.id} value={f.id}>{f.farm_name}</option>)}</select></label><button className="text-button" type="button" onClick={()=>void load(farmId)}><RefreshCw size={15}/> تازه‌سازی</button></div>
   <FarmProductivityScoreCard farmId={farmId} refreshKey={measurements.length+contexts.length+baselines.length}/>
   <div className="productivity-stats">
    <article className="panel"><span className="round-icon"><Activity/></span><small>شاخص‌های دارای داده</small><strong>{latestByMetric.size.toLocaleString("fa-IR")} از {metrics.length.toLocaleString("fa-IR")}</strong><p>بر اساس آخرین داده‌های ثبت‌شده با منبع مشخص</p></article>
    <article className="panel"><span className="round-icon"><Target/></span><small>تکمیل خط پایه</small><strong>{latestBaseline?Number(latestBaseline.completeness_percent).toLocaleString("fa-IR")+"٪":"هنوز ایجاد نشده"}</strong><p>{latestBaseline?dateFa(latestBaseline.baseline_date):"برای مقایسه روند، خط پایه لازم است."}</p></article>
    <article className="panel"><span className="round-icon"><CalendarDays/></span><small>اطلاعات زمینه‌ای</small><strong>{contexts.length.toLocaleString("fa-IR")}</strong><p>سوابق آب، خاک، نهاده‌ها و شرایط رشد</p></article>
    <article className="panel"><span className="round-icon"><TrendingUp/></span><small>برنامه‌های بهبود</small><strong>{plans.length.toLocaleString("fa-IR")}</strong><p>برنامه‌های ثبت‌شده برای مزرعه</p></article>
   </div>
   <div className="productivity-section-heading"><div><span className="eyebrow">CURRENT FARM DATA</span><h2>شاخص‌های مزرعه</h2><p>آخرین مقدار ثبت‌شده و منبع آن؛ اطلاعات ناقص یا تأییدنشده پنهان نمی‌شوند.</p></div></div>
   <div className="productivity-metric-grid">{metrics.map(metric=>{const row=latestByMetric.get(metric.metric_code);return <article className="productivity-metric-card" key={metric.metric_code}><div><small>{metric.metric_family==="production"?"تولید":metric.metric_family==="resource_efficiency"?"بهره‌وری منابع":metric.metric_family==="economics"?"اقتصاد":metric.metric_family==="soil"?"خاک":"پایداری"}</small><strong>{metric.label_fa}</strong></div>{row?<><b>{Number(row.metric_value).toLocaleString("fa-IR")} <small>{row.unit_code}</small></b><span>{dateFa(row.observed_at)} · {sourceLabel(row.source_type)} · {qualityLabel(row.quality_label)}</span></>:<p>هنوز داده معتبر ثبت نشده است؛ سارینا در زمان مناسب درباره آن سؤال می‌کند.</p>}</article>;})}</div>
   <div className="productivity-section-heading"><div><span className="eyebrow">FARM CONTEXT</span><h2>عوامل زمینه‌ای</h2><p>این عوامل در تفسیر عملکرد و تصمیم‌های کشاورزی استفاده می‌شوند.</p></div></div>
   <div className="panel productivity-history">{contexts.length===0?<p>هنوز داده زمینه‌ای ثبت نشده است. سارینا به‌تدریج اطلاعات لازم را در گفت‌وگو دریافت می‌کند.</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>عامل</th><th>مقدار / وضعیت</th><th>تاریخ</th><th>منبع</th><th>کیفیت</th></tr></thead><tbody>{contexts.map(row=><tr key={row.id}><td>{contextLabel(row.factor_code)}</td><td>{row.numeric_value!==null?Number(row.numeric_value).toLocaleString("fa-IR")+" "+(row.unit_code||""):row.text_value||"—"}</td><td>{dateFa(row.observed_at)}</td><td>{sourceLabel(row.source_type)}</td><td>{qualityLabel(row.quality_label)}</td></tr>)}</tbody></table></div>}</div>
   <div className="productivity-section-heading"><div><span className="eyebrow">IMPROVEMENT PLAN</span><h2>برنامه‌های بهبود</h2></div></div>
   <div className="productivity-plan-list">{plans.length===0?<div className="empty-state">هنوز برنامه بهبودی ثبت نشده است.</div>:plans.map(plan=><article className="panel productivity-plan-card" key={plan.id}><div className="productivity-plan-top"><div><strong>{plan.title}</strong><small>{plan.description||"شرح تکمیلی ثبت نشده است."}</small></div><span className={"productivity-status "+plan.status}>{plan.status==="active"?"در حال اجرا":plan.status==="completed"?"تکمیل‌شده":plan.status==="paused"?"متوقف":"پیش‌نویس"}</span></div>{plan.target_date&&<small>مهلت هدف: {dateFa(plan.target_date)}</small>}</article>)}</div>
   <div className="panel" style={{marginTop:22,display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,flexWrap:"wrap"}}><div><strong>می‌خواهید اطلاعات مزرعه را تکمیل یا اصلاح کنید؟</strong><p style={{margin:"5px 0 0",color:"#718075",fontSize:13}}>نیازی به ورود به فرم‌ها نیست؛ سارینا سؤال‌ها را یکی‌یکی می‌پرسد.</p></div><button className="primary-button" type="button" onClick={openSarina}><MessageCircle size={16}/> گفت‌وگو با سارینا</button></div>
  </>}
 </section>;
}
