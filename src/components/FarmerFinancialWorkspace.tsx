import {useEffect,useState} from "react";
import {Coins,RefreshCw,Wallet} from "lucide-react";
import {supabase} from "../lib/supabase";
import FarmFinancialSummary from "./FarmFinancialSummary";

type FarmRow={id:string;farm_name:string};
const db=supabase as any;

export default function FarmerFinancialWorkspace({onOpenFarms}:{onOpenFarms:()=>void}){
 const [farms,setFarms]=useState<FarmRow[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 async function load(){
  if(!supabase){setLoading(false);setError("اتصال به اطلاعات مزرعه در دسترس نیست.");return;}
  setLoading(true);setError("");
  const {data,error:queryError}=await db.from("farms").select("id,farm_name").order("created_at",{ascending:false}).limit(100);
  if(queryError){setError("دریافت فهرست مزارع ناموفق بود. لطفاً دوباره تلاش کنید.");setFarms([]);}
  else setFarms((data||[]) as FarmRow[]);
  setLoading(false);
 }
 useEffect(()=>{void load();},[]);
 return <section dir="rtl" style={{maxWidth:920,margin:"0 auto"}}>
  <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginBottom:16,padding:"16px",border:"1px solid #e0e9df",borderRadius:18,background:"linear-gradient(130deg,#f7fbf5,#fff)"}}>
   <div style={{display:"flex",alignItems:"center",gap:11}}>
    <span style={{width:42,height:42,borderRadius:13,display:"grid",placeItems:"center",background:"#e5f1e2",color:"#28633d"}}><Coins size={22}/></span>
    <div><span style={{fontSize:11,color:"#718576"}}>داشبورد اقتصادی کشاورز</span><h1 style={{margin:"2px 0 0",fontSize:20,color:"#28543b"}}>درآمد و عملکرد مالی</h1><p style={{margin:"4px 0 0",fontSize:11,color:"#748477",lineHeight:1.7}}>نمای کلی فروش، موجودی محصول، هزینه‌های ثبت‌شده و برآورد مالی هر مزرعه.</p></div>
   </div>
   <button type="button" onClick={()=>void load()} disabled={loading} aria-label="به‌روزرسانی فهرست مزارع" style={{display:"inline-flex",alignItems:"center",gap:6,padding:"9px 11px",border:"1px solid #dce7da",borderRadius:10,background:"#fff",color:"#42664a",font:"inherit",fontSize:11}}><RefreshCw size={15}/> تازه‌سازی</button>
  </header>
  {loading?<div className="empty-state">در حال دریافت مزارع…</div>:error?<div className="notice warning" role="alert">{error}</div>:farms.length===0?<div className="empty-state"><Wallet size={28}/><strong>هنوز مزرعه‌ای ثبت نشده است</strong><p>پس از ثبت مزرعه، اطلاعات مالی و فروش آن در این بخش نمایش داده می‌شود.</p><button type="button" onClick={onOpenFarms}>ثبت مزرعه</button></div>:<div style={{display:"grid",gap:14}}>{farms.map(farm=><article key={farm.id} style={{minWidth:0,padding:13,border:"1px solid #e3ebe1",borderRadius:17,background:"#fff"}}><h2 style={{margin:"0 0 8px",fontSize:14,color:"#315d40"}}>{farm.farm_name||"مزرعه بدون نام"}</h2><FarmFinancialSummary farmId={farm.id}/></article>)}</div>}
  <p style={{marginTop:14,fontSize:10,lineHeight:1.8,color:"#829083"}}>اعداد این بخش فقط بر اساس فروش، هزینه‌ها و فاکتورهایی محاسبه می‌شوند که در SARINA ثبت شده‌اند؛ اطلاعات ناقص یا ارزهای متفاوت ممکن است برآورد سود را محدود کنند.</p>
 </section>;
}
