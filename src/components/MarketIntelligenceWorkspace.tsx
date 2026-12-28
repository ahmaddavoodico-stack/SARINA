import {useCallback,useEffect,useState} from "react";
import {CheckCircle2,Globe2,Leaf,Package,RefreshCw,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";
import ManusReportInbox from "./ManusReportInbox";
import ExportCaseConnections from "./ExportCaseConnections";

type FarmRow={
 id:string;farm_name:string;total_area:number|null;area_unit:string|null;farm_province:string|null;farm_district:string|null;
 export_interest:boolean|null;export_responsibility_mode:string|null;export_responsibility_confirmed_at:string|null;registration_profile:any;
};
type CropRow={id:string;farm_id:string;crop_label:string|null;variety_label:string|null;crop_role:string|null;tree_count:number|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;expected_harvest_date:string|null;status:string};
type OfferRow={id:string;farm_id:string;product_id:string;offer_status:string;availability_state:string;expected_quantity:number|null;reserved_quantity:number;unit_label:string;expected_ready_date:string|null;quality_evidence_status:string;farmer_approved_at:string|null};
type ProductRow={id:string;name:string;description:string|null;status:string;origin_country:string|null;origin_region:string|null;image_urls:unknown};
type OfferCard=OfferRow&{product:ProductRow};
type ExportCaseRow={id:string;farm_id:string;product_name:string;variety:string|null;destination_markets:string[];status:string;responsibility_mode:string;product_description:string|null;target_quantity:number|null;target_quantity_unit:string|null;harvest_window_start:string|null;harvest_window_end:string|null;quality_readiness_status:string;packaging_readiness_status:string;packaging_notes:string|null;certifications:string[];cold_chain_required:boolean|null;buyer_intro_enabled:boolean;buyer_intro_approved_at:string|null;created_at:string;updated_at:string};
type MarketIntelRow={id:string;product_name:string;variety:string|null;market_scope:string;destination_markets:string[];summary:string;findings:any[];sources:any[];recommendations:any[];confidence:number;evidence_checked_at:string;valid_until:string;published_at:string};
type ExportSpecialist={id:string;public_name:string;biography:string|null;years_experience:number|null;specialties:string[]};
type ExportInvitationRow={id:string;status:string;created_at:string;expert_request_assignments:any[]};
type InvitationResult={ok:boolean;message:string};
const exportAdvocacyCodes=["export_product_advocacy","export_quality_standards","export_documents_compliance","export_institutional_followup"];
const specialistShareFieldLabels:Record<string,string>={product_name:"نام محصول",variety:"رقم یا گونه",product_description:"معرفی محصول",destination_markets:"بازارهای هدف",target_quantity:"مقدار قابل عرضه",target_quantity_unit:"واحد مقدار",harvest_window_start:"شروع بازه برداشت",harvest_window_end:"پایان بازه برداشت",quality_readiness_status:"وضعیت اطلاعات کیفیت",packaging_readiness_status:"آمادگی بسته‌بندی",packaging_notes:"توضیحات بسته‌بندی",certifications:"گواهی‌های اظهارشده",cold_chain_required:"نیاز به زنجیره سرد"};
const db=supabase as any;
const offerLabels:Record<string,string>={draft:"پیش‌نویس",pending_review:"در انتظار بررسی فروشندگی",published:"منتشرشده برای خریداران",paused:"متوقف‌شده",closed:"بسته‌شده"};
const qualityLabels:Record<string,string>={farmer_declared:"اظهار کشاورز · نیازمند بررسی",not_provided:"اطلاعات کیفیت ثبت نشده",documented:"مدرک ثبت شده · نیازمند راستی‌آزمایی",specialist_verified:"بررسی‌شده توسط متخصص"};
const availabilityLabels:Record<string,string>={pre_harvest:"عرضه برنامه‌ریزی‌شده پیش از برداشت",ready_for_packaging:"قابل برنامه‌ریزی برای بسته‌بندی",ready_for_delivery:"آماده تحویل"};
const responsibilityLabels:Record<string,string>={farmer_self_managed:"مدیریت و پیگیری با خود کشاورز",specialist_support:"نیازمند همراهی متخصص",shared:"تقسیم مسئولیت میان کشاورز و متخصص",undecided:"هنوز درباره شیوه اجرا تصمیم نگرفته‌ام"};
const exportStatusLabels:Record<string,string>={draft:"پیش‌نویس پرونده",preparing:"آماده‌سازی اطلاعات",researching:"در حال تحقیق",market_matching:"بررسی تناسب خریدار",negotiating:"مذاکره",completed:"تکمیل‌شده",paused:"متوقف‌شده",cancelled:"لغوشده"};
const qualityReadinessLabels:Record<string,string>={not_assessed:"هنوز ارزیابی نشده",farmer_declared:"اظهار کشاورز · نیازمند بررسی",documents_available:"مدارک موجود است · نیازمند بررسی"};
const packagingReadinessLabels:Record<string,string>={not_assessed:"هنوز ارزیابی نشده",in_progress:"در حال آماده‌سازی",ready:"آماده بسته‌بندی"};
const dateLabel=(value:string|null)=>value?new Date(value+"T12:00:00").toLocaleDateString("fa-IR"):"هنوز مشخص نشده";

function profileCropNames(profile:any):string[]{
 const crops=Array.isArray(profile?.crops)?profile.crops:[];
 return crops.map((crop:any)=>String(crop?.crop_name||crop?.crop_label||crop?.name||"").trim()).filter(Boolean).slice(0,12);
}

type ExportCaseEntryRow={id:string;entry_type:string;evidence_status:string;responsible_party:string;title:string;details:string|null;outcome:string|null;source_name:string|null;source_url:string|null;source_checked_at:string|null;country_or_market:string|null;source_kind:string;confidence:number|null;review_status:string;source_research_section:string|null;reusable_experience_review:string;created_at:string};
const entryTypeLabels:Record<string,string>={requirement:"الزام صادراتی",field_research:"تحقیق میدانی",document:"مدرک",decision:"تصمیم",outcome:"نتیجه",note:"یادداشت",connection:"ارتباط"};
const evidenceLabels:Record<string,string>={needs_current_review:"نیازمند بررسی روز",field_research:"نیازمند تحقیق میدانی",experience_recorded:"تجربه ثبت‌شده",unknown:"نامشخص",not_applicable:"قابل اعمال نیست"};
const partyLabels:Record<string,string>={farmer:"کشاورز",specialist:"متخصص",shared:"مشترک",sarina:"سارینا",buyer:"خریدار"};
const sourceKindLabels:Record<string,string>={market_research:"پژوهش Manus",farmer_declared:"اظهار کشاورز",specialist_assessed:"ارزیابی متخصص",buyer_declared:"اظهار خریدار",officially_verified:"تأیید رسمی",unknown:"منشأ نامشخص"};
const reviewStatusLabels:Record<string,string>={pending_review:"در انتظار بررسی انسانی",accepted:"پذیرفته‌شده توسط مالک پرونده",rejected:"ردشده توسط مالک پرونده"};
const researchSectionLabels:Record<string,string>={demand_signals:"نشانه‌های تقاضا",buyer_segments:"گروه‌های خریدار",price_benchmarks:"شاخص‌های قیمت",competitor_products:"محصولات رقیب",destination_regulations:"الزامات مقصد",quality_and_packaging_expectations:"کیفیت و بسته‌بندی",logistics_and_cold_chain:"لجستیک و زنجیره سرد",export_cost_components:"هزینه‌های صادرات",research_gaps:"شکاف‌های تحقیق",potential_leads:"سرنخ‌های احتمالی",recommended_next_actions:"اقدام پیشنهادی"};
function parseResearchOutcome(value:string|null):unknown{if(!value)return null;try{return JSON.parse(value);}catch{return value;}}

function ExportCaseCard({item,userId,experts,onUpdated,onInviteSpecialist}:{item:ExportCaseRow;userId:string;experts:ExportSpecialist[];onUpdated:()=>void;onInviteSpecialist:(caseId:string,expertId:string,fields:string[])=>Promise<InvitationResult>}){
 const[entries,setEntries]=useState<ExportCaseEntryRow[]>([]);
 const[loadingEntries,setLoadingEntries]=useState(false);
 const[saving,setSaving]=useState(false);
 const[error,setError]=useState("");
 const[title,setTitle]=useState("");
 const[details,setDetails]=useState("");
 const[entryType,setEntryType]=useState("note");
 const[evidenceStatus,setEvidenceStatus]=useState("unknown");
 const[responsibleParty,setResponsibleParty]=useState("farmer");
 const[sourceUrl,setSourceUrl]=useState("");
 const[sourceName,setSourceName]=useState("");
 const[sourceCheckedAt,setSourceCheckedAt]=useState("");
 const[country,setCountry]=useState("");
 const[expanded,setExpanded]=useState(false);
 const[markets,setMarkets]=useState((item.destination_markets||[]).join("، "));
 const[responsibilityMode,setResponsibilityMode]=useState(item.responsibility_mode);
 const[selectedExpertId,setSelectedExpertId]=useState("");
 const[shareFields,setShareFields]=useState<string[]>(["product_name"]);
 const[inviteConsent,setInviteConsent]=useState(false);
 const[inviting,setInviting]=useState(false);
 const[inviteNotice,setInviteNotice]=useState("");
 const[invitations,setInvitations]=useState<ExportInvitationRow[]>([]);
 const[productDescription,setProductDescription]=useState(item.product_description||"");
 const[targetQuantity,setTargetQuantity]=useState(item.target_quantity===null?"":String(item.target_quantity));
 const[targetUnit,setTargetUnit]=useState(item.target_quantity_unit||"");
 const[harvestStart,setHarvestStart]=useState(item.harvest_window_start||"");
 const[harvestEnd,setHarvestEnd]=useState(item.harvest_window_end||"");
 const[qualityStatus,setQualityStatus]=useState(item.quality_readiness_status||"not_assessed");
 const[packagingStatus,setPackagingStatus]=useState(item.packaging_readiness_status||"not_assessed");
 const[packagingNotes,setPackagingNotes]=useState(item.packaging_notes||"");
 const[certifications,setCertifications]=useState((item.certifications||[]).join("، "));
 const[coldChain,setColdChain]=useState(item.cold_chain_required===null?"unknown":item.cold_chain_required?"yes":"no");
 const[caseSaving,setCaseSaving]=useState(false);
 const[caseNotice,setCaseNotice]=useState("");
 const[buyerIntroEnabled,setBuyerIntroEnabled]=useState(item.buyer_intro_enabled);
 const[buyerIntroSaving,setBuyerIntroSaving]=useState(false);
 useEffect(()=>setBuyerIntroEnabled(item.buyer_intro_enabled),[item.buyer_intro_enabled]);
 useEffect(()=>setResponsibilityMode(item.responsibility_mode),[item.responsibility_mode]);
 const loadInvitations=useCallback(async()=>{
  const result=await db.from("expert_requests").select("id,status,created_at,expert_request_assignments(assignment_status,expert_profiles(public_name))").eq("requester_user_id",userId).contains("referral_context",{source:"export_case",export_case_id:item.id}).order("created_at",{ascending:false}).limit(5);
  if(!result.error)setInvitations((result.data||[]) as ExportInvitationRow[]);
 },[item.id,userId]);
 const loadEntries=useCallback(async()=>{
  setLoadingEntries(true);
  const result=await db.from("sarina_export_case_entries").select("id,entry_type,evidence_status,responsible_party,title,details,outcome,source_name,source_url,source_checked_at,country_or_market,source_kind,confidence,review_status,source_research_section,reusable_experience_review,created_at").eq("case_id",item.id).eq("owner_user_id",userId).order("created_at",{ascending:false}).limit(50);
  setLoadingEntries(false);
  if(result.error){setError("دریافت یادداشت‌های پرونده انجام نشد.");return;}
  setEntries((result.data||[]) as ExportCaseEntryRow[]);
 },[item.id,userId]);
 useEffect(()=>{if(expanded){void loadEntries();void loadInvitations();}},[expanded,loadEntries,loadInvitations]);
 async function saveCaseDetails(){
  if(caseSaving)return;
  const quantity=targetQuantity.trim()?Number(targetQuantity):null;
  if(quantity!==null&&(!Number.isFinite(quantity)||quantity<=0)){setCaseNotice("مقدار محصول باید عددی بزرگ‌تر از صفر باشد.");return;}
  if(harvestStart&&harvestEnd&&harvestStart>harvestEnd){setCaseNotice("پایان بازه برداشت نمی‌تواند قبل از شروع آن باشد.");return;}
  setCaseSaving(true);setCaseNotice("");
  const destinationMarkets=[...new Set(markets.split(/[،,;；]/).map(value=>value.trim()).filter(Boolean))].slice(0,12);
  const certificateList=[...new Set(certifications.split(/[،,;；]/).map(value=>value.trim()).filter(Boolean))].slice(0,20);
  const result=await db.from("sarina_export_cases").update({
   responsibility_mode:responsibilityMode,destination_markets:destinationMarkets,product_description:productDescription.trim()||null,
   target_quantity:quantity,target_quantity_unit:targetUnit.trim()||null,
   harvest_window_start:harvestStart||null,harvest_window_end:harvestEnd||null,
   quality_readiness_status:qualityStatus,packaging_readiness_status:packagingStatus,
   packaging_notes:packagingNotes.trim()||null,certifications:certificateList,
   cold_chain_required:coldChain==="unknown"?null:coldChain==="yes",
   status:item.status==="draft"?"preparing":item.status,updated_at:new Date().toISOString()
  }).eq("id",item.id).eq("owner_user_id",userId).select("id").maybeSingle();
  setCaseSaving(false);
  if(result.error||!result.data){setCaseNotice("ذخیره اطلاعات پرونده انجام نشد؛ لطفاً دوباره تلاش کنید.");return;}
  setCaseNotice("اطلاعات پرونده ذخیره شد.");
  onUpdated();
 }
 async function sendSpecialistInvitation(){
  if(inviting||!selectedExpertId||!inviteConsent||!shareFields.includes("product_name"))return;
  setInviting(true);setInviteNotice("");
  const result=await onInviteSpecialist(item.id,selectedExpertId,shareFields);
  setInviting(false);setInviteNotice(result.message);
  if(result.ok){setInviteConsent(false);await loadInvitations();}
 }
 async function toggleBuyerIntroConsent(){
  if(buyerIntroSaving)return;
  const next=!buyerIntroEnabled;
  setBuyerIntroSaving(true);setCaseNotice("");
  const result=await db.from("sarina_export_cases").update({
   buyer_intro_enabled:next,buyer_intro_approved_at:next?new Date().toISOString():null,updated_at:new Date().toISOString()
  }).eq("id",item.id).eq("owner_user_id",userId).select("id").maybeSingle();
  setBuyerIntroSaving(false);
  if(result.error||!result.data){setCaseNotice("ثبت اجازه معرفی محصول انجام نشد.");return;}
  setBuyerIntroEnabled(next);
  setCaseNotice(next?"اجازه آماده‌سازی پیش‌نویس معرفی ثبت شد؛ هنوز هیچ اطلاعاتی منتشر یا برای خریداری ارسال نشده است.":"اجازه آماده‌سازی معرفی لغو شد.");
  onUpdated();
 }
 async function saveEntry(){
  if(!title.trim()||saving)return;
  if(sourceUrl.trim()&&!/^https:\/\//i.test(sourceUrl.trim())){setError("نشانی منبع باید با https شروع شود.");return;}
  setSaving(true);setError("");
  const result=await db.from("sarina_export_case_entries").insert({
   case_id:item.id,owner_user_id:userId,created_by:userId,entry_type:entryType,
   evidence_status:evidenceStatus,responsible_party:responsibleParty,title:title.trim(),
   details:details.trim()||null,source_url:sourceUrl.trim()||null,
   source_name:sourceName.trim()||null,source_checked_at:sourceCheckedAt?new Date(sourceCheckedAt+"T12:00:00").toISOString():null,
   country_or_market:country.trim()||null
  }).select("id").maybeSingle();
  setSaving(false);
  if(result.error||!result.data){setError("ثبت یافته در پرونده انجام نشد.");return;}
  setTitle("");setDetails("");setSourceUrl("");setSourceName("");setSourceCheckedAt("");setCountry("");
  await loadEntries();
 }
 return <article style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:10,padding:10,display:"grid",gap:6}}>
  <strong style={{fontSize:13}}>{item.product_name}{item.variety?" · "+item.variety:""}</strong>
  <small style={{color:"var(--muted,#64748b)"}}>{exportStatusLabels[item.status]||"در جریان"} · {item.destination_markets?.length?item.destination_markets.join("، "):"بازار مقصد هنوز انتخاب نشده"}</small>
  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
   {item.target_quantity!==null&&<span className="admin-status-chip">مقدار: {Number(item.target_quantity).toLocaleString("fa-IR")} {item.target_quantity_unit||""}</span>}
   <span className="admin-status-chip">کیفیت: {qualityReadinessLabels[item.quality_readiness_status]||"ارزیابی‌نشده"}</span>
   <span className="admin-status-chip">بسته‌بندی: {packagingReadinessLabels[item.packaging_readiness_status]||"ارزیابی‌نشده"}</span>
  </div>
  <details onToggle={event=>setExpanded((event.currentTarget as HTMLDetailsElement).open)}>
   <summary style={{cursor:"pointer",fontSize:13,color:"var(--accent,#2f6d43)"}}>تکمیل اطلاعات محصول، مقصد و آمادگی صادرات</summary>
   <div style={{display:"grid",gap:9,paddingTop:10}}>
    <form onSubmit={event=>{event.preventDefault();void saveCaseDetails();}} style={{display:"grid",gap:8}}>
     <label style={{display:"grid",gap:4,fontSize:12}}>شیوه مسئولیت در این پرونده
      <select value={responsibilityMode} onChange={event=>setResponsibilityMode(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}>{Object.entries(responsibilityLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
     </label>
     <label style={{display:"grid",gap:4,fontSize:12}}>بازارهای مقصد موردنظر
      <input value={markets} onChange={event=>setMarkets(event.target.value)} placeholder="مثلاً عراق، امارات، هند" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     </label>
     <label style={{display:"grid",gap:4,fontSize:12}}>معرفی کوتاه محصول
      <textarea value={productDescription} onChange={event=>setProductDescription(event.target.value)} placeholder="نوع محصول، ویژگی‌های مهم و تفاوت آن" rows={3} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit",resize:"vertical"}}/>
     </label>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,140px),1fr))",gap:7}}>
      <label style={{display:"grid",gap:4,fontSize:12}}>مقدار قابل عرضه
       <input type="number" min="0.001" step="0.001" value={targetQuantity} onChange={event=>setTargetQuantity(event.target.value)} placeholder="مثلاً ۲۰" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
      </label>
      <label style={{display:"grid",gap:4,fontSize:12}}>واحد مقدار
       <input value={targetUnit} onChange={event=>setTargetUnit(event.target.value)} placeholder="کیلوگرم، تن، جعبه…" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
      </label>
     </div>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,140px),1fr))",gap:7}}>
      <label style={{display:"grid",gap:4,fontSize:12}}>شروع بازه برداشت
       <input type="date" value={harvestStart} onChange={event=>setHarvestStart(event.target.value)} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
      </label>
      <label style={{display:"grid",gap:4,fontSize:12}}>پایان بازه برداشت
       <input type="date" value={harvestEnd} onChange={event=>setHarvestEnd(event.target.value)} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
      </label>
     </div>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,180px),1fr))",gap:7}}>
      <label style={{display:"grid",gap:4,fontSize:12}}>وضعیت اطلاعات کیفیت
       <select value={qualityStatus} onChange={event=>setQualityStatus(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}>{Object.entries(qualityReadinessLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
      </label>
      <label style={{display:"grid",gap:4,fontSize:12}}>آمادگی بسته‌بندی
       <select value={packagingStatus} onChange={event=>setPackagingStatus(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}>{Object.entries(packagingReadinessLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
      </label>
     </div>
     <label style={{display:"grid",gap:4,fontSize:12}}>گواهی‌ها و مدارک موجود (نام هر مورد را با ویرگول جدا کنید)
      <input value={certifications} onChange={event=>setCertifications(event.target.value)} placeholder="مثلاً گواهی بهداشت، آنالیز محصول…" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     </label>
     <label style={{display:"grid",gap:4,fontSize:12}}>توضیحات بسته‌بندی
      <textarea value={packagingNotes} onChange={event=>setPackagingNotes(event.target.value)} placeholder="نوع بسته‌بندی، وزن هر بسته، برچسب و موارد موردنیاز" rows={2} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit",resize:"vertical"}}/>
     </label>
     <label style={{display:"grid",gap:4,fontSize:12}}>نیاز به زنجیره سرد یا حمل کنترل‌شده؟
      <select value={coldChain} onChange={event=>setColdChain(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}><option value="unknown">هنوز بررسی نشده</option><option value="yes">بله</option><option value="no">خیر</option></select>
     </label>
     <button type="submit" disabled={caseSaving} style={{justifySelf:"start",padding:"8px 12px",borderRadius:8,border:"1px solid #6c9b73",background:"#edf7ed",color:"#285b35",font:"inherit",cursor:"pointer"}}>{caseSaving?"در حال ذخیره…":"ذخیره اطلاعات پرونده"}</button>
     {caseNotice&&<div className="notice" role="status">{caseNotice}</div>}
    </form>
    {responsibilityMode==="specialist_support"||responsibilityMode==="shared"?<details style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:10}}>
     <summary style={{cursor:"pointer",fontWeight:700,fontSize:13}}>درخواست همراهی متخصص برای این پرونده</summary>
     <div style={{display:"grid",gap:8,paddingTop:9}}>
      {experts.length===0?<div className="notice" role="note">در حال حاضر متخصص تأییدشده با تخصص «حامی تخصصی محصول و آمادگی صادرات» در فهرست وجود ندارد. پرونده شما محفوظ است و بدون متخصص هم می‌توانید مسیر را ادامه دهید؛ پس از تأیید و ثبت تخصص مرتبط برای یک متخصص، امکان ارسال دعوت فعال می‌شود.</div>:<>
       <label style={{display:"grid",gap:4,fontSize:12}}>متخصص موردنظر
        <select value={selectedExpertId} onChange={event=>setSelectedExpertId(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}><option value="">انتخاب متخصص تأییدشده</option>{experts.map(expert=><option key={expert.id} value={expert.id}>{expert.public_name}{expert.years_experience!==null?" · "+expert.years_experience.toLocaleString("fa-IR")+" سال سابقه":""}</option>)}</select>
       </label>
       <div style={{display:"grid",gap:6}}>
        <strong style={{fontSize:12}}>اطلاعاتی که فقط برای همین متخصص به اشتراک گذاشته می‌شود</strong>
        <small style={{color:"var(--muted,#64748b)"}}>فقط موارد انتخاب‌شده در خلاصه مأموریت قرار می‌گیرند؛ یادداشت‌های خصوصی، مدارک داخلی و مذاکره با خریدار خارج از محدوده‌اند.</small>
        {Object.entries(specialistShareFieldLabels).map(([field,label])=><label key={field} style={{display:"flex",alignItems:"center",gap:7,fontSize:12}}>
         <input type="checkbox" checked={shareFields.includes(field)} onChange={event=>setShareFields(current=>event.target.checked?[...current,field]:current.filter(value=>value!==field))}/>
         {label}
        </label>)}
       </div>
       <label style={{display:"flex",alignItems:"flex-start",gap:8,fontSize:12,lineHeight:1.8}}>
        <input type="checkbox" checked={inviteConsent} onChange={event=>setInviteConsent(event.target.checked)} style={{marginTop:4}}/>
        من تأیید می‌کنم فقط اطلاعات انتخاب‌شده برای بررسی این پرونده در اختیار متخصص انتخابی قرار گیرد.
       </label>
       <button type="button" disabled={inviting||!selectedExpertId||!inviteConsent||!shareFields.includes("product_name")} onClick={()=>void sendSpecialistInvitation()} style={{justifySelf:"start",padding:"8px 11px",borderRadius:8,border:"1px solid #6c9b73",background:"#edf7ed",color:"#285b35",font:"inherit",cursor:"pointer"}}>{inviting?"در حال ارسال دعوت…":"ارسال دعوت همکاری به متخصص"}</button>
      </>}
      {inviteNotice&&<div className={inviteNotice.startsWith("دعوت")?"notice":"notice warning"} role="status">{inviteNotice}</div>}
      {invitations.length>0&&<div style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:8,display:"grid",gap:6}}>
       <strong style={{fontSize:12}}>وضعیت دعوت‌های قبلی</strong>
       {invitations.map(invite=>{const assignment=Array.isArray(invite.expert_request_assignments)?invite.expert_request_assignments[0]:invite.expert_request_assignments;const status=assignment?.assignment_status||invite.status;const statusLabel=status==="accepted"?"متخصص دعوت را پذیرفته است":status==="declined"?"متخصص امکان پذیرش نداشته است":status==="offered"?"منتظر پاسخ متخصص":"در حال بررسی اولیه";return <small key={invite.id}>{assignment?.expert_profiles?.public_name||"متخصص انتخاب‌شده"} · {statusLabel}</small>;})}
      </div>}
     </div>
    </details>:<div className="notice" role="note">در این پرونده، مسئولیت با خود کشاورز تعریف شده است. اگر بعداً همراهی متخصص لازم شد، شیوه مسئولیت را به «همراهی متخصص» یا «تقسیم مسئولیت» تغییر دهید.</div>}
    <details style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:10}}>
     <summary style={{cursor:"pointer",fontWeight:700,fontSize:13}}>پیش‌نمایش معرفی محصول برای خریدار</summary>
     <div style={{display:"grid",gap:7,paddingTop:9}}>
      <small style={{lineHeight:1.8,color:"var(--muted,#64748b)"}}>این پیش‌نمایش فقط شامل اطلاعاتی است که برای معرفی محصول مناسب‌اند؛ یادداشت‌های خصوصی، مکاتبات، مدارک داخلی و سوابق تحقیق در آن قرار نمی‌گیرند.</small>
      <div style={{padding:10,border:"1px solid var(--border,#e5e7eb)",borderRadius:9,display:"grid",gap:5}}>
       <strong>{item.product_name}{item.variety?" · "+item.variety:""}</strong>
       {productDescription&&<p style={{margin:0,lineHeight:1.8,fontSize:13}}>{productDescription}</p>}
       <small>مقدار اظهارشده: {targetQuantity?targetQuantity+" "+(targetUnit||""): "ثبت نشده"}</small>
       <small>بازه برداشت: {harvestStart||harvestEnd?[harvestStart,harvestEnd].filter(Boolean).join(" تا "):"ثبت نشده"}</small>
       <small>بازارهای هدف: {markets.trim()||"ثبت نشده"}</small>
       <small>وضعیت بسته‌بندی: {packagingReadinessLabels[packagingStatus]||"نامشخص"}</small>
       {packagingNotes&&<small>توضیحات بسته‌بندی: {packagingNotes}</small>}
       {certifications.trim()&&<small>گواهی‌های اظهارشده: {certifications}</small>}
       <small style={{color:"var(--muted,#64748b)"}}>اطلاعات فوق اظهاری است و پیش از معامله باید جداگانه بررسی شود.</small>
      </div>
      <button type="button" disabled={buyerIntroSaving} onClick={()=>void toggleBuyerIntroConsent()} style={{justifySelf:"start",padding:"8px 11px",borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:buyerIntroEnabled?"transparent":"#edf7ed",color:buyerIntroEnabled?"inherit":"#285b35",font:"inherit",cursor:"pointer"}}>{buyerIntroSaving?"در حال ثبت…":buyerIntroEnabled?"لغو اجازه آماده‌سازی معرفی":"اجازه آماده‌سازی پیش‌نویس معرفی"}</button>
      {buyerIntroEnabled&&<div className="notice" role="status">اجازه شما ثبت شده است؛ این کار به معنی انتشار یا دسترسی خریدار نیست. ارسال یا اشتراک واقعی در مرحله‌ای جداگانه و با تأیید مجدد شما انجام خواهد شد.</div>}
      {caseNotice&&<small role="status">{caseNotice}</small>}
     </div>
    </details>
    <div style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:10,display:"grid",gap:7}}>
     <strong style={{fontSize:13}}>دفترچه مدارک، تحقیق و تجربه پرونده</strong>
     <small style={{color:"var(--muted,#64748b)",lineHeight:1.7}}>وضعیت‌ها در این مرحله خوداظهاری هستند. تأیید مستقل مدرک یا استفاده عمومی از تجربه فقط پس از بررسی جداگانه سارینا انجام می‌شود.</small>
     <form onSubmit={event=>{event.preventDefault();void saveEntry();}} style={{display:"grid",gap:8}}>
     <input value={title} onChange={event=>setTitle(event.target.value)} placeholder="عنوان یافته، الزام یا تجربه" required maxLength={180} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     <textarea value={details} onChange={event=>setDetails(event.target.value)} placeholder="شرح، اقدام انجام‌شده یا نتیجه بررسی" rows={3} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit",resize:"vertical"}}/>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,170px),1fr))",gap:7}}>
      <select value={entryType} onChange={event=>setEntryType(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}>{Object.entries(entryTypeLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
      <select value={evidenceStatus} onChange={event=>setEvidenceStatus(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}>{Object.entries(evidenceLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
      <select value={responsibleParty} onChange={event=>setResponsibleParty(event.target.value)} style={{padding:8,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"var(--surface,#fff)",color:"inherit"}}>{Object.entries(partyLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
     </div>
     <input value={country} onChange={event=>setCountry(event.target.value)} placeholder="کشور یا بازار مرتبط (اختیاری)" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     <input value={sourceName} onChange={event=>setSourceName(event.target.value)} placeholder="نام مرجع یا عنوان مدرک (اختیاری)" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     <input value={sourceUrl} onChange={event=>setSourceUrl(event.target.value)} placeholder="پیوند منبع یا مدرک https:// (اختیاری)" type="url" style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     <label style={{display:"grid",gap:4,fontSize:12}}>تاریخ بررسی اعلام‌شده منبع (اختیاری)
      <input type="date" value={sourceCheckedAt} onChange={event=>setSourceCheckedAt(event.target.value)} style={{width:"100%",padding:9,borderRadius:8,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit"}}/>
     </label>
     <button type="submit" disabled={saving||!title.trim()} style={{justifySelf:"start",padding:"8px 12px",borderRadius:8,border:"1px solid #6c9b73",background:"#edf7ed",color:"#285b35",font:"inherit",cursor:"pointer"}}>{saving?"در حال ثبت…":"ثبت در دفترچه پرونده"}</button>
    </form>
    {error&&<div className="notice warning" role="alert">{error}</div>}
    <div style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:8,display:"grid",gap:7}}>
     <strong style={{fontSize:13}}>سوابق ثبت‌شده</strong>
     {loadingEntries?<small>در حال دریافت…</small>:entries.length?entries.map(entry=><div key={entry.id} style={{padding:"7px 0",borderBottom:"1px solid var(--border,#e5e7eb)",display:"grid",gap:4}}>
      <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}><strong style={{fontSize:13}}>{entry.title}</strong><span className="admin-status-chip">{evidenceLabels[entry.evidence_status]||entry.evidence_status}</span></div>
      <small style={{color:"var(--muted,#64748b)"}}>{entryTypeLabels[entry.entry_type]||entry.entry_type} · مسئول: {partyLabels[entry.responsible_party]||entry.responsible_party}{entry.country_or_market?" · "+entry.country_or_market:""}</small>
      <small style={{color:"var(--muted,#64748b)"}}>{sourceKindLabels[entry.source_kind]||entry.source_kind} · {reviewStatusLabels[entry.review_status]||entry.review_status}{entry.source_research_section?" · "+(researchSectionLabels[entry.source_research_section]||entry.source_research_section):""}{typeof entry.confidence==="number"?" · اطمینان پژوهش: "+Math.round(entry.confidence*100)+"%":""}</small>
      {entry.details&&<p style={{margin:0,fontSize:13,lineHeight:1.8}}>{entry.details}</p>}
      {entry.source_name&&<small>منبع: {entry.source_name}{entry.source_checked_at?" · بررسی‌شده در: "+new Date(entry.source_checked_at).toLocaleDateString("fa-IR"):""}</small>}
      {entry.source_url&&<a href={entry.source_url} target="_blank" rel="noreferrer" style={{fontSize:12,overflowWrap:"anywhere"}}>مشاهده منبع</a>}
      {entry.source_kind==="market_research"&&entry.outcome?<details><summary style={{cursor:"pointer",fontSize:12}}>جزئیات ساختاریافته پژوهش</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:11,lineHeight:1.7}}>{JSON.stringify(parseResearchOutcome(entry.outcome),null,2)}</pre></details>:null}
      <small style={{color:"var(--muted,#64748b)"}}>{entry.source_kind==="market_research"?"این یافته از پیش‌نویس Manus آمده و هنوز تأیید انسانی نشده است.":"تجربه این مزرعه خصوصی است و تا بررسی جداگانه، به‌عنوان قاعده عمومی استفاده نمی‌شود."}</small>
     </div>):<small style={{color:"var(--muted,#64748b)"}}>هنوز یافته یا تجربه‌ای ثبت نشده است.</small>}
    </div>
   </div>
   <ExportCaseConnections caseId={item.id} productName={item.product_name} destinationMarkets={item.destination_markets||[]} />
  </div>
  </details>
 </article>;
}

function FarmExportCard({farm,crops,offers,cases,userId,experts,onUpdated,onCreateCase,onInviteSpecialist,creatingCase}:{farm:FarmRow;crops:CropRow[];offers:OfferCard[];cases:ExportCaseRow[];userId:string;experts:ExportSpecialist[];onUpdated:()=>void;onCreateCase:(productName:string,variety:string|null)=>void;onInviteSpecialist:(caseId:string,expertId:string,fields:string[])=>Promise<InvitationResult>;creatingCase:boolean}){
 const[interest,setInterest]=useState<boolean|null>(farm.export_interest);
 const[mode,setMode]=useState(farm.export_responsibility_mode||"");
 const[editingInterest,setEditingInterest]=useState(farm.export_interest===null);
 const[editingMode,setEditingMode]=useState(farm.export_interest===true&&!farm.export_responsibility_mode);
 const[saving,setSaving]=useState(false);
 const[error,setError]=useState("");
 useEffect(()=>{
  setInterest(farm.export_interest);
  setMode(farm.export_responsibility_mode||"");
  setEditingInterest(farm.export_interest===null);
  setEditingMode(farm.export_interest===true&&!farm.export_responsibility_mode);
 },[farm.export_interest,farm.export_responsibility_mode]);
 async function saveInterest(next:boolean){
  if(!supabase)return;
  setSaving(true);setError("");
  const patch={export_interest:next,export_responsibility_mode:next?farm.export_responsibility_mode:null,export_responsibility_confirmed_at:next?farm.export_responsibility_confirmed_at:null,updated_at:new Date().toISOString()};
  const result=await db.from("farms").update(patch).eq("id",farm.id).eq("owner_user_id",userId).select("id").maybeSingle();
  setSaving(false);
  if(result.error||!result.data){setError("ثبت پاسخ انجام نشد. لطفاً دوباره تلاش کنید.");return;}
  setInterest(next);setMode(next?(farm.export_responsibility_mode||""):"");setEditingInterest(false);setEditingMode(next&&!farm.export_responsibility_mode);onUpdated();
 }
 async function saveMode(next:string){
  if(!supabase)return;
  setSaving(true);setError("");
  const result=await db.from("farms").update({export_responsibility_mode:next,export_responsibility_confirmed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",farm.id).eq("owner_user_id",userId).select("id").maybeSingle();
  setSaving(false);
  if(result.error||!result.data){setError("ثبت شیوه مسئولیت انجام نشد. لطفاً دوباره تلاش کنید.");return;}
  setMode(next);setEditingMode(false);onUpdated();
 }
 const profileNames=profileCropNames(farm.registration_profile);
 const cropNames=crops.map(c=>[c.crop_label||"محصول ثبت‌شده",c.variety_label].filter(Boolean).join(" · "));
 const visibleCropNames=cropNames.length?cropNames:profileNames;
 return <article className="panel" style={{padding:18,display:"grid",gap:13}}>
  <div style={{display:"flex",alignItems:"center",gap:10}}>
   <span className="round-icon"><Leaf size={19}/></span>
   <div style={{minWidth:0,flex:1}}><strong>{farm.farm_name}</strong><small style={{display:"block",color:"var(--muted,#64748b)"}}>{[farm.farm_province,farm.farm_district].filter(Boolean).join(" · ")||"پرونده مزرعه"}{farm.total_area?" · "+farm.total_area.toLocaleString("fa-IR")+" "+(farm.area_unit||"هکتار"):""}</small></div>
  </div>
  <div style={{display:"grid",gap:6}}>
   <strong style={{fontSize:13}}>محصولات ثبت‌شده در پرونده مزرعه</strong>
   {visibleCropNames.length?<div style={{display:"flex",flexWrap:"wrap",gap:6}}>{visibleCropNames.map((name,i)=><span key={i} className="admin-status-chip">{name}</span>)}</div>:<p style={{margin:0,fontSize:13,color:"var(--muted,#64748b)"}}>هنوز محصولی در پرونده این مزرعه ثبت نشده است؛ با این حال می‌توانید علاقه خود به صادرات را اعلام کنید.</p>}
  </div>
  {offers.length>0&&<div style={{display:"grid",gap:8}}>
   <strong style={{fontSize:13}}>عرضه‌های متصل به بازارگاه</strong>
   {offers.map(offer=><div key={offer.id} style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:10,padding:10,display:"grid",gap:5}}>
    <strong style={{fontSize:13}}>{offer.product.name}</strong>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}><span className="admin-status-chip">{offerLabels[offer.offer_status]||offer.offer_status}</span><span className="admin-status-chip">{availabilityLabels[offer.availability_state]||offer.availability_state}</span></div>
    <small style={{color:"var(--muted,#64748b)"}}>مقدار برنامه‌ریزی‌شده: {offer.expected_quantity===null?"ثبت نشده":offer.expected_quantity.toLocaleString("fa-IR")+" "+offer.unit_label} · زمان آمادگی: {dateLabel(offer.expected_ready_date)}</small>
    <small style={{color:"var(--muted,#64748b)"}}>شواهد کیفیت: {qualityLabels[offer.quality_evidence_status]||"نیازمند بررسی"}</small>
   </div>)}
  </div>}
  {cases.length>0&&<div style={{display:"grid",gap:8}}>
   <strong style={{fontSize:13}}>پرونده‌های صادراتی این مزرعه</strong>
   {cases.map(item=><ExportCaseCard key={item.id} item={item} userId={userId} experts={experts} onUpdated={onUpdated} onInviteSpecialist={onInviteSpecialist}/>)}
  </div>}
  {interest===true&&<div style={{display:"grid",gap:8}}>
   <strong style={{fontSize:13}}>اگر آماده شروع جدی هستید، پرونده صادراتی محصول را ایجاد کنید.</strong>
   <small style={{color:"var(--muted,#64748b)",lineHeight:1.8}}>این پرونده مستقل از فروشگاه و عرضه در بازارگاه است. بازار مقصد و جزئیات بعداً همراه با خودتان تکمیل می‌شود.</small>
   {(crops.length?crops.map(c=>({name:c.crop_label||"محصول ثبت‌شده",variety:c.variety_label})):profileNames.map(name=>({name,variety:null}))).map((product,index)=><button key={index} type="button" disabled={creatingCase} onClick={()=>onCreateCase(product.name,product.variety)} style={{justifySelf:"start",padding:"8px 11px",borderRadius:9,border:"1px solid #6c9b73",background:"#edf7ed",color:"#285b35",font:"inherit",cursor:"pointer"}}>شروع پرونده «{product.name}»{product.variety?" · "+product.variety:""}</button>)}
   {!crops.length&&!profileNames.length&&<small style={{color:"var(--muted,#64748b)"}}>برای شروع، ابتدا محصول را در پرونده مزرعه ثبت کنید.</small>}
  </div>}
  <div style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:12,display:"grid",gap:10}}>
   <div><span className="eyebrow">شروع مسیر صادرات</span><strong style={{display:"block",marginTop:3}}>آیا تمایل دارید محصولات این مزرعه را به بازارهای صادراتی عرضه کنید؟</strong></div>
   {editingInterest||interest===null?<div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <button type="button" disabled={saving} onClick={()=>void saveInterest(true)} style={{padding:"9px 14px",borderRadius:10,border:"1px solid #6c9b73",background:"#edf7ed",color:"#285b35",font:"inherit",cursor:"pointer"}}>بله، علاقه‌مندم</button>
    <button type="button" disabled={saving} onClick={()=>void saveInterest(false)} style={{padding:"9px 14px",borderRadius:10,border:"1px solid var(--border,#dce5dc)",background:"transparent",color:"inherit",font:"inherit",cursor:"pointer"}}>خیر، فعلاً نه</button>
   </div>:interest===false?<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><span style={{fontSize:13,color:"var(--muted,#64748b)"}}>فعلاً مسیر صادرات برای این مزرعه فعال نیست؛ هر زمان بخواهید می‌توانید پاسخ را تغییر دهید.</span><button type="button" onClick={()=>setEditingInterest(true)} style={{border:0,background:"transparent",color:"var(--accent,#2f6d43)",font:"inherit",cursor:"pointer"}}>تغییر پاسخ</button></div>:<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><span style={{fontSize:13,color:"#2d6a42"}}><CheckCircle2 size={15} style={{verticalAlign:"middle",marginLeft:5}}/>علاقه به صادرات ثبت شده است.</span><button type="button" onClick={()=>setEditingInterest(true)} style={{border:0,background:"transparent",color:"var(--accent,#2f6d43)",font:"inherit",cursor:"pointer"}}>تغییر پاسخ</button></div>}
   {interest===true&&<div style={{display:"grid",gap:9}}>
    <strong style={{fontSize:13}}>مسئولیت کنترل کیفیت، پیگیری استانداردها و آماده‌سازی مدارک صادراتی را چه کسی انجام می‌دهد؟</strong>
    {editingMode||!mode?<div style={{display:"grid",gap:7}}>
     {[
      ["farmer_self_managed","خودم توانایی و تخصص لازم را دارم و مسئولیت را می‌پذیرم."],
      ["specialist_support","به همراهی متخصص نیاز دارم."],
      ["shared","بخشی را خودم انجام می‌دهم و برای بقیه کمک متخصص می‌خواهم."],
      ["undecided","هنوز مطمئن نیستم؛ ابتدا راهنمایی می‌خواهم."]
     ].map(([value,label])=><button key={value} type="button" disabled={saving} onClick={()=>void saveMode(value)} style={{textAlign:"right",padding:"10px 12px",borderRadius:10,border:"1px solid var(--border,#dce5dc)",background:mode===value?"#edf7ed":"transparent",color:"inherit",font:"inherit",cursor:"pointer"}}>{label}</button>)}
    </div>:<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
     <span style={{fontSize:13}}>{responsibilityLabels[mode]||"شیوه مسئولیت ثبت شده است."}</span>
     <button type="button" onClick={()=>setEditingMode(true)} style={{border:0,background:"transparent",color:"var(--accent,#2f6d43)",font:"inherit",cursor:"pointer"}}>تغییر مسئولیت</button>
    </div>}
    {mode==="farmer_self_managed"&&<div className="notice" role="note" style={{fontSize:13,lineHeight:1.8}}>مسیر مستقل فعال است. مسئولیت کیفیت، استانداردها و مدارک با خود شما خواهد بود؛ SARINA الزامات و مسیر انجام کار را راهنمایی و هماهنگ می‌کند.</div>}
    {(mode==="specialist_support"||mode==="shared"||mode==="undecided")&&<div style={{display:"grid",gap:7}}>
     <p style={{margin:0,fontSize:13,lineHeight:1.8,color:"var(--muted,#64748b)"}}>می‌توانید در هر زمان از متخصص کمک بگیرید. انتخاب متخصص و پذیرش صریح هر مأموریت جداگانه انجام می‌شود.</p>
     <small style={{color:"var(--muted,#64748b)"}}>دعوت متخصص را از داخل پرونده محصول و با تعیین دقیق اطلاعات قابل اشتراک ارسال کنید.</small>
    </div>}
   </div>}
   {error&&<div className="notice warning" role="alert">{error}</div>}
   {saving&&<small style={{color:"var(--muted,#64748b)"}}>در حال ثبت پاسخ…</small>}
  </div>
 </article>;
}

export default function MarketIntelligenceWorkspace({userId}:{userId:string|null}){
 const[farms,setFarms]=useState<FarmRow[]>([]);
 const[crops,setCrops]=useState<CropRow[]>([]);
 const[offers,setOffers]=useState<OfferCard[]>([]);
 const[exportCases,setExportCases]=useState<ExportCaseRow[]>([]);
 const[marketIntel,setMarketIntel]=useState<MarketIntelRow[]>([]);
 const[exportSpecialists,setExportSpecialists]=useState<ExportSpecialist[]>([]);
 const[exportSpecialistDirectoryAvailable,setExportSpecialistDirectoryAvailable]=useState(true);
 const[creatingCase,setCreatingCase]=useState(false);
 const[loading,setLoading]=useState(true);
 const[error,setError]=useState("");
 const[refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{
  if(!supabase||!userId){setFarms([]);setCrops([]);setOffers([]);setExportCases([]);setMarketIntel([]);setExportSpecialists([]);setExportSpecialistDirectoryAvailable(false);setLoading(false);return;}
  setError("");
  const [intelligenceResult,expertResult]=await Promise.all([
   db.from("sarina_market_intelligence_versions").select("id,product_name,variety,market_scope,destination_markets,summary,findings,sources,recommendations,confidence,evidence_checked_at,valid_until,published_at").eq("status","published").order("published_at",{ascending:false}).limit(8),
   db.from("expert_profiles").select("id,public_name,biography,years_experience,expert_specialties!inner(expertise_categories!inner(category_code,display_name)),expert_availability(availability_status,pause_new_cases,vacation_start,vacation_end)").eq("verification_status","verified").in("profile_visibility",["directory","public"]).in("expert_specialties.expertise_categories.category_code",exportAdvocacyCodes).order("public_name")
  ]);
  setMarketIntel(intelligenceResult.error?[]:(intelligenceResult.data||[]) as MarketIntelRow[]);
  setExportSpecialistDirectoryAvailable(!expertResult.error);
  const eligibleExperts=(expertResult.error?[]:(expertResult.data||[]) as any[]).filter(expert=>{
   const availability=Array.isArray(expert.expert_availability)?expert.expert_availability[0]:expert.expert_availability;
   const now=Date.now();
   return !availability?.pause_new_cases
    && !(availability?.availability_status==="away"&&(!availability.vacation_end||now<=new Date(availability.vacation_end).getTime()))
    && !(availability?.vacation_start&&now>=new Date(availability.vacation_start).getTime()&&(!availability.vacation_end||now<=new Date(availability.vacation_end).getTime()));
  }).map(expert=>({id:expert.id,public_name:expert.public_name,biography:expert.biography,years_experience:expert.years_experience,specialties:(expert.expert_specialties||[]).flatMap((row:any)=>Array.isArray(row.expertise_categories)?row.expertise_categories.map((c:any)=>c.display_name):row.expertise_categories?.display_name?[row.expertise_categories.display_name]:[])})) as ExportSpecialist[];
  setExportSpecialists(eligibleExperts);
  const farmResult=await db.from("farms").select("id,farm_name,total_area,area_unit,farm_province,farm_district,export_interest,export_responsibility_mode,export_responsibility_confirmed_at,registration_profile").eq("owner_user_id",userId).eq("status","active").order("created_at",{ascending:false}).limit(30);
  if(farmResult.error){setError("دریافت پرونده مزارع انجام نشد.");setLoading(false);return;}
  const farmRows=(farmResult.data||[]) as FarmRow[];
  setFarms(farmRows);
  const farmIds=farmRows.map(f=>f.id);
  if(!farmIds.length){setCrops([]);setOffers([]);setExportCases([]);setLoading(false);return;}
  const caseResult=await db.from("sarina_export_cases").select("id,farm_id,product_name,variety,destination_markets,status,responsibility_mode,product_description,target_quantity,target_quantity_unit,harvest_window_start,harvest_window_end,quality_readiness_status,packaging_readiness_status,packaging_notes,certifications,cold_chain_required,buyer_intro_enabled,buyer_intro_approved_at,created_at,updated_at").eq("owner_user_id",userId).in("farm_id",farmIds).order("updated_at",{ascending:false}).limit(100);
  if(caseResult.error){setExportCases([]);setError("دریافت پرونده‌های صادراتی انجام نشد.");}else setExportCases((caseResult.data||[]) as ExportCaseRow[]);
  const cropResult=await db.from("crop_cycles").select("id,farm_id,crop_label,variety_label,crop_role,tree_count,yield_quantity,yield_unit,yield_period,expected_harvest_date,status").in("farm_id",farmIds).order("created_at",{ascending:false}).limit(150);
  if(cropResult.error){setError("دریافت محصولات پرونده مزرعه کامل نشد.");setLoading(false);return;}
  setCrops((cropResult.data||[]) as CropRow[]);
  const sellerResult=await db.from("marketplace_sellers").select("id").eq("owner_user_id",userId).eq("seller_type","farmer").eq("is_produce_market_profile",true).limit(1).maybeSingle();
  if(sellerResult.error){setOffers([]);setLoading(false);return;}
  if(!sellerResult.data){setOffers([]);setLoading(false);return;}
  const offerResult=await db.from("marketplace_produce_offers").select("id,farm_id,product_id,offer_status,availability_state,expected_quantity,reserved_quantity,unit_label,expected_ready_date,quality_evidence_status,farmer_approved_at").eq("seller_id",sellerResult.data.id).in("farm_id",farmIds).order("created_at",{ascending:false}).limit(100);
  if(offerResult.error){setOffers([]);setLoading(false);return;}
  const offerRows=(offerResult.data||[]) as OfferRow[];
  const productIds=[...new Set(offerRows.map(o=>o.product_id))];
  if(!productIds.length){setOffers([]);setLoading(false);return;}
  const productResult=await db.from("marketplace_products").select("id,name,description,status,origin_country,origin_region,image_urls").in("id",productIds);
  if(productResult.error){setOffers([]);setLoading(false);return;}
  const productMap=new Map<string,ProductRow>((productResult.data||[]).map((p:ProductRow)=>[p.id,p] as [string,ProductRow]));
  setOffers(offerRows.flatMap(offer=>{const product=productMap.get(offer.product_id);return product?[{...offer,product}]:[];}));
  setLoading(false);
 },[userId]);
 useEffect(()=>{void load();},[load]);
 async function createExportCase(farm:FarmRow,productName:string,variety:string|null){
  if(!supabase||!userId||creatingCase)return;
  setCreatingCase(true);setError("");
  const result=await db.from("sarina_export_cases").insert({farm_id:farm.id,owner_user_id:userId,product_name:productName,variety,responsibility_mode:farm.export_responsibility_mode||"undecided"}).select("id").maybeSingle();
  setCreatingCase(false);
  if(result.error||!result.data){setError("ایجاد پرونده صادراتی انجام نشد؛ لطفاً دوباره تلاش کنید.");return;}
  await load();
 }
 async function inviteExportSpecialist(caseId:string,expertId:string,fields:string[]):Promise<InvitationResult>{
  if(!supabase||!userId)return {ok:false,message:"ورود به حساب کاربری لازم است."};
  const {data,error}=await db.rpc("create_export_specialist_invitation",{p_case_id:caseId,p_expert_profile_id:expertId,p_share_fields:fields});
  if(error)return {ok:false,message:error.message.includes("Selected expert")?"متخصص انتخاب‌شده شرایط پذیرش این مأموریت را ندارد یا ظرفیت او تکمیل شده است.":"ارسال دعوت انجام نشد؛ وضعیت پرونده و دسترسی متخصص را بررسی کنید."};
  return data?{ok:true,message:"دعوت همکاری برای متخصص ارسال شد؛ پرونده تا زمان پذیرش او خصوصی می‌ماند."}:{ok:false,message:"پاسخ معتبری از سامانه دریافت نشد."};
 }
 async function refresh(){setRefreshing(true);setLoading(true);await load();setRefreshing(false);}
 return <section dir="rtl" style={{display:"grid",gap:18}}>
  <header className="page-heading">
   <span className="eyebrow">SARINA · EXPORT INTELLIGENCE</span>
   <h1>هوشمندی صادرات</h1>
   <p>مسیر صادرات هر مزرعه مستقل از بازارگاه و داشتن متخصص آغاز می‌شود؛ شما مسئولیت را انتخاب می‌کنید و سارینا مسیر را هماهنگ می‌کند.</p>
  </header>
  <article className="panel" style={{padding:20,display:"grid",gap:10,background:"linear-gradient(135deg,#f0f8ef 0%,#fbf8ee 100%)",border:"1px solid #dcebd9"}}>
   <div style={{display:"flex",alignItems:"center",gap:9,color:"#2d6a42",fontWeight:700}}><Globe2 size={21}/> همراه شما در مسیر بازارهای داخلی و جهانی</div>
   <h2 style={{fontSize:22,margin:0,color:"#244d35"}}>برای شروع صادرات، داشتن متخصص الزامی نیست.</h2>
   <p style={{lineHeight:1.9,margin:0,color:"#45624d"}}>اگر دانش و توانایی لازم را دارید، می‌توانید کنترل کیفیت، پیگیری استانداردها و آماده‌سازی مدارک را خودتان انجام دهید. اگر به همراهی نیاز داشتید، متخصص به‌صورت اختیاری وارد پرونده می‌شود. Manus فقط پس از ثبت مأموریت پژوهشی بازار را بررسی می‌کند و SARINA نتیجه را ساده‌سازی می‌کند.</p>
   <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
    {["پرونده مستقل برای هر مزرعه","مسئولیت به انتخاب کشاورز","متخصص به‌صورت اختیاری","تحقیق بازار با مأموریت مشخص"].map(item=><span key={item} style={{padding:"6px 10px",borderRadius:18,background:"#ffffffc9",color:"#356447",fontSize:12}}>{item}</span>)}
   </div>
  </article>
  <section className="panel" style={{padding:18,display:"grid",gap:11}}>
   <div><span className="eyebrow">فرصت‌های بررسی‌شده بازار</span><h2 style={{margin:"4px 0"}}>چه فرصت‌هایی برای محصولات شما دیده شده است؟</h2></div>
   {marketIntel.length?marketIntel.map(item=><article key={item.id} style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:10,display:"grid",gap:5}}>
    <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}><strong>{item.product_name}{item.variety?" · "+item.variety:""}</strong><span className="admin-status-chip">بررسی و منتشرشده</span></div>
    <small style={{color:"var(--muted,#64748b)"}}>{item.market_scope}{item.destination_markets?.length?" · "+item.destination_markets.join("، "):""}</small>
    <p style={{margin:0,lineHeight:1.8,fontSize:13}}>{item.summary}</p>
    <small style={{color:"var(--muted,#64748b)"}}>اعتبار بررسی تا {dateLabel(item.valid_until)} · {Array.isArray(item.sources)?item.sources.length:0} منبع ثبت‌شده</small>
   </article>):<p style={{margin:0,lineHeight:1.8,color:"var(--muted,#64748b)"}}>هنوز گزارش بازارِ بررسی‌شده و منتشرشده‌ای برای نمایش عمومی آماده نیست. سارینا فرصت احتمالی را بدون سند و منبع به‌عنوان واقعیت معرفی نمی‌کند.</p>}
   <small style={{lineHeight:1.8,color:"var(--muted,#64748b)"}}>این اطلاعات برای آگاهی و ایجاد انگیزه است؛ فرصت احتمالی بازار به معنی خریدار قطعی، سفارش یا تضمین صادرات نیست.</small>
  </section>
  <section style={{display:"grid",gap:12}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
    <div><span className="eyebrow">پرونده‌های کشاورزی</span><h2 style={{margin:"4px 0"}}>مزارع شما و مسیر صادرات آن‌ها</h2></div>
    <button className="admin-refresh" type="button" onClick={()=>void refresh()} disabled={loading||refreshing}><RefreshCw size={15}/> تازه‌سازی</button>
   </div>
   {error&&<div className="notice warning" role="alert">{error}</div>}
   {loading?<div className="empty-state">در حال دریافت پرونده مزارع شما...</div>:farms.length===0?<div className="empty-state"><Package size={30}/><strong>هنوز مزرعه فعالی در پرونده شما ثبت نشده است</strong><p>پس از ثبت مزرعه، می‌توانید بدون نیاز به ثبت محصول در بازارگاه، علاقه خود به صادرات را اعلام کنید.</p></div>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,310px),1fr))",gap:12}}>
    {farms.map(farm=><FarmExportCard key={farm.id} farm={farm} crops={crops.filter(c=>c.farm_id===farm.id)} offers={offers.filter(o=>o.farm_id===farm.id)} cases={exportCases.filter(c=>c.farm_id===farm.id)} userId={userId||""} experts={exportSpecialists} onUpdated={()=>void load()} onCreateCase={(name,variety)=>void createExportCase(farm,name,variety)} onInviteSpecialist={inviteExportSpecialist} creatingCase={creatingCase}/>)}
   </div>}
  </section>
  <section className="panel" style={{padding:18,display:"grid",gap:10}}>
   <div style={{display:"flex",alignItems:"center",gap:9}}><ShieldCheck size={20} color="#64804f"/><div><span className="eyebrow">تقسیم مسئولیت</span><h2 style={{margin:"3px 0"}}>متخصص همراه اختیاری است</h2></div></div>
   <p style={{lineHeight:1.9,margin:0}}>در مسیر مستقل، کشاورز مسئول کنترل کیفیت، استانداردها و مدارک است و SARINA راهنمایی و هماهنگی می‌کند. در مسیر همراهی، متخصص فقط پس از انتخاب و پذیرش صریح مأموریت مسئولیت می‌گیرد. هیچ پرونده‌ای صرفاً به دلیل نداشتن متخصص متوقف نمی‌شود.</p>
   {!exportSpecialistDirectoryAvailable?<div className="notice warning" role="note">دریافت فهرست متخصصان در حال حاضر ممکن نشد. پرونده شما محفوظ است و می‌توانید اطلاعات محصول را تکمیل کنید؛ دعوت متخصص پس از دسترسی به فهرست انجام می‌شود.</div>:exportSpecialists.length===0?<div className="notice" role="note">در حال حاضر متخصص تأییدشده با تخصص‌های مرتبط «حامی تخصصی محصول و آمادگی صادرات» در فهرست وجود ندارد. پرونده شما بدون متخصص هم قابل تکمیل است؛ به‌محض ثبت و تأیید این تخصص برای یک متخصص، امکان دعوت با رضایت و محدوده اطلاعات انتخابی شما فعال می‌شود.</div>:<div className="notice" role="note">{exportSpecialists.length.toLocaleString("fa-IR")} متخصص تأییدشده با تخصص مرتبط و امکان دریافت پرونده در فهرست دیده می‌شود. واگذاری هر پرونده فقط با انتخاب و رضایت شما انجام خواهد شد.</div>}
  </section>
  <details className="panel" style={{padding:16}}>
   <summary style={{cursor:"pointer",fontWeight:700}}>گزارش‌های پژوهشی و جزئیات تخصصی Manus</summary>
   <p style={{lineHeight:1.8,color:"var(--muted,#64748b)"}}>گزارش کامل، منابع، یافته‌ها و بررسی ساختاری SARINA در این بخش قرار دارد؛ متن تخصصی برای مراجعه و بررسی حفظ می‌شود و جایگزین توضیح ساده مراحل کار نیست.</p>
   <ManusReportInbox/>
  </details>
  <div className="notice" role="note" style={{lineHeight:1.9}}>
   <strong>اصل اعتماد:</strong> فرصت بازار با خریدار قطعی یکی نیست. قیمت خرده‌فروشی، آمار تجارت کلی و برآوردها از پیشنهاد خرید یا قیمت صادراتی جدا می‌مانند. الزامات قانونی فقط با منبع رسمی، تاریخ و انطباق محصول و کشور مبدأ/مقصد قابل تأیید هستند. پیش‌نویس Manus تا بررسی انسانی، توصیه تأییدشده محسوب نمی‌شود.
  </div>
 </section>;
}
