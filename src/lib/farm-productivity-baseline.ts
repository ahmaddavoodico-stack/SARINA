import {supabase} from "./supabase";

type CropInput={
 id:string;crop_id:string;crop_label:string|null;variety_label:string|null;
 tree_age_years:number|null;tree_count:number|null;yield_quantity:number|null;
 yield_unit:string|null;yield_period:string|null;crop_role:string;
 planted_area:number|null;area_unit?:string|null;
};
type Benchmark={
 metric_value:number|string;unit_code:string;statistic_type:string;crop_code:string|null;
 variety_code:string|null;region_code:string|null;geographic_resolution:string|null;age_min_years:number|null;age_max_years:number|null;
 benchmark_basis:string;source_name:string;source_url:string|null;source_license:string|null;
 sample_size:number|null;quality_label:string;period_start:string|null;period_end:string|null;
 methodology_notes:string|null;
};
const normalize=(value:string|null|undefined)=>String(value??"").normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").trim().toLocaleLowerCase("fa").replace(/\s+/g," ");
function actualKgPerTree(crop:CropInput,farmAreaHa:number):number|null{
 if(crop.yield_quantity===null||!Number.isFinite(Number(crop.yield_quantity)))return null;
 const amount=Number(crop.yield_quantity);
 if(crop.yield_unit==="kg_per_tree")return amount;
 if(!crop.tree_count||crop.tree_count<=0)return null;
 if(crop.yield_unit==="ton_total")return amount*1000/crop.tree_count;
 if(crop.yield_unit==="ton_per_hectare"){
  const area=Number(crop.planted_area??farmAreaHa);
  return area>0?amount*1000*area/crop.tree_count:null;
 }
 return null;
}
function findBenchmark(crop:CropInput,benchmarks:Benchmark[],province:string|null,district:string|null):Benchmark|null{
 if(crop.tree_age_years===null||!crop.variety_label?.trim())return null;
 const variety=normalize(crop.variety_label);
 const matches=benchmarks.filter(b=>{
  const regionMatches=b.geographic_resolution==="district"
   ? normalize(b.region_code)===normalize(district)
   : b.geographic_resolution==="province"
    ? normalize(b.region_code)===normalize(province)
    : false;
  if(b.benchmark_basis!=="per_tree"||b.unit_code!=="kg/tree/year")return false;
  if(!["median","mean"].includes(b.statistic_type)||!["high","medium"].includes(b.quality_label))return false;
  if(normalize(b.crop_code)!==normalize(crop.crop_id)&&normalize(b.crop_code)!==normalize(crop.crop_label))return false;
  if(normalize(b.variety_code)!==variety)return false;
  if(!regionMatches)return false;
  if(b.age_min_years!==null&&Number(crop.tree_age_years)<Number(b.age_min_years))return false;
  if(b.age_max_years!==null&&Number(crop.tree_age_years)>Number(b.age_max_years))return false;
  if(b.age_min_years===null||b.age_max_years===null)return false;
  return true;
 });
 matches.sort((a,b)=>{
  const regionRank=(x:Benchmark)=>x.geographic_resolution==="district"?0:1;
  const qualityRank=(x:Benchmark)=>({high:0,medium:1,low:2,unknown:3}[x.quality_label]??4);
  return regionRank(a)-regionRank(b)||qualityRank(a)-qualityRank(b)||(a.statistic_type==="median"?-1:1);
 });
 return matches[0]??null;
}

export async function createInitialFarmProductivityBaseline(input:{
 farmId:string;fieldId:string;createdBy:string;farmAreaHa:number;
 province:string|null;district:string|null;crops:CropInput[];
}):Promise<{created:boolean;measuredCrops:number;matchedBenchmarks:number;message:string}>{
 if(!supabase)return {created:false,measuredCrops:0,matchedBenchmarks:0,message:"پایگاه داده در دسترس نیست."};
 let benchmarkRows:any[]=[];
 const {data:loadedBenchmarks,error:benchmarkError}=await (supabase as any).from("farm_productivity_benchmarks")
  .select("metric_value,unit_code,statistic_type,crop_code,variety_code,region_code,geographic_resolution,age_min_years,age_max_years,benchmark_basis,source_name,source_url,source_license,sample_size,quality_label,period_start,period_end,methodology_notes")
  .eq("metric_code","yield_per_tree").eq("status","published").limit(500);
 if(benchmarkError){
  if(/age_min_years|age_max_years|benchmark_basis|column .* does not exist|schema cache/i.test(benchmarkError.message))console.warn("Age-aware benchmark migration is pending; saving the farm baseline without a regional comparison.",benchmarkError);
  else throw benchmarkError;
 }else benchmarkRows=loadedBenchmarks??[];
 const benchmarks=benchmarkRows as Benchmark[];
 const profiles=input.crops.filter(c=>c.crop_role==="main_crop").map(c=>{
  const actual=actualKgPerTree(c,input.farmAreaHa);
  const annualComparable=!!c.yield_period&&["per_year","average"].includes(c.yield_period);
  const benchmark=annualComparable?findBenchmark(c,benchmarks,input.province,input.district):null;
  const expected=benchmark?Number(benchmark.metric_value):null;
  return {
   crop_cycle_id:c.id,crop_id:c.crop_id,crop_label:c.crop_label,variety:c.variety_label,
   age_years:c.tree_age_years,tree_count:c.tree_count,planted_area_ha:c.planted_area,
   actual_yield_per_tree_kg:actual,actual_yield_period:c.yield_period,actual_yield_unit:c.yield_period==="last_season"?"kg/tree/season":"kg/tree/year",
   actual_yield_source:actual===null?null:"farmer_reported",
   expected_yield_per_tree_kg:expected,
   expected_yield_basis:benchmark?.unit_code??null,
   expected_yield_statistic:benchmark?.statistic_type??null,
   benchmark:benchmark?{
    source_name:benchmark.source_name,source_url:benchmark.source_url,source_license:benchmark.source_license,
    sample_size:benchmark.sample_size,quality_label:benchmark.quality_label,
    age_min_years:benchmark.age_min_years,age_max_years:benchmark.age_max_years,
    region_code:benchmark.region_code,period_start:benchmark.period_start,period_end:benchmark.period_end,
    methodology_notes:benchmark.methodology_notes
   }:null,
   comparison_gap_percent:actual!==null&&expected!==null&&expected>0?Number(((actual-expected)/expected*100).toFixed(1)):null,
   status:actual===null?"missing_actual":benchmark?"matched":"awaiting_regional_reference"
  };
 });
 const measured=profiles.filter(p=>p.actual_yield_per_tree_kg!==null);
 const matched=profiles.filter(p=>p.expected_yield_per_tree_kg!==null);
 const completeness=profiles.length?Math.round(measured.length/profiles.length*100):0;
 const missing=measured.length===profiles.length&&profiles.length>0?[]:["yield_per_tree"];
 const snapshot={
  schema_version:"2.0",baseline_kind:"initial_registration",created_at:new Date().toISOString(),
  farm_context:{province:input.province,district:input.district,area_ha:input.farmAreaHa},
  crop_profiles:profiles,
  reference_method:"published benchmark matched by crop, exact variety, age range and district/province; only per-tree annual references are comparable",
  benchmark_coverage:{crop_count:profiles.length,matched_count:matched.length,unmatched_count:profiles.length-matched.length}
 };
 const {data:baseline,error:baselineError}=await (supabase as any).from("farm_productivity_baselines").insert({
  farm_id:input.farmId,field_id:input.fieldId,status:"draft",completeness_percent:completeness,
  missing_metric_codes:missing,metrics_snapshot:snapshot,created_by:input.createdBy,
  notes:"خط پایه اولیه هنگام ثبت مزرعه؛ مقادیر گزارش‌شده از مرجع منطقه‌ای جدا هستند و تا تأیید داده‌ها پیش‌نویس باقی می‌ماند."
 }).select("id").single();
 if(baselineError)throw baselineError;
 if(measured.length){
  const rows=profiles.filter(p=>p.actual_yield_per_tree_kg!==null).map(p=>({
   farm_id:input.farmId,field_id:input.fieldId,crop_cycle_id:p.crop_cycle_id,
   metric_code:"yield_per_tree",metric_value:p.actual_yield_per_tree_kg,unit_code:p.actual_yield_unit,
   source_type:"farmer_reported",quality_label:"unknown",confidence_score:null,
   notes:"برداشت گزارش‌شده در زمان ثبت اولیه مزرعه؛ مقدار مرجع منطقه‌ای جداگانه در snapshot خط پایه نگهداری شده است."
  }));
  const {error:measurementError}=await (supabase as any).from("farm_productivity_measurements").insert(rows);
  if(measurementError)console.warn("Yield measurements were retained in the baseline snapshot; metric-definition migration may still be pending.",measurementError);
 }
 return {created:true,measuredCrops:measured.length,matchedBenchmarks:matched.length,message:"خط پایه اولیه به‌صورت پیش‌نویس ثبت شد."};
}
