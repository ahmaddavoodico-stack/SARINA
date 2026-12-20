import {useEffect,useMemo,useState} from "react";
import {ArrowLeft,CheckCircle2,MapPin,Star,UserRound,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Expert={
 id:string;public_name:string;biography:string|null;avatar_path:string|null;years_experience:number|null;
 can_visit_farm:boolean;support_domains:string[];specialties:Array<{category_code:string;display_name:string}>;
 availability?:{availability_status:string;pause_new_cases:boolean};
 average_rating:number|null;review_count:number;
};
type Props={sarinaUserId:string;farmId?:string|null;specialistNeeds?:string[]};
const db=supabase as any;
const supportLabels:Record<string,string>={sales_marketing:"فروش و بازاریابی محصول",product_standards:"استاندارد، درجه‌بندی و بسته‌بندی",farm_management:"مدیریت مزرعه"};
const categoryAliases:Array<[RegExp,string]>=[
 [/تغذیه|کود|nutrition/i,"plant_nutrition"],[/آفت|بیماری|گیاه.?پزشک|protection/i,"plant_protection"],
 [/خاک|آب|شوری|soil|water/i,"soil_water"],[/فروش|بازار|بازاریابی|sales/i,"agri_economics"],
 [/استاندارد|درجه.?بندی|بسته.?بندی|standard|grade/i,"product_standards"],[/نخل|خرما|date/i,"date_palm"],
];
const requestTypeForCategory=(code?:string)=>({plant_nutrition:"nutrition",plant_protection:"pest_disease",soil_water:"soil_water",irrigation:"irrigation",agri_economics:"business",product_standards:"business",sales_marketing:"business",date_palm:"crop_diagnosis",horticulture:"crop_diagnosis",field_crops:"crop_diagnosis",greenhouse:"crop_diagnosis"} as Record<string,string>)[code||""]||"general";
const friendlyStatus=(value:string)=>value==="submitted"?"درخواست ارسال شده و منتظر پاسخ متخصص است":value==="accepted"?"متخصص درخواست مطالعه را پذیرفته است":value==="in_progress"?"مطالعه مزرعه در حال انجام است":value==="completed"?"مطالعه مزرعه تکمیل شده است":"درخواست در حال پیگیری است";
export default function FarmerSpecialistRecommendationPanel({sarinaUserId,farmId,specialistNeeds=[]}:Props){
 const[experts,setExperts]=useState<Expert[]>([]),[selectedFarmId,setSelectedFarmId]=useState(farmId||"");
 const[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const[request,setRequest]=useState<{id:string;status:string}|null>(null),[notice,setNotice]=useState("");
 const neededCategories=useMemo(()=>specialistNeeds.flatMap(value=>categoryAliases.filter(([pattern])=>pattern.test(value)).map(([,code])=>code)),[specialistNeeds]);
 useEffect(()=>{let active=true;async function load(){
  if(!supabase||!sarinaUserId){setLoading(false);return;}setLoading(true);setError("");
  try{
   let resolvedFarmId=farmId||"";
   if(!resolvedFarmId){const {data,error}=await db.from("farms").select("id").eq("owner_user_id",sarinaUserId).eq("status","active").order("created_at",{ascending:false}).limit(1).maybeSingle();if(error)throw error;resolvedFarmId=data?.id||"";}
   if(!active)return;setSelectedFarmId(resolvedFarmId);
   if(!resolvedFarmId){if(active)setExperts([]);return;}
   const [{data:fields,error:fieldsError},{data:cycles,error:cyclesError}]=await Promise.all([
    db.from("farm_fields").select("id,boundary,boundary_confirmed_at").eq("farm_id",resolvedFarmId).limit(500),
    db.from("crop_cycles").select("id").eq("farm_id",resolvedFarmId).in("status",["active","planned"]).limit(1)
   ]);
   if(fieldsError)throw fieldsError;if(cyclesError)throw cyclesError;
   const hasConfirmedBoundary=(fields||[]).some((field:any)=>Boolean(field.boundary)&&Boolean(field.boundary_confirmed_at));
   if(!hasConfirmedBoundary||!(cycles||[]).length){if(active)setExperts([]);return;}
   {
    const {data:existing,error:existingError}=await db.from("expert_requests").select("id,status,created_at").eq("requester_user_id",sarinaUserId).eq("farm_id",resolvedFarmId).eq("referral_source","sarina_suggested").in("status",["submitted","accepted","in_progress"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(existingError)throw existingError;if(existing)setRequest({id:existing.id,status:existing.status});
   }
   const {data:profiles,error:profileError}=await db.from("expert_profiles").select("id,public_name,biography,avatar_path,years_experience,can_visit_farm,support_domains").eq("verification_status","verified").in("profile_visibility",["directory","public"]).order("public_name").limit(100);
   if(profileError)throw profileError;
   const ids=(profiles||[]).map((x:any)=>x.id);
   if(!ids.length){if(active)setExperts([]);return;}
   const [specialtyResult,availabilityResult,ratingResult]=await Promise.all([
    db.from("expert_specialties").select("expert_profile_id,expertise_categories(category_code,display_name)").in("expert_profile_id",ids),
    db.from("expert_availability").select("expert_profile_id,availability_status,pause_new_cases").in("expert_profile_id",ids),
    db.from("expert_public_rating_summary").select("expert_profile_id,average_rating,review_count").in("expert_profile_id",ids),
   ]);
   if(specialtyResult.error)throw specialtyResult.error;
   const specialtyMap=new Map<string,Array<{category_code:string;display_name:string}>>();
   for(const row of specialtyResult.data||[]){const category=Array.isArray(row.expertise_categories)?row.expertise_categories[0]:row.expertise_categories;if(category?.category_code){const list=specialtyMap.get(row.expert_profile_id)||[];list.push({category_code:category.category_code,display_name:category.display_name});specialtyMap.set(row.expert_profile_id,list);}}
   const availabilityMap=new Map<string,any>((availabilityResult.data||[]).map((x:any)=>[x.expert_profile_id,x] as [string,any]));
   const ratingMap=new Map<string,any>((ratingResult.data||[]).map((x:any)=>[x.expert_profile_id,x] as [string,any]));
   const rows=(profiles||[]).map((p:any)=>{const rating=ratingMap.get(p.id) as any;return {...p,specialties:specialtyMap.get(p.id)||[],availability:availabilityMap.get(p.id),average_rating:rating?Number(rating.average_rating):null,review_count:rating?Number(rating.review_count):0};}).filter((x:Expert)=>x.specialties.length>0||x.support_domains.length>0);
   rows.sort((a:Expert,b:Expert)=>{
    const score=(x:Expert)=>{const specialty=x.specialties.some(s=>neededCategories.includes(s.category_code))?100:0;const extra=x.support_domains.filter(d=>specialistNeeds.some(n=>categoryAliases.some(([pattern,code])=>pattern.test(n)&&((code==="agri_economics"&&d==="sales_marketing")||(code==="product_standards"&&d==="product_standards"))))).length*25;const available=x.availability?.availability_status==="available"&&!x.availability?.pause_new_cases?10:0;return specialty+extra+available+(x.average_rating||0)*2+Math.min(x.years_experience||0,20);};
    return score(b)-score(a);
   });
   if(active)setExperts(rows);
  }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت پیشنهاد متخصص انجام نشد.");}
  finally{if(active)setLoading(false);}
 }void load();return()=>{active=false;};},[sarinaUserId,farmId,neededCategories.join("|"),specialistNeeds.join("|")]);
 const matchesNeed=(x:Expert)=>x.specialties.some(s=>neededCategories.includes(s.category_code))||(neededCategories.includes("agri_economics")&&x.support_domains.includes("sales_marketing"))||(neededCategories.includes("product_standards")&&x.support_domains.includes("product_standards"));
 const recommended=neededCategories.length>0?experts.find(x=>x.availability?.availability_status==="available"&&!x.availability.pause_new_cases&&matchesNeed(x)):undefined;
 async function confirmStudy(){
  if(!supabase||!recommended||!selectedFarmId||busy||request)return;
  setBusy(true);setError("");setNotice("");
  let requestId:string|null=null,assignmentCreated=false;
  try{
   const matched=recommended.specialties.find(s=>neededCategories.includes(s.category_code))||recommended.specialties[0];
   const domains=specialistNeeds.length?specialistNeeds.join("، "):"بررسی عمومی مزرعه و بهبود بهره‌وری";
   const subject="درخواست مطالعه مزرعه با پیشنهاد سارینا";
   const problem="کشاورز با آگاهی از شرایط همکاری کم‌هزینه و بدون فشار مالی، درخواست مطالعه اولیه مزرعه را تأیید کرده است. حوزه‌های موردنیاز اعلام‌شده: "+domains+". هدف: بررسی پرونده مزرعه و ارائه جمع‌بندی تخصصی اولیه؛ هرگونه همکاری مستمر، هزینه و قرارداد نیازمند پیشنهاد جداگانه و تأیید کشاورز است.";
   const {data:req,error:reqError}=await db.from("expert_requests").insert({
    requester_user_id:sarinaUserId,farm_id:selectedFarmId,assigned_expert_profile_id:recommended.id,
    referral_source:"sarina_suggested",
    referral_context:{version:2,selection_mode:"sarina_suggested",request_category:matched?.category_code||"general",specialist_needs:specialistNeeds,ranking:"specialty_availability_experience_and_verified_reviews"},
    subject,problem_description:problem,request_type:requestTypeForCategory(matched?.category_code),priority:"normal",status:"submitted",
    preferred_language:document.documentElement.lang||"fa",requested_mode:"in_app_message",consent_at:new Date().toISOString(),
    consent_scope:{farm_context:true,farm_map_preview:true,farm_profile_basics:true,problem_description:true,expert_consultation:true,attachments:false},
    consented_context_snapshot:{source:"sarina_chat_recommendation",purpose:"farm_study",purpose_label:"درخواست مطالعه مزرعه",specialist_needs:specialistNeeds,captured_at:new Date().toISOString()}
   }).select("id").single();
   if(reqError)throw reqError;requestId=req.id;
   const {error:assignmentError}=await db.from("expert_request_assignments").insert({request_id:req.id,expert_profile_id:recommended.id,assignment_status:"offered"});
   if(assignmentError)throw assignmentError;assignmentCreated=true;
   const {error:consultationError}=await db.from("expert_consultations").insert({request_id:req.id,consultation_mode:"in_app_message",status:"scheduled"});
   if(consultationError)throw consultationError;
   setRequest({id:req.id,status:"submitted"});setNotice("درخواست مطالعه برای متخصص ارسال شد. پرونده فقط پس از پذیرش متخصص در اختیار او قرار می‌گیرد.");
  }catch(e){if(requestId)setRequest({id:requestId,status:assignmentCreated?"submitted":"needs_information"});setError(requestId?(assignmentCreated?"درخواست ثبت شده اما ایجاد کانال گفت‌وگو کامل نشد؛ برای جلوگیری از ارجاع تکراری، پرونده نیازمند بررسی است.":"درخواست اولیه ثبت شد اما ارجاع متخصص کامل نشد؛ پرونده نیازمند بررسی است."):(e instanceof Error?e.message:"ارسال درخواست مطالعه انجام نشد."));}
  finally{setBusy(false);}
 }
 return <section className="sarina-specialist-recommendation" dir="rtl" style={{margin:"12px 0",padding:14,border:"1px solid #dce8d9",borderRadius:16,background:"#fbfdf9",color:"#294a34"}}>
  <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:10}}><ShieldCheck size={17}/><strong style={{fontSize:13}}>پیشنهاد متخصص همراه مزرعه</strong></div>
  {loading?<p style={{fontSize:12,color:"#718174"}}>در حال بررسی متخصصان تأییدشده و حوزه‌های موردنیاز...</p>:error&&!recommended?<p role="alert" style={{fontSize:12,color:"#a33"}}>{error}</p>:!recommended?<p style={{fontSize:12,color:"#718174"}}>در حال حاضر متخصص تأییدشده‌ای که بتواند پرونده جدید بپذیرد و با این حوزه‌ها تناسب داشته باشد در دسترس نیست. سارینا این نیاز را نگه می‌دارد و بدون پیشنهاد مناسب، ارجاعی انجام نمی‌دهد.</p>:<>
   <article style={{display:"flex",alignItems:"flex-start",gap:12}}>
    <div style={{width:68,height:68,flex:"0 0 68px",overflow:"hidden",borderRadius:15,background:"#edf4eb",display:"grid",placeItems:"center"}}>{recommended.avatar_path&&supabase?<img src={supabase.storage.from("expert-avatars").getPublicUrl(recommended.avatar_path).data.publicUrl} alt={recommended.public_name} style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<UserRound size={28}/>}</div>
    <div style={{minWidth:0,flex:1}}>
     <b style={{display:"block",fontSize:14}}>{recommended.public_name}</b>
     <div style={{fontSize:12,color:"#58735c",marginTop:3}}>{recommended.specialties.find(s=>neededCategories.includes(s.category_code))?.display_name.split("|")[0].trim()||recommended.specialties[0]?.display_name.split("|")[0].trim()||(recommended.support_domains.includes("product_standards")?"کارشناس استاندارد و درجه‌بندی محصول":recommended.support_domains.includes("sales_marketing")?"همکار فروش و بازاریابی محصولات کشاورزی":"کارشناس کشاورزی")}</div>
     <div style={{display:"flex",gap:12,flexWrap:"wrap",fontSize:11,color:"#68776b",marginTop:7}}>
      <span>{recommended.years_experience==null?"سابقه ثبت نشده":recommended.years_experience.toLocaleString("fa-IR")+" سال سابقه"}</span>
      <span style={{display:"inline-flex",alignItems:"center",gap:3}}><Star size={12}/>{recommended.average_rating===null?"هنوز امتیازی ثبت نشده":recommended.average_rating.toLocaleString("fa-IR")+" از ۵ · "+recommended.review_count.toLocaleString("fa-IR")+" ارزیابی"}</span>
     </div>
    </div>
   </article>
   <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:11,fontSize:11}}><span style={{padding:"5px 8px",borderRadius:20,background:"#f0f6ee"}}>{recommended.availability?.availability_status==="available"?"پذیرش پرونده جدید": "وضعیت پذیرش جدید اعلام نشده"}</span>
    <span style={{display:"inline-flex",alignItems:"center",gap:4,padding:"5px 8px",borderRadius:20,background:"#f0f6ee"}}>{recommended.can_visit_farm?<><MapPin size={12}/> امکان بازدید حضوری دارد</>:"بازدید حضوری در پروفایل اعلام نشده"}</span>
    {recommended.support_domains.map(domain=><span key={domain} style={{padding:"5px 8px",borderRadius:20,background:"#f0f6ee"}}>{supportLabels[domain]||domain}</span>)}
   </div>
   {request?<div style={{marginTop:12,padding:10,borderRadius:10,background:"#eef6eb",fontSize:12}}><CheckCircle2 size={15} style={{verticalAlign:"middle",marginLeft:5}}/>{friendlyStatus(request.status)} · کد پیگیری {request.id.slice(0,8)}</div>:<button type="button" onClick={()=>void confirmStudy()} disabled={busy||loading||!selectedFarmId} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,width:"100%",marginTop:13,padding:"11px 14px",border:0,borderRadius:11,background:"#347447",color:"#fff",font:"inherit",fontWeight:750,cursor:"pointer",opacity:busy||!selectedFarmId?0.65:1}}>{busy?"در حال ارسال درخواست...":"تأیید می‌کنم؛ درخواست مطالعه مزرعه ارسال شود"} <ArrowLeft size={16}/></button>}
  </>}
  {notice&&<p role="status" style={{fontSize:12,color:"#39734a",margin:"8px 0 0"}}>{notice}</p>}
  {error&&recommended&&<p role="alert" style={{fontSize:12,color:"#a33",margin:"8px 0 0"}}>{error}</p>}
  <p style={{fontSize:10,lineHeight:1.8,color:"#718174",margin:"10px 0 0"}}>با تأیید شما، فقط درخواست مطالعه و دامنه اطلاعات مجاز ارسال می‌شود. متخصص ابتدا باید درخواست را بپذیرد؛ قرارداد، هزینه و همکاری مستمر فقط پس از بررسی و تأیید جداگانه شما مطرح می‌شود.</p>
 </section>;
}
