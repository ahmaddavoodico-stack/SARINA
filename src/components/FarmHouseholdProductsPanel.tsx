import {useCallback,useEffect,useMemo,useState} from "react";
import type {FormEvent} from "react";
import {supabase} from "../lib/supabase";
import ProductImagePicker from "./ProductImagePicker";

type HouseholdProduct={product_name:string;image_url?:string|null;gallery_post_id?:string|null;category?:string|null;supply_mode?:"ready_stock"|"made_to_order"|"stock_and_made_to_order"|null;available_quantity?:number|null;unit_label?:string|null;lead_time_days?:number|null;notes?:string|null};
type FarmRow={id:string;farm_name:string;registration_profile:Record<string,unknown>|null};
const db=supabase as any;
const categories=[["local_eggs","تخم‌مرغ محلی"],["dairy","لبنیات"],["vegetables","سبزیجات و صیفی‌جات"],["local_preserves","رب و ترشیجات محلی"],["date_products","فرآورده‌های خرما"],["dried_goods","خشکبار و محصولات خشک"],["other","سایر محصولات خانوادگی"]] as const;
const supplyLabels:Record<string,string>={ready_stock:"موجودی آماده",made_to_order:"تولید پس از سفارش",stock_and_made_to_order:"موجودی آماده و تولید سفارشی"};
const blank=()=>({product_name:"",image_url:"",gallery_post_id:"",category:"",supply_mode:"ready_stock",available_quantity:"",unit_label:"",lead_time_days:"",notes:""});

export default function FarmHouseholdProductsPanel({userId}:{userId:string}){
 const [farms,setFarms]=useState<FarmRow[]>([]);
 const [farmId,setFarmId]=useState("");
 const [products,setProducts]=useState<HouseholdProduct[]>([]);
 const [form,setForm]=useState(blank());
 const [editingIndex,setEditingIndex]=useState<number|null>(null);
 const [showForm,setShowForm]=useState(false);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const selectedFarm=useMemo(()=>farms.find(f=>f.id===farmId)||null,[farms,farmId]);

 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال پایگاه داده در دسترس نیست.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const {data,error}=await db.from("farms").select("id,farm_name,registration_profile").eq("owner_user_id",userId).eq("status","active").limit(30);
   if(error)throw error;
   const rows=(data||[]) as FarmRow[];setFarms(rows);
   const chosen=rows.some(f=>f.id===farmId)?farmId:rows[0]?.id||"";
   setFarmId(chosen);
   const farm=rows.find(f=>f.id===chosen);
   const profile=farm?.registration_profile&&typeof farm.registration_profile==="object"?farm.registration_profile:{};
   setProducts(Array.isArray((profile as any).household_products)?(profile as any).household_products:[]);
  }catch(e){setError(e instanceof Error?e.message:"دریافت محصولات خانوادگی انجام نشد.");}
  finally{setLoading(false);}
 },[userId,farmId]);

 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  if(!selectedFarm)return;
  const profile=selectedFarm.registration_profile&&typeof selectedFarm.registration_profile==="object"?selectedFarm.registration_profile:{};
  setProducts(Array.isArray((profile as any).household_products)?(profile as any).household_products:[]);
 },[selectedFarm]);

 function startEdit(product:HouseholdProduct,index:number){
  setEditingIndex(index);setForm({product_name:product.product_name||"",image_url:product.image_url||"",gallery_post_id:product.gallery_post_id||"",category:product.category||"",supply_mode:product.supply_mode||"ready_stock",available_quantity:product.available_quantity==null?"":String(product.available_quantity),unit_label:product.unit_label||"",lead_time_days:product.lead_time_days==null?"":String(product.lead_time_days),notes:product.notes||""});setShowForm(true);setError("");setNotice("");
 }
 function resetForm(){setForm(blank());setEditingIndex(null);setShowForm(false);}
 async function persist(next:HouseholdProduct[],success:string){
  if(!supabase||!farmId)return;
  setSaving(true);setError("");setNotice("");
  try{
   const {data:row,error:readError}=await db.from("farms").select("registration_profile").eq("id",farmId).eq("owner_user_id",userId).eq("status","active").maybeSingle();
   if(readError)throw readError;if(!row)throw new Error("دسترسی به پرونده این مزرعه تأیید نشد.");
   const profile=row.registration_profile&&typeof row.registration_profile==="object"?row.registration_profile:{};
   const {error:updateError}=await db.from("farms").update({registration_profile:{...profile,household_products:next}}).eq("id",farmId).eq("owner_user_id",userId).eq("status","active");
   if(updateError)throw updateError;
   setProducts(next);setNotice(success);resetForm();
  }catch(e){setError(e instanceof Error?e.message:"ذخیره محصولات خانوادگی انجام نشد.");}
  finally{setSaving(false);}
 }
 async function save(e:FormEvent){
  e.preventDefault();const name=form.product_name.trim();if(!name){setError("نام محصول را وارد کنید.");return;}
  const quantity=form.available_quantity.trim()===""?null:Number(form.available_quantity);
  const lead=form.lead_time_days.trim()===""?null:Number(form.lead_time_days);
  if(quantity!==null&&(!Number.isFinite(quantity)||quantity<0)){setError("مقدار قابل عرضه معتبر نیست.");return;}
  if(lead!==null&&(!Number.isInteger(lead)||lead<0||lead>365)){setError("زمان آماده‌سازی باید عددی بین صفر تا ۳۶۵ روز باشد.");return;}
  const item:HouseholdProduct={product_name:name,image_url:form.image_url||null,gallery_post_id:form.gallery_post_id||null,category:form.category||null,supply_mode:form.supply_mode as HouseholdProduct["supply_mode"],available_quantity:quantity,unit_label:form.unit_label.trim()||null,lead_time_days:lead,notes:form.notes.trim()||null};
  const next=[...products];if(editingIndex===null)next.push(item);else next[editingIndex]=item;
  await persist(next,editingIndex===null?"محصول خانوادگی به پرونده مزرعه اضافه شد.":"تغییرات محصول خانوادگی ذخیره شد.");
 }
 async function remove(index:number){const next=products.filter((_,i)=>i!==index);await persist(next,"محصول از فهرست محصولات خانوادگی حذف شد.");}

 return <section className="specialist-store-panel" dir="rtl" style={{marginBottom:20}}>
  <div className="specialist-store-actions"><div><h3>محصولات جانبی و خانوادگی</h3><p>محصولاتی که شما یا اعضای خانواده در مزرعه یا خانه تولید می‌کنید، اینجا در پرونده ثبت و قابل ویرایش هستند. ثبت این اطلاعات به‌معنای انتشار یا فعال‌شدن فروش نیست.</p></div><button type="button" disabled={!farms.length||loading} onClick={()=>{setEditingIndex(null);setForm(blank());setShowForm(v=>!v);}}>{showForm?"بستن فرم":"افزودن محصول خانوادگی"}</button></div>
  {farms.length>1&&<label style={{display:"block",margin:"10px 0"}}>مزرعه<select value={farmId} onChange={e=>setFarmId(e.target.value)}>{farms.map(f=><option key={f.id} value={f.id}>{f.farm_name}</option>)}</select></label>}
  {loading?<p>در حال دریافت اطلاعات...</p>:farms.length===0?<p>پس از ثبت مزرعه، می‌توانید محصولات جانبی و خانوادگی را در این بخش نگهداری کنید.</p>:null}
  {error&&<div className="specialist-store-alert" role="alert">{error}</div>}{notice&&<div className="specialist-store-notice">{notice}</div>}
  {showForm&&<form className="specialist-store-form" onSubmit={save}>
   <label>نام محصول<input required maxLength={160} value={form.product_name} onChange={e=>setForm({...form,product_name:e.target.value})} placeholder="مثلاً پنیر محلی یا ترشی خرما"/></label>
   <div className="specialist-store-field"><span>تصویر محصول خانوادگی</span><ProductImagePicker sellerId={userId} farmIds={farms.map(f=>f.id)} value={form.image_url} selectedGalleryPostId={form.gallery_post_id} onChange={image_url=>setForm(current=>({...current,image_url}))} onGalleryPostChange={gallery_post_id=>setForm(current=>({...current,gallery_post_id}))} galleryOnly disabled={saving}/></div>
   <label>دسته محصول<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option value="">انتخاب دسته</option>{categories.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label>نحوه تأمین<select value={form.supply_mode} onChange={e=>setForm({...form,supply_mode:e.target.value})}><option value="ready_stock">موجودی آماده</option><option value="made_to_order">تولید پس از سفارش</option><option value="stock_and_made_to_order">موجودی آماده و تولید سفارشی</option></select></label>
   <label>مقدار قابل عرضه (اختیاری)<input type="number" min="0" step="0.01" value={form.available_quantity} onChange={e=>setForm({...form,available_quantity:e.target.value})}/></label>
   <label>واحد مقدار<input value={form.unit_label} onChange={e=>setForm({...form,unit_label:e.target.value})} placeholder="کیلوگرم، بسته، عدد..."/></label>
   <label>زمان آماده‌سازی به روز (اختیاری)<input type="number" min="0" max="365" step="1" value={form.lead_time_days} onChange={e=>setForm({...form,lead_time_days:e.target.value})}/></label>
   <label>توضیحات<textarea rows={2} maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
   <div className="specialist-store-row-actions"><button type="submit" disabled={saving}>{saving?"در حال ذخیره...":editingIndex===null?"ثبت در پرونده":"ذخیره تغییرات"}</button><button type="button" disabled={saving} onClick={resetForm}>انصراف</button></div>
  </form>}
  <div className="specialist-store-list">{products.map((p,index)=><article key={index}><div style={{display:"flex",alignItems:"center",gap:10}}>{p.image_url&&<img src={p.image_url} alt={p.product_name} style={{width:64,height:64,objectFit:"cover",borderRadius:10}}/>}<div><strong>{p.product_name}</strong><p>{categories.find(([value])=>value===p.category)?.[1]||p.category||"دسته ثبت نشده"} · {supplyLabels[p.supply_mode||"ready_stock"]||"نحوه تأمین ثبت نشده"}</p><small>{p.available_quantity==null?"مقدار ثبت نشده":Number(p.available_quantity).toLocaleString("fa-IR")+" "+(p.unit_label||"")} {p.lead_time_days==null?"":"· آماده‌سازی: "+p.lead_time_days.toLocaleString("fa-IR")+" روز"}</small>{p.notes&&<small>{p.notes}</small>}</div></div><div className="specialist-store-row-actions"><button type="button" disabled={saving} onClick={()=>startEdit(p,index)}>ویرایش</button><button type="button" disabled={saving} onClick={()=>void remove(index)}>حذف از پرونده</button></div></article>)}{products.length===0&&!loading&&<div className="specialist-store-empty">هنوز محصول جانبی یا خانوادگی ثبت نشده است.</div>}</div>
 </section>;
}
