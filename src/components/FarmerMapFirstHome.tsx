import {useEffect,useMemo,useRef,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {Activity,CalendarDays,ChevronLeft,ChevronRight,Layers,MapPin,Plus,Sprout,LocateFixed,Save,X,Pencil,Trash2} from "lucide-react";
import {supabase} from "../lib/supabase";
import GreenCreditRibbon from "./GreenCreditRibbon";
import FarmPondsManager from "./FarmPondsManager";
import GreenCreditRibbon from "./GreenCreditRibbon";

type Farm={id:string;farm_name:string;total_area:number|null;area_unit:string;water_structures?:unknown[]|null;irrigation_systems?:unknown[]|null;};
type Field={id:string;farm_id:string;field_name:string;area:number|null;area_unit:string;boundary:any};
type Recommendation={id:string;request_id:string;farm_id:string;title:string;instructions:string;priority:string;starts_on:string;due_on:string|null;status:string;farmer_note:string|null;field_id?:string|null};
type AIRecommendation={id:string;farm_id:string;field_id:string|null;title:string;recommendation_text:string;recommendation_type:string;confidence_level:string|null;risk_level:string;status:string;valid_until:string|null;requires_expert_review:boolean};
type CropCycle={id:string;farm_id:string;field_id:string|null;crop_label:string|null;variety_label:string|null;crop_role:string;tree_age_years:number|null;yield_quantity:number|null;yield_unit:string|null;yield_period:string|null;status:string};
 type WeatherRecord=Record<string,any>;
type IrrigationEvent={id:string;farm_id:string;field_id:string|null;irrigation_method:string;water_source:string|null;started_at:string;notes:string|null};
type FarmAssetType="tree"|"irrigation_valve"|"irrigation_pump"|"irrigation_line"|"water_tank"|"canal"|"drainage"|"building"|"sensor"|"other";
type FarmAsset={id:string;farm_id:string;field_id:string|null;asset_type:FarmAssetType;asset_name:string;location:any;location_source:string;position_accuracy_m:number|null;is_location_confirmed:boolean;status:string;notes:string|null;metadata?:Record<string,any>|null};
type InfrastructureTool="none"|"house"|"warehouse"|"livestock"|"road"|"pond";
type FarmPondFeature={id:string;farm_id:string;field_id:string|null;feature_type:"pond"|"reservoir";geometry:any;is_geometry_confirmed:boolean;status:string;width_m:number|null;length_m:number|null;depth_m:number|null;capacity_value:number|null;capacity_unit:string|null;attributes:Record<string,any>};
type FarmRouteFeature={id:string;geometry:any;attributes:Record<string,any>;status:string};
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
function IsoFarmMap({fields,crops,irrigation,recommendations,aiRecommendations,assets,ponds,pondDrawing,pondDraft,onPlacePondPoint,selection,onSelect,placing,onPlacePoint,infrastructureTool,onPlaceRoutePoint,routePoints,savedRoutes}:{fields:Field[];crops:CropCycle[];irrigation:IrrigationEvent[];recommendations:Recommendation[];aiRecommendations:AIRecommendation[];assets:FarmAsset[];ponds:FarmPondFeature[];pondDrawing:boolean;pondDraft:AssetPoint[];onPlacePondPoint:(p:AssetPoint)=>void;selection:MapSelection|null;onSelect:(s:MapSelection|null)=>void;placing:boolean;onPlacePoint:(p:AssetPoint)=>void;infrastructureTool:InfrastructureTool;onPlaceRoutePoint:(p:AssetPoint)=>void;routePoints:AssetPoint[];savedRoutes:FarmRouteFeature[]}){
 const allRings=fields.flatMap(f=>boundaryRings(f.boundary)),all=allRings.flat();const bounds=all.length?{minLat:Math.min(...all.map(p=>p[0])),maxLat:Math.max(...all.map(p=>p[0])),minLng:Math.min(...all.map(p=>p[1])),maxLng:Math.max(...all.map(p=>p[1]))}:null;
 const projected=fields.map(field=>{const rings=boundaryRings(field.boundary).map(r=>projectRing(r,bounds!));const first=rings[0]??[];const center=first.length?first.reduce((a,p)=>[a[0]+p[0]/first.length,a[1]+p[1]/first.length],[0,0] as [number,number]):null;return{field,rings,center};});
 const selectedField=selection?.fieldId??null;
 if(!bounds||!projected.some(x=>x.rings.length))return <div className="myfarm-iso-stage"><div className="myfarm-map-empty"><MapPin size={25}/><b>برای ساخت نمای اختصاصی، مرز تأییدشده قطعه لازم است</b><span>محدوده مزرعه را از بخش ثبت مزرعه روی نقشه مشخص کن.</span></div></div>;
 const assetPoints=assets.filter(a=>a.status==="active"&&(a.is_location_confirmed||a.metadata?.quick_map_asset===true)).map(a=>{let g=a.location;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}const coords=g?.coordinates; if(g?.type!=="Point"||!Array.isArray(coords)||coords.length<2)return null;const ring=projectRing([[Number(coords[1]),Number(coords[0])]],bounds)[0];return ring?{asset:a,x:ring[0],y:ring[1]}:null;}).filter(Boolean) as {asset:FarmAsset;x:number;y:number}[];
 return <div className="myfarm-iso-stage">
  <div className="myfarm-iso-caption"><span>نمای سه‌بعدی شماتیک بر اساس مرز واقعی قطعات</span><span>هر نشانگر را لمس کن</span></div>
  <svg className={"myfarm-iso-svg"+(placing?" is-placing":"")} viewBox="0 0 600 360" role="img" aria-label="نمای ایزومتریک قطعات ثبت‌شده مزرعه" onClick={e=>{if(!placing&&infrastructureTool==="none"&&!pondDrawing)return;const svg=e.currentTarget;const ctm=svg.getScreenCTM();if(!ctm)return;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(ctm.inverse());const a=(p.x-300)/215,b=(p.y-165)/108,x=(a+b)/2,y=(b-a)/2,meanLat=(bounds.minLat+bounds.maxLat)/2*Math.PI/180,cosLat=Math.max(Math.cos(meanLat),0.05),span=Math.max((bounds.maxLng-bounds.minLng)*cosLat,bounds.maxLat-bounds.minLat,0.00001);const lat=(bounds.minLat+bounds.maxLat)/2+y*span,lng=(bounds.minLng+bounds.maxLng)/2+x*span/cosLat;if(Number.isFinite(lat)&&Number.isFinite(lng)){const point={lat,lng,accuracy:null,source:"farmer_pin" as const};if(pondDrawing){onPlacePondPoint(point);return;}if(infrastructureTool==="road")onPlaceRoutePoint(point);else if(infrastructureTool!=="none")onPlacePoint(point);else onPlacePoint(point);}}}>
   <defs><linearGradient id="farmTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c6e4b8"/><stop offset="1" stopColor="#79b77d"/></linearGradient><linearGradient id="farmSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#57916a"/><stop offset="1" stopColor="#316b4d"/></linearGradient><pattern id="farmRows" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="skewY(-18)"><path d="M0 0H14" stroke="#ffffff" strokeOpacity=".22" strokeWidth="2"/></pattern></defs>
   <ellipse cx="300" cy="300" rx="250" ry="28" fill="#1f513a" opacity=".10"/>
   {projected.map(({field,rings,center})=>rings.map((ring,i)=>{const points=ring.map(p=>p.join(",")).join(" ");const side=ring.map(p=>p.join(",")).join(" ")+" "+ring.slice().reverse().map(([x,y])=>x+","+(y+20)).join(" ");return <g key={field.id+"-"+i} className={selectedField===field.id?"is-selected":""} onClick={()=>onSelect({kind:"field",id:field.id,title:field.field_name,detail:"قطعه ثبت‌شده · "+(field.area===null?"مساحت نامشخص":n(Number(field.area))+" "+(field.area_unit==="hectare"?"هکتار":field.area_unit)),fieldId:field.id})} role="button" tabIndex={0} aria-label={"انتخاب "+field.field_name}>
    <polygon points={side} fill="url(#farmSide)" stroke="#326d4c" strokeWidth="1.5"/><polygon points={points} fill="url(#farmTop)" stroke={selectedField===field.id?"#d99a36":"#2d7650"} strokeWidth={selectedField===field.id?4:2}/><polygon points={points} fill="url(#farmRows)" opacity=".8"/>{center&&<text x={center[0]} y={center[1]} textAnchor="middle" dominantBaseline="middle" className="myfarm-iso-field-label">{field.field_name}</text>}
   </g>;}))}
   {ponds.filter(p=>p.status!=="removed").map(pond=>{const rings=boundaryRings(pond.geometry);return rings.map((ring,i)=>{const points=projectRing(ring,bounds).map(p=>p.join(",")).join(" ");const active=pond.status==="active";return <polygon key={pond.id+"-"+i} points={points} fill={active?"#3d9bc0":"#9aa5a5"} fillOpacity={active?.32:.14} stroke={active?"#176f9b":"#788383"} strokeWidth={2.5} strokeDasharray={active?"":"6 4"} onClick={e=>{e.stopPropagation();onSelect({kind:"pond",id:pond.id,title:pond.attributes?.name||(pond.feature_type==="pond"?"استخر":"مخزن روباز"),detail:(pond.status==="active"?"فعال":"غیرفعال/از رده خارج")+" · "+(pond.attributes?.purpose||"کاربری ثبت‌نشده")+" · "+(pond.capacity_value!==null?"ظرفیت اعلامی "+pond.capacity_value+" "+(pond.capacity_unit==="m3"?"مترمکعب":pond.capacity_unit||""):"ظرفیت ثبت‌نشده"),fieldId:pond.field_id});}}/>;});})}
   {pondDraft.length>0&&<>{pondDraft.length>=3&&<polygon points={pondDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="#e49a24" fillOpacity=".16" stroke="#e49a24" strokeWidth="2"/>}<polyline points={pondDraft.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="none" stroke="#e49a24" strokeWidth="4" strokeDasharray="7 5"/>{pondDraft.map((p,i)=>{const q=projectRing([[p.lat,p.lng]],bounds)[0];return <circle key={"pond-draft-"+i} cx={q[0]} cy={q[1]} r="5" fill="#e49a24" stroke="#fff" strokeWidth="2"/>;})}</>}
   {assetPoints.map(({asset,x,y})=><g key={asset.id} className="myfarm-asset-marker" transform={"translate("+x+","+y+")"} onClick={e=>{e.stopPropagation();onSelect({kind:"field",id:asset.id,title:asset.asset_name,detail:"دارایی تأییدشده · "+assetTypeFa(asset.asset_type)+(asset.position_accuracy_m? " · دقت GPS حدود "+n(asset.position_accuracy_m)+" متر":""),fieldId:asset.field_id});}} role="button" tabIndex={0}><circle r={asset.metadata?.quick_map_asset?Math.round(12*(Number(asset.metadata?.icon_scale)||1)):12} fill="#fff" stroke="#2d7650" strokeWidth="2"/><text y="4" textAnchor="middle">{asset.metadata?.quick_map_asset?({house:"🏠",warehouse:"🏚️",livestock:"🐄"}[asset.metadata?.asset_subtype as string]||"📍"):asset.asset_type==="tree"?"🌳":asset.asset_type.startsWith("irrigation")?"⚙️":asset.asset_type==="water_tank"||asset.asset_type==="canal"?"💧":"📍"}</text></g>)}
   {savedRoutes.filter(r=>r.status==="active").map(r=>{let g=r.geometry;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}const line=g?.type==="LineString"?g.coordinates:[];if(!Array.isArray(line)||line.length<2)return null;const pts=line.map((xy:any)=>projectRing([[Number(xy[1]),Number(xy[0])]],bounds)[0].join(",")).join(" ");return <polyline key={r.id} points={pts} fill="none" stroke="#d68b20" strokeWidth="4" strokeDasharray="7 5" strokeLinecap="round"/>;})}
   {routePoints.length>0&&<polyline points={routePoints.map(p=>projectRing([[p.lat,p.lng]],bounds)[0].join(",")).join(" ")} fill="none" stroke="#e49a24" strokeWidth="5" strokeDasharray="8 5" strokeLinecap="round" strokeLinejoin="round"/>}
   {placing&&<g className="myfarm-place-hint"><rect x="175" y="315" width="250" height="28" rx="14" fill="#245b43"/><text x="300" y="333" textAnchor="middle" fill="#fff" fontSize="11">برای ثبت موقعیت، روی نقشه بزن</text></g>}
   {projected.map(({field,center})=>{if(!center)return null;const crop=crops.find(x=>x.field_id===field.id&&x.status==="active");const water=irrigation.find(x=>x.field_id===field.id);const rec=recommendations.find(x=>x.field_id===field.id),ai=aiRecommendations.find(x=>x.field_id===field.id);return <g key={"markers-"+field.id}>
    {crop&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]-24)+","+(center[1]-10)+")"} onClick={()=>onSelect({kind:"crop",id:crop.id,title:crop.crop_label||"کشت ثبت‌شده",detail:"رقم: "+(crop.variety_label||"ثبت نشده")+" · سن: "+(crop.tree_age_years===null?"ثبت نشده":n(crop.tree_age_years)+" سال"),fieldId:field.id})} role="button" tabIndex={0}><circle r="15" fill="#fff" stroke="#4c9363" strokeWidth="2"/><text y="5" textAnchor="middle">🌿</text></g>}
    {water&&<g className="myfarm-iso-marker" transform={"translate("+(center[0]+24)+","+(center[1]-10)+")"} onClick={()=>onSelect({kind:"water",id:water.id,title:"آبیاری ثبت‌شده",detail:"روش: "+water.irrigation_method+" · منبع: "+(water.water_source||"ثبت نشده")+" · "+new Date(water.started_at).toLocaleDateString("fa-IR"),fieldId:field.id})} role="button" tabIndex={0}><circle r="15" fill="#fff" stroke="#438bb4" strokeWidth="2"/><text y="5" textAnchor="middle">💧</text></g>}
    {(rec||ai)&&<g className="myfarm-iso-marker" transform={"translate("+center[0]+","+(center[1]-48)+")"} onClick={()=>{const item=rec?{kind:"task" as const,id:rec.id,title:rec.title,detail:rec.instructions,fieldId:field.id}:{kind:"task" as const,id:ai!.id,title:ai!.title,detail:ai!.recommendation_text,fieldId:field.id};onSelect(item);}} role="button" tabIndex={0}><circle r="16" fill="#fff" stroke="#d49a42" strokeWidth="2"/><text y="5" textAnchor="middle">!</text></g>}
   </g>;})}
  </svg>
  {selection&&<div className="myfarm-map-selection"><div><b>{selection.title}</b><p>{selection.detail}</p></div><button type="button" onClick={()=>onSelect(null)}>بستن</button></div>}
  <div className="myfarm-map-legend"><span><i className="crop"/> کشت ثبت‌شده</span><span><i className="water"/> رویداد آبیاری</span><span><i className="task"/> توصیه و اقدام</span><span><i className="asset"/> موقعیت تأییدشده دارایی</span></div>
 </div>;
}

function SatelliteFarmMap({fields,assets,ponds,pondDrawing,pondDraft,onPlacePondPoint,selection,onSelect,mode,infrastructureTool,onPlacePoint,onPlaceRoutePoint,routePoints,savedRoutes}:{fields:Field[];assets:FarmAsset[];ponds:FarmPondFeature[];pondDrawing:boolean;pondDraft:AssetPoint[];onPlacePondPoint:(p:AssetPoint)=>void;selection:MapSelection|null;onSelect:(s:MapSelection|null)=>void;mode:"satellite"|"hybrid";infrastructureTool:InfrastructureTool;onPlacePoint:(p:AssetPoint)=>void;onPlaceRoutePoint:(p:AssetPoint)=>void;routePoints:AssetPoint[];savedRoutes:FarmRouteFeature[]}){
 const host=useRef<HTMLDivElement>(null),draftLayerRef=useRef<any>(null);
 const handlersRef=useRef({onSelect,onPlacePoint,onPlaceRoutePoint,onPlacePondPoint});handlersRef.current={onSelect,onPlacePoint,onPlaceRoutePoint,onPlacePondPoint};
 const[ready,setReady]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let cancelled=false,map:any=null,retryTimer:number|undefined;
  const setup=()=>{
   if(cancelled||!host.current||!window.L)return false;
   const L=window.L;
   try{
    const rings=fields.map(field=>({field,rings:boundaryRings(field.boundary)})).flatMap(x=>x.rings.map(ring=>({field:x.field,ring})));
    const coords=rings.flatMap(x=>x.ring);
    if(!coords.length){setError("برای نمایش موقعیت ماهواره‌ای، ابتدا مرز تأییدشده مزرعه لازم است.");return true;}
    map=L.map(host.current,{zoomControl:false,preferCanvas:true,scrollWheelZoom:false});
    const layer=L.layerGroup().addTo(map);const draftLayer=L.layerGroup().addTo(map);draftLayerRef.current=draftLayer;
    const imagery=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{
     maxZoom:19,
     attribution:"Tiles © Esri — Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
    }).addTo(map);
    imagery.on("tileerror",()=>{if(!cancelled)setError("تصاویر ماهواره‌ای در دسترس نیستند؛ اتصال یا سرویس نقشه را بررسی کنید.");});
    rings.forEach(({field,ring})=>{
     const polygon=L.polygon(ring,{color:selection?.id===field.id?"#f0b34d":"#e8f3e8",weight:3,fillColor:"#78b77a",fillOpacity:0.08});
     polygon.addTo(layer);
     polygon.on("click",()=>handlersRef.current.onSelect({kind:"field",id:field.id,title:field.field_name,detail:"قطعه ثبت‌شده · "+(field.area===null?"مساحت نامشخص":n(Number(field.area))+" "+(field.area_unit==="hectare"?"هکتار":field.area_unit)),fieldId:field.id}));
    });
    {
     assets.filter(a=>a.status==="active"&&(a.metadata?.quick_map_asset===true||(mode==="hybrid"&&a.is_location_confirmed))).forEach(asset=>{
      let g=asset.location;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}
      const xy=g?.type==="Point"?g.coordinates:null;
      if(!Array.isArray(xy)||xy.length<2||!Number.isFinite(Number(xy[0]))||!Number.isFinite(Number(xy[1])))return;
      const quick=asset.metadata?.quick_map_asset===true;const glyph=quick?({house:"🏠",warehouse:"🏚️",livestock:"🐄"}[asset.metadata?.asset_subtype as string]||"📍"):asset.asset_type==="tree"?"🌳":"📍";const size=quick?Math.round(28*(Number(asset.metadata?.icon_scale)||1)):14;const marker=quick?L.marker([Number(xy[1]),Number(xy[0])],{icon:L.divIcon({className:"sarina-quick-map-icon",html:'<span style="width:'+size+'px;height:'+size+'px;font-size:'+Math.round(size*.72)+'px">'+glyph+'</span>',iconSize:[size,size],iconAnchor:[size/2,size/2]})}).addTo(layer):L.circleMarker([Number(xy[1]),Number(xy[0])],{radius:7,color:"#fff",weight:2,fillColor:asset.asset_type==="tree"?"#27834e":"#347eae",fillOpacity:1}).addTo(layer);
      marker.bindTooltip(asset.asset_name);
      marker.on("click",()=>handlersRef.current.onSelect({kind:"field",id:asset.id,title:asset.asset_name,detail:(quick?"موقعیت تقریبی · ":"دارایی تأییدشده · ")+assetTypeFa(asset.asset_type),fieldId:asset.field_id}));
     });
    }
    ponds.filter(p=>p.status!=="removed").forEach(pond=>{let g=pond.geometry;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}if(!g?.type)return;const layerPond=L.geoJSON(g,{style:{color:pond.status==="active"?"#176f9b":"#788383",weight:3,fillColor:pond.status==="active"?"#3d9bc0":"#9aa5a5",fillOpacity:pond.status==="active"?.30:.14,dashArray:pond.status==="active"?"":"6 4"}}).addTo(layer);layerPond.on("click",()=>handlersRef.current.onSelect({kind:"pond",id:pond.id,title:pond.attributes?.name||(pond.feature_type==="pond"?"استخر":"مخزن روباز"),detail:(pond.status==="active"?"فعال":"غیرفعال/از رده خارج")+" · "+(pond.attributes?.purpose||"کاربری ثبت‌نشده"),fieldId:pond.field_id}));});
    map.on("click",(e:any)=>{const point={lat:e.latlng.lat,lng:e.latlng.lng,accuracy:null,source:"farmer_pin" as const};if(pondDrawing){handlersRef.current.onPlacePondPoint(point);return;}if(infrastructureTool==="none")return;if(infrastructureTool==="road")handlersRef.current.onPlaceRoutePoint(point);else if(infrastructureTool!=="pond")handlersRef.current.onPlacePoint(point);});
    savedRoutes.filter(r=>r.status==="active").forEach(r=>{let g=r.geometry;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}if(g?.type==="LineString"&&Array.isArray(g.coordinates))L.geoJSON(g,{style:{color:"#d68b20",weight:4,dashArray:"7 5"}}).addTo(layer);});
    if(routePoints.length>1)L.polyline(routePoints.map(p=>[p.lat,p.lng]),{color:"#e49a24",weight:5,dashArray:"8 5",lineCap:"round"}).addTo(layer);
    map.fitBounds(L.latLngBounds(coords),{padding:[24,24],maxZoom:18});
    setReady(true);setError("");
   }catch(e){setError(e instanceof Error?e.message:"بارگذاری نقشه ماهواره‌ای انجام نشد.");}
   return true;
  };
  if(!setup()){
   let attempts=0;
   const retry=()=>{if(cancelled)return;if(setup())return;if(++attempts<30)retryTimer=window.setTimeout(retry,150);else setError("کتابخانه نقشه بارگذاری نشد.");};
   retryTimer=window.setTimeout(retry,100);
  }
  return()=>{cancelled=true;if(retryTimer)window.clearTimeout(retryTimer);if(map)map.remove();draftLayerRef.current=null;};
 },[fields,assets,ponds,pondDrawing,mode,infrastructureTool,routePoints,savedRoutes]);
 useEffect(()=>{const L=window.L,layer=draftLayerRef.current;if(!L||!layer)return;layer.clearLayers();if(!pondDraft.length)return;const points=pondDraft.map(p=>[p.lat,p.lng]);L.polyline(points,{color:"#e49a24",weight:4,dashArray:"7 5"}).addTo(layer);pondDraft.forEach(p=>L.circleMarker([p.lat,p.lng],{radius:5,color:"#fff",weight:2,fillColor:"#e49a24",fillOpacity:1}).addTo(layer));if(pondDraft.length>=3)L.polygon(points,{color:"#e49a24",weight:2,fillColor:"#e49a24",fillOpacity:.16}).addTo(layer);},[pondDraft]);
 return <div className="myfarm-satellite-stage">
  <div ref={host} className="myfarm-satellite-map" aria-label={mode==="hybrid"?"نمای ترکیبی ماهواره‌ای مزرعه":"نمای ماهواره‌ای مزرعه"}/>
  {!ready&&!error&&<div className="myfarm-satellite-state">در حال بارگذاری تصاویر ماهواره‌ای…</div>}
  {error&&<div className="myfarm-satellite-state">{error}</div>}
  <div className="myfarm-satellite-caption">{mode==="hybrid"?"مرز قطعات و موقعیت دارایی‌های تأییدشده":"مرز قطعات تأییدشده روی تصویر ماهواره‌ای"}</div>
  {selection&&<div className="myfarm-map-selection"><div><b>{selection.title}</b><p>{selection.detail}</p></div><button type="button" onClick={()=>onSelect(null)}>بستن</button></div>}
 </div>;
}

export default function FarmerMapFirstHome({session,onOpenFarms,onNavigate}:{session:Session;onOpenFarms:()=>void;onNavigate:(page:"weekly-plan"|"productivity")=>void}){
 const[farms,setFarms]=useState<Farm[]>([]),[fields,setFields]=useState<Field[]>([]),[recommendations,setRecommendations]=useState<Recommendation[]>([]),[aiRecommendations,setAiRecommendations]=useState<AIRecommendation[]>([]),[crops,setCrops]=useState<CropCycle[]>([]),[irrigation,setIrrigation]=useState<IrrigationEvent[]>([]),[weatherRecords,setWeatherRecords]=useState<WeatherRecord[]>([]);
 const[loading,setLoading]=useState(true),[error,setError]=useState(""),[selected,setSelected]=useState(0),[mapSelection,setMapSelection]=useState<MapSelection|null>(null),[weatherLoading,setWeatherLoading]=useState(false),[weatherError,setWeatherError]=useState("");
 const[mapView,setMapView]=useState<"isometric"|"satellite"|"hybrid">("isometric");
 const[pondFeatures,setPondFeatures]=useState<FarmPondFeature[]>([]),[pondDrawing,setPondDrawing]=useState(false),[pondDraft,setPondDraft]=useState<AssetPoint[]>([]);
 const[infrastructureTool,setInfrastructureTool]=useState<InfrastructureTool>("none"),[quickIconScale,setQuickIconScale]=useState(1),[quickRoutePoints,setQuickRoutePoints]=useState<AssetPoint[]>([]),[quickSavedRoutes,setQuickSavedRoutes]=useState<FarmRouteFeature[]>([]),[quickMapBusy,setQuickMapBusy]=useState(false);
 const[assets,setAssets]=useState<FarmAsset[]>([]),[assetTableReady,setAssetTableReady]=useState<boolean|null>(null),[assetBusy,setAssetBusy]=useState(false),[assetError,setAssetError]=useState(""),[assetFormOpen,setAssetFormOpen]=useState(false),[placingAsset,setPlacingAsset]=useState(false),[assetType,setAssetType]=useState<FarmAssetType>("tree"),[assetName,setAssetName]=useState(""),[assetFieldId,setAssetFieldId]=useState(""),[assetNotes,setAssetNotes]=useState(""),[assetPoint,setAssetPoint]=useState<AssetPoint|null>(null),[editingAsset,setEditingAsset]=useState<string|null>(null);
 const touchStart=useRef<number|null>(null);
 useEffect(()=>{let active=true;async function load(){if(!db){setLoading(false);return;}setLoading(true);setError("");try{
  const fr=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems").order("created_at",{ascending:false}).limit(50);if(fr.error)throw fr.error;const rows=(fr.data??[]) as Farm[];if(!active)return;setFarms(rows);
  if(!rows.length){setFields([]);setRecommendations([]);setAiRecommendations([]);setCrops([]);setIrrigation([]);setWeatherRecords([]);return;}
  const ids=rows.map(x=>x.id);
  const [fieldResult,recResult,aiResult,cropResult,waterResult,weatherResult]=await Promise.all([
   db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary").in("farm_id",ids).limit(500),
   db.from("expert_recommendation_actions").select("id,request_id,farm_id,title,instructions,priority,starts_on,due_on,status,farmer_note").in("farm_id",ids).in("status",["approved","in_progress","completed","needs_review"]).limit(200),
   db.from("farm_recommendations").select("id,farm_id,field_id,title,recommendation_text,recommendation_type,confidence_level,risk_level,status,valid_until,requires_expert_review").in("farm_id",ids).eq("requires_expert_review",false).in("status",["suggested","accepted","in_progress"]).limit(200),
   db.from("crop_cycles").select("id,farm_id,field_id,crop_label,variety_label,crop_role,tree_age_years,yield_quantity,yield_unit,yield_period,status").in("farm_id",ids).in("status",["active","planned"]).limit(300),
   db.from("irrigation_events").select("id,farm_id,field_id,irrigation_method,water_source,started_at,notes").in("farm_id",ids).order("started_at",{ascending:false}).limit(200),
   db.from("weather_records").select("*").in("farm_id",ids).order("observed_at",{ascending:false}).limit(100)
  ]);
  if(fieldResult.error)throw fieldResult.error;if(recResult.error)throw recResult.error;
  const recs=(recResult.data??[]) as Recommendation[],reqIds=[...new Set(recs.map(x=>x.request_id))];
  let fieldByRequest:Record<string,string|null>={};if(reqIds.length){const req=await db.from("expert_requests").select("id,field_id").in("id",reqIds);if(!req.error)for(const row of req.data??[])fieldByRequest[row.id]=row.field_id??null;}
  const mapped=recs.map(x=>({...x,field_id:fieldByRequest[x.request_id]??null}));
  if(!active)return;setFields((fieldResult.data??[]) as Field[]);setRecommendations(mapped);setAiRecommendations(aiResult.error?[]:(aiResult.data??[]) as AIRecommendation[]);setCrops(cropResult.error?[]:(cropResult.data??[]) as CropCycle[]);setIrrigation(waterResult.error?[]:(waterResult.data??[]) as IrrigationEvent[]);setWeatherRecords(weatherResult.error?[]:(weatherResult.data??[]) as WeatherRecord[]);

 }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت اطلاعات مزرعه انجام نشد.");}finally{if(active)setLoading(false);}}
 void load();return()=>{active=false;};
 },[session.user.id]);
 const farm=farms[selected]??null;
 useEffect(()=>{let active=true;async function loadAssets(){if(!farm?.id)return;setAssets([]);setQuickSavedRoutes([]);setAssetTableReady(null);setAssetError("");const routes=await db.from("farm_map_features").select("id,geometry,attributes,status").eq("farm_id",farm.id).eq("feature_type","farm_route").eq("status","active").limit(200);if(!active)return;setPondFeatures([]);setQuickSavedRoutes(routes.error?[]:(routes.data??[]) as FarmRouteFeature[]);const r=await db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes,metadata").eq("farm_id",farm.id).order("created_at",{ascending:false}).limit(500);if(!active)return;if(r.error){setAssetTableReady(false);setAssets([]);if(!/does not exist|schema cache|relation/i.test(r.error.message||""))setAssetError("دریافت موقعیت دارایی‌ها با خطا روبه‌رو شد.");return;}setAssetTableReady(true);setAssets((r.data??[]) as FarmAsset[]);}void loadAssets();return()=>{active=false;};},[farm?.id]);
 const placeQuickAsset=async(p:AssetPoint)=>{if(!farm?.id||!["house","warehouse","livestock"].includes(infrastructureTool))return;setQuickMapBusy(true);setAssetError("");const subtype=infrastructureTool;const labels:Record<string,string>={house:"خانه",warehouse:"انبار",livestock:"دامداری"};const r=await db.from("farm_assets").insert({farm_id:farm.id,asset_type:"other",asset_name:labels[subtype],location:{type:"Point",coordinates:[p.lng,p.lat]},location_source:"farmer_pin",position_accuracy_m:null,is_location_confirmed:false,status:"active",metadata:{quick_map_asset:true,asset_subtype:subtype,icon_scale:quickIconScale,location_precision:"approximate",registration_phase:1},created_by_auth_user_id:session.user.id}).select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes,metadata").single();if(r.error)setAssetError("ثبت موقعیت تقریبی انجام نشد: "+r.error.message);else{setAssets(v=>[r.data,...v]);setInfrastructureTool("none");}setQuickMapBusy(false);};
 const selectedQuickAsset=assets.find(a=>a.id===mapSelection?.id&&a.metadata?.quick_map_asset===true)||null;
 const saveQuickIconScale=async()=>{if(!farm?.id||!selectedQuickAsset)return;setQuickMapBusy(true);const metadata={...(selectedQuickAsset.metadata||{}),icon_scale:quickIconScale};const r=await db.from("farm_assets").update({metadata}).eq("id",selectedQuickAsset.id).eq("farm_id",farm.id);if(r.error)setAssetError("تغییر اندازه آیکون ذخیره نشد: "+r.error.message);else setAssets(v=>v.map(a=>a.id===selectedQuickAsset.id?{...a,metadata}:a));setQuickMapBusy(false);};
 const placeQuickRoutePoint=(p:AssetPoint)=>setQuickRoutePoints(v=>[...v,p]);
 const startPondDrawing=()=>{setInfrastructureTool("pond");setQuickRoutePoints([]);setPondDraft([]);setPondDrawing(true);setMapSelection(null);};
 const placePondPoint=(p:AssetPoint)=>{if(pondDrawing)setPondDraft(v=>[...v,p]);};
 const finishPondDrawing=()=>{setPondDrawing(false);setInfrastructureTool("none");};
 const cancelPondDrawing=()=>{setPondDrawing(false);setPondDraft([]);setInfrastructureTool("none");};
 const saveQuickRoute=async()=>{if(!farm?.id||quickRoutePoints.length<2)return;setQuickMapBusy(true);const geometry={type:"LineString",coordinates:quickRoutePoints.map(p=>[p.lng,p.lat])};const r=await db.from("farm_map_features").insert({farm_id:farm.id,feature_type:"farm_route",geometry,geometry_source:"farmer_drawn",is_geometry_confirmed:false,status:"active",attributes:{name:"مسیر دسترسی",route_type:"access_road",location_precision:"approximate",registration_phase:1},created_by_auth_user_id:session.user.id});if(r.error)setAssetError("ذخیره مسیر دسترسی انجام نشد: "+r.error.message);else{const refresh=await db.from("farm_map_features").select("id,geometry,attributes,status").eq("farm_id",farm.id).eq("feature_type","farm_route").eq("status","active").limit(200);if(!refresh.error)setQuickSavedRoutes((refresh.data??[]) as FarmRouteFeature[]);setQuickRoutePoints([]);setInfrastructureTool("none");}setQuickMapBusy(false);};
 const weatherField=(row:WeatherRecord,keys:string[])=>{for(const key of keys){const value=row?.[key];if(value!==null&&value!==undefined&&value!=="")return value;}return null;};
 const weatherDate=(row:WeatherRecord)=>{const value=weatherField(row,["forecast_date","observed_at","recorded_at","date","created_at"]);return value?new Date(value).toLocaleDateString("fa-IR"):"تاریخ نامشخص";};
 const currentWeather=farmWeatherRecords.find((row:any)=>row.raw_payload?.provider_data_kind==="current_model_estimate");
 const dailyWeather=farmWeatherRecords.filter((row:any)=>row.raw_payload?.provider_data_kind==="daily_forecast").sort((a:any,b:any)=>String(a.raw_payload?.date||"").localeCompare(String(b.raw_payload?.date||"")));
 useEffect(()=>{let active=true;if(!farm?.id||!db){setWeatherLoading(false);return;}setWeatherLoading(true);setWeatherError("");(async()=>{try{const result=await db.functions.invoke("farm-weather-context",{body:{farm_id:farm.id}});if(result.error)throw result.error;if(result.data?.ok===false)throw new Error(result.data.code||"WEATHER_CONTEXT_FAILED");const rows=await db.from("weather_records").select("*").eq("farm_id",farm.id).eq("data_kind","forecast").order("created_at",{ascending:false}).limit(20);if(rows.error)throw rows.error;if(active)setWeatherRecords((current:any[])=>[...current.filter(row=>row.farm_id!==farm.id),...(rows.data??[])]);}catch(e){if(active)setWeatherError(e instanceof Error?e.message:"دریافت پیش‌بینی هواشناسی انجام نشد.");}finally{if(active)setWeatherLoading(false);}})();return()=>{active=false;};},[farm?.id,session.user.id]);
 useEffect(()=>{let active=true;async function loadAssets(){if(!farm?.id)return;setAssets([]);setAssetTableReady(null);setAssetError("");const r=await db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes").eq("farm_id",farm.id).order("created_at",{ascending:false}).limit(500);if(!active)return;if(r.error){setAssetTableReady(false);setAssets([]);if(!/does not exist|schema cache|relation/i.test(r.error.message||""))setAssetError("دریافت موقعیت دارایی‌ها با خطا روبه‌رو شد.");return;}setAssetTableReady(true);setAssets((r.data??[]) as FarmAsset[]);}void loadAssets();return()=>{active=false;};},[farm?.id]);
 const captureGps=()=>{if(!navigator.geolocation){setAssetError("امکان دریافت موقعیت GPS در این دستگاه وجود ندارد.");return;}setAssetBusy(true);setAssetError("");navigator.geolocation.getCurrentPosition(pos=>{setAssetPoint({lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,source:"device_gps"});setPlacingAsset(false);setAssetBusy(false);},err=>{setAssetError(err.code===1?"اجازه دسترسی به موقعیت مکانی داده نشد.":"دریافت GPS انجام نشد؛ می‌توانی نقطه را دستی روی نقشه انتخاب کنی.");setAssetBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});};
 const resetAssetForm=()=>{setAssetFormOpen(false);setPlacingAsset(false);setAssetPoint(null);setEditingAsset(null);setAssetName("");setAssetNotes("");setAssetFieldId("");setAssetType("tree");setAssetError("");};
 const saveAsset=async()=>{if(!farm?.id||!assetPoint||!assetName.trim())return;setAssetBusy(true);setAssetError("");const payload={farm_id:farm.id,field_id:assetFieldId||null,asset_type:assetType,asset_name:assetName.trim(),location:{type:"Point",coordinates:[assetPoint.lng,assetPoint.lat]},location_source:assetPoint.source,position_accuracy_m:assetPoint.accuracy,is_location_confirmed:true,location_confirmed_at:new Date().toISOString(),status:"active",notes:assetNotes.trim()||null,created_by_auth_user_id:session.user.id};const q=editingAsset?db.from("farm_assets").update(payload).eq("id",editingAsset).eq("farm_id",farm.id):db.from("farm_assets").insert(payload);const r=await q.select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes").single();if(r.error){setAssetError("ثبت موقعیت انجام نشد: "+r.error.message);setAssetBusy(false);return;}setAssets(v=>editingAsset?v.map(a=>a.id===editingAsset?r.data:a):[r.data,...v]);setAssetBusy(false);resetAssetForm();};
 const editAsset=(a:FarmAsset)=>{let g=a.location;try{if(typeof g==="string")g=JSON.parse(g);}catch{g=null;}if(g?.type==="Point"&&Array.isArray(g.coordinates)){setAssetPoint({lat:Number(g.coordinates[1]),lng:Number(g.coordinates[0]),accuracy:a.position_accuracy_m,source:a.location_source==="device_gps"?"device_gps":"farmer_pin"});}setEditingAsset(a.id);setAssetType(a.asset_type);setAssetName(a.asset_name);setAssetFieldId(a.field_id||"");setAssetNotes(a.notes||"");setAssetFormOpen(true);setPlacingAsset(false);};
 const retireAsset=async(a:FarmAsset)=>{if(!farm?.id)return;setAssetBusy(true);const r=await db.from("farm_assets").update({status:"retired"}).eq("id",a.id).eq("farm_id",farm.id);if(r.error)setAssetError("غیرفعال‌سازی انجام نشد: "+r.error.message);else setAssets(v=>v.map(x=>x.id===a.id?{...x,status:"retired"}:x));setAssetBusy(false);};
 useEffect(()=>{setMapSelection(null);setExpandedRecommendation(null);setPondDrawing(false);setPondDraft([]);setInfrastructureTool("none");resetAssetForm();},[selected]);
  {key:"crop",title:"محصول و کشت",detail:"نوع کشت ثبت‌شده",done:farmCrops.length>0,count:farmCrops.length},
  {key:"water",title:"آب و آبیاری",detail:"ساختار آب یا رویداد آبیاری ثبت‌شده",done:farmIrrigation.length>0||waterStructureCount>0||irrigationSystemCount>0,count:farmIrrigation.length+waterStructureCount+irrigationSystemCount},
  {key:"assets",title:"درختان و تجهیزات",detail:"موقعیت‌های تأییدشده روی نقشه",done:assets.some(a=>a.status==="active"&&a.is_location_confirmed),count:assets.filter(a=>a.status==="active"&&a.is_location_confirmed).length},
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
  </div>:<article className="myfarm-card" onTouchStart={e=>{if(!(e.target as HTMLElement).closest(".myfarm-map-wrap,.myfarm-iso-stage,.myfarm-satellite-stage,.myfarm-assets"))touchStart.current=e.touches[0]?.clientX??null;}} onTouchEnd={e=>{if(touchStart.current===null)return;const delta=e.changedTouches[0]?.clientX-touchStart.current;touchStart.current=null;if(Math.abs(delta)>65)shift(delta<0?1:-1);}}>
  <div className="myfarm-card-top"><div><b>{farm.farm_name}</b><span>{farm.total_area===null?"مساحت ثبت نشده":n(Number(farm.total_area))+" "+(farm.area_unit==="hectare"?"هکتار":farm.area_unit)}</span></div><button type="button" onClick={onOpenFarms}>ویرایش اطلاعات مزرعه</button></div>
  <div className="myfarm-map-view-toolbar" role="group" aria-label="حالت نمایش نقشه"><button type="button" className={mapView==="isometric"?"active":""} aria-pressed={mapView==="isometric"} onClick={()=>setMapView("isometric")}>نمای سه‌بعدی</button><button type="button" className={mapView==="satellite"?"active":""} aria-pressed={mapView==="satellite"} onClick={()=>setMapView("satellite")}>ماهواره‌ای</button><button type="button" className={mapView==="hybrid"?"active":""} aria-pressed={mapView==="hybrid"} onClick={()=>setMapView("hybrid")}>ترکیبی</button></div><div className="myfarm-infrastructure-toolbar" role="group" aria-label="ابزارهای زیرساخت روی نقشه"><span>ثبت سریع:</span><button type="button" className={infrastructureTool==="house"?"active":""} onClick={()=>{setInfrastructureTool("house");setPondDrawing(false);setQuickRoutePoints([]);}}>🏠 خانه</button><button type="button" className={infrastructureTool==="warehouse"?"active":""} onClick={()=>{setInfrastructureTool("warehouse");setPondDrawing(false);setQuickRoutePoints([]);}}>🏚️ انبار</button><button type="button" className={infrastructureTool==="livestock"?"active":""} onClick={()=>{setInfrastructureTool("livestock");setPondDrawing(false);setQuickRoutePoints([]);}}>🐄 دامداری</button><button type="button" className={infrastructureTool==="road"?"active":""} onClick={()=>{setInfrastructureTool("road");setPondDrawing(false);setQuickRoutePoints([]);}}>🛣️ جاده</button><button type="button" className={infrastructureTool==="pond"?"active":""} onClick={startPondDrawing}>💧 استخر</button><button type="button" onClick={()=>{setInfrastructureTool("none");setPondDrawing(false);setPondDraft([]);setQuickRoutePoints([]);}}>لغو</button></div>{["house","warehouse","livestock"].includes(infrastructureTool)&&<label className="myfarm-quick-scale">اندازه آیکون جدید <input type="range" min=".7" max="1.6" step=".1" value={quickIconScale} onChange={e=>setQuickIconScale(Number(e.target.value))}/><b>{Math.round(quickIconScale*100)}٪</b></label>}{selectedQuickAsset&&<div className="myfarm-quick-actions"><span>تغییر اندازه: {selectedQuickAsset.asset_name}</span><input aria-label="اندازه آیکون انتخاب‌شده" type="range" min=".7" max="1.6" step=".1" value={quickIconScale} onChange={e=>setQuickIconScale(Number(e.target.value))}/><button type="button" disabled={quickMapBusy} onClick={saveQuickIconScale}>ذخیره اندازه</button></div>}{infrastructureTool==="road"&&<div className="myfarm-quick-actions"><span>{quickRoutePoints.length.toLocaleString("fa-IR")} نقطه مسیر</span><button type="button" onClick={()=>setQuickRoutePoints([])}>پاک‌کردن</button><button type="button" disabled={quickMapBusy||quickRoutePoints.length<2} onClick={saveQuickRoute}>ذخیره مسیر</button></div>}{mapView==="isometric"?<IsoFarmMap fields={farmFields} crops={farmCrops} irrigation={farmIrrigation} recommendations={farmRecommendations} aiRecommendations={farmAIRecommendations} assets={assets} ponds={pondFeatures} pondDrawing={pondDrawing} pondDraft={pondDraft} onPlacePondPoint={placePondPoint} selection={mapSelection} onSelect={setMapSelection} placing={placingAsset||infrastructureTool!=="none"} onPlacePoint={p=>{if(infrastructureTool!=="none"){void placeQuickAsset(p);return;}const containing=findContainingField(farmFields,p.lat,p.lng);if(!containing){setAssetError("لطفاً نقطه را داخل محدوده یکی از قطعات ثبت‌شده انتخاب کن.");return;}if(assetFieldId&&assetFieldId!==containing.id){setAssetError("نقطه انتخاب‌شده داخل قطعه انتخابی نیست؛ قطعه را اصلاح کن یا نقطه دیگری بزن.");return;}setAssetPoint(p);if(!assetFieldId)setAssetFieldId(containing.id);setPlacingAsset(false);setAssetError("");}} infrastructureTool={infrastructureTool} onPlaceRoutePoint={placeQuickRoutePoint} routePoints={quickRoutePoints} savedRoutes={quickSavedRoutes}/>:<SatelliteFarmMap key={farm.id+mapView} fields={farmFields} assets={assets} ponds={pondFeatures} pondDrawing={pondDrawing} pondDraft={pondDraft} onPlacePondPoint={placePondPoint} selection={mapSelection} onSelect={setMapSelection} mode={mapView} infrastructureTool={infrastructureTool} onPlacePoint={placeQuickAsset} onPlaceRoutePoint={placeQuickRoutePoint} routePoints={quickRoutePoints} savedRoutes={quickSavedRoutes}/>}
  <FarmPondsManager farmId={farm.id} fields={farmFields} userId={session.user.id} itemsChanged={setPondFeatures} drawing={pondDrawing} draftVertices={pondDraft} onStartDrawing={startPondDrawing} onUndoPoint={()=>setPondDraft(v=>v.slice(0,-1))} onFinishDrawing={finishPondDrawing} onCancelDrawing={cancelPondDrawing} onClearDraft={()=>setPondDraft([])}/>
  
  <IsoFarmMap fields={farmFields} crops={farmCrops} irrigation={farmIrrigation} recommendations={farmRecommendations} aiRecommendations={farmAIRecommendations} assets={assets} selection={mapSelection} onSelect={setMapSelection} placing={placingAsset} onPlacePoint={p=>{const containing=findContainingField(farmFields,p.lat,p.lng);if(!containing){setAssetError("لطفاً نقطه را داخل محدوده یکی از قطعات ثبت‌شده انتخاب کن.");return;}if(assetFieldId&&assetFieldId!==containing.id){setAssetError("نقطه انتخاب‌شده داخل قطعه انتخابی نیست؛ قطعه را اصلاح کن یا نقطه دیگری بزن.");return;}setAssetPoint(p);if(!assetFieldId)setAssetFieldId(containing.id);setPlacingAsset(false);setAssetError("");}}/>
  <section className="myfarm-live-panels" aria-label="خلاصه وضعیت مزرعه">
   <article className="myfarm-live-panel"><div className="myfarm-live-panel-title"><Activity size={17}/><b>بهره‌وری و عملکرد ثبت‌شده</b></div>
    <div className="myfarm-live-metrics"><div><small>مساحت مزرعه</small><strong>{farm.total_area===null?"ثبت نشده":n(Number(farm.total_area))+" "+(farm.area_unit==="hectare"?"هکتار":farm.area_unit)}</strong></div><div><small>تعداد قطعات</small><strong>{n(farmFields.length)}</strong></div><div><small>نوع کشت فعال</small><strong>{n(farmCrops.filter(x=>x.status==="active").length)}</strong></div></div>
    {farmCrops.length?farmCrops.map(c=><div className="myfarm-live-line" key={c.id}><span>{c.crop_label||"کشت ثبت‌شده"}{c.variety_label?" · "+c.variety_label:""}</span><b>{c.yield_quantity===null||c.yield_quantity===undefined?"باردهی ثبت نشده":n(Number(c.yield_quantity))+" "+(c.yield_unit||"واحد ثبت‌شده")+(c.yield_period?" / "+c.yield_period:"")}</b></div>):<p className="myfarm-live-muted">اطلاعات محصول در پرونده هنوز ثبت نشده است.</p>}
    <p className="myfarm-live-muted">امتیاز بهره‌وری فقط پس از تکمیل داده‌های عملکرد، نهاده و آب محاسبه می‌شود؛ فعلاً عدد تخمینی نمایش داده نمی‌شود.</p>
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

  <section className="myfarm-assets" aria-label="مدیریت درختان و تجهیزات مزرعه">
   <div className="myfarm-assets-head"><div><b>درختان و تجهیزات مزرعه</b><small>موقعیت فقط پس از تأیید شما روی نقشه ثبت می‌شود.</small></div><button type="button" disabled={assetTableReady===false} onClick={()=>{setAssetFormOpen(true);setEditingAsset(null);setAssetPoint(null);setAssetName("");setAssetNotes("");setAssetFieldId("");setAssetType("tree");setAssetError("");}}><Plus size={15}/> افزودن موقعیت</button></div>
   {assetTableReady===false?<p className="myfarm-assets-hint">زیرساخت ثبت موقعیت در انتظار انتشار و فعال‌سازی Migration است؛ هنوز هیچ مختصاتی ذخیره نمی‌شود.</p>:assetTableReady===null?<p className="myfarm-assets-hint">در حال بررسی موقعیت‌های ثبت‌شده…</p>:null}
   {assetError&&<p className="myfarm-assets-error" role="alert">{assetError}</p>}
   {assetFormOpen&&<div className="myfarm-asset-form">
    <div className="myfarm-asset-form-head"><b>{editingAsset?"ویرایش موقعیت":"ثبت موقعیت جدید"}</b><button type="button" onClick={resetAssetForm} aria-label="بستن"><X size={17}/></button></div>
    <label>نوع دارایی<select value={assetType} onChange={e=>setAssetType(e.target.value as FarmAssetType)}><option value="tree">درخت / نهال</option><option value="irrigation_valve">شیر آبیاری</option><option value="irrigation_pump">پمپ</option><option value="irrigation_line">خط آبیاری</option><option value="water_tank">مخزن آب</option><option value="canal">کانال</option><option value="drainage">زهکش</option><option value="building">ساختمان</option><option value="sensor">حسگر</option><option value="other">سایر</option></select></label>
    <label>نام یا شناسه<input value={assetName} onChange={e=>setAssetName(e.target.value)} placeholder={assetType==="tree"?"مثلاً نخل ردیف ۲، درخت ۵":"مثلاً پمپ اصلی"} maxLength={120}/></label>
    <label>قطعه مربوط (اختیاری)<select value={assetFieldId} onChange={e=>setAssetFieldId(e.target.value)}><option value="">بدون تعیین قطعه</option>{farmFields.map(f=><option key={f.id} value={f.id}>{f.field_name}</option>)}</select></label>
    <div className="myfarm-asset-location"><b>موقعیت مکانی</b><span>{assetPoint?assetPoint.lat.toFixed(6)+", "+assetPoint.lng.toFixed(6)+(assetPoint.accuracy?" · دقت حدود "+n(assetPoint.accuracy)+" متر":" · نقطه انتخابی روی نقشه"):"هنوز نقطه‌ای انتخاب نشده"}</span><div><button type="button" onClick={()=>{setPlacingAsset(true);setAssetPoint(null);setAssetError("");}}><MapPin size={14}/> انتخاب روی نقشه</button><button type="button" onClick={captureGps} disabled={assetBusy}><LocateFixed size={14}/> دریافت GPS</button></div></div>
    <label>یادداشت (اختیاری)<textarea value={assetNotes} onChange={e=>setAssetNotes(e.target.value)} rows={2} maxLength={1000}/></label>
    <p className="myfarm-assets-hint">با ذخیره، تأیید می‌کنی این نقطه محل واقعی همین دارایی است. اگر دقت GPS مناسب نیست، نقطه را دستی روی نقشه اصلاح کن.</p>
    <div className="myfarm-asset-form-actions"><button type="button" onClick={resetAssetForm}>انصراف</button><button type="button" onClick={saveAsset} disabled={assetBusy||!assetPoint||!assetName.trim()}><Save size={14}/> تأیید و ذخیره</button></div>
   </div>}
   {assetTableReady&&assets.filter(a=>a.status==="active").length>0&&<div className="myfarm-asset-list">{assets.filter(a=>a.status==="active").map(a=><div key={a.id}><span className="myfarm-asset-dot"/><div><b>{a.asset_name}</b><small>{assetTypeFa(a.asset_type)} · {a.is_location_confirmed?"موقعیت تأییدشده":"تأییدنشده"}</small></div><button type="button" onClick={()=>editAsset(a)} aria-label="ویرایش موقعیت"><Pencil size={14}/></button><button type="button" disabled={assetBusy} onClick={()=>retireAsset(a)} aria-label="غیرفعال‌کردن"><Trash2 size={14}/></button></div>)}</div>}
  </section>
  <div className="myfarm-switch"><button type="button" onClick={()=>shift(-1)} disabled={selected===0} aria-label="مزرعه قبلی"><ChevronRight/></button><div>{farms.map((f,i)=><button type="button" key={f.id} className={i===selected?"active":""} onClick={()=>setSelected(i)} aria-label={"نمایش "+f.farm_name}/>)}</div><button type="button" onClick={()=>shift(1)} disabled={selected>=farms.length-1} aria-label="مزرعه بعدی"><ChevronLeft/></button></div>
  </article>}
 </section>;
}

// Read-only map for a specialist. Data is fetched through the signed-in user's
// existing RLS permissions; farmId must come from the supervised-farm view.
export function SpecialistFarmMapView({farmId}:{farmId:string}){
 const [farm,setFarm]=useState<Farm|null>(null),[fields,setFields]=useState<Field[]>([]);
 const [recommendations,setRecommendations]=useState<Recommendation[]>([]),[aiRecommendations,setAiRecommendations]=useState<AIRecommendation[]>([]);
 const [crops,setCrops]=useState<CropCycle[]>([]),[irrigation,setIrrigation]=useState<IrrigationEvent[]>([]),[assets,setAssets]=useState<FarmAsset[]>([]);
 const [selection,setSelection]=useState<MapSelection|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!db||!farmId){setLoading(false);return;}
   setLoading(true);setError("");setSelection(null);
   try{
    const fr=await db.from("farms").select("id,farm_name,total_area,area_unit,water_structures,irrigation_systems").eq("id",farmId).maybeSingle();
    if(fr.error)throw fr.error;
    if(!fr.data)throw new Error("این مزرعه در محدوده دسترسی مجاز شما قرار ندارد.");
    const [fieldResult,recResult,aiResult,cropResult,waterResult,assetResult]=await Promise.all([
     db.from("farm_fields").select("id,farm_id,field_name,area,area_unit,boundary").eq("farm_id",farmId).limit(500),
     db.from("expert_recommendation_actions").select("id,request_id,farm_id,title,instructions,priority,starts_on,due_on,status,farmer_note").eq("farm_id",farmId).in("status",["approved","in_progress","completed","needs_review"]).limit(200),
     db.from("farm_recommendations").select("id,farm_id,field_id,title,recommendation_text,recommendation_type,confidence_level,risk_level,status,valid_until,requires_expert_review").eq("farm_id",farmId).eq("requires_expert_review",false).in("status",["suggested","accepted","in_progress"]).limit(200),
     db.from("crop_cycles").select("id,farm_id,field_id,crop_label,variety_label,crop_role,tree_age_years,status").eq("farm_id",farmId).in("status",["active","planned"]).limit(300),
     db.from("irrigation_events").select("id,farm_id,field_id,irrigation_method,water_source,started_at,notes").eq("farm_id",farmId).order("started_at",{ascending:false}).limit(200),
     db.from("farm_assets").select("id,farm_id,field_id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,status,notes").eq("farm_id",farmId).eq("status","active").limit(500)
    ]);
    if(fieldResult.error)throw fieldResult.error;
    if(recResult.error)throw recResult.error;
    if(!active)return;
    setFarm(fr.data as Farm);setFields((fieldResult.data??[]) as Field[]);setRecommendations((recResult.data??[]) as Recommendation[]);
    setAiRecommendations(aiResult.error?[]:(aiResult.data??[]) as AIRecommendation[]);setCrops(cropResult.error?[]:(cropResult.data??[]) as CropCycle[]);
    setIrrigation(waterResult.error?[]:(waterResult.data??[]) as IrrigationEvent[]);setAssets(assetResult.error?[]:(assetResult.data??[]) as FarmAsset[]);
   }catch(e){if(active)setError(e instanceof Error?e.message:"دریافت نقشه مزرعه انجام نشد.");}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[farmId]);
 return <section className="specialist-panel" dir="rtl">
  <div className="specialist-panel-head"><div><span className="eyebrow">نقشه واقعی مزرعه</span><h2>{farm?.farm_name||"نمای مزرعه تحت نظارت"}</h2></div><span className="specialist-panel-icon"><MapPin size={18}/></span></div>
  {loading?<div className="specialist-chart-empty">در حال دریافت نقشه و لایه‌های ثبت‌شده مزرعه…</div>:error?<div className="notice warning" role="alert">{error}</div>:<>
   <IsoFarmMap fields={fields} crops={crops} irrigation={irrigation} recommendations={recommendations} aiRecommendations={aiRecommendations} assets={assets} selection={selection} onSelect={setSelection} placing={false} onPlacePoint={()=>{}}/>
   <p className="specialist-source-note">این نمای فقط‌خواندنی از همان مرز قطعات، کشت‌ها، دارایی‌های تأییدشده و اقدامات مجاز پرونده مزرعه استفاده می‌کند. ویرایش نقشه و ثبت موقعیت فقط از کارتابل کشاورز انجام می‌شود.</p>
  </>}
 </section>;
}
