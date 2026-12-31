import {useEffect,useState,lazy,Suspense} from "react";
import FarmerDailyAgenda from "./FarmerDailyAgenda";
import type {Session} from "@supabase/supabase-js";
import {MapPin,Plus,CheckCircle2,Circle,Pencil} from "lucide-react";
import {supabase} from "../lib/supabase";
import {parsePostgisGeometry} from "../engine/geo/postgis.js";
import FarmMap,{type FarmLocationCapture,type FarmPoint} from "../FarmMap";
import {FarmProductivityCompactLine} from "./FarmProductivitySummary";
import FarmFinancialSummary from "./FarmFinancialSummary";
const FarmSceneEngineView=lazy(()=>import("./FarmSceneEngineView"));

type Farm={id:string;farm_name:string;total_area:number|null;area_unit:string;water_structures?:unknown[]|null;irrigation_systems?:unknown[]|null;registration_profile?:any;};
type Field={id:string;farm_id:string;field_name:string;area:number|null;area_unit:string;boundary:any;boundary_capture_method?:"device_gps"|"map_pin"|"mixed"|null;gps_accuracy_m?:number|null;boundary_confirmed_at?:string|null};
type Recommendation={id:string;request_id:string;farm_id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;farmer_note:string|null;field_id:string|null};
type AIRecommendation={id:string;farm_id:string;field_id:string|null;title:string;recommendation_text:string;recommendation_type:string;confidence_level:string|null;risk_level:string;status:string;valid_until:string|null;requires_expert_review:boolean};
type CropCycle={id:string;farm_id:string;field_id:string|null;crop_id:string;crop_label:string|null;variety_label:string|null;crop_role:string;tree_age_years:number|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;tree_count:number|null;plant_spacing_m:number|null;row_spacing_m:number|null;planting_pattern:string|null;planted_area:number|null;area_unit?:string|null;status:string};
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
function boundaryRings(value:any):[number,number][][]{const g=parsePostgisGeometry(value);if(!g?.coordinates)return[];const polygons=g.type==="MultiPolygon"?g.coordinates:g.type==="Polygon"?[g.coordinates]:[];return polygons.flatMap((p:any[])=>p.filter((r:any)=>Array.isArray(r)&&r.length>=4).map((r:any)=>r.map((xy:any)=>[Number(xy[1]),Number(xy[0])] as [number,number])));}
function editableBoundaryPoints(value:any):FarmPoint[]|null{const g=parsePostgisGeometry(value);if(!g)return[];const polygons=g.type==="MultiPolygon"?g.coordinates:g.type==="Polygon"?[g.coordinates]:[];if(polygons.length!==1||!Array.isArray(polygons[0])||polygons[0].length!==1)return null;const ring=polygons[0][0];if(!Array.isArray(ring)||ring.length<4)return[];const points=ring.slice(0,-1).map((xy:any)=>({lat:Number(xy[1]),lng:Number(xy[0])}));return points.every(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng))?points:null;}
function boundaryAreaM2(points:FarmPoint[]){const radius=6371008.8;let sum=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];sum+=(b.lng-a.lng)*Math.PI/180*(2+Math.sin(a.lat*Math.PI/180)+Math.sin(b.lat*Math.PI/180));}return Math.abs(sum)*radius*radius/2;}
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
 const assetPoints=assets.filter(a=>a.status==="active"&&a.is_location_confirmed).map(a=>{const g=parsePostgisGeometry(a.location);const coords=g?.coordinates; if(g?.type!=="Point"||!Array.isArray(coords)||coords.length<2)return null;const ring=projectRing([[Number(coords[1]),Number(coords[0])]],bounds)[0];return ring?{asset:a,x:ring[0],y:ring[1]}:null;}).filter(Boolean) as {asset:FarmAsset;x:number;y:number}[];
 return <div className="myfarm-iso-stage">
  <svg className={"myfarm-iso-svg"+(placing?" is-placing":"")} viewBox="0 0 600 360" role="img" aria-label="نمای ایزومتریک قطعات ثبت‌شده مزرعه" onClick={e=>{if(!placing&&!pondDrawing&&!routeDrawing)return;const svg=e.currentTarget;const ctm=svg.getScreenCTM();if(!ctm)return;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(ctm.inverse());const a=(p.x-300)/215,b=(p.y-165)/108,x=(a+b)/2,y=(b-a)/2,meanLat=(bounds.minLat+bounds.maxLat)/2*Math.PI/180,cosLat=Math.max(Math.cos(meanLat),0.05),span=Math.max((bounds.maxLng-bounds.minLng)*cosLat,bounds.maxLat-bounds.minLat,0.00001);const lat=(bounds.minLat+bounds.maxLat)/2+y*span,lng=(bounds.minLng+bounds.maxLng)/2+x*span/cosLat;if(Number.isFinite(lat)&&Number.isFinite(lng)){const point={lat,lng,accuracy:null,source:"farmer_pin" as const};if(pondDrawing)onPlacePondPoint(point);else if(routeDrawing)onPlaceRoutePoint(point);else onPlacePoint(point);}}}>
   <defs><linearGradient id="farmTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c6e4b8"/><stop offset="1" stopColor="#79b77d"/></linearGradient><linearGradient id="farmSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#57916a"/><stop offset="1" stopColor="#316b4d"/></linearGradient><pattern id="farmRows" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="skewY(-18)"><path d="M0 0H14" stroke="#ffffff" strokeOpacity=".22" strokeWidth="2"/></pattern></defs>
   <ellipse cx="300" cy="300" rx="250" ry="28" fill="#1f513a" opacity=".10"/>
   {projected.map(({field,rings,center})=>rings.map((ring,i)=>{const points=ring.map(p=>p.join(",")).join(" ");const side=ring.map(p=>p.join(",")).join(" ")+" "+ring.slice().reverse().map(([x,y])=>x+","+(y+20)).join(" ");return <g key={field.id+"-"+i} className={selectedField===field.id?"is-selected":""} onClick={()=>onSelect({kind:"field",id:field.id,title:field.field_name,detail:"قطعه ثبت‌شده · "+(field.area===null?"مساحت نامشخص":n(Number(field.area))+" "+(field.area_unit==="hectare"?"هکتار":field.area_unit)),fieldId:field.id})} role="button" tabIndex={0} aria-label={"انتخاب "+field.field_name}>
    <polygon points={side} fill="url(#farmSide)" stroke="#326d4c" strokeWidth="1.5"/><polygon points={points} fill="url(#farmTop)" stroke={selectedField===field.id?"#d99a36":"#2d7650"} strokeWidth={selectedField===field.id?4:2}/><polygon points={points} fill="url(#farmRows)" opacity=".8"/>{center&&<text x={center[0]} y={center[1]} textAnchor="middle" dominantBaseline="middle" className="myfarm-iso-field-label">{field.field_name}</text>}
   </g>;}))}
   {ponds.filter(p=>p.status!=="removed").map(pond=>boundaryRings(pond.geometry).map((ring,i)=><polygon key={pond.id+"-"+i} points={projectRing(ring,bounds).map(p=>p.join(",")).join(" ")} fill={pond.status==="active"?"#3d9bc0":"#9aa5a5"} fillOpacity={(pond.is_geometry_confirmed && pond.status==="active") ? 0.32 : 0.12} stroke={pond.is_geometry_confirmed&&pond.status==="active"?"#176f9b":"#d18b36"} strokeWidth="2.5" strokeDasharray={pond.is_geometry_confirmed&&pond.status==="active"?"":"6 4"} onClick={e=>{e.stopPropagation();onSelect({kind:"pond",id:pond.id,title:pond.attributes?.name||(pond.feature_type==="pond"?"استخر":"مخزن روباز"),detail:(pond.status==="active"?"فعال":"غیرفعال/از رده خارج")+(pond.is_geometry_confirmed?"":" · محدوده تخمینی؛ فقط محل تقریبی ثبت شده")+" · "+(pond.attributes?.purpose||"کاربری ثبت‌نشده")+" · "+(pond.capacity_value!==null?"ظرفیت اعلامی "+pond.capacity_value+" "+(pond.capacity_unit==="m3"?"مترمکعب":pond.capacity_unit||""):"ظرفیت ثبت‌نشده"),fieldId:pond.field_id});}}/>))}
   {routes.filter(route=>route.status==="active").map(route=>{const g=parsePostgisGeometry(route.geometry);const coords=g?.type==="LineString"?g.coordinates:[];if(!Array.isArray(coords)||coords.length<2)return null;const color=route.feature_type==="canal"?"#3287b5":route.feature_type==="drain"?"#687b82":route.feature_type.startsWith("irrigation")?"#27865a":route.feature_type==="fence"?"#8a7863":"#b87518";return <polyline key={route.id} points={coords.map((xy:any)=>projectRing([[Number(xy[1]),Number(xy[0])]],bounds)[0].join(",")).join(" ")} fill="none" stroke={color} strokeWidth="4" strokeDasharray={route.feature_type==="farm_route"||route.feature_type==="fence"?"7 5":""} strokeLinecap="round"/>;})}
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
export default function FarmerMapFirstHome({session,onOpenFarms,onNavigate}:{session:Session;onOpenFarms:()=>void;onNavigate:(page:"weekly-plan"|"productivity"|"credits")=>void}){
 const[farms,setFarms]=useState<Farm[]>([]),[selectedFarmId,setSelectedFarmId]=useState("");
 const[fields,setFields]=useState<Field[]>([]),[crops,setCrops]=useState<CropCycle[]>([]);
 const[loading,setLoading]=useState(true),[mapLoading,setMapLoading]=useState(false),[error,setError]=useState("");
 const[boundaryEditorOpen,setBoundaryEditorOpen]=useState(false),[boundaryFieldId,setBoundaryFieldId]=useState(""),[boundaryDraft,setBoundaryDraft]=useState<FarmPoint[]>([]),[boundaryCapture,setBoundaryCapture]=useState<FarmLocationCapture|null>(null),[boundarySaving,setBoundarySaving]=useState(false),[boundaryError,setBoundaryError]=useState("");
 const farm=farms.find(item=>item.id===selectedFarmId)??null;
 useEffect(()=>{
  let active=true;
  async function loadFarms(){
   setLoading(true);setError("");
   try{
    const{data,error:farmsError}=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems,registration_profile").order("created_at",{ascending:false}).limit(100);
    if(farmsError)throw farmsError;
    if(!active)return;
    const rows=(data??[]) as Farm[];
    setFarms(rows);
    setSelectedFarmId(current=>current&&rows.some(item=>item.id===current)?current:(rows[0]?.id??""));
   }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت فهرست مزارع انجام نشد.");}
   finally{if(active)setLoading(false);}
  }
  void loadFarms();return()=>{active=false;};
 },[session.user.id]);
 useEffect(()=>{
  let active=true;
  async function loadSelectedFarm(){
   if(!selectedFarmId){setFields([]);setCrops([]);return;}
   setMapLoading(true);setError("");
   try{
    const [fieldResult,cropResult]=await Promise.all([
     db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary,boundary_capture_method,gps_accuracy_m,boundary_confirmed_at").eq("farm_id",selectedFarmId).limit(500),
     db.from("crop_cycles").select("id,farm_id,field_id,crop_id,crop_label,variety_label,crop_role,tree_age_years,yield_quantity,yield_unit,yield_period,tree_count,plant_spacing_m,row_spacing_m,planting_pattern,planted_area,area_unit,status").eq("farm_id",selectedFarmId).in("status",["active","planned"]).limit(300),
    ]);
    if(fieldResult.error)throw fieldResult.error;
    if(cropResult.error)throw cropResult.error;
    if(!active)return;
    setFields((fieldResult.data??[]) as Field[]);setCrops((cropResult.data??[]) as CropCycle[]);
   }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت اطلاعات نقشه مزرعه انجام نشد.");}
   finally{if(active)setMapLoading(false);}
  }
  void loadSelectedFarm();return()=>{active=false;};
 },[selectedFarmId]);
 const boundaryField=fields.find(field=>field.id===boundaryFieldId)??null;
 function openBoundaryEditor(){
  if(!farm||!fields.length){setError("برای این مزرعه هنوز قطعه‌ای ثبت نشده است.");return;}
  const target=fields.find(field=>boundaryRings(field.boundary).length>0)??fields[0];
  const points=editableBoundaryPoints(target.boundary);
  if(points===null){setError("مرز این قطعه چندبخشی یا دارای حفره داخلی است؛ برای جلوگیری از حذف ناخواسته اجزای مرز، ویرایش ساده آن فعلاً فعال نمی‌شود.");return;}
  setBoundaryFieldId(target.id);setBoundaryDraft(points);setBoundaryCapture(null);setBoundaryError("");setBoundaryEditorOpen(true);
 }
 function chooseBoundaryField(id:string){
  const target=fields.find(field=>field.id===id);if(!target)return;
  const points=editableBoundaryPoints(target.boundary);
  if(points===null){setBoundaryError("این مرز چندبخشی است و در ویرایشگر ساده قابل بازسازی امن نیست.");return;}
  setBoundaryFieldId(id);setBoundaryDraft(points);setBoundaryCapture(null);setBoundaryError("");
 }
 async function saveBoundary(){
  if(!farm||!boundaryField)return;
  if(boundaryDraft.length<3){setBoundaryError("برای ثبت مرز حداقل سه نقطه لازم است.");return;}
  if(boundaryDraft.some(point=>!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||Math.abs(point.lat)>90||Math.abs(point.lng)>180)){setBoundaryError("مختصات مرز معتبر نیست؛ نقاط را بررسی کن.");return;}
  const area=boundaryAreaM2(boundaryDraft);
  if(!Number.isFinite(area)||area<10||area>1e10){setBoundaryError("مساحت مرز معتبر نیست؛ نقاط را بررسی کن.");return;}
  const ring=[...boundaryDraft.map(point=>[point.lng,point.lat]),[boundaryDraft[0].lng,boundaryDraft[0].lat]];
  const boundary={type:"MultiPolygon",coordinates:[[ring]]};
  setBoundarySaving(true);setBoundaryError("");
  try{
   const areaHa=area/10000;
   const{data,error:saveError}=await db.from("farm_fields").update({
    boundary,area:areaHa,area_unit:"hectare",
    boundary_capture_method:boundaryCapture?.source??boundaryField.boundary_capture_method??"map_pin",
    gps_accuracy_m:boundaryCapture?.accuracy??(boundaryCapture?null:boundaryField.gps_accuracy_m??null),
    boundary_confirmed_at:new Date().toISOString()
   }).eq("id",boundaryField.id).eq("farm_id",farm.id).select("id,area,area_unit,boundary,boundary_capture_method,gps_accuracy_m,boundary_confirmed_at").maybeSingle();
   if(saveError)throw saveError;
   if(!data)throw new Error("ذخیره مرز انجام نشد؛ دسترسی مالک مزرعه یا انتخاب قطعه را بررسی کن.");
   const nextFields=fields.map(field=>field.id===data.id?{...field,...data} as Field:field);
   const otherFieldsHaveArea=nextFields.filter(field=>field.id!==data.id).every(field=>field.area!==null&&Number.isFinite(Number(field.area)));
   if(otherFieldsHaveArea){
    const totalAreaHa=nextFields.reduce((sum,field)=>{const value=Number(field.area)||0;return sum+(field.area_unit==="acre"?value*0.40468564224:field.area_unit==="square_meter"?value/10000:value);},0);
    const{error:totalAreaError}=await db.from("farms").update({total_area:totalAreaHa,area_unit:"hectare"}).eq("id",farm.id);
    if(totalAreaError)throw totalAreaError;
    setFarms(current=>current.map(item=>item.id===farm.id?{...item,total_area:totalAreaHa,area_unit:"hectare"}:item));
   }
   const centroid=boundaryDraft.reduce<{area2:number;lng:number;lat:number}>((acc,point,index)=>{const next=boundaryDraft[(index+1)%boundaryDraft.length],cross=point.lng*next.lat-next.lng*point.lat;return{area2:acc.area2+cross,lng:acc.lng+(point.lng+next.lng)*cross,lat:acc.lat+(point.lat+next.lat)*cross};},{area2:0,lng:0,lat:0});
   const boundaryCenter=Math.abs(centroid.area2)>1e-12?{lat:centroid.lat/(3*centroid.area2),lng:centroid.lng/(3*centroid.area2)}:boundaryDraft.reduce((point,next)=>({lat:point.lat+next.lat/boundaryDraft.length,lng:point.lng+next.lng/boundaryDraft.length}),{lat:0,lng:0});
   const center=boundaryCapture?.source==="device_gps"?{lat:boundaryCapture.lat,lng:boundaryCapture.lng}:boundaryCenter;
   const locationPayload={latitude:center.lat,longitude:center.lng,location_source:boundaryCapture?.source==="device_gps"?"device_gps":"user_pin",precision_m:boundaryCapture?.source==="device_gps"?boundaryCapture.accuracy:null,is_primary:true,confirmed_by_user:true,captured_at:new Date().toISOString()};
   const{data:locations,error:locationLookupError}=await db.from("farm_locations").select("id").eq("farm_id",farm.id).eq("is_primary",true).limit(1);
   if(locationLookupError)throw locationLookupError;
   if(locations?.length){
    const{error:locationUpdateError}=await db.from("farm_locations").update(locationPayload).eq("farm_id",farm.id).eq("is_primary",true);
    if(locationUpdateError)throw locationUpdateError;
   }else{
    const{error:locationInsertError}=await db.from("farm_locations").insert({farm_id:farm.id,...locationPayload});
    if(locationInsertError)throw locationInsertError;
   }
   setFields(nextFields);
   setBoundaryEditorOpen(false);setBoundaryCapture(null);setBoundaryError("");
  }catch(e){setBoundaryError(e instanceof Error?e.message:"ذخیره مرز مزرعه ناموفق بود.");}
  finally{setBoundarySaving(false);}
 }
 const completeName=Boolean(farm?.farm_name?.trim());
 const completeBoundary=fields.some(field=>boundaryRings(field.boundary).length>0);
 const completeCrops=crops.length>0;
 const completeWaterStructures=Array.isArray(farm?.water_structures)&&farm.water_structures.length>0;
 const completeIrrigation=Array.isArray(farm?.irrigation_systems)&&farm.irrigation_systems.length>0;
 const dossierStages=[{key:"name",label:"نام و مشخصات مزرعه",done:completeName},{key:"boundary",label:"محدوده و مرز زمین",done:completeBoundary},{key:"crops",label:"محصولات و کشت",done:completeCrops},{key:"water",label:"منابع و سازه‌های آب",done:completeWaterStructures},{key:"irrigation",label:"روش آبیاری",done:completeIrrigation}];
 const completedStages=dossierStages.filter(stage=>stage.done).length;
 const completionPercent=Math.round(completedStages/dossierStages.length*100);
 const complete=completedStages===dossierStages.length;
 return <section className="farmer-map-first-home" dir="rtl">
  <div className="farmer-map-heading" style={{display:"flex",flexDirection:"column",alignItems:"stretch",gap:4,marginBottom:7}}>
   <button type="button" onClick={()=>onNavigate("credits")} aria-label="مشاهده اعتبار سبز" className="farmer-map-credit-link" style={{alignSelf:"stretch",display:"flex",alignItems:"center",gap:9,border:0,borderRadius:8,borderBottom:"2px solid #d9e9d8",padding:"5px 2px 8px",background:"transparent",color:"#28643b",font:"inherit",fontWeight:800,fontSize:12,cursor:"pointer",textAlign:"right"}}>
    <span aria-hidden="true" style={{width:7,height:7,borderRadius:99,background:"#2f8750",flex:"0 0 auto"}}/>
    <span>اعتبار سبز</span><span aria-hidden="true" style={{height:3,flex:1,borderRadius:99,background:"linear-gradient(90deg,#2f8750 0%,#8dbd8c 100%)",opacity:.8}}/>
    <span style={{fontSize:10,fontWeight:700,color:"#66866b"}}>مشاهده جزئیات</span>
   </button>
   <h2 style={{margin:"2px 0 0",lineHeight:1.45}}>نمای ایزومتریک مزارع من</h2>
   <span className="muted" style={{fontSize:12,lineHeight:1.6}}>بازسازی تصویری بر پایه اطلاعات ثبت‌شده در پرونده مزرعه</span>
  </div>
  {loading?<div className="empty-state">در حال دریافت نقشه مزرعه…</div>:error?<div className="notice warning" role="alert">{error}</div>:!farm?<div className="myfarm-empty">
   <div className="myfarm-empty-map" aria-label="پیش‌نمایش نقشه پس از ثبت مرز" style={{height:"clamp(280px,58vw,520px)",minHeight:280,maxHeight:520,display:"grid",placeItems:"center",borderRadius:18,background:"linear-gradient(145deg,#e7efe2,#cbdcc7)",color:"#42624a",fontSize:13}}>پس از ثبت مرز مزرعه، موتور سه‌بعدی نقشه اختصاصی را می‌سازد.</div>
   <div className="myfarm-empty-copy"><h3>ماکت سه‌بعدی پیشنهادی SARINA</h3><p>با ثبت مزرعه و پاسخ به پرسش‌ها، این ماکت به طرح اختصاصی مزرعه شما تبدیل می‌شود.</p><button type="button" onClick={onOpenFarms}><Plus size={16}/> ثبت نخستین مزرعه</button></div>
  </div>:<div style={{width:"100%"}}>
   {farms.length>1&&<div style={{display:"flex",alignItems:"center",gap:8,marginBottom:9}}><label htmlFor="farmer-isometric-farm-select" style={{fontSize:11,fontWeight:800,color:"#526b57",whiteSpace:"nowrap"}}>نمایش نقشه:</label><select id="farmer-isometric-farm-select" value={selectedFarmId} onChange={event=>setSelectedFarmId(event.target.value)} style={{flex:1,minWidth:0,padding:"9px 11px",borderRadius:10,border:"1px solid #d5e1d3",background:"#fff",color:"#315d40",font:"inherit",fontSize:12}}>{farms.map(item=><option key={item.id} value={item.id}>{item.farm_name}</option>)}</select></div>}
   {mapLoading&&<div className="muted" role="status" style={{fontSize:10,marginBottom:6}}>در حال بارگذاری نقشه {farm.farm_name}…</div>}
   <section aria-label="کارت پرونده مزرعه" style={{marginBottom:10,padding:"12px 14px",borderRadius:15,border:"1px solid #e0e9df",background:"linear-gradient(135deg,#fff 0%,#f7faf6 100%)",boxShadow:"0 2px 9px rgba(37,76,48,.05)"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
     <div style={{minWidth:0}}>
      <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap",color:"#315d40",fontSize:13,fontWeight:850}}><MapPin size={15}/><span>پرونده مزرعه: {farm.farm_name}</span><button type="button" onClick={openBoundaryEditor} aria-label="ویرایش مرز مزرعه" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,padding:"6px 9px",borderRadius:9,border:"1px solid #cbdcca",background:"#edf5ec",color:"#326744",font:"inherit",fontSize:10,fontWeight:850,cursor:"pointer",whiteSpace:"nowrap"}}><Pencil size={13}/>ویرایش مرز</button></div>
      <div style={{marginTop:4,color:"#718274",fontSize:10}}>مراحل تکمیل‌شده: {completedStages} از {dossierStages.length}</div>
     </div>
    </div>
    <div role="progressbar" aria-label="درصد تکمیل پرونده مزرعه" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completionPercent} style={{height:6,marginTop:11,overflow:"hidden",borderRadius:99,background:"#e8eee6"}}>
     <div style={{height:"100%",width:completionPercent+"%",borderRadius:99,background:complete?"#2f8750":"#80a96f",transition:"width .25s ease"}}/>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(125px,1fr))",gap:"7px 10px",marginTop:11}}>
     {dossierStages.map(stage=><div key={stage.key} style={{display:"flex",alignItems:"center",gap:6,minWidth:0,color:stage.done?"#39734d":"#8a806b",fontSize:10}}>{stage.done?<CheckCircle2 size={13} color="#398052"/>:<Circle size={13} color="#b49a6c"/>}<span>{stage.label}</span></div>)}
    </div>
   </section>
   <div style={{position:"relative",width:"100%",borderRadius:18,background:"#e8ece3",overflow:"visible"}}>
    
   <Suspense fallback={<div className="empty-state">در حال آماده‌سازی موتور نقشه سه‌بعدی…</div>}><FarmSceneEngineView farm={farm} crops={crops} fields={fields}/></Suspense>
  </div>
  <FarmProductivityCompactLine farmId={farm.id} onOpen={()=>onNavigate("productivity")}/>
  <FarmFinancialSummary farmId={farm.id}/>
  </div>}
  {boundaryEditorOpen&&farm&&boundaryField&&<div role="dialog" aria-modal="true" aria-label="ویرایش مرز مزرعه" style={{position:"fixed",inset:0,zIndex:10000,overflowY:"auto",background:"rgba(12,25,18,.72)",padding:"max(12px,env(safe-area-inset-top)) 12px max(16px,env(safe-area-inset-bottom))"}}>
   <section style={{width:"100%",maxWidth:920,margin:"0 auto",padding:14,borderRadius:18,background:"#fff",boxShadow:"0 16px 50px rgba(0,0,0,.24)"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:8}}>
     <div><h2 style={{margin:0,fontSize:17,color:"#28543b"}}>ویرایش مرز مزرعه</h2><p style={{margin:"4px 0 0",fontSize:11,color:"#68796d"}}>{farm.farm_name} · فقط محدوده جغرافیایی تغییر می‌کند.</p></div>
     <button type="button" onClick={()=>setBoundaryEditorOpen(false)} disabled={boundarySaving} style={{border:"1px solid #dce5dc",borderRadius:10,padding:"8px 11px",background:"#fff",color:"#385a43",font:"inherit",fontSize:11}}>بازگشت</button>
    </div>
    {fields.length>1&&<div style={{display:"flex",alignItems:"center",gap:8,margin:"10px 0"}}><label htmlFor="boundary-field-select" style={{fontSize:11,fontWeight:700,color:"#526b57"}}>قطعه:</label><select id="boundary-field-select" value={boundaryFieldId} onChange={event=>chooseBoundaryField(event.target.value)} style={{flex:1,minWidth:0,padding:8,borderRadius:9,border:"1px solid #d5e1d3",background:"#fff",font:"inherit",fontSize:12}}>{fields.map(field=><option key={field.id} value={field.id}>{field.field_name}</option>)}</select></div>}
    <div style={{margin:"8px 0 10px",padding:"9px 11px",borderRadius:10,background:"#f1f7f0",color:"#45644d",fontSize:11,lineHeight:1.8}}>تصویر ماهواره‌ای را بررسی کن و فقط نقاط مرزی را جابه‌جا یا مرز را دوباره ترسیم کن. محصولات، سازه‌ها و دارایی‌ها در نقشه ایزومتریک باقی می‌مانند و با این ویرایش تغییر نمی‌کنند.</div>
    <FarmMap key={boundaryFieldId} initialPoints={boundaryDraft} onBoundaryChange={(points,capture)=>{setBoundaryDraft(points);setBoundaryCapture(capture);}}/>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap",marginTop:10,padding:"9px 11px",borderRadius:10,background:"#f7f9f6",fontSize:12,color:"#3d6047"}}>
     <span>مساحت تقریبی مرز: {boundaryDraft.length>=3?(boundaryAreaM2(boundaryDraft)/10000).toLocaleString("fa-IR",{maximumFractionDigits:2})+" هکتار": "پس از ترسیم محاسبه می‌شود"}</span>
     <span>{boundaryDraft.length.toLocaleString("fa-IR")} رأس مرزی</span>
    </div>
    {boundaryError&&<div role="alert" style={{marginTop:9,padding:9,borderRadius:9,background:"#fff1ed",color:"#9c3e2d",fontSize:11}}>{boundaryError}</div>}
    <div style={{display:"flex",gap:8,justifyContent:"flex-end",flexWrap:"wrap",marginTop:12}}>
     <button type="button" onClick={()=>setBoundaryEditorOpen(false)} disabled={boundarySaving} style={{padding:"10px 14px",borderRadius:10,border:"1px solid #d5e1d3",background:"#fff",color:"#45644d",font:"inherit",fontSize:12}}>انصراف</button>
     <button type="button" onClick={()=>void saveBoundary()} disabled={boundarySaving||boundaryDraft.length<3} style={{padding:"10px 16px",border:0,borderRadius:10,background:"#287348",color:"#fff",font:"inherit",fontSize:12,fontWeight:800,opacity:boundarySaving||boundaryDraft.length<3?.65:1}}>{boundarySaving?"در حال ذخیره مرز…":"تأیید و ذخیره مرز"}</button>
    </div>
   </section>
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
   }
   try{
    const fr=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems,registration_profile").eq("id",farmId).maybeSingle();
    if(fr.error)throw fr.error;
    if(!fr.data)throw new Error("این مزرعه در محدوده دسترسی مجاز شما قرار ندارد.");
    const [fieldResult,recResult,aiResult,cropResult,waterResult,assetResult,pondResult,routeResult]=await Promise.all([
     db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary").eq("farm_id",farmId).limit(500),
     db.from("expert_recommendation_actions").select("id,request_id,farm_id,field_id,title,instructions,priority,starts_on,due_on,status,farmer_note").eq("farm_id",farmId).in("status",["approved","in_progress","completed","needs_review"]).limit(200),
     db.from("farm_recommendations").select("id,farm_id,field_id,title,recommendation_text,recommendation_type,confidence_level,risk_level,status,valid_until,requires_expert_review").eq("farm_id",farmId).eq("requires_expert_review",false).in("status",["suggested","accepted","in_progress"]).limit(200),
     db.from("crop_cycles").select("id,farm_id,field_id,crop_id,crop_label,variety_label,crop_role,tree_age_years,tree_count,plant_spacing_m,row_spacing_m,planting_pattern,planted_area,area_unit,status").eq("farm_id",farmId).in("status",["active","planned"]).limit(300),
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
    setIrrigation((waterResult.data??[]) as IrrigationEvent[]);setAssets((assetResult.data??[]) as FarmAsset[]);setPonds((pondResult.data??[]) as FarmPondFeature[]);setRoutes((routeResult.data??[]) as FarmRouteFeature[]);
   }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت نقشه مزرعه انجام نشد.");}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[farmId]);
 return <section className="specialist-panel" dir="rtl">
  <div className="specialist-panel-head"><div><span className="eyebrow">نقشه سه‌بعدی مزرعه</span><h2>{farm?.farm_name||(stage==="suggested"?"بازدید و مطالعه اولیه مزرعه":"مزرعه تحت نظارت")}</h2></div><span className="specialist-panel-icon"><MapPin size={18}/></span></div>
  {!farmId?<div className="specialist-map-canvas-empty"><div className="specialist-map-empty-mark"><MapPin size={30}/></div><strong>هنوز کشاورزی را انتخاب نکرده‌اید</strong><span>پس از انتخاب پرونده کشاورز، نقشه ایزومتریک و اطلاعات همان مزرعه در این بوم نمایش داده می‌شود.</span></div>:loading?<div className="specialist-chart-empty">در حال دریافت نقشه و لایه‌های ثبت‌شده مزرعه…</div>:error?<div className="notice warning" role="alert">{error}</div>:<>
   <div style={{position:"relative",height:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?"clamp(280px,58vw,520px)":undefined,minHeight:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?280:undefined,maxHeight:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?520:undefined,overflow:"hidden",borderRadius:18,background:farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?"#0e1114":undefined}}>
   {stage==="suggested"&&<IsoFarmMap fields={fields} crops={crops} irrigation={irrigation} recommendations={recommendations} aiRecommendations={aiRecommendations} assets={assets} ponds={ponds} routes={routes} routeDrawing={false} routeDraft={[]} onPlaceRoutePoint={()=>{}} pondDrawing={false} pondDraft={[]} onPlacePondPoint={()=>{}} selection={selection} onSelect={setSelection} placing={false} onPlacePoint={()=>{}}/>}
   {stage==="supervised"&&farm&&<Suspense fallback={<div className="specialist-chart-empty">در حال آماده‌سازی موتور نقشه سه‌بعدی…</div>}><FarmSceneEngineView farm={farm} fields={fields} crops={crops}/></Suspense>}
   </div>
   <p className="specialist-source-note">این نمای فقط‌خواندنی از همان مرز قطعات، کشت‌ها، دارایی‌های تأییدشده و اقدامات مجاز پرونده مزرعه استفاده می‌کند. ویرایش نقشه و ثبت موقعیت فقط از کارتابل کشاورز انجام می‌شود.</p>
  </>}
 </section>;
}
