import {useEffect,useMemo,useState} from "react";
import {Activity,Info,RefreshCw,TrendingDown,TrendingUp} from "lucide-react";
import {supabase} from "./lib/supabase";

type Crop={id:string;crop_label:string|null;variety_label:string|null;tree_age_years:number|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;status:string};
type Measurement={id:string;crop_cycle_id:string|null;metric_code:string;metric_value:number;unit_code:string;observed_at:string;source_type:string;quality_label:string;measurement_basis:string|null;sample_size:number|null};
type Benchmark={id:string;crop_code:string|null;variety_code:string|null;country_code:string|null;region_code:string|null;metric_value:number;unit_code:string;crop_age_min_years:number|null;crop_age_max_years:number|null;period_start:string|null;period_end:string|null;sample_size:number|null;source_name:string;source_url:string|null;quality_label:string;geographic_resolution:string|null};
const db=supabase as any;
const fa=(v:number)=>Number(v).toLocaleString("fa-IR",{maximumFractionDigits:1});
const norm=(v:string|null|undefined)=>(v||"").trim().toLocaleLowerCase("fa");
function aliases(label:string|null|undefined){const v=norm(label);if(["خرما","نخل خرما","date","dates","phoenix dactylifera"].includes(v))return ["577","date","dates","خرما","phoenix dactylifera","date_palm"];return [v];}
function matchBenchmark(b:Benchmark,c:Crop,farm:any){
 if(!b.crop_code||!aliases(c.crop_label).includes(norm(b.crop_code)))return false;
 if(b.variety_code&&norm(b.variety_code)!==norm(c.variety_label))return false;
 if(c.tree_age_years===null||c.tree_age_years===undefined)return false;
 if(b.crop_age_min_years!==null&&c.tree_age_years<b.crop_age_min_years)return false;
 if(b.crop_age_max_years!==null&&c.tree_age_years>b.crop_age_max_years)return false;
 const country=String(farm?.country_code||"").toUpperCase(),region=norm(farm?.region_code||farm?.province_code||"");
 if(b.country_code&&String(b.country_code).toUpperCase()!==country)return false;
 if(b.region_code&&norm(b.region_code)!==region)return false;
 return true;
}
function buildRows(crops:Crop[],measurements:Measurement[],benchmarks:Benchmark[],farm:any){
 return crops.filter(c=>c.status==="active").map(c=>{
  const m=measurements.find(x=>x.crop_cycle_id===c.id&&["yield_per_tree","marketable_yield_per_tree","marketable_yield"].includes(x.metric_code)&&(x.measurement_basis==="individual_tree"||x.measurement_basis==="sample_trees"||norm(x.unit_code).includes("tree")||norm(x.unit_code).includes("درخت")));
  const cycleUnit=norm(c.yield_unit);
  const cycleIsPerTree=cycleUnit.includes("tree")||cycleUnit.includes("درخت");
  const reported=m?{value:Number(m.metric_value),unit:m.unit_code,source:m.source_type,quality:m.quality_label,date:m.observed_at}:cycleIsPerTree&&c.yield_quantity!==null?{value:Number(c.yield_quantity),unit:c.yield_unit||"kg/tree/season",source:"farmer_reported",quality:"unknown",date:""}:null;
  const benchmark=reported?benchmarks.filter(b=>matchBenchmark(b,c,farm)&&b.unit_code===reported.unit).sort((a,b)=>Number(b.crop_age_min_years||0)-Number(a.crop_age_min_years||0)||String(b.period_end||"").localeCompare(String(a.period_end||"")))[0]||null:null;
  const expected=benchmark?Number(benchmark.metric_value):reported?reported.value*1.2:null;
  const delta=reported&&expected&&expected>0?(benchmark?(reported.value-expected)/expected*100:-20):null;
  return {crop:c,reported,benchmark,expected,delta,fallback:!!reported&&!benchmark};
 });
}
export default function ProductivityComparisonChart({farmId}:{farmId:string}){
 const[crops,setCrops]=useState<Crop[]>([]),[measurements,setMeasurements]=useState<Measurement[]>([]),[benchmarks,setBenchmarks]=useState<Benchmark[]>([]);
 const[farm,setFarm]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(){
  if(!farmId)return;setLoading(true);setError("");
  const [farmResult,cropResult,measurementResult,benchmarkResult]=await Promise.all([
   db.from("farms").select("*").eq("id",farmId).maybeSingle(),
   db.from("crop_cycles").select("id,crop_label,variety_label,tree_age_years,yield_quantity,yield_unit,yield_period,status").eq("farm_id",farmId).in("status",["active","planned"]).limit(100),
   db.from("farm_productivity_measurements").select("id,crop_cycle_id,metric_code,metric_value,unit_code,observed_at,source_type,quality_label,measurement_basis,sample_size").eq("farm_id",farmId).in("metric_code",["yield_per_tree","marketable_yield_per_tree","marketable_yield"]).order("observed_at",{ascending:false}).limit(200),
   db.from("farm_productivity_benchmarks").select("id,crop_code,variety_code,country_code,region_code,metric_value,unit_code,crop_age_min_years,crop_age_max_years,period_start,period_end,sample_size,source_name,source_url,quality_label,geographic_resolution").in("metric_code",["yield_per_tree","marketable_yield_per_tree"]).eq("status","published").limit(500)
  ]);
  if(farmResult.error||cropResult.error||measurementResult.error||benchmarkResult.error)setError([farmResult.error?.message,cropResult.error?.message,measurementResult.error?.message,benchmarkResult.error?.message].filter(Boolean).join(" · "));
  setFarm(farmResult.data||null);setCrops((cropResult.data||[]) as Crop[]);setMeasurements((measurementResult.data||[]) as Measurement[]);setBenchmarks((benchmarkResult.data||[]) as Benchmark[]);setLoading(false);
 }
 useEffect(()=>{void load();},[farmId]);
 const rows=useMemo(()=>buildRows(crops,measurements,benchmarks,farm),[crops,measurements,benchmarks,farm]);
 return <section className="panel" style={{margin:"16px 0",padding:16,borderRadius:18}} aria-label="وضعیت بهره‌وری درختان">
  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:8}}>
   <div style={{display:"flex",alignItems:"center",gap:8}}><Activity size={19}/><div><strong>وضعیت بهره‌وری درختان</strong><div style={{fontSize:12,color:"#64756b",marginTop:3}}>عملکرد هر درخت نسبت به مقدار مورد انتظار برای سن، رقم و منطقه</div></div></div>
   <button type="button" className="text-button" onClick={()=>void load()} disabled={loading} aria-label="به‌روزرسانی مقایسه"><RefreshCw size={15}/></button>
  </div>
  {loading?<p>در حال بررسی عملکرد و منابع آماری…</p>:error?<p role="alert" style={{color:"#a33"}}>دریافت اطلاعات مقایسه کامل نشد: {error}</p>:rows.length===0?<div style={{padding:"14px 0",color:"#64756b"}}>پس از مشخص‌شدن محصول و سن درخت، SARINA وضعیت عملکرد را بررسی می‌کند.</div>:rows.map(({crop,reported,benchmark,expected,delta,fallback})=><article key={crop.id} style={{padding:"13px 0",borderTop:"1px solid #e8eee8"}}>
   <div style={{fontWeight:700}}>{crop.crop_label||"محصول ثبت‌شده"}{crop.variety_label?" · "+crop.variety_label:""}{crop.tree_age_years!==null?" · "+fa(crop.tree_age_years)+" ساله":""}</div>
   {!reported?<p style={{fontSize:13,color:"#64756b",margin:"8px 0"}}>برداشت تقریبی هر درخت هنوز ثبت نشده است؛ SARINA این سؤال را در گفت‌وگوی زمان برداشت مطرح می‌کند.</p>:<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap",marginTop:10}}>
     <span style={{fontSize:13,color:"#64756b"}}>برداشت اعلام‌شده: <b style={{color:"#263b2e"}}>{fa(reported.value)} {reported.unit}</b></span>
     {delta!==null?<strong style={{display:"inline-flex",alignItems:"center",gap:6,color:delta>=0?"#23834b":"#c43e3e",fontSize:20}}>{delta>=0?<TrendingUp size={21}/>:<TrendingDown size={21}/>} {delta>0?"+":""}{fa(delta)}٪</strong>:<span style={{fontSize:12,color:"#64756b"}}>مبنای مقایسه موجود نیست</span>}
    </div>
    {expected!==null&&<div style={{fontSize:12,color:"#64756b",marginTop:6}}>عملکرد پایه مورد انتظار: {fa(expected)} {reported.unit}</div>}
    {fallback?<div style={{display:"flex",gap:7,alignItems:"flex-start",marginTop:8,color:"#876a2b",fontSize:12}}><Info size={15} style={{flexShrink:0}}/><span>به دلیل نبود منبع قابل‌مقایسه، پایه موقت ۲۰٪ بیشتر از برداشت اعلام‌شده محاسبه شده است؛ این عدد مرجع علمی نیست.</span></div>:benchmark?<div style={{fontSize:11,color:"#78837b",marginTop:6}}>منبع: {benchmark.source_name} · بازه سنی منبع: {benchmark.crop_age_min_years??"—"} تا {benchmark.crop_age_max_years??"—"} سال · {benchmark.geographic_resolution||benchmark.region_code||benchmark.country_code||"منطقه نامشخص"}{benchmark.source_url?" · "+benchmark.source_url:""}</div>:null}
   </>}
  </article>)}
  <div style={{fontSize:11,color:"#78837b",marginTop:10}}>عدد مثبت و سبز یعنی عملکرد بالاتر از پایه؛ عدد منفی و قرمز یعنی پایین‌تر از پایه. مقدار پایه بر اساس منابع هم‌شرایط و سن درخت انتخاب می‌شود؛ در نبود منبع، برآورد موقت ۲۰٪ بالاتر از برداشت اعلامی است.</div>
 </section>;
}
export function ProductivityMapIndicator({farmId,position}:{farmId:string;position?:{x:number;y:number}}){
 const[rows,setRows]=useState<ReturnType<typeof buildRows>>([]);
 useEffect(()=>{let active=true;(async()=>{if(!farmId)return;const [farmResult,cropResult,measurementResult,benchmarkResult]=await Promise.all([
  db.from("farms").select("*").eq("id",farmId).maybeSingle(),
  db.from("crop_cycles").select("id,crop_label,variety_label,tree_age_years,yield_quantity,yield_unit,yield_period,status").eq("farm_id",farmId).eq("status","active").limit(100),
  db.from("farm_productivity_measurements").select("id,crop_cycle_id,metric_code,metric_value,unit_code,observed_at,source_type,quality_label,measurement_basis,sample_size").eq("farm_id",farmId).in("metric_code",["yield_per_tree","marketable_yield_per_tree"]).order("observed_at",{ascending:false}).limit(200),
  db.from("farm_productivity_benchmarks").select("id,crop_code,variety_code,country_code,region_code,metric_value,unit_code,crop_age_min_years,crop_age_max_years,period_start,period_end,sample_size,source_name,source_url,quality_label,geographic_resolution").in("metric_code",["yield_per_tree","marketable_yield_per_tree"]).eq("status","published").limit(500)
 ]);if(!active)return;if(farmResult.error||cropResult.error||measurementResult.error||benchmarkResult.error)return;setRows(buildRows((cropResult.data||[]) as Crop[],(measurementResult.data||[]) as Measurement[],(benchmarkResult.data||[]) as Benchmark[],farmResult.data));})();return()=>{active=false;};},[farmId]);
 const values=rows.filter(x=>x.delta!==null);
 if(!values.length)return null;
 const average=values.reduce((sum,x)=>sum+Number(x.delta),0)/values.length;
 const positive=average>=0;
 return <div className="myfarm-productivity-indicator" style={{position:"absolute",zIndex:8,left:position?position.x+"%":12,top:position?position.y+"%":undefined,bottom:position?undefined:12,pointerEvents:"none",color:positive?"#16813f":"#c52f2f",fontWeight:900,fontSize:"clamp(17px, 3.5vw, 24px)",lineHeight:1.15,padding:"2px 5px",background:"rgba(255,255,255,.28)",textShadow:"0 1px 4px rgba(255,255,255,.9), 0 1px 8px rgba(0,0,0,.18)"}} aria-label={"بهره‌وری "+(positive?"مثبت ":"منفی ")+fa(Math.abs(average))+" درصد"}>
  {positive?"+":"−"}{fa(Math.abs(average))}٪
 </div>;
}
