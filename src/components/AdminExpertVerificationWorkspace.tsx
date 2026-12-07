import {useEffect,useState} from "react";
import {CheckCircle2,FileBadge,RefreshCw,ShieldCheck,XCircle} from "lucide-react";
import {supabase} from "../lib/supabase";
import AdminReportAccessSelector, {type ReportAccessDraft} from "./AdminReportAccessSelector";
const db=supabase as any;
type Expert={id:string;public_name:string;user_id:string;verification_status:string;country_id:string|null};
type Credential={id:string;expert_profile_id:string|null;owner_user_id:string;credential_type:string;issuing_body:string|null;credential_ref:string|null;document_ref:string|null;verification_status:string;review_note:string|null;expert_profiles?:Expert};
export default function AdminExpertVerificationWorkspace(){
 const [rows,setRows]=useState<Credential[]>([]),[profiles,setProfiles]=useState<Expert[]>([]),[reviewer,setReviewer]=useState<string|null>(null),[notes,setNotes]=useState<Record<string,string>>({}),[reportDrafts,setReportDrafts]=useState<Record<string,ReportAccessDraft>>({}),[busy,setBusy]=useState(""),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true);
 async function refresh(){if(!supabase)return;setLoading(true);const [p,c,u,g]=await Promise.all([
  db.from("expert_profiles").select("id,public_name,user_id,verification_status,country_id").order("created_at",{ascending:false}).limit(200),
  db.from("expert_credentials").select("id,expert_profile_id,owner_user_id,credential_type,issuing_body,credential_ref,document_ref,verification_status,review_note").order("created_at",{ascending:false}).limit(500),
  db.rpc("current_sarina_user_id"),
  db.rpc("admin_list_sarina_report_access")
 ]);if(p.error||c.error)setNotice(p.error?.message||c.error?.message||"بارگذاری ناموفق بود.");setProfiles(p.data||[]);setRows(c.data||[]);setReviewer(u.data||null);
  const grants=(g.data||[]) as Array<{principal_type:string;expert_profile_id:string|null;access_level:string;region_ids:string[]}>;
  setReportDrafts(Object.fromEntries((p.data||[]).map((profile:Expert)=>{const grant=grants.find(item=>item.principal_type==="specialist"&&item.expert_profile_id===profile.id);return [profile.id,{level:grant?.access_level||"none",regionIds:grant?.region_ids||[]}];})));
  if(g.error)setNotice("فهرست سطح دسترسی گزارش‌ها در انتظار اعمال مهاجرت پایگاه داده است.");
  setLoading(false);
 }
 useEffect(()=>{void refresh();},[]);
 async function openDocument(row:Credential){if(!row.document_ref||!supabase){setNotice("فایل مدرک ثبت نشده است.");return;}const signed=await supabase.storage.from("expert-credentials").createSignedUrl(row.document_ref,90);if(signed.error){setNotice(signed.error.message);return;}window.open(signed.data.signedUrl,"_blank","noopener,noreferrer");}
 async function reviewCredential(row:Credential,status:"verified"|"rejected"){if(!supabase||!reviewer)return;setBusy(row.id);setNotice("");const {error}=await db.from("expert_credentials").update({verification_status:status,reviewed_by_user_id:reviewer,reviewed_by_organization_id:null,reviewed_at:new Date().toISOString(),review_note:notes[row.id]?.trim()||null}).eq("id",row.id);setBusy("");if(error){setNotice(error.message);return;}setNotice("نتیجه بررسی مدرک ثبت شد.");await refresh();}
 function draftFor(p:Expert):ReportAccessDraft{return reportDrafts[p.id]??{level:"none",regionIds:[]};}
 async function reviewProfile(p:Expert,status:"verified"|"rejected"|"suspended"){
  if(!supabase)return;
  const draft=draftFor(p);
  const needsRegions=["regional_technical_summary","assigned_cases_and_regional_summary"].includes(draft.level);
  if(status==="verified"&&needsRegions&&draft.regionIds.length===0){setNotice("برای سطح گزارش انتخابی متخصص، دست‌کم یک محدوده را مشخص کنید.");return;}
  setBusy(p.id);setNotice("");
  const {error}=await db.rpc("admin_review_expert_profile_with_report_access",{
   p_profile_id:p.id,p_status:status,
   p_report_access_level:status==="verified"?draft.level:"none",
   p_region_ids:status==="verified"?draft.regionIds:[]
  });
  setBusy("");
  if(error){setNotice("تأیید صلاحیت و ثبت سطح گزارش انجام نشد: "+error.message);return;}
  setNotice(status==="verified"?"صلاحیت متخصص تأیید شد و سطح دسترسی گزارش‌ها همراه با همان تصمیم ثبت شد.":status==="suspended"?"متخصص تعلیق شد و دسترسی گزارش‌های او لغو شد.":"صلاحیت متخصص رد شد و دسترسی گزارش‌ها فعال نشد.");
  await refresh();
 }
 async function saveReportAccess(p:Expert){
  if(!supabase)return;
  const draft=draftFor(p);
  const needsRegions=["regional_technical_summary","assigned_cases_and_regional_summary"].includes(draft.level);
  if(needsRegions&&draft.regionIds.length===0){setNotice("برای این سطح گزارش، دست‌کم یک محدوده را انتخاب کنید.");return;}
  setBusy("access:"+p.id);setNotice("");
  const {error}=await db.rpc("admin_set_sarina_report_access",{
   p_principal_type:"specialist",p_target_user_id:p.user_id,p_organization_id:null,
   p_expert_profile_id:p.id,p_access_level:draft.level,p_region_ids:draft.regionIds
  });
  setBusy("");
  if(error){setNotice("ذخیره سطح دسترسی انجام نشد: "+error.message);return;}
  setNotice("سطح دسترسی گزارش‌های متخصص به‌روزرسانی شد.");
  await refresh();
 }
 const pending=rows.filter(r=>r.verification_status==="pending");
 return <section dir="rtl" className="admin-expert-verification">
  <div className="page-heading"><span className="eyebrow">کنترل کیفیت و اعتماد</span><h1>بررسی صلاحیت متخصصان</h1><p>مدارک را مشاهده کنید، نتیجه بررسی را ثبت کنید و فقط پس از ارزیابی انسانی پروفایل را تأیید کنید.</p></div>
  {notice&&<div className="notice">{notice}</div>}
  <div className="admin-stat-grid"><article className="admin-stat"><span><FileBadge/></span><small>مدارک در انتظار بررسی</small><strong>{pending.length}</strong></article><article className="admin-stat"><span><ShieldCheck/></span><small>متخصصان تأییدشده</small><strong>{profiles.filter(p=>p.verification_status==="verified").length}</strong></article><article className="admin-stat"><span><XCircle/></span><small>نیازمند اصلاح / ردشده</small><strong>{profiles.filter(p=>p.verification_status==="rejected").length}</strong></article></div>
  {loading?<div className="empty-state">در حال دریافت پرونده‌های صلاحیت...</div>:<><section className="expert-panel"><h2>مدارک ارسالی</h2>{rows.length===0?<div className="empty-state">مدرکی برای بررسی ثبت نشده است.</div>:<div className="expert-list">{rows.map(r=>{const p=profiles.find(x=>x.id===r.expert_profile_id||x.user_id===r.owner_user_id);return <article key={r.id}><div className="admin-expert-credential"><b>{p?.public_name||"کاربر SARINA"}</b><p>{r.credential_type} · {r.issuing_body||"مرجع صادرکننده نامشخص"} · {r.credential_ref||"بدون شناسه"}</p><small>وضعیت مدرک: {r.verification_status}</small>{r.review_note&&<small>یادداشت قبلی: {r.review_note}</small>}<textarea rows={2} placeholder="یادداشت بررسی یا دلیل رد..." value={notes[r.id]||""} onChange={e=>setNotes(old=>({...old,[r.id]:e.target.value}))}/></div><div className="admin-expert-actions">{r.document_ref&&<button onClick={()=>void openDocument(r)}>مشاهده فایل خصوصی</button>}{r.verification_status==="pending"&&<><button disabled={busy===r.id} onClick={()=>void reviewCredential(r,"verified")}><CheckCircle2 size={15}/> تأیید مدرک</button><button disabled={busy===r.id} onClick={()=>void reviewCredential(r,"rejected")}><XCircle size={15}/> رد مدرک</button></>}</div></article>;})}</div>}</section>
  <section className="expert-panel"><h2>وضعیت صلاحیت و سطح گزارش‌های هر متخصص</h2><div className="expert-list">{profiles.map(p=><article key={p.id}>
    <div><b>{p.public_name}</b><p>وضعیت فعلی: {p.verification_status}</p><small>مدارک ثبت‌شده: {rows.filter(r=>r.expert_profile_id===p.id).length}</small></div>
    <AdminReportAccessSelector principalType="specialist" countryId={p.country_id} value={draftFor(p)} onChange={next=>setReportDrafts(old=>({...old,[p.id]:next}))} disabled={busy===p.id||busy==="access:"+p.id}/>
    <div className="admin-expert-actions">
     {p.verification_status!=="verified"&&<button disabled={busy===p.id} onClick={()=>void reviewProfile(p,"verified")}>تأیید متخصص و ثبت سطح گزارش</button>}
     {p.verification_status!=="rejected"&&<button disabled={busy===p.id} onClick={()=>void reviewProfile(p,"rejected")}>رد / نیازمند اصلاح</button>}
     {p.verification_status==="verified"&&<><button disabled={busy!==""} onClick={()=>void saveReportAccess(p)}>ذخیره سطح دسترسی گزارش</button><button disabled={busy===p.id} onClick={()=>void reviewProfile(p,"suspended")}>تعلیق و لغو دسترسی</button></>}
    </div>
   </article>)}</div></section></>}
  <button className="expert-link" onClick={()=>void refresh()}><RefreshCw size={15}/> تازه‌سازی</button>
 </section>;
}
