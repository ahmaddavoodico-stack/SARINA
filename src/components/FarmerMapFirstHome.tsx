import {useEffect,useMemo,useRef,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {Activity,CalendarDays,ClipboardCheck,ChevronLeft,ChevronRight,Layers,MapPin,Plus,Sprout,LocateFixed,Save,X,Pencil,Trash2} from "lucide-react";
import {supabase} from "../lib/supabase";
import GreenCreditRibbon from "./GreenCreditRibbon";
import FarmerRecommendationTaskPanel from "./FarmerRecommendationTaskPanel";
import FarmPondsManager from "./FarmPondsManager";
import FarmerDailyAgenda from "./FarmerDailyAgenda";
import FarmerFarmAlbum from "./FarmerFarmAlbum";
import {ProductivityMapIndicator} from "../ProductivityComparisonChart";
import FarmMapBuilder, {FarmMapLayoutPreview} from "./FarmMapBuilder";

type Farm={id:string;farm_name:string;total_area:number|null;area_unit:string;water_structures?:unknown[]|null;irrigation_systems?:unknown[]|null;};
type Field={id:string;farm_id:string;field_name:string;area:number|null;area_unit:string;boundary:any};
type Recommendation={id:string;request_id:string;farm_id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;farmer_note:string|null;field_id:string|null};
type FollowupCase={id:string;farm_id:string;subject:string;status:string;updated_at:string;assistant_status:string|null;assistant_summary:string|null;missing_information:string[];last_reminded_at:string|null;reminder_count:number;escalated_at:string|null};
type AIRecommendation={id:string;farm_id:string;field_id:string|null;title:string;recommendation_text:string;recommendation_type:string;confidence_level:string|null;risk_level:string;status:string;valid_until:string|null;requires_expert_review:boolean};
type CropCycle={id:string;farm_id:string;field_id:string|null;crop_label:string|null;variety_label:string|null;crop_role:string;tree_age_years:number|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;status:string};
 type WeatherRecord=Record<string,any>;
type IrrigationEvent={id:string;farm_id:string;field_id:string|null;irrigation_method:string;water_source:string|null;started_at:string;notes:string|null};
type FarmAssetType="tree"|"irrigation_valve"|"irrigation_pump"|"irrigation_line"|"water_tank"|"canal"|"drainage"|"building"|"sensor"|"other";
type FarmAsset={id:string;farm_id:string;field_id:string|null;asset_type:FarmAssetType;asset_name:string;location:any;location_source:string;position_accuracy_m:number|null;is_location_confirmed:boolean;status:string;notes:string|null};
type FarmPondFeature={id:string;farm_id:string;field_id:string|null;feature_type:"pond"|"reservoir";geometry:any;is_geometry_confirmed:boolean;status:string;width_m:number|null;depth_m:number|null;length_m:number|null;capacity_value:number|null;capacity_unit:string|null;attributes:Record<string,any>};
type FarmRouteFeature={id:string;feature_type:string;geometry:any;attributes:Record<string,any>;status:string};
type FarmLinearFeatureType="farm_route"|"canal"|"drain"|"irrigation_pipe"|"irrigation_main"|"irrigation_lateral"|"fence";
const mapLinearLabels:Record<FarmLinearFeatureType,string>={farm_route:"مسیر دسترسی",canal:"کانال آب",drain:"زهکش",irrigation_pipe:"لوله آبیاری",irrigation_main:"خط اصلی آبیاری",irrigation_lateral:"خط فرعی آبیاری",fence:"حصار"};
type AssetPoint={lat:number;lng:number;accuracy:number|null;source:"farmer_pin"|"device_gps"};
declare global{interface Window{L?:any}}
const db=supabase as any;
const assetTypeFa=(t:FarmAssetType)=>({tree:"درخت",irrigation_valve:"شیر آبیاری",irrigation_pump:"پمپ",irrigation_line:"خط آبیاری",water_tank:"مخزن آب",canal:"کانال",drainage:"زهکش",building:"ساختمان",sensor:"حسگر",other:"سایر"}[t]||"دارایی");
const n=(v:number)=>v.toLocaleString("fa-IR",{maximumFractionDigits:2});
function boundaryRings(value:any):[number,number][][]{try{const g=typeof value==="string"?JSON.parse(value):value;if(!g?.coordinates)return[];const polygons=g.type==="MultiPolygon"?g.coordinates:g.type==="Polygon"?[g.coordinates]:[];return polygons.flatMap((p:any[])=>p.filter((r:any)=>Array.isArray(r)&&r.length>=4).map((r:any)=>r.map((xy:any)=>[Number(xy[1]),Number(xy[0])] as [number,number])));}catch{return[];}}
type MapSelection={kind:"field"|"crop"|"water"|"task"|"pond";id:string;title:string;detail:string;fieldId:string|null};
function findContainingField(fields:Field[],lat:number,lng:number):Field|null{
 for(const field of fields){const ring=boundaryRings(field.boundary)[0];if(!ring?.length)continue;let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [yi,xi]=ring[i],[yj,xj]=ring[j];const cross=((yi>lat)!==(yj>lat))&&(lng<(xj-xi)*(lat-yi)/(yj-yi||1e-12)+xi);if(cross)inside=!inside;}if(inside)return field;}return null;
}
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
  <div className="myfarm-iso-caption"><span>نمای سه‌بعدی شماتیک بر اساس مرز واقعی قطعات</span><span>هر نشانگر را لمس کن</span></div>
  <svg className={"myfarm-iso-svg"+(placing?" is-placing":"")} viewBox="0 0 600 360" role="img" aria-label="نمای ایزومتریک قطعات ثبت‌شده مزرعه" onClick={e=>{if(!placing&&!pondDrawing&&!routeDrawing)return;const svg=e.currentTarget;const ctm=svg.getScreenCTM();if(!ctm)return;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(ctm.inverse());const a=(p.x-300)/215,b=(p.y-165)/108,x=(a+b)/2,y=(b-a)/2,meanLat=(bounds.minLat+bounds.maxLat)/2*Math.PI/180,cosLat=Math.max(Math.cos(meanLat),0.05),span=Math.max((bounds.maxLng-bounds.minLng)*cosLat,bounds.maxLat-bounds.minLat,0.00001);const lat=(bounds.minLat+bounds.maxLat)/2+y*span,lng=(bounds.minLng+bounds.maxLng)/2+x*span/cosLat;if(Number.isFinite(lat)&&Number.isFinite(lng)){const point={lat,lng,accuracy:null,source:"farmer_pin" as const};if(pondDrawing)onPlacePondPoint(point);else if(routeDrawing)onPlaceRoutePoint(point);else onPlacePoint(point);}}}>
   <defs><linearGradient id="farmTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c6e4b8"/><stop offset="1" stopColor="#79b77d"/></linearGradient><linearGradient id="farmSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#57916a"/><stop offset="1" stopColor="#316b4d"/></linearGradient><pattern id="farmRows" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="skewY(-18)"><path d="M0 0H14" stroke="#ffffff" strokeOpacity=".22" strokeWidth="2"/></pattern></defs>
   <ellipse cx="300" cy="300" rx="250" ry="28" fill="#1f513a" opacity=".10"/>
   {projected.map(({field,rings,center})=>rings.map((ring,i)=>{const points=ring.map(p=>p.join(",")).join(" ");const side=ring.map(p=>p.join(",")).join(" ")+" "+ring.slice().reverse().map(([x,y])=>x+","+(y+20)).join(" ");return <g key={field.id+"-"+i} className={selectedField===field.id?"is-selected":""} onClick={()=>onSelect({kind:"field",id:field.id,title:field.field_name,detail:"قطعه ثبت‌شده · "+(field.area===null?"مساحت نامشخص":n(Number(field.area))+" "+(field.area_unit==="hectare"?"هکتار":field.area_unit)),fieldId:field.id})} role="button" tabIndex={0} aria-label={"انتخاب "+field.field_name}>
    <polygon points={side} fill="url(#farmSide)" stroke="#326d4c" strokeWidth="1.5"/><polygon points={points} fill="url(#farmTop)" stroke={selectedField===field.id?"#d99a36":"#2d7650"} strokeWidth={selectedField===field.id?4:2}/><polygon points={points} fill="url(#farmRows)" opacity=".8"/>{center&&<text x={center[0]} y={center[1]} textAnchor="middle" dominantBaseline="middle" className="myfarm-iso-field-label">{field.field_name}</text>}
   </g>;}))}
   {ponds.filter(p=>p.status!=="removed").map(pond=>boundaryRings(pond.geometry).map((ring,i)=><polygon key={pond.id+"-"+i} points={projectRing(ring,bounds).map(p=>p.join(",")).join(" ")} fill={pond.status==="active"?"#3d9bc0":"#9aa5a5"} fillOpacity={pond.status==="active"?.32:.14} stroke={pond.status==="active"?"#176f9b":"#788383"} strokeWidth="2.5" strokeDasharray={pond.status==="active"?"":"6 4"} onClick={e=>{e.stopPropagation();onSelect({kind:"pond",id:pond.id,title:pond.attributes?.name||(pond.feature_type==="pond"?"استخر":"مخزن روباز"),detail:(pond.status==="active"?"فعال":"غیرفعال/از رده خارج")+" · "+(pond.attributes?.purpose||"کاربری ثبت‌نشده")+" · "+(pond.capacity_value!==null?"ظرفیت اعلامی "+pond.capacity_value+" "+(pond.capacity_unit==="m3"?"مترمکعب":pond.capacity_unit||""):"ظرفیت ثبت‌نشده"),fieldId:pond.field_id});}}/>))}
   {routes.filter(route=>route.status==="active").map(route=>{let g=route.geometry;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}const coords=g?.type==="LineString"?g.coordinates:[];if(!Array.isArray(coords)||coords.length<2)return null;const color=route.feature_type==="canal"?"#3287b5":route.feature_type==="drain"?"#687b82":route.feature_type.startsWith("irrigation")?"#27865a":route.feature_type==="fence"?"#8a7863":"#b87518";return <polyline key={route.id} points={coords.map((xy:any)=>projectRing([[Number(xy[1]),Number(xy[0])]],bounds)[0].join(",")).join(" ")} fill="none" stroke={color} strokeWidth="4" strokeDasharray={route.feature_type==="farm_route"||route.feature_type==="fence"?"7 5":""} strokeLinecap="round"/>;})}
   {routeDraft.length>0&&<polyline points={routeDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="none" stroke="#e49a24" strokeWidth="5" strokeDasharray="6 4" strokeLinecap="round" />}
   {pondDraft.length>0&&<>{pondDraft.length>=3&&<polygon points={pondDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="#e49a24" fillOpacity=".16" stroke="#e49a24" strokeWidth="2"/>}<polyline points={pondDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="none" stroke="#e49a24" strokeWidth="4" strokeDasharray="7 5"/>{pondDraft.map((p,i)=>{const q=projectRing([[p.lat,p.lng]],bounds)[0];return <circle key={"pond-draft-"+i} cx={q[0]} cy={q[1]} r="5" fill="#e49a24" stroke="#fff" strokeWidth="2"/>;})}</>}
   {assetPoints.map(({asset,x,y})=><g key={asset.id} className="myfarm-asset-marker" transform={"translate("+x+","+y+")"} onClick={e=>{e.stopPropagation();onSelect({kind:"field",id:asset.id,title:asset.asset_name,detail:"موقعیت ثبت‌شده توسط کشاورز · تقریبی · "+assetTypeFa(asset.asset_type)+(asset.position_accuracy_m? " · دقت GPS حدود "+n(asset.position_accuracy_m)+" متر":""),fieldId:asset.field_id});}} role="button" tabIndex={0}><circle r="12" fill="#fff" stroke="#2d7650" strokeWidth="2"/><text y="4" textAnchor="middle">{asset.asset_type==="tree"?"🌳":asset.asset_type.startsWith("irrigation")?"⚙️":asset.asset_type==="water_tank"||asset.asset_type==="canal"?"💧":"📍"}</text></g>)}
   {placing&&<g className="myfarm-place-hint"><rect x="175" y="315" width="250" height="28" rx="14" fill="#245b43"/><text x="300" y="333" textAnchor="middle" fill="#fff" fontSize="11">برای ثبت موقعیت، روی نقشه بزن</text></g>}
   {projected.map(({field,center})=>{if(!center)return null;const crop=crops.find(x=>x.field_id===field.id&&x.status==="active");const water=irrigation.find(x=>x.field_id===field.id);const recs=recommendations.filter(x=>x.field_id===field.id),ai=aiRecommendations.find(x=>x.field_id===field.id);return <g key={"markers-"+field.id}>
    {crop&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]-24)+","+(center[1]-10)+")"} onClick={()=>onSelect({kind:"crop",id:crop.id,title:crop.crop_label||"کشت ثبت‌شده",detail:"رقم: "+(crop.variety_label||"ثبت نشده")+" · سن: "+(crop.tree_age_years===null?"ثبت نشده":n(crop.tree_age_years)+" سال"),fieldId:field.id})} role="button" tabIndex={0}><circle r="15" fill="#fff" stroke="#4c9363" strokeWidth="2"/><text y="5" textAnchor="middle">🌿</text></g>}
    {water&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]+24)+","+(center[1]-10)+")"} onClick={()=>onSelect({kind:"water",id:water.id,title:"آبیاری ثبت‌شده",detail:"روش: "+water.irrigation_method+" · منبع: "+(water.water_source||"ثبت نشده")+" · "+new Date(water.started_at).toLocaleDateString("fa-IR"),fieldId:field.id})} role="button" tabIndex={0}><circle r="15" fill="#fff" stroke="#438bb4" strokeWidth="2"/><text y="5" textAnchor="middle">💧</text></g>}
    {recs.map((rec,index)=><g key={rec.id} className="myfarm-iso-marker" transform={"translate("+center[0]+","+(center[1]-48-index*29)+")"} onClick={()=>onSelect({kind:"task",id:rec.id,title:rec.title,detail:rec.instructions,fieldId:field.id})} role="button" tabIndex={0} aria-label={"اقدام: "+rec.title}><circle r="14" fill="#fff" stroke={rec.priority==="urgent"?"#c65b43":"#d49a42"} strokeWidth="2"/><text y="5" textAnchor="middle">!</text></g>)}
    {ai&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]+28)+","+(center[1]-48)+")"} onClick={()=>onSelect({kind:"task",id:ai.id,title:ai.title,detail:ai.recommendation_text,fieldId:field.id})} role="button" tabIndex={0}><circle r="14" fill="#fff" stroke="#799b65" strokeWidth="2"/><text y="5" textAnchor="middle">✦</text></g>}
   </g>;})}
  </svg>
  {selection&&<div className="myfarm-map-selection"><div><b>{selection.title}</b><p>{selection.detail}</p></div><button type="button" onClick={()=>onSelect(null)}>بستن</button></div>}
  <div className="myfarm-map-legend"><span><i className="crop"/> کشت ثبت‌شده</span><span><i className="water"/> رویداد آبیاری</span><span><i className="task"/> توصیه و اقدام</span><span><i className="asset"/> موقعیت تقریبی ثبت‌شده</span><span><i className="route"/> مسیر دسترسی</span></div>
 </div>;
}
export default function FarmerMapFirstHome({session,onOpenFarms,onNavigate}:{session:Session;onOpenFarms:()=>void;onNavigate:(page:"weekly-plan"|"productivity")=>void}){
 const[farms,setFarms]=useState<Farm[]>([]),[fields,setFields]=useState<Field[]>([]),[recommendations,setRecommendations]=useState<Recommendation[]>([]),[aiRecommendations,setAiRecommendations]=useState<AIRecommendation[]>([]),[crops,setCrops]=useState<CropCycle[]>([]),[irrigation,setIrrigation]=useState<IrrigationEvent[]>([]),[weatherRecords,setWeatherRecords]=useState<WeatherRecord[]>([]),[followupCases,setFollowupCases]=useState<FollowupCase[]>([]);
 const[loading,setLoading]=useState(true),[error,setError]=useState(""),[selected,setSelected]=useState(0),[mapSelection,setMapSelection]=useState<MapSelection|null>(null),[selectedTaskId,setSelectedTaskId]=useState<string|null>(null),[weatherLoading,setWeatherLoading]=useState(false),[weatherError,setWeatherError]=useState("");
 const[pondFeatures,setPondFeatures]=useState<FarmPondFeature[]>([]),[pondDrawing,setPondDrawing]=useState(false),[pondDraft,setPondDraft]=useState<AssetPoint[]>([]);
 const[savedRoutes,setSavedRoutes]=useState<FarmRouteFeature[]>([]),[routeDrawing,setRouteDrawing]=useState(false),[routeDraft,setRouteDraft]=useState<AssetPoint[]>([]),[routeBusy,setRouteBusy]=useState(false),[linearFeatureType,setLinearFeatureType]=useState<FarmLinearFeatureType>("farm_route");
 const[assets,setAssets]=useState<FarmAsset[]>([]),[assetTableReady,setAssetTableReady]=useState<boolean|null>(null),[assetBusy,setAssetBusy]=useState(false),[assetError,setAssetError]=useState(""),[assetFormOpen,setAssetFormOpen]=useState(false),[placingAsset,setPlacingAsset]=useState(false),[assetType,setAssetType]=useState<FarmAssetType>("other"),[assetName,setAssetName]=useState(""),[assetFieldId,setAssetFieldId]=useState(""),[assetNotes,setAssetNotes]=useState(""),[assetPoint,setAssetPoint]=useState<AssetPoint|null>(null),[editingAsset,setEditingAsset]=useState<string|null>(null);
 const touchStart=useRef<number|null>(null);
 useEffect(()=>{let active=true;async function load(){if(!db){setLoading(false);return;}setLoading(true);setError("");try{
  const fr=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems").order("created_at",{ascending:false}).limit(50);if(fr.error)throw fr.error;const rows=(fr.data??[]) as Farm[];if(!active)return;setFarms(rows);
  if(!rows.length){setFields([]);setRecommendations([]);setAiRecommendations([]);setCrops([]);setIrrigation([]);setWeatherRecords([]);setFollowupCases([]);return;}
  const ids=rows.map(x=>x.id);
  const [fieldResult,recResult,aiResult,cropResult,waterResult,weatherResult]=await Promise.all([
   db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary").in("farm_id",ids).limit(500),
   db.from("expert_recommendation_actions").select("id,request_id,farm_id,field_id,title,instructions,priority,starts_on,due_on,status,farmer_note").in("farm_id",ids).in("status",["approved","in_progress","completed","needs_review"]).limit(200),
   db.from("farm_recommendations").select("id,farm_id,field_id,title,recommendation_text,recommendation_type,confidence_level,risk_level,status,valid_until,requires_expert_review").in("farm_id",ids).eq("requires_expert_review",false).in("status",["suggested","accepted","in_progress","completed"]).limit(200),
   db.from("crop_cycles").select("id,farm_id,field_id,crop_label,variety_label,crop_role,tree_age_years,yield_quantity,yield_unit,yield_period,status").in("farm_id",ids).in("status",["active","planned"]).limit(300),
   db.from("irrigation_events").select("id,farm_id,field_id,irrigation_method,water_source,started_at,notes").in("farm_id",ids).order("started_at",{ascending:false}).limit(200),
   db.from("weather_records").select("*").in("farm_id",ids).order("observed_at",{ascending:false}).limit(100)
  ]);
  if(fieldResult.error)throw fieldResult.error;if(recResult.error)throw recResult.error;
  const recs=(recResult.data??[]) as Recommendation[],reqIds=[...new Set(recs.map(x=>x.request_id))];
  let fieldByRequest:Record<string,string|null>={};if(reqIds.length){const req=await db.from("expert_requests").select("id,field_id").in("id",reqIds);if(!req.error)for(const row of req.data??[])fieldByRequest[row.id]=row.field_id??null;}
  const mapped=recs.map(x=>({...x,field_id:x.field_id??fieldByRequest[x.request_id]??null}));
  const requestResult=await db.from("expert_requests").select("id,farm_id,subject,status,updated_at").in("farm_id",ids).order("updated_at",{ascending:false}).limit(150);
  let followupRows:FollowupCase[]=[];
  if(!requestResult.error&&(requestResult.data??[]).length){
   const requestIds=(requestResult.data??[]).map((x:any)=>x.id);
   const assistantResult=await db.from("expert_case_assistant_cases").select("request_id,assistant_status,assistant_summary,missing_information,last_reminded_at,reminder_count,escalated_at").in("request_id",requestIds);
   const assistantByRequest:Record<string,any>={};(assistantResult.data??[]).forEach((x:any)=>assistantByRequest[x.request_id]=x);
   followupRows=(requestResult.data??[]).map((x:any)=>{const a=assistantByRequest[x.id]||{};return{id:x.id,farm_id:x.farm_id,subject:x.subject,status:x.status,updated_at:x.updated_at,assistant_status:a.assistant_status||null,assistant_summary:a.assistant_summary||null,missing_information:Array.isArray(a.missing_information)?a.missing_information:[],last_reminded_at:a.last_reminded_at||null,reminder_count:Number(a.reminder_count||0),escalated_at:a.escalated_at||null};});
  }
  if(!active)return;setFields((fieldResult.data??[]) as Field[]);setRecommendations(mapped);setAiRecommendations(aiResult.error?[]:(aiResult.data??[]) as AIRecommendation[]);setCrops(cropResult.error?[]:(cropResult.data??[]) as CropCycle[]);setIrrigation(waterResult.error?[]:(waterResult.data??[]) as IrrigationEvent[]);setWeatherRecords(weatherResult.error?[]:(weatherResult.data??[]) as WeatherRecord[]);setFollowupCases(followupRows);

 }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت اطلاعات مزرعه انجام نشد.");}finally{if(active)setLoading(false);}}
 void load();return()=>{active=false;};
 },[session.user.id]);
 const farm=farms[selected]??null;
 const farmWeatherRecords=useMemo(()=>weatherRecords.filter((row:any)=>row.farm_id===farm?.id),[weatherRecords,farm?.id]);
 const weatherField=(row:WeatherRecord,keys:string[])=>{for(const key of keys){const value=row?.[key];if(value!==null&&value!==undefined&&value!=="")return value;}return null;};
 const weatherDate=(row:WeatherRecord)=>{const value=weatherField(row,["forecast_date","observed_at","recorded_at","date","created_at"]);return value?new Date(value).toLocaleDateString("fa-IR"):"تاریخ نامشخص";};
 const currentWeather=farmWeatherRecords.find((row:any)=>row.raw_payload?.provider_data_kind==="current_model_estimate");
 const dailyWeather=farmWeatherRecords.filter((row:any)=>row.raw_payload?.provider_data_kind==="daily_forecast").sort((a:any,b:any)=>String(a.raw_payload?.date||"").localeCompare(String(b.raw_payload?.date||"")));
 useEffect(()=>{let active=true;if(!farm?.id||!db){setWeatherLoading(false);return;}setWeatherLoading(true);setWeatherError("");(async()=>{try{const result=await db.functions.invoke("farm-weather-context",{body:{farm_id:farm.id}});if(result.error)throw result.error;if(result.data?.ok===false)throw new Error(result.data.code||"WEATHER_CONTEXT_FAILED");const rows=await db.from("weather_records").select("*").eq("farm_id",farm.id).eq("data_kind","forecast").order("created_at",{ascending:false}).limit(20);if(rows.error)throw rows.error;if(active)setWeatherRecords((current:any[])=>[...current.filter(row=>row.farm_id!==farm.id),...(rows.data??[])]);}catch(e){if(active)setWeatherError(e instanceof Error?e.message:"دریافت پیش‌بینی هواشناسی انجام نشد.");}finally{if(active)setWeatherLoading(false);}})();return()=>{active=false;};},[farm?.id,session.user.id]);
 useEffect(()=>{let active=true;async function loadAssets(){if(!farm?.id)return;setAssets([]);setSavedRoutes([]);setAssetTableReady(null);setAssetError("");const routeResult=await db.from("farm_map_features").select("id,feature_type,geometry,attributes,status").eq("farm_id",farm.id).in("feature_type",["farm_route","canal","drain","irrigation_pipe","irrigation_main","irrigation_lateral","fence"]).in("status",["active","inactive"]).limit(200);if(active)setSavedRoutes(routeResult.error?[]:(routeResult.data??[]) as FarmRouteFeature[]);const r=await db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes").eq("farm_id",farm.id).order("created_at",{ascending:false}).limit(500);if(!active)return;if(r.error){setAssetTableReady(false);setAssets([]);if(!/does not exist|schema cache|relation/i.test(r.error.message||""))setAssetError("دریافت موقعیت دارایی‌ها با خطا روبه‌رو شد.");return;}setAssetTableReady(true);setAssets((r.data??[]) as FarmAsset[]);}void loadAssets();return()=>{active=false;};},[farm?.id]);
 const placeRoutePoint=(point:AssetPoint)=>setRouteDraft(current=>[...current,point]);
 const saveRoute=async()=>{if(!farm?.id||routeDraft.length<2||!db)return;setRouteBusy(true);setAssetError("");const geometry={type:"LineString",coordinates:routeDraft.map(point=>[point.lng,point.lat])};const result=await db.from("farm_map_features").insert({farm_id:farm.id,feature_type:linearFeatureType,geometry,geometry_source:"farmer_drawn",is_geometry_confirmed:false,status:"active",attributes:{name:mapLinearLabels[linearFeatureType],location_precision:"approximate",registration_phase:1},created_by_auth_user_id:session.user.id}).select("id,feature_type,geometry,attributes,status").single();if(result.error){setAssetError("ثبت مسیر انجام نشد؛ اطلاعات مسیر ذخیره نشد.");}else{setSavedRoutes(current=>[result.data,...current]);setRouteDraft([]);setRouteDrawing(false);}setRouteBusy(false);};
 const captureGps=()=>{if(!navigator.geolocation){setAssetError("امکان دریافت موقعیت GPS در این دستگاه وجود ندارد.");return;}setAssetBusy(true);setAssetError("");navigator.geolocation.getCurrentPosition(pos=>{setAssetPoint({lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,source:"device_gps"});setPlacingAsset(false);setAssetBusy(false);},err=>{setAssetError(err.code===1?"اجازه دسترسی به موقعیت مکانی داده نشد.":"دریافت GPS انجام نشد؛ می‌توانی نقطه را دستی روی نقشه انتخاب کنی.");setAssetBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});};
 const resetAssetForm=()=>{setAssetFormOpen(false);setPlacingAsset(false);setAssetPoint(null);setEditingAsset(null);setAssetName("");setAssetNotes("");setAssetFieldId("");setAssetType("other");setAssetError("");};
 const saveAsset=async()=>{if(!farm?.id||!assetPoint||!assetName.trim())return;setAssetBusy(true);setAssetError("");const payload={farm_id:farm.id,field_id:assetFieldId||null,asset_type:assetType,asset_name:assetName.trim(),location:{type:"Point",coordinates:[assetPoint.lng,assetPoint.lat]},location_source:assetPoint.source,position_accuracy_m:assetPoint.accuracy,is_location_confirmed:true,location_confirmed_at:new Date().toISOString(),status:"active",notes:assetNotes.trim()||null,created_by_auth_user_id:session.user.id};const q=editingAsset?db.from("farm_assets").update(payload).eq("id",editingAsset).eq("farm_id",farm.id):db.from("farm_assets").insert(payload);const r=await q.select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes").single();if(r.error){setAssetError("ثبت موقعیت انجام نشد: "+r.error.message);setAssetBusy(false);return;}setAssets(v=>editingAsset?v.map(a=>a.id===editingAsset?r.data:a):[r.data,...v]);setAssetBusy(false);resetAssetForm();};
 const editAsset=(a:FarmAsset)=>{let g=a.location;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}if(g?.type==="Point"&&Array.isArray(g.coordinates)){setAssetPoint({lat:Number(g.coordinates[1]),lng:Number(g.coordinates[0]),accuracy:a.position_accuracy_m,source:a.location_source==="device_gps"?"device_gps":"farmer_pin"});}setEditingAsset(a.id);setAssetType(a.asset_type);setAssetName(a.asset_name);setAssetFieldId(a.field_id||"");setAssetNotes(a.notes||"");setAssetFormOpen(true);setPlacingAsset(false);};
 const retireAsset=async(a:FarmAsset)=>{if(!farm?.id)return;setAssetBusy(true);const r=await db.from("farm_assets").update({status:"retired"}).eq("id",a.id).eq("farm_id",farm.id);if(r.error)setAssetError("غیرفعال‌سازی انجام نشد: "+r.error.message);else setAssets(v=>v.map(x=>x.id===a.id?{...x,status:"retired"}:x));setAssetBusy(false);};
 const startPondDrawing=()=>{setPondDraft([]);setPondDrawing(true);setMapSelection(null);};
 const placePondPoint=(p:AssetPoint)=>{if(pondDrawing)setPondDraft(v=>[...v,p]);};
 const undoPondPoint=()=>setPondDraft(v=>v.slice(0,-1));
 const finishPondDrawing=()=>setPondDrawing(false);
 const cancelPondDrawing=()=>setPondDrawing(false);
 useEffect(()=>{setMapSelection(null);setPondDrawing(false);setPondDraft([]);setRouteDrawing(false);setRouteDraft([]);resetAssetForm();},[selected]);
 const farmFields=useMemo(()=>fields.filter(x=>x.farm_id===farm?.id),[fields,farm?.id]),farmRecommendations=useMemo(()=>recommendations.filter(x=>x.farm_id===farm?.id),[recommendations,farm?.id]),farmAIRecommendations=useMemo(()=>aiRecommendations.filter(x=>x.farm_id===farm?.id&&(!x.valid_until||new Date(x.valid_until).getTime()>Date.now())),[aiRecommendations,farm?.id]),farmFollowupCases=useMemo(()=>followupCases.filter(x=>x.farm_id===farm?.id),[followupCases,farm?.id]),farmCrops=useMemo(()=>crops.filter(x=>x.farm_id===farm?.id),[crops,farm?.id]),farmIrrigation=useMemo(()=>irrigation.filter(x=>x.farm_id===farm?.id),[irrigation,farm?.id]);
 const mapBoundaryReady=farmFields.some(f=>boundaryRings(f.boundary).length>0);
 const waterStructureCount=Array.isArray(farm?.water_structures)?farm.water_structures.length:0;
 const irrigationSystemCount=Array.isArray(farm?.irrigation_systems)?farm.irrigation_systems.length:0;
 const farmMapStages=[
  {key:"boundary",title:"حدود و شکل زمین",detail:"شکل تقریبی زمین",done:mapBoundaryReady,count:farmFields.filter(f=>boundaryRings(f.boundary).length>0).length},
  {key:"crop",title:"محصول و کشت",detail:"نوع کشت ثبت‌شده",done:farmCrops.length>0,count:farmCrops.length},
  {key:"water",title:"آب و آبیاری",detail:"ساختار آب یا رویداد آبیاری ثبت‌شده",done:farmIrrigation.length>0||waterStructureCount>0||irrigationSystemCount>0,count:farmIrrigation.length+waterStructureCount+irrigationSystemCount},
  {key:"assets",title:"نقاط مهم مزرعه",detail:"موقعیت‌های ثبت‌شده روی نقشه",done:assets.some(a=>a.status==="active"),count:assets.filter(a=>a.status==="active").length},
  {key:"actions",title:"برنامه رسیدگی",detail:"توصیه‌های ثبت‌شده و قابل نمایش",done:farmRecommendations.length>0||farmAIRecommendations.length>0,count:farmRecommendations.length+farmAIRecommendations.length}
 ];
 const completedMapStages=farmMapStages.filter(stage=>stage.done).length;
 const shift=(delta:number)=>{setSelected(v=>Math.min(Math.max(v+delta,0),Math.max(0,farms.length-1)));setMapSelection(null);};
 return <section className="farmer-map-first-home" dir="rtl">
  <div className="myfarm-heading"><div><span className="eyebrow">فضای اصلی مدیریت مزرعه</span><h2>مزرعه من</h2></div>{farm&&<span className="myfarm-count">مزرعه {n(selected+1)} از {n(farms.length)}</span>}</div>
   <GreenCreditRibbon variant="farmer"/>
  {loading?<div className="empty-state">در حال دریافت مزارع شما…</div>:error?<div className="notice warning" role="alert">{error}</div>:!farm?<div className="myfarm-empty">
   <div className="myfarm-empty-map" aria-label="بوم نمایشی اولیه مزرعه؛ هنوز موقعیت واقعی ثبت نشده است">
    <div className="myfarm-empty-map-label"><Sprout size={15}/> بوم آغاز مزرعه <span>نمای شماتیک</span></div>
    <svg viewBox="0 0 600 300" role="img" aria-label="طرح شماتیک زمین کشاورزی، ردیف‌های کشت و مسیر آب">
     <defs><linearGradient id="emptyFarmTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9eacb"/><stop offset="1" stopColor="#9dc58e"/></linearGradient><linearGradient id="emptyFarmSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#78a978"/><stop offset="1" stopColor="#4c805e"/></linearGradient><pattern id="emptyFarmRows" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="skewY(-18)"><path d="M0 0H22" stroke="#fff" strokeOpacity=".48" strokeWidth="3"/></pattern></defs>
     <ellipse cx="300" cy="258" rx="230" ry="24" fill="#315b3d" opacity=".12"/>
     <polygon points="90,125 305,42 510,128 295,215" fill="url(#emptyFarmSide)" opacity=".95"/>
     <polygon points="90,105 305,22 510,108 295,195" fill="url(#emptyFarmTop)" stroke="#5b9867" strokeWidth="2"/>
     <polygon points="90,105 305,22 510,108 295,195" fill="url(#emptyFarmRows)"/>
     <path d="M118 106L298 36M157 121L337 51M196 137L376 67M235 152L415 82M274 168L454 98" stroke="#fff" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round"/>
     <path d="M105 177L295 254L493 174" fill="none" stroke="#76a9c2" strokeWidth="9" strokeLinecap="round" opacity=".8"/>
     <path d="M105 177L295 254L493 174" fill="none" stroke="#e4f4fa" strokeWidth="2" strokeDasharray="7 10" opacity=".9"/>
     <g fill="#4d8053"><circle cx="180" cy="88" r="10"/><circle cx="226" cy="69" r="10"/><circle cx="272" cy="50" r="10"/><circle cx="319" cy="69" r="10"/><circle cx="365" cy="88" r="10"/><circle cx="411" cy="107" r="10"/></g>
     <g fill="#d5e8c9"><circle cx="180" cy="84" r="5"/><circle cx="226" cy="65" r="5"/><circle cx="272" cy="46" r="5"/><circle cx="319" cy="65" r="5"/><circle cx="365" cy="84" r="5"/><circle cx="411" cy="103" r="5"/></g>
    </svg>
    <div className="myfarm-empty-map-note"><span/> با ثبت مرز زمین، این بوم به نقشه اختصاصی مزرعه‌ات تبدیل می‌شود.</div>
   </div>
   <div className="myfarm-empty-copy"><h3>هنوز مزرعه‌ای ثبت نکرده‌ای</h3><p>این بوم نقطه شروع توست؛ فعلاً فقط یک طرح نمایشی است و هیچ مرز یا موقعیت واقعی را نشان نمی‌دهد.</p><button type="button" onClick={onOpenFarms}><Plus size={16}/> ثبت نخستین مزرعه</button></div>
  </div>:<article className="myfarm-card" onTouchStart={e=>{if(!(e.target as HTMLElement).closest(".myfarm-map-wrap,.myfarm-iso-stage,.myfarm-assets"))touchStart.current=e.touches[0]?.clientX??null;}} onTouchEnd={e=>{if(touchStart.current===null)return;const delta=e.changedTouches[0]?.clientX-touchStart.current;touchStart.current=null;if(Math.abs(delta)>65)shift(delta<0?1:-1);}}>
  <div className="myfarm-card-top"><div><b>{farm.farm_name}</b><span>{farm.total_area===null?"مساحت ثبت نشده":n(Number(farm.total_area))+" "+(farm.area_unit==="hectare"?"هکتار":farm.area_unit)}</span></div><button type="button" onClick={onOpenFarms}>ویرایش اطلاعات مزرعه</button></div>
  <div className="myfarm-map-scene">
  <div className="myfarm-route-tools" role="group" aria-label="ابزار مسیرهای مزرعه"><select aria-label="نوع لایه خطی" value={linearFeatureType} onChange={e=>setLinearFeatureType(e.target.value as FarmLinearFeatureType)}><option value="farm_route">مسیر دسترسی</option><option value="canal">کانال آب</option><option value="drain">زهکش</option><option value="irrigation_pipe">لوله آبیاری</option><option value="irrigation_main">خط اصلی آبیاری</option><option value="irrigation_lateral">خط فرعی آبیاری</option><option value="fence">حصار</option></select><button type="button" className={routeDrawing?"active":""} onClick={()=>{setRouteDrawing(true);setPondDrawing(false);setPondDraft([]);setRouteDraft([]);setMapSelection(null);}}>ترسیم روی نقشه</button><span>{routeDraft.length.toLocaleString("fa-IR")} نقطه</span><button type="button" disabled={routeDraft.length===0||routeBusy} onClick={()=>setRouteDraft(current=>current.slice(0,-1))}>بازگشت</button><button type="button" disabled={routeDraft.length<2||routeBusy} onClick={()=>void saveRoute()}>{routeBusy?"در حال ذخیره…":"ذخیره مسیر"}</button><button type="button" onClick={()=>{setRouteDrawing(false);setRouteDraft([]);}}>لغو</button></div>
  {routeDrawing&&<p className="myfarm-assets-hint">برای ترسیم {mapLinearLabels[linearFeatureType]} حداقل دو نقطه روی نقشه بزن. هندسه اولیه تقریبی و تأییدنشده است.</p>}
  <ProductivityMapIndicator farmId={farm.id}/>
  <div style={{position:"relative"}}>
  <IsoFarmMap fields={farmFields} crops={farmCrops} irrigation={farmIrrigation} recommendations={farmRecommendations} aiRecommendations={farmAIRecommendations} assets={assets} ponds={pondFeatures} routes={savedRoutes} routeDrawing={routeDrawing} routeDraft={routeDraft} onPlaceRoutePoint={placeRoutePoint} pondDrawing={pondDrawing} pondDraft={pondDraft} onPlacePondPoint={placePondPoint} selection={mapSelection} onSelect={item=>{setMapSelection(item);if(item?.kind==="task")setSelectedTaskId(item.id);}} placing={placingAsset} onPlacePoint={p=>{const containing=findContainingField(farmFields,p.lat,p.lng);if(!containing){setAssetError("لطفاً نقطه را داخل محدوده یکی از قطعات ثبت‌شده انتخاب کن.");return;}if(assetFieldId&&assetFieldId!==containing.id){setAssetError("نقطه انتخاب‌شده داخل قطعه انتخابی نیست؛ قطعه را اصلاح کن یا نقطه دیگری بزن.");return;}setAssetPoint(p);if(!assetFieldId)setAssetFieldId(containing.id);setPlacingAsset(false);setAssetError("");}}/>
   <FarmMapBuilder farmId={farm.id} farm={farm} crops={farmCrops} fields={farmFields}/>
  </div>
  <FarmerDailyAgenda farmId={farm.id} onTaskSelect={task=>{setSelectedTaskId(task.id);setMapSelection({kind:"task",id:task.id,title:task.title,detail:task.detail,fieldId:task.fieldId});}}/>
  <FarmPondsManager farmId={farm.id} fields={farmFields.map(field=>({id:field.id,field_name:field.field_name,boundary:field.boundary}))} userId={session.user.id} itemsChanged={setPondFeatures} drawing={pondDrawing} draftVertices={pondDraft} onStartDrawing={startPondDrawing} onUndoPoint={undoPondPoint} onFinishDrawing={finishPondDrawing} onCancelDrawing={cancelPondDrawing} onClearDraft={()=>setPondDraft([])}/>
  <details className="farmer-all-recommendations"><summary>جزئیات و پیگیری همه توصیه‌ها</summary><FarmerRecommendationTaskPanel farmId={farm.id} recommendations={farmRecommendations} fields={farmFields.map(field=>({id:field.id,field_name:field.field_name}))} selectedTaskId={selectedTaskId} onSelect={task=>{setSelectedTaskId(task.id);setMapSelection({kind:"task",id:task.id,title:task.title,detail:task.instructions,fieldId:task.field_id});}} onUpdated={task=>setRecommendations(current=>current.map(row=>row.id===task.id?{...row,...task}:row))}/></details>
  <details className="myfarm-live-summary">
   <summary style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"11px 14px",border:"1px solid #dfe9dc",borderRadius:14,background:"#f7fbf5",color:"#315d42",cursor:"pointer",listStyle:"none"}}><span style={{display:"inline-flex",alignItems:"center",gap:9}}><Activity size={18}/><b>خلاصه وضعیت پرونده</b></span><span style={{fontSize:12,opacity:.75}}>برای مشاهده لمس کنید</span></summary>
<section className="myfarm-live-panels" aria-label="خلاصه وضعیت مزرعه">
   <article className="myfarm-live-panel"><div className="myfarm-live-panel-title"><Activity size={17}/><b>بهره‌وری و عملکرد ثبت‌شده</b></div>
    <div className="myfarm-live-metrics"><div><small>مساحت مزرعه</small><strong>{farm.total_area===null?"ثبت نشده":n(Number(farm.total_area))+" "+(farm.area_unit==="hectare"?"هکتار":farm.area_unit)}</strong></div><div><small>تعداد قطعات</small><strong>{n(farmFields.length)}</strong></div><div><small>نوع کشت فعال</small><strong>{n(farmCrops.filter(x=>x.status==="active").length)}</strong></div></div>
    {farmCrops.length?farmCrops.map(c=><div className="myfarm-live-line" key={c.id}><span>{c.crop_label||"کشت ثبت‌شده"}{c.variety_label?" · "+c.variety_label:""}</span><b>{c.yield_quantity===null||c.yield_quantity===undefined?"باردهی ثبت نشده":n(Number(c.yield_quantity))+" "+(c.yield_unit||"واحد ثبت‌شده")+(c.yield_period?" / "+c.yield_period:"")}</b></div>):<p className="myfarm-live-muted">اطلاعات محصول در پرونده هنوز ثبت نشده است.</p>}
    <p className="myfarm-live-muted">میزان بهره‌وری بر اساس برداشت هر درخت و معیار متناسب با سن، رقم و منطقه ارزیابی می‌شود.</p>
   </article>
   <article className="myfarm-live-panel myfarm-live-recommendations"><div className="myfarm-live-panel-title"><ClipboardCheck size={17}/><b>نمای کلی توصیه‌ها</b></div>
    <div className="myfarm-live-summary-counts">
     <div><strong>{n(farmRecommendations.length+farmAIRecommendations.length)}</strong><small>مجموع توصیه‌ها</small></div>
     <div><strong>{n(farmRecommendations.filter(x=>x.status==="completed").length)}</strong><small>اقدام تکمیل‌شده</small></div>
     <div><strong>{n(farmRecommendations.filter(x=>x.status==="in_progress").length+farmAIRecommendations.filter(x=>x.status==="in_progress").length)}</strong><small>در حال اجرا</small></div>
     <div><strong>{n(farmRecommendations.filter(x=>x.status==="needs_review").length)}</strong><small>نیازمند بازبینی</small></div>
    </div>
    {farmRecommendations.slice().sort((a,b)=>{const rank=(x:string)=>x==="needs_review"?0:x==="in_progress"?1:x==="approved"?2:3;return rank(a.status)-rank(b.status);}).slice(0,3).map(x=><div className="myfarm-live-line" key={x.id}><span>{x.title}</span><b>{x.status==="completed"?"تکمیل‌شده":x.status==="in_progress"?"در حال اجرا":x.status==="needs_review"?"نیازمند بازبینی":"آماده اجرا"}{x.due_on?" · "+new Date(x.due_on+"T00:00:00").toLocaleDateString("fa-IR"):""}</b></div>)}
    {farmAIRecommendations.slice(0,2).map(x=><div className="myfarm-live-line" key={x.id}><span>{x.title}</span><b>{x.requires_expert_review?"نیازمند نظر متخصص":x.status==="in_progress"?"در حال اجرا":x.status==="completed"?"تکمیل‌شده":"پیشنهاد SARINA"}</b></div>)}
    {!farmRecommendations.length&&!farmAIRecommendations.length&&<p className="myfarm-live-muted">هنوز توصیه‌ای برای این پرونده ثبت نشده است.</p>}
    <p className="myfarm-live-muted">این نمای کلی، توصیه‌های متخصص و پیشنهادهای SARINA را از پرونده همین مزرعه جمع‌بندی می‌کند؛ پیشنهادهای نیازمند نظر متخصص، توصیه قطعی محسوب نمی‌شوند.</p>
   </article>
   <article className="myfarm-live-panel myfarm-live-followup"><div className="myfarm-live-panel-title"><ClipboardCheck size={17}/><b>جمع‌بندی منشی پیگیری</b></div>
    {(()=>{const activeCases=farmFollowupCases.filter(x=>!["resolved","closed","cancelled"].includes(x.status));const waitingFarmer=activeCases.filter(x=>x.assistant_status==="needs_information"||x.status==="waiting_user");const waitingExpert=activeCases.filter(x=>x.assistant_status==="awaiting_expert"||x.status==="submitted"||x.status==="assigned"||x.status==="in_progress");const completed=farmFollowupCases.filter(x=>["resolved","closed"].includes(x.status));const recentActiveFollowups=[...activeCases].sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||"")));const today=new Date();const todayKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");const overdue=farmRecommendations.filter(x=>x.due_on&&x.due_on<todayKey&&x.status!=="completed"&&x.status!=="cancelled").sort((a,b)=>a.due_on!.localeCompare(b.due_on!)||({urgent:0,high:1,normal:2,low:3}[a.priority]??2)-({urgent:0,high:1,normal:2,low:3}[b.priority]??2));const latestWaitingFarmer=[...waitingFarmer].sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||"")))[0];const latestWaitingExpert=[...waitingExpert].sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||"")))[0];const latestActiveCase=[...activeCases].sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||"")))[0];const next=overdue[0]?{title:"پیگیری اقدام دارای موعد گذشته",detail:overdue[0].title}:latestWaitingFarmer?{title:"تکمیل اطلاعات درخواستی",detail:(latestWaitingFarmer.missing_information||[]).join("، ")||latestWaitingFarmer.subject}:latestWaitingExpert?{title:"انتظار برای بررسی متخصص",detail:latestWaitingExpert.subject}:latestActiveCase?{title:"ادامه پیگیری پرونده",detail:latestActiveCase.subject}:null;return <>
     <div className="myfarm-live-summary-counts">
      <div><strong>{n(completed.length)}</strong><small>پرونده بسته‌شده</small></div>
      <div><strong>{n(waitingFarmer.length)}</strong><small>منتظر پاسخ کشاورز</small></div>
      <div><strong>{n(waitingExpert.length)}</strong><small>در انتظار متخصص</small></div>
      <div><strong>{n(overdue.length)}</strong><small>اقدام عقب‌افتاده</small></div>
     </div>
     {next?<div className="myfarm-live-followup-next"><b>اقدام بعدی</b><strong>{next.title}</strong><span>{next.detail}</span></div>:<p className="myfarm-live-muted">در حال حاضر پیگیری باز یا اقدام عقب‌افتاده‌ای ثبت نشده است.</p>}
     {recentActiveFollowups.slice(0,3).map(x=><div className="myfarm-live-followup-case" key={x.id}><div className="myfarm-live-line"><span>{x.subject}</span><b>{x.assistant_status==="needs_information"?"منتظر اطلاعات کشاورز":x.assistant_status==="awaiting_expert"?"در انتظار متخصص":x.assistant_status==="expert_reviewed"?"بررسی متخصص انجام شده":x.assistant_status==="initial_review"?"بررسی اولیه":x.status==="resolved"||x.status==="closed"?"بسته‌شده":"در حال پیگیری"}</b></div>{x.assistant_summary&&<p className="myfarm-live-muted">جمع‌بندی منشی: {x.assistant_summary}</p>}</div>)}
     {recentActiveFollowups.some(x=>(x.missing_information||[]).length>0)&&<p className="myfarm-live-muted">اطلاعات درخواستی: {recentActiveFollowups.filter(x=>(x.missing_information||[]).length>0).slice(0,2).map(x=>x.missing_information.join("، ")).join(" | ")}</p>}
     {farmFollowupCases.some(x=>x.last_reminded_at)&&<p className="myfarm-live-muted">آخرین یادآوری ثبت‌شده: {new Date(farmFollowupCases.filter(x=>x.last_reminded_at).sort((a,b)=>String(b.last_reminded_at).localeCompare(String(a.last_reminded_at)))[0].last_reminded_at!).toLocaleDateString("fa-IR")} · تعداد یادآوری‌ها: {n(farmFollowupCases.reduce((sum,x)=>sum+x.reminder_count,0))}</p>}
     {farmFollowupCases.some(x=>x.escalated_at)&&<p className="myfarm-live-muted">برخی پرونده‌ها برای بررسی بیشتر ارجاع شده‌اند.</p>}
    </>;})()}
    {!farmFollowupCases.length&&<p className="myfarm-live-muted">هنوز درخواست یا پیگیری تخصصی برای این مزرعه ثبت نشده است.</p>}
    <p className="myfarm-live-muted">این جمع‌بندی از وضعیت پرونده‌ها و دستیار پیگیری موجود تهیه می‌شود؛ وضعیت یا موعدی که در سامانه ثبت نشده باشد حدس زده نمی‌شود.</p>
   </article>
   <article className="myfarm-live-panel"><div className="myfarm-live-panel-title"><CalendarDays size={17}/><b>برنامه آب و رسیدگی این هفته</b></div>
    <div className="myfarm-live-line"><span>روش‌های آبیاری پرونده</span><b>{Array.isArray(farm.irrigation_systems)&&farm.irrigation_systems.length?farm.irrigation_systems.map((x:any)=>x.method||"ثبت‌شده").join("، "):"ثبت نشده"}</b></div>
    <div className="myfarm-live-line"><span>آخرین آبیاری ثبت‌شده</span><b>{farmIrrigation[0]?new Date(farmIrrigation[0].started_at).toLocaleDateString("fa-IR"):"ثبت نشده"}</b></div>
    {farmRecommendations.filter(x=>x.status!=="completed").slice(0,3).map(x=><div className="myfarm-live-line" key={x.id}><span>{x.title}</span><b>{x.due_on?new Date(x.due_on).toLocaleDateString("fa-IR"):"بدون موعد"}</b></div>)}
    {!farmRecommendations.some(x=>x.status!=="completed")&&<p className="myfarm-live-muted">دستور تأییدشده‌ای برای نمایش در برنامه این هفته وجود ندارد.</p>}
    <p className="myfarm-live-muted">برنامه آبیاری پیشنهادی پس از تکمیل اطلاعات خاک، منبع آب و داده هواشناسی ارائه می‌شود؛ زمان‌بندی خودکار از روی حدس ساخته نمی‌شود.</p>
   </article>
   <article className="myfarm-live-panel"><div className="myfarm-live-panel-title"><Sprout size={17}/><b>هواشناسی مزرعه</b></div>
    {weatherLoading&&!farmWeatherRecords.length?<p className="myfarm-live-muted">در حال دریافت پیش‌بینی منطقه مزرعه…</p>:null}
    {weatherError?<p className="myfarm-live-muted">دریافت خودکار هواشناسی کامل نشد: {weatherError}</p>:null}
    {currentWeather&&<div className="myfarm-live-line"><span>وضعیت فعلی مدل</span><b>{weatherField(currentWeather.raw_payload,["temperature_c"])===null?"—":n(Number(weatherField(currentWeather.raw_payload,["temperature_c"])))+"°C"} · رطوبت {weatherField(currentWeather.raw_payload,["relative_humidity_pct"])===null?"—":n(Number(weatherField(currentWeather.raw_payload,["relative_humidity_pct"])))+"٪"} · باد {weatherField(currentWeather.raw_payload,["wind_speed_m_s"])===null?"—":n(Number(weatherField(currentWeather.raw_payload,["wind_speed_m_s"])))+" m/s"}</b></div>}
    {dailyWeather.slice(0,7).map((w:any,i:number)=><div className="myfarm-live-line" key={w.id||i}><span>{weatherDate(w.raw_payload)}</span><b>{weatherField(w.raw_payload,["max_c"])===null?"—":n(Number(weatherField(w.raw_payload,["max_c"])))+"°"} / {weatherField(w.raw_payload,["min_c"])===null?"—":n(Number(weatherField(w.raw_payload,["min_c"])))+"°"} · بارش {weatherField(w.raw_payload,["precipitation_mm"])===null?"—":n(Number(weatherField(w.raw_payload,["precipitation_mm"])))+" mm"}</b></div>)}
    {!weatherLoading&&!currentWeather&&!dailyWeather.length&&!weatherError&&<p className="myfarm-live-muted">هنوز داده هواشناسی برای این مزرعه دریافت نشده است.</p>}
    <p className="myfarm-live-muted">منبع: MET Norway · پیش‌بینی مدل، نه اندازه‌گیری حسگر داخل مزرعه · به‌روزرسانی خودکار با فاصله حداقل ۳ ساعت</p>
   </article>
  </section>
  </details>
  <nav className="myfarm-map-tools" aria-label="دسترسی سریع از نقشه مزرعه">
   <button type="button" onClick={()=>onNavigate("weekly-plan")}><CalendarDays size={16}/><span><b>برنامه هفتگی</b><small>دستورهای تأییدشده و کارهای پیش‌رو</small></span></button>
   <button type="button" onClick={()=>onNavigate("productivity")}><Activity size={16}/><span><b>بهره‌وری مزرعه</b><small>شاخص‌ها و روند عملکرد ثبت‌شده</small></span></button>
   <button type="button" onClick={onOpenFarms}><Layers size={16}/><span><b>تکمیل پرونده و لایه‌ها</b><small>قطعات، کشت، آب و تجهیزات</small></span></button>
  </nav>

  </div>  <details className="myfarm-map-progress">
   <summary><span><b>وضعیت تکمیل پرونده مزرعه</b><small>بخش‌های ثبت‌شده روی بوم نقشه</small></span><strong>{n(completedMapStages)} از {n(farmMapStages.length)} مرحله</strong></summary>
   <div className="myfarm-map-progress-track"><span style={{width:(completedMapStages/farmMapStages.length*100)+"%"}}/></div>
   <div className="myfarm-map-stages">{farmMapStages.map((stage,index)=><div className={"myfarm-map-stage"+(stage.done?" is-complete":"")} key={stage.key}><span className="myfarm-map-stage-number">{stage.done?"✓":n(index+1)}</span><div><b>{stage.title}</b><small>{stage.done?stage.detail+" · "+n(stage.count)+" مورد":"در انتظار ثبت اطلاعات"}</small></div></div>)}</div>
  </details>

  <section className="myfarm-assets" aria-label="مدیریت تجهیزات و نقاط مهم مزرعه">
   <div className="myfarm-assets-head"><div><b>تجهیزات و نقاط مهم مزرعه</b><small>موقعیت‌ها تقریبی هستند؛ ثبت تک‌تک درختان در این مرحله لازم نیست.</small></div><button type="button" disabled={assetTableReady===false} onClick={()=>{setAssetFormOpen(true);setEditingAsset(null);setAssetPoint(null);setAssetName("");setAssetNotes("");setAssetFieldId("");setAssetType("other");setAssetError("");}}><Plus size={15}/> افزودن موقعیت</button></div>
   {assetTableReady===false?<p className="myfarm-assets-hint">زیرساخت ثبت موقعیت در انتظار انتشار و فعال‌سازی Migration است؛ هنوز هیچ مختصاتی ذخیره نمی‌شود.</p>:assetTableReady===null?<p className="myfarm-assets-hint">در حال بررسی موقعیت‌های ثبت‌شده…</p>:null}
   {assetError&&<p className="myfarm-assets-error" role="alert">{assetError}</p>}
   {assetFormOpen&&<div className="myfarm-asset-form">
    <div className="myfarm-asset-form-head"><b>{editingAsset?"ویرایش موقعیت":"ثبت موقعیت جدید"}</b><button type="button" onClick={resetAssetForm} aria-label="بستن"><X size={17}/></button></div>
    <label>نوع دارایی<select value={assetType} onChange={e=>setAssetType(e.target.value as FarmAssetType)}><option value="irrigation_valve">شیر آبیاری</option><option value="irrigation_pump">پمپ</option><option value="irrigation_line">خط آبیاری</option><option value="water_tank">مخزن آب</option><option value="canal">کانال</option><option value="drainage">زهکش</option><option value="building">ساختمان</option><option value="sensor">حسگر</option><option value="other">سایر</option></select></label>
    <label>نام یا شناسه<input value={assetName} onChange={e=>setAssetName(e.target.value)} placeholder="مثلاً پمپ اصلی یا مخزن آب" maxLength={120}/></label>
    <label>قطعه مربوط (اختیاری)<select value={assetFieldId} onChange={e=>setAssetFieldId(e.target.value)}><option value="">بدون تعیین قطعه</option>{farmFields.map(f=><option key={f.id} value={f.id}>{f.field_name}</option>)}</select></label>
    <div className="myfarm-asset-location"><b>موقعیت مکانی</b><span>{assetPoint?assetPoint.lat.toFixed(6)+", "+assetPoint.lng.toFixed(6)+(assetPoint.accuracy?" · دقت حدود "+n(assetPoint.accuracy)+" متر":" · نقطه انتخابی روی نقشه"):"هنوز نقطه‌ای انتخاب نشده"}</span><div><button type="button" onClick={()=>{setPlacingAsset(true);setAssetPoint(null);setAssetError("");}}><MapPin size={14}/> انتخاب روی نقشه</button><button type="button" onClick={captureGps} disabled={assetBusy}><LocateFixed size={14}/> دریافت GPS</button></div></div>
    <label>یادداشت (اختیاری)<textarea value={assetNotes} onChange={e=>setAssetNotes(e.target.value)} rows={2} maxLength={1000}/></label>
    <p className="myfarm-assets-hint">این نقطه برای نمایش تقریبی روی نقشه است؛ نیازی به تعیین مختصات دقیق یا اندازه‌گیری تخصصی نیست.</p>
    <div className="myfarm-asset-form-actions"><button type="button" onClick={resetAssetForm}>انصراف</button><button type="button" onClick={saveAsset} disabled={assetBusy||!assetPoint||!assetName.trim()}><Save size={14}/> تأیید و ذخیره</button></div>
   </div>}
   {assetTableReady&&assets.filter(a=>a.status==="active").length>0&&<div className="myfarm-asset-list">{assets.filter(a=>a.status==="active").map(a=><div key={a.id}><span className="myfarm-asset-dot"/><div><b>{a.asset_name}</b><small>{assetTypeFa(a.asset_type)} · موقعیت تقریبی ثبت‌شده توسط کشاورز</small></div><button type="button" onClick={()=>editAsset(a)} aria-label="ویرایش موقعیت"><Pencil size={14}/></button><button type="button" disabled={assetBusy} onClick={()=>retireAsset(a)} aria-label="غیرفعال‌کردن"><Trash2 size={14}/></button></div>)}</div>}
  </section>
  <div className="myfarm-switch"><button type="button" onClick={()=>shift(-1)} disabled={selected===0} aria-label="مزرعه قبلی"><ChevronRight/></button><div>{farms.map((f,i)=><button type="button" key={f.id} className={i===selected?"active":""} onClick={()=>setSelected(i)} aria-label={"نمایش "+f.farm_name}/>)}</div><button type="button" onClick={()=>shift(1)} disabled={selected>=farms.length-1} aria-label="مزرعه بعدی"><ChevronLeft/></button></div>
  <FarmerFarmAlbum farmId={farm.id} session={session}/>
  </article>}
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
     db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes").eq("farm_id",farmId).eq("status","active").limit(500),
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
  <div className="specialist-panel-head"><div><span className="eyebrow">بوم نقشه ایزومتریک</span><h2>{farm?.farm_name||(stage==="suggested"?"بازدید و مطالعه اولیه مزرعه":"مزرعه تحت نظارت")}</h2></div><span className="specialist-panel-icon"><MapPin size={18}/></span></div>
  {!farmId?<div className="specialist-map-canvas-empty"><div className="specialist-map-empty-mark"><MapPin size={30}/></div><strong>هنوز کشاورزی را انتخاب نکرده‌اید</strong><span>پس از انتخاب پرونده کشاورز، نقشه ایزومتریک و اطلاعات همان مزرعه در این بوم نمایش داده می‌شود.</span></div>:loading?<div className="specialist-chart-empty">در حال دریافت نقشه و لایه‌های ثبت‌شده مزرعه…</div>:error?<div className="notice warning" role="alert">{error}</div>:<>
   <div style={{position:"relative"}}>
   <IsoFarmMap fields={fields} crops={crops} irrigation={irrigation} recommendations={recommendations} aiRecommendations={aiRecommendations} assets={assets} ponds={ponds} routes={routes} routeDrawing={false} routeDraft={[]} onPlaceRoutePoint={()=>{}} pondDrawing={false} pondDraft={[]} onPlacePondPoint={()=>{}} selection={selection} onSelect={setSelection} placing={false} onPlacePoint={()=>{}}/>
    <FarmMapLayoutPreview farmId={farmId}/>
   </div>
   <p className="specialist-source-note">این نمای فقط‌خواندنی از همان مرز قطعات، کشت‌ها، دارایی‌های تأییدشده و اقدامات مجاز پرونده مزرعه استفاده می‌کند. ویرایش نقشه و ثبت موقعیت فقط از کارتابل کشاورز انجام می‌شود.</p>
  </>}
 </section>;
}
