import {useEffect,useState} from "react";
import {BadgeCheck,RefreshCw,Store,XCircle} from "lucide-react";
import {supabase} from "../lib/supabase";

type Seller={
 id:string;seller_type:string;owner_user_id:string;owner_name:string|null;owner_email:string|null;owner_phone:string|null;
 display_name:string;legal_name:string|null;description:string|null;country_code:string|null;region:string|null;city:string|null;
 contact_email:string|null;contact_phone:string|null;verification_status:string;verification_notes:string|null;created_at:string;
};
const db=supabase as any;
const sellerTypeLabel:Record<string,string>={farmer:"کشاورز",individual:"فروشنده مستقل",specialist:"متخصص",company:"شرکت"};
export default function AdminMarketplaceSellerReviewWorkspace(){
 const [rows,setRows]=useState<Seller[]>([]);
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function refresh(){
  if(!supabase)return;
  setLoading(true);setError("");
  const {data,error}=await db.rpc("admin_list_marketplace_review_queue");
  if(error){setError("دریافت صف بررسی فروشندگان انجام نشد: "+error.message);setRows([]);setLoading(false);return;}
  const sellers=(data?.pending_sellers||[]) as Seller[];
  setRows(sellers);
  setNotes(current=>Object.fromEntries(sellers.map(s=>[s.id,current[s.id]??s.verification_notes??""])));
  setLoading(false);
 }
 useEffect(()=>{void refresh();},[]);
 async function review(seller:Seller,status:"verified"|"rejected"){
  if(!supabase)return;
  setBusy(seller.id);setError("");setNotice("");
  const {data,error}=await db.rpc("admin_review_marketplace_seller",{p_seller_id:seller.id,p_status:status,p_notes:notes[seller.id]?.trim()||null});
  setBusy(null);
  if(error){setError("ثبت نتیجه بررسی مجوز فروشندگی انجام نشد: "+error.message);return;}
  if(!data?.success){setError("سامانه نتیجه تأیید یا رد فروشندگی را تأیید نکرد.");return;}
  setNotice(status==="verified"?"مجوز فعالیت فروشندگی تأیید شد؛ فروشگاه می‌تواند طبق ضوابط بازارگاه فعالیت کند.":"درخواست مجوز فعالیت فروشندگی رد شد؛ فروشگاه حذف نشده و مالک می‌تواند نتیجه را مشاهده کند.");
  await refresh();
 }
 return <section className="admin-console" dir="rtl">
  <div className="admin-heading"><div><span className="eyebrow">بازارگاه SARINA</span><h1>بررسی مجوز فروشندگی</h1><p>ساخت فروشگاه از بررسی مجوز فعالیت جداست. در این بخش فقط اجازه فعالیت عمومی فروشنده بررسی می‌شود.</p></div><button type="button" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/> تازه‌سازی</button></div>
  {error&&<div className="notice warning" role="alert">{error}</div>}{notice&&<div className="notice">{notice}</div>}
  {loading?<div className="empty-state">در حال دریافت درخواست‌های فروشندگی...</div>:rows.length===0?<div className="empty-state"><BadgeCheck size={28}/><strong>درخواست در انتظار بررسی وجود ندارد</strong><p>فروشگاه‌های جدید پس از ایجاد، در همین بخش برای بررسی مجوز فعالیت نمایش داده می‌شوند.</p></div>:
   <div className="admin-application-review-list">{rows.map(s=><article className="admin-application-review-card" key={s.id}>
    <div className="admin-application-review-head"><div><span className="eyebrow">{sellerTypeLabel[s.seller_type]||s.seller_type}</span><h3>{s.display_name}</h3><p>{[s.region,s.city,s.country_code].filter(Boolean).join(" / ")||"مکان ثبت نشده"}</p></div><span className="admin-application-status">در انتظار بررسی</span></div>
    <div className="admin-application-meta"><span>{s.owner_name||"نام مالک ثبت نشده"} · {s.owner_email||"ایمیل ثبت نشده"}</span><span>{s.owner_phone||s.contact_phone||"تلفن ثبت نشده"}</span><span>{new Date(s.created_at).toLocaleDateString("fa-IR")}</span></div>
    {s.description&&<p>{s.description}</p>}
    <label>یادداشت بررسی<textarea rows={2} value={notes[s.id]||""} onChange={e=>setNotes(current=>({...current,[s.id]:e.target.value}))} placeholder="نکته یا دلیل رد درخواست (اختیاری)"/></label>
    <div className="admin-application-review-actions"><button type="button" className="primary-button" disabled={busy===s.id} onClick={()=>void review(s,"verified")}><BadgeCheck size={15}/> {busy===s.id?"در حال ثبت...":"تأیید مجوز فعالیت"}</button><button type="button" className="danger-action" disabled={busy===s.id} onClick={()=>void review(s,"rejected")}><XCircle size={15}/> رد درخواست</button></div>
   </article>)}</div>}
 </section>;
}
