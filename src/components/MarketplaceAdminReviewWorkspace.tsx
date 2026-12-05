import {useCallback,useEffect,useState} from "react";
import {BadgeCheck,ClipboardCheck,RefreshCw,ShieldCheck,Store} from "lucide-react";
import {supabase} from "../lib/supabase";

type PendingSeller={
 id:string;seller_type:string;owner_user_id:string;owner_name:string|null;owner_email:string|null;owner_phone:string|null;display_name:string;legal_name:string|null;description:string|null;
 country_code:string|null;region:string|null;city:string|null;contact_email:string|null;
 contact_phone:string|null;website_url:string|null;verification_notes:string|null;created_at:string;
};
type PendingProduct={
 id:string;seller_id:string;seller_name:string;seller_type:string;category_name:string;category_code:string;
 name:string;description:string|null;license_reference:string|null;regulatory_status:string;
 status:string;created_at:string;
};
type PendingCatalog={
 task_id:string;produce_offer_id:string;seller_id:string;farm_id:string;seller_name:string|null;
 product_name:string|null;farm_name:string|null;catalog_title:string|null;catalog_summary:string|null;
 catalog_content:any;quality_notes:any;external_task_url:string|null;attempt_count:number;created_at:string;updated_at:string;
};

export default function MarketplaceAdminReviewWorkspace(){
 const[sellers,setSellers]=useState<PendingSeller[]>([]);
 const[products,setProducts]=useState<PendingProduct[]>([]);
 const[catalogs,setCatalogs]=useState<PendingCatalog[]>([]);
 const[catalogNotes,setCatalogNotes]=useState<Record<string,string>>({});
 const[loading,setLoading]=useState(true);
 const[busy,setBusy]=useState<string|null>(null);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");

 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال پایگاه داده در دسترس نیست.");setLoading(false);return;}
  setLoading(true);setError("");
  const [marketplaceResult,catalogResult]=await Promise.all([
   (supabase as any).rpc("admin_list_marketplace_review_queue"),
   (supabase as any).rpc("admin_list_sarina_manus_catalog_review_queue")
  ]);
  if(marketplaceResult.error||catalogResult.error){
   setError("دریافت صف بررسی بازارگاه یا کاتالوگ‌های Manus انجام نشد: "+(marketplaceResult.error?.message||catalogResult.error?.message||"خطای نامشخص"));
   setLoading(false);return;
  }
  const data=marketplaceResult.data;
  setSellers(Array.isArray(data?.pending_sellers)?data.pending_sellers:[]);
  setProducts(Array.isArray(data?.pending_products)?data.pending_products:[]);
  const pendingCatalogs=Array.isArray(catalogResult.data?.pending_catalogs)?catalogResult.data.pending_catalogs:[];
  setCatalogs(pendingCatalogs);
  setCatalogNotes(current=>Object.fromEntries(pendingCatalogs.map((item:any)=>[item.task_id,current[item.task_id]??""])));
  setLoading(false);
 },[]);

 useEffect(()=>{void load();},[load]);

 async function reviewSeller(item:PendingSeller,status:"verified"|"rejected"){
  if(!supabase)return;
  setBusy("seller:"+item.id);setError("");setNotice("");
  const{data:reviewResult,error:rpcError}=await (supabase as any).rpc("admin_review_marketplace_seller",{
   p_seller_id:item.id,p_status:status,p_notes:null
  });
  setBusy(null);
  if(rpcError){setError("ثبت نتیجه بررسی فروشنده انجام نشد: "+rpcError.message);return;}
  if(reviewResult?.success!==true){
   setError("پایگاه داده نتیجه بررسی فروشنده را تأیید نکرد؛ وضعیت تغییری نکرده است.");
   return;
  }
  setNotice(status==="verified"?"فروشنده تأیید شد؛ محصولات او همچنان جداگانه باید شرایط انتشار را داشته باشند.":"درخواست فروشندگی رد شد.");
  await load();
 }

 async function reviewCatalog(item:PendingCatalog,decision:"approved"|"revision_requested"|"rejected"){
  if(!supabase)return;
  setBusy("catalog:"+item.task_id);setError("");setNotice("");
  const{data:result,error:rpcError}=await (supabase as any).rpc("admin_review_sarina_manus_catalog_task",{
   p_task_id:item.task_id,p_decision:decision,p_notes:catalogNotes[item.task_id]?.trim()||null
  });
  setBusy(null);
  if(rpcError){setError("ثبت نتیجه بررسی کاتالوگ انجام نشد: "+rpcError.message);return;}
  if(result?.success!==true){setError("پایگاه داده نتیجه بررسی کاتالوگ را تأیید نکرد.");return;}
  setNotice(decision==="approved"?"کاتالوگ تأیید شد و خلاصه نتیجه در گفت‌وگوی سارینا برای کشاورز ثبت شد.":decision==="revision_requested"?"اصلاح کاتالوگ ثبت شد و پیام آن برای کشاورز ارسال شد.":"رد کاتالوگ ثبت شد و نتیجه به کشاورز اطلاع داده شد.");
  await load();
 }

 async function reviewProduct(item:PendingProduct,status:"verified"|"rejected"){
  if(!supabase)return;
  setBusy("product:"+item.id);setError("");setNotice("");
  const{error:rpcError}=await (supabase as any).rpc("admin_review_marketplace_product",{
   p_product_id:item.id,p_status:status,p_notes:null
  });
  setBusy(null);
  if(rpcError){setError("ثبت نتیجه بررسی محصول انجام نشد: "+rpcError.message);return;}
  setNotice(status==="verified"?"بررسی مجوز محصول تأیید شد؛ انتشار محصول همچنان در اختیار فروشنده و سیاست‌های انتشار است.":"مجوز محصول رد شد و محصول به پیش‌نویس برگشت.");
  await load();
 }

 return <section className="admin-panel marketplace-admin-review" dir="rtl">
  <div className="admin-list-head">
   <div><h2><ShieldCheck size={19}/> بررسی فروشندگان و محصولات بازارگاه</h2><small>تأییدها در پایگاه داده به‌صورت اتمیک و همراه با ثبت سابقه مدیریتی انجام می‌شوند.</small></div>
   <button className="admin-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> به‌روزرسانی</button>
  </div>
  {error&&<div className="admin-alert error" role="alert">{error}</div>}
  {notice&&<div className="admin-alert success" role="status">{notice}</div>}
  {loading?<div className="admin-empty">در حال دریافت درخواست‌های بررسی...</div>:<>
   <div className="admin-list-head"><div><h3><Store size={17}/> درخواست‌های فروشندگی</h3><small>{sellers.length.toLocaleString("fa-IR")} درخواست در انتظار</small></div></div>
   {sellers.length===0?<div className="admin-empty">درخواست فروشندگی در انتظار بررسی وجود ندارد.</div>:<div className="admin-user-list">{sellers.map(item=><article className="admin-user-card" key={item.id}>
    <div className="admin-user-head"><div className="admin-user-avatar"><Store size={18}/></div><div className="admin-user-info"><strong>{item.display_name}</strong><span>{item.seller_type==="farmer"?"فروشگاه کشاورز":item.seller_type==="company"?"فروشگاه شرکت":item.seller_type==="specialist"?"فروشگاه متخصص":"فروشنده"}</span><small>{[item.city,item.region,item.country_code].filter(Boolean).join(" · ")||"مکان ثبت نشده"}</small><small>مالک حساب: {item.owner_name||"نام ثبت نشده"} · {item.owner_email||item.owner_phone||"راه تماس حساب ثبت نشده"}</small></div><span className="admin-protected">در انتظار</span></div>
    {item.legal_name&&<p>نام حقوقی: {item.legal_name}</p>}{item.description&&<p>{item.description}</p>}
    <div className="admin-user-footer"><small>{[item.contact_phone,item.contact_email].filter(Boolean).join(" · ")||"اطلاعات تماس ثبت نشده"}</small><div className="admin-user-actions">
     <button className="primary-button" type="button" disabled={busy!==null} onClick={()=>void reviewSeller(item,"verified")}>{busy==="seller:"+item.id?"در حال ثبت...":"تأیید فروشنده"}</button>
     <button className="danger-action" type="button" disabled={busy!==null} onClick={()=>void reviewSeller(item,"rejected")}>رد درخواست</button>
    </div></div>
   </article>)}</div>}
   <div className="admin-list-head"><div><h3><ClipboardCheck size={17}/> بررسی محصولات نیازمند مجوز</h3><small>{products.length.toLocaleString("fa-IR")} محصول در انتظار بررسی</small></div></div>
   {products.length===0?<div className="admin-empty">محصول نیازمند بررسی مجوز وجود ندارد.</div>:<div className="admin-user-list">{products.map(item=><article className="admin-user-card" key={item.id}>
    <div className="admin-user-head"><div className="admin-user-avatar"><BadgeCheck size={18}/></div><div className="admin-user-info"><strong>{item.name}</strong><span>{item.seller_name} · {item.category_name}</span><small>وضعیت فعلی: {item.regulatory_status==="pending_review"?"در انتظار بررسی":"بررسی‌نشده"}</small></div><span className="admin-protected">نیازمند مجوز</span></div>
    {item.description&&<p>{item.description}</p>}
    <div className="admin-user-footer"><small>شناسه مجوز: {item.license_reference||"ثبت نشده"}</small><div className="admin-user-actions">
     <button className="primary-button" type="button" disabled={busy!==null} onClick={()=>void reviewProduct(item,"verified")}>{busy==="product:"+item.id?"در حال ثبت...":"تأیید مجوز"}</button>
     <button className="danger-action" type="button" disabled={busy!==null} onClick={()=>void reviewProduct(item,"rejected")}>رد مجوز</button>
    </div></div>
   </article>)}</div>}
   <div className="admin-list-head"><div><h3><ClipboardCheck size={17}/> بررسی کاتالوگ‌های آماده‌شده توسط Manus</h3><small>{catalogs.length.toLocaleString("fa-IR")} کاتالوگ در انتظار بررسی</small></div></div>
   {catalogs.length===0?<div className="admin-empty">کاتالوگ آماده بررسی وجود ندارد.</div>:<div className="admin-user-list">{catalogs.map(item=><article className="admin-user-card" key={item.task_id}>
    <div className="admin-user-head"><div className="admin-user-avatar"><ClipboardCheck size={18}/></div><div className="admin-user-info"><strong>{item.catalog_title||item.product_name||"کاتالوگ محصول"}</strong><span>{item.seller_name||"فروشنده"} · {item.product_name||"محصول"}</span><small>{item.farm_name||"مزرعه ثبت‌شده"} · {new Date(item.updated_at).toLocaleDateString("fa-IR")}</small><small>تعداد تلاش Manus: {item.attempt_count}</small></div><span className="admin-protected">پیش‌نویس خصوصی</span></div>
    {item.catalog_summary&&<p>{item.catalog_summary}</p>}
    {item.quality_notes&&<p>یادداشت کیفیت: {typeof item.quality_notes==="string"?item.quality_notes:JSON.stringify(item.quality_notes)}</p>}
    <details><summary>مشاهده محتوای ساختاریافته کاتالوگ</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:280,overflow:"auto"}}>{JSON.stringify(item.catalog_content,null,2)}</pre></details>
    {item.external_task_url&&<a href={item.external_task_url} target="_blank" rel="noreferrer">مشاهده مأموریت در Manus</a>}
    <label>یادداشت بررسی مدیر<textarea rows={2} maxLength={2000} value={catalogNotes[item.task_id]||""} onChange={e=>setCatalogNotes(current=>({...current,[item.task_id]:e.target.value}))} placeholder="نکته اصلاحی یا دلیل رد (اختیاری)"/></label>
    <div className="admin-user-actions">
     <button className="primary-button" type="button" disabled={busy!==null} onClick={()=>void reviewCatalog(item,"approved")}>{busy==="catalog:"+item.task_id?"در حال ثبت...":"تأیید کاتالوگ و ارسال نتیجه"}</button>
     <button type="button" disabled={busy!==null} onClick={()=>void reviewCatalog(item,"revision_requested")}>درخواست اصلاح</button>
     <button className="danger-action" type="button" disabled={busy!==null} onClick={()=>void reviewCatalog(item,"rejected")}>رد کاتالوگ</button>
    </div>
   </article>)}</div>}
  </>}
  <p className="admin-footnote">تأیید فروشنده به‌معنای تأیید همه محصولات او نیست. محصولات مشمول مقررات، تا تأیید مجوز قابل انتشار یا سفارش نیستند. این پنل پرداخت آنلاین را فعال نمی‌کند.</p>
 </section>;
}
