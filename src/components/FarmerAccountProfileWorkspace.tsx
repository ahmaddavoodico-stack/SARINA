import {useEffect,useRef,useState} from "react";
import {Camera,FileText,LoaderCircle,Plus,UserRound,ExternalLink} from "lucide-react";
import type {Session} from "@supabase/supabase-js";
import {supabase} from "../lib/supabase";

type Farm={id:string;farm_name:string};
type FarmDocument={id:string;farm_id:string;file_name:string;storage_path:string;mime_type:string;file_size_bytes:number;created_at:string};

export default function FarmerAccountProfileWorkspace({session}:{session:Session}){
 const avatarInput=useRef<HTMLInputElement|null>(null),documentInput=useRef<HTMLInputElement|null>(null);
 const [farms,setFarms]=useState<Farm[]>([]),[documents,setDocuments]=useState<FarmDocument[]>([]);
 const [selectedFarm,setSelectedFarm]=useState(""),[avatarUrl,setAvatarUrl]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(""),[error,setError]=useState("");
 useEffect(()=>{let active=true;async function load(){if(!supabase)return;setLoading(true);
  const [{data:profile,error:profileError},{data:farmRows,error:farmError},{data:docRows,error:docError}]=await Promise.all([
   (supabase as any).from("users").select("id,full_name,email,avatar_path").eq("auth_user_id",session.user.id).maybeSingle(),
   supabase.from("farms").select("id,farm_name").order("created_at",{ascending:false}),
   supabase.from("farm_documents").select("id,farm_id,file_name,storage_path,mime_type,file_size_bytes,created_at").order("created_at",{ascending:false})
  ]);
  if(!active)return;
  if(profileError)setError("دریافت اطلاعات حساب انجام نشد: "+profileError.message);
  if(farmError||docError)setError("دریافت مدارک یا مزارع انجام نشد: "+(farmError?.message||docError?.message));
  const farmList=(farmRows||[]) as Farm[];setFarms(farmList);setSelectedFarm(farmList[0]?.id||"");setDocuments((docRows||[]) as FarmDocument[]);
  if(profile?.avatar_path){const {data}=supabase.storage.from("profile-avatars").getPublicUrl(profile.avatar_path);setAvatarUrl(data.publicUrl+"?v="+Date.now());}
  setLoading(false);
 }void load();return()=>{active=false;};},[session.user.id]);
 async function uploadAvatar(file:File|null){if(!file||!supabase||busy)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){setError("تصویر باید JPG، PNG یا WebP و حداکثر ۵ مگابایت باشد.");return;}setBusy(true);setError("");try{
  const {data:profile,error:profileError}=await (supabase as any).from("users").select("id,avatar_path").eq("auth_user_id",session.user.id).single();if(profileError)throw profileError;
  const extension=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg",path=session.user.id+"/profile-"+crypto.randomUUID()+"."+extension;
  const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw uploadError;
  const {error:updateError}=await (supabase as any).from("users").update({avatar_path:path}).eq("id",profile.id);if(updateError){await supabase.storage.from("profile-avatars").remove([path]);throw updateError;}
  const {data}=supabase.storage.from("profile-avatars").getPublicUrl(path);setAvatarUrl(data.publicUrl+"?v="+Date.now());setNotice("تصویر پروفایل ذخیره شد.");
 }catch(e){setError(e instanceof Error?e.message:"ذخیره تصویر انجام نشد.");}finally{setBusy(false);if(avatarInput.current)avatarInput.current.value="";}}
 async function uploadDocument(file:File|null){if(!file||!supabase||busy)return;if(!selectedFarm){setError("ابتدا مزرعه مربوط به مدرک را انتخاب کنید.");return;}if(file.size>15*1024*1024){setError("حجم مدرک نباید بیشتر از ۱۵ مگابایت باشد.");return;}setBusy(true);setError("");try{
  const {data:profile,error:profileError}=await (supabase as any).from("users").select("id").eq("auth_user_id",session.user.id).single();if(profileError)throw profileError;
  const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-120)||"document",path=session.user.id+"/"+selectedFarm+"/"+crypto.randomUUID()+"-"+safeName;
  const {error:uploadError}=await supabase.storage.from("farmer-documents").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(uploadError)throw uploadError;
  const {data:doc,error:insertError}=await supabase.from("farm_documents").insert({farm_id:selectedFarm,uploaded_by_user_id:profile.id,file_name:file.name,mime_type:file.type||"application/octet-stream",file_size_bytes:file.size,storage_path:path}).select("id,farm_id,file_name,storage_path,mime_type,file_size_bytes,created_at").single();
  if(insertError){await supabase.storage.from("farmer-documents").remove([path]);throw insertError;}setDocuments(rows=>[doc as FarmDocument,...rows]);setNotice("مدرک زمین با موفقیت ذخیره شد.");
 }catch(e){setError(e instanceof Error?e.message:"بارگذاری مدرک انجام نشد.");}finally{setBusy(false);if(documentInput.current)documentInput.current.value="";}}
 async function openDocument(path:string){if(!supabase)return;const {data,error}=await supabase.storage.from("farmer-documents").createSignedUrl(path,60);if(error){setError(error.message);return;}window.open(data.signedUrl,"_blank","noopener,noreferrer");}
 const selectedName=farms.find(f=>f.id===selectedFarm)?.farm_name||"";
 return <section className="farmer-account-profile" dir="rtl">
  <header className="page-heading"><span className="eyebrow">حساب کاربری</span><h1>پروفایل من</h1><p>مشخصات، تصویر و مدارک مزرعه را از یک محل مدیریت کنید.</p></header>
  {error&&<div className="notice warning" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
  <section className="farmer-profile-panel"><div className="farmer-profile-avatar">{avatarUrl?<img src={avatarUrl} alt="تصویر پروفایل"/>:<UserRound size={32}/>}</div><div className="farmer-profile-identity"><strong>{session.user.user_metadata?.full_name||"کشاورز سارینا"}</strong><span>{session.user.email}</span><small>کشاورز</small></div><button type="button" className="primary-button" disabled={busy} onClick={()=>avatarInput.current?.click()}>{busy?<LoaderCircle size={16}/>:<Camera size={16}/>} تغییر تصویر</button><input ref={avatarInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void uploadAvatar(e.currentTarget.files?.[0]||null)}/></section>
  <section className="farmer-profile-panel farmer-profile-documents"><div><h2>مدارک زمین و مزرعه</h2><p>سند، مجوز، نقشه یا سایر مدارک مرتبط با هر مزرعه را در پرونده خصوصی آن نگهداری کنید.</p></div>
   {loading?<p>در حال دریافت اطلاعات...</p>:farms.length===0?<p>هنوز مزرعه‌ای ثبت نشده است. پس از ثبت مزرعه می‌توانید مدارک آن را اضافه کنید.</p>:<><label>مزرعه مربوط به مدرک<select value={selectedFarm} onChange={e=>setSelectedFarm(e.target.value)}>{farms.map(f=><option key={f.id} value={f.id}>{f.farm_name}</option>)}</select></label><button type="button" className="primary-button" disabled={busy} onClick={()=>documentInput.current?.click()}><Plus size={16}/> افزودن مدرک زمین</button><input ref={documentInput} hidden type="file" onChange={e=>void uploadDocument(e.currentTarget.files?.[0]||null)}/></>}
  </section>
  <section className="farmer-profile-panel"><h2>مدارک ثبت‌شده</h2>{documents.filter(d=>!selectedFarm||d.farm_id===selectedFarm).length===0?<p>برای این مزرعه مدرکی ثبت نشده است.</p>:<div className="farmer-profile-document-list">{documents.filter(d=>!selectedFarm||d.farm_id===selectedFarm).map(d=><article key={d.id}><FileText size={18}/><div><strong>{d.file_name}</strong><small>{(d.file_size_bytes/1024/1024).toFixed(2)} مگابایت · {new Date(d.created_at).toLocaleDateString("fa-IR")}</small></div><button type="button" onClick={()=>void openDocument(d.storage_path)} aria-label={"نمایش "+d.file_name}><ExternalLink size={16}/></button></article>)}</div>}</section>
  <style>{`.farmer-account-profile{display:grid;gap:16px}.farmer-account-profile .page-heading h1{margin:4px 0}.farmer-profile-panel{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:18px;border:1px solid #e1e9df;border-radius:16px;background:#fff}.farmer-profile-panel h2{margin:0 0 6px;font-size:16px}.farmer-profile-panel p{margin:0;color:#718174;font-size:13px}.farmer-profile-avatar{width:64px;height:64px;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:#eef5ed;color:#54765a}.farmer-profile-avatar img{width:100%;height:100%;object-fit:cover}.farmer-profile-identity{display:grid;gap:4px;flex:1;min-width:150px}.farmer-profile-identity strong{color:#294a34}.farmer-profile-identity span,.farmer-profile-identity small{font-size:12px;color:#718174}.farmer-profile-documents{align-items:flex-start}.farmer-profile-documents>div{flex:1;min-width:220px}.farmer-profile-documents label{display:grid;gap:6px;min-width:220px;font-size:12px}.farmer-profile-documents select{padding:10px;border:1px solid #dce5dc;border-radius:9px;font:inherit}.farmer-profile-document-list{display:grid;gap:8px;width:100%}.farmer-profile-document-list article{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid #edf1ec;border-radius:10px}.farmer-profile-document-list article div{display:grid;gap:3px;flex:1;min-width:0}.farmer-profile-document-list article strong{overflow-wrap:anywhere;font-size:13px}.farmer-profile-document-list article small{color:#718174;font-size:11px}.farmer-profile-document-list button{border:0;background:transparent;color:#39734a;cursor:pointer}.farmer-account-profile .primary-button{display:inline-flex;align-items:center;gap:7px;padding:10px 13px;border:0;border-radius:10px;background:#39734a;color:#fff;font:inherit;font-size:12px;cursor:pointer}.farmer-account-profile .primary-button:disabled{opacity:.6}`}</style>
 </section>;
}
