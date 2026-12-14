import {useState} from "react";
import {Copy,KeyRound,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={adminUserId?:string};

export default function AdminHarnessAccessPanel({adminUserId}:Props){
 const[busy,setBusy]=useState(false);
 const[notice,setNotice]=useState("");
 const[error,setError]=useState("");
 const[expiresAt,setExpiresAt]=useState<number|null>(null);

 async function copyCurrentAdminToken(){
  if(!supabase||busy)return;
  setBusy(true);setNotice("");setError("");setExpiresAt(null);
  try{
   const{data:adminCheck,error:adminError}=await supabase.rpc("is_sarina_admin");
   if(adminError)throw new Error("بررسی مجوز مدیر مرکزی ناموفق بود.");
   if(adminCheck!==true)throw new Error("این قابلیت فقط برای مدیر مرکزی فعال است.");
   const{data,error:sessionError}=await supabase.auth.getSession();
   if(sessionError)throw new Error("دریافت نشست احراز هویت ناموفق بود.");
   const current=data.session;
   if(!current?.access_token||(adminUserId&&current.user.id!==adminUserId))throw new Error("نشست معتبر مدیر مرکزی پیدا نشد؛ دوباره وارد SARINA شوید.");
   if(!navigator.clipboard?.writeText)throw new Error("مرورگر اجازه کپی امن نمی‌دهد. SARINA را در Chrome و از نشانی HTTPS باز کنید.");
   await navigator.clipboard.writeText(current.access_token);
   setExpiresAt(current.expires_at??null);
   setNotice("توکن واقعی نشست مدیر مرکزی در کلیپ‌بورد کپی شد. آن را مستقیماً در GitHub Actions Secret قرار دهید و در چت ارسال نکنید.");
  }catch(e){
   setError(e instanceof Error?e.message:"دریافت یا کپی توکن انجام نشد.");
  }finally{setBusy(false);}
 }

 return <section aria-labelledby="harness-access-title" style={{marginBottom:20,padding:18,border:"1px solid #cfe0d3",borderRadius:16,background:"linear-gradient(135deg,#f5faf6,#fff)",color:"#183126"}}>
  <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
   <span style={{width:38,height:38,borderRadius:12,display:"grid",placeItems:"center",background:"#e5f2e8",color:"#287044"}}><KeyRound size={20}/></span>
   <div><h2 id="harness-access-title" style={{margin:0,fontSize:17}}>دسترسی موقت Harness²</h2><small style={{color:"#587063"}}>فقط برای مدیر مرکزی احراز‌شده</small></div>
  </div>
  <p style={{margin:"8px 0 14px",fontSize:13,lineHeight:1.9,color:"#42594b"}}>توکن واقعی نشست فعلی Supabase Auth را دریافت و مستقیماً کپی می‌کند؛ هیچ کلید ساختگی تولید نمی‌شود و توکن در دیتابیس یا گزارش‌ها ذخیره نخواهد شد.</p>
  <button type="button" onClick={()=>void copyCurrentAdminToken()} disabled={busy||!supabase} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:44,padding:"10px 16px",border:0,borderRadius:10,background:"#216b42",color:"#fff",font:"inherit",fontWeight:700,cursor:busy?"wait":"pointer",opacity:busy ? 0.7 : 1}}>
   <Copy size={17}/>{busy?"در حال بررسی و کپی...":"دریافت و کپی توکن مدیر"}
  </button>
  {notice&&<p role="status" style={{margin:"12px 0 0",fontSize:13,lineHeight:1.8,color:"#216b42"}}><ShieldCheck size={15} style={{verticalAlign:"middle",marginLeft:5}}/>{notice}{expiresAt&&<span> زمان انقضا: {new Date(expiresAt*1000).toLocaleString("fa-IR")}.</span>}</p>}
  {error&&<p role="alert" style={{margin:"12px 0 0",fontSize:13,lineHeight:1.8,color:"#a33b35"}}>{error}</p>}
  <small style={{display:"block",marginTop:12,color:"#6b7b70",lineHeight:1.8}}>پس از ثبت در GitHub، کلیپ‌بورد را با کپی یک متن بی‌خطر جایگزین کنید. توکن را برای کسی نفرستید و در این گفتگو وارد نکنید.</small>
 </section>;
}
