import {useEffect,useMemo,useState} from "react";
import {MapPin,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

export type ReportAccessPrincipal = "organization" | "company" | "specialist";
export type ReportAccessDraft = { level: string; regionIds: string[] };
type Region = { id: string; country_id: string; display_name: string; region_level: string; parent_region_id: string | null };
const regionCache = new Map<string, Promise<Region[]>>();

const options: Record<ReportAccessPrincipal, Array<{value:string;label:string;description:string;regions:boolean}>> = {
  organization: [
    {value:"none",label:"بدون دسترسی به گزارش‌ها",description:"فقط امکانات عادی حساب فعال می‌ماند.",regions:false},
    {value:"regional_summary",label:"گزارش خلاصه منطقه‌ای",description:"شاخص‌ها و نیازهای تجمیعی؛ بدون هویت کشاورز یا جزئیات پرونده.",regions:true},
    {value:"regional_operations",label:"گزارش عملیاتی زیرساخت منطقه",description:"کمبودهای آب، خاک، زهکشی و زیرساخت به‌صورت تجمیعی در مناطق انتخابی.",regions:true},
    {value:"authorized_referrals",label:"ارجاعات مجاز به سازمان",description:"فقط درخواست‌ها و پرونده‌هایی که رسماً به همین سازمان ارجاع شده‌اند و مجوز لازم را دارند.",regions:false},
  ],
  company: [
    {value:"none",label:"بدون دسترسی به گزارش‌ها",description:"فقط امکانات عادی حساب فعال می‌ماند.",regions:false},
    {value:"demand_summary",label:"خلاصه تقاضای تجمیعی",description:"حجم نیاز بازار به کالا و خدمات؛ بدون نام کشاورز، مزرعه یا پرونده.",regions:true},
    {value:"regional_demand",label:"تقاضای تفکیک‌شده منطقه‌ای",description:"تقاضای تجمیعی بر اساس منطقه و گروه محصول/خدمت؛ بدون اطلاعات هویتی یا داده خام مزرعه.",regions:true},
  ],
  specialist: [
    {value:"none",label:"بدون دسترسی به گزارش‌ها",description:"فقط امکانات عادی حساب فعال می‌ماند.",regions:false},
    {value:"assigned_cases",label:"پرونده‌ها و ارجاعات تخصیص‌یافته",description:"فقط پرونده‌هایی که به این متخصص ارجاع شده و مجوز دسترسی دارند.",regions:false},
    {value:"regional_technical_summary",label:"خلاصه فنی منطقه‌ای",description:"الگوهای فنی تجمیعی در مناطق انتخابی؛ بدون دسترسی عمومی به هویت یا پرونده کشاورزان.",regions:true},
    {value:"assigned_cases_and_regional_summary",label:"پرونده‌های تخصیص‌یافته + خلاصه فنی منطقه‌ای",description:"ترکیب دو سطح بالا؛ پرونده‌ها همچنان فقط در محدوده ارجاع مجاز.",regions:true},
  ],
};

const regionLevelText: Record<string,string> = {national:"کشور",province:"استان",county:"شهرستان",district:"بخش",service_center:"مرکز خدمات"};

const levelText: Record<string,string> = {
  none:"بدون دسترسی",
  regional_summary:"خلاصه منطقه‌ای",
  regional_operations:"عملیات زیرساخت منطقه",
  authorized_referrals:"ارجاعات مجاز",
  demand_summary:"خلاصه تقاضا",
  regional_demand:"تقاضای منطقه‌ای",
  assigned_cases:"پرونده‌های تخصیص‌یافته",
  regional_technical_summary:"خلاصه فنی منطقه‌ای",
  assigned_cases_and_regional_summary:"پرونده تخصیص‌یافته + خلاصه منطقه‌ای",
};

export default function AdminReportAccessSelector({
  principalType,countryId,value,onChange,disabled=false,
}:{
  principalType:ReportAccessPrincipal;
  countryId:string|null;
  value:ReportAccessDraft;
  onChange:(next:ReportAccessDraft)=>void;
  disabled?:boolean;
}){
  const [regions,setRegions]=useState<Region[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const choices=options[principalType];
  const selected=choices.find(option=>option.value===value.level)??choices[0];
  useEffect(()=>{
    let active=true;
    async function load(){
      if(!selected.regions){setRegions([]);setError("");setLoading(false);return;}
      if(!supabase||!countryId){setRegions([]);setLoading(false);return;}
      setLoading(true);setError("");
      try {
        let request=regionCache.get(countryId);
        if(!request){
          request=(async()=>{
            const {data,error:queryError}=await (supabase as any)
              .from("agricultural_admin_regions")
              .select("id,country_id,display_name,region_level,parent_region_id")
              .eq("country_id",countryId).eq("is_active",true)
              .order("region_level").order("display_name").limit(300);
            if(queryError)throw queryError;
            return (data||[]) as Region[];
          })();
          regionCache.set(countryId,request);
        }
        const loaded=await request;
        if(!active)return;
        setRegions(loaded);
      } catch(queryError) {
        if(!active)return;
        regionCache.delete(countryId);
        setError("فهرست محدوده‌ها بارگذاری نشد: "+(queryError instanceof Error?queryError.message:"خطای ناشناخته"));
        setRegions([]);
      }
      if(active)setLoading(false);
    }
    void load();
    return()=>{active=false;};
  },[countryId,selected.regions]);
  const regionMap=useMemo(()=>new Map(regions.map(region=>[region.id,region])),[regions]);
  function toggleRegion(id:string){
    const next=value.regionIds.includes(id)?value.regionIds.filter(item=>item!==id):[...value.regionIds,id];
    onChange({...value,regionIds:next});
  }
  return <section className="admin-report-access" aria-label="سطح دسترسی به گزارش‌های سارینا">
    <div className="admin-report-access-title"><ShieldCheck size={17}/><strong>سطح دسترسی به گزارش‌های SARINA</strong></div>
    <label className="admin-report-access-label">سطح مجاز گزارش
      <select value={value.level} disabled={disabled} onChange={event=>{
        const next=choices.find(option=>option.value===event.target.value)??choices[0];
        onChange({level:next.value,regionIds:next.regions?value.regionIds:[]});
      }}>
        {choices.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
    <p className="admin-report-access-description">{selected.description}</p>
    {selected.regions&&<div className="admin-report-regions">
      <div className="admin-report-access-label"><MapPin size={15}/> محدوده‌های مجاز گزارش</div>
      {!countryId?<p className="admin-report-access-warning">برای اعطای گزارش منطقه‌ای، کشور ثبت‌شده باید در پرونده متقاضی مشخص باشد.</p>
      :loading?<p className="admin-report-access-muted">در حال دریافت محدوده‌های فعال...</p>
      :error?<p className="admin-report-access-warning">{error}</p>
      :regions.length===0?<p className="admin-report-access-warning">برای کشور این متقاضی محدوده فعال ثبت نشده است؛ فعلاً سطح منطقه‌ای قابل اعطا نیست.</p>
      :<div className="admin-report-region-list">{regions.map(region=><label key={region.id} className={value.regionIds.includes(region.id)?"selected":""}>
        <input type="checkbox" checked={value.regionIds.includes(region.id)} disabled={disabled} onChange={()=>toggleRegion(region.id)}/>
        <span>{region.display_name}</span><small>{regionLevelText[region.region_level]||region.region_level}</small>
      </label>)}</div>}
      {countryId&&regions.length>0&&value.regionIds.length===0&&<p className="admin-report-access-warning">برای این سطح، دست‌کم یک محدوده باید انتخاب شود.</p>}
      {value.regionIds.some(id=>!regionMap.has(id))&&<p className="admin-report-access-warning">برخی محدوده‌های ذخیره‌شده دیگر فعال یا در دسترس نیستند؛ انتخاب را بازبینی کنید.</p>}
    </div>}
    <p className="admin-report-access-footnote">این مجوز فقط نوع گزارش را مشخص می‌کند؛ مجوز هویت کشاورز، مشاهده اطلاعات خام مزرعه یا اقدام اجرایی ایجاد نمی‌کند. رضایت و ارجاع معتبر همچنان الزامی است.</p>
  </section>;
}

export {levelText};
