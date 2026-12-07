import {useCallback,useEffect,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {Camera,ImagePlus,LoaderCircle,RefreshCw,Trash2} from "lucide-react";
import {supabase} from "../lib/supabase";

const db=supabase as any;
type Photo={id:string;file_name:string;storage_path:string;created_at:string;url?:string};
const categoryLabels:Record<string,string>={product:"محصول",trees:"درختان",harvest:"برداشت",beauty:"زیبایی‌های مزرعه",other:"سایر"};
const safeName=(v:string)=>v.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(-90)||"farm-photo";
export default function FarmerFarmAlbum({farmId,session}:{farmId:string;session:Session}){
 const [photos,setPhotos]=useState<Photo[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[category,setCategory]=useState("product");
 const load=useCallback(async()=>{if(!supabase||!farmId){setLoading(false);return;}setLoading(true);setError("");
  const {data,error:e}=await db.from("farm_documents").select("id,file_name,storage_path,created_at").eq("farm_id",farmId).eq("document_type","farm_photo").order("created_at",{ascending:false}).limit(100);
  if(e){setError("آلبوم هنوز بارگذاری نشد: "+e.message);setPhotos([]);setLoading(false);return;}
  const rows=(data||[]) as Photo[];const signed=await Promise.all(rows.map(async row=>{const result=await db.storage.from("farmer-documents").createSignedUrl(row.storage_path,60*60);return {...row,url:result.data?.signedUrl||""};}));
  setPhotos(signed);setLoading(false);
 },[farmId]);
 useEffect(()=>{void load();},[load]);
 const upload=async(file:File)=>{if(!supabase||!farmId)return;if(!["image/jpeg","image/png"].includes(file.type)){setError("فعلاً فقط تصویر JPG و PNG پذیرفته می‌شود.");return;}if(file.size>10*1024*1024){setError("حجم هر تصویر باید کمتر از ۱۰ مگابایت باشد.");return;}
  setBusy(true);setError("");setNotice("");
  try{const user=await db.from("users").select("id").eq("auth_user_id",session.user.id).single();if(user.error)throw user.error;
   const path=session.user.id+"/"+farmId+"/"+Date.now()+"-"+safeName(file.name);
   const stored=await db.storage.from("farmer-documents").upload(path,file,{contentType:file.type,upsert:false});if(stored.error)throw stored.error;
   const fileName=category+"__"+file.name;
   const inserted=await db.from("farm_documents").insert({farm_id:farmId,uploaded_by_user_id:user.data.id,document_type:"farm_photo",file_name:fileName,storage_path:path,mime_type:file.type,file_size_bytes:file.size});
   if(inserted.error){await db.storage.from("farmer-documents").remove([path]);throw inserted.error;}
   setNotice("عکس به آلبوم مزرعه اضافه شد.");await load();
  }catch(e){setError(e instanceof Error?e.message:"ذخیره عکس انجام نشد.");}finally{setBusy(false);}
 };
 const remove=async(photo:Photo)=>{if(!supabase)return;setBusy(true);setError("");const row=await db.from("farm_documents").delete().eq("id",photo.id);if(row.error){setError(row.error.message);setBusy(false);return;}const stored=await db.storage.from("farmer-documents").remove([photo.storage_path]);if(stored.error)setError("رکورد عکس حذف شد اما فایل ذخیره‌سازی حذف نشد: "+stored.error.message);else setNotice("عکس از آلبوم حذف شد.");await load();setBusy(false);};
 return <section className="farmer-farm-album" dir="rtl" aria-label="آلبوم تصویری مزرعه">
  <header className="farmer-album-head"><div><span className="eyebrow">لحظه‌ها و زیبایی‌های مزرعه</span><h3><Camera size={19}/> آلبوم مزرعه</h3><p>محصول، درختان، برداشت و قاب‌های زیبای مزرعه را نگه دار.</p></div><button type="button" onClick={()=>void load()} disabled={loading||busy} aria-label="تازه‌سازی آلبوم"><RefreshCw size={16}/></button></header>
  <div className="farmer-album-upload"><label>موضوع عکس<select value={category} onChange={e=>setCategory(e.target.value)}><option value="product">محصول</option><option value="trees">درختان</option><option value="harvest">برداشت</option><option value="beauty">زیبایی‌های مزرعه</option><option value="other">سایر</option></select></label><label className="farmer-album-add"><Camera size={17}/>{busy?"در حال ذخیره…":"عکس گرفتن با دوربین"}<input type="file" accept="image/jpeg,image/png" capture="environment" disabled={busy} onChange={e=>{const f=e.currentTarget.files?.[0];if(f)void upload(f);e.currentTarget.value="";}}/></label><label className="farmer-album-add"><ImagePlus size={17}/>{busy?"در حال ذخیره…":"انتخاب از گالری"}<input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={e=>{const f=e.currentTarget.files?.[0];if(f)void upload(f);e.currentTarget.value="";}}/></label></div>
  {error&&<p className="farmer-album-message error" role="alert">{error}</p>}{notice&&<p className="farmer-album-message" role="status">{notice}</p>}
  {loading?<div className="farmer-album-empty"><LoaderCircle size={20}/> در حال دریافت آلبوم…</div>:photos.length===0?<div className="farmer-album-empty"><Camera size={26}/><b>آلبوم مزرعه هنوز خالی است</b><span>اولین عکس محصول یا زیبایی مزرعه را ثبت کن.</span></div>:<div className="farmer-album-grid">{photos.map(photo=>{const categoryKey=photo.file_name.split("__")[0],caption=photo.file_name.split("__").slice(1).join("__")||photo.file_name;return <article key={photo.id}><img src={photo.url} alt={categoryLabels[categoryKey]||"تصویر مزرعه"} loading="lazy"/><div><b>{categoryLabels[categoryKey]||"مزرعه"}</b><small>{new Date(photo.created_at).toLocaleDateString("fa-IR")}</small><button type="button" disabled={busy} onClick={()=>void remove(photo)} aria-label="حذف عکس"><Trash2 size={14}/></button></div><span className="farmer-album-caption">{caption}</span></article>;})}</div>}
  <p className="farmer-album-privacy">تصاویر در فضای خصوصی مزرعه ذخیره می‌شوند و فقط افراد دارای دسترسی مجاز به پرونده می‌توانند آن‌ها را ببینند.</p>
 </section>;
}
