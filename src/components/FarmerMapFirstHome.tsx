import {useEffect,useState} from "react";
import FarmerDailyAgenda from "./FarmerDailyAgenda";
import type {Session} from "@supabase/supabase-js";
import {MapPin,Plus,Sprout} from "lucide-react";
import {supabase} from "../lib/supabase";
import FarmMapBuilder,{FarmMapLayoutPreview} from "./FarmMapBuilder";

type Farm={id:string;farm_name:string;total_area:number|null;area_unit:string;water_structures?:unknown[]|null;irrigation_systems?:unknown[]|null;registration_profile?:any;};
type Field={id:string;farm_id:string;field_name:string;area:number|null;area_unit:string;boundary:any};
type Recommendation={id:string;request_id:string;farm_id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;farmer_note:string|null;field_id:string|null};
type AIRecommendation={id:string;farm_id:string;field_id:string|null;title:string;recommendation_text:string;recommendation_type:string;confidence_level:string|null;risk_level:string;status:string;valid_until:string|null;requires_expert_review:boolean};
type CropCycle={id:string;farm_id:string;field_id:string|null;crop_label:string|null;variety_label:string|null;crop_role:string;tree_age_years:number|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;tree_count:number|null;plant_spacing_m:number|null;row_spacing_m:number|null;planting_pattern:string|null;status:string};
type IrrigationEvent={id:string;farm_id:string;field_id:string|null;irrigation_method:string;water_source:string|null;started_at:string;notes:string|null};
type FarmAssetType="tree"|"irrigation_valve"|"irrigation_pump"|"irrigation_line"|"water_tank"|"canal"|"drainage"|"building"|"sensor"|"other";
type FarmAsset={id:string;farm_id:string;field_id:string|null;asset_type:FarmAssetType;asset_name:string;location:any;location_source:string;position_accuracy_m:number|null;is_location_confirmed:boolean;status:string;notes:string|null;metadata?:Record<string,any>};
type FarmPondFeature={id:string;farm_id:string;field_id:string|null;feature_type:"pond"|"reservoir";geometry:any;is_geometry_confirmed:boolean;status:string;width_m:number|null;depth_m:number|null;length_m:number|null;capacity_value:number|null;capacity_unit:string|null;attributes:Record<string,any>};
type FarmRouteFeature={id:string;feature_type:string;geometry:any;attributes:Record<string,any>;status:string};
type AssetPoint={lat:number;lng:number;accuracy:number|null;source:"farmer_pin"|"device_gps"};
declare global{interface Window{L?:any}}
const db=supabase as any;
const assetTypeFa=(t:FarmAssetType,metadata?:Record<string,any>)=>({tree:"درخت",house:"خانه",warehouse:"انبار",livestock:"دامداری",greenhouse:"گلخانه",gate:"ورودی",fence:"حصار",pump:"پمپ",well:"چاه",crop:"کشت",irrigation_valve:"شیر آبیاری",irrigation_pump:"پمپ",irrigation_line:"خط آبیاری",water_tank:"مخزن آب",canal:"کانال",drainage:"زهکش",building:"ساختمان",sensor:"حسگر",other:"سایر"}[String(metadata?.kind||t)]||"دارایی");
const n=(v:number)=>v.toLocaleString("fa-IR",{maximumFractionDigits:2});
function boundaryRings(value:any):[number,number][][]{try{const g=typeof value==="string"?JSON.parse(value):value;if(!g?.coordinates)return[];const polygons=g.type==="MultiPolygon"?g.coordinates:g.type==="Polygon"?[g.coordinates]:[];return polygons.flatMap((p:any[])=>p.filter((r:any)=>Array.isArray(r)&&r.length>=4).map((r:any)=>r.map((xy:any)=>[Number(xy[1]),Number(xy[0])] as [number,number])));}catch{return[];}}
type MapSelection={kind:"field"|"crop"|"water"|"task"|"pond";id:string;title:string;detail:string;fieldId:string|null};
function projectRing(ring:[number,number][],bounds:{minLat:number;maxLat:number;minLng:number;maxLng:number}){
 const meanLat=(bounds.minLat+bounds.maxLat)/2*Math.PI/180,cosLat=Math.max(Math.cos(meanLat),0.05),centerLat=(bounds.minLat+bounds.maxLat)/2,centerLng=(bounds.minLng+bounds.maxLng)/2,span=Math.max((bounds.maxLng-bounds.minLng)*cosLat,bounds.maxLat-bounds.minLat,0.00001);
 return ring.map(([lat,lng])=>{const x=(lng-centerLng)*cosLat/span,y=(lat-centerLat)/span;return [300+(x-y)*215,165+(x+y)*108] as [number,number];});
}
function IsoFarmMap({fields,crops,irrigation,recommendations,aiRecommendations,assets,ponds,routes,pondDrawing,pondDraft,onPlacePondPoint,routeDrawing,routeDraft,onPlaceRoutePoint,selection,onSelect,placing,onPlacePoint}:{fields:Field[];crops:CropCycle[];irrigation:IrrigationEvent[];recommendations:Recommendation[];aiRecommendations:AIRecommendation[];assets:FarmAsset[];ponds:FarmPondFeature[];routes:FarmRouteFeature[];pondDrawing:boolean;pondDraft:AssetPoint[];onPlacePondPoint:(p:AssetPoint)=>void;routeDrawing:boolean;routeDraft:AssetPoint[];onPlaceRoutePoint:(p:AssetPoint)=>void;selection:MapSelection|null;onSelect:(s:MapSelection|null)=>void;placing:boolean;onPlacePoint:(p:AssetPoint)=>void}){
 const allRings=fields.flatMap(f=>boundaryRings(f.boundary)),all=allRings.flat();const bounds=all.length?{minLat:Math.min(...all.map(p=>p[0])),maxLat:Math.max(...all.map(p=>p[0])),minLng:Math.min(...all.map(p=>p[1])),maxLng:Math.max(...all.map(p=>p[1]))}:null;
 const projected=fields.map(field=>{const rings=boundaryRings(field.boundary).map(r=>projectRing(r,bounds!));const first=rings[0]??[];const center=first.length?first.reduce((a,p)=>[a[0]+p[0]/first.length,a[1]+p[1]/first.length],[0,0] as [number,number]):null;return{field,rings,center};});
 const selectedField=selection?.fieldId??null;
 if(!bounds||!projected.some(x=>x.rings.length))return <div className="myfarm-iso-stage"><div className="myfarm-map-empty"><MapPin size={25}/><b>برای نمایش نقشه، شکل تقریبی زمین کافی است</b><span>اگر هنوز شکل زمین را نمی‌دانی، می‌توانی بعداً آن را اضافه کنی.</span></div></div>;
 const assetPoints=assets.filter(a=>a.status==="active"&&a.is_location_confirmed).map(a=>{let g=a.location;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}const coords=g?.coordinates; if(g?.type!=="Point"||!Array.isArray(coords)||coords.length<2)return null;const ring=projectRing([[Number(coords[1]),Number(coords[0])]],bounds)[0];return ring?{asset:a,x:ring[0],y:ring[1]}:null;}).filter(Boolean) as {asset:FarmAsset;x:number;y:number}[];
 return <div className="myfarm-iso-stage">
  <svg className={"myfarm-iso-svg"+(placing?" is-placing":"")} viewBox="0 0 600 360" role="img" aria-label="نمای ایزومتریک قطعات ثبت‌شده مزرعه" onClick={e=>{if(!placing&&!pondDrawing&&!routeDrawing)return;const svg=e.currentTarget;const ctm=svg.getScreenCTM();if(!ctm)return;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(ctm.inverse());const a=(p.x-300)/215,b=(p.y-165)/108,x=(a+b)/2,y=(b-a)/2,meanLat=(bounds.minLat+bounds.maxLat)/2*Math.PI/180,cosLat=Math.max(Math.cos(meanLat),0.05),span=Math.max((bounds.maxLng-bounds.minLng)*cosLat,bounds.maxLat-bounds.minLat,0.00001);const lat=(bounds.minLat+bounds.maxLat)/2+y*span,lng=(bounds.minLng+bounds.maxLng)/2+x*span/cosLat;if(Number.isFinite(lat)&&Number.isFinite(lng)){const point={lat,lng,accuracy:null,source:"farmer_pin" as const};if(pondDrawing)onPlacePondPoint(point);else if(routeDrawing)onPlaceRoutePoint(point);else onPlacePoint(point);}}}>
   <defs><linearGradient id="farmTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c6e4b8"/><stop offset="1" stopColor="#79b77d"/></linearGradient><linearGradient id="farmSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#57916a"/><stop offset="1" stopColor="#316b4d"/></linearGradient><pattern id="farmRows" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="skewY(-18)"><path d="M0 0H14" stroke="#ffffff" strokeOpacity=".22" strokeWidth="2"/></pattern></defs>
   <ellipse cx="300" cy="300" rx="250" ry="28" fill="#1f513a" opacity=".10"/>
   {projected.map(({field,rings,center})=>rings.map((ring,i)=>{const points=ring.map(p=>p.join(",")).join(" ");const side=ring.map(p=>p.join(",")).join(" ")+" "+ring.slice().reverse().map(([x,y])=>x+","+(y+20)).join(" ");return <g key={field.id+"-"+i} className={selectedField===field.id?"is-selected":""} onClick={()=>onSelect({kind:"field",id:field.id,title:field.field_name,detail:"قطعه ثبت‌شده · "+(field.area===null?"مساحت نامشخص":n(Number(field.area))+" "+(field.area_unit==="hectare"?"هکتار":field.area_unit)),fieldId:field.id})} role="button" tabIndex={0} aria-label={"انتخاب "+field.field_name}>
    <polygon points={side} fill="url(#farmSide)" stroke="#326d4c" strokeWidth="1.5"/><polygon points={points} fill="url(#farmTop)" stroke={selectedField===field.id?"#d99a36":"#2d7650"} strokeWidth={selectedField===field.id?4:2}/><polygon points={points} fill="url(#farmRows)" opacity=".8"/>{center&&<text x={center[0]} y={center[1]} textAnchor="middle" dominantBaseline="middle" className="myfarm-iso-field-label">{field.field_name}</text>}
   </g>;}))}
   {ponds.filter(p=>p.status!=="removed").map(pond=>boundaryRings(pond.geometry).map((ring,i)=><polygon key={pond.id+"-"+i} points={projectRing(ring,bounds).map(p=>p.join(",")).join(" ")} fill={pond.status==="active"?"#3d9bc0":"#9aa5a5"} fillOpacity={(pond.is_geometry_confirmed && pond.status==="active") ? 0.32 : 0.12} stroke={pond.is_geometry_confirmed&&pond.status==="active"?"#176f9b":"#d18b36"} strokeWidth="2.5" strokeDasharray={pond.is_geometry_confirmed&&pond.status==="active"?"":"6 4"} onClick={e=>{e.stopPropagation();onSelect({kind:"pond",id:pond.id,title:pond.attributes?.name||(pond.feature_type==="pond"?"استخر":"مخزن روباز"),detail:(pond.status==="active"?"فعال":"غیرفعال/از رده خارج")+(pond.is_geometry_confirmed?"":" · محدوده تخمینی؛ فقط محل تقریبی ثبت شده")+" · "+(pond.attributes?.purpose||"کاربری ثبت‌نشده")+" · "+(pond.capacity_value!==null?"ظرفیت اعلامی "+pond.capacity_value+" "+(pond.capacity_unit==="m3"?"مترمکعب":pond.capacity_unit||""):"ظرفیت ثبت‌نشده"),fieldId:pond.field_id});}}/>))}
   {routes.filter(route=>route.status==="active").map(route=>{let g=route.geometry;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}const coords=g?.type==="LineString"?g.coordinates:[];if(!Array.isArray(coords)||coords.length<2)return null;const color=route.feature_type==="canal"?"#3287b5":route.feature_type==="drain"?"#687b82":route.feature_type.startsWith("irrigation")?"#27865a":route.feature_type==="fence"?"#8a7863":"#b87518";return <polyline key={route.id} points={coords.map((xy:any)=>projectRing([[Number(xy[1]),Number(xy[0])]],bounds)[0].join(",")).join(" ")} fill="none" stroke={color} strokeWidth="4" strokeDasharray={route.feature_type==="farm_route"||route.feature_type==="fence"?"7 5":""} strokeLinecap="round"/>;})}
   {routeDraft.length>0&&<polyline points={routeDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="none" stroke="#e49a24" strokeWidth="5" strokeDasharray="6 4" strokeLinecap="round" />}
   {pondDraft.length>0&&<>{pondDraft.length>=3&&<polygon points={pondDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="#e49a24" fillOpacity=".16" stroke="#e49a24" strokeWidth="2"/>}<polyline points={pondDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="none" stroke="#e49a24" strokeWidth="4" strokeDasharray="7 5"/>{pondDraft.map((p,i)=>{const q=projectRing([[p.lat,p.lng]],bounds)[0];return <circle key={"pond-draft-"+i} cx={q[0]} cy={q[1]} r="5" fill="#e49a24" stroke="#fff" strokeWidth="2"/>;})}</>}
   {assetPoints.map(({asset,x,y})=><g key={asset.id} className="myfarm-asset-marker" transform={"translate("+x+","+y+")"} onClick={e=>{e.stopPropagation();onSelect({kind:"field",id:asset.id,title:asset.asset_name,detail:"موقعیت ثبت‌شده توسط کشاورز · تقریبی · "+assetTypeFa(asset.asset_type,asset.metadata)+(asset.position_accuracy_m? " · دقت GPS حدود "+n(asset.position_accuracy_m)+" متر":""),fieldId:asset.field_id});}} role="button" tabIndex={0}><circle r="12" fill="#fff" stroke="#2d7650" strokeWidth="2"/><text y="4" textAnchor="middle">{(asset.metadata?.kind==="tree"||asset.asset_type==="tree")?"🌳":asset.asset_type.startsWith("irrigation")?"⚙️":asset.asset_type==="water_tank"||asset.asset_type==="canal"?"💧":asset.metadata?.kind==="house"||asset.metadata?.kind==="warehouse"?"🏠":"📍"}</text></g>)}
   {placing&&<g className="myfarm-place-hint"><rect x="175" y="315" width="250" height="28" rx="14" fill="#245b43"/><text x="300" y="333" textAnchor="middle" fill="#fff" fontSize="11">برای ثبت موقعیت، روی نقشه بزن</text></g>}
   {projected.map(({field,center})=>{if(!center)return null;const crop=crops.find(x=>x.field_id===field.id&&x.status==="active");const water=irrigation.find(x=>x.field_id===field.id);const recs=recommendations.filter(x=>x.field_id===field.id),ai=aiRecommendations.find(x=>x.field_id===field.id);return <g key={"markers-"+field.id}>
    {crop&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]-24)+","+(center[1]-10)+")"} onClick={()=>onSelect({kind:"crop",id:crop.id,title:crop.crop_label||"کشت ثبت‌شده",detail:"رقم: "+(crop.variety_label||"ثبت نشده")+" · سن: "+(crop.tree_age_years===null?"ثبت نشده":n(crop.tree_age_years)+" سال"),fieldId:field.id})} role="button" tabIndex={0}><circle r="15" fill="#fff" stroke="#4c9363" strokeWidth="2"/><text y="5" textAnchor="middle">🌿</text></g>}
    {water&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]+24)+","+(center[1]-10)+")"} onClick={()=>onSelect({kind:"water",id:water.id,title:"آبیاری ثبت‌شده",detail:"روش: "+water.irrigation_method+" · منبع: "+(water.water_source||"ثبت نشده")+" · "+new Date(water.started_at).toLocaleDateString("fa-IR"),fieldId:field.id})} role="button" tabIndex={0}><circle r="15" fill="#fff" stroke="#438bb4" strokeWidth="2"/><text y="5" textAnchor="middle">💧</text></g>}
    {recs.map((rec,index)=><g key={rec.id} className="myfarm-iso-marker" transform={"translate("+center[0]+","+(center[1]-48-index*29)+")"} onClick={()=>onSelect({kind:"task",id:rec.id,title:rec.title,detail:rec.instructions,fieldId:field.id})} role="button" tabIndex={0} aria-label={"اقدام: "+rec.title}><circle r="14" fill="#fff" stroke={rec.priority==="urgent"?"#c65b43":"#d49a42"} strokeWidth="2"/><text y="5" textAnchor="middle">!</text></g>)}
    {ai&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]+28)+","+(center[1]-48)+")"} onClick={()=>onSelect({kind:"task",id:ai.id,title:ai.title,detail:ai.recommendation_text,fieldId:field.id})} role="button" tabIndex={0}><circle r="14" fill="#fff" stroke="#799b65" strokeWidth="2"/><text y="5" textAnchor="middle">✦</text></g>}
   </g>;})}
  </svg>
  {selection&&<div className="myfarm-map-selection"><div><b>{selection.title}</b><p>{selection.detail}</p></div><button type="button" onClick={()=>onSelect(null)}>بستن</button></div>}
 </div>;
}
export default function FarmerMapFirstHome({session,onOpenFarms}:{session:Session;onOpenFarms:()=>void;onNavigate:(page:"weekly-plan"|"productivity")=>void}){
 const[farm,setFarm]=useState<Farm|null>(null),[fields,setFields]=useState<Field[]>([]),[crops,setCrops]=useState<CropCycle[]>([]),[irrigation,setIrrigation]=useState<IrrigationEvent[]>([]),[assets,setAssets]=useState<FarmAsset[]>([]),[ponds,setPonds]=useState<FarmPondFeature[]>([]),[routes,setRoutes]=useState<FarmRouteFeature[]>([]);
 const[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   setLoading(true);setError("");
   try{
    const{data:farms,error:farmsError}=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems,registration_profile").order("created_at",{ascending:false}).limit(1);
    if(farmsError)throw farmsError;
    const selectedFarm=(farms??[])[0] as Farm|undefined;
    if(!selectedFarm){if(active){setFarm(null);setFields([]);setCrops([]);setIrrigation([]);setAssets([]);setPonds([]);setRoutes([]);}return;}
    const [fieldResult,cropResult,waterResult,assetResult,pondResult,routeResult]=await Promise.all([
     db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary").eq("farm_id",selectedFarm.id).limit(500),
     db.from("crop_cycles").select("id,farm_id,field_id,crop_label,variety_label,crop_role,tree_age_years,yield_quantity,yield_unit,yield_period,tree_count,plant_spacing_m,row_spacing_m,planting_pattern,status").eq("farm_id",selectedFarm.id).in("status",["active","planned"]).limit(300),
     db.from("irrigation_events").select("id,farm_id,field_id,irrigation_method,water_source,started_at,notes").eq("farm_id",selectedFarm.id).order("started_at",{ascending:false}).limit(200),
     db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes,metadata").eq("farm_id",selectedFarm.id).eq("status","active").limit(500),
     db.from("farm_map_features").select("id,farm_id,field_id,feature_type,geometry,geometry_source,is_geometry_confirmed,status,width_m,depth_m,length_m,capacity_value,capacity_unit,attributes").eq("farm_id",selectedFarm.id).in("feature_type",["pond","reservoir"]).limit(500),
     db.from("farm_map_features").select("id,feature_type,geometry,attributes,status").eq("farm_id",selectedFarm.id).in("feature_type",["farm_route","canal","drain","irrigation_pipe","irrigation_main","irrigation_lateral","fence"]).in("status",["active","inactive"]).limit(200)
    ]);
    if(fieldResult.error)throw fieldResult.error;
    if(!active)return;
    setFarm(selectedFarm);setFields((fieldResult.data??[]) as Field[]);setCrops((cropResult.data??[]) as CropCycle[]);
    setIrrigation((waterResult.data??[]) as IrrigationEvent[]);setAssets((assetResult.data??[]) as FarmAsset[]);
    setPonds((pondResult.data??[]) as FarmPondFeature[]);setRoutes((routeResult.data??[]) as FarmRouteFeature[]);
   }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت نقشه مزرعه انجام نشد.");}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[session.user.id]);
 const completeBoundary=fields.some(field=>boundaryRings(field.boundary).length>0);
 const completeCrops=crops.length>0;
 const completeWater=(Array.isArray(farm?.water_structures)&&farm.water_structures.length>0)||(Array.isArray(farm?.irrigation_systems)&&farm.irrigation_systems.length>0);
 const complete=completeBoundary&&completeCrops&&completeWater;
 return <section className="farmer-map-first-home" dir="rtl">
  <div className="farmer-map-heading"><h2>نقشه مزرعه</h2></div>
  {loading?<div className="empty-state">در حال دریافت نقشه مزرعه…</div>:error?<div className="notice warning" role="alert">{error}</div>:!farm?<div className="myfarm-empty">
   <div className="myfarm-empty-map" aria-label="نقشه هنوز ساخته نشده است">
    <div className="myfarm-empty-map-label"><Sprout size={15}/> نقشه مزرعه</div>
    <svg viewBox="0 0 600 300" role="img" aria-label="طرح شماتیک مزرعه"><polygon points="90,105 305,22 510,108 295,195" fill="#78a978" stroke="#4c805e" strokeWidth="3"/><path d="M118 106L298 36M157 121L337 51M196 137L376 67M235 152L415 82M274 168L454 98" stroke="#fff" strokeOpacity=".5" strokeWidth="4"/></svg>
   </div>
   <div className="myfarm-empty-copy"><h3>هنوز مزرعه‌ای ثبت نکرده‌ای</h3><button type="button" onClick={onOpenFarms}><Plus size={16}/> ثبت نخستین مزرعه</button></div>
  </div>:<div style={{position:"relative",width:"100%",height:farm.id==="08872307-d7c5-448b-861e-ccbf85c17faf"?"clamp(280px,58vw,520px)":undefined,minHeight:farm.id==="08872307-d7c5-448b-861e-ccbf85c17faf"?280:undefined,maxHeight:farm.id==="08872307-d7c5-448b-861e-ccbf85c17faf"?520:undefined,overflow:"hidden",borderRadius:18,background:farm.id==="08872307-d7c5-448b-861e-ccbf85c17faf"?"#0e1114":undefined}}>
   {farm.id!=="08872307-d7c5-448b-861e-ccbf85c17faf"&&<IsoFarmMap fields={fields} crops={crops} irrigation={irrigation} recommendations={[]} aiRecommendations={[]} assets={assets} ponds={ponds} routes={routes} routeDrawing={false} routeDraft={[]} onPlaceRoutePoint={()=>{}} pondDrawing={false} pondDraft={[]} onPlacePondPoint={()=>{}} selection={null} onSelect={()=>{}} placing={false} onPlacePoint={()=>{}}/>}
   <FarmMapBuilder farmId={farm.id} farm={farm} crops={crops} fields={fields}/>
   <div aria-label={complete?"پرونده کامل":"پرونده ناقص"} title={complete?"پرونده کامل":"پرونده ناقص"} style={{position:"absolute",right:10,top:10,zIndex:10,pointerEvents:"none",display:"inline-flex",alignItems:"center",gap:5,padding:"3px 7px",borderRadius:999,background:"rgba(255,255,255,.55)",color:complete?"#167342":"#a15b12",fontSize:12,fontWeight:800}}>
    <span>{complete?"✓":"!"}</span><span>{complete?"کامل":"ناقص"}</span>
   </div>
  </div>}
  {farm&&<FarmerDailyAgenda farmId={farm.id}/>}
 </section>;
}

// Read-only map for a specialist. Data is fetched through the signed-in user's
// existing RLS permissions; farmId must come from the supervised-farm view.
export function SpecialistFarmMapView({farmId,stage="supervised"}:{farmId:string;stage?:"suggested"|"supervised"}){
 const [farm,setFarm]=useState<Farm|null>(null),[fields,setFields]=useState<Field[]>([]),[ponds,setPonds]=useState<FarmPondFeature[]>([]),[routes,setRoutes]=useState<FarmRouteFeature[]>([]);
 const [recommendations,setRecommendations]=useState<Recommendation[]>([]),[aiRecommendations,setAiRecommendations]=useState<AIRecommendation[]>([]);
 const [crops,setCrops]=useState<CropCycle[]>([]),[irrigation,setIrrigation]=useState<IrrigationEvent[]>([]),[assets,setAssets]=useState<FarmAsset[]>([]);
 const [selection,setSelection]=useState<MapSelection|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!db||!farmId){
    setFarm(null);setFields([]);setPonds([]);setRoutes([]);setRecommendations([]);setAiRecommendations([]);setCrops([]);setIrrigation([]);setAssets([]);setSelection(null);setError("");setLoading(false);return;
   }
   setLoading(true);setError("");setSelection(null);setFarm(null);setFields([]);setPonds([]);setRoutes([]);setRecommendations([]);setAiRecommendations([]);setCrops([]);setIrrigation([]);setAssets([]);
   try{
    const fr=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems").eq("id",farmId).maybeSingle();
    if(fr.error)throw fr.error;
    if(!fr.data)throw new Error("این مزرعه در محدوده دسترسی مجاز شما قرار ندارد.");
    const [fieldResult,recResult,aiResult,cropResult,waterResult,assetResult,pondResult,routeResult]=await Promise.all([
     db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary").eq("farm_id",farmId).limit(500),
     db.from("expert_recommendation_actions").select("id,request_id,farm_id,field_id,title,instructions,priority,starts_on,due_on,status,farmer_note").eq("farm_id",farmId).in("status",["approved","in_progress","completed","needs_review"]).limit(200),
     db.from("farm_recommendations").select("id,farm_id,field_id,title,recommendation_text,recommendation_type,confidence_level,risk_level,status,valid_until,requires_expert_review").eq("farm_id",farmId).eq("requires_expert_review",false).in("status",["suggested","accepted","in_progress"]).limit(200),
     db.from("crop_cycles").select("id,farm_id,field_id,crop_label,variety_label,crop_role,tree_age_years,status").eq("farm_id",farmId).in("status",["active","planned"]).limit(300),
     db.from("irrigation_events").select("id,farm_id,field_id,irrigation_method,water_source,started_at,notes").eq("farm_id",farmId).order("started_at",{ascending:false}).limit(200),
     db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes,metadata").eq("farm_id",farmId).eq("status","active").limit(500),
      db.from("farm_map_features").select("id,farm_id,field_id,feature_type,geometry,is_geometry_confirmed,status,width_m,depth_m,length_m,capacity_value,capacity_unit,attributes").eq("farm_id",farmId).in("feature_type",["pond","reservoir"]).limit(500),
      db.from("farm_map_features").select("id,feature_type,geometry,attributes,status").eq("farm_id",farmId).in("feature_type",["farm_route","canal","drain","irrigation_pipe","irrigation_main","irrigation_lateral","fence"]).in("status",["active","inactive"]).limit(200)
    ]);
    if(fieldResult.error)throw fieldResult.error;
    if(recResult.error)throw recResult.error;
    if(!active)return;
    setFarm(fr.data as Farm);setFields((fieldResult.data??[]) as Field[]);setRecommendations((recResult.data??[]) as Recommendation[]);
    setAiRecommendations(aiResult.error?[]:(aiResult.data??[]) as AIRecommendation[]);setCrops(cropResult.error?[]:(cropResult.data??[]) as CropCycle[]);
    setIrrigation(waterResult.error?[]:(waterResult.data??[]) as IrrigationEvent[]);setAssets(assetResult.error?[]:(assetResult.data??[]) as FarmAsset[]);setPonds(pondResult.error?[]:(pondResult.data??[]) as FarmPondFeature[]);setRoutes(routeResult.error?[]:(routeResult.data??[]) as FarmRouteFeature[]);
   }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت نقشه مزرعه انجام نشد.");}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[farmId]);
 return <section className="specialist-panel" dir="rtl">
  <div className="specialist-panel-head"><div><span className="eyebrow">نقشه سه‌بعدی مزرعه</span><h2>{farm?.farm_name||(stage==="suggested"?"بازدید و مطالعه اولیه مزرعه":"مزرعه تحت نظارت")}</h2></div><span className="specialist-panel-icon"><MapPin size={18}/></span></div>
  {!farmId?<div className="specialist-map-canvas-empty"><div className="specialist-map-empty-mark"><MapPin size={30}/></div><strong>هنوز کشاورزی را انتخاب نکرده‌اید</strong><span>پس از انتخاب پرونده کشاورز، نقشه ایزومتریک و اطلاعات همان مزرعه در این بوم نمایش داده می‌شود.</span></div>:loading?<div className="specialist-chart-empty">در حال دریافت نقشه و لایه‌های ثبت‌شده مزرعه…</div>:error?<div className="notice warning" role="alert">{error}</div>:<>
   <div style={{position:"relative",height:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?"clamp(280px,58vw,520px)":undefined,minHeight:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?280:undefined,maxHeight:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?520:undefined,overflow:"hidden",borderRadius:18,background:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?"#0e1114":undefined}}>
   {farmId!=="08872307-d7c5-448b-861e-ccbf85c17faf"&&<IsoFarmMap fields={fields} crops={crops} irrigation={irrigation} recommendations={recommendations} aiRecommendations={aiRecommendations} assets={assets} ponds={ponds} routes={routes} routeDrawing={false} routeDraft={[]} onPlaceRoutePoint={()=>{}} pondDrawing={false} pondDraft={[]} onPlacePondPoint={()=>{}} selection={selection} onSelect={setSelection} placing={false} onPlacePoint={()=>{}}/>}
   <FarmMapLayoutPreview farmId={farmId} fields={fields}/>
   </div>
   <p className="specialist-source-note">این نمای فقط‌خواندنی از همان مرز قطعات، کشت‌ها، دارایی‌های تأییدشده و اقدامات مجاز پرونده مزرعه استفاده می‌کند. ویرایش نقشه و ثبت موقعیت فقط از کارتابل کشاورز انجام می‌شود.</p>
  </>}
 </section>;
}
