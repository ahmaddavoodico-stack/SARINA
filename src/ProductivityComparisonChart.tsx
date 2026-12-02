import {useEffect,useMemo,useState} from "react";
import {Activity,Info,RefreshCw,TrendingDown,TrendingUp} from "lucide-react";
import {supabase} from "./lib/supabase";

type Crop={id:string;crop_label:string|null;variety_label:string|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;status:string};
type Measurement={id:string;crop_cycle_id:string|null;metric_value:number;unit_code:string;observed_at:string;source_type:string;quality_label:string};
type Benchmark={id:string;crop_code:string|null;variety_code:string|null;country_code:string|null;region_code:string|null;metric_value:number;unit_code:string;period_start:string|null;period_end:string|null;sample_size:number|null;source_name:string;source_url:string|null;quality_label:string;geographic_resolution:string|null};
const db=supabase as any;
const fa=(v:number)=>Number(v).toLocaleString("fa-IR",{maximumFractionDigits:2});
const norm=(v:string|null|undefined)=>(v||"").trim().toLocaleLowerCase("fa");
function aliases(label:string|null|undefined){const v=norm(label);if(["خرما","نخل خرما","date","dates","phoenix dactylifera"].includes(v))return ["577","date","dates","خرما","phoenix dactylifera"];return [v];}
function matchBenchmark(b:Benchmark,c:Crop,farm:any){
 const cropAliases=aliases(c.crop_label);
 if(!b.crop_code||!cropAliases.includes(norm(b.crop_code)))return false;
 if(b.variety_code&&norm(b.variety_code)!==norm(c.variety_label))return false;
 const country=String(farm?.country_code||"").toUpperCase();
 const region=norm(farm?.region_code||farm?.province_code||"");
 if(b.country_code&&String(b.country_code).toUpperCase()!==country)return false;
 if(b.region_code&&norm(b.region_code)!==region)return false;
 return true;
}
export default function ProductivityComparisonChart({farmId}:{farmId:string}){
 const[crops,setCrops]=useState<Crop[]>([]),[measurements,setMeasurements]=useState<Measurement[]>([]),[benchmarks,setBenchmarks]=useState<Benchmark[]>([]);
 const[farm,setFarm]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(){
  if(!farmId)return;setLoading(true);setError("");
  const [farmResult,cropResult,measurementResult,benchmarkResult]=await Promise.all([
   db.from("farms").select("*").eq("id",farmId).maybeSingle(),
   db.from("crop_cycles").select("id,crop_label,variety_label,yield_quantity,yield_unit,yield_period,status").eq("farm_id",farmId).in("status",["active","planned"]).limit(100),
   db.from("farm_productivity_measurements").select("id,crop_cycle_id,metric_value,unit_code,observed_at,source_type,quality_label").eq("farm_id",farmId).eq("metric_code","marketable_yield").order("observed_at",{ascending:false}).limit(100),
   db.from("farm_productivity_benchmarks").select("id,crop_code,variety_code,country_code,region_code,metric_value,unit_code,period_start,period_end,sample_size,source_name,source_url,quality_label,geographic_resolution").eq("metric_code","marketable_yield").eq("status","published").limit(500)
  ]);
  if(farmResult.error||cropResult.error||measurementResult.error||benchmarkResult.error){
   setError([farmResult.error?.message,cropResult.error?.message,measurementResult.error?.message,benchmarkResult.error?.message].filter(Boolean).join(" · "));
  }
  setFarm(farmResult.data||null);setCrops((cropResult.data||[]) as Crop[]);
  setMeasurements((measurementResult.data||[]) as Measurement[]);setBenchmarks((benchmarkResult.data||[]) as Benchmark[]);
  setLoading(false);
 }
 useEffect(()=>{void load();},[farmId]);
 const rows=useMemo(()=>crops.filter(c=>c.status==="active").map(c=>{
  const m=measurements.find(x=>x.crop_cycle_id===c.id);
  const reported=m?{value:Number(m.metric_value),unit:m.unit_code,source:m.source_type,quality:m.quality_label,date:m.observed_at}:c.yield_quantity!==null&&c.yield_quantity!==undefined?{value:Number(c.yield_quantity),unit:c.yield_unit||"واحد ثبت‌شده",source:"farmer_reported",quality:"unknown",date:""}:null;
  const benchmark=benchmarks.filter(b=>matchBenchmark(b,c,farm)&&reported&&b.unit_code===reported.unit).sort((a,b)=>String(b.period_end||"").localeCompare(String(a.period_end||"")))[0]||null;
  return {crop:c,reported,benchmark};
 }),[crops,measurements,benchmarks,farm]);
 return <section className="panel" style={{margin:"16px 0",padding:16,borderRadius:18}} aria-label="مقایسه عملکرد محصول با مقدار معمول">
  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:8}}>
   <div style={{display:"flex",alignItems:"center",gap:8}}><Activity size={19}/><div><strong>مقایسه عملکرد با مقدار معمول</strong><div style={{fontSize:12,color:"#64756b",marginTop:3}}>برداشت گزارش‌شده در برابر معیار معتبر منطقه‌ای</div></div></div>
   <button type="button" className="text-button" onClick={()=>void load()} disabled={loading} aria-label="به‌روزرسانی مقایسه"><RefreshCw size={15}/></button>
  </div>
  {loading?<p>در حال بررسی عملکرد و منابع آماری…</p>:error?<p role="alert" style={{color:"#a33"}}>دریافت اطلاعات مقایسه کامل نشد: {error}</p>:rows.length===0?<div style={{padding:"14px 0",color:"#64756b"}}>پس از مشخص‌شدن محصول فعال، SARINA بررسی معیار معمول همان محصول را آغاز می‌کند.</div>:rows.map(({crop,reported,benchmark})=>{
   const comparable=!!reported&&!!benchmark;
   const max=comparable?Math.max(reported!.value,benchmark!.metric_value,1):Math.max(reported?.value||0,1);
   const ratio=comparable?reported!.value/benchmark!.metric_value*100:null;
   return <article key={crop.id} style={{padding:"13px 0",borderTop:"1px solid #e8eee8"}}>
    <div style={{fontWeight:700}}>{crop.crop_label||"محصول ثبت‌شده"}{crop.variety_label?" · "+crop.variety_label:""}</div>
    {reported?<div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:12,alignItems:"center",marginTop:10}}>
     <div>
      <div style={{fontSize:12,color:"#64756b",marginBottom:5}}>برداشت اعلام‌شده / ثبت‌شده</div>
      <div style={{height:11,background:"#edf1ed",borderRadius:20,overflow:"hidden"}}><div style={{height:"100%",width:Math.max(3,reported.value/max*100)+"%",background:"#4c9565",borderRadius:20}}/></div>
     </div>
     <strong style={{whiteSpace:"nowrap"}}>{fa(reported.value)} {reported.unit}</strong>
    </div>:<p style={{fontSize:13,color:"#64756b",margin:"8px 0"}}>مقدار برداشت این محصول هنوز گزارش نشده است؛ این پرسش باید هنگام برداشت و از طریق گفت‌وگوی SARINA مطرح شود، نه با فرم‌ پرکردن در این صفحه.</p>}
    {benchmark&&reported?<div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:12,alignItems:"center",marginTop:9}}>
     <div><div style={{fontSize:12,color:"#64756b",marginBottom:5}}>مقدار معمول مستند · {benchmark.geographic_resolution||benchmark.region_code||benchmark.country_code||"منبع عمومی"}</div><div style={{height:11,background:"#edf1ed",borderRadius:20,overflow:"hidden"}}><div style={{height:"100%",width:Math.max(3,benchmark.metric_value/max*100)+"%",background:"#d9a441",borderRadius:20}}/></div></div>
     <strong style={{whiteSpace:"nowrap"}}>{fa(benchmark.metric_value)} {benchmark.unit_code}</strong>
    </div>:<div style={{display:"flex",gap:8,alignItems:"flex-start",marginTop:10,color:"#6d746f",fontSize:12}}><Info size={16} style={{flexShrink:0}}/><span>معیار هم‌محصول، هم‌واحد و هم‌منطقه هنوز در منابع تأییدشده SARINA پیدا نشده است؛ عدد جایگزین یا میانگین حدسی نمایش داده نمی‌شود.</span></div>}
    {comparable&&<div style={{display:"flex",alignItems:"center",gap:6,marginTop:10,fontSize:13,fontWeight:700,color:ratio!>=100?"#34764b":"#b36a2d"}}>{ratio!>=100?<TrendingUp size={16}/>:<TrendingDown size={16}/>} {fa(ratio!)}٪ مقدار معمول {ratio!>=100?"یا بیشتر":"؛ پایین‌تر از مقدار معمول"}</div>}
    {benchmark&&<div style={{fontSize:11,color:"#78837b",marginTop:6}}>منبع: {benchmark.source_name} · دوره: {benchmark.period_start||"—"} تا {benchmark.period_end||"—"} · نمونه: {benchmark.sample_size??"نامشخص"}{benchmark.source_url?" · "+benchmark.source_url:""}</div>}
   </article>;
  })}
  <div style={{fontSize:11,color:"#78837b",marginTop:10}}>مقایسه فقط با تطبیق دقیق محصول، رقم (در صورت درج در منبع)، منطقه و واحد انجام می‌شود. گزارش کشاورز و آمار مرجع دو داده مستقل‌اند.</div>
 </section>;
}
