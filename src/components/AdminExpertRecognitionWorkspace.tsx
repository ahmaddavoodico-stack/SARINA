import {useEffect,useMemo,useState} from "react";
import {Award,CheckCircle2,RefreshCw,Search,Send,ShieldCheck,UserRound} from "lucide-react";
import {supabase} from "../lib/supabase";
const db=supabase as any;
type Expert={id:string;user_id:string;public_name:string;verification_status:string;created_at:string};
type AwardRow={id:string;expert_profile_id:string;award_code:string;award_level:string;title:string;citation:string;issuer_name:string;issuer_type:string;status:string;issued_at:string|null;revoked_at:string|null};
const levelLabels:Record<string,string>={professional_appreciation:"قدردانی حرفه‌ای",impact:"تقدیر اثرگذاری",innovation:"تقدیر نوآوری",special_honor:"افتخار ویژه"};
const date=(v:string|null)=>v?new Date(v).toLocaleDateString("fa-IR"):"—";
export default function AdminExpertRecognitionWorkspace(){
 const [experts,setExperts]=useState<Expert[]>([]),[awards,setAwards]=useState<AwardRow[]>([]);
 const [selected,setSelected]=useState(""),[query,setQuery]=useState("");
 const [form,setForm]=useState({title:"تقدیرنامه آغاز همکاری با SARINA",citation:"به پاس پیوستن به شبکه متخصصان SARINA و آغاز همکاری در مسیر توانمندسازی کشاورزان و توسعه کشاورزی پایدار.",award_level:"professional_appreciation"});
 const [issuer,setIssuer]=useState<string|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState("");
 async function refresh(){
  if(!supabase)return;setLoading(true);setNotice("");
  const [p,a,u]=await Promise.all([
   db.from("expert_profiles").select("id,user_id,public_name,verification_status,created_at").eq("verification_status","verified").order("created_at",{ascending:false}).limit(500),
   db.from("expert_recognition_awards").select("id,expert_profile_id,award_code,award_level,title,citation,issuer_name,issuer_type,status,issued_at,revoked_at").order("created_at",{ascending:false}).limit(300),
   db.rpc("current_sarina_user_id")
  ]);
  if(p.error||a.error){setNotice(p.error?.message||a.error?.message||"دریافت اطلاعات با خطا روبه‌رو شد.");}
  setExperts(p.data||[]);setAwards(a.data||[]);setIssuer(u.data||null);setLoading(false);
 }
 useEffect(()=>{void refresh();},[]);
 const visible=useMemo(()=>experts.filter(e=>(e.public_name||"").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),[experts,query]);
 async function issue(){
  const expert=experts.find(e=>e.id===selected);
  if(!supabase||!issuer||!expert||!form.title.trim()||form.citation.trim().length<20){setNotice("متخصص تأییدشده، عنوان و متن کامل تقدیرنامه را مشخص کنید.");return;}
  setBusy(true);setNotice("");
  const code="SAR-"+new Date().getFullYear()+"-"+crypto.randomUUID().replaceAll("-","").slice(0,8).toUpperCase();
  const {error}=await db.from("expert_recognition_awards").insert({
   expert_profile_id:expert.id,impact_record_id:null,award_code:code,award_level:form.award_level,
   title:form.title.trim(),citation:form.citation.trim(),issuer_type:"sarina",issuer_name:"مدیریت SARINA",
   issuer_user_id:issuer,issuer_organization_id:null,issuer_authorization_ref:null,status:"issued",issued_at:new Date().toISOString()
  });
  setBusy(false);
  if(error){setNotice("صدور انجام نشد: "+error.message);return;}
  setNotice("تقدیرنامه با موفقیت در آلبوم افتخارات متخصص ثبت شد.");
  await refresh();
 }
 const recipientMap=new Map(experts.map(e=>[e.id,e.public_name]));
 return <section dir="rtl" className="admin-expert-recognition">
  <header className="page-heading"><span className="eyebrow">قدردانی و هویت حرفه‌ای</span><h1>مرکز صدور تقدیرنامه متخصصان</h1><p>مدیریت SARINA می‌تواند برای متخصصان تأییدشده تقدیرنامه صادر کند. هر تقدیرنامه پس از صدور در آلبوم افتخارات دریافت‌کننده قرار می‌گیرد.</p></header>
  {notice&&<div className="notice">{notice}</div>}
  <div className="admin-recognition-layout">
   <section className="expert-panel">
    <div className="admin-recognition-heading"><span><Send size={20}/></span><div><h2>صدور تقدیرنامه جدید</h2><p>برای شروع همکاری، مشارکت مؤثر یا دستاورد حرفه‌ای</p></div></div>
    <label className="admin-recognition-label">انتخاب متخصص تأییدشده</label>
    <div className="admin-recognition-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="جست‌وجوی نام متخصص"/></div>
    <select className="admin-recognition-select" value={selected} onChange={e=>setSelected(e.target.value)}>
     <option value="">انتخاب دریافت‌کننده</option>{visible.map(e=><option key={e.id} value={e.id}>{e.public_name}</option>)}
    </select>
    <label className="admin-recognition-label">عنوان تقدیرنامه</label>
    <input className="admin-recognition-input" value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))}/>
    <label className="admin-recognition-label">سطح تقدیر</label>
    <select className="admin-recognition-select" value={form.award_level} onChange={e=>setForm(v=>({...v,award_level:e.target.value}))}>
     {Object.entries(levelLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}
    </select>
    <label className="admin-recognition-label">متن تقدیر و علت صدور</label>
    <textarea className="admin-recognition-textarea" rows={5} value={form.citation} onChange={e=>setForm(v=>({...v,citation:e.target.value}))}/>
    <div className="admin-recognition-preview"><div className="admin-recognition-preview-seal"><Award size={26}/></div><span>صادرکننده: مدیریت SARINA</span><b>{form.title||"عنوان تقدیرنامه"}</b><p>{form.citation||"متن تقدیرنامه پس از تکمیل نمایش داده می‌شود."}</p><small>هیچ کشاورزی تنها نیست</small></div>
    <button className="admin-recognition-issue" disabled={busy||!selected||!form.title.trim()||form.citation.trim().length<20} onClick={()=>void issue()}>{busy?<RefreshCw size={17} className="spin"/>:<Send size={17}/>} صدور و ارسال به آلبوم متخصص</button>
    <p className="admin-recognition-note"><ShieldCheck size={15}/> صدور فقط برای متخصص تأییدشده انجام می‌شود و نام صادرکننده به‌صورت شفاف در گواهی ثبت خواهد شد.</p>
   </section>
   <aside className="expert-panel admin-recognition-policy"><div className="admin-recognition-heading"><span><UserRound size={20}/></span><div><h2>مسیر توسعه سازمانی</h2><p>آماده اتصال نهادهای همکار در مراحل بعد</p></div></div><ul><li><b>اکنون:</b> مدیریت SARINA صادرکننده فعال است.</li><li><b>پس از پیوستن سازمان:</b> دسترسی صدور فقط پس از تأیید سازمان و فعال‌سازی مجوز «صدور تقدیرنامه متخصص» برای آن فعال می‌شود.</li><li><b>کنترل اعتبار:</b> هر صادرکننده با هویت و مجوز خودش ثبت می‌شود؛ تقدیرنامه سازمان دیگر از طرف SARINA صادر نمی‌شود.</li><li><b>دریافت‌کننده:</b> متخصص نسخه صادرشده را در آلبوم افتخارات خود دریافت می‌کند.</li></ul></aside>
  </div>
  <section className="expert-panel admin-recognition-history"><div className="admin-recognition-heading"><span><Award size={20}/></span><div><h2>سوابق تقدیرنامه‌های صادرشده</h2><p>ثبت و پیگیری تقدیرنامه‌های متخصصان</p></div><button type="button" onClick={()=>void refresh()}><RefreshCw size={15}/> تازه‌سازی</button></div>
   {loading?<div className="empty-state">در حال بارگذاری...</div>:awards.length===0?<div className="empty-state">هنوز تقدیرنامه‌ای صادر نشده است.</div>:<div className="expert-list">{awards.map(a=><article key={a.id}><div><b>{a.title}</b><p>{recipientMap.get(a.expert_profile_id)||"متخصص"} · {levelLabels[a.award_level]||a.award_level}</p><small>{a.issuer_name} · {date(a.issued_at)} · کد {a.award_code}</small></div><span className={a.status==="issued"?"expert-tag success":"expert-tag muted"}>{a.status==="issued"?"صادرشده":a.status==="revoked"?"باطل‌شده":"پیش‌نویس"}</span></article>)}</div>}
  </section>
 </section>;
}
