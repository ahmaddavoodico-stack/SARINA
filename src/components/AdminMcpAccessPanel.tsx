import {useCallback,useEffect,useState} from "react";
import {CheckCircle2,KeyRound,RefreshCw,ShieldCheck} from "lucide-react";
import {supabase} from "../lib/supabase";

export default function AdminMcpAccessPanel(){
 const [token,setToken]=useState("");
 const [configured,setConfigured]=useState(false);
 const [updatedAt,setUpdatedAt]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const load=useCallback(async()=>{
  if(!supabase){setLoading(false);return;}
  setLoading(true);setError("");
  const {data,error:invokeError}=await supabase.functions.invoke("sarina-mcp-admin-config",{body:{action:"status"}});
  if(invokeError||!data?.ok){setError("وضعیت اتصال دریافت نشد؛ نشست مدیر را بررسی کنید.");}
  else{setConfigured(data.configured===true);setUpdatedAt(data.updated_at??null);}
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);

 async function save(){
  if(!supabase||busy)return;
  const value=token.trim();
  if(value.length<32){setError("کد اتصال باید دست‌کم ۳۲ نویسه داشته باشد.");return;}
  setBusy(true);setError("");setNotice("");
  const {data,error:invokeError}=await supabase.functions.invoke("sarina-mcp-admin-config",{body:{action:"configure",token:value}});
  setToken("");
  setBusy(false);
  if(invokeError||!data?.ok){
   const code=data?.code;
   setError(code==="ADMIN_REQUIRED"?"فقط مدیر مرکزی اجازه ثبت کد اتصال را دارد.":code==="TOKEN_FORMAT_INVALID"?"ساختار کد معتبر نیست.":"ثبت امن کد انجام نشد؛ دوباره تلاش کنید.");
   return;
  }
  setConfigured(true);setUpdatedAt(data.updated_at??new Date().toISOString());
  setNotice("کد اتصال ثبت شد. نسخه خام آن ذخیره نمی‌شود و فقط اثر انگشت رمزنگاری‌شده در پایگاه داده نگهداری می‌شود.");
 }

 return <section aria-labelledby="mcp-access-title" style={{marginBottom:20,padding:18,border:"1px solid #cfe0d3",borderRadius:16,background:"#f8fbf8",color:"#183126"}}>
  <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
   <span style={{width:38,height:38,borderRadius:12,display:"grid",placeItems:"center",background:"#e5f2e8",color:"#287044"}}><KeyRound size={20}/></span>
   <div><h2 id="mcp-access-title" style={{margin:0,fontSize:17}}>اتصال هوش مرکزی به SARINA (MCP)</h2><small style={{color:"#587063"}}>ثبت کد محرمانه توسط مدیر مرکزی</small></div>
  </div>
  <p style={{margin:"8px 0 12px",fontSize:13,lineHeight:1.9,color:"#42594b"}}>کد اختصاصی اتصال را اینجا وارد کنید. کد خام فقط برای لحظه ثبت ارسال می‌شود؛ در پایگاه داده فقط هش رمزنگاری‌شده نگهداری خواهد شد و امکان مشاهده یا بازیابی کد قبلی وجود ندارد.</p>
  <label htmlFor="sarina-mcp-token" style={{display:"block",fontSize:13,fontWeight:700,marginBottom:6}}>کد دسترسی MCP</label>
  <input id="sarina-mcp-token" type="password" value={token} onChange={e=>setToken(e.target.value)} autoComplete="new-password" autoCapitalize="off" spellCheck={false} dir="ltr" placeholder="کد محرمانه را اینجا وارد کنید" style={{width:"100%",boxSizing:"border-box",padding:13,border:"1px solid #b9cbbd",borderRadius:10,fontSize:15,background:"#fff",color:"#183126",marginBottom:10}}/>
  <div style={{display:"flex",gap:9,flexWrap:"wrap"}}>
   <button type="button" onClick={()=>void save()} disabled={busy||loading||token.trim().length<32} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:44,padding:"10px 16px",border:0,borderRadius:10,background:"#216b42",color:"#fff",font:"inherit",fontWeight:700,cursor:busy?"wait":"pointer",opacity:busy||loading||token.trim().length<32?.65:1}}>{busy?"در حال ثبت امن...":"ثبت کد اتصال"}</button>
   <button type="button" onClick={()=>void load()} disabled={loading||busy} style={{display:"inline-flex",alignItems:"center",gap:7,minHeight:44,padding:"10px 13px",border:"1px solid #cbd9ce",borderRadius:10,background:"#fff",color:"#315b3c",font:"inherit",fontWeight:600}}><RefreshCw size={15}/> بررسی وضعیت</button>
  </div>
  <div role="status" style={{marginTop:12,fontSize:13,lineHeight:1.8,color:configured?"#216b42":"#64756a"}}>
   {loading?"در حال بررسی وضعیت...":configured?<><CheckCircle2 size={15} style={{verticalAlign:"middle",marginLeft:5}}/>کد اتصال ثبت شده است{updatedAt? "؛ آخرین به‌روزرسانی: "+new Date(updatedAt).toLocaleString("fa-IR"):""}.</>:"هنوز کدی برای اتصال ثبت نشده است."}
  </div>
  {notice&&<p role="status" style={{margin:"8px 0 0",fontSize:13,lineHeight:1.8,color:"#216b42"}}><ShieldCheck size={15} style={{verticalAlign:"middle",marginLeft:5}}/>{notice}</p>}
  {error&&<p role="alert" style={{margin:"8px 0 0",fontSize:13,lineHeight:1.8,color:"#a33b35"}}>{error}</p>}
  <small style={{display:"block",marginTop:10,color:"#6b7b70",lineHeight:1.8}}>این مرحله کد را در مخزن امن ثبت می‌کند؛ آزمون نهایی اتصال از ابزار MCP پس از ثبت انجام می‌شود. کد را در چت یا پیام عمومی نفرستید.</small>
 </section>;
}
