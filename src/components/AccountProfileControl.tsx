import {useEffect,useRef,useState} from "react";
import {Camera,LoaderCircle,UserRound,MessageCircle} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={userId:string;fullName:string;roleLabel:string;fallbackAvatarPath?:string|null;fallbackAvatarBucket?:"expert-avatars"|"profile-avatars";onOpenProfile?:()=>void};

export default function AccountProfileControl({userId,fullName,roleLabel,fallbackAvatarPath=null,fallbackAvatarBucket="expert-avatars",onOpenProfile}:Props){
 const inputRef=useRef<HTMLInputElement|null>(null);
 const [avatarPath,setAvatarPath]=useState<string|null>(null);
 const [avatarUrl,setAvatarUrl]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [telegramBusy,setTelegramBusy]=useState(false);
 const [telegramLink,setTelegramLink]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase||!userId)return;
   const {data,error}=await (supabase as any).from("users").select("avatar_path").eq("auth_user_id",userId).maybeSingle();
   if(!active)return;
   if(error){setNotice("دریافت نشانی عکس پروفایل از پایگاه داده انجام نشد: "+error.message);return;}
   const path=(data?.avatar_path as string|null)||null;
   setAvatarPath(path);
   if(path){const {data:publicData}=supabase.storage.from("profile-avatars").getPublicUrl(path);if(active)setAvatarUrl(publicData.publicUrl+"?v="+Date.now());}
   else if(fallbackAvatarPath){const {data:publicData}=supabase.storage.from(fallbackAvatarBucket).getPublicUrl(fallbackAvatarPath);if(active)setAvatarUrl(publicData.publicUrl+"?v="+Date.now());}
  }
  void load();
  return()=>{active=false;};
 },[userId,fallbackAvatarPath,fallbackAvatarBucket]);
 async function beginTelegramLink(){
  if(!supabase||telegramBusy)return;
  setTelegramBusy(true);setTelegramLink("");setNotice("در حال ایجاد درخواست امن اتصال تلگرام...");
  try{
   const {data,error}=await supabase.auth.getSession();
   if(error||!data.session?.access_token)throw new Error("نشست معتبر سارینا پیدا نشد؛ دوباره وارد حساب شوید.");
   const response=await fetch("https://wwgkiclcpgpdktneovrx.supabase.co/functions/v1/sarina-telegram-market-webhook",{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token,"x-sarina-miniapp-action":"create_identity_link"},
    body:JSON.stringify({})
   });
   const result=await response.json();
   if(!response.ok||!result.ok||typeof result.telegram_link!=="string")throw new Error(result.error||"ایجاد درخواست اتصال انجام نشد.");
   setTelegramLink(result.telegram_link);
   setNotice("درخواست اتصال ساخته شد و تا ۱۰ دقیقه اعتبار دارد. برای تکمیل، تلگرام را باز کنید.");
  }catch(error){setNotice(error instanceof Error?error.message:"اتصال تلگرام آغاز نشد.");}
  finally{setTelegramBusy(false);}
 }
 async function chooseFile(file:File|null){
  if(!file||busy)return;
  if(!supabase){setNotice("اتصال امن به سامانه در دسترس نیست؛ پس از برقراری اتصال دوباره تلاش کنید.");return;}
  const extension=(file.name.split(".").pop()||"").toLowerCase();
  const declaredType=file.type==="image/jpg"?"image/jpeg":file.type;
  const extensionType=({jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp"} as Record<string,string>)[extension]||"";
  const contentType=["image/jpeg","image/png","image/webp"].includes(declaredType)?declaredType:extensionType;
  if(!["image/jpeg","image/png","image/webp"].includes(contentType)||file.size>5*1024*1024){
   setNotice("تصویر باید JPG، PNG یا WebP و حداکثر ۵ مگابایت باشد. نوع فایل دریافت‌شده: "+(file.type||extension||"نامشخص"));return;
  }
  setBusy(true);setNotice("در حال بارگذاری تصویر در فضای امن...");
  const safeExtension=["jpg","jpeg","png","webp"].includes(extension)?extension:(contentType==="image/png"?"png":contentType==="image/webp"?"webp":"jpg");
  const path=userId+"/"+crypto.randomUUID()+"."+safeExtension;
  let uploaded=false;
  try{
   const upload=await supabase.storage.from("profile-avatars").upload(path,file,{contentType,upsert:false});
   if(upload.error)throw new Error("بارگذاری فایل انجام نشد: "+upload.error.message);
   uploaded=true;
   setNotice("تصویر بارگذاری شد؛ در حال ثبت نشانی آن در پرونده کاربری...");
   const {error}=await (supabase as any).rpc("set_my_sarina_avatar",{p_avatar_path:path});
   if(error)throw new Error("فایل بارگذاری شد اما ارتباط آن با پروفایل ثبت نشد: "+error.message);
   const oldPath=avatarPath;
   setAvatarPath(path);
   const {data}=supabase.storage.from("profile-avatars").getPublicUrl(path);
   setAvatarUrl(data.publicUrl+"?v="+Date.now());
   setNotice("تصویر پروفایل بارگذاری و به پرونده کاربری متصل شد.");
   if(oldPath&&oldPath!==path)await supabase.storage.from("profile-avatars").remove([oldPath]);
  }catch(error){
   if(uploaded)await supabase.storage.from("profile-avatars").remove([path]);
   setNotice(error instanceof Error?error.message:"ذخیره تصویر پروفایل انجام نشد.");
  }finally{setBusy(false);if(inputRef.current)inputRef.current.value="";}
 }
 return <div className="sarina-account-profile" dir="rtl">
  <button type="button" className="sarina-account-avatar-button" onClick={()=>inputRef.current?.click()} disabled={busy} aria-label="انتخاب یا تغییر عکس پروفایل" title="انتخاب یا تغییر عکس پروفایل">
   {avatarUrl?<img src={avatarUrl} alt={"تصویر پروفایل "+fullName}/>:<span className="sarina-account-avatar-fallback"><UserRound size={23}/></span>}
   <span className="sarina-account-avatar-camera">{busy?<LoaderCircle size={13} className="spin"/>:<Camera size={13}/>}</span>
  </button>
  <div className="sarina-account-profile-copy"><button type="button" className="sarina-account-profile-name" onClick={onOpenProfile} disabled={!onOpenProfile}>{fullName||"کاربر سارینا"}</button><span>{roleLabel}</span><button type="button" className="sarina-telegram-link-button" onClick={()=>void beginTelegramLink()} disabled={telegramBusy}>{telegramBusy?<LoaderCircle size={12} className="spin"/>:<MessageCircle size={12}/>} اتصال حساب تلگرام</button>{telegramLink&&<a className="sarina-telegram-link-open" href={telegramLink} target="_blank" rel="noopener noreferrer">باز کردن تلگرام و تأیید اتصال</a>}{notice&&<small role="status">{notice}</small>}</div>
  <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>void chooseFile(event.currentTarget.files?.[0]||null)}/>
  <style>{`
   .sarina-account-profile{display:flex;align-items:center;gap:10px;min-width:0}
   .sarina-account-avatar-button{position:relative;display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;padding:0;border:2px solid #dcebdc;border-radius:50%;background:#f2f7f0;overflow:visible;cursor:pointer}
   .sarina-account-avatar-button>img,.sarina-account-avatar-fallback{width:100%;height:100%;border-radius:50%;object-fit:cover;display:grid;place-items:center;color:#4b7954}
   .sarina-account-avatar-camera{position:absolute;bottom:-2px;left:-3px;width:20px;height:20px;display:grid;place-items:center;border:2px solid #fff;border-radius:50%;background:#347448;color:#fff}
   .sarina-account-profile-copy{display:grid;gap:3px;min-width:0}
   .sarina-account-profile-copy .sarina-account-profile-name{font-size:12px;color:#294a34;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:0;background:transparent;padding:0;text-align:right;font:inherit;font-weight:700;cursor:pointer}.sarina-account-profile-copy .sarina-account-profile-name:disabled{cursor:default}
   .sarina-account-profile-copy>span{font-size:10px;color:#718174}
   .sarina-telegram-link-button,.sarina-telegram-link-open{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:max-content;max-width:100%;border:1px solid #d5e5d7;border-radius:9px;padding:5px 8px;background:#f4f8f2;color:#2d6542;font:inherit;font-size:10px;font-weight:700;text-decoration:none;cursor:pointer}.sarina-telegram-link-open{background:#e8f2e8;border-color:#a9c8ae}.sarina-telegram-link-button:disabled{opacity:.6;cursor:wait}
   .sarina-account-profile-copy small{font-size:9px;color:#39734a;max-width:180px}
   .sarina-account-avatar-button:disabled{opacity:.65;cursor:wait}
  `}</style>
 </div>;
}
