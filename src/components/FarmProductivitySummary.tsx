import {useEffect,useState} from "react";
import {Banknote,Droplets,FlaskConical,Info,Leaf,PackageCheck,Sprout,X} from "lucide-react";
import {supabase} from "../lib/supabase";

type Baseline={id:string;field_id:string|null;crop_cycle_id:string|null;baseline_date:string;status:string;metrics_snapshot:Record<string,any>|null;created_at:string};
type MetricRow={id:string;field_id:string|null;crop_cycle_id:string|null;metric_code:string;metric_value:number|string;unit_code:string;observed_at:string;period_start:string|null;period_end:string|null;source_type:string;quality_label:string;confidence_score:number|null;notes:string|null};
type ContextRow={id:string;field_id:string|null;crop_cycle_id:string|null;factor_code:string;numeric_value:number|string|null;text_value:string|null;unit_code:string|null;observed_at:string;period_start:string|null;period_end:string|null;source_type:string;quality_label:string;confidence_score:number|null;notes:string|null};
type Domain="production"|"water"|"inputs"|"waste"|"soil"|"economics";
type Indicator={key:string;label:string;group:string;domain:Domain;baseline:number;current:number;unit:string;changePercent:number;improvementPercent:number;observedAt:string;source:string;quality:string;confidenceScore:number|null;scoreEligible:boolean;scoreImprovementPercent:number|null;note?:string};
type Summary={status:"loading"|"no_baseline"|"incomplete_baseline"|"insufficient_data"|"ready"|"error";score:number|null;baselineDate?:string;comparisonCount:number;domainCount:number;confidence:number|null;indicators:Indicator[];message:string;error?:string};

const db=supabase as any;
const metricConfig:Record<string,{label:string;group:string;domain:Domain;direction:"higher"|"lower";score:boolean}> = {
 marketable_yield:{label:"برداشت قابل فروش",group:"برداشت",domain:"production",direction:"higher",score:true},
 marketable_yield_per_tree:{label:"برداشت قابل فروش هر درخت",group:"برداشت",domain:"production",direction:"higher",score:true},
 yield_per_tree:{label:"برداشت هر درخت",group:"برداشت",domain:"production",direction:"higher",score:true},
 bunches_per_tree:{label:"تعداد خوشه هر درخت",group:"برداشت",domain:"production",direction:"higher",score:true},
 average_bunch_weight:{label:"وزن متوسط خوشه",group:"برداشت",domain:"production",direction:"higher",score:true},
 fruit_quality_grade_a_share:{label:"سهم محصول ممتاز",group:"کیفیت",domain:"production",direction:"higher",score:true},
 water_applied:{label:"آب مصرف‌شده",group:"آب",domain:"water",direction:"lower",score:false},
 water_productivity:{label:"بهره‌وری آب",group:"آب",domain:"water",direction:"higher",score:true},
 input_cost:{label:"هزینه نهاده‌ها",group:"هزینه",domain:"economics",direction:"lower",score:false},
 gross_revenue:{label:"درآمد ناخالص",group:"اقتصاد",domain:"economics",direction:"higher",score:false},
 marketable_loss_rate:{label:"نرخ ضایعات قابل فروش",group:"ضایعات",domain:"waste",direction:"lower",score:true},
 harvest_loss_rate:{label:"نرخ افت و ضایعات برداشت",group:"ضایعات",domain:"waste",direction:"lower",score:true},
 soil_ec:{label:"شوری خاک (EC)",group:"خاک",domain:"soil",direction:"lower",score:true},
 soil_organic_matter:{label:"ماده آلی خاک",group:"خاک",domain:"soil",direction:"higher",score:true},
 labor_hours:{label:"ساعت کار",group:"هزینه",domain:"economics",direction:"lower",score:false}
};
const contextConfig:Record<string,{label:string;group:string;domain:Domain;direction:"higher"|"lower";score:boolean}> = {
 irrigation_volume:{label:"حجم آب آبیاری",group:"آب",domain:"water",direction:"lower",score:false},
 fertilizer_n:{label:"کود نیتروژنی",group:"کود",domain:"inputs",direction:"lower",score:false},
 fertilizer_p:{label:"کود فسفری",group:"کود",domain:"inputs",direction:"lower",score:false},
 fertilizer_k:{label:"کود پتاسیمی",group:"کود",domain:"inputs",direction:"lower",score:false},
 pesticide_use:{label:"مصرف سموم",group:"سموم",domain:"inputs",direction:"lower",score:false},
};
const domainWeights:Record<Domain,number>={production:30,water:20,inputs:20,waste:15,soil:10,economics:5};
const fa=(value:number)=>Number(value).toLocaleString("fa-IR",{maximumFractionDigits:1});
const sourceFa=(value:string)=>({farmer_reported:"گزارش کشاورز",measured:"اندازه‌گیری",laboratory:"آزمایشگاه",official:"منبع رسمی",remote_estimate:"برآورد سنجش‌ازدور",modelled:"مدل محاسباتی",inferred:"استنباطی"} as Record<string,string>)[value]||"منبع ثبت‌شده";
const qualityValue=(quality:string,confidence:number|null)=>confidence!==null&&Number.isFinite(Number(confidence))?Number(confidence):({high:.9,medium:.7,low:.4,unknown:.25} as Record<string,number>)[quality]??.25;
function sameScope(row:{field_id:string|null;crop_cycle_id:string|null},baseline:Baseline){return row.field_id===baseline.field_id&&row.crop_cycle_id===baseline.crop_cycle_id;}
function samePeriod(base:any,row:{period_start:string|null;period_end:string|null}){
 const baseHas=!!(base?.period_start||base?.period_end),currentHas=!!(row.period_start||row.period_end);
 if(!baseHas&&!currentHas)return true;
 if(baseHas!==currentHas||!base?.period_start||!base?.period_end||!row.period_start||!row.period_end)return false;
 const days=(a:string,b:string)=>Math.round((new Date(b+"T00:00:00Z").getTime()-new Date(a+"T00:00:00Z").getTime())/86400000)+1;
 const a=days(base.period_start,base.period_end),b=days(row.period_start,row.period_end);
 return a>0&&b>0&&Math.abs(a-b)<=Math.max(2,Math.round(Math.max(a,b)*.1));
}
function relativeChange(base:number,current:number){return base===0?null:((current-base)/Math.abs(base))*100;}
function unitBasis(unit:string){const value=unit.toLowerCase().replace(/\s/g,"");if(value.includes("/ha")||value.includes("ha-1"))return "ha";if(value.includes("/tree")||value.includes("tree-1")||value.includes("درخت"))return "tree";return "other";}
function compatibleYieldBasis(inputUnit:string,yieldUnit:string){return unitBasis(inputUnit)===unitBasis(yieldUnit);}
function metricSnapshot(snapshot:Record<string,any>,code:string){const row=snapshot?.[code];if(!row||row.value===undefined||row.value===null)return null;const value=Number(row.value);return Number.isFinite(value)?{...row,value,unit:String(row.unit||row.unit_code||"")}:null;}
function indicatorFromMetric(code:string,base:any,current:MetricRow):Indicator|null{
 const config=metricConfig[code];if(!config||!base||!samePeriod(base,current)||String(base.unit||"")!==current.unit_code)return null;
 const currentValue=Number(current.metric_value),baselineValue=Number(base.value);if(!Number.isFinite(currentValue)||!Number.isFinite(baselineValue))return null;
 const change=relativeChange(baselineValue,currentValue);if(change===null)return null;
 return {key:code,label:config.label,group:config.group,domain:config.domain,baseline:baselineValue,current:currentValue,unit:current.unit_code,changePercent:change,improvementPercent:config.direction==="higher"?change:-change,observedAt:current.observed_at,source:current.source_type,quality:current.quality_label,confidenceScore:current.confidence_score,scoreEligible:config.score,scoreImprovementPercent:config.score? (config.direction==="higher"?change:-change):null};
}
function indicatorFromContext(code:string,base:any,current:ContextRow):Indicator|null{
 const config=contextConfig[code];if(!config||!base||base.value===undefined||base.value===null||!samePeriod(base,current)||String(base.unit||"")!==String(current.unit_code||""))return null;
 const currentValue=Number(current.numeric_value),baselineValue=Number(base.value);if(!Number.isFinite(currentValue)||!Number.isFinite(baselineValue))return null;
 const change=relativeChange(baselineValue,currentValue);if(change===null)return null;
 return {key:code,label:config.label,group:config.group,domain:config.domain,baseline:baselineValue,current:currentValue,unit:String(current.unit_code||""),changePercent:change,improvementPercent:config.direction==="higher"?change:-change,observedAt:current.observed_at,source:current.source_type,quality:current.quality_label,confidenceScore:current.confidence_score,scoreEligible:config.score,scoreImprovementPercent:config.score?(config.direction==="higher"?change:-change):null};
}
function buildSummary(baseline:Baseline|null,measurements:MetricRow[],contextRows:ContextRow[]):Summary{
 if(!baseline)return {status:"no_baseline",score:null,comparisonCount:0,domainCount:0,confidence:null,indicators:[],message:"برای شروع سنجش، ابتدا اندازه‌گیری‌های اصلی و یک خط پایه برای همین مزرعه ثبت کنید."};
 if(baseline.status!=="confirmed")return {status:"incomplete_baseline",score:null,baselineDate:baseline.baseline_date,comparisonCount:0,domainCount:0,confidence:null,indicators:[],message:"خط پایه هنوز کامل نیست. شاخص‌های اصلیِ فاقد داده را ثبت و سپس نسخه تأییدشده خط پایه را ایجاد کنید."};
 const snapshot=baseline.metrics_snapshot||{};
 const capturedAt=String(snapshot.__baseline_captured_at||baseline.created_at||new Date(baseline.baseline_date+"T23:59:59.999Z").toISOString());
 const later=(date:string)=>new Date(date).getTime()>new Date(capturedAt).getTime();
 const currentMetric=(code:string)=>measurements.find(row=>row.metric_code===code&&sameScope(row,baseline)&&later(row.observed_at));
 const currentContext=(code:string)=>contextRows.find(row=>row.factor_code===code&&sameScope(row,baseline)&&row.numeric_value!==null&&later(row.observed_at));
 const indicators:Indicator[]=[];
 for(const code of Object.keys(metricConfig)){
  const current=currentMetric(code),base=metricSnapshot(snapshot,code);if(current&&base){const item=indicatorFromMetric(code,base,current);if(item)indicators.push(item);}
 }
 const contextBase=(snapshot.__context_metrics||{}) as Record<string,any>;
 for(const code of Object.keys(contextConfig)){
  const current=currentContext(code),base=contextBase[code];if(current&&base){const item=indicatorFromContext(code,base,current);if(item)indicators.push(item);}
 }
 const pickYield=()=>indicators.find(i=>i.key==="marketable_yield")||indicators.find(i=>i.key==="marketable_yield_per_tree")||indicators.find(i=>i.key==="yield_per_tree");
 const yieldBase=pickYield()?{baseline:pickYield()!.baseline,current:pickYield()!.current,unit:pickYield()!.unit}:null;
 const scoreItems:Array<{key:string;domain:Domain;improvementPercent:number;quality:number}>=[];
 for(const item of indicators){
  if(item.scoreEligible&&item.scoreImprovementPercent!==null)scoreItems.push({key:item.key,domain:item.domain,improvementPercent:item.scoreImprovementPercent,quality:qualityValue(item.quality,item.confidenceScore)});
 }
 const normalizedIntensity=(item:Indicator)=>{
  if(!yieldBase||!compatibleYieldBasis(item.unit,yieldBase.unit)||item.baseline<=0||item.current<0||yieldBase.baseline<=0||yieldBase.current<=0)return null;
  const before=item.baseline/yieldBase.baseline,after=item.current/yieldBase.current;
  return relativeChange(before,after);
 };
 for(const item of indicators.filter(i=>["water_applied","irrigation_volume","fertilizer_n","fertilizer_p","fertilizer_k","input_cost"].includes(i.key))){
  if((item.key==="water_applied"||item.key==="irrigation_volume")&&indicators.some(i=>i.key==="water_productivity"))continue;
  const delta=normalizedIntensity(item);if(delta===null)continue;
  const domain:Domain=item.key==="water_applied"||item.key==="irrigation_volume"?"water":item.key==="input_cost"?"economics":"inputs";
  scoreItems.push({key:item.key+"_per_output",domain,improvementPercent:-delta,quality:qualityValue(item.quality,item.confidenceScore)});
 }
 const unique=new Map<string,{key:string;domain:Domain;improvementPercent:number;quality:number}>();
 for(const item of scoreItems)if(!unique.has(item.key))unique.set(item.key,item);
 const scored=[...unique.values()];
 const domains=[...new Set(scored.map(item=>item.domain))];
 const confidence=scored.length?scored.reduce((sum,item)=>sum+item.quality,0)/scored.length:null;
 if(scored.length<3||domains.length<2)return {status:"insufficient_data",score:null,baselineDate:baseline.baseline_date,comparisonCount:scored.length,domainCount:domains.length,confidence,indicators,message:"برای محاسبه منصفانه عدد بهره‌وری، دست‌کم سه مقایسه معتبر در دو حوزه لازم است. اطلاعات موجود همچنان در گزارش نمایش داده می‌شود."};
 const domainScores=domains.map(domain=>{
  const rows=scored.filter(item=>item.domain===domain);
  const mean=rows.reduce((sum,item)=>sum+item.improvementPercent,0)/rows.length;
  return {domain,score:50+Math.max(-25,Math.min(25,mean))*2};
 });
 const totalWeight=domainScores.reduce((sum,item)=>sum+domainWeights[item.domain],0);
 const score=Math.round(domainScores.reduce((sum,item)=>sum+item.score*domainWeights[item.domain],0)/totalWeight);
 return {status:"ready",score,baselineDate:baseline.baseline_date,comparisonCount:scored.length,domainCount:domains.length,confidence,indicators,message:"این شاخص تغییر بهره‌وری را نسبت به خط پایه همین مزرعه نشان می‌دهد؛ امتیاز ۵۰ یعنی تقریباً بدون تغییر، بالاتر از ۵۰ بهبود نسبی و پایین‌تر از ۵۰ افت نسبی."};
}
function useFarmProductivitySummary(farmId:string,refreshKey?:string|number){
 const [summary,setSummary]=useState<Summary>({status:"loading",score:null,comparisonCount:0,domainCount:0,confidence:null,indicators:[],message:"در حال دریافت داده‌های بهره‌وری…"});
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!farmId||!db){setSummary({status:"no_baseline",score:null,comparisonCount:0,domainCount:0,confidence:null,indicators:[],message:"پرونده مزرعه انتخاب نشده است."});return;}
   setSummary(s=>({...s,status:"loading",message:"در حال دریافت داده‌های بهره‌وری…",error:undefined}));
   try{
    const [baselineResult,measurementResult,contextResult]=await Promise.all([
     db.from("farm_productivity_baselines").select("id,field_id,crop_cycle_id,baseline_date,status,metrics_snapshot,created_at").eq("farm_id",farmId).order("baseline_date",{ascending:false}).order("created_at",{ascending:false}).limit(1).maybeSingle(),
     db.from("farm_productivity_measurements").select("id,field_id,crop_cycle_id,metric_code,metric_value,unit_code,observed_at,period_start,period_end,source_type,quality_label,confidence_score,notes").eq("farm_id",farmId).order("observed_at",{ascending:false}).limit(600),
     db.from("farm_productivity_context_observations").select("id,field_id,crop_cycle_id,factor_code,numeric_value,text_value,unit_code,observed_at,period_start,period_end,source_type,quality_label,confidence_score,notes").eq("farm_id",farmId).order("observed_at",{ascending:false}).limit(600)
    ]);
    if(baselineResult.error)throw baselineResult.error;if(measurementResult.error)throw measurementResult.error;if(contextResult.error)throw contextResult.error;
    if(active)setSummary(buildSummary((baselineResult.data||null) as Baseline|null,(measurementResult.data||[]) as MetricRow[],(contextResult.data||[]) as ContextRow[]));
   }catch(error){if(active)setSummary({status:"error",score:null,comparisonCount:0,domainCount:0,confidence:null,indicators:[],message:"دریافت گزارش بهره‌وری کامل نشد.",error:error instanceof Error?error.message:"خطای نامشخص"});}
  }
  void load();return()=>{active=false;};
 },[farmId,refreshKey]);
 return summary;
}
function changeText(item:Indicator){
 const delta=item.changePercent;
 const direction=delta>0?"افزایش":delta<0?"کاهش":"بدون تغییر";
 return direction+" "+fa(Math.abs(delta))+"٪";
}
function isFavorable(item:Indicator){return item.improvementPercent>1;}
function reportRows(summary:Summary){
 return summary.indicators.slice().sort((a,b)=>{
  const order=["water_applied","irrigation_volume","fertilizer_n","fertilizer_p","fertilizer_k","pesticide_use","marketable_yield","marketable_yield_per_tree","yield_per_tree","marketable_loss_rate","harvest_loss_rate","soil_ec","soil_organic_matter","input_cost","gross_revenue"];
  return order.indexOf(a.key)-order.indexOf(b.key);
 }).slice(0,8);
}
function IndicatorRow({item}:{item:Indicator}){
 const favorable=isFavorable(item),neutral=Math.abs(item.improvementPercent)<=1;
 const Icon=item.group==="آب"?Droplets:item.group==="کود"?FlaskConical:item.group==="سموم"?Leaf:item.group==="برداشت"?Sprout:item.group==="ضایعات"?PackageCheck:item.group==="خاک"?Sprout:Banknote;
 const detail=item.key.endsWith("_per_output")?"تغییر نسبت مصرف به برداشت، با واحد و مقیاس همسان":item.source==="laboratory"?"منبع آزمایشگاهی":sourceFa(item.source);
 return <div style={{display:"flex",alignItems:"center",gap:9,padding:"9px 0",borderBottom:"1px solid #e8eee8"}}>
  <span style={{width:32,height:32,borderRadius:10,display:"grid",placeItems:"center",background:"#f1f7f1",color:"#39734a",flexShrink:0}}><Icon size={17}/></span>
  <div style={{flex:1,minWidth:0}}>
   <div style={{fontWeight:750,fontSize:13,color:"#26382b"}}>{item.label}</div>
   <div style={{fontSize:11,color:"#768178",marginTop:2}}>{fa(item.baseline)} ← {fa(item.current)} {item.unit} · {detail}</div>
  </div>
  <span style={{fontSize:11,fontWeight:800,whiteSpace:"nowrap",color:neutral?"#6c7780":favorable?"#21834b":"#b44b3f"}}>{changeText(item)}</span>
 </div>;
}
function ProductivityReport({summary,onClose}:{summary:Summary;onClose?:()=>void}){
 const rows=reportRows(summary);
 return <div dir="rtl" style={{background:"#fff",color:"#26382b",border:"1px solid #e1e9e1",borderRadius:15,boxShadow:"0 12px 32px rgba(0,0,0,.2)",padding:14,maxHeight:"min(58vh,430px)",overflowY:"auto",width:"min(370px,calc(100vw - 32px))"}}>
  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
   <div style={{display:"flex",alignItems:"center",gap:8}}><Sprout size={19} color="#31804b"/><strong style={{fontSize:14}}>گزارش بهره‌وری مزرعه</strong></div>
   {onClose&&<button type="button" onClick={onClose} aria-label="بستن گزارش" style={{border:0,background:"#f1f4f1",borderRadius:20,padding:6,color:"#4b5a4d"}}><X size={16}/></button>}
  </div>
  <p style={{fontSize:11,lineHeight:1.9,color:"#68766b",margin:"8px 0"}}>{summary.message}</p>
  {summary.status==="loading"?<p style={{fontSize:12}}>در حال دریافت اطلاعات…</p>:summary.status==="error"?<p role="alert" style={{fontSize:12,color:"#a33"}}>{summary.error}</p>:rows.length===0?<div style={{padding:12,borderRadius:11,background:"#f7f9f7",fontSize:12,color:"#68766b"}}>هنوز تغییر قابل‌مقایسه‌ای ثبت نشده است. پس از ثبت خط پایه و اندازه‌گیری‌های بعدی، گزارش به‌تدریج تکمیل می‌شود.</div>:rows.map(item=><IndicatorRow key={item.key} item={item}/>)}
  <div style={{display:"flex",gap:7,alignItems:"flex-start",marginTop:10,fontSize:10,lineHeight:1.8,color:"#718075"}}><Info size={14} style={{flexShrink:0,marginTop:2}}/><span>این گزارش تغییرات مشاهده‌شده را با خط پایه مقایسه می‌کند؛ هم‌زمانی تغییرات، به‌تنهایی اثبات نمی‌کند که SARINA یا یک اقدام مشخص علت آن بوده است. کاهش مصرف کود و سم نیز باید همراه با برداشت و سلامت محصول تفسیر شود.</span></div>
  {summary.baselineDate&&<div style={{fontSize:10,color:"#879188",marginTop:6}}>خط پایه: {new Date(summary.baselineDate+"T00:00:00").toLocaleDateString("fa-IR")}</div>}
 </div>;
}
export function FarmProductivityMapIndicator({farmId,position}:{farmId:string;position?:{x:number;y:number}}){
 const summary=useFarmProductivitySummary(farmId);
 const [open,setOpen]=useState(false);
 const score=summary.score===null?"—":fa(summary.score);
 return <div dir="rtl" style={{position:"absolute",zIndex:25,left:position?position.x+"%":10,top:position?position.y+"%":undefined,bottom:position?undefined:10,pointerEvents:"auto",display:"flex",flexDirection:"column",alignItems:"flex-start",gap:7}}>
  <div style={{display:"flex",alignItems:"center",gap:5}}>
   <div title="شاخص تغییر بهره‌وری نسبت به خط پایه همین مزرعه" style={{display:"inline-flex",alignItems:"center",gap:6,padding:"6px 10px",borderRadius:13,background:"rgba(255,255,255,.94)",boxShadow:"0 3px 14px rgba(0,0,0,.22)",border:"1px solid #dfe9df",color:summary.score===null?"#64736a":summary.score>=55?"#167342":summary.score<=45?"#a7493d":"#536a58"}}>
    <Sprout size={20}/><span style={{fontSize:10,fontWeight:750}}>بهره‌وری</span><strong style={{fontSize:21,lineHeight:1,fontVariantNumeric:"tabular-nums"}}>{score}</strong><span style={{fontSize:9,color:"#78847a"}}>/۱۰۰</span>
   </div>
   <button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} aria-label="نمایش گزارش بهره‌وری" title="گزارش بهره‌وری" style={{width:34,height:34,borderRadius:12,border:"1px solid #d7e3d8",background:"#fff",color:"#39724a",fontWeight:900,fontSize:19,boxShadow:"0 3px 14px rgba(0,0,0,.22)",cursor:"pointer"}}>!</button>
  </div>
  {open&&<ProductivityReport summary={summary} onClose={()=>setOpen(false)}/>}
 </div>;
}

export function FarmProductivityCompactLine({farmId,onOpen}:{farmId:string;onOpen?:()=>void}){
 const summary=useFarmProductivitySummary(farmId);
 const score=summary.score;
 const color=score===null?"#9aa69c":score>=55?"#27834b":score<=45?"#b65348":"#718b72";
 const label=summary.status==="loading"?"در حال محاسبه":score===null?"هنوز داده کافی نیست":summary.status==="error"?"دریافت شاخص ممکن نشد":"شاخص بهره‌وری نسبت به خط پایه";
 return <button type="button" onClick={onOpen} aria-label="مشاهده گزارش بهره‌وری مزرعه" title={summary.message}
  style={{display:"block",width:"100%",textAlign:"right",direction:"rtl",padding:"9px 12px 7px",margin:"9px 0 12px",border:"1px solid #dce8dd",borderRadius:12,background:"#fff",color:"#294531",boxShadow:"0 1px 5px rgba(37,76,48,.05)",cursor:onOpen?"pointer":"default",font:"inherit"}}>
  <span style={{display:"block",fontSize:12,fontWeight:800,marginBottom:7}}>بهره‌وری مزرعه</span>
  <span role="progressbar" aria-label="شاخص بهره‌وری مزرعه" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score??undefined}
   style={{display:"block",height:6,width:"100%",overflow:"hidden",borderRadius:999,background:"#edf2ed",border:"1px solid #e2e9e2",boxSizing:"border-box"}}>
   <span style={{display:"block",height:"100%",width:score===null?"0%":score+"%",borderRadius:999,background:color,transition:"width .35s ease"}}/>
  </span>
  <span style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginTop:4}}>
   <strong style={{fontSize:16,lineHeight:1.2,fontVariantNumeric:"tabular-nums",color}}>{score===null?"—":fa(score)}</strong><span style={{fontSize:9,color:"#7b887e"}}>از ۱۰۰</span>
   <span style={{fontSize:9,color:"#7b887e"}}>{label}</span>
  </span>
 </button>;
}

export function FarmProductivityScoreCard({farmId,refreshKey}:{farmId:string;refreshKey?:string|number}){
 const summary=useFarmProductivitySummary(farmId,refreshKey);
 return <div dir="rtl" style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap",padding:"13px 15px",margin:"12px 0 18px",border:"1px solid #dce8dd",borderRadius:15,background:"linear-gradient(135deg,#f3f8f2,#fff)"}}>
  <span style={{width:42,height:42,borderRadius:13,display:"grid",placeItems:"center",background:"#e5f1e5",color:"#287144"}}><Sprout size={23}/></span>
  <div style={{flex:1,minWidth:150}}>
   <strong style={{fontSize:14,color:"#294531"}}>شاخص بهبود بهره‌وری</strong>
   <div style={{fontSize:11,color:"#708075",lineHeight:1.8}}>{summary.message}</div>
  </div>
  <div style={{textAlign:"center",minWidth:58}}>
   <strong style={{fontSize:26,lineHeight:1,color:summary.score===null?"#758078":summary.score>=55?"#167342":summary.score<=45?"#aa493f":"#55705c"}}>{summary.score===null?"—":fa(summary.score)}</strong>
   <div style={{fontSize:9,color:"#78847a"}}>از ۱۰۰</div>
  </div>
  <span style={{fontSize:10,color:"#78847a"}}>{summary.status==="ready"?summary.comparisonCount.toLocaleString("fa-IR")+" مقایسه معتبر":summary.status==="loading"?"در حال محاسبه":"داده ناکافی"}</span>
 </div>;
}
