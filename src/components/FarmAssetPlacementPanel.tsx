import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { supabase } from "../lib/supabase";
// @ts-ignore - plain JavaScript projection module.
import { createProjection } from "../engine/geo/projection.js";

type Field={id:string;field_name:string;boundary:any};
type Kind="house"|"warehouse"|"livestock_shed"|"greenhouse"|"water_tank"|"water_reservoir"|"fish_pond"|"pump_house";
const catalog:Record<Kind,{label:string;asset_type:string;width:number;depth:number;height:number}>={
 house:{label:"خانه و ساختمان",asset_type:"other",width:10,depth:8,height:3.5},
 warehouse:{label:"انبار کشاورزی",asset_type:"other",width:16,depth:12,height:5},
 livestock_shed:{label:"دامداری و آغل",asset_type:"other",width:18,depth:10,height:4},
 greenhouse:{label:"گلخانه",asset_type:"other",width:20,depth:8,height:4},
 water_tank:{label:"مخزن آب",asset_type:"water_tank",width:3,depth:3,height:3},
 water_reservoir:{label:"استخر ذخیره آب",asset_type:"other",width:12,depth:10,height:2.5},
 fish_pond:{label:"استخر پرورش ماهی",asset_type:"other",width:12,depth:8,height:2},
 pump_house:{label:"ایستگاه پمپاژ",asset_type:"irrigation_pump",width:3,depth:3,height:2.5}
};
const db=supabase as any;
function geom(v:any){try{const g=typeof v==="string"?JSON.parse(v):v;return g?.type==="Feature"?g.geometry:g;}catch{return null;}}
function getRing(v:any):[number,number][]{const g=geom(v),r=g?.type==="Polygon"?g.coordinates?.[0]:g?.type==="MultiPolygon"?g.coordinates?.[0]?.[0]:null;return Array.isArray(r)?r.map((p:any)=>[Number(p[0]),Number(p[1])] as [number,number]).filter(p=>p.every(Number.isFinite)):[];}
function pointInside(x:number,z:number,ring:[number,number][]){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/((b[1]-a[1])||1e-12)+a[0])hit=!hit;}return hit;}
function Preview({kind,w,d,h}:{kind:Kind;w:number;d:number;h:number}){
 return <div style={{height:132,background:"#e6eee3",borderRadius:10,overflow:"hidden"}}><Canvas camera={{position:[w*1.5,h*2+3,d*1.7],fov:40}}><ambientLight intensity={1.2}/><directionalLight position={[8,12,8]} intensity={1.6} castShadow/>
 {kind==="water_tank"? <><mesh position={[0,h/2,0]}><cylinderGeometry args={[w/2,w/2,h,32]}/><meshStandardMaterial color="#aebbc2" metalness={.4}/></mesh><mesh position={[0,h+.08,0]}><cylinderGeometry args={[w/2+.05,w/2+.05,.16,32]}/><meshStandardMaterial color="#647782"/></mesh></>:
 (kind==="water_reservoir"||kind==="fish_pond")?<><mesh position={[0,.18,0]}><boxGeometry args={[w,.36,d]}/><meshStandardMaterial color="#9d927c"/></mesh><mesh position={[0,.4,0]}><boxGeometry args={[w*.88,.06,d*.86]}/><meshStandardMaterial color="#3197b1" roughness={.2}/></mesh></>:
 <><mesh position={[0,h/2,0]}><boxGeometry args={[w,h,d]}/><meshStandardMaterial color={kind==="greenhouse"?"#b9d9c0":"#d9cbb0"} transparent={kind==="greenhouse"} opacity={kind==="greenhouse"?.6:1}/></mesh><mesh position={[0,h+.15,0]}><boxGeometry args={[w+.3,.3,d+.3]}/><meshStandardMaterial color="#59646a"/></mesh></>}
 <gridHelper args={[Math.max(w,d)*2,12,"#91a48e","#c1cdbd"]} position={[0,-.04,0]}/><OrbitControls enablePan={false} minDistance={7} maxDistance={70}/></Canvas></div>;
}
export default function FarmAssetPlacementPanel({farmId,fields,onSaved}:{farmId:string;fields:Field[];onSaved?:()=>void}){
 const [open,setOpen]=useState(false),[kind,setKind]=useState<Kind>("house"),[name,setName]=useState("");
 const base=catalog[kind];const [w,setW]=useState(base.width),[d,setD]=useState(base.depth),[h,setH]=useState(base.height);
 const [point,setPoint]=useState<{latitude:number;longitude:number}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [pending,setPending]=useState<any[]>([]),[editingId,setEditingId]=useState<string|null>(null);
 useEffect(()=>{let active=true;db.from("farm_assets").select("id,asset_name,metadata,created_at").eq("farm_id",farmId).eq("status","active").eq("is_location_confirmed",false).order("created_at",{ascending:false}).limit(20).then(({data,error}:any)=>{if(active&&!error)setPending(data||[]);});return()=>{active=false;};},[farmId,open]);
 function loadPending(item:any){const k=String(item.metadata?.kind||"");if(Object.prototype.hasOwnProperty.call(catalog,k)){const selected=k as Kind;setKind(selected);setW(Number(item.metadata?.width_m)||catalog[selected].width);setD(Number(item.metadata?.depth_m)||catalog[selected].depth);setH(Number(item.metadata?.height_m)||catalog[selected].height);}setName(item.asset_name||"");setEditingId(item.id);setPoint(null);setNotice("امکان ثبت‌شده انتخاب شد؛ محل آن را روی نقشه مشخص کن.");setError("");}
 const primary=useMemo(()=>fields.map(field=>({field,ring:getRing(field.boundary)})).filter(x=>x.ring.length>=4).sort((a,b)=>b.ring.length-a.ring.length)[0],[fields]);
 const map=useMemo(()=>{if(!primary)return null;const ring=primary.ring,center={longitude:ring.reduce((s,p)=>s+p[0],0)/ring.length,latitude:ring.reduce((s,p)=>s+p[1],0)/ring.length},projection=createProjection(center),local=ring.map(p=>projection.toLocal(p[0],p[1])),xs=local.map(p=>p[0]),zs=local.map(p=>p[1]),bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)},sx=Math.max(1,bounds.maxX-bounds.minX),sz=Math.max(1,bounds.maxZ-bounds.minZ),points=local.map(([x,z])=>({x:40+(x-bounds.minX)/sx*920,y:40+(z-bounds.minZ)/sz*620}));return{projection,local,bounds,sx,sz,polygon:points.map(p=>p.x+","+p.y).join(" ")};},[primary]);
 function changeKind(k:Kind){setKind(k);setW(catalog[k].width);setD(catalog[k].depth);setH(catalog[k].height);setPoint(null);setNotice("");setError("");}
 function selectPoint(e:MouseEvent<SVGSVGElement>){if(!map)return;const r=e.currentTarget.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*1000,y=(e.clientY-r.top)/r.height*700,lx=map.bounds.minX+(x-40)/920*map.sx,lz=map.bounds.minZ+(y-40)/620*map.sz;if(!pointInside(lx,lz,map.local)){setPoint(null);setError("نقطه انتخاب‌شده بیرون از مرز قطعه است.");return;}const p=map.projection.toWgs84(lx,lz);setPoint({latitude:p.latitude,longitude:p.longitude});setError("");setNotice("محل پیشنهادی انتخاب شد؛ برای ثبت نهایی تأیید کن.");}
 async function save(placed:boolean){if(!primary){setError("مرز معتبر قطعه پیدا نشد.");return;}if(!name.trim()){setError("نام امکان را وارد کن.");return;}if(placed&&!point){setError("ابتدا محل واقعی سازه را روی نقشه انتخاب کن.");return;}if(![w,d,h].every(v=>Number.isFinite(v)&&v>0&&v<=10000)){setError("ابعاد باید مثبت و برحسب متر باشند.");return;}setBusy(true);setError("");try{const now=new Date().toISOString(),def=catalog[kind],area=w*d,volume=kind==="water_tank"?Math.PI*Math.pow(w/2,2)*h:(kind==="water_reservoir"||kind==="fish_pond")?area*h:null;const payload={farm_id:farmId,field_id:primary.field.id,asset_type:def.asset_type,asset_name:name.trim(),location:placed&&point?{type:"Point",coordinates:[point.longitude,point.latitude]}:null,location_source:placed?"farmer_pin":null,is_location_confirmed:placed,location_confirmed_at:placed?now:null,status:"active",metadata:{kind,width_m:w,depth_m:d,height_m:h,diameter_m:w,measurement_status:"farmer_estimate",measurement_unit:"m",placement_status:placed?"farmer_confirmed":"unplaced",area_m2:area,volume_m3:volume}};let savedId=editingId;if(editingId){const {error:e}=await db.from("farm_assets").update(payload).eq("id",editingId).eq("farm_id",farmId);if(e)throw e;}else{const {data,error:e}=await db.from("farm_assets").insert(payload).select("id").single();if(e)throw e;savedId=data?.id||null;}setNotice(placed?"امکان با محل و ابعاد اعلام‌شده ثبت شد.":"مشخصات امکان ذخیره شد؛ می‌توانی بعداً از فهرست موارد ثبت‌شده جانمایی آن را کامل کنی.");setEditingId(placed?null:savedId);setName(placed?"":name);setPoint(null);const {data:pendingRows}=await db.from("farm_assets").select("id,asset_name,metadata,created_at").eq("farm_id",farmId).eq("status","active").eq("is_location_confirmed",false).order("created_at",{ascending:false}).limit(20);setPending(pendingRows||[]);onSaved?.();}catch(e:any){setError(e?.message||"ذخیره انجام نشد.");}finally{setBusy(false);}}
 const area=w*d,volume=kind==="water_tank"?Math.PI*Math.pow(w/2,2)*h:(kind==="water_reservoir"||kind==="fish_pond")?area*h:null;
 return <><button type="button" onClick={()=>setOpen(v=>!v)} style={{position:"absolute",right:10,top:52,zIndex:4,border:"1px solid #b9cbb8",background:"#fff",color:"#294a34",borderRadius:10,padding:"8px 11px",fontSize:11,fontWeight:800}}>{open?"بستن امکانات":"افزودن امکانات مزرعه"}</button>
 {open&&<div dir="rtl" style={{position:"absolute",zIndex:5,right:10,top:94,width:"min(360px,calc(100% - 20px))",maxHeight:"calc(100% - 112px)",overflow:"auto",background:"#fffffffa",border:"1px solid #cbd9c8",borderRadius:15,padding:12,boxShadow:"0 8px 30px #203b2830",color:"#294a34"}}>
 <b style={{fontSize:13}}>ثبت و جانمایی امکانات مزرعه</b>
 {pending.length>0&&<div style={{marginTop:8,padding:8,background:"#f5f7f2",borderRadius:9}}><div style={{fontSize:10,fontWeight:800,marginBottom:5}}>موارد ثبت‌شده و بدون جانمایی</div>{pending.map(item=><button key={item.id} type="button" onClick={()=>loadPending(item)} style={{display:"block",width:"100%",textAlign:"right",padding:6,marginTop:4,border:"1px solid #d5dfd1",borderRadius:7,background:editingId===item.id?"#e1eddd":"#fff",color:"#294a34",fontSize:10}}>{item.asset_name} · تکمیل محل</button>)}</div>}
 <label style={label}>نوع امکان<select value={kind} onChange={e=>changeKind(e.target.value as Kind)} style={input}>{Object.entries(catalog).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></label>
 <label style={label}>نام امکان<input value={name} onChange={e=>setName(e.target.value)} placeholder={base.label} style={input}/></label>
 <Preview kind={kind} w={w} d={d} h={h}/>
 <div style={{fontSize:10,color:"#607a63",margin:"7px 0"}}>ابعاد واقعی تقریبی برحسب متر؛ مقیاس نمایشی مدل مستقل است.</div>
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7}}><label style={label}>طول / قطر (متر)<input type="number" min=".1" step=".1" value={w} onChange={e=>setW(Number(e.target.value))} style={input}/></label><label style={label}>عرض (متر)<input type="number" min=".1" step=".1" value={d} onChange={e=>setD(Number(e.target.value))} style={input}/></label><label style={label}>ارتفاع / عمق (متر)<input type="number" min=".1" step=".1" value={h} onChange={e=>setH(Number(e.target.value))} style={input}/></label></div>
 <div style={{fontSize:10,background:"#eef5ec",borderRadius:8,padding:8,margin:"7px 0"}}>مساحت تقریبی: {area.toFixed(1)} مترمربع {volume!==null?" · حجم تقریبی: "+volume.toFixed(1)+" مترمکعب":""}</div>
 <b style={{fontSize:11}}>محل واقعی را روی نقشه انتخاب کن</b>
 {map?<svg viewBox="0 0 1000 700" onClick={selectPoint} style={{width:"100%",height:145,display:"block",marginTop:6,borderRadius:9,background:"#e8efe4",border:"1px solid #d2dfce",touchAction:"manipulation",cursor:"crosshair"}}><polygon points={map.polygon} fill="#b9d0ad" stroke="#547b52" strokeWidth="8" strokeLinejoin="round"/>{point&&(()=>{const q=map.projection.toLocal(point.longitude,point.latitude),x=40+(q[0]-map.bounds.minX)/map.sx*920,y=40+(q[1]-map.bounds.minZ)/map.sz*620;return <circle cx={x} cy={y} r="18" fill="#d97706" stroke="white" strokeWidth="7"/>})()}</svg>:<div style={{fontSize:10,color:"#9a4d36"}}>مرز معتبر قطعه در دسترس نیست.</div>}
 {point&&<div style={{fontSize:9,color:"#607a63"}}>مختصات انتخابی: {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}</div>}
 {notice&&<div role="status" style={message}>{notice}</div>}{error&&<div role="alert" style={{...message,color:"#9a3f2d",background:"#fff0eb"}}>{error}</div>}
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,marginTop:9}}><button type="button" disabled={busy} onClick={()=>save(false)} style={action}>{busy?"ذخیره…":"ذخیره بدون جانمایی"}</button><button type="button" disabled={busy||!point} onClick={()=>save(true)} style={{...action,background:"#2f7548",color:"#fff"}}>{busy?"ذخیره…":"تأیید محل و ثبت"}</button></div>
 <div style={{fontSize:9,color:"#718472",lineHeight:1.6,marginTop:8}}>ابعاد تخمینی و بر اساس گفته کشاورز است؛ مساحت و حجم برآورد هندسی‌اند، نه برداشت نقشه‌برداری.</div>
 </div>}</>;
}
const label:CSSProperties={display:"block",fontSize:10,fontWeight:700,color:"#49634b",margin:"8px 0 4px"};
const input:CSSProperties={display:"block",width:"100%",boxSizing:"border-box",marginTop:4,border:"1px solid #cbd9c8",borderRadius:8,padding:8,fontSize:11,color:"#294a34",background:"#fff"};
const action:CSSProperties={border:"1px solid #cbd9c8",background:"#f2f6ef",color:"#294a34",borderRadius:9,padding:8,fontSize:10,fontWeight:800};
const message:CSSProperties={fontSize:10,color:"#31543c",background:"#eef5ec",padding:7,borderRadius:8,marginTop:7};
