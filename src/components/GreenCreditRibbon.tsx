import {useEffect,useState} from "react";
import {ArrowLeft,Leaf} from "lucide-react";
import {supabase} from "../lib/supabase";
type Props={variant:"farmer"|"specialist";profileId?:string|null;onOpenDetails?:()=>void};
const db=supabase as any;
export default function GreenCreditRibbon({variant,profileId,onOpenDetails}:Props){
 const [balance,setBalance]=useState<number|null>(null),[loading,setLoading]=useState(variant==="specialist"),[unavailable,setUnavailable]=useState(false);
 useEffect(()=>{if(variant!=="specialist")return;let active=true;async function load(){if(!supabase||!profileId){if(active){setUnavailable(true);setLoading(false);}return;}setLoading(true);const {data,error}=await db.from("specialist_workspace_credit_ledger").select("id,delta_units").eq("expert_profile_id",profileId).order("created_at",{ascending:false}).limit(1000);if(!active)return;if(error||(data||[]).length>=1000){setUnavailable(true);setBalance(null);}else{setUnavailable(false);setBalance((data||[]).reduce((sum:any,row:any)=>sum+Number(row.delta_units||0),0));}setLoading(false);}void load();return()=>{active=false;};},[variant,profileId]);
 const copy=variant==="farmer"?{title:"اعتبار سبز",detail:"اعتبار و پاداش‌های سبز کشاورزی",value:"در حال آماده‌سازی",note:"موجودی واقعی پس از اتصال دفترکل نمایش داده می‌شود."}:{title:"اعتبار سبز متخصص",detail:"اعتبار حرفه‌ای بر پایه ثبت‌های تأییدشده",value:loading?"در حال دریافت…":unavailable?"اطلاعات فعلاً در دسترس نیست":(balance??0).toLocaleString("fa-IR")+" واحد",note:loading?"":unavailable?"برای جلوگیری از نمایش عدد نادرست، موجودی نشان داده نمی‌شود.":"موجودی ثبت‌شده در دفترکل"};
 const content=<><span className="green-credit-ribbon-icon"><Leaf size={18}/></span><span className="green-credit-ribbon-copy"><b>{copy.title}</b><small>{copy.detail}</small></span><span className="green-credit-ribbon-value"><strong>{copy.value}</strong><small>{copy.note}</small></span>{variant==="specialist"&&<ArrowLeft size={16} className="green-credit-ribbon-arrow"/>}</>;
 return variant==="specialist"?<button type="button" className="green-credit-ribbon" onClick={onOpenDetails} aria-label="نمایش جزئیات اعتبار سبز متخصص">{content}</button>:<div className="green-credit-ribbon" role="note" aria-label="وضعیت اعتبار سبز کشاورز">{content}</div>;
}
