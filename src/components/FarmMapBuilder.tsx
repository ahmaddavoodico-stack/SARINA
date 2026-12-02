import {useEffect,useMemo,useRef,useState} from "react";
import {Maximize2,Save,X,Trash2,Plus,Minus,RotateCw} from "lucide-react";
import {supabase} from "../lib/supabase";
import {ProductivityMapIndicator} from "../ProductivityComparisonChart";

type Item={id:string;kind:string;label:string;emoji:string;x:number;y:number;size:number;rotation:number};
type FarmLike={farm_name?:string;water_structures?:any[]|null;irrigation_systems?:any[]|null};
type CropLike={crop_label:string|null;variety_label:string|null;crop_role:string};\ntype FieldLike={field_name:string;boundary:any};
const db=supabase as any;
type Tool={kind:string;label:string;emoji:string};
const baseTools:Tool[]=[
 {kind:"house",label:"خانه",emoji:"🏠"},
 {kind:"warehouse",label:"انبار",emoji:"🏚️"},
 {kind:"road",label:"جاده",emoji:"🛣️"},
 {kind:"pond",label:"استخر",emoji:"💧"},
 {kind:"tree",label:"درخت",emoji:"🌴"},
 {kind:"livestock",label:"دامداری",emoji:"🐄"},
 {kind:"pump",label:"پمپ آب",emoji:"🚰"},
 {kind:"well",label:"چاه آب",emoji:"🕳️"},
 {kind:"gate",label:"ورودی",emoji:"🚪"},
 {kind:"greenhouse",label:"گلخانه",emoji:"🏡"},
 {kind:"fence",label:"حصار",emoji:"🪵"},
 {kind:"other",label:"سایر",emoji:"📍"}
];
export default function FarmMapBuilder({farmId,farm,crops,fields}:{farmId:string;farm:FarmLike;crops:CropLike[];fields:FieldLike[]}){
 const [items,setItems]=useState<Item[]>([]),[open,setOpen]=useState(false),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[tool,setTool]=useState<Tool|null>(null),[selected,setSelected]=useState<string|null>(null);
 const board=useRef<HTMLDivElement>(null),drag=useRef<{id:string;pointer:number}|null>(null);
 const tools=useMemo(()=>{
  const list:Tool[]=[...baseTools];
  (farm.water_structures||[]).forEach((w:any)=>{const label=String(w?.name||w?.type||"استخر");list.push({kind:"pond",label,emoji:"💧"});});
  (farm.irrigation_systems||[]).forEach((w:any)=>{const label=String(w?.name||w?.method||"تجهیز آبیاری");list.push({kind:"pump",label,emoji:"🚿"});});
  crops.forEach(c=>{const label=[c.crop_label,c.variety_label].filter(Boolean).join(" · ");if(label)list.push({kind:"crop",label,emoji:c.crop_role==="main"?"🌴":"🌱"});});
  return list;
 },[farm,crops]);
 useEffect(()=>{let active=true;async function load(){setLoading(true);const r=await db.from("farm_map_layouts").select("layout").eq("farm_id",farmId).maybeSingle();if(!active)return;if(r.error){setError("بارگذاری چیدمان نقشه انجام نشد.");}else{const rows=Array.isArray(r.data?.layout?.items)?r.data.layout.items:[];setItems(rows);}setLoading(false);}void load();return()=>{active=false;};},[farmId]);
 const addAt=(x:number,y:number)=>{if(!tool)return;const item:Item={id:crypto.randomUUID(),...tool,x,y,size:64,rotation:0};setItems(old=>[...old,item]);setSelected(item.id);setTool(null);};
 const point=(e:React.PointerEvent)=>{const r=board.current?.getBoundingClientRect();if(!r)return{x:50,y:50};return{x:Math.max(4,Math.min(96,(e.clientX-r.left)/r.width*100)),y:Math.max(5,Math.min(94,(e.clientY-r.top)/r.height*100))};};
 const save=async()=>{setSaving(true);setError("");const payload={version:1,items};const r=await db.from("farm_map_layouts").upsert({farm_id:farmId,layout:payload,updated_by_auth_user_id:(await db.auth.getUser()).data?.user?.id??null},{onConflict:"farm_id"});if(r.error)setError("ذخیره نقشه انجام نشد: "+r.error.message);else setOpen(false);setSaving(false);};
 const active=items.find(i=>i.id===selected);\n const fieldPolygons=useMemo(()=>{const parsed=fields.flatMap(f=>{try{const g=typeof f.boundary==="string"?JSON.parse(f.boundary):f.boundary;const polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];return polys.flatMap((p:any[])=>p[0]||[]).map((xy:any)=>[Number(xy[0]),Number(xy[1])] as [number,number]);}catch{return[];}});if(!parsed.length)return[];const xs=parsed.map(p=>p[0]),ys=parsed.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);return fields.flatMap(f=>{try{const g=typeof f.boundary==="string"?JSON.parse(f.boundary):f.boundary;const polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];return polys.map((poly:any[])=>poly[0].map((xy:any)=>{const nx=(Number(xy[0])-minX)/Math.max(maxX-minX,1e-8),ny=(Number(xy[1])-minY)/Math.max(maxY-minY,1e-8);return (500+(nx-ny)*420)+","+(300+(nx+ny-1)*180);}).join(" "));}catch{return[];}});},[fields]);
 const update=(id:string,patch:Partial<Item>)=>setItems(old=>old.map(i=>i.id===id?{...i,...patch}:i));
 return <div style={{position:"absolute",inset:0,pointerEvents:"none",zIndex:8}}>
  <button type="button" onClick={()=>setOpen(true)} style={{pointerEvents:"auto",position:"absolute",top:8,right:8,zIndex:9,border:0,borderRadius:22,padding:"9px 13px",background:"#176b45",color:"#fff",fontWeight:700,display:"flex",alignItems:"center",gap:6,boxShadow:"0 2px 9px #0002"}}><Maximize2 size={15}/> {items.length?"ویرایش نقشه":"ساخت نقشه مزرعه"}</button>
  {items.map(i=><div key={i.id} title={i.label} style={{position:"absolute",left:i.x+"%",top:i.y+"%",transform:"translate(-50%,-50%)",fontSize:Math.max(20,i.size*.55),filter:"drop-shadow(0 2px 2px #0005)",pointerEvents:"none"}}>{i.emoji}</div>)}
  {open&&<div dir="rtl" style={{pointerEvents:"auto",position:"fixed",inset:0,zIndex:10000,background:"#e8f1e4",display:"flex",flexDirection:"column",color:"#183b2b"}}>
   <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 14px",background:"#fff",boxShadow:"0 1px 8px #0001",gap:8}}>
    <div><b style={{fontSize:16}}>ساخت نقشه مزرعه</b><div style={{fontSize:11,color:"#60756a"}}>{farm.farm_name||"مزرعه"} · آیکون را انتخاب و روی زمین قرار بده</div></div>
    <div style={{display:"flex",gap:8}}><button type="button" onClick={()=>void save()} disabled={saving||loading} style={{border:0,borderRadius:18,background:"#176b45",color:"#fff",padding:"9px 14px",fontWeight:700,display:"flex",gap:6,alignItems:"center"}}><Save size={15}/>{saving?"در حال ذخیره":"تکمیل و ذخیره"}</button><button type="button" onClick={()=>setOpen(false)} aria-label="بستن" style={{border:0,borderRadius:18,background:"#edf1ed",padding:9}}><X size={18}/></button></div>
   </header>
   {error&&<div role="alert" style={{padding:8,color:"#a32222",background:"#fff0ef",fontSize:12}}>{error}</div>}
   <div ref={board} onPointerDown={e=>{if(drag.current)return;if(tool){const p=point(e);addAt(p.x,p.y);}else setSelected(null);}} style={{position:"relative",flex:1,minHeight:0,overflow:"hidden",touchAction:"none",background:"linear-gradient(145deg,#c8e5bb,#8fc18b 55%,#6ca77a)"}}>
    <div style={{position:"absolute",inset:"-20%",transform:"rotateX(58deg) rotateZ(-35deg) scale(1.25)",backgroundImage:"linear-gradient(#ffffff45 1px,transparent 1px),linear-gradient(90deg,#ffffff45 1px,transparent 1px)",backgroundSize:"42px 42px",opacity:.75}}/>
    <svg viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet" style={{position:"absolute",inset:0,width:"100%",height:"100%",pointerEvents:"none"}}>{fieldPolygons.map((points,i)=><polygon key={i} points={points} fill="#b9dda0" fillOpacity=".42" stroke="#f6fff1" strokeWidth="5" strokeDasharray="12 7"/> )}</svg>
    {items.map(i=><button key={i.id} type="button" onPointerDown={e=>{e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:i.id,pointer:e.pointerId};setSelected(i.id);}} onPointerMove={e=>{if(drag.current?.id===i.id&&drag.current.pointer===e.pointerId){const p=point(e);update(i.id,{x:p.x,y:p.y});}}} onPointerUp={()=>{if(drag.current?.id===i.id)drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} style={{position:"absolute",left:i.x+"%",top:i.y+"%",transform:"translate(-50%,-50%) rotate("+i.rotation+"deg)",width:i.size,height:i.size,border:selected===i.id?"2px solid #e99b22":"1px solid #ffffff99",borderRadius:14,background:selected===i.id?"#ffffffd9":"#ffffffb8",boxShadow:"0 3px 8px #2344",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",touchAction:"none",zIndex:selected===i.id?3:2}}>
      <span style={{fontSize:i.size*.48,lineHeight:1}}>{i.emoji}</span><small style={{fontSize:9,color:"#254735",maxWidth:"100%",overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{i.label}</small>
     </button>)}
    {!items.length&&<div style={{position:"absolute",top:"42%",left:0,right:0,textAlign:"center",color:"#24543b",fontWeight:700,pointerEvents:"none"}}>از نوار پایین یک آیکون انتخاب کن و روی زمین بگذار</div>}
    {tool&&<div style={{position:"absolute",top:10,left:10,background:"#fff",borderRadius:20,padding:"7px 12px",fontSize:12,boxShadow:"0 2px 8px #0002"}}>محل {tool.label} را روی نقشه لمس کن · <button type="button" onClick={e=>{e.stopPropagation();setTool(null);}} style={{border:0,background:"none",color:"#a22"}}>لغو</button></div>}
   </div>
   {active&&<div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10,padding:"9px 8px",background:"#fff",borderTop:"1px solid #dce8dd"}}>
    <b style={{fontSize:12}}>{active.emoji} {active.label}</b>
    <button type="button" onClick={()=>update(active.id,{size:Math.max(36,active.size-8)})} style={{border:0,borderRadius:18,padding:8,background:"#edf4ed"}}><Minus size={16}/></button>
    <button type="button" onClick={()=>update(active.id,{size:Math.min(116,active.size+8)})} style={{border:0,borderRadius:18,padding:8,background:"#edf4ed"}}><Plus size={16}/></button>
    <button type="button" onClick={()=>update(active.id,{rotation:(active.rotation+15)%360})} style={{border:0,borderRadius:18,padding:8,background:"#edf4ed"}}><RotateCw size={16}/></button>
    <button type="button" onClick={()=>{setItems(old=>old.filter(x=>x.id!==active.id));setSelected(null);}} style={{border:0,borderRadius:18,padding:8,background:"#fff0ef",color:"#b42318"}}><Trash2 size={16}/></button>
   </div>}
   <div style={{display:"flex",gap:8,overflowX:"auto",padding:"10px 12px calc(10px + env(safe-area-inset-bottom))",background:"#fff",borderTop:"1px solid #dce8dd",flexShrink:0}}>
    {tools.map((t,index)=><button type="button" key={t.kind+"-"+index} onClick={()=>{setTool(t);setSelected(null);}} style={{flex:"0 0 76px",minWidth:76,border:tool===t?"2px solid #21834f":"1px solid #e0e8e1",borderRadius:12,padding:"7px 4px",background:tool===t?"#e8f5e9":"#f8faf8",display:"flex",alignItems:"center",flexDirection:"column",gap:4,color:"#234735"}}><span style={{fontSize:25}}>{t.emoji}</span><small style={{fontSize:10,whiteSpace:"nowrap"}}>{t.label}</small></button>)}
   </div>
   <div style={{fontSize:10,textAlign:"center",padding:"4px 8px",background:"#fff",color:"#718176"}}>برای جابه‌جایی، آیکون را بکش · برای تغییر اندازه، آیکون را انتخاب کن</div>
  </div>}
 </div>;
}

export function FarmMapLayoutPreview({farmId}:{farmId:string}){
 const [items,setItems]=useState<Item[]>([]);
 useEffect(()=>{let active=true;async function load(){const r=await db.from("farm_map_layouts").select("layout").eq("farm_id",farmId).maybeSingle();if(active&&!r.error)setItems(Array.isArray(r.data?.layout?.items)?r.data.layout.items:[]);}void load();return()=>{active=false;};},[farmId]);
 return <>{items.map(i=>i.kind==="productivity"?<ProductivityMapIndicator key={i.id} farmId={farmId} position={{x:i.x,y:i.y}}/>:<div key={i.id} title={i.label} style={{position:"absolute",left:i.x+"%",top:i.y+"%",transform:"translate(-50%,-50%) rotate("+i.rotation+"deg)",fontSize:Math.max(20,i.size*.55),filter:"drop-shadow(0 2px 2px #0005)",pointerEvents:"none",zIndex:7}}>{i.emoji}</div>)}</>;
}
