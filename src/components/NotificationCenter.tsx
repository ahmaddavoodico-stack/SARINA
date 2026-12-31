import {useEffect,useState} from "react";
import {Bell,CheckCheck,MessageCircle,X,Smartphone,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Notice={id:string;event_type:string;preview:string|null;created_at:string;read_at:string|null;request_id:string|null;consultation_id:string|null};
type Props={userId:string|null;open:boolean;onClose:()=>void;onOpenMessages:()=>void;onReadChange?:()=>void};
const db=supabase as any;
const titleFor=(type:string)=>({new_message:"پیام جدید",recommendation_created:"توصیه تخصصی جدید",recommendation_updated:"به‌روزرسانی توصیه",case_update:"به‌روزرسانی پرونده"} as Record<string,string>)[type]||"اعلان SARINA";
const dateLabel=(value:string)=>new Date(value).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"});
const vapidPublicKey=(import.meta as any).env?.VITE_SARINA_VAPID_PUBLIC_KEY as string|undefined;
const decodeVapidKey=(value:string)=>{const padded=value+"=".repeat((4-value.length%4)%4);const raw=atob(padded.replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,char=>char.charCodeAt(0));};
type PushState="checking"|"unsupported"|"config-missing"|"permission-denied"|"not-subscribed"|"subscribed"|"error";

export default function NotificationCenter({userId,open,onClose,onOpenMessages,onReadChange}:Props){
 const[rows,setRows]=useState<Notice[]>([]);
 const[loading,setLoading]=useState(false);
 const[busy,setBusy]=useState(false);
 const[error,setError]=useState("");
 const[pushState,setPushState]=useState<PushState>("checking");
 const[pushBusy,setPushBusy]=useState(false);
 const[pushMessage,setPushMessage]=useState("");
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
 useEffect(()=>{
  if(!open)return;
  let active=true;
  const inspect=async()=>{
   if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){if(active)setPushState("unsupported");return;}
   if(Notification.permission==="denied"){if(active)setPushState("permission-denied");return;}
   try{
    const registration=await navigator.serviceWorker.ready;
    const subscription=await registration.pushManager.getSubscription();
    if(!subscription){if(active)setPushState(vapidPublicKey?"not-subscribed":"config-missing");return;}
    if(supabase&&userId){
     const json=subscription.toJSON();
     if(json.endpoint&&json.keys?.p256dh&&json.keys?.auth){
      const ua=navigator.userAgent;
      const platform=/iPhone|iPad|iPod/i.test(ua)?"ios-pwa":/Android/i.test(ua)?"android-pwa":/Mobile/i.test(ua)?"web":"desktop";
      await db.from("sarina_push_subscriptions").upsert({user_id:userId,endpoint:json.endpoint,p256dh:json.keys.p256dh,auth_key:json.keys.auth,expiration_time:subscription.expirationTime?new Date(subscription.expirationTime).toISOString():null,platform,user_agent:ua.slice(0,500),enabled:true,updated_at:new Date().toISOString()},{onConflict:"user_id,endpoint"});
     }
    }
    if(active)setPushState("subscribed");
   }catch{if(active)setPushState("error");}
  };
  void inspect();
  return()=>{active=false;};
 },[open,userId]);
 if(!open)return null;
 const unread=rows.filter(row=>!row.read_at).length;
 const markAllRead=async()=>{
  if(!supabase||!userId||!unread||busy)return;
  setBusy(true);const now=new Date().toISOString();
  const{error:updateError}=await db.from("expert_case_notifications").update({read_at:now})
   .eq("recipient_user_id",userId).is("read_at",null);
  if(updateError)setError("ثبت وضعیت خوانده‌شدن اعلان‌ها انجام نشد.");
  else{setRows(old=>old.map(row=>row.read_at?row:{...row,read_at:now}));onReadChange?.();}
  setBusy(false);
 };
 const enablePush=async()=>{
  if(!supabase||!userId||pushBusy)return;
  if(!vapidPublicKey){setPushState("config-missing");setPushMessage("کلید عمومی سرویس اعلان هنوز در تنظیمات انتشار ثبت نشده است.");return;}
  if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){setPushState("unsupported");return;}
  setPushBusy(true);setPushMessage("");
  try{
   const permission=await Notification.requestPermission();
   if(permission!=="granted"){setPushState(permission==="denied"?"permission-denied":"not-subscribed");setPushMessage(permission==="denied"?"اجازه اعلان در تنظیمات مرورگر مسدود شده است.":"برای فعال‌سازی باید اجازه اعلان را بدهید.");return;}
   const registration=await navigator.serviceWorker.ready;
   const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeVapidKey(vapidPublicKey)});
   const json=subscription.toJSON();
   if(!json.endpoint||!json.keys?.p256dh||!json.keys?.auth)throw new Error("اطلاعات اشتراک مرورگر کامل نیست.");
   const ua=navigator.userAgent;
   const platform=/iPhone|iPad|iPod/i.test(ua)?"ios-pwa":/Android/i.test(ua)?"android-pwa":/Mobile/i.test(ua)?"web":"desktop";
   const{error:saveError}=await db.from("sarina_push_subscriptions").upsert({user_id:userId,endpoint:json.endpoint,p256dh:json.keys.p256dh,auth_key:json.keys.auth,expiration_time:subscription.expirationTime?new Date(subscription.expirationTime).toISOString():null,platform,user_agent:ua.slice(0,500),enabled:true,updated_at:new Date().toISOString()},{onConflict:"user_id,endpoint"});
   if(saveError)throw saveError;
   setPushState("subscribed");
   setPushMessage("این دستگاه با موفقیت ثبت شد. ارسال اعلان پس‌زمینه پس از اتصال نهایی سرویس ارسال فعال می‌شود.");
  }catch(err){setPushState("error");setPushMessage(err instanceof Error?err.message:"ثبت این دستگاه انجام نشد.");}
  finally{setPushBusy(false);}
 };
 const disablePush=async()=>{
  if(!supabase||!userId||pushBusy)return;
  setPushBusy(true);setPushMessage("");
  try{
   const registration=await navigator.serviceWorker.ready;
   const subscription=await registration.pushManager.getSubscription();
   if(subscription){
    const{error:deleteError}=await db.from("sarina_push_subscriptions").delete().eq("user_id",userId).eq("endpoint",subscription.endpoint);
    if(deleteError)throw deleteError;
    await subscription.unsubscribe();
   }
   setPushState(vapidPublicKey?"not-subscribed":"config-missing");
   setPushMessage("اعلان‌های این دستگاه غیرفعال شدند.");
  }catch(err){setPushState("error");setPushMessage(err instanceof Error?err.message:"غیرفعال‌سازی انجام نشد.");}
  finally{setPushBusy(false);}
 };
 const pushStatus=pushState==="subscribed"?"این دستگاه برای دریافت اعلان ثبت شده است":pushState==="permission-denied"?"اجازه اعلان در تنظیمات مرورگر مسدود است":pushState==="unsupported"?"مرورگر یا بستر فعلی از اعلان وب پشتیبانی نمی‌کند":pushState==="config-missing"?"اتصال ارسال اعلان هنوز در تنظیمات سرور تکمیل نشده است":pushState==="error"?"بررسی یا ثبت اعلان با خطا روبه‌رو شد":pushState==="checking"?"در حال بررسی این دستگاه…":"اعلان گوشی هنوز فعال نشده است";
 const openNotice=async(row:Notice)=>{
  if(!row.read_at&&supabase&&userId){
   const now=new Date().toISOString();
   const{error:updateError}=await db.from("expert_case_notifications").update({read_at:now})
    .eq("id",row.id).eq("recipient_user_id",userId).is("read_at",null);
   if(!updateError){setRows(old=>old.map(item=>item.id===row.id?{...item,read_at:now}:item));onReadChange?.();}
  }
  onOpenMessages();
 };
 return <div className="sarina-notification-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
  <section className="sarina-notification-panel" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="sarina-notification-title">
   <header className="sarina-notification-header">
    <div className="sarina-notification-heading"><span><Bell size={19}/></span><div><strong id="sarina-notification-title">اعلان‌های SARINA</strong><small>{unread?unread.toLocaleString("fa-IR")+" اعلان خوانده‌نشده":"همه اعلان‌ها بررسی شده‌اند"}</small></div></div>
    <button type="button" onClick={onClose} aria-label="بستن اعلان‌ها"><X size={19}/></button>
   </header>
   <div className="sarina-push-settings">
    <span className="sarina-push-settings-icon"><Smartphone size={18}/></span>
    <span className="sarina-push-settings-copy"><strong>اعلان روی گوشی</strong><small>{pushStatus}</small></span>
    {pushState==="subscribed"?<button type="button" onClick={()=>void disablePush()} disabled={pushBusy}>{pushBusy?"...":"خاموش‌کردن"}</button>:<button type="button" onClick={()=>void enablePush()} disabled={pushBusy||pushState==="checking"||pushState==="unsupported"||pushState==="permission-denied"||pushState==="config-missing"}>{pushBusy?"در حال ثبت…":"فعال‌سازی"}</button>}
   </div>
   {pushMessage&&<div className="sarina-push-feedback" role="status"><ShieldCheck size={14}/>{pushMessage}</div>}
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
