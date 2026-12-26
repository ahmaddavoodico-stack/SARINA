import {useEffect,useRef,useState} from "react";
import type {FormEvent} from "react";
import {ArrowUp,BookOpen,Building2,ChevronDown,ChevronLeft,CircleHelp,ClipboardList,ImagePlus,Leaf,MessageCircle,PlayCircle,ShoppingBag,Sparkles,Store,UserRound,X,PanelRightClose,PanelRightOpen} from "lucide-react";
import {supabase} from "./lib/supabase";
import {loadChatAudio,moveChatAudio,pruneChatAudio,saveChatAudio} from "./lib/sarina-chat-audio";
import SarinaCharacter from "./components/SarinaCharacter";
import PwaInstall from "./PwaInstall";
import VoiceMessageControls from "./components/VoiceMessageControls";
import FarmerSpecialistChatInbox from "./components/FarmerSpecialistChatInbox";
import FarmerExternalCommunicationInbox from "./components/FarmerExternalCommunicationInbox";
import FarmerSpecialistRecommendationPanel from "./components/FarmerSpecialistRecommendationPanel";
import "./components/sarina-communication-center.css";

type ChatMessage={id:string|number;role:"farmer"|"sarina";text:string;internalText?:string;audioUrl?:string;audioUrls?:string[];imageUrl?:string;created_at?:string;order?:{orderId:string;orderNumber:string;productName:string;quantity:number;unitLabel:string;totalAmount:number;currency:string;buyerName:string;buyerCity:string;buyerContactMethod:string;buyerContactPhone:string;buyerContactEmail:string;deliveryAddress:string;status:string}};
type SarinaAnswerPart={kind:"heading"|"paragraph";text:string};
function renderSarinaAnswer(value:string){
 const lines=value.split(/\r?\n/),parts:SarinaAnswerPart[]=[],paragraph:string[]=[];
 const flush=()=>{if(paragraph.length){parts.push({kind:"paragraph",text:paragraph.join("\n")});paragraph.length=0;}};
 for(const raw of lines){
  const line=raw.trim();
  const markdownHeading=line.match(/^#{1,3}\s+(.+)$/);
  const boldHeading=line.match(/^\*\*(.{2,100})\*\*[:：]?$/);
  const semanticHeading=line.match(/^(بخش\s+[۰-۹0-9]+\s*[:：.)-]?\s*.+|قدم\s+بعدی\s*[:：]?|گام\s+بعدی\s*[:：]?|Next\s+step\s*[:：]?|Step\s+[0-9]+\s*[:：].+)$/i);
  const heading=markdownHeading?.[1]||boldHeading?.[1]||semanticHeading?.[1];
  if(heading){flush();parts.push({kind:"heading",text:heading.replace(/\*\*/g,"").trim()});}
  else if(!line){flush();}
  else paragraph.push(raw);
 }
 flush();
 if(!parts.some(part=>part.kind==="heading"))return value;
 return <div className="sarina-answer-sections">{parts.map((part,index)=>part.kind==="heading"
  ?<h4 className="sarina-answer-section-title" key={"h-"+index}>{part.text}</h4>
  :<p className="sarina-answer-section-text" key={"p-"+index}>{part.text}</p>)}</div>;
}

type PendingChatImage={dataUrl:string;previewUrl:string;name:string};
async function prepareChatImage(file:File):Promise<string>{
 if(!file.type.startsWith("image/"))throw new Error("فرمت فایل تصویری نیست.");
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const context=canvas.getContext("2d");if(!context)throw new Error("آماده‌سازی تصویر ممکن نشد.");
 context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 let blob:Blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("فشرده‌سازی تصویر ناموفق بود.")),"image/jpeg",0.76));
 if(blob.size>1_250_000)blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("فشرده‌سازی تصویر ناموفق بود.")),"image/jpeg",0.58));
 if(blob.size>1_250_000)throw new Error("حجم تصویر هنوز زیاد است؛ لطفاً عکس کوچک‌تری انتخاب کن.");
 return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("خواندن تصویر ناموفق بود."));reader.onerror=()=>reject(new Error("خواندن تصویر ناموفق بود."));reader.readAsDataURL(blob);});
}
type FarmRegistrationState={status:string;farm_id?:string|null;draft:Record<string,any>;extracted_fields?:string[];missing_fields?:string[];confidence?:number|null;updated_at?:string}|null;

function buildFarmerReturnGreeting(idleMs:number,timeZone:string|null|undefined,language:"fa"|"ar"|"az"|"en"):string|null{
 if(!Number.isFinite(idleMs)||idleMs<=0)return null;
 let hour:number|null=null;
 try{
  if(timeZone)hour=Number(new Intl.DateTimeFormat("en-US",{timeZone,hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).find(part=>part.type==="hour")?.value);
 }catch{/* Fall back to a neutral greeting when the device timezone is unavailable. */}
 const recent=idleMs<=4*60*60*1000;
 if(language==="ar"){
  if(recent)return "أهلاً بعودتك! إذا كان لديك وقت، هل نكمل من حيث توقفنا؟";
  const greeting=hour===null||!Number.isInteger(hour)?"أهلاً بعودتك!":hour>=5&&hour<12?"صباح الخير، أتمنى لك يوماً طيباً.":hour>=12&&hour<17?"طاب يومك، أتمنى أن يكون يومك جيداً.":hour>=17&&hour<21?"مساء الخير، أتمنى أن يكون يومك قد سار جيداً.":"ليلة هادئة، أتمنى أن يكون يومك قد سار جيداً.";
  return greeting+" عندما تكون مستعداً، نكمل من حيث توقفنا.";
 }
 if(language==="az"){
  if(recent)return "Yenidən xoş gəldin! Vaxtın varsa, qaldığımız yerdən davam edək?";
  const greeting=hour===null||!Number.isInteger(hour)?"Yenidən xoş gəldin!":hour>=5&&hour<12?"Sabahın xeyir! Gözəl gün arzulayıram.":hour>=12&&hour<17?"Günortan xeyir! Ümid edirəm günün yaxşı keçir.":hour>=17&&hour<21?"Axşamın xeyir! Ümid edirəm günün yaxşı keçib.":"Gecən xeyrə! Ümid edirəm günün yaxşı keçib.";
  return greeting+" Hazır olanda qaldığımız yerdən davam edərik.";
 }
 if(language==="en"){
  if(recent)return "Welcome back! If you have time, shall we continue where we left off?";
  const greeting=hour===null||!Number.isInteger(hour)?"Welcome back!":hour>=5&&hour<12?"Good morning. I hope you have a good day ahead.":hour>=12&&hour<17?"Good afternoon. I hope your day is going well.":hour>=17&&hour<21?"Good evening. I hope your day has gone well.":"Good night. I hope you had a good day.";
  return greeting+" Whenever you're ready, we can continue from where we paused.";
 }
 if(recent)return "خوش برگشتی! اگر فرصت داری، ادامه بررسی مزرعه‌ات رو پیش ببریم؟";
 const greeting=hour===null||!Number.isInteger(hour)?"سلام، خوش برگشتی!":hour>=5&&hour<12?"صبح بخیر! امیدوارم روز خوبی در پیش داشته باشی.":hour>=12&&hour<17?"ظهر بخیر! امیدوارم روز خوبی داشته باشی.":hour>=17&&hour<21?"عصر بخیر! امیدوارم روز خوبی رو پشت سر گذاشته باشی.":"شب بخیر! امیدوارم روز خوبی رو پشت سر گذاشته باشی.";
 return greeting+" هر وقت آماده بودی، از همون‌جایی که با هم متوقف شدیم ادامه می‌دیم.";
}
function buildFarmAssetPlacementIntents(registration:any, farmerTranscript:string){
 const transcript=String(farmerTranscript||"").toLowerCase();
 if(!transcript.trim())return [];
 const draft=registration?.draft&&typeof registration.draft==="object"?registration.draft:{};
 const infrastructure=Array.isArray(draft.infrastructure)?draft.infrastructure:[];
 const waterStructures=Array.isArray(draft.water_structures)?draft.water_structures:[];
 const allActive=/همگی\s+فعال|همه\s+فعال|همگی\s+در\s+حال\s+استفاده/.test(transcript);
 const hasMud=/استخر\s*خاکی|خاکی/.test(transcript);
 const hasConcrete=/استخر\s*بتنی|بتنی/.test(transcript);
 const hasFish=/پرورش\s*ماهی|تولید\s*ماهی|ماهی/.test(transcript);
 const normalizedWater=waterStructures.filter((item:any)=>{
  if(!item||typeof item!=="object")return false;
  const descriptor=[item.name,item.type,item.use].filter(Boolean).join(" ").toLowerCase();
  if(/خاکی|mud|earth/.test(descriptor)&&!hasMud)return false;
  if(/بتنی|concrete|cement/.test(descriptor)&&!hasConcrete)return false;
  return hasMud||hasConcrete||hasFish;
 }).map((item:any)=>{
  const descriptor=[item.name,item.type,item.use].filter(Boolean).join(" ").toLowerCase();
  const assetType=/بتنی|concrete|cement/.test(descriptor)?"concrete_pool":/خاکی|mud|earth/.test(descriptor)?"mud_pond":/fish|ماهی/.test(descriptor)?"fish_pond":"water_reservoir";
  return {...item,name:String(item.name||item.type||"استخر").trim(),asset_type:item.asset_type||assetType,
   use:item.use||(hasFish?"پرورش ماهی":null),status:item.status||(allActive?"فعال":null)};
 });
 const verifiedInfrastructure=infrastructure.filter((item:any)=>{
  if(!item||typeof item!=="object"||typeof item.name!=="string")return false;
  const name=String(item.name).trim(),descriptor=[name,item.asset_type,item.use].filter(Boolean).join(" ").toLowerCase();
  if(!name||/استخر|pond|pool|آبگیر|حوضچه/.test(descriptor))return false;
  if(/خانه|house/.test(descriptor))return /خانه|منزل|house/.test(transcript);
  if(/انبار|warehouse/.test(descriptor))return /انبار|warehouse/.test(transcript);
  if(/گاراژ|garage|پارکینگ/.test(descriptor))return /گاراژ|garage|پارکینگ/.test(transcript);
  if(/دامداری|livestock|مرغداری|آغل|طویله/.test(descriptor))return /دامداری|مرغ|گوسفند|آغل|طویله/.test(transcript);
  if(/گلخانه|greenhouse/.test(descriptor))return /گلخانه|greenhouse/.test(transcript);
  return transcript.includes(name.toLowerCase());
 });
 const livestockItems=verifiedInfrastructure.filter((item:any)=>/دامداری|livestock|مرغداری|آغل|طویله/.test([item.name,item.asset_type].filter(Boolean).join(" ").toLowerCase()));
 let finalInfrastructure=verifiedInfrastructure;
 if(livestockItems.length>0&&/یک\s+دامداری/.test(transcript)&&/مرغ/.test(transcript)&&/گوسفند/.test(transcript)){
  const representative=livestockItems.find((item:any)=>/^دامداری$/.test(String(item.name).trim()))||livestockItems[0];
  finalInfrastructure=verifiedInfrastructure.filter((item:any)=>!livestockItems.includes(item));
  finalInfrastructure.push({...representative,name:"دامداری",use:"پرورش مرغ و گوسفند",status:representative.status||(allActive?"فعال":null),quantity:1});
 }
 return [...finalInfrastructure,...normalizedWater].filter((item:any)=>item&&typeof item.name==="string"&&item.name.trim()).flatMap((item:any)=>{
  const count=Math.max(1,Math.min(20,Math.floor(Number(item.quantity)||1)));
  const baseName=String(item.name).trim().slice(0,100);
  return Array.from({length:count},(_,index)=>({...item,name:count>1?baseName+" "+(index+1):baseName,quantity:1}));
 }).slice(0,40);
}
type NavTarget="learning"|"experts"|"expert-chat"|"companies"|"marketplace"|"institutions"|"farms"|"expert-guide";
type InboxChannel="all"|"sellers"|"buyers"|"institutions";
type SarinaRole="admin"|"expert"|"farmer"|"organization"|"livestock_keeper";

const SHARED_GUIDE_AUDIO_BUCKET="sarina-shared-guide-audio";
const ASTRA_VISION_TEST_FARM_ID="08872307-d7c5-448b-861e-ccbf85c17faf";
const CHAT_IMAGE_ATTACHMENTS_ENABLED=true; // The image composer is exposed only for the designated Astra test farm below.
async function loadSharedGuideAudio(id:string):Promise<Blob|null>{
 if(!supabase)return null;
 try{const {data}=supabase.storage.from(SHARED_GUIDE_AUDIO_BUCKET).getPublicUrl(id+".mp3");const response=await fetch(data.publicUrl,{cache:"force-cache"});if(!response.ok)return null;return await response.blob();}catch{return null;}
}
async function saveSharedGuideAudio(id:string,blob:Blob):Promise<Blob>{
 if(!supabase)return blob;
 const storage=supabase.storage.from(SHARED_GUIDE_AUDIO_BUCKET);
 const {error}=await storage.upload(id+".mp3",blob,{contentType:blob.type||"audio/mpeg",upsert:false,cacheControl:"31536000"});
 if(error){const existing=await loadSharedGuideAudio(id);if(existing)return existing;throw error;}
 return blob;
}

type SarinaCompanionProps={isAdmin?:boolean;role?:SarinaRole;userId?:string;unreadCount?:number;onNavigate?:(destination:NavTarget)=>void};
type KnowledgeGapItem={id:string;question_text_redacted:string;context_excerpt_redacted:string|null;gap_category:string;reason:string;research_brief:string|null;interim_answer:string|null;user_role:string;language_code:string;status:string;created_at:string};
type VoicePayload={audio:Blob;mimeType:string};

const voiceRegionAliases:Record<string,string>={"خوزستان":"khuzestan","khuzestan":"khuzestan","فارس":"fars","fars":"fars","آذربایجان شرقی":"east-azerbaijan","east azerbaijan":"east-azerbaijan","آذربایجان غربی":"west-azerbaijan","west azerbaijan":"west-azerbaijan","کرمان":"kerman","kerman":"kerman","خراسان رضوی":"khorasan-razavi","razavi khorasan":"khorasan-razavi","khorasan razavi":"khorasan-razavi"};
function resolveVoiceRegion(value?:string|null){if(!value)return undefined;const key=value.trim().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\s+/g," ").toLowerCase();return voiceRegionAliases[key];}

function welcomeAudioAlreadyPlayed(userId?:string){try{return localStorage.getItem("sarina-welcome-played-v1:"+(userId||"anonymous"))==="done";}catch{return false;}}

const guideItems:{title:string;description:string;icon:any;target:NavTarget|null;mode?:"specialist"|"inbox"|"expert";channel?:InboxChannel}[]=[
 {title:"گفت‌وگو با سارینا",description:"پاسخ‌گویی هوشمند و همراهی روزانه",icon:Leaf,target:null},
 {title:"پیام متخصص پرونده",description:"پیام‌های متخصصی که درخواست مطالعه مزرعه را پذیرفته است",icon:UserRound,target:null,mode:"specialist"},
 {title:"مکالمات با کشاورزان",description:"نمایش مکالمات پرونده‌های ارجاع‌شده به شما",icon:UserRound,target:null,mode:"expert"},
 {title:"راهنمای مأموریت‌های متخصص",description:"آموزش شش مأموریت و ابزارهای SARINA",icon:BookOpen,target:"expert-guide"},
 {title:"پیام شرکت‌ها و فروشندگان",description:"فقط پیام‌ها و گفتگوهای فروشندگان",icon:Store,target:null,mode:"inbox",channel:"sellers"},
 {title:"پیام خریداران",description:"فقط پیام‌ها و گفتگوهای خریداران",icon:ShoppingBag,target:null,mode:"inbox",channel:"buyers"},
 {title:"پیام سازمان‌ها",description:"فقط مکاتبات و گفتگوهای سازمانی",icon:Building2,target:null,mode:"inbox",channel:"institutions"},
 {title:"فیلم معرفی SARINA",description:"آشنایی کوتاه با امکانات سامانه",icon:PlayCircle,target:"learning"},
 {title:"راهنمای مزرعه",description:"شروع کار و ثبت اطلاعات مزرعه",icon:ClipboardList,target:"farms"},
 {title:"پرسش‌های متداول",description:"پاسخ به سؤال‌های رایج کاربران",icon:CircleHelp,target:"learning"}
];

export default function SarinaCompanion({isAdmin=false,role="farmer",userId,unreadCount=0,onNavigate}:SarinaCompanionProps){
 const[open,setOpen]=useState(false),[mapEditorOpen,setMapEditorOpen]=useState(false);
 const[currentAvatarUrl,setCurrentAvatarUrl]=useState<string|null>(null);
 const[currentDisplayName,setCurrentDisplayName]=useState("");
 useEffect(()=>{
  let active=true;
  const client=supabase;
  if(!client||!userId){setCurrentAvatarUrl(null);setCurrentDisplayName("");return;}
  // SarinaCompanion receives the internal public.users.id (sarinaUserId), not auth.uid().
  void (client as any).from("users").select("full_name,avatar_path").eq("id",userId).maybeSingle().then(({data,error}:any)=>{
   if(!active)return;
   if(error||!data){setCurrentAvatarUrl(null);setCurrentDisplayName("");return;}
   setCurrentDisplayName(data.full_name||"");
   if(data.avatar_path){const {data:publicData}=client.storage.from("profile-avatars").getPublicUrl(data.avatar_path);setCurrentAvatarUrl(publicData.publicUrl+"?v="+Date.now());}
   else setCurrentAvatarUrl(null);
  });
  return()=>{active=false;};
 },[userId,open]);

 useEffect(()=>{const handler=(event:Event)=>{const isOpen=Boolean((event as CustomEvent<{open?:boolean}>).detail?.open);setMapEditorOpen(isOpen);if(isOpen)setOpen(false);};window.addEventListener("sarina-map-editor-visibility",handler);return()=>window.removeEventListener("sarina-map-editor-visibility",handler);},[]);
 useEffect(()=>{const handler=(event:Event)=>{const farmId=(event as CustomEvent<{farmId?:string}>).detail?.farmId||"";setWorkflowContext("productivity");setWorkflowFarmId(farmId);setConversationMode("sarina");setDraft("می‌خواهم اطلاعات بهره‌وری مزرعه‌ام را تکمیل کنم. با توجه به داده‌های موجود، فقط یک سؤال در هر نوبت بپرس و اطلاعات تکراری را دوباره نپرس.");setOpen(true);};window.addEventListener("sarina:open-productivity",handler);return()=>window.removeEventListener("sarina:open-productivity",handler);},[]);
 useEffect(()=>{const handler=(event:Event)=>{const farmId=(event as CustomEvent<{farmId?:string}>).detail?.farmId||"";setWorkflowContext("store");setWorkflowFarmId(farmId);setConversationMode("sarina");setDraft("می‌خواهم پرونده عرضه محصول را برای فروشگاه من با کمک تو تکمیل کنم. اطلاعات مزرعه و کشت موجود را دوباره نپرس؛ فقط موارد ضروری و ناموجود را یک سؤال در هر نوبت بپرس.");setOpen(true);};window.addEventListener("sarina:open-store",handler);return()=>window.removeEventListener("sarina:open-store",handler);},[]);
 const welcomeSeenMetadataKey=role==="expert"?"sarina_expert_mission_welcome_v1":"sarina_welcome_seen_v2";
 const welcomeSeenKey=(role==="expert"?"sarina-expert-mission-welcome-v1:":"sarina-welcome-seen-v2:")+(userId||"anonymous");
 const[welcomePending,setWelcomePending]=useState(()=>{try{return localStorage.getItem(welcomeSeenKey)!=="done";}catch{return true;}});
 const[welcomeVisible,setWelcomeVisible]=useState(false);
 useEffect(()=>{
  let active=true;
  try{setWelcomePending(localStorage.getItem(welcomeSeenKey)!=="done");}catch{setWelcomePending(true);}
  setWelcomeVisible(false);
  if(supabase&&userId){void supabase.auth.getUser().then(({data,error})=>{if(!active||error)return;if(data.user?.user_metadata?.[welcomeSeenMetadataKey]===true){setWelcomePending(false);try{localStorage.setItem(welcomeSeenKey,"done");}catch{/* Account metadata remains the durable source. */}}});}
  return()=>{active=false;};
 },[welcomeSeenKey,userId]);
 const[drawerOpen,setDrawerOpen]=useState(true);
 const[conversationMode,setConversationMode]=useState<"sarina"|"specialist"|"inbox"|"expert">(role==="farmer"?"inbox":"sarina");
 const[returnToInbox,setReturnToInbox]=useState(false);
 const[workflowContext,setWorkflowContext]=useState<"productivity"|"store"|null>(null),[workflowFarmId,setWorkflowFarmId]=useState("");
 useEffect(()=>{if(!open||conversationMode!=="sarina"){setWorkflowContext(null);setWorkflowFarmId("");}},[open,conversationMode]);
 const[expertChatProfile,setExpertChatProfile]=useState<{id:string;verification_status:string}|null>(null);
 useEffect(()=>{if(role!=="expert"||!userId||!supabase){setExpertChatProfile(null);return;}let active=true;void supabase.from("expert_profiles").select("id,verification_status").eq("user_id",userId).maybeSingle().then(({data,error})=>{if(active&&!error)setExpertChatProfile(data as {id:string;verification_status:string}|null);});return()=>{active=false;};},[role,userId]);
 useEffect(()=>{if(role!=="farmer"||!userId||!supabase){setFarmRegion(undefined);return;}let active=true;void supabase.from("farms").select("farm_province").eq("owner_user_id",userId).eq("status","active").order("created_at",{ascending:false}).limit(2).then(({data,error})=>{if(!active)return;const province=!error&&data?.length===1?data[0]?.farm_province:null;setFarmRegion(resolveVoiceRegion(province));});return()=>{active=false;};},[role,userId]);
 const[inboxChannel,setInboxChannel]=useState<InboxChannel>("all");
 const[draft,setDraft]=useState("");
 const[pendingImage,setPendingImage]=useState<PendingChatImage|null>(null);
 const[imagePreparing,setImagePreparing]=useState(false);
 const[imageInputError,setImageInputError]=useState("");
 const imageInputRef=useRef<HTMLInputElement|null>(null);
 const[messages,setMessages]=useState<ChatMessage[]>([]);
 const[farmRegistration,setFarmRegistration]=useState<FarmRegistrationState>(null);
 const[chatFarmId,setChatFarmId]=useState<string|null>(null);
 useEffect(()=>{
  if(role!=="farmer"||!open||conversationMode!=="sarina"||!supabase||!userId){setChatFarmId(null);return;}
  let active=true;
  void supabase.from("farms").select("id").eq("owner_user_id",userId).eq("status","active")
   .order("created_at",{ascending:false}).limit(2).then(({data,error})=>{
    if(!active)return;
    setChatFarmId(!error&&data?.length===1&&typeof data[0]?.id==="string"?data[0].id:null);
   });
  return()=>{active=false;};
 },[role,open,conversationMode,userId]);
 const canAttachFarmImage=CHAT_IMAGE_ATTACHMENTS_ENABLED&&role==="farmer"&&chatFarmId===ASTRA_VISION_TEST_FARM_ID;
 useEffect(()=>{
  if(role!=="farmer"||!open||conversationMode!=="sarina"||workflowContext||!supabase)return;
  const section=farmRegistration?.draft?.conversation_flow?.current_section;
  if(section!=="productivity"&&section!=="store")return;
  let active=true;
  void (async()=>{
   let farmId=farmRegistration?.farm_id||null;
   if(!farmId){
    const{data,error}=await supabase.from("farms").select("id").eq("owner_user_id",userId||"").eq("status","active").order("created_at",{ascending:false}).limit(2);
    if(!active||error||!data||data.length!==1)return;
    farmId=data[0].id;
   }
   if(!active||!farmId)return;
   setWorkflowFarmId(farmId);
   setWorkflowContext(section);
  })();
  return()=>{active=false;};
 },[role,open,conversationMode,workflowContext,farmRegistration,userId]);
 const[conversationId,setConversationId]=useState<string|null>(null);
 const[lastInteractionAt,setLastInteractionAt]=useState<string|null>(null);
 const returnPromptShownRef=useRef(false);
 const openSessionGreetingDoneRef=useRef(false);
 const[historyLoaded,setHistoryLoaded]=useState(false);
 const[welcomeAudioUrl,setWelcomeAudioUrl]=useState<string|undefined>(undefined);
 const[guideSpeechRequest,setGuideSpeechRequest]=useState<{id:string;text:string}|null>(null);
 const[speechQueueRequest,setSpeechQueueRequest]=useState<{id:string;messages:string[]}|null>(null);
 const[guideAudioUrls,setGuideAudioUrls]=useState<Record<string,string>>({});
 const[guideReadIds,setGuideReadIds]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("sarina-guide-read-v1:"+(userId||"anonymous"))||"[]");}catch{return [];}});
 const[readMessageIds,setReadMessageIds]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("sarina-chat-read-v1:"+(userId||"anonymous"))||"[]");}catch{return [];}});
 const welcomeAudioId="sarina-welcome-"+(userId||"anonymous");
 const welcomeAudioTargetRef=useRef(false);
 const guideAudioTargetRef=useRef<string|null>(null);
 const welcomeAudioPlayedRef=useRef(welcomeAudioAlreadyPlayed(userId));
 const showNotice=false;
 const farmerGuideMessages=[{id:"farm-guide-1",title:"قدم اول: محدوده مزرعه",text:"برای شروع، محدوده زمینت رو روی نقشه نقطه‌گذاری کن. لازم نیست فعلاً اندازه‌گیری دقیق انجام بدی؛ فقط مرز تقریبی مزرعه رو مشخص کن."},{id:"farm-guide-2",title:"قدم دوم: شناخت منطقه",text:"بعد از مشخص‌شدن محدوده، من موقعیت زمین و اطلاعات اولیه محیطی مثل منطقه و آب‌وهوا رو بررسی می‌کنم."},{id:"farm-guide-3",title:"قدم سوم: تکمیل پرونده",text:"بعد با چند سؤال کوتاه درباره درخت‌ها، آب و آبیاری و بخش‌های مختلف مزرعه، اطلاعات رو قدم‌به‌قدم کامل می‌کنیم. اگر قبلاً مزرعه‌ات رو ثبت کردی، فقط بخش‌های ناقص رو تکمیل می‌کنیم."}];
 const[busy,setBusy]=useState(false);
 const[deviceGps,setDeviceGps]=useState<{latitude:number;longitude:number;accuracy_m:number;captured_at:string;source:"device_gps"}|null>(null);
 const[deviceGpsStatus,setDeviceGpsStatus]=useState<"idle"|"pending"|"available"|"unavailable">("idle");
 const gpsRequestedRef=useRef(false);
 const[status,setStatus]=useState("");
 const[unreadMarketCount,setUnreadMarketCount]=useState(0);
 const[orderActionBusyId,setOrderActionBusyId]=useState<string|null>(null);
 const[knowledgeGaps,setKnowledgeGaps]=useState<KnowledgeGapItem[]>([]);
 const[knowledgeGapInboxStatus,setKnowledgeGapInboxStatus]=useState("");
 const[astraDiagnostic,setAstraDiagnostic]=useState<any>(null);
 const[astraDiagnosticBusy,setAstraDiagnosticBusy]=useState(false);
 const[astraDiagnosticError,setAstraDiagnosticError]=useState("");
 const[astraResponsesTest,setAstraResponsesTest]=useState<any>(null);
 const[astraResponsesTestBusy,setAstraResponsesTestBusy]=useState(false);
 const[astraResponsesTestError,setAstraResponsesTestError]=useState("");
 const[farmRegion,setFarmRegion]=useState<string|undefined>(undefined);
 const messagesRef=useRef<ChatMessage[]>([]);
 const farmerAssetTranscriptRef=useRef("");
 const farmerAssetTranscriptLoadedRef=useRef(false);
 const chatBodyRef=useRef<HTMLDivElement|null>(null);
 const pendingVoiceIdRef=useRef<number|null>(null);
 const stickToBottomRef=useRef(true);
 useEffect(()=>{
  if(!open||role!=="farmer"||conversationMode!=="sarina"||workflowContext||!supabase||gpsRequestedRef.current)return;
  let active=true;
  gpsRequestedRef.current=true;
  void (async()=>{
   const {data,error}=await supabase.from("farms").select("id").eq("owner_user_id",userId||"").eq("status","active").limit(1);
   if(!active)return;
   if(error){setDeviceGpsStatus("unavailable");return;}
   if((data??[]).length>0){setDeviceGpsStatus("idle");return;}
   if(!navigator.geolocation){setDeviceGpsStatus("unavailable");return;}
   setDeviceGpsStatus("pending");
   navigator.geolocation.getCurrentPosition(position=>{
    if(!active)return;
    const {latitude,longitude,accuracy}=position.coords;
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180){setDeviceGpsStatus("unavailable");return;}
    setDeviceGps({latitude,longitude,accuracy_m:Number.isFinite(accuracy)?accuracy:0,captured_at:new Date(position.timestamp||Date.now()).toISOString(),source:"device_gps"});
    setDeviceGpsStatus("available");
   },()=>{if(active)setDeviceGpsStatus("unavailable");},{enableHighAccuracy:true,maximumAge:300000,timeout:12000});
  })();
  return()=>{active=false;};
 },[open,role,conversationMode,workflowContext,userId]);

 function commitMessages(next:ChatMessage[]){messagesRef.current=next;setMessages(next);}
 async function refreshKnowledgeGapInbox(){
  if(!isAdmin||!supabase)return;
  try{
   const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"owner_knowledge_gap_inbox"}});
   if(error||!data?.ok||!Array.isArray(data.items))throw error||new Error("KNOWLEDGE_GAP_INBOX_UNAVAILABLE");
   setKnowledgeGaps(data.items as KnowledgeGapItem[]);
   setKnowledgeGapInboxStatus("");
  }catch{
   setKnowledgeGapInboxStatus("دریافت پرسش‌های نیازمند بررسی موقتاً ممکن نشد.");
  }
 }
 async function runAstraAccessDiagnostic(){
  if(!isAdmin||!supabase||astraDiagnosticBusy)return;
  setAstraDiagnosticBusy(true);setAstraDiagnosticError("");setAstraDiagnostic(null);
  try{
   const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"astra_model_access_check"}});
   if(error||!data?.ok)throw new Error(typeof data?.code==="string"?data.code:"ASTRA_DIAGNOSTIC_FAILED");
   setAstraDiagnostic(data);
  }catch(error){
   setAstraDiagnosticError(error instanceof Error?error.message:"اجرای آزمون دسترسی Astra ناموفق بود.");
  }finally{setAstraDiagnosticBusy(false);}
 }
 async function runAstraResponsesTest(){
  if(!isAdmin||!supabase||astraResponsesTestBusy)return;
  setAstraResponsesTestBusy(true);setAstraResponsesTestError("");setAstraResponsesTest(null);
  try{
   const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"astra_responses_test"}});
   if(error||!data?.ok)throw new Error(typeof data?.code==="string"?data.code:"ASTRA_RESPONSES_TEST_FAILED");
   setAstraResponsesTest(data);
  }catch(error){
   setAstraResponsesTestError(error instanceof Error?error.message:"اجرای آزمون Responses API ناموفق بود.");
  }finally{setAstraResponsesTestBusy(false);}
 }
 useEffect(()=>{
  if(!isAdmin)return;
  void refreshKnowledgeGapInbox();
  const timer=window.setInterval(()=>void refreshKnowledgeGapInbox(),30000);
  return()=>window.clearInterval(timer);
 },[isAdmin]);
 async function refreshConversationMessages(){
  if(!supabase||!conversationId)return;
  try{
   const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{
    mode:"conversation_history",
    ...(!farmerAssetTranscriptLoadedRef.current?{include_farmer_asset_transcript:true}:{})
   }});
   if(error||!data?.ok||!Array.isArray(data.messages))return;
   if(typeof data.farmer_asset_transcript==="string"){
    farmerAssetTranscriptRef.current=data.farmer_asset_transcript;
    farmerAssetTranscriptLoadedRef.current=true;
   }
   const existing=messagesRef.current;
   const existingById=new Map(existing.map(message=>[String(message.id),message]));
   const remoteMessages:ChatMessage[]=data.messages.map((item:any)=>{
    const previous=existingById.get(String(item.id));
    return {id:String(item.id),role:item.role==="farmer"?"farmer":"sarina",text:typeof item.text==="string"?item.text:"",created_at:item.created_at,audioUrl:previous?.audioUrl,internalText:previous?.internalText};
   });
   const mergedById=new Map<string,ChatMessage>();
   for(const message of existing)mergedById.set(String(message.id),message);
   for(const message of remoteMessages)mergedById.set(String(message.id),{...mergedById.get(String(message.id)),...message});
   const merged=Array.from(mergedById.values()).sort((a,b)=>{
    const aTime=Date.parse(a.created_at||"")||Number(a.id)||0;
    const bTime=Date.parse(b.created_at||"")||Number(b.id)||0;
    return aTime-bTime;
   }).slice(-12);
   commitMessages(merged);
   if(typeof data.conversation_id==="string"&&data.conversation_id!==conversationId)setConversationId(data.conversation_id);
   if(role==="farmer"&&data.farm_registration&&typeof data.farm_registration==="object"){
    const placementIntents=buildFarmAssetPlacementIntents(data.farm_registration,farmerAssetTranscriptRef.current);
    if(placementIntents.length)window.dispatchEvent(new CustomEvent("sarina:place-farm-asset",{detail:{assets:placementIntents}}));
    setFarmRegistration(data.farm_registration);
   }
  }catch{/* Live synchronization retries automatically; the current conversation remains usable. */}
 }
 async function refreshMarketMessages(markAsRead=false){
  if(!supabase||!userId)return;
  try{
   const{data:rows,error}=await (supabase as any).from("sarina_companion_notifications")
    .select("id,notification_type,title,message_text,payload,created_at,read_at")
    .eq("recipient_user_id",userId).in("notification_type",["market_research_result","catalog_result","order_received"])
    .order("created_at",{ascending:true}).limit(40);
   if(error)throw error;
   const notifications=(rows??[]) as {id:string;notification_type:string;title:string;message_text:string;payload:Record<string,unknown>;created_at:string;read_at:string|null}[];
   // Invoice review belongs to the buyer. Do not surface a seller-facing order card
   // until the buyer has confirmed the draft invoice and the order advances.
   const sellerVisibleNotifications=notifications.filter(item=>{
    if(item.notification_type!=="order_received")return true;
    const payload=item.payload&&typeof item.payload==="object"?item.payload:{};
    return String(payload.status||"")!=="awaiting_invoice_confirmation";
   });
   const pending=sellerVisibleNotifications.filter(item=>!item.read_at);
   setUnreadMarketCount(pending.length);
   const orderIds=[...new Set(sellerVisibleNotifications
    .filter(item=>item.notification_type==="order_received")
    .map(item=>item.payload&&typeof item.payload==="object"?String((item.payload as Record<string,unknown>).order_id||""):"")
    .filter(Boolean))];
   const orderItemByOrder=new Map<string,{quantity:number;unit_label:string;product_name_snapshot:string}>();
   if(orderIds.length){
    const{data:orderItems,error:orderItemsError}=await (supabase as any).from("marketplace_order_items")
     .select("order_id,quantity,unit_label,product_name_snapshot").in("order_id",orderIds);
    if(!orderItemsError)for(const item of orderItems||[])orderItemByOrder.set(String(item.order_id),{
     quantity:Number(item.quantity||0),unit_label:String(item.unit_label||"واحد"),
     product_name_snapshot:String(item.product_name_snapshot||"محصول")
    });
   }
   const marketMessages:ChatMessage[]=sellerVisibleNotifications.map(item=>{
    const payload=item.payload&&typeof item.payload==="object"?item.payload:{};
    const orderItem=typeof payload.order_id==="string"?orderItemByOrder.get(payload.order_id):undefined;
    const payloadQuantity=Number(payload.quantity||0);
    const quantityTextMatch=/مقدار\\s*[:：]\\s*([\\d۰-۹٠-٩٬,٫.]+)\\s*([^\\s؛.]+)/u.exec(item.message_text||"");
    const quantityTextValue=quantityTextMatch?.[1]?.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06f0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[٬,]/g,"").replace(/٫/g,".")||"";
    const parsedTextQuantity=Number(quantityTextValue);
    const order=item.notification_type==="order_received"&&typeof payload.order_id==="string"?{
     orderId:payload.order_id,
     orderNumber:String(payload.order_number||""),
     productName:String(payload.product_name||orderItem?.product_name_snapshot||"محصول"),
     quantity:Number.isFinite(payloadQuantity)&&payloadQuantity>0?payloadQuantity:Number(orderItem?.quantity||0)>0?Number(orderItem?.quantity):Number.isFinite(parsedTextQuantity)?parsedTextQuantity:0,
     unitLabel:String(payload.unit_label||orderItem?.unit_label||quantityTextMatch?.[2]||"واحد"),
     totalAmount:Number(payload.total_amount||0),
     currency:String(payload.currency||""),
     buyerName:String(payload.buyer_name||"خریدار"),
     buyerCity:String(payload.buyer_city||""),
     buyerContactMethod:String(payload.buyer_contact_method||""),
     buyerContactPhone:String(payload.buyer_contact_phone||""),
     buyerContactEmail:String(payload.buyer_contact_email||""),
     deliveryAddress:[String((payload.delivery_address as any)?.country||""),String((payload.delivery_address as any)?.region||""),String((payload.delivery_address as any)?.city||""),String((payload.delivery_address as any)?.address_line||"")].filter(Boolean).join("، "),
     status:String(payload.status||"pending_seller_confirmation")
    }:undefined;
    return {id:"market:"+item.id,role:"sarina",text:item.title+"\n\n"+item.message_text,created_at:item.created_at,order};
   });
   const existing=messagesRef.current.filter(item=>typeof item.id!=="string"||!item.id.startsWith("market:"));
   const merged=[...existing,...marketMessages].sort((a,b)=>new Date(a.created_at||0).getTime()-new Date(b.created_at||0).getTime()).slice(-40);
   commitMessages(merged);
   if(markAsRead&&pending.length){
    await (supabase as any).from("sarina_companion_notifications").update({read_at:new Date().toISOString()}).in("id",pending.map(item=>item.id));
    setUnreadMarketCount(0);
   }
  }catch{/* Chat history remains available if the notification service is temporarily unavailable. */}
 }
 async function respondToMarketOrder(orderId:string,action:"accept"|"decline"){
  if(!supabase||orderActionBusyId)return;
  setOrderActionBusyId(orderId);setStatus("");
  try{
   const{data,error}=await supabase.functions.invoke("farmer-marketplace-order-response",{body:{order_id:orderId,action}});
   if(error||!data?.ok){
    const code=String(data?.code||"");
    throw new Error(code==="FARM_LINK_REQUIRED"?"برای این محصول مزرعه مرتبط ثبت نشده است؛ سفارش را از طریق پشتیبانی SARINA پیگیری کنید.":code==="ORDER_EXPIRED"?"مهلت پذیرش این سفارش گذشته است؛ خریدار باید سفارش تازه ثبت کند.":code==="INSUFFICIENT_STOCK"?"موجودی آزاد برای تأمین این سفارش کافی نیست.":code==="ORDER_ALREADY_PROCESSED"?"این سفارش قبلاً تعیین تکلیف شده است.":"ثبت پاسخ به سفارش انجام نشد؛ دوباره تلاش کنید.");
   }
   window.dispatchEvent(new CustomEvent("sarina:refresh-daily-agenda"));
   setStatus(data.status==="awaiting_payment"?"سفارش پذیرفته شد و مأموریت آماده‌سازی و ارسال به برنامه روزانه اضافه شد.":"عدم پذیرش سفارش ثبت شد.");
   await refreshMarketMessages(false);
  }catch(error){
   setStatus(error instanceof Error?error.message:"ثبت پاسخ به سفارش انجام نشد؛ دوباره تلاش کنید.");
  }finally{setOrderActionBusyId(null);}
 }
 useEffect(()=>{
  let active=true;
  async function restoreHistory(){
   try{await pruneChatAudio();}catch{/* Chat history text remains available if IndexedDB is unavailable. */}
   if(!supabase){if(active)setHistoryLoaded(true);return;}
   try{
    const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{mode:"conversation_history"}});
    if(error||!data?.ok)throw error||new Error("CHAT_HISTORY_UNAVAILABLE");
    if(!active)return;
    setConversationId(typeof data.conversation_id==="string"?data.conversation_id:null);
    setLastInteractionAt(typeof data.last_interaction_at==="string"?data.last_interaction_at:null);
    if(role==="farmer")setFarmRegistration(data.farm_registration&&typeof data.farm_registration==="object"?data.farm_registration:null);
    try{const welcomeBlob=await loadChatAudio(welcomeAudioId);if(welcomeBlob){setWelcomeAudioUrl(URL.createObjectURL(welcomeBlob));localStorage.setItem("sarina-welcome-audio-v1:"+(userId||"anonymous"),"done");}}catch{/* Welcome audio is optional when local storage is unavailable. */}
    if(role==="farmer"){const cached:Record<string,string>={};for(const item of [{id:"farm-guide-1"},{id:"farm-guide-2"},{id:"farm-guide-3"}]){try{const blob=await loadSharedGuideAudio(item.id);if(blob)cached[item.id]=URL.createObjectURL(blob);}catch{/* Shared guide audio can be generated once on first use. */}}if(active)setGuideAudioUrls(cached);}
    const restored=Array.isArray(data.messages)?await Promise.all(data.messages.map(async(item:any)=>{
     const id=String(item.id);
     const audioUrls:string[]=[];
     try{
      for(let index=0;index<3;index++){
       const blob=await loadChatAudio(index===0?id:id+":speech:"+index);
       if(blob)audioUrls[index]=URL.createObjectURL(blob);
      }
     }catch{/* Text history remains available if local audio storage is unavailable. */}
     const compactAudioUrls=audioUrls.filter(Boolean);
     return {id,role:item.role==="farmer"?"farmer":"sarina",text:compactAudioUrls.length&&item.role==="farmer"?"پیام صوتی":typeof item.text==="string"?item.text:"",audioUrl:compactAudioUrls[0],audioUrls:compactAudioUrls,created_at:item.created_at} as ChatMessage;
    })):[];
    commitMessages(restored);
   }catch{
    if(active)setStatus("بازیابی تاریخچه گفتگو ممکن نشد؛ پیام تازه را می‌توانید ارسال کنید.");
   }finally{if(active)setHistoryLoaded(true);}
  }
  void restoreHistory();
  return()=>{active=false;};
 },[]);


 useEffect(()=>{
  if(!open){openSessionGreetingDoneRef.current=false;return;}
  if(!historyLoaded||role!=="farmer"||conversationMode!=="sarina"||openSessionGreetingDoneRef.current)return;
  openSessionGreetingDoneRef.current=true;
  if(!conversationId||!lastInteractionAt||!messagesRef.current.length)return;
  const lastTime=Date.parse(lastInteractionAt);
  if(!Number.isFinite(lastTime))return;
  const idleMs=Math.max(0,Date.now()-lastTime);
  const timeZone=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone;}catch{return null;}})();
  const storedLocale=(()=>{try{return localStorage.getItem("sarina-ui-locale")||localStorage.getItem("sarina-language")||localStorage.getItem("sarina-conversation-locale")||navigator.language||"fa";}catch{return "fa";}})();
  const localeBase=storedLocale.toLowerCase().split("-")[0];
  const language=localeBase==="ar"||localeBase==="az"||localeBase==="en"?localeBase:"fa";
  const greeting=buildFarmerReturnGreeting(idleMs,timeZone,language);
  if(!greeting)return;
  const greetingId="sarina-return-greeting:"+lastInteractionAt;
  if(messagesRef.current.some(message=>String(message.id)===greetingId))return;
  returnPromptShownRef.current=true;
  commitMessages([...messagesRef.current,{id:greetingId,role:"sarina" as const,text:greeting,created_at:new Date().toISOString()}].slice(-12));
 },[open,historyLoaded,role,conversationMode,conversationId,lastInteractionAt]);

 useEffect(()=>()=>{for(const message of messagesRef.current){if(message.audioUrl)URL.revokeObjectURL(message.audioUrl);if(message.imageUrl)URL.revokeObjectURL(message.imageUrl);}},[]);
 useEffect(()=>{
  if(!historyLoaded||!userId)return;
  void refreshMarketMessages(open);
  const timer=window.setInterval(()=>void refreshMarketMessages(false),30000);
  return()=>window.clearInterval(timer);
 },[historyLoaded,open,userId]);
 useEffect(()=>{
  if(!historyLoaded||!open||conversationMode!=="sarina"||!conversationId||!supabase)return;
  void refreshConversationMessages();
  const timer=window.setInterval(()=>void refreshConversationMessages(),8000);
  const channel=(supabase as any).channel("sarina-ai-chat-"+conversationId)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"ai_messages",filter:"conversation_id=eq."+conversationId},()=>{void refreshConversationMessages();})
   .subscribe();
  return()=>{window.clearInterval(timer);void (supabase as any).removeChannel(channel);};
 },[historyLoaded,open,conversationMode,conversationId,userId]);
 function markGuideRead(id:string){setGuideReadIds(current=>{const next=current.includes(id)?current:[...current,id];try{localStorage.setItem("sarina-guide-read-v1:"+(userId||"anonymous"),JSON.stringify(next));}catch{/* Current session state remains available. */}return next;});}
 function markChatRead(ids:string[]){setReadMessageIds(current=>{const next=Array.from(new Set([...current,...ids]));try{localStorage.setItem("sarina-chat-read-v1:"+(userId||"anonymous"),JSON.stringify(next.slice(-200)));}catch{/* Current session state remains available. */}return next;});}
 useEffect(()=>{if(!open||conversationMode!=="sarina")return;const incoming=messages.filter(message=>message.role==="sarina").map(message=>String(message.id)).filter(id=>!readMessageIds.includes(id));if(incoming.length)markChatRead(incoming);},[open,conversationMode,messages]);
 useEffect(()=>{if(!open||conversationMode!=="sarina")return;const body=chatBodyRef.current;if(body&&stickToBottomRef.current)body.scrollTo({top:body.scrollHeight,behavior:"auto"});},[messages,open,conversationMode,welcomeVisible,farmRegistration,status]);
  function handleChatScroll(){const body=chatBodyRef.current;if(!body)return;stickToBottomRef.current=body.scrollHeight-body.scrollTop-body.clientHeight<96;}
 function closePanel(){document.querySelectorAll<HTMLAudioElement>(".sarina-chat-panel audio").forEach(audio=>audio.pause());setSpeechQueueRequest(null);setGuideSpeechRequest(null);setOpen(false);}
 function toggleOpen(){
  if(!open&&role==="farmer"&&userId){setConversationMode("inbox");setReturnToInbox(false);}
  if(open){setSpeechQueueRequest(null);setGuideSpeechRequest(null);}
  if(!open&&welcomePending){setWelcomeVisible(true);setWelcomePending(false);try{localStorage.setItem(welcomeSeenKey,"done");}catch{/* Account metadata remains the durable source. */}if(supabase&&userId)void supabase.auth.updateUser({data:{[welcomeSeenMetadataKey]:true}});}
  else if(!open){setWelcomeVisible(false);}
  setOpen(value=>!value);
 }
 function go(target:NavTarget){closePanel();onNavigate?.(target);}

 async function requestSarinaReply(nextMessages:ChatMessage[],imageDataUrl?:string){
  if(!supabase)return;
  const latestMessage=nextMessages[nextMessages.length-1];
  const latestContent=latestMessage?.internalText||latestMessage?.text||"";
  // Never silently drop an empty sticker/attachment and resend the previous farmer turn.
  if(!latestMessage||latestMessage.role!=="farmer"||(!latestContent.trim()&&!imageDataUrl)){
   setStatus("این استیکر یا پیوست هنوز به شکل قابل‌خواندن دریافت نشده است؛ لطفاً آن را به‌صورت متن یا تصویرِ پشتیبانی‌شده دوباره بفرستید.");
   return;
  }
  setBusy(true);setStatus("سارینا در حال آماده‌کردن پاسخ شماست…");
  try{
   const{data,error}=await supabase.functions.invoke("sarina-central-intelligence",{body:{
    mode:"conversation",
    conversation_id:conversationId,
    client_timezone:(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone;}catch{return undefined;}})(),
    return_prompt_shown:returnPromptShownRef.current,
    ...(workflowContext?{workflow_context:workflowContext}:{}),
    ...(workflowFarmId?{workflow_farm_id:workflowFarmId}:{}),
    messages:(()=>{const bounded:Array<{role:"user"|"assistant";content:string}>=[];let remaining=8000;for(const message of [...nextMessages].reverse()){const raw=(message.internalText||message.text||"").trim();if(!raw)continue;const content=raw.slice(0,2000);if(content.length>remaining)continue;bounded.unshift({role:message.role==="farmer"?"user":"assistant",content});remaining-=content.length;if(bounded.length>=8)break;}return bounded;})(),
    ...(imageDataUrl?{image_data_url:imageDataUrl}:{}),
    ...(deviceGps?{device_gps:deviceGps}:{}),
    device_gps_status:deviceGpsStatus
   }});
   if(error||!data?.ok||typeof data.answer!=="string")throw new Error(typeof data?.code==="string"?data.code:"SARINA_CHAT_REQUEST_FAILED");
   if(typeof data.conversation_id==="string")setConversationId(data.conversation_id);
   setLastInteractionAt(new Date().toISOString());
   returnPromptShownRef.current=false;
   if(role==="farmer"&&data.farm_registration&&typeof data.farm_registration==="object"){
    const placementIntents=buildFarmAssetPlacementIntents(data.farm_registration,farmerAssetTranscriptRef.current);
    if(placementIntents.length)window.dispatchEvent(new CustomEvent("sarina:place-farm-asset",{detail:{assets:placementIntents}}));
    setFarmRegistration(data.farm_registration);
   }
   if(data.workflow_commit?.ok&&data.workflow_context==="productivity")window.dispatchEvent(new CustomEvent("sarina:productivity-updated",{detail:{farmId:workflowFarmId}}));
   if(data.workflow_commit?.ok&&data.workflow_context==="productivity"){
    setWorkflowContext("store");
    setDraft("");
   }
   if(data.workflow_commit?.ok&&data.workflow_context==="store")window.dispatchEvent(new CustomEvent("sarina:store-updated",{detail:{farmId:workflowFarmId}}));
   if(data.workflow_commit?.ok&&data.workflow_context==="store"){
    setWorkflowContext(null);
    setWorkflowFarmId("");
   }
   const latestUserMessage=[...nextMessages].reverse().find(message=>message.role==="farmer");
   if(latestUserMessage&&typeof data.user_message_id==="string"){
    try{await moveChatAudio(latestUserMessage.id,data.user_message_id);}catch{/* Voice playback cache is optional; text remains persisted. */}
   }
   const normalizedMessages=latestUserMessage&&typeof data.user_message_id==="string"
    ?messagesRef.current.filter(message=>message.role!=="farmer"||message.id===latestUserMessage.id||message.text!==latestUserMessage.text||Math.abs(Date.parse(message.created_at||"")-Date.parse(latestUserMessage.created_at||""))>120000).map(message=>message.id===latestUserMessage.id?{...message,id:data.user_message_id}:message)
    :messagesRef.current;
   const assistantMessageId=typeof data.assistant_message_id==="string"?data.assistant_message_id:Date.now()+1;
   commitMessages([...normalizedMessages,{id:assistantMessageId,role:"sarina" as const,text:data.answer,created_at:new Date().toISOString()}].slice(-12));
   const spokenMessages=Array.isArray(data.speech_messages)
    ?data.speech_messages.filter((item:any)=>typeof item==="string"&&item.trim()).slice(0,3).map((item:string)=>item.trim().slice(0,220))
    :[String(data.answer).split(/(?<=[.!؟。])\s+|\n+/u).map((item:string)=>item.trim()).find(Boolean)||String(data.answer).slice(0,180)];
   if(spokenMessages.length)setSpeechQueueRequest({id:String(assistantMessageId),messages:spokenMessages});
   setStatus("پاسخ سارینا آماده شد؛ پیام صوتی کوتاه در حال آماده‌سازی است.");
  }catch(error){
   const code=error instanceof Error?error.message:"SARINA_CHAT_REQUEST_FAILED";
   setStatus(code.includes("AI_MONTHLY_BUDGET_EXHAUSTED")?"سقف بودجه ماهانه هوش مصنوعی تکمیل شده است؛ پاسخ‌گویی پس از دوره بعدی دوباره فعال می‌شود.":code.includes("RATE_LIMITED")?"برای حفظ کیفیت و کنترل هزینه، کمی بعد دوباره پیام بدهید.":code.includes("ACTIVE_ACCOUNT_REQUIRED")?"برای گفتگو با سارینا، حساب کاربری باید فعال باشد.":code.includes("VISION_PROVIDER_NOT_CONFIGURED")?"موتور بینایی سارینا هنوز روی سرور آماده نشده است؛ فعلاً می‌توانی پیام متنی یا صوتی بفرستی.":code.includes("VISION_PROVIDER_UNAVAILABLE")?"موتور بینایی موقتاً پاسخ نمی‌دهد؛ لطفاً کمی بعد دوباره تلاش کن.":code.includes("FARMER_IMAGE_UPLOAD_ONLY")?"ارسال تصویر در حال حاضر فقط برای پرونده مزرعه کشاورز فعال است.":"فعلاً ارتباط با پاسخ‌گوی سارینا برقرار نشد. لطفاً کمی بعد دوباره تلاش کنید.");
  }finally{setBusy(false);}
 }

 async function sendText(text:string){
  const normalized=text.trim();
  if((!normalized&&!pendingImage)||busy||!historyLoaded)return;
  const image=pendingImage;
  const messageText=normalized||(image?"لطفاً این تصویر را بررسی کن و برای راهنمایی مزرعه‌ام کمکم کن.":"");
  if(messageText.length>2000){setStatus("پیامت کمی طولانی است؛ لطفاً آن را در دو پیام کوتاه‌تر بفرست.");return;}
  const next=[...messagesRef.current,{id:Date.now(),role:"farmer" as const,text:messageText,imageUrl:image?.previewUrl,created_at:new Date().toISOString()}].slice(-12);
  commitMessages(next);setDraft("");setPendingImage(null);setImageInputError("");
  await requestSarinaReply(next,image?.dataUrl);
 }
 async function chooseChatImage(file?:File){
  if(!file)return;
  setImagePreparing(true);setImageInputError("");
  try{const dataUrl=await prepareChatImage(file);setPendingImage({dataUrl,previewUrl:dataUrl,name:file.name||"تصویر مزرعه"});}
  catch(error){setImageInputError(error instanceof Error?error.message:"آماده‌سازی تصویر ناموفق بود.");}
  finally{setImagePreparing(false);if(imageInputRef.current)imageInputRef.current.value="";}
 }
 async function send(e:FormEvent){e.preventDefault();await sendText(draft);}

 async function receiveVoiceMessage(payload:VoicePayload){
  const id=Date.now();
  try{await saveChatAudio(id,payload.audio);}catch{/* Continue with the live voice message if local persistence is unavailable. */}
  const audioUrl=URL.createObjectURL(payload.audio);
  const next=[...messagesRef.current,{id,role:"farmer" as const,text:"پیام صوتی · در حال تبدیل گفتار به متن…",audioUrl,created_at:new Date().toISOString()}].slice(-12);
  commitMessages(next);
  pendingVoiceIdRef.current=id;
  setStatus("پیام صوتی ضبط شد؛ در حال تبدیل محلی گفتار به متن در سرویس SARINA...");
 }
 async function receiveVoiceReplyAudio(payload:VoicePayload,segmentIndex=0){
  if(guideAudioTargetRef.current){
   const id=guideAudioTargetRef.current;guideAudioTargetRef.current=null;
   let sharedBlob=payload.audio;try{sharedBlob=await saveSharedGuideAudio(id, payload.audio);}catch{/* Text guide remains available if shared storage is unavailable. */}
   const audioUrl=URL.createObjectURL(sharedBlob);setGuideAudioUrls(current=>({...current,[id]:audioUrl}));setGuideSpeechRequest(null);return;
  }
  if(welcomeAudioTargetRef.current){
   await saveChatAudio(welcomeAudioId,payload.audio);
   const audioUrl=URL.createObjectURL(payload.audio);
   setWelcomeAudioUrl(audioUrl);
   try{localStorage.setItem("sarina-welcome-audio-v1:"+(userId||"anonymous"),"done");}catch{/* IndexedDB audio remains the durable local copy. */}
   welcomeAudioTargetRef.current=false;
   return;
  }
  const latest=[...messagesRef.current].reverse().find(message=>message.role==="sarina");
  if(!latest)return;
  try{await saveChatAudio(segmentIndex===0?latest.id:String(latest.id)+":speech:"+segmentIndex,payload.audio);}catch{/* Text reply remains persisted if local audio storage is unavailable. */}
  const audioUrl=URL.createObjectURL(payload.audio);
  const next=messagesRef.current.map(message=>{
   if(message.id!==latest.id)return message;
   const audioUrls=[...(message.audioUrls||[])];
   audioUrls[segmentIndex]=audioUrl;
   return {...message,audioUrl:audioUrls[0]||message.audioUrl,audioUrls};
  });
  commitMessages(next);
 }
 function receiveTranscription(text:string){
  const id=pendingVoiceIdRef.current;
  // Keep the recognized transcript internal: the farmer sees their audio message, not a text dump.
  const next=messagesRef.current.map(message=>message.id===id?{...message,text:"پیام صوتی",internalText:text}:message);
  pendingVoiceIdRef.current=null;
  commitMessages(next);
  setStatus("سارینا در حال آماده‌کردن پاسخ پیام صوتی شماست…");void requestSarinaReply(next);
 }

 const activeGuideItems=role==="expert"?[guideItems[0],guideItems.find(item=>item.mode==="expert")!,guideItems.find(item=>item.target==="expert-guide")!,guideItems[4],guideItems[5]]:role==="farmer"?guideItems.filter(item=>item.mode==="specialist"||item.mode==="inbox"):guideItems;
 // Audio is queued only for a newly received reply or an explicitly requested guide.
 // Opening the chat/history never starts synthesis.
 if(mapEditorOpen)return null;
 return <div className="sarina-companion" dir="rtl">
  {open&&<section className={"sarina-chat-panel"+(!isAdmin?" farmer-mode":"")} aria-label="مرکز ارتباط و راهنمایی سارینا">
   {!isAdmin&&role!=="farmer"&&drawerOpen&&<aside className="sarina-guide-drawer">
    <header><div><strong>مرکز ارتباطات SARINA</strong><span>برای ارتباط و راهنمایی، یکی را انتخاب کنید</span></div><button type="button" onClick={()=>setDrawerOpen(false)} aria-label="جمع‌کردن راهنما"><PanelRightClose size={18}/></button></header>
    <div className="sarina-guide-list">{activeGuideItems.map(item=><button key={item.title} type="button" onClick={()=>{if(item.mode==="specialist"){setConversationMode("specialist");setDrawerOpen(false);return;}if(item.mode==="expert"){setConversationMode("expert");setDrawerOpen(false);return;}if(item.mode==="inbox"){setInboxChannel(item.channel||"all");setConversationMode("inbox");setDrawerOpen(false);return;}if(item.target)go(item.target);else{setConversationMode("sarina");setDrawerOpen(false);}}}><item.icon size={19}/><span><b>{item.title}</b><small>{item.description}</small></span><ChevronLeft size={15}/></button>)}</div>
    <PwaInstall/>
    <button className="sarina-guide-collapse" type="button" onClick={()=>setDrawerOpen(false)}><ChevronDown size={15}/> بستن پنل راهنما</button>
   </aside>}
   <div className="sarina-chat-main">
    <header className="sarina-chat-header">
     {!isAdmin&&role!=="farmer"&&!drawerOpen&&<button type="button" className="sarina-guide-open" onClick={()=>setDrawerOpen(true)} aria-label="بازکردن راهنمای سریع"><PanelRightOpen size={18}/></button>}
     <SarinaCharacter className="sarina-avatar"/>
     <div className="sarina-chat-identity"><strong>{conversationMode==="inbox"?"صندوق پیام‌های من":conversationMode==="specialist"?"پیام متخصص پرونده":conversationMode==="expert"?"مکالمات کشاورزان":"سارینا"}</strong><span><i/>{conversationMode==="inbox"?"پیام‌های سازمان‌ها، شرکت‌ها و خریداران":conversationMode==="specialist"?"سارینا و متخصص پرونده":conversationMode==="expert"?"گفت‌وگو با کشاورزان ارجاع‌شده":isAdmin?"دستیار مدیر":role==="expert"?"ارتباطات متخصص":role==="organization"?"ارتباطات سازمانی":role==="livestock_keeper"?"ارتباطات دامدار":"همراه کشاورزی شما"}</span></div>
     
     <button type="button" className="sarina-chat-close" onClick={()=>{if(returnToInbox){setReturnToInbox(false);setConversationMode("inbox");}else closePanel();}} aria-label={returnToInbox?"بازگشت به فهرست گفت‌وگوها":"بستن گفتگو"}><X size={18}/></button>
    </header>
    {conversationMode==="inbox"&&(role==="farmer"||role==="expert")&&userId?<FarmerExternalCommunicationInbox userId={userId} channel={inboxChannel} onOpenSarina={()=>{setReturnToInbox(true);setConversationMode("sarina");}} onOpenSpecialists={()=>{setReturnToInbox(true);setConversationMode("specialist");}} sarinaUnreadCount={messages.filter(message=>message.role==="sarina"&&!readMessageIds.includes(String(message.id))).length}/>:conversationMode==="specialist"&&role==="farmer"&&userId?<div className="sarina-specialist-chat-view"><FarmerSpecialistChatInbox userId={userId} mode="farmer" compact/></div>:conversationMode==="expert"&&role==="expert"&&userId?<div className="sarina-specialist-chat-view"><FarmerSpecialistChatInbox userId={userId} mode="expert" profileId={expertChatProfile?.id} verified={expertChatProfile?.verification_status==="verified"}/></div>:<>
    <div className="sarina-chat-body" ref={chatBodyRef} onScroll={handleChatScroll}>
     <div className="sarina-chat-bottom-spacer" aria-hidden="true"/>
     {isAdmin&&<section aria-label="آزمون دسترسی Astra" style={{margin:"12px 0 16px",padding:14,border:"1px solid #d8e6d4",borderRadius:14,background:"#f7fbf5",color:"#294b31"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:8}}>
       <strong style={{fontSize:13}}>آزمون دسترسی Astra</strong>
       <span style={{fontSize:10,color:"#58745b"}}>فقط مدیر مرکزی</span>
      </div>
      <p style={{fontSize:11,lineHeight:1.8,margin:"0 0 10px",color:"#607263"}}>فقط فهرست مدل‌ها با کلید ذخیره‌شده در سرور بررسی می‌شود؛ هیچ درخواست تولید پاسخ یا مصرف توکن مدل انجام نمی‌شود.</p>
      <button type="button" disabled={astraDiagnosticBusy} onClick={()=>void runAstraAccessDiagnostic()} style={{border:0,borderRadius:9,padding:"9px 13px",background:"#2f7548",color:"#fff",font:"inherit",fontSize:12,cursor:astraDiagnosticBusy?"wait":"pointer",opacity:astraDiagnosticBusy?0.7:1}}>
       {astraDiagnosticBusy?"در حال بررسی…":"اجرای آزمون دسترسی Astra"}
      </button>
      {astraDiagnosticError&&<p role="alert" style={{fontSize:11,lineHeight:1.8,margin:"9px 0 0",color:"#a33"}}>آزمون اجرا نشد: {astraDiagnosticError}</p>}
      <div style={{marginTop:12,paddingTop:10,borderTop:"1px solid #e1eadf"}}>
       <strong style={{display:"block",fontSize:12,marginBottom:5}}>آزمون واقعی تولید پاسخ (مسیر مستقل Responses API)</strong>
       <p style={{fontSize:11,lineHeight:1.8,margin:"0 0 9px",color:"#8a5a22"}}>این آزمون یک درخواست واقعی به مدل می‌فرستد و ممکن است مصرف توکن/هزینه داشته باشد. فقط یک پیام کوتاه می‌فرستد و هیچ داده مزرعه‌ای را تغییر نمی‌دهد.</p>
       <button type="button" disabled={astraResponsesTestBusy} onClick={()=>void runAstraResponsesTest()} style={{border:0,borderRadius:9,padding:"9px 13px",background:"#315d86",color:"#fff",font:"inherit",fontSize:12,cursor:astraResponsesTestBusy?"wait":"pointer",opacity:astraResponsesTestBusy?0.7:1}}>
        {astraResponsesTestBusy?"در حال ارسال درخواست آزمایشی…":"اجرای آزمون تولید پاسخ Astra"}
       </button>
       {astraResponsesTestError&&<p role="alert" style={{fontSize:11,lineHeight:1.8,margin:"9px 0 0",color:"#a33"}}>آزمون اجرا نشد: {astraResponsesTestError}</p>}
       {astraResponsesTest&&<div role="status" style={{display:"grid",gap:5,marginTop:10,paddingTop:9,borderTop:"1px solid #e1eadf",fontSize:11,lineHeight:1.8}}>
        <div>نتیجه درخواست: <b>{astraResponsesTest.success?"پاسخ مدل دریافت شد":"مدل درخواست را نپذیرفت"}</b></div>
        {astraResponsesTest.http_status&&<div>کد HTTP: <b>{astraResponsesTest.http_status}</b></div>}
        {astraResponsesTest.diagnostic_code&&<div>کد تشخیص: <b>{astraResponsesTest.diagnostic_code}</b></div>}
        {astraResponsesTest.provider_request_id&&<div>شناسه پیگیری سرویس: <b style={{direction:"ltr",unicodeBidi:"isolate"}}>{astraResponsesTest.provider_request_id}</b></div>}
        {astraResponsesTest.provider_message&&<div>پیام سرویس: <b>{astraResponsesTest.provider_message}</b></div>}
        {astraResponsesTest.output_text&&<div>پاسخ مدل: <b>{astraResponsesTest.output_text}</b></div>}
        {astraResponsesTest.usage&&<div>مصرف ثبت‌شده: <b>{JSON.stringify(astraResponsesTest.usage)}</b></div>}
       </div>}
      </div>

      {astraDiagnostic&&<div role="status" style={{display:"grid",gap:5,marginTop:10,paddingTop:9,borderTop:"1px solid #e1eadf",fontSize:11,lineHeight:1.8}}>
       <div>ارتباط با سرویس: <b>{astraDiagnostic.provider_reachable?"برقرار":"ناموفق"}</b></div>
       <div>وضعیت کلید: <b>{astraDiagnostic.credential_accepted?"درخواست با ۴۰۱ رد نشد":"تأیید نشد"}</b></div>
       <div>فهرست مدل‌ها: <b>{astraDiagnostic.model_catalog_readable?"قابل دریافت":"قابل تأیید نیست"}</b></div>
       <div>دسترسی gpt-6-astra: <b>{astraDiagnostic.model_available?"در فهرست این کلید وجود دارد":astraDiagnostic.model_access==="denied_or_not_entitled"?"دسترسی رد شده یا مجوز مدل فعال نیست":"در فهرست این کلید تأیید نشد"}</b></div>
       {astraDiagnostic.http_status&&<div>کد HTTP: <b>{astraDiagnostic.http_status}</b></div>}
       {astraDiagnostic.diagnostic_code&&<div>کد تشخیص: <b>{astraDiagnostic.diagnostic_code}</b></div>}
       <div>درخواست تولیدی/هزینه توکن: <b>{astraDiagnostic.billable_generation_request===false?"انجام نشد":"نامشخص"}</b></div>
      </div>}
     </section>}
     {isAdmin&&<section aria-label="پرسش‌های نیازمند بررسی مالک" style={{margin:"12px 0 16px",padding:14,border:"1px solid #d8e6d4",borderRadius:14,background:"#f7fbf5",color:"#294b31"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:10}}>
       <strong style={{fontSize:13}}>پرسش‌های نیازمند بررسی</strong>
       <span style={{fontSize:11,color:"#58745b"}}>{knowledgeGaps.length.toLocaleString("fa-IR")} مورد باز</span>
      </div>
      {knowledgeGapInboxStatus&&<p role="status" style={{fontSize:11,color:"#8a6330",margin:"0 0 8px"}}>{knowledgeGapInboxStatus}</p>}
      {knowledgeGaps.length===0
       ?<p style={{fontSize:12,lineHeight:1.8,margin:0,color:"#607263"}}>در حال حاضر پرسش ثبت‌شده‌ای برای بررسی مالک وجود ندارد.</p>
       :knowledgeGaps.map(item=><article key={item.id} style={{padding:"10px 0",borderTop:"1px solid #e1eadf"}}>
         <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",marginBottom:5}}>
          <span style={{fontSize:10,fontWeight:700,color:"#54765a"}}>{item.gap_category==="needs_current_research"?"نیازمند تحقیق به‌روز":item.gap_category==="needs_calculation"?"نیازمند محاسبه":item.gap_category==="needs_specialist"?"نیازمند نظر متخصص":item.gap_category==="insufficient_context"?"اطلاعات ناکافی":item.gap_category==="technical_capability"?"نیازمند قابلیت فنی":"شکاف دانشی"}</span>
          <small style={{fontSize:10,color:"#718174"}}>{new Date(item.created_at).toLocaleDateString("fa-IR")}</small>
         </div>
         <strong style={{display:"block",fontSize:12,lineHeight:1.8,color:"#263d2a"}}>{item.question_text_redacted}</strong>
         <p style={{fontSize:11,lineHeight:1.8,margin:"5px 0",color:"#526456"}}>علت ارجاع: {item.reason}</p>
         {item.interim_answer&&<p style={{fontSize:11,lineHeight:1.8,margin:"4px 0",color:"#526456"}}>پاسخ موقت سارینا: {item.interim_answer}</p>}
         {item.research_brief&&<p style={{fontSize:11,lineHeight:1.8,margin:"4px 0",color:"#526456"}}>موضوع بررسی: {item.research_brief}</p>}
         {item.context_excerpt_redacted&&<details style={{fontSize:11,marginTop:5}}><summary style={{cursor:"pointer",color:"#58745b"}}>زمینه کوتاه گفت‌وگو</summary><p style={{whiteSpace:"pre-wrap",lineHeight:1.8}}>{item.context_excerpt_redacted}</p></details>}
        </article>)}
     </section>}
     {welcomeVisible&&<><div className="sarina-welcome-message"><span className="sarina-sparkle"><Sparkles size={15}/></span><strong>{isAdmin?"سلام! به مرکز مدیریت SARINA خوش آمدید 🌱":role==="expert"?"سلام! به فضای تخصصی SARINA خوش آمدید 🌱":"سلام! به SARINA خوش آمدید 🌱"}</strong>{welcomeAudioUrl&&<audio controls autoPlay={false} preload="metadata" src={welcomeAudioUrl} aria-label="پیام خوشامدگویی صوتی سارینا" onPlay={event=>{welcomeAudioPlayedRef.current=true;try{localStorage.setItem("sarina-welcome-played-v1:"+(userId||"anonymous"),"done");}catch{/* Playback remains one-time for this mounted session. */}const current=event.currentTarget;current.closest(".sarina-chat-panel")?.querySelectorAll("audio").forEach(other=>{if(other!==current)other.pause();});}}/>}<p>{isAdmin?"من در پایش سامانه، کاربران و هماهنگی خدمات همراه شما هستم.":role==="expert"?"من در بررسی پرونده‌ها، تصمیم‌های تخصصی و همراهی کشاورزان کنار شما هستم.":role==="organization"?"من برای پیگیری خدمات و همکاری‌های سازمانی در کنار شما هستم.":role==="livestock_keeper"?"من در مدیریت دامداری و فعالیت‌های مزرعه همراه شما هستم.":"من همراه شما در مسیر مراقبت از مزرعه هستم. هر زمان پرسشی داشتید، کافی است با من صحبت کنید."}</p></div>
     {welcomeVisible&&role==="farmer"&&farmerGuideMessages.map(item=><article key={item.id} className={"sarina-guide-message"+(guideReadIds.includes(item.id)?" is-read":" is-unread")}><div className="sarina-guide-message-top"><strong>{item.title}</strong><span>{guideReadIds.includes(item.id)?"خوانده‌شده":"خوانده‌نشده"}</span></div><p>{item.text}</p>{guideAudioUrls[item.id]?<audio controls preload="metadata" src={guideAudioUrls[item.id]} aria-label={"راهنمای صوتی "+item.title} onPlay={event=>{markGuideRead(item.id);const current=event.currentTarget;current.closest(".sarina-chat-panel")?.querySelectorAll("audio").forEach(other=>{if(other!==current)other.pause();});}}/>:<button type="button" className="sarina-guide-audio-button" onClick={()=>{guideAudioTargetRef.current=item.id;setGuideSpeechRequest({id:item.id+":"+(userId||"anonymous"),text:item.text});}}>آماده‌کردن پیام صوتی</button>}<button type="button" className="sarina-guide-read-button" onClick={()=>markGuideRead(item.id)}>{guideReadIds.includes(item.id)?"خوانده شد":"علامت‌گذاری به‌عنوان خوانده‌شده"}</button></article>)} </>}
     {messages.map(message=><div key={message.id} className={"sarina-message "+(message.role==="farmer"?"from-farmer":"from-sarina")+(message.role==="sarina"&&!readMessageIds.includes(String(message.id))?" is-unread":" is-read")}><div className="sarina-message-identity" style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
      {message.role==="farmer"?(currentAvatarUrl?<img loading="lazy" decoding="async" src={currentAvatarUrl} alt="" style={{width:32,height:32,borderRadius:"50%",objectFit:"cover"}}/>:<span style={{width:32,height:32,borderRadius:"50%",display:"grid",placeItems:"center",background:"#edf4eb",color:"#47734e"}}><UserRound size={17}/></span>):<img loading="lazy" decoding="async" src="/sarina-logo.svg" alt="سارینا" style={{width:32,height:32,borderRadius:"50%",objectFit:"contain",background:"#f0f7ed",padding:3}}/>}
      <span style={{display:"grid",gap:2}}><b className="sarina-message-sender">{message.role==="farmer"?(currentDisplayName||"شما"):"SARINA"}</b><small style={{fontSize:10,color:"#718174"}}>{message.role==="farmer"?(role==="expert"?"متخصص":role==="admin"?"مدیر سامانه":role==="organization"?"نماینده سازمان":"کشاورز"):"همراه هوشمند"}</small></span>
     </div>{message.imageUrl&&<img loading="lazy" decoding="async" src={message.imageUrl} alt="تصویر ارسال‌شده در گفتگو" style={{display:"block",maxWidth:"min(100%,320px)",maxHeight:280,objectFit:"contain",borderRadius:12,margin:"6px 0"}}/>}{(message.audioUrls?.length?message.audioUrls:message.audioUrl?[message.audioUrl]:[]).map((audioUrl,index)=><audio key={String(message.id)+"-audio-"+index} controls preload="metadata" src={audioUrl} aria-label={"پیام صوتی "+(index+1)+" از "+(message.role==="farmer"?"شما":"SARINA")} onPlay={event=>{const current=event.currentTarget;current.closest(".sarina-chat-panel")?.querySelectorAll("audio").forEach(other=>{if(other!==current)other.pause();});}}/>)}{message.role==="sarina"?renderSarinaAnswer(message.text):message.text}{message.order&&role==="farmer"&&<section aria-label="جزئیات سفارش کشاورز" style={{marginTop:12,padding:12,border:"1px solid #dce9d9",borderRadius:12,background:"#f7fbf5",display:"grid",gap:8}}>
       <div style={{fontSize:12,lineHeight:1.9}}><b>جزئیات سفارش {message.order.orderNumber}</b><div>{message.order.productName}</div><div><b>مقدار سفارش:</b> {new Intl.NumberFormat("fa-IR",{maximumFractionDigits:3}).format(message.order.quantity)} {message.order.unitLabel}</div><div>خریدار: {message.order.buyerName}{message.order.buyerCity?" · "+message.order.buyerCity:""}</div>{(message.order.buyerContactPhone||message.order.buyerContactEmail)&&<div>راه تماس: {message.order.buyerContactPhone||message.order.buyerContactEmail} ({message.order.buyerContactMethod})</div>}{message.order.deliveryAddress&&<div>نشانی تحویل: {message.order.deliveryAddress}</div>}<div>مبلغ کالا: {new Intl.NumberFormat("fa-IR",{maximumFractionDigits:2}).format(message.order.totalAmount)} {message.order.currency}</div></div>
       {message.order.status==="pending_seller_confirmation"&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" disabled={orderActionBusyId===message.order.orderId} onClick={()=>void respondToMarketOrder(message.order!.orderId,"accept")} style={{border:0,borderRadius:9,padding:"9px 12px",background:"#2f7548",color:"#fff",font:"inherit",cursor:"pointer"}}>{orderActionBusyId===message.order.orderId?"در حال ثبت…":"پذیرش سفارش و ایجاد مأموریت ارسال"}</button><button type="button" disabled={orderActionBusyId===message.order.orderId} onClick={()=>void respondToMarketOrder(message.order!.orderId,"decline")} style={{border:"1px solid #d5dfd3",borderRadius:9,padding:"9px 12px",background:"#fff",color:"#6b3f3f",font:"inherit",cursor:"pointer"}}>عدم امکان تأمین</button></div>}
      </section>}{message.order&&message.order.status!=="pending_seller_confirmation"&&role==="farmer"&&<small className="sarina-read-receipt">وضعیت سفارش: {message.order.status==="awaiting_payment"?"پذیرفته‌شده؛ در انتظار پرداخت":message.order.status==="confirmed"?"پذیرفته‌شده":message.order.status==="cancelled"?"پذیرفته‌نشده":message.order.status}</small>}{message.role==="sarina"&&<small className="sarina-read-receipt">{readMessageIds.includes(String(message.id))?"خوانده‌شده":"خوانده‌نشده"}</small>}</div>)}
     {role==="farmer"&&farmRegistration&&<section aria-label="پیشرفت ثبت مزرعه با سارینا" style={{margin:"12px 0",padding:"12px 14px",border:"1px solid #dce9d9",borderRadius:14,background:"#f7fbf5",color:"#294b31"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:8}}><strong style={{fontSize:13}}>پرونده مزرعه در حال تکمیل</strong><span style={{fontSize:11,color:"#53765a"}}>{farmRegistration.status==="confirmed"?"پرونده اولیه ثبت شده":farmRegistration.status==="ready_for_review"?"آماده بازبینی اولیه":"ثبت تدریجی اطلاعات"}</span></div>
      <div style={{fontSize:12,lineHeight:1.9}}>
       {farmRegistration.draft?.farm?.farm_name&&<div>نام مزرعه: <b>{String(farmRegistration.draft.farm.farm_name)}</b></div>}
       {typeof farmRegistration.draft?.farm?.total_area==="number"&&<div>مساحت اعلام‌شده: <b>{farmRegistration.draft.farm.total_area} {String(farmRegistration.draft.farm.area_unit||"هکتار")}</b></div>}
       {Array.isArray(farmRegistration.draft?.crops)&&farmRegistration.draft.crops.length>0&&<div>کشت‌ها: <b>{farmRegistration.draft.crops.map((x:any)=>String(x.crop_name||"")).filter(Boolean).join("، ")}</b></div>}
       {Array.isArray(farmRegistration.draft?.crops)&&farmRegistration.draft.crops.map((x:any,i:number)=><div key={i} style={{paddingRight:8,color:"#49634c"}}>{x.variety?String(x.variety)+" · ":""}{x.tree_count?String(x.tree_count)+" اصله · ":""}{x.tree_age_years?String(x.tree_age_years)+" سال · ":""}{x.plant_spacing_m?String(x.plant_spacing_m)+" متر فاصله درخت · ":""}{x.row_spacing_m?String(x.row_spacing_m)+" متر فاصله ردیف":" "}</div>)}
       {Array.isArray(farmRegistration.draft?.water_structures)&&farmRegistration.draft.water_structures.length>0&&<div>منابع و سازه‌های آب: <b>{farmRegistration.draft.water_structures.map((x:any)=>String(x.name||x.type||"استخر")).join("، ")}</b></div>}
       {Array.isArray(farmRegistration.draft?.infrastructure)&&farmRegistration.draft.infrastructure.length>0&&<div>بناها و تجهیزات: <b>{farmRegistration.draft.infrastructure.map((x:any)=>String(x.name||"")).join("، ")}</b></div>}
       {Array.isArray(farmRegistration.draft?.map_features)&&farmRegistration.draft.map_features.length>0&&<div>مسیرها و عوارض: <b>{farmRegistration.draft.map_features.map((x:any)=>String(x.name||x.feature_type||"")).join("، ")}</b></div>}
       {farmRegistration.draft?.farm?.soil_description&&<div>خاک: {String(farmRegistration.draft.farm.soil_description)}</div>}
       {farmRegistration.draft?.farm?.water_source_description&&<div>منبع آب: {String(farmRegistration.draft.farm.water_source_description)}</div>}
       {farmRegistration.draft?.farm?.irrigation_notes&&<div>آبیاری: {String(farmRegistration.draft.farm.irrigation_notes)}</div>}
       {typeof farmRegistration.draft?.farm?.export_interest==="boolean"&&<div>علاقه به صادرات: {farmRegistration.draft.farm.export_interest?"بله":"فعلاً خیر"}</div>}
       <div>اطلاعات دریافت‌شده: <b>{farmRegistration.extracted_fields?.length||0}</b> مورد</div>
       {(farmRegistration.missing_fields?.length??0)>0&&<div style={{color:"#6b7058"}}>موارد تکمیل‌نشده: {farmRegistration.missing_fields?.length??0} مورد؛ سارینا آن‌ها را به‌تدریج می‌پرسد.</div>}
       {farmRegistration.status==="ready_for_review"&&<div style={{marginTop:6,fontWeight:600}}>اگر اطلاعات درست است، بنویس: «تأیید و ثبت کن».</div>}
       {farmRegistration.status==="confirmed"&&<div style={{marginTop:6,fontWeight:600}}>پرونده اولیه ثبت شده است؛ مرز و موقعیت دقیق اجزای مزرعه در مرحله نقشه تکمیل می‌شود.</div>}
      </div>
     </section>}
     {role==="farmer"&&farmRegistration?.status==="confirmed"&&(farmRegistration.missing_fields?.length??0)===0&&farmRegistration.farm_id&&farmRegistration.draft?.commercial_plan?.expert_collaboration_interest===true&&<FarmerSpecialistRecommendationPanel sarinaUserId={userId||""} farmId={farmRegistration.farm_id} specialistNeeds={Array.isArray(farmRegistration.draft?.commercial_plan?.specialist_needs)?farmRegistration.draft.commercial_plan.specialist_needs:[]}/>}
     {showNotice&&<div className="sarina-prototype-note">{role==="farmer"?"پیامت در این پیش‌نمایش ثبت شد. اتصال پاسخ‌گوی هوشمند برای این نقش هنوز فعال نشده است.":"گفت‌وگوی عمومی این نقش هنوز به منبع پیام‌رسانی تأییدشده متصل نشده است؛ از نمایش یا ثبت پیام غیرواقعی خودداری می‌شود."}</div>}
    </div>
    <form className={"sarina-chat-compose sarina-chat-compose-unified"+(isAdmin?" sarina-chat-compose-admin":"")} onSubmit={send}>
     {canAttachFarmImage&&pendingImage&&<div className="sarina-chat-image-preview"><img loading="lazy" decoding="async" src={pendingImage.previewUrl} alt="پیش‌نمایش تصویر انتخاب‌شده"/><span>تصویر آماده ارسال است</span><button type="button" onClick={()=>setPendingImage(null)} aria-label="حذف تصویر انتخاب‌شده"><X size={16}/></button></div>}
     {canAttachFarmImage&&imageInputError&&<div className="sarina-chat-inline-error" role="alert">{imageInputError}</div>}
     {canAttachFarmImage&&<input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{display:"none"}} onChange={event=>void chooseChatImage(event.target.files?.[0])}/>}
     <div className="sarina-chat-compose-row">
      {role==="farmer"&&<button className="sarina-chat-attach" type="button" onClick={()=>imageInputRef.current?.click()} disabled={!canAttachFarmImage||busy||!historyLoaded||imagePreparing} aria-label="افزودن عکس مزرعه" title={canAttachFarmImage?"ارسال عکس":"ارسال تصویر برای این پرونده هنوز فعال نیست"}><ImagePlus size={20}/></button>}
      <textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder="پیامت رو برای سارینا بنویس..." aria-label="پیام شما به سارینا" maxLength={2000} rows={1} disabled={busy||!historyLoaded||imagePreparing}/>
      <VoiceMessageControls region={farmRegion} onVoiceMessage={receiveVoiceMessage} onTranscription={receiveTranscription} textToSpeak={guideSpeechRequest?.text} speechMessages={speechQueueRequest?.messages} speechRequestId={speechQueueRequest?.id||guideSpeechRequest?.id} speechLanguage="fa" autoGenerateAudio={Boolean(speechQueueRequest||guideSpeechRequest)} onVoiceReplyAudio={receiveVoiceReplyAudio} onAudioGenerationComplete={()=>{setSpeechQueueRequest(null);if(welcomeAudioTargetRef.current)welcomeAudioTargetRef.current=false;if(guideAudioTargetRef.current){guideAudioTargetRef.current=null;setGuideSpeechRequest(null);}}} disabled={busy||!historyLoaded}/>
      {(draft.trim()||pendingImage)&&<button className="sarina-chat-send" type="submit" disabled={busy||!historyLoaded||imagePreparing} aria-label="ارسال پیام">{imagePreparing||busy?<span className="sarina-chat-spinner"/>:<ArrowUp size={19}/>}</button>}
     </div>
     {status&&<div className="sarina-chat-compose-status" role="status">{status}</div>}
    </form>
    <div className="sarina-chat-foot">{isAdmin?"گفت‌وگوی امن با هوش مرکزی SARINA":"گفت‌وگوی مستقیم با سارینا"} <Leaf size={12}/></div>
    </>}
   </div>
  </section>}
  <div className="sarina-launcher-wrap">
   <button type="button" className="sarina-launcher-copy" onClick={toggleOpen} aria-expanded={open}><span className="sarina-launcher-title">Add to Chat</span><span className="sarina-launcher-subtitle">{isAdmin?"دستیار مدیر":"ارتباط و راهنمایی"}</span></button>
   <button type="button" className={"sarina-launcher-avatar"+(open?" is-open":"")} onClick={toggleOpen} aria-label={open?"بستن مرکز ارتباط":"بازکردن مرکز ارتباط SARINA"} aria-expanded={open}><SarinaCharacter className="sarina-avatar" large/><span className="sarina-online-dot"/></button>
   <span className="sarina-launcher-chevron">{open?<ChevronDown size={15}/>:<MessageCircle size={15}/>}</span>{(unreadCount+unreadMarketCount+(welcomePending?1:0)+(isAdmin?knowledgeGaps.length:0))>0&&<span className="sarina-unread-badge" role="status" aria-label={`${unreadCount+unreadMarketCount+(welcomePending?1:0)+(isAdmin?knowledgeGaps.length:0)} پیام خوانده‌نشده`}>{unreadCount+unreadMarketCount+(welcomePending?1:0)+(isAdmin?knowledgeGaps.length:0)>99?"99+":(unreadCount+unreadMarketCount+(welcomePending?1:0)+(isAdmin?knowledgeGaps.length:0)).toLocaleString("fa-IR")}</span>}
  </div>
 </div>;
}
