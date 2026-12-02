import {useEffect,useRef,useState} from "react";
import {Camera,LoaderCircle,UserRound} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={userId:string;fullName:string;roleLabel:string;fallbackAvatarPath?:string|null;fallbackAvatarBucket?:"expert-avatars"|"profile-avatars"};

export default function AccountProfileControl({userId,fullName,roleLabel,fallbackAvatarPath=null,fallbackAvatarBucket="expert-avatars"}:Props){
 const inputRef=useRef<HTMLInputElement|null>(null);
 const [avatarPath,setAvatarPath]=useState<string|null>(null);
 const [avatarUrl,setAvatarUrl]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase||!userId)return;
   const {data,error}=await (supabase as any).from("users").select("avatar_path").eq("auth_user_id",userId).maybeSingle();
   if(!active||error)return;
   const path=(data?.avatar_path as string|null)||null;
   setAvatarPath(path);
   if(path){const {data:publicData}=supabase.storage.from("profile-avatars").getPublicUrl(path);if(active)setAvatarUrl(publicData.publicUrl);}
   else if(fallbackAvatarPath){const {data:publicData}=supabase.storage.from(fallbackAvatarBucket).getPublicUrl(fallbackAvatarPath);if(active)setAvatarUrl(publicData.publicUrl);}
  }
  void load();
  return()=>{active=false;};
 },[userId,fallbackAvatarPath,fallbackAvatarBucket]);
 async function chooseFile(file:File|null){
  if(!file||!supabase||busy)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){
   setNotice("تصویر باید JPG، PNG یا WebP و حداکثر ۵ مگابایت باشد.");return;
  }
  setBusy(true);setNotice("");
  const path=userId+"/"+crypto.randomUUID()+"."+((file.name.split(".").pop()||"jpg").toLowerCase());
  try{
   const upload=await supabase.storage.from("profile-avatars").upload(path,file,{contentType:file.type,upsert:false});
   if(upload.error)throw upload.error;
   const {error}=await (supabase as any).rpc("set_my_sarina_avatar",{p_avatar_path:path});
   if(error)throw error;
   const oldPath=avatarPath;
   setAvatarPath(path);
   const {data}=supabase.storage.from("profile-avatars").getPublicUrl(path);
   setAvatarUrl(data.publicUrl+"?v="+Date.now());
   setNotice("تصویر پروفایل ذخیره شد.");
   if(oldPath)await supabase.storage.from("profile-avatars").remove([oldPath]);
  }catch(error){
   await supabase.storage.from("profile-avatars").remove([path]);
   setNotice(error instanceof Error?error.message:"ذخیره تصویر پروفایل انجام نشد.");
  }finally{setBusy(false);if(inputRef.current)inputRef.current.value="";}
 }
 return <div className="sarina-account-profile" dir="rtl">
  <button type="button" className="sarina-account-avatar-button" onClick={()=>inputRef.current?.click()} disabled={busy} aria-label="انتخاب یا تغییر عکس پروفایل" title="انتخاب یا تغییر عکس پروفایل">
   {avatarUrl?<img src={avatarUrl} alt={"تصویر پروفایل "+fullName}/>:<span className="sarina-account-avatar-fallback"><UserRound size={23}/></span>}
   <span className="sarina-account-avatar-camera">{busy?<LoaderCircle size={13} className="spin"/>:<Camera size={13}/>}</span>
  </button>
  <div className="sarina-account-profile-copy"><strong>{fullName||"کاربر سارینا"}</strong><span>{roleLabel}</span>{notice&&<small role="status">{notice}</small>}</div>
  <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>void chooseFile(event.currentTarget.files?.[0]||null)}/>
  <style>{`
   .sarina-account-profile{display:flex;align-items:center;gap:10px;min-width:0}
   .sarina-account-avatar-button{position:relative;display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;padding:0;border:2px solid #dcebdc;border-radius:50%;background:#f2f7f0;overflow:visible;cursor:pointer}
   .sarina-account-avatar-button>img,.sarina-account-avatar-fallback{width:100%;height:100%;border-radius:50%;object-fit:cover;display:grid;place-items:center;color:#4b7954}
   .sarina-account-avatar-camera{position:absolute;bottom:-2px;left:-3px;width:20px;height:20px;display:grid;place-items:center;border:2px solid #fff;border-radius:50%;background:#347448;color:#fff}
   .sarina-account-profile-copy{display:grid;gap:3px;min-width:0}
   .sarina-account-profile-copy strong{font-size:12px;color:#294a34;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
   .sarina-account-profile-copy>span{font-size:10px;color:#718174}
   .sarina-account-profile-copy small{font-size:9px;color:#39734a;max-width:180px}
   .sarina-account-avatar-button:disabled{opacity:.65;cursor:wait}
  `}</style>
 </div>;
}
