import {useCallback,useEffect,useState} from "react";
import {BarChart3,ExternalLink,RefreshCw,Sprout} from "lucide-react";
import {supabase} from "../lib/supabase";
import {createInitialFarmProductivityBaseline} from "../lib/farm-productivity-baseline";

type Props={farmId:string;authUserId:string};
type Baseline={baseline_date:string;status:string;completeness_percent:number;metrics_snapshot:Record<string,any>|null;created_at:string};
const fmt=(value:number)=>Number(value).toLocaleString("fa-IR",{maximumFractionDigits:1});
export default function FarmProductivityBaselineCard({farmId,authUserId}:Props){
 const[baseline,setBaseline]=useState<Baseline|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  if(!supabase)return;setLoading(true);setError("");
  try{const{data,error}=await (supabase as any).from("farm_productivity_baselines").select("baseline_date,status,completeness_percent,metrics_snapshot,created_at").eq("farm_id",farmId).order("created_at",{ascending:false}).limit(1).maybeSingle();if(error)throw error;setBaseline(data as Baseline|null);}
  catch(e){setError(e instanceof Error?e.message:"دریافت خط پایه ممکن نشد.");}
  finally{setLoading(false);}
 },[farmId]);
 useEffect(()=>{void load();},[load]);
 async function create(){
  if(!supabase)return;setSaving(true);setError("");setNotice("");
  try{
   const[{data:farm,error:farmError},{data:crops,error:cropsError},{data:fields,error:fieldsError},{data:profile,error:profileError}]=await Promise.all([
    (supabase as any).from("farms").select("total_area,area_unit,farm_province,farm_district").eq("id",farmId).single(),
    (supabase as any).from("crop_cycles").select("id,crop_id,crop_label,variety_label,tree_age_years,tree_count,yield_quantity,yield_unit,yield_period,crop_role,planted_area,area_unit").eq("farm_id",farmId),
    (supabase as any).from("farm_fields").select("id").eq("farm_id",farmId).limit(1),
    (supabase as any).from("users").select("id").eq("auth_user_id",authUserId).single()
   ]);
   for(const e of [farmError,cropsError,fieldsError,profileError])if(e)throw e;
   if(!fields?.[0]?.id)throw new Error("برای این مزرعه هنوز قطعه ثبت‌شده‌ای پیدا نشد.");
   const area=Number(farm.total_area??0),areaHa=farm.area_unit==="acre"?area*0.4046856422:farm.area_unit==="square_meter"?area/10000:area;
   const result=await createInitialFarmProductivityBaseline({farmId,fieldId:fields[0].id,createdBy:profile.id,farmAreaHa:areaHa,province:farm.farm_province??null,district:farm.farm_district??null,crops:crops??[]});
   setNotice(result.matchedBenchmarks?"خط پایه پیش‌نویس ساخته شد؛ "+fmt(result.matchedBenchmarks)+" مرجع منطقه‌ای منطبق پیدا شد.":"خط پایه پیش‌نویس ساخته شد؛ مرجع منطقه‌ای منطبق هنوز در بانک داده موجود نیست.");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"ساخت خط پایه ممکن نشد.");}
  finally{setSaving(false);}
 }
 const profiles=Array.isArray(baseline?.metrics_snapshot?.crop_profiles)?baseline!.metrics_snapshot!.crop_profiles:[];
 if(loading)return <div className="muted">در حال بررسی خط پایه...</div>;
 return <div style={{minWidth:180,maxWidth:290}}>
  <div style={{display:"flex",alignItems:"center",gap:6,fontWeight:600}}><BarChart3 size={15}/> خط پایه بهره‌وری</div>
  {baseline?<>
   <small className="muted">پیش‌نویس · تکمیل داده برداشت {fmt(baseline.completeness_percent)}٪</small>
   {profiles.length===0?<small className="muted" style={{display:"block"}}>اطلاعات محصول برای محاسبه ثبت نشده است.</small>:profiles.map((p:any)=><div key={p.crop_cycle_id} style={{borderTop:"1px solid var(--border)",paddingTop:6,marginTop:6}}>
    <strong>{p.crop_label||p.variety||"محصول"}</strong>{p.variety&&p.crop_label&&<small className="muted"> · {p.variety}</small>}
    {p.age_years!==null&&<small className="muted" style={{display:"block"}}>سن {fmt(p.age_years)} سال</small>}
    {p.actual_yield_per_tree_kg!==null?<small style={{display:"block"}}>واقعی: {fmt(p.actual_yield_per_tree_kg)} {p.actual_yield_unit||"kg/tree"}</small>:<small className="muted" style={{display:"block"}}>برداشت واقعی قابل تبدیل به کیلوگرم/درخت ثبت نشده</small>}
    {p.expected_yield_per_tree_kg!==null?<><small style={{display:"block"}}>مرجع: {fmt(p.expected_yield_per_tree_kg)} {p.expected_yield_basis||"kg/tree/year"}</small>{p.comparison_gap_percent!==null&&<small style={{display:"block"}}>فاصله از مرجع: {fmt(p.comparison_gap_percent)}٪</small>}{p.benchmark?.source_url&&<a href={p.benchmark.source_url} target="_blank" rel="noreferrer" style={{fontSize:12,display:"inline-flex",alignItems:"center",gap:4}}>منبع مرجع <ExternalLink size={12}/></a>}</>:<small className="muted" style={{display:"block"}}>مرجع منطقه‌ای منطبق هنوز موجود نیست.</small>}
   </div>)}
   <small className="muted" style={{display:"block",marginTop:6}}>این نسخه پیش‌نویس است؛ داده گزارش‌شده و مرجع پژوهشی جدا نگهداری می‌شوند.</small>
  </>:<div style={{marginTop:6}}>
   <small className="muted" style={{display:"block"}}>برای این مزرعه هنوز خط پایه اولیه ساخته نشده است.</small>
   <button type="button" className="text-button" onClick={()=>void create()} disabled={saving}><Sprout size={14}/>{saving?"در حال ساخت...":"ساخت خط پایه از پرونده موجود"}</button>
  </div>}
  {baseline&&<button type="button" className="text-button" onClick={()=>void create()} disabled={saving}><Sprout size={14}/>{saving?"در حال بازسازی...":"بازسازی نسخه خط پایه"}</button>}
  {notice&&<small style={{display:"block",color:"var(--success,#16834a)"}}>{notice}</small>}
  {error&&<small style={{display:"block",color:"var(--danger,#b42318)"}}>{error}</small>}
  <button type="button" className="text-button" onClick={()=>void load()} disabled={saving} aria-label="بازخوانی خط پایه"><RefreshCw size={13}/> بازخوانی</button>
 </div>;
}
