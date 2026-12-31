import {useEffect,useState} from "react";
import {Bell,CheckCheck,MessageCircle,X} from "lucide-react";
import {supabase} from "../lib/supabase";

type Notice={id:string;event_type:string;preview:string|null;created_at:string;read_at:string|null;request_id:string|null;consultation_id:string|null};
type Props={userId:string|null;open:boolean;onClose:()=>void;onOpenMessages:()=>void};
const db=supabase as any;
const titleFor=(type:string)=>({new_message:"پیام جدید",recommendation_created:"توصیه تخصصی جدید",recommendation_updated:"به‌روزرسانی توصیه",case_update:"به‌روزرسانی پرونده"} as Record<string,string>)[type]||"اعلان SARINA";
const dateLabel=(value:string)=>new Date(value).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"});

export default function NotificationCenter({userId,open,onClose,onOpenMessages}:Props){
 const[rows,setRows]=useState<Notice[]>([]);
 const[loading,setLoading]=useState(false);
 const[busy,setBusy]=useState(false);
 const[error,setError]=useState("");
 const load=async()=>{
  if(!supabase||!userId){setRows([]);return;}
  setLoading(true);setError("");
  const{data,error:queryError}=await db.from("expert_case_notifications")
   .select("id,event_type,preview,created_at,read_at,request_id,consultation_id")
   .eq("recipient_user_id",userId).order("created_at",{ascending:false}).limit(50);
  if(queryError)setError("دریافت اعلان‌ها انجام نشد. لطفاً دوباره تلاش کنید.");
  else setRows((data||[]) as Notice[]);
  setLoading(false);
 };
 useEffect(()=>{
  if(!open||!userId)return;
  void load();
  if(!supabase)return;
  const channel=supabase.channel("sarina-notification-center-"+userId)
   .on("postgres_changes",{event:"*",schema:"public",table:"expert_case_notifications",filter:"recipient_user_id=eq."+userId},()=>{void load();})
   .subscribe();
  return()=>{void supabase.removeChannel(channel);};
 },[open,userId]);
 if(!open)return null;
 const unread=rows.filter(row=>!row.read_at).length;
 const markAllRead=async()=>{
  if(!supabase||!userId||!unread||busy)return;
  setBusy(true);const now=new Date().toISOString();
  const{error:updateError}=await db.from("expert_case_notifications").update({read_at:now})
   .eq("recipient_user_id",userId).is("read_at",null);
  if(updateError)setError("ثبت وضعیت خوانده‌شدن اعلان‌ها انجام نشد.");
  else setRows(old=>old.map(row=>row.read_at?row:{...row,read_at:now}));
  setBusy(false);
 };
 const openNotice=async(row:Notice)=>{
  if(!row.read_at&&supabase&&userId){
   const now=new Date().toISOString();
   const{error:updateError}=await db.from("expert_case_notifications").update({read_at:now})
    .eq("id",row.id).eq("recipient_user_id",userId).is("read_at",null);
   if(!updateError)setRows(old=>old.map(item=>item.id===row.id?{...item,read_at:now}:item));
  }
  onOpenMessages();
 };
 return <div className="sarina-notification-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
  <section className="sarina-notification-panel" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="sarina-notification-title">
   <header className="sarina-notification-header">
    <div className="sarina-notification-heading"><span><Bell size={19}/></span><div><strong id="sarina-notification-title">اعلان‌های SARINA</strong><small>{unread?unread.toLocaleString("fa-IR")+" اعلان خوانده‌نشده":"همه اعلان‌ها بررسی شده‌اند"}</small></div></div>
    <button type="button" onClick={onClose} aria-label="بستن اعلان‌ها"><X size={19}/></button>
   </header>
   {unread>0&&<div className="sarina-notification-actions"><button type="button" onClick={()=>void markAllRead()} disabled={busy}><CheckCheck size={15}/>{busy?"در حال ثبت...":"خواندن همه"}</button></div>}
   <div className="sarina-notification-list" aria-live="polite">
    {loading&&<div className="sarina-notification-empty">در حال دریافت اعلان‌ها…</div>}
    {!loading&&error&&<div className="sarina-notification-error">{error}<button type="button" onClick={()=>void load()}>تلاش دوباره</button></div>}
    {!loading&&!error&&!rows.length&&<div className="sarina-notification-empty"><Bell size={25}/><strong>هنوز اعلانی ندارید</strong><span>وقتی پیام یا رویداد تازه‌ای برای شما ثبت شود، اینجا نمایش داده می‌شود.</span></div>}
    {!loading&&!error&&rows.map(row=><button type="button" key={row.id} className={"sarina-notification-row"+(row.read_at?" is-read":" is-unread")} onClick={()=>void openNotice(row)}>
     <span className="sarina-notification-icon"><MessageCircle size={18}/></span><span className="sarina-notification-copy"><strong>{titleFor(row.event_type)}</strong><span>{row.preview||"برای مشاهده جزئیات، وارد گفت‌وگوی مرتبط شوید."}</span><small>{dateLabel(row.created_at)}</small></span>{!row.read_at&&<i aria-label="خوانده‌نشده"/>}
    </button>)}
   </div>
   <footer className="sarina-notification-footer">اعلان‌های این بخش از رویدادهای ثبت‌شده و مجاز حساب شما دریافت می‌شوند.</footer>
  </section>
 </div>;
}
