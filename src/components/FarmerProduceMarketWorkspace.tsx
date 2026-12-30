import {useCallback,useEffect,useMemo,useState} from "react";
import {Globe2,Leaf,MessageCircle,Package,RefreshCw,Search,Send,ShieldCheck,Sparkles,Store} from "lucide-react";
import {supabase} from "../lib/supabase";
import ProductImagePicker from "./ProductImagePicker";
import FarmerOfferPricingPanel from "./FarmerOfferPricingPanel";
import FarmerTradeRoutePlanner from "./FarmerTradeRoutePlanner";

type Farm={id:string;farm_name:string;total_area:number|null;area_unit:string};
type Cycle={id:string;farm_id:string;crop_label:string|null;variety_label:string|null;expected_harvest_date:string|null;planted_area:number|null;area_unit:string;yield_quantity:number|null;yield_unit:string|null;tree_age_years:number|null;status:string};
type Seller={id:string;display_name:string;verification_status:string;country_code?:string|null;region?:string|null;city?:string|null};
type Offer={id:string;seller_id:string;farm_id:string;crop_cycle_id:string;product_id:string;offer_status:string;availability_state:string;expected_quantity:number|null;reserved_quantity:number;unit_label:string;quantity_source:string;quantity_confidence:string;expected_ready_date:string|null;packaging_capabilities:string[];quality_claims:string|null;quality_evidence_status:string;buyer_disclosure_level:string;public_farm_name:string|null;public_producer_name:string|null;external_outreach_allowed:boolean;farmer_approved_at:string|null;product?:any};
type BuyerNeed={id:string;organization_id:string;buyer_label:string;buyer_type:string;country:string|null;region:string|null;city:string|null;crop_name:string;variety_label:string|null;target_quantity:number|null;minimum_quantity?:number|null;unit_label:string;needed_by:string|null;delivery_window_start?:string|null;delivery_window_end?:string|null;preferred_origin_countries?:string[];target_unit_price?:number|null;price_currency?:string|null;max_shipping_cost?:number|null;shipping_currency?:string|null;quality_requirements:string|null;packaging_requirements:string|null;certifications:string[];logistics_requirements:string|null;status:string};
type Outreach={id:string;offer_id:string;recipient_name:string;channel:string;destination:string;subject:string;message_draft:string;status:string;reply_text:string|null;created_at:string};
type AlbumPhoto={id:string;file_name:string;storage_path:string;mime_type:string;file_size_bytes:number;created_at:string;url:string;media_id?:string;media_path?:string;media_status?:string};
const db=supabase as any;
const faDate=(v:string|null|undefined)=>{if(!v)return "ثبت نشده";const d=/^\d{4}-\d{2}-\d{2}$/.test(v)?new Date(v+"T12:00:00"):new Date(v);return Number.isNaN(d.getTime())?"ثبت نشده":d.toLocaleDateString("fa-IR");};
const offerAvailableQuantity=(offer:Offer)=>offer.expected_quantity===null?null:Math.max(0,offer.expected_quantity-(offer.reserved_quantity||0));
function offerMarketReadiness(offer:Offer){const available=offerAvailableQuantity(offer);const minimumWholesale=Math.max(0,Number(offer.product?.minimum_order_qty||1));const minimumExport=offer.product?.minimum_export_qty==null?null:Number(offer.product.minimum_export_qty);return{available,minimumWholesale,minimumExport,wholesaleReady:available!==null&&available>=minimumWholesale,exportReady:available!==null&&minimumExport!==null&&Number.isFinite(minimumExport)&&minimumExport>0&&available>=minimumExport,exportConfigured:minimumExport!==null&&Number.isFinite(minimumExport)&&minimumExport>0};}
const splitTags=(v:string)=>v.split(/[،,;؛\n]+/).map(x=>x.trim()).filter(Boolean).slice(0,20);
const safeOfferImage=(value:unknown):string|undefined=>Array.isArray(value)?value.find((x):x is string=>typeof x==="string"&&x.startsWith("https://")):undefined;
const safeHttpUrl=(value:unknown):string|undefined=>typeof value==="string"&&/^https?:\/\//i.test(value)?value:undefined;

async function describeDispatchError(error:any):Promise<string>{
 const context=error?.context;
 let payload:any=null;
 try{if(context&&typeof context.clone==="function")payload=await context.clone().json();}catch{}
 if(payload?.code==="MANUS_API_KEY_NOT_CONFIGURED")return "کلید اتصال Manus در تنظیمات امن Supabase ثبت نشده است. مأموریت در صف باقی مانده و هنوز در Manus ساخته نشده است.";
 if(payload?.code==="MANUS_WEBHOOK_SETUP_FAILED")return "ثبت وب‌هوک اعلان وضعیت در Manus انجام نشد؛ مأموریت ساخته نشده است.";
 if(payload?.code==="ACTIVE_CONSENT_REQUIRED")return "رضایت فعال کشاورز برای اشتراک همین محصول پیدا نشد.";
 const detail=typeof payload?.message==="string"?payload.message:typeof payload?.code==="string"?payload.code:"";
 const status=typeof context?.status==="number"?" (HTTP "+context.status+")":"";
 return (detail||error?.message||"خطای نامشخص در ارسال مأموریت")+status;
};
const availabilityLabels:Record<string,string>={pre_harvest:"پیش از برداشت · عرضه برنامه‌ریزی‌شده",ready_for_packaging:"قابل برنامه‌ریزی برای بسته‌بندی",ready_for_delivery:"آماده تحویل"};
const offerStatusLabels:Record<string,string>={draft:"پیش‌نویس",pending_review:"در انتظار تأیید فروشندگی",published:"منتشرشده برای خریداران",paused:"متوقف‌شده",closed:"بسته‌شده"};
const confidenceLabels:Record<string,string>={low:"اطمینان کم",medium:"اطمینان متوسط",high:"اطمینان بالا"};
const sourceLabels:Record<string,string>={farmer_estimate:"برآورد کشاورز",measurement:"اندازه‌گیری",harvest_history:"سابقه برداشت"};


export default function FarmerProduceMarketWorkspace({userId}:{userId:string}){
 const[farms,setFarms]=useState<Farm[]>([]);const[cycles,setCycles]=useState<Cycle[]>([]);const[seller,setSeller]=useState<Seller|null>(null);
 const[offers,setOffers]=useState<Offer[]>([]);const[globalMatchesByOffer,setGlobalMatchesByOffer]=useState<Record<string,any[]>>({});const[outreach,setOutreach]=useState<Outreach[]>([]);
 const[drafts,setDrafts]=useState<any[]>([]);const[catalogTasks,setCatalogTasks]=useState<any[]>([]);const[categories,setCategories]=useState<any[]>([]);
 const[selectedOfferId,setSelectedOfferId]=useState("");const[loading,setLoading]=useState(true);const[busy,setBusy]=useState(false);const[error,setError]=useState("");const[notice,setNotice]=useState("");
 const[formOpen,setFormOpen]=useState(false);const[form,setForm]=useState({farm_id:"",crop_cycle_id:"",category_id:"",name:"",description:"",expected_quantity:"",minimum_order_qty:"1",minimum_export_qty:"",unit_label:"kg",expected_ready_date:"",availability_state:"pre_harvest",quantity_source:"farmer_estimate",quantity_confidence:"low",packaging:"",quality_claims:"",quality_evidence_status:"farmer_declared",buyer_disclosure_level:"region_only",public_producer_name:"",image_url:"",gallery_post_id:""});
 const[manusConsent,setManusConsent]=useState(false);const[manusPrompt,setManusPrompt]=useState("");const[outreachForm,setOutreachForm]=useState({recipient_name:"",channel:"email",destination:"",subject:"",message_draft:""});
 const[replyDrafts,setReplyDrafts]=useState<Record<string,string>>({});
 const[albumPhotos,setAlbumPhotos]=useState<AlbumPhoto[]>([]);

 const load=useCallback(async()=>{
  if(!supabase||!userId){setLoading(false);setError("برای ادامه، ورود به حساب کشاورز لازم است.");return;}
  setLoading(true);setError("");
  try{
   const [farmResult,sellerResult,categoryResult,buyerResult]=await Promise.all([
    db.from("farms").select("id,farm_name,total_area,area_unit").eq("owner_user_id",userId).eq("status","active").order("created_at",{ascending:false}),
    db.from("marketplace_sellers").select("id,display_name,verification_status,country_code,region,city").eq("owner_user_id",userId).eq("seller_type","farmer").eq("is_produce_market_profile",true).limit(1).maybeSingle(),
    db.from("marketplace_categories").select("id,code,name_fa,sort_order").eq("market_section","farmer_products").eq("is_active",true).order("sort_order"),
    db.from("marketplace_buyer_requirements_public").select("id,organization_id,buyer_label,buyer_type,country,region,city,crop_name,variety_label,target_quantity,minimum_quantity,unit_label,needed_by,delivery_window_start,delivery_window_end,preferred_origin_countries,quality_requirements,packaging_requirements,certifications,logistics_requirements,status").eq("status","open").order("created_at",{ascending:false}).limit(100)
   ]);
   if(farmResult.error)throw farmResult.error;if(sellerResult.error)throw sellerResult.error;if(categoryResult.error)throw categoryResult.error;if(buyerResult.error)throw buyerResult.error;
   const nextFarms=(farmResult.data||[]) as Farm[];const farmIds=nextFarms.map(f=>f.id);
   let nextCycles:Cycle[]=[];
   if(farmIds.length){const cycleResult=await db.from("crop_cycles").select("id,farm_id,crop_label,variety_label,expected_harvest_date,planted_area,area_unit,yield_quantity,yield_unit,tree_age_years,status").in("farm_id",farmIds).limit(300);if(cycleResult.error)throw cycleResult.error;nextCycles=(cycleResult.data||[]) as Cycle[];}
   const nextSeller=sellerResult.data as Seller|null;const nextBuyers=(buyerResult.data||[]) as BuyerNeed[];
   setFarms(nextFarms);setCycles(nextCycles);setSeller(nextSeller);setCategories(categoryResult.data||[]);setGlobalMatchesByOffer({});
   if(nextSeller){
    const offerResult=await db.from("marketplace_produce_offers").select("id,seller_id,farm_id,crop_cycle_id,product_id,offer_status,availability_state,expected_quantity,reserved_quantity,unit_label,quantity_source,quantity_confidence,expected_ready_date,packaging_capabilities,quality_claims,quality_evidence_status,buyer_disclosure_level,public_farm_name,public_producer_name,external_outreach_allowed,farmer_approved_at").eq("seller_id",nextSeller.id).order("created_at",{ascending:false}).limit(100);
    if(offerResult.error)throw offerResult.error;
    const nextOffers=(offerResult.data||[]) as Offer[];const productIds=[...new Set(nextOffers.map(o=>o.product_id))];
    let products:Record<string,any>={};if(productIds.length){const p=await db.from("marketplace_products").select("id,name,description,image_urls,status,origin_country,origin_region,specifications,price,currency,unit_label,minimum_order_qty,minimum_export_qty").in("id",productIds);if(p.error)throw p.error;products=Object.fromEntries((p.data||[]).map((x:any)=>[x.id,x]));}
    const enriched=nextOffers.map(o=>({...o,product:products[o.product_id]}));setOffers(enriched);if(enriched.length){const matchResult=await db.rpc("match_marketplace_global_demand",{p_requirement_ids:null,p_offer_ids:enriched.map(o=>o.id)});if(matchResult.error)throw matchResult.error;const grouped:Record<string,any[]>={};for(const item of matchResult.data||[]){(grouped[item.offer_id]??=[]).push({buyer:nextBuyers.find(b=>b.id===item.requirement_id)||{id:item.requirement_id,buyer_label:item.buyer_label,buyer_type:item.buyer_type,country:item.destination_country,crop_name:item.crop_name,target_quantity:item.target_quantity,unit_label:item.demand_unit},match:{score:item.match_score,reasons:item.reasons||[],gaps:item.gaps||[],level:item.match_level}});}setGlobalMatchesByOffer(grouped);}
    if(enriched.length)setSelectedOfferId(current=>current&&enriched.some(o=>o.id===current)?current:enriched[0].id);else setOffers([]);
    const [outreachResult,draftResult,catalogTaskResult]=await Promise.all([
     db.from("marketplace_external_outreach").select("id,offer_id,recipient_name,channel,destination,subject,message_draft,status,reply_text,created_at").eq("seller_id",nextSeller.id).order("created_at",{ascending:false}).limit(50),
     db.from("sarina_manus_market_research_drafts").select("id,produce_offer_id,title,summary,findings,sources,recommendations,status,created_at").in("produce_offer_id",nextOffers.map(o=>o.id).length?nextOffers.map(o=>o.id):["00000000-0000-0000-0000-000000000000"]).order("created_at",{ascending:false}).limit(50),
      db.from("sarina_manus_catalog_tasks").select("id,produce_offer_id,status,catalog_title,catalog_summary,quality_notes,created_at,updated_at,claimed_at,last_activity_at,attempt_count,external_task_id,external_task_url,error_code,error_message,completed_at,dispatch_requested_at,dispatched_at,provider_status,provider_message,provider_stop_reason").in("produce_offer_id",nextOffers.map(o=>o.id).length?nextOffers.map(o=>o.id):["00000000-0000-0000-0000-000000000000"]).order("updated_at",{ascending:false})
    ]);
    if(outreachResult.error)throw outreachResult.error;if(draftResult.error)throw draftResult.error;if(catalogTaskResult.error)throw catalogTaskResult.error;setOutreach((outreachResult.data||[]) as Outreach[]);setDrafts(draftResult.data||[]);setCatalogTasks(catalogTaskResult.data||[]);
   }else{setOffers([]);setOutreach([]);setDrafts([]);setCatalogTasks([]);}
  }catch(e){setError(e instanceof Error?e.message:"دریافت اطلاعات بازار محصولات کشاورز انجام نشد.");}
  finally{setLoading(false);}
 },[userId]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  const handler=()=>{void load();};
  window.addEventListener("sarina:store-updated",handler);
  return()=>window.removeEventListener("sarina:store-updated",handler);
 },[load]);
 useEffect(()=>{setManusConsent(false);setManusPrompt("");},[selectedOfferId]);
 const activeOffer=offers.find(o=>o.id===selectedOfferId)||offers[0]||null;const activeCatalogTask=catalogTasks.find(t=>t.produce_offer_id===activeOffer?.id)||null;
 const cycleById=useMemo(()=>Object.fromEntries(cycles.map(c=>[c.id,c])) as Record<string,Cycle>,[cycles]);
 const eligibleCycles=useMemo(()=>cycles.filter(c=>c.status==="active"||c.status==="planned"),[cycles]);
 useEffect(()=>{
  let cancelled=false;
  if(!supabase||!activeOffer){setAlbumPhotos([]);return;}
  (async()=>{
   const [documents,media]=await Promise.all([
    db.from("farm_documents").select("id,file_name,storage_path,mime_type,file_size_bytes,created_at").eq("farm_id",activeOffer.farm_id).eq("document_type","farm_photo").order("created_at",{ascending:false}).limit(40),
    db.from("marketplace_offer_media").select("id,farm_document_id,storage_path,status,created_at").eq("offer_id",activeOffer.id).order("created_at",{ascending:false})
   ]);
   if(documents.error)throw documents.error;if(media.error)throw media.error;
   const byDocument=new Map<string,any>();for(const item of media.data||[]){if(!byDocument.has(item.farm_document_id))byDocument.set(item.farm_document_id,item);}
   const rows=await Promise.all((documents.data||[]).map(async(row:any)=>{
    const signed=await db.storage.from("farmer-documents").createSignedUrl(row.storage_path,3600);
    const item:any=byDocument.get(row.id);
    return {...row,url:signed.data?.signedUrl||"",media_id:item?.id,media_path:item?.storage_path,media_status:item?.status};
   }));
   if(!cancelled)setAlbumPhotos(rows.filter((row:any)=>row.url));
  })().catch((e)=>{if(!cancelled)setError(e instanceof Error?"دریافت تصاویر مزرعه انجام نشد: "+e.message:"دریافت تصاویر مزرعه انجام نشد.");});
  return()=>{cancelled=true;};
 },[activeOffer?.id,activeOffer?.farm_id]);
 // Pricing assumptions live in a separate farmer-private record; never expose them in buyer projections.
 const matchingBuyers=useMemo(()=>activeOffer?(globalMatchesByOffer[activeOffer.id]||[]).slice().sort((a,b)=>b.match.score-a.match.score):[],[activeOffer,globalMatchesByOffer]);

 function beginNewOffer(){setForm({farm_id:farms[0]?.id||"",crop_cycle_id:"",category_id:categories[0]?.id||"",name:"",description:"",expected_quantity:"",minimum_order_qty:"1",minimum_export_qty:"",unit_label:"kg",expected_ready_date:"",availability_state:"pre_harvest",quantity_source:"farmer_estimate",quantity_confidence:"low",packaging:"",quality_claims:"",quality_evidence_status:"farmer_declared",buyer_disclosure_level:"region_only",public_producer_name:"",image_url:"",gallery_post_id:""});setFormOpen(true);}
 async function getOrCreateSeller(farm:Farm){
  if(seller)return seller;
  const {data:existing,error:existingError}=await db.from("marketplace_sellers")
   .select("id,display_name,verification_status,is_produce_market_profile")
   .eq("owner_user_id",userId).eq("seller_type","farmer").maybeSingle();
  if(existingError)throw existingError;
  if(existing){
   if(!existing.is_produce_market_profile){
    const {error:profileError}=await db.from("marketplace_sellers").update({is_produce_market_profile:true}).eq("id",existing.id);
    if(profileError)throw profileError;
   }
   const next=existing as Seller;setSeller(next);return next;
  }
  const displayName=String(farm.farm_name||"").trim();
  if(!displayName)throw new Error("ابتدا برای مزرعه نام مشخص و یکتا ثبت کن تا فروشگاه آن ساخته شود.");
  const {data:available,error:availabilityError}=await db.rpc("marketplace_check_seller_name_available",{p_name:displayName,p_exclude_seller_id:null});
  if(availabilityError)throw availabilityError;
  if(available!==true)throw new Error("نام این مزرعه قبلاً به‌عنوان فروشگاه ثبت شده است؛ از بخش فروشگاه‌ها نام یکتایی انتخاب کن.");
  const {data,error}=await db.from("marketplace_sellers").insert({owner_user_id:userId,seller_type:"farmer",is_produce_market_profile:true,display_name:displayName,verification_status:"pending"}).select("id,display_name,verification_status").single();
  if(error?.code==="23505")throw new Error("نام فروشگاه هم‌زمان توسط حساب دیگری ثبت شد؛ لطفاً نام یکتایی برای فروشگاه انتخاب کن.");
  if(error)throw error;const next=data as Seller;setSeller(next);return next;
 }
 async function saveOffer(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;
  const cycle=cycles.find(c=>c.id===form.crop_cycle_id);const farm=farms.find(f=>f.id===form.farm_id);
  if(!farm||!cycle||cycle.farm_id!==farm.id||!(cycle.status==="active"||cycle.status==="planned")){setError("مزرعه و دوره کشت انتخاب‌شده با هم مطابقت ندارند.");return;}
  if(!form.name.trim()||!categories.length){setError("نام محصول و دسته‌بندی فعال محصولات کشاورزی لازم است.");return;}
  if(form.image_url.trim()&&!form.image_url.trim().startsWith("https://")){setError("برای تصویر محصول فقط نشانی امن HTTPS پذیرفته می‌شود.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const sellerAccount=await getOrCreateSeller(farm);
   const category=categories.find((item:any)=>item.id===form.category_id)||categories[0];
   const imageUrls=form.image_url.trim()? [form.image_url.trim()]:[];
   const specifications={crop_name:cycle.crop_label||"",variety:cycle.variety_label||"",farm_name:form.buyer_disclosure_level==="farm_name"?farm.farm_name:null};
   const {data:product,error:productError}=await db.from("marketplace_products").insert({
    seller_id:sellerAccount.id,category_id:category.id,market_section:"farmer_products",name:form.name.trim(),description:form.description.trim()||null,
    specifications,pricing_model:"request_quote",price:null,currency:"IRR",unit_label:form.unit_label.trim(),minimum_order_qty:Math.max(0.01,Number(form.minimum_order_qty)||1),minimum_export_qty:form.minimum_export_qty.trim()===""?null:Number(form.minimum_export_qty),stock_qty:null,
    harvest_at:form.expected_ready_date||cycle.expected_harvest_date||null,origin_country:form.buyer_disclosure_level==="anonymous"?null:sellerAccount.country_code||null,origin_region:form.buyer_disclosure_level==="anonymous"?null:sellerAccount.region||null,quality_grade:null,image_urls:imageUrls,status:"draft",regulated:false,regulatory_metadata:{}
   }).select("id").single();
   if(productError)throw productError;
   if(form.gallery_post_id){const {error:galleryLinkError}=await db.from("marketplace_product_gallery_images").insert({product_id:product.id,gallery_post_id:form.gallery_post_id});if(galleryLinkError)throw galleryLinkError;}
   const {data:offer,error:offerError}=await db.from("marketplace_produce_offers").insert({
    seller_id:sellerAccount.id,farm_id:farm.id,crop_cycle_id:cycle.id,product_id:product.id,offer_status:"draft",availability_state:form.availability_state,
    expected_quantity:form.expected_quantity?Number(form.expected_quantity):null,unit_label:form.unit_label.trim(),quantity_source:form.quantity_source,quantity_confidence:form.quantity_confidence,
    expected_ready_date:form.expected_ready_date||cycle.expected_harvest_date||null,packaging_capabilities:splitTags(form.packaging),quality_claims:form.quality_claims.trim()||null,
    quality_evidence_status:form.quality_evidence_status,buyer_disclosure_level:form.buyer_disclosure_level,public_farm_name:form.buyer_disclosure_level==="farm_name"?farm.farm_name:null,public_producer_name:form.buyer_disclosure_level==="producer_name"?form.public_producer_name.trim()||null:null
   }).select("id").single();
   if(offerError)throw offerError;
   setNotice("پرونده محصول از اطلاعات مزرعه و دوره کشت ساخته شد. پیش‌نویس هنوز برای خریداران منتشر نشده است.");
   setFormOpen(false);await load();if(offer?.id)setSelectedOfferId(offer.id);
  }catch(err){setError(err instanceof Error?err.message:"ذخیره پرونده محصول انجام نشد.");}
  finally{setBusy(false);}
 }
 async function publishAlbumPhoto(photo:AlbumPhoto){
  if(!supabase||!seller||!activeOffer)return;
  if(!["image/jpeg","image/png"].includes(photo.mime_type)||photo.file_size_bytes>5*1024*1024){setError("فقط عکس JPG یا PNG تا حجم ۵ مگابایت قابل انتشار است.");return;}
  setBusy(true);setError("");setNotice("");
  let mediaId=photo.media_id||"";let publicPath=photo.media_path||"";let uploaded=false;let addedUrl="";
  try{
   if(photo.media_status==="published"){setNotice("این عکس قبلاً در کاتالوگ منتشر شده است.");return;}
   if(!mediaId||photo.media_status==="revoked"){
    publicPath=activeOffer.id+"/"+photo.id+"-"+Date.now()+(photo.mime_type==="image/png"?".png":".jpg");
    const consent=await db.from("marketplace_offer_media").insert({seller_id:seller.id,offer_id:activeOffer.id,farm_document_id:photo.id,storage_path:publicPath,status:"consented",consented_by:userId}).select("id").single();
    if(consent.error)throw consent.error;mediaId=consent.data.id;
   }
   const source=await db.storage.from("farmer-documents").download(photo.storage_path);if(source.error)throw source.error;
   const copy=await db.storage.from("marketplace-offer-media").upload(publicPath,source.data,{contentType:photo.mime_type,upsert:false});if(copy.error)throw copy.error;uploaded=true;
   const publicUrl=db.storage.from("marketplace-offer-media").getPublicUrl(publicPath).data.publicUrl;
   const current=Array.isArray(activeOffer.product?.image_urls)?activeOffer.product.image_urls:[];
   const next=[...new Set([...current,publicUrl])];
   const productUpdate=await db.from("marketplace_products").update({image_urls:next}).eq("id",activeOffer.product_id).eq("seller_id",seller.id);if(productUpdate.error)throw productUpdate.error;addedUrl=publicUrl;
   const published=await db.from("marketplace_offer_media").update({status:"published",published_at:new Date().toISOString()}).eq("id",mediaId).eq("seller_id",seller.id);if(published.error)throw published.error;
   setAlbumPhotos(old=>old.map(item=>item.id===photo.id?{...item,media_id:mediaId,media_path:publicPath,media_status:"published"}:item));setNotice("با اجازه شما، یک نسخه مستقل از عکس در کاتالوگ محصول منتشر شد؛ تصویر اصلی آلبوم خصوصی باقی ماند.");await load();
  }catch(e){
   if(addedUrl){const current=Array.isArray(activeOffer.product?.image_urls)?activeOffer.product.image_urls:[];await db.from("marketplace_products").update({image_urls:current.filter((url:string)=>url!==addedUrl)}).eq("id",activeOffer.product_id).eq("seller_id",seller.id);}
   if(uploaded)await db.storage.from("marketplace-offer-media").remove([publicPath]);
   if(mediaId)await db.from("marketplace_offer_media").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("id",mediaId).eq("seller_id",seller.id);
   setError(e instanceof Error?e.message:"انتشار تصویر در کاتالوگ انجام نشد.");
  }finally{setBusy(false);}
 }
 async function revokeAlbumPhoto(photo:AlbumPhoto){
  if(!supabase||!seller||!activeOffer||!photo.media_id||!photo.media_path)return;
  setBusy(true);setError("");setNotice("");
  try{
   const publicUrl=db.storage.from("marketplace-offer-media").getPublicUrl(photo.media_path).data.publicUrl;
   if(photo.media_status!=="revoked"){
    const current=Array.isArray(activeOffer.product?.image_urls)?activeOffer.product.image_urls:[];
    const productUpdate=await db.from("marketplace_products").update({image_urls:current.filter((url:string)=>url!==publicUrl)}).eq("id",activeOffer.product_id).eq("seller_id",seller.id);if(productUpdate.error)throw productUpdate.error;
    const revoked=await db.from("marketplace_offer_media").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("id",photo.media_id).eq("seller_id",seller.id);if(revoked.error)throw revoked.error;
   }
   const removed=await db.storage.from("marketplace-offer-media").remove([photo.media_path]);if(removed.error)throw removed.error;
   setAlbumPhotos(old=>old.map(item=>item.id===photo.id?{...item,media_status:"revoked"}:item));setNotice("عکس از کاتالوگ حذف شد و نسخه عمومی آن نیز پاک شد.");await load();
  }catch(e){setError(e instanceof Error?"حذف عکس از کاتالوگ کامل نشد: "+e.message:"حذف عکس از کاتالوگ کامل نشد.");}
  finally{setBusy(false);}
 }
 async function approveOffer(offer:Offer){
  const cycle=cycleById[offer.crop_cycle_id];if(!cycle||!(cycle.status==="active"||cycle.status==="planned")){setError("فقط برای دوره کشت فعال یا برنامه‌ریزی‌شده می‌توان کاتالوگ را منتشر کرد.");return;}
  if(!seller||!supabase)return;setBusy(true);setError("");setNotice("");
  try{
   const now=new Date().toISOString();
   if(seller.verification_status==="verified"){
    const productUpdate=await db.from("marketplace_products").update({status:"published",published_at:now}).eq("id",offer.product_id).eq("seller_id",seller.id);
    if(productUpdate.error)throw productUpdate.error;
    const {error}=await db.from("marketplace_produce_offers").update({offer_status:"published",farmer_approved_at:now,farmer_approved_by:userId,updated_at:now}).eq("id",offer.id).eq("seller_id",seller.id);
    if(error){await db.from("marketplace_products").update({status:"draft",published_at:null}).eq("id",offer.product_id).eq("seller_id",seller.id);throw error;}setNotice("کشاورز کاتالوگ را تأیید کرد و پیشنهاد برای خریداران منتشر شد.");
   }else{
    const {error}=await db.from("marketplace_produce_offers").update({offer_status:"pending_review",farmer_approved_at:now,farmer_approved_by:userId,updated_at:now}).eq("id",offer.id).eq("seller_id",seller.id);
    if(error)throw error;setNotice("تأیید کشاورز ثبت شد؛ انتشار تا تأیید فروشندگی متوقف می‌ماند.");
   }
   await load();
  }catch(e){setError(e instanceof Error?e.message:"تأیید کاتالوگ انجام نشد.");}
  finally{setBusy(false);}
 }
 async function publishAfterVerification(offer:Offer){
  const cycle=cycleById[offer.crop_cycle_id];if(!cycle||!(cycle.status==="active"||cycle.status==="planned")){setError("این دوره کشت تکمیل یا غیرفعال شده است؛ انتشار تازه برای آن مجاز نیست.");return;}
  if(!seller||seller.verification_status!=="verified"||!offer.farmer_approved_at)return;
  setBusy(true);setError("");setNotice("");
  try{const now=new Date().toISOString();const p=await db.from("marketplace_products").update({status:"published",published_at:now}).eq("id",offer.product_id).eq("seller_id",seller.id);if(p.error)throw p.error;const o=await db.from("marketplace_produce_offers").update({offer_status:"published",updated_at:now}).eq("id",offer.id);if(o.error){await db.from("marketplace_products").update({status:"draft",published_at:null}).eq("id",offer.product_id).eq("seller_id",seller.id);throw o.error;}setNotice("پیشنهاد محصول منتشر شد و برای تطبیق با تقاضای خریداران آماده است.");await load();}
  catch(e){setError(e instanceof Error?e.message:"انتشار محصول انجام نشد.");}finally{setBusy(false);}
 }
 async function setOfferStatus(offer:Offer,status:"paused"|"closed"){
  if(!seller)return;setBusy(true);setError("");try{
   const now=new Date().toISOString();const {error}=await db.from("marketplace_produce_offers").update({offer_status:status,external_outreach_allowed:false,updated_at:now}).eq("id",offer.id).eq("seller_id",seller.id);if(error)throw error;
   const pending=outreach.filter(x=>x.offer_id===offer.id&&["draft","approved","copied"].includes(x.status)).map(x=>x.id);
   if(pending.length){const closed=await db.from("marketplace_external_outreach").update({status:"closed",farmer_consent_at:null,approved_at:null,updated_at:now}).in("id",pending);if(closed.error)throw closed.error;}
   const productUpdate=await db.from("marketplace_products").update({status:"draft",published_at:null}).eq("id",offer.product_id).eq("seller_id",seller.id);if(productUpdate.error)throw productUpdate.error;
   setNotice(status==="paused"?"عرض محصول و اجازه مکاتبه بیرونی متوقف شد.":"پرونده عرضه و مکاتبات ارسال‌نشده بسته شدند.");await load();
  }catch(e){setError(e instanceof Error?e.message:"تغییر وضعیت عرضه انجام نشد.");}finally{setBusy(false);}
 }
 async function startConversation(need:BuyerNeed){
  if(!activeOffer)return;setBusy(true);setError("");setNotice("");
  try{
   const {data,error}=await db.rpc("create_marketplace_produce_conversation",{p_offer_id:activeOffer.id,p_buyer_requirement_id:need.id});if(error)throw error;
   const conversationId=String(data);
   const existing=await db.from("marketplace_messages").select("id").eq("conversation_id",conversationId).limit(1);if(existing.error)throw existing.error;
   if(!(existing.data||[]).length){
    const cycle=cycleById[activeOffer.crop_cycle_id];
    const catalogMessage=["سلام، این پیشنهاد محصول از سوی کشاورز برای بررسی شما ارسال شده است.","محصول: "+(activeOffer.product?.name||cycle?.crop_label||"محصول کشاورزی"),"کشت و رقم: "+[cycle?.crop_label,cycle?.variety_label].filter(Boolean).join(" · "),"وضعیت عرضه: "+(availabilityLabels[activeOffer.availability_state]||activeOffer.availability_state),"مقدار قابل عرضه: "+(offerAvailableQuantity(activeOffer)??"برآورد نشده")+" "+activeOffer.unit_label+"؛ برآورد کل: "+(activeOffer.expected_quantity??"ثبت نشده")+" ("+(sourceLabels[activeOffer.quantity_source]||activeOffer.quantity_source)+"؛ "+(confidenceLabels[activeOffer.quantity_confidence]||activeOffer.quantity_confidence)+")","زمان مورد انتظار: "+faDate(activeOffer.expected_ready_date),"شواهد کیفیت: "+(activeOffer.quality_evidence_status==="specialist_verified"?"تأیید متخصص":activeOffer.quality_evidence_status==="documented"?"دارای مدرک":activeOffer.quality_evidence_status==="farmer_declared"?"اظهار کشاورز":"ثبت نشده"),"بسته‌بندی: "+(activeOffer.packaging_capabilities.join("، ")||"هنوز مشخص نشده"),"قیمت و شرایط نهایی پس از گفت‌وگو و بررسی دوطرفه مشخص می‌شود."].join("\n");
    const sent=await db.rpc("send_marketplace_produce_message",{p_conversation_id:conversationId,p_message:catalogMessage});if(sent.error)throw sent.error;
   }
   setNotice("خلاصه کاتالوگ در گفت‌وگوی امن خریدار قرار گرفت؛ پیام در صندوق «پیام خریداران» چت SARINA قابل پیگیری است.");
  }
  catch(e){setError(e instanceof Error?e.message:"شروع گفت‌وگو با خریدار انجام نشد.");}finally{setBusy(false);}
 }
 async function shareWithManus(){
  if(!activeOffer||!seller||!manusConsent)return;
  if(!supabase){setError("اتصال امن به سامانه آماده نیست؛ صفحه را تازه‌سازی کنید.");return;}
  const cycle=cycleById[activeOffer.crop_cycle_id];const product=activeOffer.product||{};
  setBusy(true);setError("");setNotice("");
  try{
   // Reuse the farmer's existing active consent and queued task. Repeated clicks must not
   // revoke consent, create duplicate briefs, or create a second external Manus mission.
   const activeBriefResult=await db.from("marketplace_manus_offer_briefs").select("id").eq("offer_id",activeOffer.id).eq("status","shared").order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(activeBriefResult.error)throw activeBriefResult.error;
   let consentBriefId=activeBriefResult.data?.id as string|undefined;
   if(!consentBriefId){
    const snapshot={product_name:product.name||cycle?.crop_label||"محصول کشاورزی",crop:cycle?.crop_label||"",variety:cycle?.variety_label||null,origin_country:activeOffer.buyer_disclosure_level==="anonymous"?null:seller?.country_code||null,origin_region:activeOffer.buyer_disclosure_level==="anonymous"?null:seller?.region||null,farm_name:activeOffer.buyer_disclosure_level==="farm_name"?activeOffer.public_farm_name||null:null,producer_name:activeOffer.buyer_disclosure_level==="producer_name"?activeOffer.public_producer_name||null:null,expected_quantity:offerAvailableQuantity(activeOffer),total_expected_quantity:activeOffer.expected_quantity,reserved_quantity:activeOffer.reserved_quantity,unit:activeOffer.unit_label,planted_area:cycle?.planted_area??null,area_unit:cycle?.area_unit??null,tree_age_years:cycle?.tree_age_years??null,previous_yield_quantity:cycle?.yield_quantity??null,previous_yield_unit:cycle?.yield_unit??null,quantity_source:activeOffer.quantity_source,quantity_confidence:activeOffer.quantity_confidence,expected_ready_date:activeOffer.expected_ready_date,availability_state:activeOffer.availability_state,packaging:activeOffer.packaging_capabilities,quality_claims:activeOffer.quality_claims,quality_evidence_status:activeOffer.quality_evidence_status,disclosure_level:activeOffer.buyer_disclosure_level,farmer_consent:true};
    const inserted=await db.from("marketplace_manus_offer_briefs").insert({offer_id:activeOffer.id,seller_id:activeOffer.seller_id,snapshot,status:"shared"}).select("id").single();
    if(inserted.error)throw inserted.error;
    consentBriefId=inserted.data.id;
   }
   const queuedTaskResult=await db.from("sarina_manus_catalog_tasks").select("id,status,external_task_id,external_task_url").eq("produce_offer_id",activeOffer.id).maybeSingle();
   if(queuedTaskResult.error)throw queuedTaskResult.error;
   const task=queuedTaskResult.data;
   if(!task?.id)throw new Error("رضایت ثبت شده اما پرونده مأموریت در صف ساخته نشده است؛ صفحه را تازه‌سازی کنید.");
   if(task.status==="dispatched"||task.status==="in_progress"||task.status==="waiting_for_input"||task.status==="awaiting_draft"||task.status==="draft_ready"||task.status==="approved"){
    setNotice(task.external_task_id?"این مأموریت قبلاً در Manus ثبت شده است؛ از دکمه مشاهده مأموریت استفاده کنید.":"رضایت شما ثبت است و مأموریت قبلاً وارد مرحله اجرا شده است.");
    setManusConsent(false);await load();return;
   }
   if(task.status==="dispatching"||task.status==="dispatch_unknown"){
    setNotice("درخواست قبلی هنوز در حال تعیین تکلیف است؛ برای جلوگیری از مأموریت تکراری، ارسال دوباره انجام نشد.");
    setManusConsent(false);await load();return;
   }
   if(!["queued","revision_requested"].includes(task.status)){
    throw new Error("وضعیت فعلی مأموریت برای ارسال مستقیم مناسب نیست: "+task.status);
   }
   const dispatchResult=await db.functions.invoke("sarina-manus-dispatch",{body:{task_id:task.id}});
   let dispatchErrorMessage="";
   if(dispatchResult.error){
    dispatchErrorMessage=await describeDispatchError(dispatchResult.error);
   }else if(dispatchResult.data?.ok){
    setNotice("مأموریت به Manus ارسال شد؛ شناسه و وضعیت دریافت در همین پرونده پیگیری می‌شود.");
   }else{
    dispatchErrorMessage=String(dispatchResult.data?.message||dispatchResult.data?.code||"پاسخ نامشخص");
   }
   setManusConsent(false);
   await load();
   if(dispatchErrorMessage)setError("رضایت شما محفوظ است، اما ارسال به Manus انجام نشد: "+dispatchErrorMessage);
  }catch(e){setError(e instanceof Error?e.message:"اشتراک کنترل‌شده اطلاعات با Manus انجام نشد.");}
  finally{setBusy(false);}
 }
 async function dispatchQueuedCatalogTask(task:any){
  if(!task||!["queued","revision_requested"].includes(task.status))return;
  if(!supabase){setError("اتصال امن به سامانه آماده نیست؛ صفحه را تازه‌سازی کنید.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const {data,error}=await db.functions.invoke("sarina-manus-dispatch",{body:{task_id:task.id}});
   let dispatchErrorMessage="";
   if(error){dispatchErrorMessage=await describeDispatchError(error);}
   else if(data?.ok){setNotice("مأموریت با موفقیت به Manus ارسال شد و وضعیت آن در SARINA پیگیری می‌شود.");}
   else{dispatchErrorMessage=String(data?.message||data?.code||"پاسخ نامشخص");}
   await load();
   if(dispatchErrorMessage)setError("ارسال به Manus انجام نشد: "+dispatchErrorMessage);
  }catch(e){setError(e instanceof Error?e.message:"ارسال مأموریت به Manus انجام نشد.");}
  finally{setBusy(false);}
 }
 async function revokeManusAccess(){
  if(!activeOffer||!seller)return;setBusy(true);setError("");setNotice("");
  try{const current=await db.from("marketplace_manus_offer_briefs").select("id").eq("offer_id",activeOffer.id).eq("status","shared");if(current.error)throw current.error;const ids=(current.data||[]).map((x:any)=>x.id);if(!ids.length){setNotice("دسترسی فعالی برای این محصول ثبت نشده است.");return;}const {error}=await db.from("marketplace_manus_offer_briefs").update({status:"revoked",revoked_at:new Date().toISOString()}).in("id",ids);if(error)throw error;setManusPrompt("");setNotice("دسترسی Manus به خلاصه این محصول لغو شد.");}
  catch(e){setError(e instanceof Error?e.message:"لغو دسترسی Manus انجام نشد.");}
  finally{setBusy(false);}
 }

 async function retryCatalogTask(task:any){
  if(!seller||!task||task.status!=="failed")return;
  setBusy(true);setError("");setNotice("");
  try{
   const now=new Date().toISOString();
   const {data,error}=await db.from("sarina_manus_catalog_tasks").update({status:"queued",error_code:null,error_message:null,claimed_at:null,last_activity_at:null,external_task_id:null,external_task_url:null,completed_at:null,updated_at:now}).eq("id",task.id).eq("status","failed").select("id").maybeSingle();
   if(error)throw error;
   if(!data)throw new Error("این مأموریت دیگر در وضعیت قابل تلاش مجدد نیست یا وضعیت آن تغییر کرده است.");
   const dispatchResult=await db.functions.invoke("sarina-manus-dispatch",{body:{task_id:task.id}});
   if(dispatchResult.error){
    const reason=await describeDispatchError(dispatchResult.error);
    setError("پرونده به صف برگشت، اما ارسال خودکار به Manus انجام نشد: "+reason);
   }else if(dispatchResult.data?.ok){
    setNotice("مأموریت مجدداً به Manus ارسال شد؛ وضعیت پذیرش و اجرای آن در SARINA پیگیری می‌شود.");
   }else{
    setError("پرونده به صف برگشت، اما پاسخ ارسال Manus ناموفق بود: "+(dispatchResult.data?.message||dispatchResult.data?.code||"خطای نامشخص"));
   }
   await load();
  }catch(e){setError(e instanceof Error?e.message:"تلاش دوباره مأموریت انجام نشد.");}
  finally{setBusy(false);}
 }
 function fillOutreachTemplate(){
  if(!activeOffer)return;
  const cycle=cycleById[activeOffer.crop_cycle_id];
  const productName=activeOffer.product?.name||cycle?.crop_label||"محصول کشاورزی";
  const evidence=activeOffer.quality_evidence_status==="specialist_verified"?"دارای تأیید متخصص":activeOffer.quality_evidence_status==="documented"?"دارای مدرک ثبت‌شده":activeOffer.quality_evidence_status==="farmer_declared"?"اظهار کشاورز":"هنوز مستند نشده";
  const identity=activeOffer.buyer_disclosure_level==="farm_name"&&activeOffer.public_farm_name?" از مزرعه "+activeOffer.public_farm_name:activeOffer.buyer_disclosure_level==="producer_name"&&activeOffer.public_producer_name?" از سوی "+activeOffer.public_producer_name:"";
  setOutreachForm(old=>({...old,subject:"معرفی محصول "+productName,message_draft:"سلام و وقت بخیر،\n\nمایلیم محصول "+productName+(cycle?.variety_label?"، رقم "+cycle.variety_label:"")+identity+" را برای بررسی همکاری معرفی کنیم.\nوضعیت عرضه: "+(availabilityLabels[activeOffer.availability_state]||activeOffer.availability_state)+".\nمقدار اعلامی: "+(activeOffer.expected_quantity??"نامشخص")+" "+activeOffer.unit_label+" ("+(sourceLabels[activeOffer.quantity_source]||activeOffer.quantity_source)+"؛ "+(confidenceLabels[activeOffer.quantity_confidence]||activeOffer.quantity_confidence)+").\nزمان مورد انتظار: "+faDate(activeOffer.expected_ready_date)+".\nوضعیت شواهد کیفیت: "+evidence+".\n\nدر صورت تمایل، می‌توانیم درباره مشخصات تکمیلی، بسته‌بندی، نمونه و شرایط قیمت گفت‌وگو کنیم. مقدار و زمان اعلام‌شده در صورت برآوردی بودن، تا زمان بررسی نهایی قطعی محسوب نمی‌شود.\n\nبا احترام"}));
 }
 async function createOutreach(e:React.FormEvent){
  e.preventDefault();if(!activeOffer||!seller)return;
  const body=outreachForm.message_draft.trim();if(body.length<20){setError("متن معرفی باید حداقل ۲۰ نویسه داشته باشد.");return;}
  setBusy(true);setError("");setNotice("");
  try{const {error}=await db.from("marketplace_external_outreach").insert({offer_id:activeOffer.id,seller_id:seller.id,recipient_name:outreachForm.recipient_name.trim(),channel:outreachForm.channel,destination:outreachForm.destination.trim(),subject:outreachForm.subject.trim(),message_draft:body,status:"draft"});if(error)throw error;setOutreachForm({recipient_name:"",channel:"email",destination:"",subject:"",message_draft:""});setNotice("پیش‌نویس مکاتبه ذخیره شد؛ هنوز هیچ پیامی ارسال نشده است.");await load();}
  catch(e){setError(e instanceof Error?e.message:"ذخیره پیش‌نویس مکاتبه انجام نشد.");}finally{setBusy(false);}
 }
 async function approveOutreach(row:Outreach){
  if(!seller||!activeOffer?.farmer_approved_at||activeOffer.offer_status!=="published"||seller.verification_status!=="verified"){setError("برای تأیید مکاتبه بیرونی، ابتدا کاتالوگ را تأیید و پروفایل فروشندگی را احراز کنید.");return;}setBusy(true);setError("");
  try{const now=new Date().toISOString();const offerUpdate=await db.from("marketplace_produce_offers").update({external_outreach_allowed:true,updated_at:now}).eq("id",row.offer_id).eq("seller_id",seller.id);if(offerUpdate.error)throw offerUpdate.error;const {error}=await db.from("marketplace_external_outreach").update({farmer_consent_at:now,approved_at:now,status:"approved",updated_at:now}).eq("id",row.id).eq("seller_id",seller.id);if(error)throw error;try{await navigator.clipboard.writeText(row.message_draft);}catch{/* The approved text remains visible below. */}setNotice("رضایت این مکاتبه ثبت شد. پیام فقط برای ارسال دستی آماده است؛ SARINA آن را خودکار ارسال نکرده است.");await load();}
  catch(e){setError(e instanceof Error?e.message:"تأیید مکاتبه انجام نشد.");}finally{setBusy(false);}
 }
 async function revokeExternalOutreachConsent(){
  if(!activeOffer||!seller)return;setBusy(true);setError("");setNotice("");
  try{
   const now=new Date().toISOString();
   const offerUpdate=await db.from("marketplace_produce_offers").update({external_outreach_allowed:false,updated_at:now}).eq("id",activeOffer.id).eq("seller_id",seller.id);if(offerUpdate.error)throw offerUpdate.error;
   const pending=outreach.filter(x=>x.offer_id===activeOffer.id&&["draft","approved","copied"].includes(x.status)).map(x=>x.id);
   if(pending.length){const closed=await db.from("marketplace_external_outreach").update({status:"closed",farmer_consent_at:null,approved_at:null,updated_at:now}).in("id",pending);if(closed.error)throw closed.error;}
   setNotice("اجازه مکاتبه بیرونی لغو شد؛ پیش‌نویس‌ها و پیام‌های ارسال‌نشده بسته شدند. پیام‌هایی که قبلاً دستی ارسال شده‌اند قابل بازپس‌گیری نیستند.");await load();
  }catch(e){setError(e instanceof Error?e.message:"لغو اجازه مکاتبه بیرونی انجام نشد.");}
  finally{setBusy(false);}
 }
 async function markManualSent(row:Outreach){
  if(!seller||!activeOffer?.external_outreach_allowed||activeOffer.offer_status!=="published"||seller.verification_status!=="verified"){setError("برای ثبت ارسال، اجازه مکاتبه باید فعال و کاتالوگ منتشرشده و فروشندگی تأییدشده باشد.");return;}
  const {error}=await db.from("marketplace_external_outreach").update({status:"sent_manually",manually_sent_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("seller_id",seller.id);if(error)setError(error.message);else{setNotice("ارسال دستی توسط شما ثبت شد.");await load();}
 }
 async function saveExternalReply(row:Outreach){
  if(!seller)return;const reply=(replyDrafts[row.id]||"").trim();if(reply.length<2){setError("متن پاسخ دریافتی را وارد کنید.");return;}
  const {error}=await db.from("marketplace_external_outreach").update({reply_text:reply,reply_received_at:new Date().toISOString(),status:"reply_recorded",updated_at:new Date().toISOString()}).eq("id",row.id).eq("seller_id",seller.id);if(error)setError(error.message);else{setNotice("پاسخ بیرونی در سوابق ارتباطی پرونده محصول ثبت شد. همگام‌سازی خودکار کانال هنوز فعال نیست.");setReplyDrafts(old=>({...old,[row.id]:""}));await load();}
 }

 return <section className="farmer-produce-market" dir="rtl">
  <header className="farmer-produce-head"><div><span className="eyebrow">SARINA · Farmer to Market</span><h2><Leaf size={22}/> بازار محصولات من</h2><p>پرونده محصول از اطلاعات مزرعه ساخته می‌شود؛ پیش‌فروش قبل از برداشت هم ممکن است، بدون اینکه برآورد با موجودی قطعی اشتباه شود.</p></div><button type="button" onClick={()=>window.dispatchEvent(new CustomEvent("sarina:open-store",{detail:{farmId:eligibleCycles[0]?.farm_id||""}}))} disabled={loading||!farms.length||!eligibleCycles.length}><MessageCircle size={15}/> تکمیل با سارینا</button><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تازه‌سازی</button></header>
  <div className="farmer-produce-guard"><ShieldCheck size={18}/><span>اطلاعات تخمینی با برچسب برآورد نمایش داده می‌شود. انتشار کاتالوگ نیازمند تأیید کشاورز و تأیید فروشندگی است؛ تماس بیرونی فقط پس از رضایت صریح و تأیید متن انجام می‌شود.</span></div>
  {error&&<div className="marketplace-error" role="alert">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}
  {loading?<div className="marketplace-empty">در حال آماده‌سازی پرونده‌های محصول...</div>:<>
   <div className="farmer-produce-toolbar"><div><strong>پرونده‌های عرضه من</strong><small>{offers.length.toLocaleString("fa-IR")} پرونده</small></div><button type="button" className="marketplace-action" onClick={beginNewOffer} disabled={!farms.length||!eligibleCycles.length||!categories.length}>ساخت کاتالوگ محصول</button></div>
   {!seller&&<p className="farmer-produce-muted">با ساخت اولین پرونده، پروفایل فروشندگی کشاورز به‌صورت پیش‌نویس ایجاد می‌شود و تا تأیید آن، کاتالوگ عمومی نخواهد شد.</p>}
   {formOpen&&<form className="farmer-produce-form" onSubmit={saveOffer}>
    <h3>ساخت پرونده محصول از اطلاعات مزرعه</h3>
    <label>مزرعه<select required value={form.farm_id} onChange={e=>{const farmId=e.target.value;setForm(old=>({...old,farm_id:farmId,crop_cycle_id:""}));}}><option value="">انتخاب مزرعه</option>{farms.map(f=><option key={f.id} value={f.id}>{f.farm_name}</option>)}</select></label>
    <label>کشت / دوره تولید<select required value={form.crop_cycle_id} onChange={e=>{const c=cycles.find(x=>x.id===e.target.value);setForm(old=>({...old,crop_cycle_id:e.target.value,name:old.name||(c?.crop_label?c.crop_label+(c.variety_label?" · "+c.variety_label:""):""),expected_quantity:old.expected_quantity||(c?.yield_quantity?String(c.yield_quantity):""),unit_label:c?.yield_unit||old.unit_label,expected_ready_date:old.expected_ready_date||c?.expected_harvest_date||"",quantity_source:c?.yield_quantity?"harvest_history":old.quantity_source}));}}><option value="">انتخاب کشت ثبت‌شده</option>{eligibleCycles.filter(c=>c.farm_id===form.farm_id).map(c=><option key={c.id} value={c.id}>{c.crop_label||"کشت ثبت‌شده"}{c.variety_label?" · "+c.variety_label:""}</option>)}</select></label>
    <label>دسته محصول<select required value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">انتخاب دسته</option>{categories.map((c:any)=><option key={c.id} value={c.id}>{c.name_fa}</option>)}</select></label>
    <label>عنوان قابل نمایش محصول<input required minLength={2} maxLength={160} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="مثلاً خرمای برحی"/></label>
    <label>معرفی کوتاه<textarea rows={3} maxLength={2000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="ویژگی‌های محصول و روش تولید، فقط بر اساس اطلاعات قابل بیان"/></label>
    <div className="farmer-produce-two"><label>مقدار کل برآوردشده<input type="number" min="0.01" step="0.01" value={form.expected_quantity} onChange={e=>setForm({...form,expected_quantity:e.target.value})}/></label><label>واحد<input maxLength={32} value={form.unit_label} onChange={e=>setForm({...form,unit_label:e.target.value})}/></label></div>
    <div className="farmer-produce-two"><label>حداقل مقدار سفارش عمده<input type="number" min="0.01" step="0.01" required value={form.minimum_order_qty} onChange={e=>setForm({...form,minimum_order_qty:e.target.value})}/><small>حداقل مقداری که برای سفارش عمده می‌پذیرید؛ مستقل از مقدار موجودی است.</small></label><label>حداقل مقدار صادراتی<input type="number" min="0.01" step="0.01" value={form.minimum_export_qty} onChange={e=>setForm({...form,minimum_export_qty:e.target.value})} placeholder="در صورت آمادگی صادرات تعیین کنید"/><small>این مقدار با همان واحد محصول ثبت می‌شود؛ بدون تعیین آن، آمادگی صادراتی تأیید نمی‌شود.</small></label></div>
    {Number(form.expected_quantity)>0&&(()=>{const qty=Number(form.expected_quantity),wholesale=Number(form.minimum_order_qty||1),exportMin=form.minimum_export_qty.trim()===""?null:Number(form.minimum_export_qty);const wholesaleOk=Number.isFinite(qty)&&Number.isFinite(wholesale)&&qty>=wholesale;const exportOk=exportMin!==null&&Number.isFinite(exportMin)&&exportMin>0&&qty>=exportMin;return <div className="farmer-produce-guard" role="status"><ShieldCheck size={17}/><span>{wholesaleOk?"مقدار اعلام‌شده به حداقل سفارش عمده می‌رسد.":"مقدار محصول شما کمتر از حد تقاضای بازار برای فروش عمده است."} {exportMin===null?"حداقل صادراتی هنوز تعیین نشده است.":exportOk?"مقدار اعلام‌شده به حداقل صادراتی می‌رسد.":"مقدار محصول شما کمتر از حد تقاضای بازار صادرات است."}</span></div>;})()}
    <div className="farmer-produce-two"><label>منبع مقدار اعلامی<select value={form.quantity_source} onChange={e=>setForm({...form,quantity_source:e.target.value})}><option value="farmer_estimate">برآورد کشاورز</option><option value="measurement">اندازه‌گیری اعلام‌شده</option><option value="harvest_history">سابقه برداشت اعلام‌شده</option></select><small>منبع و سطح اطمینان در این مرحله اظهار کشاورز است؛ مدرک یا تأیید مستقل جداگانه نمایش داده می‌شود.</small></label><label>سطح اطمینان<select value={form.quantity_confidence} onChange={e=>setForm({...form,quantity_confidence:e.target.value})}><option value="low">کم</option><option value="medium">متوسط</option><option value="high">بالا</option></select></label></div>
    <label>وضعیت عرضه<select value={form.availability_state} onChange={e=>setForm({...form,availability_state:e.target.value})}><option value="pre_harvest">پیش از برداشت · آماده عرضه</option><option value="ready_for_packaging">قابل برنامه‌ریزی برای بسته‌بندی</option><option value="ready_for_delivery" disabled>آماده تحویل · پس از ثبت برداشت و موجودی واقعی</option></select><small>وضعیت «آماده تحویل» تا زمان ثبت برداشت و مقدار واقعی فعال نمی‌شود.</small></label>
    <label>تاریخ مورد انتظار آمادگی<input type="date" value={form.expected_ready_date} onChange={e=>setForm({...form,expected_ready_date:e.target.value})}/></label>
    <label>امکانات بسته‌بندی / نگهداری<textarea rows={2} value={form.packaging} onChange={e=>setForm({...form,packaging:e.target.value})} placeholder="مثلاً سورت، بسته‌بندی کارتنی، سردخانه"/></label>
    <label>ادعاهای کیفیت و مشخصات<textarea rows={2} value={form.quality_claims} onChange={e=>setForm({...form,quality_claims:e.target.value})} placeholder="فقط مواردی که می‌توانید مستند یا به‌عنوان اظهار کشاورز معرفی کنید"/></label>
    <label>وضعیت شواهد کیفیت<select value={form.quality_evidence_status} onChange={e=>setForm({...form,quality_evidence_status:e.target.value})}><option value="farmer_declared">اظهار کشاورز</option><option value="documented" disabled>دارای مدرک · پس از اتصال و بررسی مدرک</option><option value="specialist_verified" disabled>تأیید متخصص · فقط توسط متخصص</option><option value="not_provided">ارائه نشده</option></select><small>اظهار کشاورز از مدرک ثبت‌شده و تأیید متخصص جدا نمایش داده می‌شود.</small></label>
    <label>سطح نمایش هویت برای خریدار<select value={form.buyer_disclosure_level} onChange={e=>setForm({...form,buyer_disclosure_level:e.target.value})}><option value="anonymous">بدون نمایش هویت</option><option value="region_only">فقط منطقه</option><option value="farm_name">نام مزرعه</option><option value="producer_name">نام تولیدکننده</option></select></label>{form.buyer_disclosure_level==="producer_name"&&<label>نامی که برای خریدار نمایش داده شود<input required minLength={2} maxLength={160} value={form.public_producer_name} onChange={e=>setForm({...form,public_producer_name:e.target.value})}/></label>}{form.buyer_disclosure_level==="farm_name"&&<small>نام مزرعه «{farms.find(f=>f.id===form.farm_id)?.farm_name||"مزرعه انتخاب‌شده"}» فقط پس از انتشار و با همین انتخاب نمایش داده می‌شود.</small>}
    <div className="specialist-store-field"><span>تصویر محصول</span><ProductImagePicker sellerId={seller?.id||userId} farmIds={form.farm_id?[form.farm_id]:[]} value={form.image_url} selectedGalleryPostId={form.gallery_post_id} onGalleryPostChange={gallery_post_id=>setForm(current=>({...current,gallery_post_id}))} categoryCode={categories.find((c:any)=>c.id===form.category_id)?.code} onChange={image_url=>setForm(current=>({...current,image_url}))} disabled={busy}/></div>
    <div className="farmer-produce-form-actions"><button type="submit" className="marketplace-action" disabled={busy}>{busy?"در حال ذخیره...":"ذخیره پیش‌نویس پرونده"}</button><button type="button" onClick={()=>setFormOpen(false)}>انصراف</button></div>
   </form>}
   {farms.length>0&&eligibleCycles.length===0&&<div className="farmer-produce-muted">برای ساخت کاتالوگ خودکار، ابتدا یک دوره کشت فعال یا برنامه‌ریزی‌شده در پرونده مزرعه ثبت کنید. اطلاعات رقم، سطح زیرکشت، سن درخت و سابقه عملکرد در صورت وجود از همان پرونده خوانده می‌شود و دوباره از شما پرسیده نخواهد شد.</div>}
   <div className="farmer-produce-offer-list">{offers.map(o=>{const cycle=cycleById[o.crop_cycle_id];const selected=o.id===activeOffer?.id;return <button type="button" key={o.id} className={selected?"farmer-produce-offer active":"farmer-produce-offer"} onClick={()=>setSelectedOfferId(o.id)}><span><b>{o.product?.name||cycle?.crop_label||"محصول کشاورزی"}</b><small>{cycle?.variety_label||cycle?.crop_label||"دوره تولید"} · {offerStatusLabels[o.offer_status]||o.offer_status}</small></span><span>{availabilityLabels[o.availability_state]||o.availability_state}</span></button>;})}{offers.length===0&&!formOpen&&<div className="marketplace-empty"><Package size={28}/><strong>هنوز پرونده محصولی نساخته‌اید</strong><p>با انتخاب یک کشت ثبت‌شده، کاتالوگ اولیه به‌صورت خودکار آماده می‌شود.</p></div>}</div>
   {activeOffer&&<div className="farmer-produce-detail">
    <div className="farmer-produce-detail-head"><div><span className="eyebrow">پرونده محصول</span><h3>{activeOffer.product?.name||"محصول کشاورزی"}</h3><p>{cycleById[activeOffer.crop_cycle_id]?.crop_label||"کشت ثبت‌شده"} · {cycleById[activeOffer.crop_cycle_id]?.variety_label||"رقم ثبت نشده"}</p></div><span className="farmer-produce-status">{offerStatusLabels[activeOffer.offer_status]||activeOffer.offer_status}</span></div>
    <div className="farmer-produce-facts"><span>مقدار قابل عرضه: <b>{offerAvailableQuantity(activeOffer)??"نامشخص"} {activeOffer.unit_label}</b> · رزروشده: {activeOffer.reserved_quantity||0} · برآورد کل: {activeOffer.expected_quantity??"نامشخص"}</span><span>منبع و اطمینان مقدار: {sourceLabels[activeOffer.quantity_source]} · {confidenceLabels[activeOffer.quantity_confidence]}</span><span>آمادگی: <b>{availabilityLabels[activeOffer.availability_state]}</b></span><span>تاریخ مورد انتظار: <b>{faDate(activeOffer.expected_ready_date)}</b></span><span>سطح زیرکشت: <b>{cycleById[activeOffer.crop_cycle_id]?.planted_area??"ثبت نشده"} {cycleById[activeOffer.crop_cycle_id]?.area_unit||""}</b></span><span>سن درخت/کشت: <b>{cycleById[activeOffer.crop_cycle_id]?.tree_age_years??"ثبت نشده"} سال</b></span><span>شواهد کیفیت: <b>{activeOffer.quality_evidence_status==="specialist_verified"?"تأیید متخصص":activeOffer.quality_evidence_status==="documented"?"دارای مدرک":activeOffer.quality_evidence_status==="farmer_declared"?"اظهار کشاورز":"ثبت نشده"}</b></span></div>
    {(()=>{const readiness=offerMarketReadiness(activeOffer);return <div className="farmer-produce-guard" role="status"><ShieldCheck size={17}/><span><b>ارزیابی مقدار برای فروش عمده و صادرات</b><br/>{readiness.available===null?"مقدار قابل عرضه مشخص نشده و امکان ارزیابی وجود ندارد.":<>حداقل سفارش عمده: {readiness.minimumWholesale} {activeOffer.unit_label} · {readiness.wholesaleReady?"مقدار کافی است.":"مقدار محصول شما کمتر از حد تقاضای بازار برای فروش عمده است."}{readiness.exportConfigured?<> حداقل صادراتی: {readiness.minimumExport} {activeOffer.unit_label} · {readiness.exportReady?"مقدار کافی است.":"مقدار محصول شما کمتر از حد تقاضای بازار صادرات است."}</>: " حداقل مقدار صادراتی هنوز تعیین نشده؛ آمادگی صادراتی قابل تأیید نیست."}</>}</span></div>;})()}
    {seller&&<FarmerOfferPricingPanel offerId={activeOffer.id} sellerId={seller.id} unitLabel={activeOffer.unit_label}/>}
    <section className="farmer-produce-subsection"><h4>هماهنگی بسته‌بندی با سارینا</h4><p>دیگر نیازی به ثبت گزینه بسته‌بندی در پنل جداگانه نیست. هنگام آماده‌سازی فروش، سارینا نوع محصول، مقدار، بازار هدف و بودجه را از شما می‌پرسد و پیشنهادهای واقعی فروشندگان بازارگاه را برای انتخاب و تأییدتان ارائه می‌کند. تا پیش از تأیید شما، هیچ هزینه یا تعهد بسته‌بندی به سفارش اضافه نمی‌شود.</p></section>
    <section className="farmer-produce-subsection">
     <h4><Package size={17}/> تصاویر آلبوم برای کاتالوگ</h4>
     <p>عکس‌های این بخش از آلبوم خصوصی مزرعه خوانده می‌شوند. فقط با انتخاب دکمه انتشار، نسخه‌ای جداگانه و عمومی برای همین کاتالوگ ساخته می‌شود؛ عکس اصلی خصوصی می‌ماند. حداکثر حجم هر عکس ۵ مگابایت است.</p>
     {albumPhotos.length===0?<small>در آلبوم این مزرعه هنوز عکسی ثبت نشده است.</small>:<div className="farmer-offer-photo-grid">{albumPhotos.map(photo=><article key={photo.id}><img src={photo.url} alt="پیش‌نمایش عکس مزرعه" loading="lazy"/><small>{photo.file_name.split("__").slice(1).join("__")||"عکس مزرعه"}</small>{photo.media_status==="published"?<><b>منتشرشده در کاتالوگ</b><button type="button" disabled={busy} onClick={()=>void revokeAlbumPhoto(photo)}>لغو اجازه و حذف از کاتالوگ</button></>:photo.media_status==="revoked"?<><small>اجازه قبلی لغو شده</small><button type="button" disabled={busy} onClick={()=>void publishAlbumPhoto(photo)}>اجازه انتشار دوباره</button></>:<button type="button" disabled={busy} onClick={()=>void publishAlbumPhoto(photo)}>{photo.media_status==="consented"?"تکمیل انتشار عکس":"اجازه انتشار این عکس"}</button>}</article>)}</div>}
    </section>
    <div className="farmer-produce-actions">
     {!activeOffer.farmer_approved_at&&<button type="button" className="marketplace-action" disabled={busy||!cycleById[activeOffer.crop_cycle_id]||!(cycleById[activeOffer.crop_cycle_id].status==="active"||cycleById[activeOffer.crop_cycle_id].status==="planned")} onClick={()=>void approveOffer(activeOffer)}>بازبینی و تأیید کاتالوگ</button>}
     {activeOffer.farmer_approved_at&&activeOffer.offer_status==="pending_review"&&seller?.verification_status==="verified"&&<button type="button" className="marketplace-action" disabled={busy||!cycleById[activeOffer.crop_cycle_id]||!(cycleById[activeOffer.crop_cycle_id].status==="active"||cycleById[activeOffer.crop_cycle_id].status==="planned")} onClick={()=>void publishAfterVerification(activeOffer)}>انتشار پس از تأیید فروشندگی</button>}
     {activeOffer.offer_status==="published"&&<><button type="button" onClick={()=>void setOfferStatus(activeOffer,"paused")} disabled={busy}>توقف موقت عرضه</button><button type="button" onClick={()=>void setOfferStatus(activeOffer,"closed")} disabled={busy}>بستن پرونده</button></>}
    </div>
    {activeOffer.offer_status==="published"&&<section className="farmer-produce-subsection"><h4><Search size={17}/> خریداران متناسب با محصول</h4>{matchingBuyers.length===0?<p>در حال حاضر تقاضای ثبت‌شده و منطبق پیدا نشد. با ثبت نیاز خریداران در SARINA، تطبیق این بخش فعال می‌شود.</p>:matchingBuyers.map(({buyer,match})=><article className="farmer-produce-buyer" key={buyer.id}><div><b>{buyer.buyer_label}</b><small>{buyer.buyer_type} · {[buyer.city,buyer.region,buyer.country].filter(Boolean).join("، ")||"مقصد اعلام نشده"}</small><small>نیاز: {buyer.crop_name}{buyer.variety_label?" · "+buyer.variety_label:""} · {buyer.target_quantity??"مقدار نامشخص"} {buyer.unit_label}</small><small>تناسب مستند: {match.score}/100 · {match.level==="strong"?"تناسب قوی":match.level==="medium"?"تناسب متوسط":"تطبیق مقدماتی"}</small><div className="farmer-produce-match-details">{match.reasons.map((reason:string,i:number)=><small key={"reason-"+i}>✓ {reason}</small>)}{match.gaps.map((gap:string,i:number)=><small key={"gap-"+i}>نیازمند بررسی: {gap}</small>)}</div></div><button type="button" disabled={busy} onClick={()=>void startConversation(buyer)}><MessageCircle size={15}/> گفت‌وگو در SARINA</button></article>)}</section>}
    {seller&&activeOffer.offer_status==="published"&&<FarmerTradeRoutePlanner productId={activeOffer.product_id} sellerId={seller.id} unitLabel={activeOffer.unit_label} defaultCurrency={activeOffer.product?.currency||"USD"}/>}
    <section className="farmer-produce-subsection"><h4><Sparkles size={17}/> کاتالوگ و تحلیل بازار با Manus</h4><p>فقط خلاصه‌ای که تأیید می‌کنید به Manus می‌رسد؛ هویت خصوصی، شناسه مزرعه و اطلاعات تماس ارسال نمی‌شود. نتیجه ابتدا پیش‌نویس خصوصی است و انتشار یا تماس با خریدار مجاز نیست.</p>{activeCatalogTask&&<article className="farmer-produce-draft"><b>وضعیت مأموریت کاتالوگ</b><small>{({queued:"در صف Manus · هنوز ارسال یا شروع تأیید نشده",dispatching:"در حال ارسال امن مأموریت به Manus",dispatched:"Manus مأموریت را پذیرفته؛ منتظر شروع اجرای عامل",in_progress:"شروع اجرای مأموریت توسط Manus تأیید شده",waiting_for_input:"Manus برای ادامه به ورودی نیاز دارد",awaiting_draft:"اجرای Manus متوقف شده؛ منتظر ثبت پیش‌نویس خصوصی در SARINA",dispatch_unknown:"پاسخ ارسال نامشخص است؛ برای جلوگیری از مأموریت تکراری، ارسال دوباره متوقف شده",draft_ready:"پیش‌نویس کاتالوگ آماده بررسی",revision_requested:"کاتالوگ نیازمند اصلاح",approved:"کاتالوگ تأیید شده",rejected:"کاتالوگ رد شده",failed:"اجرای مأموریت ناموفق بوده"} as Record<string,string>)[activeCatalogTask.status]||activeCatalogTask.status} · آخرین تغییر: {faDate(activeCatalogTask.updated_at)}</small>{activeCatalogTask.attempt_count>0&&<small>تعداد تلاش‌ها: {activeCatalogTask.attempt_count}</small>}{activeCatalogTask.provider_status&&<small>وضعیت تأییدشده Manus: {activeCatalogTask.provider_status}</small>}{activeCatalogTask.provider_message&&<small>{activeCatalogTask.provider_message}</small>}{activeCatalogTask.provider_stop_reason&&<small>علت توقف: {activeCatalogTask.provider_stop_reason}</small>}{activeCatalogTask.error_message&&<small>شرح خطا: {activeCatalogTask.error_message}</small>}{activeCatalogTask.catalog_title&&<b>{activeCatalogTask.catalog_title}</b>}{activeCatalogTask.external_task_url&&safeHttpUrl(activeCatalogTask.external_task_url)&&<a href={safeHttpUrl(activeCatalogTask.external_task_url)} target="_blank" rel="noreferrer">مشاهده مأموریت در Manus</a>}{activeCatalogTask.status==="failed"&&<button type="button" disabled={busy} onClick={()=>void retryCatalogTask(activeCatalogTask)}>تلاش دوباره</button>}</article>}<button type="button" disabled={busy} onClick={()=>void load()}>تازه‌سازی وضعیت مأموریت</button>{activeCatalogTask&&["queued","revision_requested"].includes(activeCatalogTask.status)&&<button type="button" disabled={busy} onClick={()=>void dispatchQueuedCatalogTask(activeCatalogTask)}>{activeCatalogTask.status==="revision_requested"?"ارسال برای اصلاح کاتالوگ":"ارسال مأموریت به Manus"}</button>}<label className="farmer-produce-consent"><input type="checkbox" checked={manusConsent} onChange={e=>setManusConsent(e.target.checked)}/> با اشتراک خلاصه همین محصول با Manus برای ساخت کاتالوگ و تحلیل بازار موافقم.</label><button type="button" disabled={!manusConsent||busy} onClick={()=>void shareWithManus()}><Globe2 size={15}/> تأیید اشتراک و ایجاد مأموریت</button><button type="button" disabled={busy} onClick={()=>void revokeManusAccess()}>لغو دسترسی Manus</button>{manusPrompt&&<label>دستور مأموریت Manus<textarea rows={6} readOnly value={manusPrompt}/></label>}{drafts.filter(d=>d.produce_offer_id===activeOffer.id).map(d=><article className="farmer-produce-draft" key={d.id}><b>{d.title}</b><small>{d.status==="pending_review"?"پیش‌نویس Manus · بررسی‌نشده":d.status==="approved"?"تأییدشده برای استفاده":"ردشده"} · {faDate(d.created_at)}</small><p>{d.summary}</p>{Array.isArray(d.findings)&&d.findings.slice(0,3).map((x:string,i:number)=><small key={"f"+i}>یافته: {x}</small>)}{Array.isArray(d.recommendations)&&d.recommendations.slice(0,5).map((x:string,i:number)=><small key={"r"+i}>پیشنهاد: {x}</small>)}{Array.isArray(d.sources)&&d.sources.length>0&&<div className="farmer-produce-source-list"><b>منابع اعلام‌شده Manus · نیازمند بررسی</b>{d.sources.slice(0,5).map((x:any,i:number)=>safeHttpUrl(x.url)?<a key={i} href={safeHttpUrl(x.url)} target="_blank" rel="noreferrer">{x.title}{x.publisher?" · "+x.publisher:""}</a>:<small key={i}>{x.title}{x.publisher?" · "+x.publisher:""} · نشانی معتبر ثبت نشده</small>)}</div>}</article>)}</section>
    <section className="farmer-produce-subsection"><h4><Send size={17}/> ارتباط با خریداران بیرونی</h4><small>وضعیت اجازه مکاتبه: {activeOffer.external_outreach_allowed?"فعال برای مکاتباتی که جداگانه تأیید کرده‌اید":"غیرفعال"}</small><button type="button" disabled={busy||!activeOffer.external_outreach_allowed} onClick={()=>void revokeExternalOutreachConsent()}>لغو اجازه مکاتبه بیرونی</button><p>تا زمان اتصال کانال مجاز ایمیل/پیام، SARINA متن را آماده می‌کند و ارسال به‌صورت دستی توسط شما انجام می‌شود. پاسخ بیرونی را می‌توانید در سوابق همین پرونده ثبت کنید.</p>
     <button type="button" onClick={fillOutreachTemplate}>ساخت متن معرفی از پرونده محصول</button><form className="farmer-produce-outreach-form" onSubmit={createOutreach}><label>نام خریدار<input required value={outreachForm.recipient_name} onChange={e=>setOutreachForm({...outreachForm,recipient_name:e.target.value})}/></label><label>کانال<select value={outreachForm.channel} onChange={e=>setOutreachForm({...outreachForm,channel:e.target.value})}><option value="email">ایمیل</option><option value="phone">تلفن / پیام‌رسان</option><option value="other">سایر</option></select></label><label>نشانی یا شماره تماس<input required value={outreachForm.destination} onChange={e=>setOutreachForm({...outreachForm,destination:e.target.value})}/></label><label>موضوع<input required value={outreachForm.subject} onChange={e=>setOutreachForm({...outreachForm,subject:e.target.value})} placeholder="معرفی محصول و پیشنهاد همکاری"/></label><label>متن پیام<textarea required rows={4} value={outreachForm.message_draft} onChange={e=>setOutreachForm({...outreachForm,message_draft:e.target.value})} placeholder="متن پیشنهادی معرفی محصول..."/></label><button type="submit" disabled={busy}>ذخیره پیش‌نویس مکاتبه</button></form>
     {outreach.filter(x=>x.offer_id===activeOffer.id).map(row=><article className="farmer-produce-outreach" key={row.id}><b>{row.recipient_name} · {row.channel}</b><small>{row.destination} · وضعیت: {row.status}</small><p>{row.message_draft}</p>{row.status==="draft"&&<button type="button" disabled={busy||!activeOffer.farmer_approved_at||activeOffer.offer_status!=="published"||seller?.verification_status!=="verified"} onClick={()=>void approveOutreach(row)}>تأیید متن و رضایت ارسال دستی</button>}{row.status==="draft"&&(!activeOffer.farmer_approved_at||activeOffer.offer_status!=="published"||seller?.verification_status!=="verified")&&<small>پس از انتشار کاتالوگ و احراز فروشندگی فعال می‌شود.</small>}{row.status==="approved"&&<button type="button" disabled={busy||!activeOffer.external_outreach_allowed||activeOffer.offer_status!=="published"||seller?.verification_status!=="verified"} onClick={()=>void markManualSent(row)}>ثبت اینکه شخصاً ارسال کردم</button>}{["sent_manually","reply_recorded"].includes(row.status)&&<><label>ثبت پاسخ دریافتی<textarea rows={3} value={replyDrafts[row.id]??row.reply_text??""} onChange={e=>setReplyDrafts(old=>({...old,[row.id]:e.target.value}))}/></label><button type="button" disabled={busy} onClick={()=>void saveExternalReply(row)}>ثبت پاسخ در پرونده</button></>}{row.reply_text&&<blockquote>{row.reply_text}</blockquote>}</article>)}
    </section>
   </div>}
  </>}
 </section>;
}

export function MarketplaceBuyerDemandWorkspace({userId}:{userId:string}){
 const[organizations,setOrganizations]=useState<any[]>([]);const[rows,setRows]=useState<BuyerNeed[]>([]);const[matchesByNeed,setMatchesByNeed]=useState<Record<string,any[]>>({});const[loading,setLoading]=useState(true);const[busy,setBusy]=useState(false);const[error,setError]=useState("");const[notice,setNotice]=useState("");
 const[form,setForm]=useState({organization_id:"",buyer_label:"",buyer_type:"wholesaler",country:"",region:"",city:"",crop_name:"",variety_label:"",target_quantity:"",minimum_quantity:"",unit_label:"kg",needed_by:"",delivery_window_start:"",delivery_window_end:"",preferred_origin_countries:"",target_unit_price:"",price_currency:"USD",max_shipping_cost:"",shipping_currency:"USD",quality_requirements:"",packaging_requirements:"",certifications:"",logistics_requirements:""});
 const load=useCallback(async()=>{
  if(!supabase||!userId){setLoading(false);return;}setLoading(true);setError("");
  try{const m=await db.from("organization_members").select("organization_id").eq("user_id",userId).eq("status","active");if(m.error)throw m.error;const ids=(m.data||[]).map((x:any)=>x.organization_id);let orgs:any[]=[];if(ids.length){const o=await db.from("organizations").select("id,display_name,organization_type,status,city,country_id,service_regions").in("id",ids).eq("status","active").in("organization_type",["company","supplier","buyer"]);if(o.error)throw o.error;const rawOrgs=o.data||[];const countryIds=[...new Set(rawOrgs.map((x:any)=>x.country_id).filter(Boolean))];let countryMap:Record<string,string>={};if(countryIds.length){const countries=await db.from("countries").select("id,name_en").in("id",countryIds);if(countries.error)throw countries.error;countryMap=Object.fromEntries((countries.data||[]).map((x:any)=>[x.id,x.name_en]));}orgs=rawOrgs.map((x:any)=>({...x,country_name:countryMap[x.country_id]||""}));}const q=await db.from("marketplace_buyer_requirements_public").select("id,organization_id,buyer_label,buyer_type,country,region,city,crop_name,variety_label,target_quantity,minimum_quantity,unit_label,needed_by,delivery_window_start,delivery_window_end,preferred_origin_countries,target_unit_price,price_currency,max_shipping_cost,shipping_currency,quality_requirements,packaging_requirements,certifications,logistics_requirements,status").in("organization_id",orgs.map(o=>o.id).length?orgs.map(o=>o.id):["00000000-0000-0000-0000-000000000000"]).order("created_at",{ascending:false});if(q.error)throw q.error;const p=await db.from("marketplace_produce_offers_public").select("id,name,description,origin_country,origin_region,availability_state,expected_quantity,unit_label,quantity_source,quantity_confidence,expected_ready_date,packaging_capabilities,quality_claims,quality_evidence_status,producer_label,image_urls").order("created_at",{ascending:false}).limit(100);if(p.error)throw p.error;setOrganizations(orgs);setRows(q.data||[]);const openRequirementIds=(q.data||[]).filter((r:any)=>r.status==="open").map((r:any)=>r.id);setMatchesByNeed({});if(openRequirementIds.length){const matchResult=await db.rpc("match_marketplace_global_demand",{p_requirement_ids:openRequirementIds,p_offer_ids:null});if(matchResult.error)throw matchResult.error;const publicOffers=Object.fromEntries((p.data||[]).map((o:any)=>[o.id,o]));const grouped:Record<string,any[]>={};for(const item of matchResult.data||[]){(grouped[item.requirement_id]??=[]).push({...publicOffers[item.offer_id],id:item.offer_id,name:item.product_name,producer_label:item.producer_label,origin_country:item.origin_country,origin_region:item.origin_region,expected_quantity:item.available_quantity,unit_label:item.offer_unit,expected_ready_date:item.expected_ready_date,quality_grade:item.quality_grade,match_score:item.match_score,match_level:item.match_level,reasons:item.reasons||[],gaps:item.gaps||[]});}setMatchesByNeed(grouped);}if(orgs.length)setForm(old=>old.organization_id?old:{...old,organization_id:orgs[0].id,buyer_label:orgs[0].display_name,country:"",city:"",region:""});}
  catch(e){setError(e instanceof Error?e.message:"دریافت نیازهای خرید انجام نشد.");}finally{setLoading(false);}
 },[userId]);
 useEffect(()=>{void load();},[load]);
 function matchedOffers(need:BuyerNeed){return matchesByNeed[need.id]||[];}
 async function startBuyerConversation(offer:any,need:BuyerNeed){
  setBusy(true);setError("");setNotice("");
  try{
   const {data,error}=await db.rpc("create_marketplace_produce_conversation",{p_offer_id:offer.id,p_buyer_requirement_id:need.id});if(error)throw error;
   const conversationId=String(data);const existing=await db.from("marketplace_messages").select("id").eq("conversation_id",conversationId).limit(1);if(existing.error)throw existing.error;
   if(!(existing.data||[]).length){
    const message=["سلام، ما از طرف "+need.buyer_label+" برای بررسی خرید محصول پیام می‌دهیم.","محصول موردنیاز: "+need.crop_name+(need.variety_label?" · "+need.variety_label:""),"مقدار هدف: "+(need.target_quantity??"نامشخص")+" "+need.unit_label,"حداقل مقدار قابل قبول: "+(need.minimum_quantity??"ثبت نشده")+" "+need.unit_label,"مقصد: "+[need.city,need.region,need.country].filter(Boolean).join("، "),"بازه تحویل: "+[need.delivery_window_start?faDate(need.delivery_window_start):null,need.delivery_window_end?faDate(need.delivery_window_end):faDate(need.needed_by)].filter(Boolean).join(" تا "),"مبدأهای ترجیحی: "+(need.preferred_origin_countries?.join("، ")||"بدون محدودیت"),"قیمت و هزینه حمل: در مرحله مذاکره و استعلام مسیر بررسی می‌شود","الزامات کیفیت: "+(need.quality_requirements||"در گفت‌وگو مشخص می‌شود"),"بسته‌بندی: "+(need.packaging_requirements||"در گفت‌وگو مشخص می‌شود"),"گواهی‌ها: "+(need.certifications?.join("، ")||"در صورت نیاز بررسی می‌شود"),"لطفاً امکان تأمین و اطلاعات تکمیلی را اعلام کنید؛ این پیام به‌معنای سفارش قطعی یا تعهد پرداخت نیست."].join("\n");
    const sent=await db.rpc("send_marketplace_produce_message",{p_conversation_id:conversationId,p_message:message});if(sent.error)throw sent.error;
   }
   setNotice("گفت‌وگوی خرید با کشاورز در چت SARINA ایجاد شد؛ پاسخ در صندوق پیام‌های خریداران قابل پیگیری است.");
  }catch(e){setError(e instanceof Error?e.message:"شروع گفت‌وگو با کشاورز انجام نشد.");}
  finally{setBusy(false);}
 }
 async function submit(e:React.FormEvent){e.preventDefault();setError("");setNotice("");if(form.minimum_quantity&&Number(form.minimum_quantity)>Number(form.target_quantity)){setError("حداقل مقدار قابل قبول نمی‌تواند از مقدار هدف بیشتر باشد.");return;}if(form.delivery_window_start&&form.delivery_window_end&&form.delivery_window_start>form.delivery_window_end){setError("پایان بازه تحویل باید بعد از شروع آن باشد.");return;}if(form.target_unit_price&&!/^[A-Z]{3}$/.test(form.price_currency.trim().toUpperCase())){setError("ارز قیمت باید کد سه‌حرفی مانند USD یا EUR باشد.");return;}if(form.max_shipping_cost&&!/^[A-Z]{3}$/.test(form.shipping_currency.trim().toUpperCase())){setError("ارز هزینه حمل باید کد سه‌حرفی مانند USD یا EUR باشد.");return;}const preferredOrigins=splitTags(form.preferred_origin_countries).map(x=>x.toUpperCase());if(preferredOrigins.some(x=>!/^[A-Z]{2}$/.test(x))){setError("کشورهای مبدأ را با کد دوحرفی مانند IR، AZ یا TR وارد کن.");return;}setBusy(true);try{const {error}=await db.from("marketplace_buyer_requirements").insert({...form,buyer_user_id:userId,needed_by:form.needed_by||null,target_quantity:form.target_quantity?Number(form.target_quantity):null,minimum_quantity:form.minimum_quantity?Number(form.minimum_quantity):null,delivery_window_start:form.delivery_window_start||null,delivery_window_end:form.delivery_window_end||null,preferred_origin_countries:preferredOrigins,target_unit_price:form.target_unit_price?Number(form.target_unit_price):null,price_currency:form.target_unit_price?form.price_currency.toUpperCase():null,max_shipping_cost:form.max_shipping_cost?Number(form.max_shipping_cost):null,shipping_currency:form.max_shipping_cost?form.shipping_currency.toUpperCase():null,certifications:splitTags(form.certifications),status:"open"});if(error)throw error;setNotice("نیاز خرید ثبت شد و برای تطبیق با محصولات کشاورزان آماده است.");setForm(old=>({...old,crop_name:"",variety_label:"",target_quantity:"",minimum_quantity:"",needed_by:"",delivery_window_start:"",delivery_window_end:"",preferred_origin_countries:"",target_unit_price:"",max_shipping_cost:"",quality_requirements:"",packaging_requirements:"",certifications:"",logistics_requirements:""}));await load();}catch(e){setError(e instanceof Error?e.message:"ثبت نیاز خرید انجام نشد.");}finally{setBusy(false);}}
 return <section className="farmer-produce-market" dir="rtl"><header className="farmer-produce-head"><div><span className="eyebrow">SARINA · Buyer Requirements</span><h2><Store size={22}/> ثبت نیاز خرید سازمانی</h2><p>شرکت‌ها، تأمین‌کنندگان و سازمان‌های خریدار تأییدشده می‌توانند نیاز واقعی خود را ثبت کنند تا محصولات مناسب کشاورزان به آن‌ها پیشنهاد شود.</p></div><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تازه‌سازی</button></header>{error&&<div className="marketplace-error">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}{loading?<div className="marketplace-empty">در حال دریافت اطلاعات سازمان...</div>:organizations.length===0?<div className="marketplace-empty"><Store size={28}/><strong>سازمان فعال شرکت/تأمین‌کننده/خریدار پیدا نشد</strong><p>برای ثبت نیاز خرید، حساب باید عضو فعال یک سازمان تأییدشده از نوع شرکت، تأمین‌کننده یا خریدار باشد.</p></div>:<><form className="farmer-produce-form" onSubmit={submit}><label>سازمان<select value={form.organization_id} onChange={e=>{const org=organizations.find(o=>o.id===e.target.value);setForm({...form,organization_id:e.target.value,buyer_label:org?.display_name||"",country:form.country,city:form.city,region:form.region});}}>{organizations.map(o=><option key={o.id} value={o.id}>{o.display_name}</option>)}</select></label><label>عنوان خریدار<input required value={form.buyer_label} onChange={e=>setForm({...form,buyer_label:e.target.value})}/></label><label>نوع خریدار<select value={form.buyer_type} onChange={e=>setForm({...form,buyer_type:e.target.value})}><option value="importer">واردکننده</option><option value="wholesaler">عمده‌فروش</option><option value="retailer">خرده‌فروش</option><option value="processor">فرآوری‌کننده</option><option value="exporter">صادرکننده</option><option value="other">سایر</option></select></label><label>محصول موردنیاز<input required value={form.crop_name} onChange={e=>setForm({...form,crop_name:e.target.value})}/></label><label>رقم / گونه<input value={form.variety_label} onChange={e=>setForm({...form,variety_label:e.target.value})}/></label><div className="farmer-produce-two"><label>مقدار هدف<input required type="number" min="0.01" value={form.target_quantity} onChange={e=>setForm({...form,target_quantity:e.target.value})}/></label><label>واحد<input value={form.unit_label} onChange={e=>setForm({...form,unit_label:e.target.value})}/></label></div><label>حداقل مقدار قابل قبول<input type="number" min="0.01" value={form.minimum_quantity} onChange={e=>setForm({...form,minimum_quantity:e.target.value})}/></label><div className="farmer-produce-two"><label>شروع بازه تحویل<input type="date" value={form.delivery_window_start} onChange={e=>setForm({...form,delivery_window_start:e.target.value})}/></label><label>پایان بازه تحویل<input type="date" value={form.delivery_window_end} onChange={e=>setForm({...form,delivery_window_end:e.target.value})}/></label></div><label>کشورهای مبدأ ترجیحی · کد دوحرفی<input placeholder="IR، AZ، TR" value={form.preferred_origin_countries} onChange={e=>setForm({...form,preferred_origin_countries:e.target.value})}/></label><div className="farmer-produce-two"><label>حداکثر قیمت هر واحد<input type="number" min="0.01" value={form.target_unit_price} onChange={e=>setForm({...form,target_unit_price:e.target.value})}/></label><label>ارز قیمت<input maxLength={3} value={form.price_currency} onChange={e=>setForm({...form,price_currency:e.target.value.toUpperCase()})}/></label></div><div className="farmer-produce-two"><label>حداکثر هزینه حمل<input type="number" min="0" value={form.max_shipping_cost} onChange={e=>setForm({...form,max_shipping_cost:e.target.value})}/></label><label>ارز حمل<input maxLength={3} value={form.shipping_currency} onChange={e=>setForm({...form,shipping_currency:e.target.value.toUpperCase()})}/></label></div><label>کشور مقصد<input value={form.country} onChange={e=>setForm({...form,country:e.target.value})}/></label><label>استان / منطقه<input value={form.region} onChange={e=>setForm({...form,region:e.target.value})}/></label><label>شهر<input value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/></label><label>تاریخ موردنیاز<input type="date" value={form.needed_by} onChange={e=>setForm({...form,needed_by:e.target.value})}/></label><label>الزامات کیفیت<textarea rows={2} value={form.quality_requirements} onChange={e=>setForm({...form,quality_requirements:e.target.value})}/></label><label>بسته‌بندی<textarea rows={2} value={form.packaging_requirements} onChange={e=>setForm({...form,packaging_requirements:e.target.value})}/></label><label>گواهی‌ها / استانداردها<input value={form.certifications} onChange={e=>setForm({...form,certifications:e.target.value})}/></label><label>حمل‌ونقل و لجستیک<textarea rows={2} value={form.logistics_requirements} onChange={e=>setForm({...form,logistics_requirements:e.target.value})}/></label><button className="marketplace-action" type="submit" disabled={busy}>{busy?"در حال ثبت...":"ثبت نیاز خرید"}</button></form><h3>نیازهای ثبت‌شده سازمان</h3><div className="farmer-produce-offer-list">{rows.map(row=>{const matches=matchedOffers(row);return <article className="farmer-produce-demand-card" key={row.id}><div className="farmer-produce-demand-head"><span><b>{row.crop_name} · {row.buyer_label}</b><small>{row.target_quantity??"مقدار نامشخص"} {row.unit_label} · {[row.city,row.region,row.country].filter(Boolean).join("، ")}</small></span><span>{row.status==="open"?"باز برای تطبیق":"بسته‌شده"}</span></div>{row.status==="open"&&<div className="farmer-produce-matches"><b>پیشنهادهای کشاورزان</b>{matches.length===0?<small>هنوز پیشنهاد منتشرشده‌ای با این محصول پیدا نشد.</small>:matches.map((offer:any)=><div className="farmer-produce-buyer-offer" key={offer.id}><div>{safeOfferImage(offer.image_urls)&&<img className="farmer-produce-buyer-image" src={safeOfferImage(offer.image_urls)} alt={offer.name} loading="lazy" />}<strong>{offer.name}</strong><small>{offer.producer_label||"تولیدکننده تأییدشده"} · {[offer.origin_region,offer.origin_country].filter(Boolean).join("، ")||"مبدأ اعلام نشده"}</small><small>{availabilityLabels[offer.availability_state]||offer.availability_state} · {offer.expected_quantity??"مقدار نامشخص"} {offer.unit_label} · {sourceLabels[offer.quantity_source]||offer.quantity_source} · {confidenceLabels[offer.quantity_confidence]||offer.quantity_confidence} · {faDate(offer.expected_ready_date)}</small><small>شواهد کیفیت: {offer.quality_evidence_status==="specialist_verified"?"تأیید متخصص":offer.quality_evidence_status==="documented"?"دارای مدرک":offer.quality_evidence_status==="farmer_declared"?"اظهار کشاورز":"ثبت نشده"}</small><small>امتیاز تطبیق SARINA: {offer.match_score}/100 · {offer.match_level==="strong"?"قوی":offer.match_level==="medium"?"متوسط":"مقدماتی"}</small><div className="farmer-produce-match-details">{(offer.reasons||[]).slice(0,3).map((reason:string,i:number)=><small key={"match-reason-"+i}>✓ {reason}</small>)}{(offer.gaps||[]).slice(0,3).map((gap:string,i:number)=><small key={"match-gap-"+i}>نیازمند بررسی: {gap}</small>)}</div></div><button type="button" disabled={busy} onClick={()=>void startBuyerConversation(offer,row)}><MessageCircle size={15}/> گفت‌وگو با کشاورز</button></div>)}</div>}</article>;})}</div></>}</section>;
}
