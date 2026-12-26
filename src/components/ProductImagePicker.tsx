import {useRef,useState} from "react";
import {ImagePlus,Trash2,UploadCloud} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={sellerId:string;value:string;categoryCode?:string;onChange:(url:string)=>void;disabled?:boolean};
const fallback:Record<string,string>={fresh_produce:"🥬",vegetables:"🥒",fruit:"🍎",dates:"🌴",date_products:"🌴",dairy:"🥛",eggs:"🥚",dried_goods:"🌾",default:"🌱"};
export default function ProductImagePicker({sellerId,value,categoryCode,onChange,disabled=false}:Props){
 const input=useRef<HTMLInputElement>(null);const[busy,setBusy]=useState(false);const[error,setError]=useState("");
 const remove=async()=>{if(value&&supabase){try{const marker="/storage/v1/object/public/marketplace-product-images/";const i=value.indexOf(marker);if(i>=0){const path=decodeURIComponent(value.slice(i+marker.length));await supabase.storage.from("marketplace-product-images").remove([path]);}}catch{}}onChange("");};
 const upload=async(file?:File)=>{if(!file||!supabase)return;setError("");if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setError("فقط عکس JPG، PNG یا WebP قابل انتخاب است.");return;}if(file.size>5*1024*1024){setError("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");return;}setBusy(true);try{const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";const path=sellerId+"/"+crypto.randomUUID()+"."+ext;const result=await supabase.storage.from("marketplace-product-images").upload(path,file,{contentType:file.type,upsert:false,cacheControl:"31536000"});if(result.error)throw result.error;onChange(supabase.storage.from("marketplace-product-images").getPublicUrl(path).data.publicUrl);}catch(e){setError(e instanceof Error?e.message:"بارگذاری تصویر انجام نشد.");}finally{setBusy(false);if(input.current)input.current.value="";}};
 return <div className="sarina-product-image-picker">
  <div className="sarina-product-image-preview">{value?<img src={value} alt="پیش‌نمایش تصویر محصول"/>:<div className="sarina-product-image-fallback"><span>{fallback[categoryCode||""]||fallback.default}</span><small>تصویر پیش‌فرض دسته‌بندی</small></div>}</div>
  <div className="sarina-product-image-actions"><button type="button" disabled={disabled||busy} onClick={()=>input.current?.click()}><UploadCloud size={16}/>{busy?"در حال بارگذاری...":value?"تغییر تصویر":"افزودن عکس محصول"}</button>{value&&<button type="button" className="sarina-product-image-remove" disabled={disabled||busy} onClick={()=>void remove()}><Trash2 size={15}/> حذف عکس</button>}</div>
  <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void upload(e.target.files?.[0])}/>
  <small>عکس واقعی محصول، حداکثر ۵ مگابایت. اگر عکسی ثبت نکنید، تصویر پیش‌فرض دسته‌بندی نمایش داده می‌شود.</small>{error&&<small role="alert" className="sarina-product-image-error">{error}</small>}
 </div>;
}
