import {useEffect,useMemo,useState} from "react";
import type {FormEvent} from "react";
import {RefreshCw,Wallet,PlusCircle} from "lucide-react";
import {supabase} from "../lib/supabase";
const db=supabase as any;
type Pricing={currency_code:string;workspace_monthly_fee:number;included_monthly_credits:number;credit_unit_price:number;ai_price_per_1k_tokens:number;reward_multiplier:number;grace_period_days:number;overage_enabled:boolean;billing_enabled:boolean;reward_review_required:boolean};
type Rule={id:string;product_id:string;credit_units:number;minimum_measurements:number;requires_expert_review:boolean;is_active:boolean;valid_from:string;valid_until:string|null;rule_notes:string|null};
const money=(v:number,c:string)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(v)+" "+c;
export function SpecialistGreenCreditsPanel({profileId}:{profileId:string}){
 const [balance,setBalance]=useState(0);
 const [monthlyCredits,setMonthlyCredits]=useState(0);
 useEffect(()=>{
  let active=true;
  const refresh=async()=>{
   if(!supabase)return;
   const [pricing,firstPage]=await Promise.all([
    db.from("specialist_workspace_pricing").select("included_monthly_credits").eq("id",1).maybeSingle(),
    db.from("specialist_workspace_credit_ledger").select("delta_units").eq("expert_profile_id",profileId).order("created_at",{ascending:true}).range(0,999)
   ]);
   if(!active)return;
   if(!pricing.error)setMonthlyCredits(Math.max(0,Number(pricing.data?.included_monthly_credits||0)));
   if(firstPage.error){setBalance(0);return;}
   let total=(firstPage.data||[]).reduce((sum:any,row:any)=>sum+Number(row.delta_units||0),0);
   let offset=1000;
   while((firstPage.data||[]).length===1000){
    const page=await db.from("specialist_workspace_credit_ledger").select("delta_units").eq("expert_profile_id",profileId).order("created_at",{ascending:true}).range(offset,offset+999);
    if(!active||page.error)break;
    total+=(page.data||[]).reduce((sum:any,row:any)=>sum+Number(row.delta_units||0),0);
    if((page.data||[]).length<1000)break;
    offset+=1000;
   }
   if(active)setBalance(Math.max(0,total));
  };
  void refresh();
  const channel=supabase?.channel("specialist-green-credit-"+profileId).on("postgres_changes",{event:"*",schema:"public",table:"specialist_workspace_credit_ledger",filter:"expert_profile_id=eq."+profileId},()=>{void refresh();}).subscribe();
  return()=>{active=false;if(channel)void supabase?.removeChannel(channel);};
 },[profileId]);
 const progress=monthlyCredits>0?Math.max(0,Math.min(100,balance/monthlyCredits*100)):(balance>0?100:0);
 return <div className="specialist-green-credit-line" dir="rtl" aria-label="اعتبار سبز متخصص">
  <span>اعتبار سبز متخصص</span>
  <div className="specialist-green-credit-track" role="meter" aria-label="میزان اعتبار سبز متخصص" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
   <span className="specialist-green-credit-fill" style={{width:progress+"%"}}/>
  </div>
 </div>;
}
export function SpecialistEconomyAdminPanel(){
 const [pricing,setPricing]=useState<Pricing|null>(null),[rules,setRules]=useState<Rule[]>([]),[events,setEvents]=useState<any[]>([]),[productId,setProductId]=useState(""),[credits,setCredits]=useState(""),[minimum,setMinimum]=useState("1"),[notes,setNotes]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 async function refresh(){if(!supabase)return;const [p,r,e]=await Promise.all([db.from("specialist_workspace_pricing").select("*").eq("id",1).maybeSingle(),db.from("specialist_productivity_reward_rules").select("*").order("created_at",{ascending:false}),db.from("specialist_productivity_reward_events").select("id,expert_profile_id,farm_id,product_id,improvement_action_id,measurement_id,requested_credit_units,status,evidence_summary,created_at").order("created_at",{ascending:false}).limit(100)]);if(p.error||r.error||e.error)setNotice(p.error?.message||r.error?.message||e.error?.message);setPricing(p.data||null);setRules(r.data||[]);setEvents(e.data||[]);}
 useEffect(()=>{void refresh();},[]);
 function set<K extends keyof Pricing>(key:K,value:Pricing[K]){setPricing(old=>old?({...old,[key]:value}):old);}
 async function savePricing(){if(!pricing||!supabase)return;setBusy(true);const {error}=await db.from("specialist_workspace_pricing").update({...pricing,billing_enabled:false,reward_review_required:true,updated_at:new Date().toISOString()}).eq("id",1);setBusy(false);setNotice(error?"ذخیره تنظیمات ناموفق بود: "+error.message:"تنظیمات مالی ذخیره شد؛ پرداخت واقعی همچنان تابع اتصال امن ارائه‌دهنده است.");await refresh();}
 async function saveRule(ev:FormEvent){ev.preventDefault();if(!supabase)return;setBusy(true);const {error}=await db.rpc("admin_create_specialist_productivity_reward_rule",{p_product_id:productId.trim(),p_credit_units:Number(credits),p_minimum_measurements:Number(minimum),p_rule_notes:notes.trim()||null});setBusy(false);setNotice(error?"ثبت قاعده ناموفق بود: "+error.message:"محصول منتشرشده به‌عنوان محصول ممتاز SARINA علامت‌گذاری و قاعده پاداش ثبت شد.");if(!error){setProductId("");setCredits("");setMinimum("1");setNotes("");}await refresh();}
 async function toggleRule(rule:Rule){
  if(!supabase)return;
  const {error}=await db.from("specialist_productivity_reward_rules").update({is_active:!rule.is_active,updated_at:new Date().toISOString()}).eq("id",rule.id);
  setNotice(error?.message||"وضعیت قاعده تغییر کرد.");
  await refresh();
 }
 async function reviewEvent(id:string,approve:boolean){if(!supabase)return;setBusy(true);const {error}=await db.rpc("review_specialist_productivity_reward",{p_reward_event_id:id,p_approve:approve,p_review_note:approve?"تأیید مدیر مرکزی پس از بررسی شواهد":"رد درخواست پس از بررسی مدیر مرکزی"});setBusy(false);setNotice(error?"ثبت تصمیم ناموفق بود: "+error.message:(approve?"پاداش تأیید و اعتبار ثبت شد.":"درخواست پاداش رد شد."));await refresh();}
 return <section className="admin-economy" dir="rtl"><div className="page-heading"><span className="eyebrow">اقتصاد متخصصان و کنترل اعتبار</span><h1>تنظیمات دفتر کار و اعتبار سبز</h1><p>تعرفه‌ها و قواعد پاداش را بدون تغییر کد مدیریت کنید. پرداخت واقعی تا اتصال ارائه‌دهنده امن غیرفعال می‌ماند.</p></div>{notice&&<div className="notice">{notice}</div>}{!pricing?<div className="empty-state">تنظیمات بارگذاری نشد یا دسترسی مدیریتی کافی نیست.</div>:<><section className="expert-panel"><h2>تعرفه و سیاست مصرف</h2><div className="expert-form-grid"><label>واحد پول<input value={pricing.currency_code} maxLength={3} onChange={e=>set("currency_code",e.target.value.toUpperCase())}/></label><label>هزینه ماهانه دفتر کار<input type="number" min="0" step="0.01" value={pricing.workspace_monthly_fee} onChange={e=>set("workspace_monthly_fee",Number(e.target.value))}/></label><label>اعتبار پایه ماهانه<input type="number" min="0" value={pricing.included_monthly_credits} onChange={e=>set("included_monthly_credits",Number(e.target.value))}/></label><label>قیمت هر واحد اعتبار<input type="number" min="0" step="0.0001" value={pricing.credit_unit_price} onChange={e=>set("credit_unit_price",Number(e.target.value))}/></label><label>قیمت هر ۱۰۰۰ توکن<input type="number" min="0" step="0.0001" value={pricing.ai_price_per_1k_tokens} onChange={e=>set("ai_price_per_1k_tokens",Number(e.target.value))}/></label><label>ضریب پاداش<input type="number" min="0" step="0.001" value={pricing.reward_multiplier} onChange={e=>set("reward_multiplier",Number(e.target.value))}/></label><label>مهلت ارفاق (روز)<input type="number" min="0" max="365" value={pricing.grace_period_days} onChange={e=>set("grace_period_days",Number(e.target.value))}/></label><label className="economy-check"><input type="checkbox" checked={pricing.overage_enabled} onChange={e=>set("overage_enabled",e.target.checked)}/> مصرف مازاد مجاز باشد</label><label className="economy-check"><input type="checkbox" checked={false} disabled/> فعال‌سازی صورتحساب (تا اتصال ارائه‌دهنده امن قفل است)</label><label className="economy-check"><input type="checkbox" checked={true} disabled/> تأیید انسانی پاداش الزامی باشد</label></div><button className="expert-primary" disabled={busy} onClick={()=>void savePricing()}>ذخیره تنظیمات مالی</button><p className="expert-muted">توصیه ایمنی: گزینه صورتحساب را تا اتصال و آزمون ارائه‌دهنده پرداخت فعال نکنید. فعال‌کردن این گزینه به‌تنهایی درگاه پرداخت ایجاد نمی‌کند.</p></section><section className="expert-panel"><h2>درخواست‌های پاداش برای بررسی</h2>{events.filter(x=>x.status==="pending").length===0?<div className="empty-state">درخواست معلقی برای بررسی وجود ندارد.</div>:<div className="expert-list">{events.filter(x=>x.status==="pending").map(event=><article key={event.id}><div><b>{event.requested_credit_units} اعتبار · محصول {event.product_id.slice(0,8)}</b><p>مزرعه: {event.farm_id} · اقدام: {event.improvement_action_id||"—"} · اندازه‌گیری: {event.measurement_id||"—"}</p><small>{String(event.evidence_summary?.description||"شواهد متنی ثبت نشده است")} · {new Date(event.created_at).toLocaleDateString("fa-IR")}</small></div><div className="admin-expert-actions"><button disabled={busy} onClick={()=>void reviewEvent(event.id,true)}>تأیید و افزودن اعتبار</button><button disabled={busy} onClick={()=>void reviewEvent(event.id,false)}>رد درخواست</button></div></article>)}</div>}</section><section className="expert-panel"><h2>قواعد پاداش محصول</h2><form className="expert-form-grid" onSubmit={saveRule}><label>شناسه محصول ممتاز<input required value={productId} onChange={e=>setProductId(e.target.value)} placeholder="UUID محصول"/></label><label>واحد اعتبار پاداش<input required type="number" min="1" value={credits} onChange={e=>setCredits(e.target.value)}/></label><label>حداقل تعداد اندازه‌گیری<input required type="number" min="1" value={minimum} onChange={e=>setMinimum(e.target.value)}/></label><label>یادداشت قاعده<input value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className="expert-primary" disabled={busy}>افزودن قاعده</button></form><div className="expert-list">{rules.map(rule=><article key={rule.id}><div><b>محصول {rule.product_id}</b><small>{rule.credit_units} اعتبار · حداقل {rule.minimum_measurements} اندازه‌گیری · {rule.requires_expert_review?"نیازمند تأیید متخصص":"بدون تأیید متخصص"}</small></div><button className="expert-small-button" onClick={()=>void toggleRule(rule)}>{rule.is_active?"غیرفعال‌سازی":"فعال‌سازی"}</button></article>)}</div></section></>}</section>;
}
