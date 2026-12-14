import {useCallback,useEffect,useMemo,useState} from "react";
import {CheckCircle2,FilePlus2,Filter,RefreshCw,Save,ShieldCheck,Trash2} from "lucide-react";
import {supabase} from "../lib/supabase";

type Entry={
 id:string;slug:string;category:string;language_code:string;title:string;content:string;
 trigger_terms:string[];target_fields:string[];confidence_policy:Record<string,unknown>;
 scenario_examples:unknown[];source_note:string|null;priority:number;evidence_class:string;
 status:"draft"|"published"|"retired";version:number;approved_at:string|null;updated_at:string;
};
type Draft={
 slug:string;category:string;language_code:string;title:string;content:string;
 trigger_terms:string;target_fields:string;confidence_policy:string;scenario_examples:string;
 source_note:string;priority:string;evidence_class:string;
};
const blank:Draft={slug:"",category:"field_logic",language_code:"fa",title:"",content:"",trigger_terms:"",target_fields:"",confidence_policy:"{}",scenario_examples:"[]",source_note:"",priority:"70",evidence_class:"operational_rule"};
const categories=[["core","هسته و اصول"],["field_logic","منطق فیلدهای پرونده"],["conversation","مدیریت مکالمه"],["evidence","شواهد و اطمینان"],["map","نقشه و مکان"],["journey","مسیر تجربه کشاورز"],["terminology","اصطلاحات"]];
const statusLabels={draft:"پیش‌نویس",published:"منتشرشده",retired:"بایگانی"};
const parseLines=(value:string)=>value.split(/\n|,/).map(x=>x.trim()).filter(Boolean);
const pretty=(value:unknown)=>JSON.stringify(value??{},null,2);
function toDraft(entry?:Entry):Draft{
 if(!entry)return blank;
 return {slug:entry.slug,category:entry.category,language_code:entry.language_code,title:entry.title,content:entry.content,trigger_terms:(entry.trigger_terms??[]).join("\n"),target_fields:(entry.target_fields??[]).join("\n"),confidence_policy:pretty(entry.confidence_policy),scenario_examples:pretty(entry.scenario_examples),source_note:entry.source_note??"",priority:String(entry.priority),evidence_class:entry.evidence_class};
}
export default function DossierKnowledgeAdminWorkspace(){
 const[entries,setEntries]=useState<Entry[]>([]);
 const[selected,setSelected]=useState<Entry|null>(null);
 const[draft,setDraft]=useState<Draft>(blank);
 const[filter,setFilter]=useState("all");
 const[loading,setLoading]=useState(true);
 const[saving,setSaving]=useState(false);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال پایگاه داده در دسترس نیست.");setLoading(false);return;}
  setLoading(true);setError("");
  const{data,error:rpcError}=await (supabase as any).rpc("admin_list_sarina_dossier_knowledge");
  if(rpcError){setError("دریافت بانک دانش ناموفق بود: "+rpcError.message);setLoading(false);return;}
  setEntries((data??[]) as Entry[]);setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 const visible=useMemo(()=>filter==="all"?entries:entries.filter(x=>x.status===filter),[entries,filter]);
 const counts=useMemo(()=>({draft:entries.filter(x=>x.status==="draft").length,published:entries.filter(x=>x.status==="published").length,retired:entries.filter(x=>x.status==="retired").length}),[entries]);
 function startNew(){setSelected(null);setDraft({...blank});setError("");setNotice("");}
 function edit(entry:Entry){setSelected(entry);setDraft(toDraft(entry));setError("");setNotice("");}
 function change<K extends keyof Draft>(key:K,value:Draft[K]){setDraft(current=>({...current,[key]:value}));}
 async function save(){
  if(!supabase)return;
  setSaving(true);setError("");setNotice("");
  let confidence:unknown,scenarios:unknown;
  try{confidence=JSON.parse(draft.confidence_policy||"{}");scenarios=JSON.parse(draft.scenario_examples||"[]");}
  catch{setError("ساختار JSON در سیاست اطمینان یا سناریوها معتبر نیست.");setSaving(false);return;}
  if(!confidence||typeof confidence!=="object"||Array.isArray(confidence)||!Array.isArray(scenarios)){setError("سیاست اطمینان باید یک شیء و سناریوها باید یک آرایه JSON باشند.");setSaving(false);return;}
  const entry={slug:draft.slug.trim(),category:draft.category,language_code:draft.language_code,title:draft.title.trim(),content:draft.content.trim(),trigger_terms:parseLines(draft.trigger_terms),target_fields:parseLines(draft.target_fields),confidence_policy:confidence,scenario_examples:scenarios,source_note:draft.source_note.trim(),priority:Number(draft.priority),evidence_class:draft.evidence_class.trim()||"operational_rule"};
  const{data,error:saveError}=await (supabase as any).rpc("admin_save_sarina_dossier_knowledge",{p_entry:entry,p_id:selected?.id??null});
  setSaving(false);
  if(saveError){setError("ذخیره پیش‌نویس انجام نشد: "+saveError.message);return;}
  setNotice("پیش‌نویس ذخیره شد؛ هنوز در مکالمه کشاورزان استفاده نمی‌شود.");
  await load();
  const id=typeof data==="string"?data:data?.id;
  if(id){const{data:rows}=await (supabase as any).rpc("admin_list_sarina_dossier_knowledge");const row=(rows??[]).find((x:Entry)=>x.id===id);if(row)edit(row);}
 }
 async function publish(entry:Entry){
  if(!supabase||!window.confirm("این سناریو پس از تأیید وارد بانک فعال مکالمه می‌شود. محتوای آن را بررسی کرده‌اید؟"))return;
  setSaving(true);setError("");setNotice("");
  const{error:publishError}=await (supabase as any).rpc("admin_publish_sarina_dossier_knowledge",{p_id:entry.id});
  setSaving(false);
  if(publishError){setError("تأیید و انتشار ناموفق بود: "+publishError.message);return;}
  setNotice("سناریو تأیید و منتشر شد.");await load();
  setSelected(null);setDraft({...blank});
 }
 async function retire(entry:Entry){
  if(!supabase||!window.confirm("این قاعده از جست‌وجوی فعال خارج و بایگانی شود؟"))return;
  setSaving(true);setError("");setNotice("");
  const{error:retireError}=await (supabase as any).rpc("admin_retire_sarina_dossier_knowledge",{p_id:entry.id});
  setSaving(false);
  if(retireError){setError("بایگانی ناموفق بود: "+retireError.message);return;}
  setNotice("قاعده بایگانی شد و دیگر در مکالمه استفاده نمی‌شود.");await load();
  if(selected?.id===entry.id){setSelected(null);setDraft({...blank});}
 }
 const inputStyle:React.CSSProperties={width:"100%",boxSizing:"border-box",padding:"11px 12px",border:"1px solid #d5e0d7",borderRadius:10,background:"#fff",color:"#183126",font:"inherit",fontSize:14};
 const labelStyle:React.CSSProperties={display:"grid",gap:6,fontSize:13,fontWeight:700,color:"#355143"};
 return <main dir="rtl" style={{maxWidth:1180,margin:"0 auto",padding:"20px 14px 42px",color:"#183126"}}>
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",marginBottom:18}}>
   <div><div style={{fontSize:12,color:"#60806d",fontWeight:800,letterSpacing:".04em"}}>مدیریت دانش مرکزی SARINA</div><h1 style={{fontSize:26,margin:"6px 0"}}>بانک سناریوهای پرونده‌سازی</h1><p style={{margin:0,color:"#61766a",lineHeight:1.8}}>سناریوها را بسازید، بازبینی کنید و فقط پس از تأیید وارد مکالمه فعال کنید.</p></div>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={()=>void load()} disabled={loading} style={{...inputStyle,width:"auto",display:"inline-flex",alignItems:"center",gap:7,cursor:"pointer"}}><RefreshCw size={15}/> تازه‌سازی</button><button type="button" onClick={startNew} style={{...inputStyle,width:"auto",display:"inline-flex",alignItems:"center",gap:7,cursor:"pointer",background:"#176b46",color:"#fff",borderColor:"#176b46"}}><FilePlus2 size={16}/> سناریوی جدید</button></div>
  </header>
  <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:10,marginBottom:16}}>
   {([["draft","پیش‌نویس"],["published","فعال"],["retired","بایگانی"]] as const).map(([key,title])=><div key={key} style={{border:"1px solid #e0e9e2",borderRadius:13,padding:14,background:"#fff"}}><div style={{fontSize:12,color:"#688072"}}>{title}</div><strong style={{fontSize:25}}>{counts[key].toLocaleString("fa-IR")}</strong></div>)}
  </div>
  {error&&<div role="alert" style={{background:"#fff1ef",border:"1px solid #edc7c1",color:"#9a3026",padding:12,borderRadius:10,marginBottom:12}}>{error}</div>}
  {notice&&<div role="status" style={{background:"#eff8f1",border:"1px solid #cfe5d3",color:"#25603b",padding:12,borderRadius:10,marginBottom:12}}>{notice}</div>}
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,360px),1fr))",gap:14,alignItems:"start"}}>
   <section style={{background:"#fff",border:"1px solid #e0e9e2",borderRadius:15,padding:13}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:10}}><strong>فهرست قواعد</strong><Filter size={16}/></div>
    <select value={filter} onChange={e=>setFilter(e.target.value)} style={{...inputStyle,marginBottom:10}}><option value="all">همه وضعیت‌ها</option><option value="draft">پیش‌نویس‌ها</option><option value="published">منتشرشده‌ها</option><option value="retired">بایگانی‌شده‌ها</option></select>
    {loading?<p style={{color:"#688072"}}>در حال دریافت...</p>:visible.length===0?<p style={{color:"#688072"}}>موردی در این فهرست نیست.</p>:<div style={{display:"grid",gap:8,maxHeight:680,overflowY:"auto"}}>{visible.map(entry=><button type="button" key={entry.id} onClick={()=>edit(entry)} style={{textAlign:"right",font:"inherit",padding:11,border:"1px solid "+(selected?.id===entry.id?"#3b8b61":"#e4ece5"),borderRadius:11,background:selected?.id===entry.id?"#f0f8f2":"#fff",color:"#183126",cursor:"pointer"}}><div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><strong style={{fontSize:13,lineHeight:1.6}}>{entry.title}</strong><span style={{fontSize:10,whiteSpace:"nowrap",padding:"3px 6px",borderRadius:20,background:entry.status==="published"?"#e8f5eb":entry.status==="draft"?"#fff4dc":"#f0f0f0"}}>{statusLabels[entry.status]}</span></div><small style={{display:"block",color:"#73877a",marginTop:5}}>{entry.slug} · نسخه {entry.version} · اولویت {entry.priority}</small></button>)}</div>}
   </section>
   <section style={{background:"#fff",border:"1px solid #e0e9e2",borderRadius:15,padding:16}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:14}}><div><strong style={{fontSize:17}}>{selected?"ویرایش قاعده":"ساخت قاعده جدید"}</strong><p style={{margin:"4px 0 0",fontSize:12,color:"#6c8073"}}>ذخیره همیشه پیش‌نویس می‌سازد؛ انتشار نیازمند اقدام جداگانه است.</p></div>{selected&&<span style={{fontSize:12,color:"#6c8073"}}>{statusLabels[selected.status]} · نسخه {selected.version}</span>}</div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,240px),1fr))",gap:10}}>
     <label style={labelStyle}>شناسه یکتا (slug)<input value={draft.slug} onChange={e=>change("slug",e.target.value)} placeholder="field_crop_identity_fa" style={inputStyle} dir="ltr"/></label>
     <label style={labelStyle}>عنوان<input value={draft.title} onChange={e=>change("title",e.target.value)} style={inputStyle}/></label>
     <label style={labelStyle}>دسته<select value={draft.category} onChange={e=>change("category",e.target.value)} style={inputStyle}>{categories.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label style={labelStyle}>زبان محتوا<select value={draft.language_code} onChange={e=>change("language_code",e.target.value)} style={inputStyle}><option value="fa">فارسی</option><option value="ar">عربی</option><option value="en">انگلیسی</option></select></label>
     <label style={{...labelStyle,gridColumn:"1/-1"}}>قاعده و دستورالعمل<textarea rows={5} value={draft.content} onChange={e=>change("content",e.target.value)} style={{...inputStyle,resize:"vertical",lineHeight:1.8}}/></label>
     <label style={labelStyle}>واژه‌های فعال‌ساز (هر مورد یک خط)<textarea rows={3} value={draft.trigger_terms} onChange={e=>change("trigger_terms",e.target.value)} style={{...inputStyle,resize:"vertical"}}/></label>
     <label style={labelStyle}>فیلدهای پرونده مرتبط (هر مورد یک خط)<textarea rows={3} value={draft.target_fields} onChange={e=>change("target_fields",e.target.value)} style={{...inputStyle,resize:"vertical"}}/></label>
     <label style={labelStyle}>سیاست اطمینان (JSON)<textarea rows={5} value={draft.confidence_policy} onChange={e=>change("confidence_policy",e.target.value)} style={{...inputStyle,resize:"vertical",fontFamily:"monospace",direction:"ltr"}}/></label>
     <label style={labelStyle}>سناریوها و خروجی مورد انتظار (JSON آرایه)<textarea rows={5} value={draft.scenario_examples} onChange={e=>change("scenario_examples",e.target.value)} style={{...inputStyle,resize:"vertical",fontFamily:"monospace",direction:"ltr"}}/></label>
     <label style={labelStyle}>یادداشت منبع و اعتبار<textarea rows={2} value={draft.source_note} onChange={e=>change("source_note",e.target.value)} style={{...inputStyle,resize:"vertical"}}/></label>
     <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
      <label style={labelStyle}>اولویت ۱ تا ۱۰۰<input type="number" min="1" max="100" value={draft.priority} onChange={e=>change("priority",e.target.value)} style={inputStyle}/></label>
      <label style={labelStyle}>نوع شواهد<input value={draft.evidence_class} onChange={e=>change("evidence_class",e.target.value)} style={inputStyle}/></label>
     </div>
    </div>
    {selected?.status==="published"&&<p style={{padding:10,borderRadius:9,background:"#fff5df",color:"#77551a",lineHeight:1.8,fontSize:12}}>با ذخیره ویرایش، این نسخه از وضعیت انتشار خارج می‌شود و به پیش‌نویس تبدیل خواهد شد تا نسخه اصلاح‌شده دوباره تأیید شود.</p>}
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:14}}>
     <button type="button" onClick={()=>void save()} disabled={saving} style={{...inputStyle,width:"auto",display:"inline-flex",alignItems:"center",gap:7,cursor:"pointer",background:"#176b46",color:"#fff",borderColor:"#176b46"}}><Save size={16}/>{saving?"در حال ذخیره...":"ذخیره پیش‌نویس"}</button>
     {selected?.status==="draft"&&<button type="button" onClick={()=>void publish(selected)} disabled={saving} style={{...inputStyle,width:"auto",display:"inline-flex",alignItems:"center",gap:7,cursor:"pointer",background:"#e9f5ec",color:"#176b46"}}><CheckCircle2 size={16}/> تأیید و انتشار</button>}
     {selected?.status==="published"&&<button type="button" onClick={()=>void retire(selected)} disabled={saving} style={{...inputStyle,width:"auto",display:"inline-flex",alignItems:"center",gap:7,cursor:"pointer",background:"#fff1ef",color:"#9a3026"}}><Trash2 size={16}/> بایگانی</button>}
     <button type="button" onClick={startNew} style={{...inputStyle,width:"auto",cursor:"pointer"}}>پاک‌کردن فرم</button>
    </div>
    <div style={{display:"flex",gap:8,alignItems:"flex-start",marginTop:16,padding:11,borderRadius:10,background:"#f4f8f5",color:"#5b7163",fontSize:12,lineHeight:1.8}}><ShieldCheck size={17} style={{flexShrink:0,marginTop:2}}/><span>دسترسی این بخش از سمت سرور با نقش مدیر مرکزی کنترل می‌شود. کاربران عادی نه می‌توانند قواعد را بخوانند و نه تغییر دهند. تمام ایجاد، ویرایش، انتشار و بایگانی‌ها در گزارش ممیزی ثبت می‌شوند.</span></div>
   </section>
  </div>
 </main>;
}
