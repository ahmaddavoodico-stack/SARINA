import {useEffect,useState} from "react";
import {CalendarDays,CheckCircle2,Clock3,FileText,Handshake,Wallet,Send} from "lucide-react";
import {supabase} from "../lib/supabase";

type Pact={
 id:string;contract_code:string;title:string;description:string;status:string;service_type:string;
 pricing_model:string;base_amount:number|string;currency_code:string;payment_schedule:Record<string,unknown>;
 result_definition:Record<string,unknown>;terms_snapshot:Record<string,unknown>;version:number;
 start_at:string|null;end_at:string|null;proposed_at:string|null;farmer_accepted_at:string|null;
 expert_accepted_at:string|null;created_at:string;
};
type OfferForm={
 title:string;description:string;shared_goal:string;expert_responsibilities:string;
 farmer_responsibilities:string;schedule:string;payment_terms:string;results:string;
 limitations:string;pricing_model:string;currency_code:string;base_amount:string;
 start_at:string;end_at:string;
};
const initialOffer:OfferForm={
 title:"پیشنهاد همکاری تخصصی",description:"",shared_goal:"",expert_responsibilities:"",
 farmer_responsibilities:"",schedule:"",payment_terms:"",results:"",limitations:"",
 pricing_model:"fixed_fee",currency_code:"IRR",base_amount:"0",start_at:"",end_at:""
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
export default function PartnershipPactPanel({requestId,canCreateOffer=false,canAccept=false,partyRole}:{requestId:string;canCreateOffer?:boolean;canAccept?:boolean;partyRole?:"farmer"|"expert"}){
 const [pacts,setPacts]=useState<Pact[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [studyReportSubmitted,setStudyReportSubmitted]=useState(false);
 const [offer,setOffer]=useState<OfferForm>(initialOffer),[saving,setSaving]=useState(false),[notice,setNotice]=useState(""),[reviewing,setReviewing]=useState(false);
 async function load(){
  if(!supabase){setLoading(false);return;}
  setLoading(true);setError("");
  const [contractResult,reportResult]=await Promise.all([
   db.from("service_contracts").select("id,contract_code,title,description,status,service_type,pricing_model,base_amount,currency_code,payment_schedule,result_definition,terms_snapshot,version,start_at,end_at,proposed_at,farmer_accepted_at,expert_accepted_at,created_at").eq("source_request_id",requestId).order("created_at",{ascending:false}).limit(5),
   db.from("expert_request_reports").select("id,created_at").eq("request_id",requestId).order("created_at",{ascending:false}).limit(1),
  ]);
  if(contractResult.error){setError("وضعیت پیمان به دلیل محدودیت دسترسی یا اتصال بارگذاری نشد.");setPacts([]);}
  else setPacts((contractResult.data||[]) as Pact[]);
  setStudyReportSubmitted(!reportResult.error&&Boolean(reportResult.data?.length));
  setLoading(false);
 }
 useEffect(()=>{void load();},[requestId]);
 function change<K extends keyof OfferForm>(key:K,value:OfferForm[K]){setOffer(old=>({...old,[key]:value}));}
 async function submitOffer(e:React.FormEvent){
  e.preventDefault();
  if(!supabase||!canCreateOffer||saving)return;
  if(!reviewing){setReviewing(true);return;}
  setSaving(true);setNotice("");
  const payload={
   ...offer,
   base_amount:Number(offer.base_amount),
   start_at:offer.start_at,
   end_at:offer.end_at
  };
  const {data,error}=await supabase.functions.invoke("sarina-contract-workflow",{
   body:{action:"create_offer",request_id:requestId,offer:payload}
  });
  setSaving(false);
  if(error||!data?.ok){
   const reason=data?.message||error?.message||"پیشنهاد ثبت نشد.";
   setNotice(reason.includes("open_offer")?"برای این پرونده یک پیشنهاد یا پیمان باز وجود دارد. ابتدا همان مورد را بررسی کنید.":reason.includes("verified_assigned_expert")?"فقط متخصص تأییدشده و پذیرفته‌شده در همین پرونده می‌تواند پیشنهاد ارسال کند.":"ارسال پیشنهاد انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.");
   return;
  }
  setNotice("پیشنهاد همکاری ثبت و برای بررسی کشاورز ارسال شد. هنوز هیچ تعهد یا پرداختی ایجاد نشده است.");
  setOffer(initialOffer);setReviewing(false);
  await load();
 }
 async function saveDraft(){
  if(!supabase||!canCreateOffer||saving)return;
  setSaving(true);setNotice("");
  const {data,error}=await supabase.functions.invoke("sarina-contract-workflow",{
   body:{action:"save_draft",request_id:requestId,offer:{...offer,base_amount:Number(offer.base_amount)}}
  });
  setSaving(false);
  if(error||!data?.ok){setNotice("ذخیره پیش‌نویس انجام نشد؛ اطلاعات پیشنهاد را بررسی کنید.");return;}
  setNotice("پیش‌نویس پیمان در همین پرونده ذخیره شد؛ هنوز برای کشاورز ارسال نشده است.");
  await load();
 }
 async function acceptPact(contractId:string){
  if(!supabase||!canAccept||saving)return;
  setSaving(true);setNotice("");
  const {data,error}=await supabase.functions.invoke("sarina-contract-workflow",{
   body:{action:"accept",contract_id:contractId}
  });
  setSaving(false);
  if(error||!data?.ok){setNotice("ثبت تأیید انجام نشد؛ دسترسی و وضعیت نسخه پیمان را بررسی کنید.");return;}
  setNotice(data.status==="accepted"?"توافق دوطرفه ثبت شد. پرداخت همچنان از مسیر مالی جداگانه پیگیری می‌شود.":"تأیید شما ثبت شد؛ پیمان تا تأیید طرف دیگر در وضعیت پیشنهاد باقی می‌ماند.");
  await load();
 }
 async function submitDraft(contractId:string){
  if(!supabase||!canCreateOffer||saving)return;
  setSaving(true);setNotice("");
  const {data,error}=await supabase.functions.invoke("sarina-contract-workflow",{
   body:{action:"propose",contract_id:contractId}
  });
  setSaving(false);
  if(error||!data?.ok){setNotice("ارسال پیش‌نویس انجام نشد؛ دسترسی متخصص و وضعیت پرونده را بررسی کنید.");return;}
  setNotice("پیشنهاد برای بررسی کشاورز ارسال شد؛ هنوز هیچ پذیرش یا تعهد مالی ثبت نشده است.");
  await load();
 }
 if(loading)return <section className="expert-panel" dir="rtl"><div className="specialist-workflow-kicker">پیمان همکاری</div><p>در حال بررسی توافق‌های مرتبط با این پرونده...</p></section>;
 if(error)return <section className="expert-panel" dir="rtl"><div className="specialist-workflow-kicker">پیمان همکاری</div><p role="status">{error}</p></section>;
 const pact=pacts[0];
 if(!pact)return <section className="expert-panel" dir="rtl" style={{border:"1px solid #dce9dc",background:"linear-gradient(135deg,#fbfefb,#f2f8f1)"}}>
  <div style={{display:"flex",alignItems:"center",gap:9,color:"#28623a"}}><Handshake size={21}/><div><span className="specialist-workflow-kicker">همکاری حرفه‌ای و شفاف</span><h3 style={{margin:"3px 0"}}>پیمان همکاری SARINA</h3></div></div>
  <p style={{lineHeight:1.9,marginBottom:8}}>این پرونده در مرحله مطالعه مزرعه و بررسی اولیه است. اگر برای ادامه کار به همکاری مستمر نیاز باشد، پیشنهاد متخصص در همین‌جا به شکل روشن و قابل فهم نمایش داده می‌شود.</p>
  <small style={{color:"#657665"}}>درخواست مطالعه به‌تنهایی قرارداد یا تعهد مالی ایجاد نمی‌کند.</small>
  {canCreateOffer&&!studyReportSubmitted&&<div style={{marginTop:14,padding:12,borderRadius:12,background:"#f5f8f3",color:"#657665",fontSize:13,lineHeight:1.9}}>پیشنهاد همکاری پس از مطالعه مزرعه و ثبت گزارش اولیه متخصص فعال می‌شود. در حال حاضر هنوز گزارش مطالعه‌ای در این پرونده ثبت نشده است.</div>}
  {canCreateOffer&&studyReportSubmitted&&<form onSubmit={submitOffer} style={{marginTop:16,borderTop:"1px solid #dce9dc",paddingTop:14,display:"grid",gap:11}}>
   <div><h4 style={{margin:"0 0 4px",color:"#28623a"}}>ساخت پیشنهاد همکاری</h4><p style={{margin:0,fontSize:13,lineHeight:1.8,color:"#657665"}}>پیشنهاد را با جزئیات روشن تکمیل و پیش از ارسال مرور کنید. کشاورز جداگانه تصمیم می‌گیرد و هیچ پذیرش خودکاری انجام نمی‌شود.</p></div>
   {!reviewing?<>
   <label style={{display:"grid",gap:5}}>عنوان همکاری<input value={offer.title} onChange={e=>change("title",e.target.value)} minLength={3} maxLength={180} required /></label>
   <label style={{display:"grid",gap:5}}>شرح کوتاه<textarea value={offer.description} onChange={e=>change("description",e.target.value)} rows={2} maxLength={3000} placeholder="خلاصه دامنه این همکاری..." /></label>
   <label style={{display:"grid",gap:5}}>۱. هدف مشترک<textarea value={offer.shared_goal} onChange={e=>change("shared_goal",e.target.value)} rows={2} required placeholder="قرار است با این همکاری به چه هدفی برسیم؟" /></label>
   <label style={{display:"grid",gap:5}}>۲. مسئولیت متخصص<textarea value={offer.expert_responsibilities} onChange={e=>change("expert_responsibilities",e.target.value)} rows={3} required placeholder="خدمات، بررسی‌ها و تحویل‌دادنی‌های متخصص..." /></label>
   <label style={{display:"grid",gap:5}}>۳. مسئولیت کشاورز<textarea value={offer.farmer_responsibilities} onChange={e=>change("farmer_responsibilities",e.target.value)} rows={2} required placeholder="اقدامات و اطلاعاتی که از کشاورز لازم است..." /></label>
   <label style={{display:"grid",gap:5}}>۴. برنامه زمانی<textarea value={offer.schedule} onChange={e=>change("schedule",e.target.value)} rows={2} required placeholder="مراحل، زمان بازبینی و نقاط تحویل..." /></label>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:9}}>
    <label style={{display:"grid",gap:5}}>شروع همکاری<input type="date" value={offer.start_at} onChange={e=>change("start_at",e.target.value)} required /></label>
    <label style={{display:"grid",gap:5}}>پایان همکاری<input type="date" value={offer.end_at} onChange={e=>change("end_at",e.target.value)} min={offer.start_at||undefined} required /></label>
   </div>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:9}}>
    <label style={{display:"grid",gap:5}}>مدل هزینه<select value={offer.pricing_model} onChange={e=>change("pricing_model",e.target.value)}><option value="fixed_fee">مبلغ ثابت</option><option value="milestone">مرحله‌ای</option><option value="subscription">دوره‌ای</option><option value="per_use">به‌ازای خدمت</option><option value="result_based">وابسته به نتیجه</option><option value="hybrid">ترکیبی</option></select></label>
    <label style={{display:"grid",gap:5}}>مبلغ کل<input type="number" min="0" step="0.01" value={offer.base_amount} onChange={e=>change("base_amount",e.target.value)} required /></label>
    <label style={{display:"grid",gap:5}}>واحد پول (کد سه‌حرفی)<input value={offer.currency_code} onChange={e=>change("currency_code",e.target.value.toUpperCase().slice(0,3))} minLength={3} maxLength={3} required /></label>
   </div>
   <label style={{display:"grid",gap:5}}>۵. شرایط پرداخت<textarea value={offer.payment_terms} onChange={e=>change("payment_terms",e.target.value)} rows={2} required placeholder="زمان و روش پرداخت، پیش‌پرداخت یا پرداخت مرحله‌ای..." /></label>
   <label style={{display:"grid",gap:5}}>۶. نتیجه و معیار ارزیابی<textarea value={offer.results} onChange={e=>change("results",e.target.value)} rows={2} required placeholder="چه خروجی‌هایی تحویل می‌شود و چگونه ارزیابی می‌شوند؟" /></label>
   <label style={{display:"grid",gap:5}}>محدودیت‌ها و عوامل خارج از کنترل<textarea value={offer.limitations} onChange={e=>change("limitations",e.target.value)} rows={2} required placeholder="وابستگی به آب‌وهوا، کیفیت آب، اجرای عملیات و سایر عوامل..." /></label>
   
  </>:<div style={{display:"grid",gap:9,border:"1px solid #cfe0cf",borderRadius:12,padding:12,background:"#fff"}}>
   <h4 style={{margin:0,color:"#28623a"}}>بازبینی نهایی پیشنهاد پیش از ارسال</h4>
   <b>{offer.title}</b>
   <p style={{margin:0,lineHeight:1.8}}>{offer.description||"بدون شرح کوتاه"}</p>
   <div style={{display:"grid",gap:7}}>{[
    ["هدف مشترک",offer.shared_goal],["مسئولیت متخصص",offer.expert_responsibilities],["مسئولیت کشاورز",offer.farmer_responsibilities],["برنامه زمانی",offer.schedule],["شرایط پرداخت",offer.payment_terms],["نتیجه و معیار ارزیابی",offer.results],["محدودیت‌ها",offer.limitations]
   ].map(([label,value])=><div key={label} style={{paddingBottom:7,borderBottom:"1px solid #edf1ed"}}><b>{label}</b><p style={{margin:"3px 0 0",lineHeight:1.8,whiteSpace:"pre-wrap"}}>{value}</p></div>)}</div>
   <div><b>هزینه:</b> {money(offer.base_amount,offer.currency_code)} · <b>مدت:</b> {offer.start_at} تا {offer.end_at}</div>
   <button type="button" className="expert-small-button" onClick={()=>setReviewing(false)}>بازگشت به ویرایش</button>
  </div>}
  {notice&&<p role="status" style={{margin:0,lineHeight:1.8,color:notice.startsWith("پیشنهاد همکاری ثبت")?"#28623a":"#9b4a31"}}>{notice}</p>}
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="expert-small-button" disabled={saving} onClick={()=>void saveDraft()}>ذخیره پیش‌نویس</button><button type="submit" className="expert-primary" disabled={saving}>{saving?"در حال ثبت پیشنهاد...":<><Send size={15}/> {reviewing?"تأیید نهایی و ارسال پیشنهاد":"بازبینی نهایی پیشنهاد"}</>}</button></div>
   <small style={{color:"#657665",lineHeight:1.8}}>کارمزد پلتفرم در این مرحله صفر است. ثبت پیشنهاد به‌تنهایی قرارداد پذیرفته‌شده، فاکتور یا پرداخت ایجاد نمی‌کند.</small>
  </form>}
 </section>;
 const snapshot=pact.terms_snapshot||{};
 const payment=pact.payment_schedule||{};
 const result=pact.result_definition||{};
 const goal=pick(snapshot,["shared_goal","goal","objective","purpose","service_goal"],pact.description);
 const expert=pick(snapshot,["expert_responsibilities","expert_duties","scope","included_services","deliverables","services"]);
 const farmer=pick(snapshot,["farmer_responsibilities","farmer_duties","client_responsibilities"]);
 const schedule=pick(snapshot,["schedule","timeline","milestones","work_plan"],[pact.start_at&&"شروع: "+date(pact.start_at),pact.end_at&&"پایان: "+date(pact.end_at)].filter(Boolean).join(" · "));
 const paymentText=pick(payment,["summary","description","terms","installments","milestones"],valueText(payment));
 const results=pick(result,["description","metric","success_criteria","measurement","expected_outcome"],valueText(result));
 const limitations=pick(result,["limitations"]);
 const accepted=pact.status==="accepted"||pact.status==="active"||pact.status==="completed";
 return <section className="expert-panel" dir="rtl" style={{border:"1px solid #dce9dc"}}>
  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,flexWrap:"wrap"}}>
   <div style={{display:"flex",alignItems:"center",gap:9,color:"#28623a"}}><Handshake size={22}/><div><span className="specialist-workflow-kicker">توافق مشترک کشاورز و متخصص</span><h3 style={{margin:"3px 0"}}>{pact.title||"پیمان همکاری"}</h3><small style={{color:"#718071"}}>{pact.contract_code} · نسخه {pact.version}</small></div></div>
   <span style={{borderRadius:20,padding:"5px 10px",background:accepted?"#e8f4e8":"#f2f3ed",color:accepted?"#28623a":"#656d5d",fontSize:12,fontWeight:700}}>{statusText[pact.status]||pact.status}</span>
  </div>
  <p style={{lineHeight:1.9}}>{pact.description||"شرح تکمیلی در نسخه توافق ثبت نشده است."}</p>
  {notice&&<p role="status" style={{lineHeight:1.8,color:"#28623a"}}>{notice}</p>}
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
   <Section title="نتایج و معیار ارزیابی" icon={Clock3}>{[results,limitations&&"محدودیت‌ها: "+limitations].filter(Boolean).join("\n")}</Section>
  </div>
  {pact.status==="draft"&&canCreateOffer&&<div style={{marginTop:12,padding:12,borderRadius:10,border:"1px solid #dce9dc",background:"#fbfefb"}}><b>پیش‌نویس ذخیره‌شده</b><p style={{margin:"4px 0 10px",lineHeight:1.8}}>جزئیات بالا را یک‌بار دیگر مرور کنید. با ارسال، پیشنهاد برای تصمیم مستقل کشاورز نمایش داده می‌شود و هنوز قرارداد پذیرفته‌شده یا پرداخت ایجاد نمی‌شود.</p><button type="button" className="expert-primary" disabled={saving} onClick={()=>void submitDraft(pact.id)}>{saving?"در حال ارسال...":<><Send size={15}/> ارسال پیشنهاد به کشاورز</>}</button></div>}
  {pact.status==="proposed"&&canAccept&&partyRole&&<div style={{marginTop:12,padding:12,borderRadius:10,border:"1px solid #dce9dc",background:"#fbfefb",lineHeight:1.9}}><b>تصمیم درباره نسخه {pact.version}</b><p style={{margin:"4px 0 10px"}}>پیش از تأیید، شش بخش پیمان و مبلغ را مرور کنید. پذیرش شما فقط برای همین نسخه ثبت می‌شود و توافق نهایی پس از تأیید مستقل هر دو طرف شکل می‌گیرد.</p>{(partyRole==="farmer"?pact.farmer_accepted_at:pact.expert_accepted_at)?<span style={{color:"#28623a"}}>تأیید شما برای این نسخه ثبت شده است؛ منتظر تأیید طرف دیگر هستیم.</span>:<button type="button" className="expert-primary" disabled={saving} onClick={()=>void acceptPact(pact.id)}>{saving?"در حال ثبت تأیید...":partyRole==="farmer"?"پذیرش این نسخه از پیمان":"تأیید نهایی متخصص"}</button>}<small style={{display:"block",marginTop:8,color:"#687568"}}>ثبت تأیید، به‌تنهایی به معنی پرداخت وجه نیست. در صورت توافق دوطرفه، سوابق مالی جداگانه ایجاد می‌شود.</small></div>}
  <div style={{marginTop:12,padding:12,borderRadius:10,background:"#f7faf6",lineHeight:1.9}}>
   <b>تأیید دوطرفه</b>
   <div>متخصص: {pact.expert_accepted_at?"تأیید ثبت شده":"در انتظار تأیید"}</div>
   <div>کشاورز: {pact.farmer_accepted_at?"تأیید ثبت شده":"در انتظار تأیید"}</div>
   <small style={{color:"#687568"}}>وضعیت پرداخت جدا از پذیرش پیمان است و فقط از سوابق مالی تأییدشده نمایش داده می‌شود.</small>
  </div>
 </section>;
}
