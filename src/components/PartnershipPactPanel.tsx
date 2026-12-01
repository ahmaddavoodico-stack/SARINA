import {useEffect,useState} from "react";
import {CalendarDays,CheckCircle2,Clock3,FileText,Handshake,Wallet} from "lucide-react";
import {supabase} from "../lib/supabase";

type Pact={
 id:string;contract_code:string;title:string;description:string;status:string;service_type:string;
 pricing_model:string;base_amount:number|string;currency_code:string;payment_schedule:Record<string,unknown>;
 result_definition:Record<string,unknown>;terms_snapshot:Record<string,unknown>;version:number;
 start_at:string|null;end_at:string|null;proposed_at:string|null;farmer_accepted_at:string|null;
 expert_accepted_at:string|null;created_at:string;
};
const db=supabase as any;
const statusText:Record<string,string>={draft:"پیش‌نویس",proposed:"پیشنهاد برای بررسی",accepted:"توافق دوطرفه ثبت شده",active:"در حال اجرا",completed:"پایان‌یافته",cancelled:"لغوشده",disputed:"در حال رسیدگی به اختلاف",expired:"منقضی‌شده"};
const date=(v:string|null)=>v?new Date(v).toLocaleDateString("fa-IR"):"ثبت نشده";
const money=(amount:number|string,currency:string)=>new Intl.NumberFormat("fa-IR",{maximumFractionDigits:2}).format(Number(amount||0))+" "+currency.trim();
function valueText(value:unknown):string{
 if(value===null||value===undefined||value==="")return "";
 if(typeof value==="string"||typeof value==="number"||typeof value==="boolean")return String(value);
 if(Array.isArray(value))return value.map(valueText).filter(Boolean).join("، ");
 if(typeof value==="object")return Object.entries(value as Record<string,unknown>).map(([k,v])=>valueText(v)?k.replaceAll("_"," ")+": "+valueText(v):"").filter(Boolean).join(" · ");
 return "";
}
function pick(source:Record<string,unknown>,keys:string[],fallback=""){
 for(const key of keys){const text=valueText(source?.[key]);if(text)return text;}
 return fallback;
}
function Section({title,icon:Icon,children}:{title:string;icon:any;children:string}){
 return <article style={{border:"1px solid #e5ece5",borderRadius:12,padding:12,minWidth:0}}>
  <div style={{display:"flex",alignItems:"center",gap:7,fontWeight:700,marginBottom:6}}><Icon size={16} color="#43834e"/>{title}</div>
  <p style={{margin:0,lineHeight:1.9,whiteSpace:"pre-wrap",overflowWrap:"anywhere",color:children?"inherit":"#7b857b"}}>{children||"این مورد هنوز در پیشنهاد همکاری مشخص نشده است."}</p>
 </article>;
}
export default function PartnershipPactPanel({requestId}:{requestId:string}){
 const [pacts,setPacts]=useState<Pact[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let alive=true;
  const load=async()=>{
   if(!supabase){if(alive)setLoading(false);return;}
   setLoading(true);setError("");
   const {data,error}=await db.from("service_contracts")
    .select("id,contract_code,title,description,status,service_type,pricing_model,base_amount,currency_code,payment_schedule,result_definition,terms_snapshot,version,start_at,end_at,proposed_at,farmer_accepted_at,expert_accepted_at,created_at")
    .eq("source_request_id",requestId).order("created_at",{ascending:false}).limit(5);
   if(!alive)return;
   if(error){setError("وضعیت پیمان به دلیل محدودیت دسترسی یا اتصال بارگذاری نشد.");setPacts([]);}
   else setPacts((data||[]) as Pact[]);
   setLoading(false);
  };
  void load();
  return()=>{alive=false;};
 },[requestId]);
 if(loading)return <section className="expert-panel" dir="rtl"><div className="specialist-workflow-kicker">پیمان همکاری</div><p>در حال بررسی توافق‌های مرتبط با این پرونده...</p></section>;
 if(error)return <section className="expert-panel" dir="rtl"><div className="specialist-workflow-kicker">پیمان همکاری</div><p role="status">{error}</p></section>;
 const pact=pacts[0];
 if(!pact)return <section className="expert-panel" dir="rtl" style={{border:"1px solid #dce9dc",background:"linear-gradient(135deg,#fbfefb,#f2f8f1)"}}>
  <div style={{display:"flex",alignItems:"center",gap:9,color:"#28623a"}}><Handshake size={21}/><div><span className="specialist-workflow-kicker">همکاری حرفه‌ای و شفاف</span><h3 style={{margin:"3px 0"}}>پیمان همکاری SARINA</h3></div></div>
  <p style={{lineHeight:1.9,marginBottom:8}}>این پرونده در مرحله مطالعه مزرعه و بررسی اولیه است. اگر برای ادامه کار به همکاری مستمر نیاز باشد، پیشنهاد متخصص در همین‌جا به شکل روشن و قابل فهم نمایش داده می‌شود.</p>
  <small style={{color:"#657665"}}>درخواست مطالعه به‌تنهایی قرارداد یا تعهد مالی ایجاد نمی‌کند.</small>
 </section>;
 const snapshot=pact.terms_snapshot||{};
 const payment=pact.payment_schedule||{};
 const result=pact.result_definition||{};
 const goal=pick(snapshot,["shared_goal","goal","objective","purpose","service_goal"],pact.description);
 const expert=pick(snapshot,["expert_responsibilities","expert_duties","scope","included_services","deliverables","services"]);
 const farmer=pick(snapshot,["farmer_responsibilities","farmer_duties","client_responsibilities"]);
 const schedule=pick(snapshot,["schedule","timeline","milestones","work_plan"],[pact.start_at&&"شروع: "+date(pact.start_at),pact.end_at&&"پایان: "+date(pact.end_at)].filter(Boolean).join(" · "));
 const paymentText=pick(payment,["summary","description","terms","installments","milestones"],valueText(payment));
 const results=pick(result,["metric","success_criteria","measurement","expected_outcome","description"],valueText(result));
 const accepted=pact.status==="accepted"||pact.status==="active"||pact.status==="completed";
 return <section className="expert-panel" dir="rtl" style={{border:"1px solid #dce9dc"}}>
  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,flexWrap:"wrap"}}>
   <div style={{display:"flex",alignItems:"center",gap:9,color:"#28623a"}}><Handshake size={22}/><div><span className="specialist-workflow-kicker">توافق مشترک کشاورز و متخصص</span><h3 style={{margin:"3px 0"}}>{pact.title||"پیمان همکاری"}</h3><small style={{color:"#718071"}}>{pact.contract_code} · نسخه {pact.version}</small></div></div>
   <span style={{borderRadius:20,padding:"5px 10px",background:accepted?"#e8f4e8":"#f2f3ed",color:accepted?"#28623a":"#656d5d",fontSize:12,fontWeight:700}}>{statusText[pact.status]||pact.status}</span>
  </div>
  <p style={{lineHeight:1.9}}>{pact.description||"شرح تکمیلی در نسخه توافق ثبت نشده است."}</p>
  <div className="specialist-detail-metrics">
   <article><small>مبلغ توافق</small><b>{money(pact.base_amount,pact.currency_code)}</b></article>
   <article><small>شروع همکاری</small><b>{date(pact.start_at)}</b></article>
   <article><small>پایان همکاری</small><b>{date(pact.end_at)}</b></article>
  </div>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,230px),1fr))",gap:10,marginTop:12}}>
   <Section title="هدف مشترک" icon={CheckCircle2}>{goal}</Section>
   <Section title="مسئولیت متخصص" icon={FileText}>{expert}</Section>
   <Section title="مسئولیت کشاورز" icon={CheckCircle2}>{farmer}</Section>
   <Section title="برنامه زمانی" icon={CalendarDays}>{schedule}</Section>
   <Section title="هزینه و پرداخت" icon={Wallet}>{[money(pact.base_amount,pact.currency_code),paymentText].filter(Boolean).join(" · ")}</Section>
   <Section title="نتایج و معیار ارزیابی" icon={Clock3}>{results}</Section>
  </div>
  <div style={{marginTop:12,padding:12,borderRadius:10,background:"#f7faf6",lineHeight:1.9}}>
   <b>تأیید دوطرفه</b>
   <div>متخصص: {pact.expert_accepted_at?"تأیید ثبت شده":"در انتظار تأیید"}</div>
   <div>کشاورز: {pact.farmer_accepted_at?"تأیید ثبت شده":"در انتظار تأیید"}</div>
   <small style={{color:"#687568"}}>وضعیت پرداخت جدا از پذیرش پیمان است و فقط از سوابق مالی تأییدشده نمایش داده می‌شود.</small>
  </div>
 </section>;
}
