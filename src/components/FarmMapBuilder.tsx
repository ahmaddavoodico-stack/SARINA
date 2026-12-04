import {useEffect,useMemo,useState} from "react";
import {Maximize2} from "lucide-react";
import {supabase} from "../lib/supabase";
import {ProductivityMapIndicator} from "../ProductivityComparisonChart";
import FarmTerrain3D from "./FarmTerrain3D";
import {farmGeoBounds,geoToLayout,layoutToGeo,generateTreeGrid} from "../lib/farmSpatial";

type Item={id:string;kind:string;label:string;emoji?:string;x:number;y:number;size:number;rotation:number;geo?:{type:"Point";coordinates:[number,number]};source?:string;placement_status?:"proposed"|"confirmed";location_hint?:string;source_record_table?:"farm_assets"|"farm_map_features";source_record_id?:string;source_geometry?:any;position_changed?:boolean;width_m?:number;length_m?:number};
type Feature={id:string;kind:"road"|"dirt_road"|"pond"|"irrigation"|"drainage"|"plot"|"furrow_plot"|"fence";label:string;points?:{x:number;y:number}[];x?:number;y?:number;w?:number;h?:number;geo?:{type:"LineString"|"MultiLineString";coordinates:any};source?:string;placement_status?:"proposed"|"confirmed";location_hint?:string;source_record_table?:"farm_map_features";source_record_id?:string;source_geometry?:any};
type FarmLike={farm_name?:string;total_area?:number|null;water_structures?:any[]|null;irrigation_systems?:any[]|null;registration_profile?:any};
type CropLike={crop_label:string|null;variety_label:string|null;crop_role:string;tree_count?:number|null;plant_spacing_m?:number|null;row_spacing_m?:number|null;planting_pattern?:string|null};
type FieldLike={field_name:string;boundary:any};
const db=supabase as any;
function announceMapEditor(open:boolean){window.dispatchEvent(new CustomEvent("sarina-map-editor-visibility",{detail:{open}}));}
type Tool={kind:string;label:string;emoji:string;source?:string;location_hint?:string;size?:number;width_m?:number;length_m?:number};
const baseTools:Tool[]=[
 {kind:"house",label:"خانه",emoji:"🏠"},{kind:"warehouse",label:"انبار",emoji:"🏚️"},
 {kind:"road",label:"جاده آسفالته",emoji:""},{kind:"dirt_road",label:"جاده خاکی",emoji:""},{kind:"irrigation",label:"مسیر آبیاری",emoji:"💧"},{kind:"drainage",label:"مسیر زه‌کش",emoji:"〰️"},{kind:"pond",label:"ساخت استخر",emoji:""},{kind:"plot",label:"قطعه کشت",emoji:"🟩"},{kind:"furrow_plot",label:"قطعه جوی و پشته",emoji:"🌱"},
 {kind:"tree",label:"درخت",emoji:"🌳"},{kind:"livestock",label:"دامداری",emoji:"🐄"},
 {kind:"pump",label:"پمپ آب",emoji:"🚰"},{kind:"well",label:"چاه آب",emoji:""},
 {kind:"gate",label:"ورودی",emoji:"🚪"},{kind:"greenhouse",label:"گلخانه",emoji:"🏡"},
 {kind:"fence",label:"حصار",emoji:"🪵"},{kind:"crop",label:"قطعه کشت",emoji:"🌱"}
];
function readGeometry(value:any):any{try{return typeof value==="string"?JSON.parse(value):value;}catch{return null;}}
function geometryPoint(value:any):[number,number]|null{const g=readGeometry(value);if(g?.type==="Point"&&Array.isArray(g.coordinates)&&g.coordinates.length>=2){const p:[number,number]=[Number(g.coordinates[0]),Number(g.coordinates[1])];return p.every(Number.isFinite)?p:null;}return null;}
function geometryPaths(value:any):[number,number][][]{const g=readGeometry(value);if(g?.type==="LineString"&&Array.isArray(g.coordinates))return [g.coordinates.map((p:any)=>[Number(p[0]),Number(p[1])] as [number,number]).filter((p:[number,number])=>p.every(Number.isFinite))];if(g?.type==="MultiLineString"&&Array.isArray(g.coordinates))return g.coordinates.map((line:any[])=>line.map(p=>[Number(p[0]),Number(p[1])] as [number,number]).filter(p=>p.every(Number.isFinite))).filter((line:[number,number][])=>line.length>1);return [];}
function geometryCenter(value:any):[number,number]|null{const g=readGeometry(value);const polygons=g?.type==="Polygon"?[g.coordinates]:g?.type==="MultiPolygon"?g.coordinates:[];const ring=polygons?.[0]?.[0];if(!Array.isArray(ring)||ring.length<4)return null;const pts=ring.slice(0,-1).map((p:any)=>[Number(p[0]),Number(p[1])] as [number,number]).filter((p:[number,number])=>p.every(Number.isFinite));if(!pts.length)return null;return [pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];}
function mapAssetKind(row:any){const metadata=row?.metadata||{};if(["tree","house","warehouse","livestock","greenhouse","gate","fence","pump","well","crop"].includes(metadata.kind))return metadata.kind;return row?.asset_type==="tree"?"tree":row?.asset_type==="building"?"house":row?.asset_type==="well"||row?.asset_type==="water_source"?"well":row?.asset_type==="irrigation_pump"||row?.asset_type==="irrigation_valve"?"pump":row?.asset_type==="water_tank"?"pond":row?.asset_type==="sensor"?"sensor":"house";}
function mapFeatureKind(value:string):Feature["kind"]{return value==="pond"||value==="reservoir"?"pond":value==="drain"?"drainage":["canal","irrigation_pipe","irrigation_main","irrigation_lateral"].includes(value)?"irrigation":value==="fence"?"fence":"road";}
function squareAroundPoint([lon,lat]:[number,number],widthM:number,lengthM:number){const dLat=Math.max(.5,lengthM)/(2*111320),dLon=Math.max(.5,widthM)/(2*Math.max(1000,111320*Math.cos(lat*Math.PI/180)));return {type:"Polygon",coordinates:[[[lon-dLon,lat-dLat],[lon+dLon,lat-dLat],[lon+dLon,lat+dLat],[lon-dLon,lat+dLat],[lon-dLon,lat-dLat]]]};}
function sizeForMeters(lengthM:number,fields:FieldLike[]){const b=farmGeoBounds(fields);if(!b)return 76;const centerLat=(b.minLat+b.maxLat)/2,meters=Math.max((b.maxLon-b.minLon)*Math.cos(centerLat*Math.PI/180),(b.maxLat-b.minLat))*111320;return Math.max(24,Math.min(180,lengthM*840/(2.15*Math.max(meters,1))));}
export default function FarmMapBuilder({farmId,farm,crops,fields}:{farmId:string;farm:FarmLike;crops:CropLike[];fields:FieldLike[]}){
 const [items,setItems]=useState<Item[]>([]),[features,setFeatures]=useState<Feature[]>([]),[open,setOpen]=useState(false),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const approximateLocation=useMemo(()=>{const location=farm.registration_profile?.farm?.approximate_location;if(!location||location.status!=="approximate"||!Number.isFinite(Number(location.latitude))||!Number.isFinite(Number(location.longitude)))return undefined;return {latitude:Number(location.latitude),longitude:Number(location.longitude),label:typeof location.label==="string"?location.label:undefined,source:typeof location.source==="string"?location.source:undefined,precision:typeof location.precision==="string"?location.precision:undefined,confidence:typeof location.confidence==="string"?location.confidence:undefined};},[farm.registration_profile]);
 useEffect(()=>()=>{announceMapEditor(false);},[]);
 const tools=useMemo(()=>{const list=[...baseTools];(farm.water_structures||[]).forEach((w:any)=>{const side=Math.sqrt(Math.max(0,Number(w?.area_m2)||0));list.push({kind:/pond|pool|استخر/i.test(String(w?.type||w?.name||""))?"pond":"pump",label:String(w?.name||w?.type||"سازه آبی"),emoji:"",source:"registration",location_hint:typeof w?.location_hint==="string"?w.location_hint:undefined,width_m:side||5,length_m:side||5,size:side?sizeForMeters(side,fields):76});});(farm.irrigation_systems||[]).forEach((w:any)=>list.push({kind:"pump",label:String(w?.name||w?.method||"تجهیز آبیاری"),emoji:"🚰",source:"registration"}));const profile=farm.registration_profile||{};(Array.isArray(profile.infrastructure)?profile.infrastructure:[]).forEach((item:any)=>{const raw=String(item?.asset_type||item?.name||"");const kind=/road|جاده/i.test(raw)?"road":/pond|pool|استخر/i.test(raw)?"pond":/warehouse|انبار/i.test(raw)?"warehouse":/well|چاه/i.test(raw)?"well":/pump|پمپ/i.test(raw)?"pump":/greenhouse|گلخانه/i.test(raw)?"greenhouse":/livestock|دامداری/i.test(raw)?"livestock":/fence|حصار/i.test(raw)?"fence":"house";list.push({kind,label:String(item?.name||"زیرساخت")+ (item?.location_hint?" · "+String(item.location_hint):""),emoji:"",source:"registration",location_hint:typeof item?.location_hint==="string"?item.location_hint:undefined});});(Array.isArray(profile.map_features)?profile.map_features:[]).forEach((item:any)=>{const raw=String(item?.feature_type||"");const kind=/drain|زهکش/i.test(raw)?"drainage":/irrigation|canal|river|آبیاری|کانال|رودخانه/i.test(raw)?"irrigation":/dirt|خاکی/i.test(raw)?"dirt_road":"road";list.push({kind,label:String(item?.name||item?.feature_type||"مسیر")+ (item?.location_hint?" · "+String(item.location_hint):""),emoji:"",source:"registration",location_hint:typeof item?.location_hint==="string"?item.location_hint:undefined});});crops.forEach(c=>{const label=[c.crop_label,c.variety_label].filter(Boolean).join(" · ");if(label)list.push({kind:"crop",label,emoji:"🌱"});});return list;},[farm,crops,fields]);
 useEffect(()=>{
  let active=true;
  async function load(){
   setLoading(true);
   const [layoutResult,assetResult,featureResult]=await Promise.all([
    db.from("farm_map_layouts").select("layout").eq("farm_id",farmId).maybeSingle(),
    db.from("farm_assets").select("id,asset_type,asset_name,location,location_source,position_accuracy_m,is_location_confirmed,metadata,status").eq("farm_id",farmId).eq("status","active").limit(2000),
    db.from("farm_map_features").select("id,feature_type,geometry,geometry_source,is_geometry_confirmed,width_m,length_m,attributes,status").eq("farm_id",farmId).eq("status","active").limit(1000)
   ]);
   if(!active)return;
   if(layoutResult.error){setError("بارگذاری چیدمان نقشه انجام نشد.");setLoading(false);return;}
   const layout=layoutResult.data?.layout||{};
   const loadedItems=(Array.isArray(layout.items)?layout.items:[]).map((item:any)=>{const coordinates=item.geo?.type==="Point"?item.geo.coordinates:layoutToGeo(item,fields);return {...item,geo:coordinates?{type:"Point",coordinates}:undefined,source:item.source||"legacy_layout_georeference",placement_status:item.placement_status||"confirmed"};});
   const loadedFeatures=(Array.isArray(layout.features)?layout.features:[]).map((feature:any)=>{const coordinates=feature.geo?.type?null:Array.isArray(feature.points)?feature.points.map((point:any)=>layoutToGeo(point,fields)).filter(Boolean):[];return {...feature,geo:feature.geo||(coordinates.length>1?{type:"LineString",coordinates}:undefined),source:feature.source||"legacy_layout_georeference",placement_status:feature.placement_status||"confirmed"};});
   const knownAssetIds=new Set(loadedItems.filter((item:any)=>item.source_record_table==="farm_assets").map((item:any)=>item.source_record_id));
   const importedAssets=(assetResult.data||[]).flatMap((row:any)=>{
    if(knownAssetIds.has(row.id))return [];
    const coordinates=geometryPoint(row.location),position=coordinates?geoToLayout(coordinates,fields):null;
    if(!coordinates||!position)return [];
    const kind=mapAssetKind(row);
    return [{id:"farm-asset-"+row.id,kind,label:String(row.asset_name||"دارایی مزرعه"),x:position.x,y:position.y,size:76,rotation:0,geo:{type:"Point",coordinates},source:row.location_source||"farmer_pin",placement_status:row.is_location_confirmed?"confirmed":"proposed",source_record_table:"farm_assets",source_record_id:row.id,location_hint:typeof row.metadata?.location_hint==="string"?row.metadata.location_hint:undefined}];
   });
   const knownFeatureIds=new Set([...loadedFeatures.filter((feature:any)=>feature.source_record_table==="farm_map_features").map((feature:any)=>feature.source_record_id),...loadedItems.filter((item:any)=>item.source_record_table==="farm_map_features").map((item:any)=>item.source_record_id)]);
   const importedFeatureItems:Item[]=[];
   const importedFeatureLines:Feature[]=[];
   for(const row of featureResult.data||[]){
    if(knownFeatureIds.has(row.id))continue;
    const geometry=readGeometry(row.geometry),paths=geometryPaths(geometry),label=String(row.attributes?.name||row.attributes?.label||({pond:"استخر",reservoir:"مخزن آب",farm_route:"جاده یا مسیر",canal:"کانال",drain:"زه‌کش",irrigation_pipe:"خط آبیاری",irrigation_main:"خط اصلی آبیاری",irrigation_lateral:"خط فرعی آبیاری",fence:"حصار",greenhouse:"گلخانه",building:"ساختمان",crop_plot:"قطعه کشت"} as Record<string,string>)[row.feature_type]||"عارضه نقشه");
    if(paths.length){
     importedFeatureLines.push({id:"farm-feature-"+row.id,kind:mapFeatureKind(row.feature_type),label,geo:geometry,source:row.geometry_source||"farmer_drawn",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id,source_geometry:geometry});
     continue;
    }
    const center=geometryCenter(geometry),position=center?geoToLayout(center,fields):null;
    if(!center||!position)continue;
    const kind=row.feature_type==="pond"||row.feature_type==="reservoir"?"pond":row.feature_type==="greenhouse"?"greenhouse":row.feature_type==="building"?"house":row.feature_type==="crop_plot"?"crop":null;
    if(!kind)continue;
    const width=Number(row.width_m)||5,length=Number(row.length_m)||5;
    importedFeatureItems.push({id:"farm-feature-"+row.id,kind,label,x:position.x,y:position.y,size:sizeForMeters(Math.max(width,length),fields),rotation:0,geo:{type:"Point",coordinates:center},source:row.geometry_source||"farmer_drawn",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id,source_geometry:geometry,width_m:width,length_m:length});
   }
   setItems([...loadedItems,...importedAssets,...importedFeatureItems]);
   setFeatures([...loadedFeatures,...importedFeatureLines]);
   if(assetResult.error||featureResult.error)setError("برخی لایه‌های مکانی از پایگاه داده بارگذاری نشدند؛ نقشه ذخیره‌شده همچنان نمایش داده می‌شود.");
   setLoading(false);
  }
  void load();
  return()=>{active=false;};
 },[farmId,fields]);
 const insideFarm=(p:{x:number;y:number})=>{if(!fieldPolygons.length)return false;const x=p.x*10,y=p.y*6;return fieldPolygons.some(field=>{let inside=false;const pts=field.pts;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if(((a.y>y)!==(b.y>y))&&(x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x))inside=!inside;}return inside;});};
 const save=async()=>{
  setSaving(true);setError("");setNotice("");
  try{
   const authUser=(await db.auth.getUser()).data?.user;
   const now=new Date().toISOString();
   let confirmedItems:Item[]=items.map(item=>({...item,placement_status:item.source_record_table&&item.placement_status==="proposed"&&!item.position_changed?"proposed":"confirmed"}));
   let confirmedFeatures:Feature[]=features.map(feature=>({...feature,placement_status:feature.source_record_table&&feature.placement_status==="proposed"?"proposed":"confirmed"}));
   for(const item of confirmedItems.filter(item=>item.source_record_table==="farm_assets"&&item.source_record_id&&item.geo?.type==="Point"&&item.placement_status==="confirmed")){
    const validSources=["farmer_pin","device_gps","surveyed","imported_verified"];
    const locationSource=validSources.includes(String(item.source))?item.source:"farmer_pin";
    const {error:updateError}=await db.from("farm_assets").update({location:item.geo!,location_source:locationSource,is_location_confirmed:true,location_confirmed_at:now,updated_at:now}).eq("id",item.source_record_id).eq("farm_id",farmId);
    if(updateError)throw new Error("به‌روزرسانی موقعیت یکی از دارایی‌های مزرعه انجام نشد: "+updateError.message);
   }
   for(const item of confirmedItems.filter(item=>item.source_record_table==="farm_map_features"&&item.source_record_id&&item.position_changed&&item.kind==="pond"&&item.geo?.type==="Point")){
    const width=item.width_m||5,length=item.length_m||5;
    const {error:updateError}=await db.from("farm_map_features").update({geometry:squareAroundPoint(item.geo!.coordinates,width,length),geometry_source:"farmer_drawn",is_geometry_confirmed:false,geometry_confirmed_at:null,width_m:width,length_m:length,updated_at:now}).eq("id",item.source_record_id).eq("farm_id",farmId);
    if(updateError)throw new Error("به‌روزرسانی موقعیت استخر انجام نشد: "+updateError.message);
   }
   for(const feature of confirmedFeatures.filter(feature=>feature.source_record_table==="farm_map_features"&&feature.source_record_id&&feature.placement_status==="confirmed")){
    const {error:updateError}=await db.from("farm_map_features").update({is_geometry_confirmed:true,geometry_confirmed_at:now,updated_at:now}).eq("id",feature.source_record_id).eq("farm_id",farmId);
    if(updateError)throw new Error("تأیید مسیر ثبت‌شده انجام نشد: "+updateError.message);
   }
   const newAssetItems=confirmedItems.filter(item=>!item.source_record_id&&item.kind!=="pond"&&item.geo?.type==="Point");
   if(newAssetItems.length){
    const payload=newAssetItems.map(item=>({farm_id:farmId,asset_type:item.kind==="well"?"well":item.kind==="pump"?"irrigation_pump":item.kind==="sensor"?"sensor":"other",asset_name:String(item.label||"دارایی مزرعه").slice(0,120),location:item.geo,location_source:"farmer_pin",is_location_confirmed:true,location_confirmed_at:now,status:"active",metadata:{kind:item.kind,layout_item_id:item.id,placement_method:item.source||"map_click",location_hint:item.location_hint||null},created_by_auth_user_id:authUser?.id??null}));
    const {data:inserted,error:insertError}=await db.from("farm_assets").insert(payload).select("id,metadata");
    if(insertError)throw new Error("ثبت درختان یا دارایی‌های مکانی در پرونده مزرعه انجام نشد: "+insertError.message);
    const ids=new Map((inserted||[]).map((row:any)=>[row.metadata?.layout_item_id,row.id]));
    confirmedItems=confirmedItems.map(item=>ids.has(item.id)?{...item,source_record_table:"farm_assets" as const,source_record_id:String(ids.get(item.id))}:item);
    setItems(confirmedItems);
   }
   const newPondItems=confirmedItems.filter(item=>!item.source_record_id&&item.kind==="pond"&&item.geo?.type==="Point");
   if(newPondItems.length){
    const payload=newPondItems.map(item=>{const width=item.width_m||5,length=item.length_m||5;return {farm_id:farmId,feature_type:"pond",geometry:squareAroundPoint(item.geo!.coordinates,width,length),geometry_source:"farmer_drawn",is_geometry_confirmed:false,geometry_confirmed_at:null,status:"active",width_m:width,length_m:length,attributes:{layout_item_id:item.id,name:item.label,layout_kind:"pond",footprint_estimated:true,center_point_only:true,location_hint:item.location_hint||null},created_by_auth_user_id:authUser?.id??null};});
    const {data:inserted,error:insertError}=await db.from("farm_map_features").insert(payload).select("id,attributes");
    if(insertError)throw new Error("ثبت موقعیت استخر در لایه مکانی انجام نشد: "+insertError.message);
    const ids=new Map((inserted||[]).map((row:any)=>[row.attributes?.layout_item_id,row.id]));
    confirmedItems=confirmedItems.map(item=>ids.has(item.id)?{...item,source_record_table:"farm_map_features" as const,source_record_id:String(ids.get(item.id))}:item);
    setItems(confirmedItems);
   }
   const newLineFeatures=confirmedFeatures.filter(feature=>!feature.source_record_id&&feature.geo&&(feature.geo.type==="LineString"||feature.geo.type==="MultiLineString"));
   if(newLineFeatures.length){
    const payload=newLineFeatures.map(feature=>({farm_id:farmId,feature_type:feature.kind==="drainage"?"drain":feature.kind==="irrigation"?"irrigation_pipe":feature.kind==="fence"?"fence":"farm_route",geometry:feature.geo,geometry_source:"farmer_drawn",is_geometry_confirmed:true,geometry_confirmed_at:now,status:"active",attributes:{layout_feature_id:feature.id,name:feature.label,layout_kind:feature.kind,location_hint:feature.location_hint||null},created_by_auth_user_id:authUser?.id??null}));
    const {data:inserted,error:insertError}=await db.from("farm_map_features").insert(payload).select("id,attributes");
    if(insertError)throw new Error("ثبت جاده، کانال یا زه‌کش در لایه مکانی انجام نشد: "+insertError.message);
    const ids=new Map((inserted||[]).map((row:any)=>[row.attributes?.layout_feature_id,row.id]));
    confirmedFeatures=confirmedFeatures.map(feature=>ids.has(feature.id)?{...feature,source_record_table:"farm_map_features" as const,source_record_id:String(ids.get(feature.id))}:feature);
    setFeatures(confirmedFeatures);
   }
   const payload={version:5,spatialReference:"EPSG:4326",imagery:{provider:import.meta.env.VITE_SARINA_SATELLITE_PROVIDER||"microsoft-planetary-computer-sentinel-2-l2a-with-nasa-gibs-hls-fallback",attribution:import.meta.env.VITE_SARINA_SATELLITE_ATTRIBUTION||"Copernicus Sentinel-2 L2A via Microsoft Planetary Computer; NASA GIBS HLS fallback",imageryDate:import.meta.env.VITE_SARINA_SATELLITE_DATE_LABEL||"automatically selected low-cloud archive scene; exact date shown on map"},scene:{type:"farm-terrain-3d",terrain:"raised-farm-parcel",boundarySource:"farm_fields",renderMode:"webgl",fieldNames:fields.map(f=>f.field_name)},items:confirmedItems,features:confirmedFeatures};
   const result=await db.from("farm_map_layouts").upsert({farm_id:farmId,layout:payload,updated_by_auth_user_id:authUser?.id??null},{onConflict:"farm_id"});
   if(result.error)throw new Error("ذخیره چیدمان سه‌بعدی انجام نشد: "+result.error.message);
   setItems(confirmedItems);setFeatures(confirmedFeatures);setOpen(false);announceMapEditor(false);
  }catch(saveError){setError(saveError instanceof Error?saveError.message:"ذخیره نقشه انجام نشد.");}
  finally{setSaving(false);}
 };
 const geoBounds=useMemo(()=>farmGeoBounds(fields),[fields]);
 const fieldPolygons=useMemo(()=>{const entries:{id:string;ring:any[]}[]=fields.flatMap(f=>{try{const g=typeof f.boundary==="string"?JSON.parse(f.boundary):f.boundary;const polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];return polys.map((poly:any[])=>({id:f.field_name,ring:poly[0]||[]})).filter((x:{id:string;ring:any[]})=>x.ring.length>=3);}catch{return[];}});const all=entries.flatMap(x=>x.ring);if(!all.length)return[];const xs=all.map((p:any)=>Number(p[0])),ys=all.map((p:any)=>Number(p[1])),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);return entries.map((entry,i)=>{const pts:{x:number;y:number}[]=entry.ring.map((xy:any)=>{const nx=(Number(xy[0])-minX)/Math.max(maxX-minX,1e-8),ny=(Number(xy[1])-minY)/Math.max(maxY-minY,1e-8);return {x:500+(nx-ny)*420,y:300+(nx+ny-1)*180};});const points=pts.map((p:{x:number;y:number})=>p.x+","+p.y).join(" ");const lowerPoints=pts.map((p:{x:number;y:number})=>p.x+","+(p.y+54)).join(" ");return{id:"field-"+i,label:entry.id,pts,points,lowerPoints};});},[fields]);
 return <div style={{position:"absolute",inset:0,pointerEvents:"none",zIndex:8}}>
  <button type="button" onClick={()=>{setOpen(true);announceMapEditor(true);}} style={{pointerEvents:"auto",position:"absolute",top:8,left:8,zIndex:9,border:0,borderRadius:22,padding:"9px 13px",background:"#176b45",color:"#fff",fontWeight:700,display:"flex",alignItems:"center",gap:6,boxShadow:"0 2px 9px #0002"}}><Maximize2 size={15}/> {farmId==="08872307-d7c5-448b-861e-ccbf85c17faf"?"تکمیل نقشه سه‌بعدی":items.length||features.length?"ویرایش نقشه":"ساخت نقشه مزرعه"}</button>
  <div style={{position:"absolute",inset:0,zIndex:1,pointerEvents:"none"}}><FarmTerrain3D compact fields={fields} items={items} features={features} tools={tools} approximateLocation={approximateLocation} farmAreaHa={farm.total_area}/></div>

  {open&&<FarmTerrain3D fields={fields} items={items} features={features} tools={tools} approximateLocation={approximateLocation} farmAreaHa={farm.total_area} saving={saving||loading} error={error} notice={notice} onClose={()=>{setOpen(false);announceMapEditor(false);}} onSave={()=>{if(!loading&&!saving)void save();}} onAddItem={(t,x,y)=>{const p={x,y};if(!insideFarm(p)){setError("عنصر را داخل محدوده زمین قرار بده.");return;}const geo=layoutToGeo(p,fields);const item:Item={id:crypto.randomUUID(),kind:t.kind,label:t.label,emoji:t.emoji,x,y,size:t.size||76,rotation:0,geo:geo?{type:"Point",coordinates:geo}:undefined,source:t.source||"satellite_manual_placement",placement_status:t.source==="registration"?"proposed":"confirmed",location_hint:t.location_hint,width_m:t.width_m,length_m:t.length_m};setItems(old=>[...old,item]);}} onUpdateItem={(id,x,y)=>setItems(old=>old.map(i=>i.id===id?{...i,x,y,geo:layoutToGeo({x,y},fields)?{type:"Point",coordinates:layoutToGeo({x,y},fields)!}:i.geo,position_changed:true}:i))} onResizeItem={(id,size)=>setItems(old=>old.map(i=>i.id===id?{...i,size}:i))} onDeleteItem={(id)=>setItems(old=>old.filter(i=>i.id!==id))} onRotateItem={(id)=>setItems(old=>old.map(i=>i.id===id?{...i,rotation:(i.rotation+15)%360}:i))} onAddFeature={(tool,points)=>{const coordinates=points.map(point=>layoutToGeo(point,fields)).filter((p):p is [number,number]=>!!p);setFeatures(old=>[...old,{id:crypto.randomUUID(),kind:tool.kind as Feature["kind"],label:tool.label,points,geo:coordinates.length===points.length?{type:"LineString",coordinates}:undefined,source:tool.source||"satellite_manual_placement",placement_status:tool.source==="registration"?"proposed":"confirmed",location_hint:tool.location_hint}]);}} onGenerateTreeLayout={()=>{setError("");setNotice("");if(!geoBounds){setError("ابتدا مرز واقعی مزرعه را ثبت کن.");return;}if(items.some(item=>item.kind==="tree")){setError("در نقشه درخت ثبت شده است؛ برای جلوگیری از تکرار، ابتدا چیدمان موجود را بررسی کن.");return;}const eligible=crops.filter(c=>Number(c.tree_count)>0&&Number(c.plant_spacing_m)>0&&Number(c.row_spacing_m)>0);if(!eligible.length){setError("برای جانمایی خودکار، تعداد درخت و فاصله درخت و ردیف باید در پرونده مشخص باشد.");return;}const occupied=items.map(item=>item.geo?.type==="Point"?item.geo.coordinates:layoutToGeo(item,fields)).filter((point):point is [number,number]=>!!point);const blockedLines=features.flatMap(feature=>feature.geo?.type==="MultiLineString"?feature.geo.coordinates:feature.geo?.type==="LineString"?[feature.geo.coordinates]:[]);let generated:Item[]=[];for(const crop of eligible){const remaining=Math.max(0,1500-generated.length);if(!remaining)break;const points=generateTreeGrid(fields,Math.min(Number(crop.tree_count),remaining),Number(crop.plant_spacing_m),Number(crop.row_spacing_m),[...occupied,...generated.flatMap(item=>item.geo?[item.geo.coordinates]:[])],blockedLines);for(const point of points){const pos=geoToLayout(point,fields);if(!pos)continue;generated.push({id:crypto.randomUUID(),kind:"tree",label:[crop.crop_label,crop.variety_label].filter(Boolean).join(" · ")||"درخت",x:pos.x,y:pos.y,size:58,rotation:0,geo:{type:"Point",coordinates:point},source:"spacing_grid",placement_status:"proposed"});}}if(!generated.length){setError("با اطلاعات فاصله و مرز فعلی، جای مناسب برای درخت پیدا نشد.");return;}setItems(old=>[...old,...generated]);const requested=eligible.reduce((sum,c)=>sum+Number(c.tree_count),0);setNotice(generated.length<requested?`پیشنهاد ${generated.length} درخت از ${requested} درخت ثبت‌شده ساخته شد؛ بقیه به‌دلیل محدودیت مرز یا هم‌پوشانی جاگذاری نشدند.`:`${generated.length} درخت به‌صورت پیشنهادی روی تصویر ماهواره‌ای جانمایی شد؛ پس از بررسی، نقشه را ذخیره کن.`);}}/>}
 </div>;
}
export function FarmMapLayoutPreview({farmId,fields}:{farmId:string;fields:FieldLike[]}){
 const [items,setItems]=useState<Item[]>([]),[features,setFeatures]=useState<Feature[]>([]);
 useEffect(()=>{
  let active=true;
  async function load(){
   const [layoutResult,assetResult,featureResult]=await Promise.all([
    db.from("farm_map_layouts").select("layout").eq("farm_id",farmId).maybeSingle(),
    db.from("farm_assets").select("id,asset_type,asset_name,location,location_source,is_location_confirmed,metadata,status").eq("farm_id",farmId).eq("status","active").limit(2000),
    db.from("farm_map_features").select("id,feature_type,geometry,geometry_source,is_geometry_confirmed,width_m,length_m,attributes,status").eq("farm_id",farmId).eq("status","active").limit(1000)
   ]);
   if(!active||layoutResult.error)return;
   const layout=layoutResult.data?.layout||{};
   const savedItems=(Array.isArray(layout.items)?layout.items:[]).map((item:any)=>{const coordinates=item.geo?.type==="Point"?item.geo.coordinates:layoutToGeo(item,fields);return {...item,geo:coordinates?{type:"Point",coordinates}:undefined};});
   const savedFeatures=(Array.isArray(layout.features)?layout.features:[]).map((feature:any)=>{const coordinates=feature.geo?.type?null:Array.isArray(feature.points)?feature.points.map((point:any)=>layoutToGeo(point,fields)).filter(Boolean):[];return {...feature,geo:feature.geo||(coordinates.length>1?{type:"LineString",coordinates}:undefined)};});
   const knownAssetIds=new Set(savedItems.filter((item:any)=>item.source_record_table==="farm_assets").map((item:any)=>item.source_record_id));
   const assetItems=(assetResult.data||[]).flatMap((row:any)=>{if(knownAssetIds.has(row.id))return [];const coordinates=geometryPoint(row.location),position=coordinates?geoToLayout(coordinates,fields):null;if(!coordinates||!position)return [];return [{id:"farm-asset-"+row.id,kind:mapAssetKind(row),label:String(row.asset_name||"دارایی مزرعه"),x:position.x,y:position.y,size:76,rotation:0,geo:{type:"Point",coordinates},source:row.location_source||"farmer_pin",placement_status:row.is_location_confirmed?"confirmed":"proposed",source_record_table:"farm_assets",source_record_id:row.id}];});
   const knownFeatureIds=new Set([...savedFeatures.filter((feature:any)=>feature.source_record_table==="farm_map_features").map((feature:any)=>feature.source_record_id),...savedItems.filter((item:any)=>item.source_record_table==="farm_map_features").map((item:any)=>item.source_record_id)]);
   const featureItems:Item[]=[],featureLines:Feature[]=[];
   for(const row of featureResult.data||[]){if(knownFeatureIds.has(row.id))continue;const geometry=readGeometry(row.geometry),paths=geometryPaths(geometry),label=String(row.attributes?.name||row.attributes?.label||"عارضه نقشه");if(paths.length){featureLines.push({id:"farm-feature-"+row.id,kind:mapFeatureKind(row.feature_type),label,geo:geometry,source:row.geometry_source||"farmer_drawn",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id});continue;}const center=geometryCenter(geometry),position=center?geoToLayout(center,fields):null;if(!center||!position)continue;const kind=row.feature_type==="pond"||row.feature_type==="reservoir"?"pond":row.feature_type==="greenhouse"?"greenhouse":row.feature_type==="building"?"house":row.feature_type==="crop_plot"?"crop":null;if(!kind)continue;const width=Number(row.width_m)||5,length=Number(row.length_m)||5;featureItems.push({id:"farm-feature-"+row.id,kind,label,x:position.x,y:position.y,size:sizeForMeters(Math.max(width,length),fields),rotation:0,geo:{type:"Point",coordinates:center},source:row.geometry_source||"farmer_drawn",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id,width_m:width,length_m:length});}
   if(active){setItems([...savedItems,...assetItems,...featureItems]);setFeatures([...savedFeatures,...featureLines]);}
  }
  void load();
  return()=>{active=false;};
 },[farmId,fields]);
 const productivityItems=items.filter(item=>item.kind==="productivity");
 const mapItems=items.filter(item=>item.kind!=="productivity");
 return <><div style={{position:"absolute",inset:0,zIndex:8,pointerEvents:"none"}}><FarmTerrain3D compact fields={fields} items={mapItems} features={features} tools={[]}/></div>{productivityItems.map(item=><ProductivityMapIndicator key={item.id} farmId={farmId} position={{x:item.x,y:item.y}}/>)}</>;
}
