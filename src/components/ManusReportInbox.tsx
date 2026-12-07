import {useCallback,useEffect,useState} from "react";
import {AlertTriangle,CheckCircle2,Clock3,ExternalLink,FileText,PackageCheck,RefreshCw,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

type Mission={id:string;external_task_id:string;external_task_url:string;title:string;specialist_role:string;domain:string;status:string;draft_id:string|null;catalog_task_id:string|null;created_at:string;report_received_at:string|null;has_research_report:boolean;has_catalog_result:boolean};
type Source={title:string;url:string;publisher?:string;accessed_at?:string};
type Check={code:string;label:string;state:string;detail:string};
type ResearchReport={id:string;title:string;market_scope:string;summary:string;findings:string[];sources:Source[];recommendations:string[];status:string;created_at:string;external_mission_id:string|null;produce_offer_id:string|null;analysis:{review_status:string;source_count:number;valid_https_source_count:number;finding_count:number;recommendation_count:number;checks:Check[];note:string}};
type CatalogTask={id:string;status:string;catalog_title:string|null;catalog_summary:string|null;catalog_content:Record<string,unknown>;quality_notes:string[];created_at:string;updated_at:string;completed_at:string|null;last_activity_at:string|null;attempt_count:number;external_task_id:string|null;external_task_url:string|null;error_code:string|null;error_message:string|null};
type Inbox={ok:boolean;generated_at:string;missions:Mission[];research_reports:ResearchReport[];catalog_tasks:CatalogTask[]};

const missionLabels:Record<string,string>={awaiting_report:"در انتظار گزارش",submitted_external:"ارسال‌شده به Manus",draft_received:"گزارش دریافت شده",owner_review:"آماده بررسی شما",accepted:"تأییدشده",rejected:"ردشده",failed:"ناموفق",waiting_for_input:"منتظر اطلاعات تکمیلی",stopped:"متوقف‌شده"};
const taskLabels:Record<string,string>={queued:"در صف اجرا",dispatching:"در حال ارسال",dispatched:"ارسال‌شده به Manus",in_progress:"در حال انجام",waiting_for_input:"منتظر اطلاعات تکمیلی",awaiting_draft:"در انتظار پیش‌نویس",draft_ready:"پیش‌نویس آماده بررسی",approved:"تأییدشده",revision_requested:"نیازمند اصلاح",rejected:"ردشده",failed:"ناموفق"};
const stateLabel:Record<string,string>={good:"مناسب",limited:"محدود",missing:"ناقص",present:"ثبت شده",human_review:"نیازمند بررسی انسانی"};

function dateLabel(value:string|null|undefined){return value?new Date(value).toLocaleString("fa-IR"):"—";}
function statusTone(status:string){return ["draft_ready","draft_received","owner_review","approved"].includes(status)?"#2d6a42":status==="failed"||status==="rejected"?"#a33b32":"#7b6a36";}

export default function ManusReportInbox(){
 const[data,setData]=useState<Inbox|null>(null);
 const[loading,setLoading]=useState(true);
 const[error,setError]=useState("");
 const[expanded,setExpanded]=useState<string|null>(null);
 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال پایگاه داده در دسترس نیست.");setLoading(false);return;}
  setLoading(true);setError("");
  const{data:result,error:invokeError}=await supabase.functions.invoke("sarina-manus-report-inbox",{body:{}});
  if(invokeError||!result?.ok){setError(typeof result?.code==="string"?result.code:"دریافت گزارش‌های Manus انجام نشد.");setLoading(false);return;}
  setData(result as Inbox);setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 const reports=data?.research_reports??[];
 const tasks=data?.catalog_tasks??[];
 const missions=data?.missions??[];
 return <section className="panel" dir="rtl" style={{padding:20,display:"grid",gap:16}}>
  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
   <div><span className="eyebrow">SARINA · MANUS REPORTS</span><h2 style={{margin:"4px 0"}}>گزارش‌ها و نتایج Manus</h2><p style={{margin:0,color:"var(--muted,#64748b)",lineHeight:1.8}}>گزارش‌های مأموریت‌های شما، همراه با بررسی ساختار شواهد و وضعیت پیگیری.</p></div>
   <button className="admin-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> به‌روزرسانی</button>
  </div>
  {error&&<div className="admin-alert error" role="alert">{error}</div>}
  {loading&&!data?<div className="admin-empty">در حال دریافت گزارش‌ها از SARINA...</div>:<>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:10}}>
    {[["مأموریت‌ها",missions.length],["گزارش پژوهشی",reports.length],["کاتالوگ‌ها",tasks.filter(x=>!!x.catalog_title).length],["نیازمند بررسی",reports.length+tasks.filter(x=>x.status==="draft_ready").length]].map(([label,value])=><div key={String(label)} style={{border:"1px solid var(--border,#dce5dc)",borderRadius:12,padding:12}}><small style={{display:"block",color:"var(--muted,#64748b)"}}>{label}</small><strong style={{fontSize:23}}>{Number(value).toLocaleString("fa-IR")}</strong></div>)}
   </div>
   <div>
    <h3 style={{margin:"4px 0 10px"}}><FileText size={17} style={{verticalAlign:"middle"}}/> گزارش‌های پژوهشی</h3>
    {reports.length===0?<div className="admin-empty">هنوز گزارش پژوهشی به نام مأموریت‌های حساب شما ذخیره نشده است. توقف مأموریت به‌تنهایی به معنی دریافت گزارش نیست.</div>:reports.map(report=><article key={report.id} style={{border:"1px solid var(--border,#dce5dc)",borderRadius:13,padding:14,marginBottom:10}}>
     <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><div><strong>{report.title}</strong><div><small>{report.market_scope} · {dateLabel(report.created_at)}</small></div></div><span className="admin-status-chip" style={{color:statusTone(report.status)}}>{report.status==="pending_review"?"پیش‌نویس خصوصی · منتظر بررسی":report.status}</span></div>
     <p style={{lineHeight:1.9,whiteSpace:"pre-wrap"}}>{report.summary}</p>
     <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><span className="admin-status-chip">منابع: {report.analysis.source_count}</span><span className="admin-status-chip">یافته‌ها: {report.analysis.finding_count}</span><span className="admin-status-chip">پیشنهادها: {report.analysis.recommendation_count}</span></div>
     <button style={{marginTop:12}} onClick={()=>setExpanded(expanded===report.id?null:report.id)}>{expanded===report.id?"بستن جزئیات":"مشاهده گزارش و تحلیل SARINA"}</button>
     {expanded===report.id&&<div style={{marginTop:14,lineHeight:1.9}}>
      <h4>یافته‌ها</h4><ul>{report.findings.map((item,i)=><li key={i}>{item}</li>)}</ul>
      <h4>منابع گزارش</h4>{report.sources.length?<ul>{report.sources.map((source,i)=><li key={i}><a href={source.url} target="_blank" rel="noreferrer">{source.title||source.url}</a>{source.publisher?" · "+source.publisher:""}{source.accessed_at?" · "+source.accessed_at:""}</li>)}</ul>:<p>منبعی ثبت نشده است.</p>}
      <h4>پیشنهادها</h4><ul>{report.recommendations.map((item,i)=><li key={i}>{item}</li>)}</ul>
      <div style={{border:"1px solid var(--border,#dce5dc)",borderRadius:12,padding:12,marginTop:12}}>
       <strong><ShieldCheck size={16} style={{verticalAlign:"middle"}}/> بررسی ساختاری SARINA</strong>
       <div style={{display:"grid",gap:8,marginTop:10}}>{report.analysis.checks.map(check=><div key={check.code} style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><span>{check.label}: {check.detail}</span><small style={{color:check.state==="good"||check.state==="present"?"#2d6a42":"#8a6b35"}}>{stateLabel[check.state]??check.state}</small></div>)}</div>
       <p style={{fontSize:12,color:"var(--muted,#64748b)",marginBottom:0}}><AlertTriangle size={14} style={{verticalAlign:"middle"}}/> {report.analysis.note}</p>
      </div>
     </div>}
    </article>)}
   </div>
   <div>
    <h3 style={{margin:"4px 0 10px"}}><PackageCheck size={17} style={{verticalAlign:"middle"}}/> کاتالوگ‌های محصول</h3>
    {tasks.length===0?<div className="admin-empty">هنوز مأموریت کاتالوگ ثبت نشده است.</div>:tasks.map(task=><article key={task.id} style={{border:"1px solid var(--border,#dce5dc)",borderRadius:13,padding:14,marginBottom:10}}>
     <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong>{task.catalog_title??"مأموریت آماده‌سازی کاتالوگ"}</strong><span className="admin-status-chip" style={{color:statusTone(task.status)}}>{taskLabels[task.status]??task.status}</span></div>
     {task.catalog_summary&&<p style={{lineHeight:1.9,whiteSpace:"pre-wrap"}}>{task.catalog_summary}</p>}
     {task.quality_notes?.length>0&&<><strong>یادداشت‌های کیفیت</strong><ul>{task.quality_notes.map((note,i)=><li key={i}>{note}</li>)}</ul></>}
     {task.error_message&&<div className="admin-alert error">{task.error_message}</div>}
     <small style={{display:"block",color:"var(--muted,#64748b)"}}>آخرین فعالیت: {dateLabel(task.last_activity_at??task.updated_at)} · تلاش: {task.attempt_count}</small>
     {task.external_task_url&&<a href={task.external_task_url} target="_blank" rel="noreferrer" style={{display:"inline-flex",alignItems:"center",gap:6,marginTop:8}}>مشاهده مأموریت در Manus <ExternalLink size={14}/></a>}
    </article>)}
   </div>
   <div>
    <h3 style={{margin:"4px 0 10px"}}><Clock3 size={17} style={{verticalAlign:"middle"}}/> پیگیری مأموریت‌ها</h3>
    {missions.length===0?<div className="admin-empty">مأموریتی به حساب شما متصل نشده است.</div>:missions.map(mission=><div key={mission.id} style={{borderBottom:"1px solid var(--border,#e5e7eb)",padding:"10px 0",display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
     <div><strong>{mission.title}</strong><small style={{display:"block",color:"var(--muted,#64748b)"}}>{dateLabel(mission.created_at)} · {mission.external_task_id}</small></div>
     <div style={{display:"flex",alignItems:"center",gap:10}}><span className="admin-status-chip">{missionLabels[mission.status]??mission.status}</span>{mission.external_task_url&&<a href={mission.external_task_url} target="_blank" rel="noreferrer" aria-label="مشاهده مأموریت Manus"><ExternalLink size={15}/></a>}</div>
    </div>)}
   </div>
   <div className="admin-principle"><CheckCircle2 size={17}/><p>پیش‌نویس‌ها خصوصی‌اند. تحلیل خودکار فقط ساختار گزارش و وجود منابع را بررسی می‌کند؛ تأیید صحت ادعاها، قوانین و توصیه‌ها به بررسی انسانی نیاز دارد.</p></div>
   <small style={{color:"var(--muted,#64748b)"}}>آخرین به‌روزرسانی: {dateLabel(data?.generated_at)}</small>
  </>}
 </section>;
}
