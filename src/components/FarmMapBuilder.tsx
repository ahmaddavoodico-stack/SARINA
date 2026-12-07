import {useEffect,useState} from "react";
import {supabase} from "../lib/supabase";
import {FarmProductivityMapIndicator} from "./FarmProductivitySummary";
import FarmTerrain3D from "./FarmTerrain3D";
import {farmGeoBounds,geoToLayout,layoutToGeo,generateTreeGrid} from "../lib/farmSpatial";

type Item={id:string;kind:string;label:string;emoji?:string;x:number;y:number;size:number;rotation:number;geo?:{type:"Point";coordinates:[number,number]};source?:string;placement_status?:"proposed"|"confirmed";location_hint?:string;source_record_table?:"farm_assets"|"farm_map_features"|"farm_trees";source_record_id?:string;treeCode?:string;treeLifecycleStatus?:string;treeAgeYears?:number|null;treeFieldId?:string|null;source_geometry?:any;position_changed?:boolean;width_m?:number;length_m?:number};
type Feature={id:string;kind:"road"|"dirt_road"|"pond"|"irrigation"|"drainage"|"plot"|"furrow_plot"|"fence";label:string;points?:{x:number;y:number}[];x?:number;y?:number;w?:number;h?:number;geo?:{type:"LineString"|"MultiLineString"|"Polygon"|"MultiPolygon";coordinates:any};source?:string;placement_status?:"proposed"|"confirmed";location_hint?:string;source_record_table?:"farm_map_features";source_record_id?:string;source_geometry?:any};
type FarmLike={farm_name?:string;total_area?:number|null;area_unit?:string|null;water_structures?:any[]|null;irrigation_systems?:any[]|null;irrigation_method?:string|null;irrigation_equipment?:string[]|null;registration_profile?:any};
type CropLike={crop_id:string;crop_label:string|null;variety_label:string|null;tree_age_years?:number|null;crop_role:string;tree_count?:number|null;plant_spacing_m?:number|null;row_spacing_m?:number|null;planting_pattern?:string|null};
type FieldLike={id?:string;field_name:string;boundary:any};
const db=supabase as any;
function readGeometry(value:any):any{try{return typeof value==="string"?JSON.parse(value):value;}catch{return null;}}
function geometryPoint(value:any):[number,number]|null{const g=readGeometry(value);if(g?.type==="Point"&&Array.isArray(g.coordinates)&&g.coordinates.length>=2){const p:[number,number]=[Number(g.coordinates[0]),Number(g.coordinates[1])];return p.every(Number.isFinite)?p:null;}return null;}
function geometryPaths(value:any):[number,number][][]{const g=readGeometry(value);if(g?.type==="LineString"&&Array.isArray(g.coordinates))return [g.coordinates.map((p:any)=>[Number(p[0]),Number(p[1])] as [number,number]).filter((p:[number,number])=>p.every(Number.isFinite))];if(g?.type==="MultiLineString"&&Array.isArray(g.coordinates))return g.coordinates.map((line:any[])=>line.map(p=>[Number(p[0]),Number(p[1])] as [number,number]).filter(p=>p.every(Number.isFinite))).filter((line:[number,number][])=>line.length>1);if(g?.type==="Polygon"&&Array.isArray(g.coordinates))return g.coordinates.slice(0,1).map((ring:any[])=>ring.map(p=>[Number(p[0]),Number(p[1])] as [number,number]).filter(p=>p.every(Number.isFinite))).filter((ring:[number,number][])=>ring.length>2);if(g?.type==="MultiPolygon"&&Array.isArray(g.coordinates))return g.coordinates.flatMap((poly:any[])=>Array.isArray(poly?.[0])?[poly[0].map((p:any)=>[Number(p[0]),Number(p[1])] as [number,number]).filter((p:[number,number])=>p.every(Number.isFinite))]:[]).filter((ring:[number,number][])=>ring.length>2);return [];}
function geometryCenter(value:any):[number,number]|null{const g=readGeometry(value);const polygons=g?.type==="Polygon"?[g.coordinates]:g?.type==="MultiPolygon"?g.coordinates:[];const ring=polygons?.[0]?.[0];if(!Array.isArray(ring)||ring.length<4)return null;const pts=ring.slice(0,-1).map((p:any)=>[Number(p[0]),Number(p[1])] as [number,number]).filter((p:[number,number])=>p.every(Number.isFinite));if(!pts.length)return null;return [pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];}
function mapAssetKind(row:any){const metadata=row?.metadata||{};if(["tree","house","warehouse","livestock","greenhouse","gate","fence","pump","well","crop"].includes(metadata.kind))return metadata.kind;return row?.asset_type==="tree"?"tree":row?.asset_type==="building"?"house":row?.asset_type==="well"||row?.asset_type==="water_source"?"well":row?.asset_type==="irrigation_pump"||row?.asset_type==="irrigation_valve"?"pump":row?.asset_type==="water_tank"?"pond":row?.asset_type==="sensor"?"sensor":"house";}
function mapFeatureKind(value:string):Feature["kind"]{return value==="pond"||value==="reservoir"?"pond":value==="drain"?"drainage":value==="irrigation_zone"?"irrigation":["canal","irrigation_pipe","irrigation_main","irrigation_lateral"].includes(value)?"irrigation":value==="fence"?"fence":"road";}
function sizeForMeters(lengthM:number,fields:FieldLike[]){const b=farmGeoBounds(fields);if(!b)return 76;const centerLat=(b.minLat+b.maxLat)/2,meters=Math.max((b.maxLon-b.minLon)*Math.cos(centerLat*Math.PI/180),(b.maxLat-b.minLat))*111320;return Math.max(24,Math.min(180,lengthM*840/(2.15*Math.max(meters,1))));}
function snapshotFingerprint(value:unknown){const text=JSON.stringify(value);let hash=2166136261;for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);return(hash>>>0).toString(16);}
function defaultSpacing(label:string){return /خرما|نخل|date|palm/i.test(label)?8:/موز|banana/i.test(label)?3.5:/مرکبات|citrus|پرتقال|لیمو/i.test(label)?5:6;}
export default function FarmMapBuilder({farmId,farm,crops,fields}:{farmId:string;farm:FarmLike;crops:CropLike[];fields:FieldLike[]}){
 const [items,setItems]=useState<Item[]>([]),[features,setFeatures]=useState<Feature[]>([]),[regionalFeatureCount,setRegionalFeatureCount]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(""),[selectedTree,setSelectedTree]=useState<Item|null>(null),[showObservationForm,setShowObservationForm]=useState(false),[observationType,setObservationType]=useState("general"),[observationSeverity,setObservationSeverity]=useState("moderate"),[observationDescription,setObservationDescription]=useState(""),[savingObservation,setSavingObservation]=useState(false),[observationNotice,setObservationNotice]=useState(""),[treeObservations,setTreeObservations]=useState<any[]>([]),[registeringTree,setRegisteringTree]=useState(false),[confirmingTree,setConfirmingTree]=useState(false);
 useEffect(()=>{
  let active=true;
  async function load(){
   setLoading(true);setError("");
   try{
    const [layoutResult,assetsResult,regionalFeaturesResult,treesResult]=await Promise.all([
     db.from("farm_map_layouts").select("layout").eq("farm_id",farmId).maybeSingle(),
     db.from("farm_assets").select("id,asset_type,asset_name,location,location_source,is_location_confirmed,metadata,status").eq("farm_id",farmId).eq("status","active").limit(500),
     db.from("farm_map_features").select("id,feature_type,geometry,geometry_source,is_geometry_confirmed,attributes,status").eq("farm_id",farmId).eq("geometry_source","openstreetmap").eq("status","active").limit(500),
     db.from("farm_trees").select("id,field_id,crop_cycle_id,tree_code,location,location_source,position_accuracy_m,is_location_confirmed,lifecycle_status,age_years,planting_date,metadata,notes").eq("farm_id",farmId).limit(2000)
    ]);
    if(layoutResult.error)throw layoutResult.error;
    const saved=layoutResult.data?.layout||{};
    if(assetsResult.error)throw new Error("دریافت دارایی‌های ثبت‌شده مزرعه ناموفق بود: "+assetsResult.error.message);
    if(regionalFeaturesResult.error)throw new Error("دریافت لایه GIS منطقه ناموفق بود: "+regionalFeaturesResult.error.message);
    const registeredAssets=assetsResult.data||[];
    if(treesResult.error)throw new Error("دریافت پرونده درختان مزرعه ناموفق بود: "+treesResult.error.message);
    const registeredTrees=treesResult.data||[];
    let regionalFeatures=regionalFeaturesResult.data||[];
    let regionalGisMeta=saved.regionalGis||null;
    const lastRegionalCheck=regionalGisMeta?.checkedAt?Date.parse(regionalGisMeta.checkedAt):0;
    // A temporary provider/network failure must never block this farm for 30 days.
    // Retry provider failures after 5 minutes, valid empty results after 24 hours,
    // and successful checks without imported rows after 30 days.
    const regionalRetryWindow=regionalGisMeta?.status==="provider_unavailable"?5*60*1000:regionalGisMeta?.status==="no_features_found"?24*60*60*1000:30*24*60*60*1000;
    const shouldRefreshRegionalGis=regionalFeatures.length===0&&(!lastRegionalCheck||Date.now()-lastRegionalCheck>regionalRetryWindow);
    if(shouldRefreshRegionalGis){
     try{
      const {data:gisData,error:gisError}=await db.functions.invoke("farm-regional-gis",{body:{farm_id:farmId}});
      regionalGisMeta={checkedAt:new Date().toISOString(),status:gisError?"provider_unavailable":String(gisData?.status||"checked"),code:gisError?"FUNCTION_INVOKE_FAILED":String(gisData?.code||""),insertedFeatures:Number(gisData?.inserted_features)||0};
      if(!gisError&&gisData?.ok===true){
       const refreshed=await db.from("farm_map_features").select("id,feature_type,geometry,geometry_source,is_geometry_confirmed,attributes,status").eq("farm_id",farmId).eq("geometry_source","openstreetmap").eq("status","active").limit(500);
       if(!refreshed.error)regionalFeatures=refreshed.data||[];
      }
     }catch(regionalGisError){console.warn("Regional GIS refresh deferred",regionalGisError);regionalGisMeta={checkedAt:new Date().toISOString(),status:"provider_unavailable",code:"CLIENT_INVOKE_FAILED",insertedFeatures:0};}
     // Persist the attempt even when the map fingerprint is unchanged; otherwise
     // a failed request can be repeated on every map load or a stale cooldown retained.
     if(active&&layoutResult.data){
      const {error:metaSaveError}=await db.from("farm_map_layouts").update({layout:{...saved,regionalGis:regionalGisMeta}}).eq("farm_id",farmId);
      if(metaSaveError)console.warn("Regional GIS retry metadata could not be saved",metaSaveError);
     }
    }
    setRegionalFeatureCount(regionalFeatures.length);
    const hasConfirmedKind=(kind:string)=>registeredAssets.some((asset:any)=>mapAssetKind(asset)===kind);
    const profile=farm.registration_profile?.conversation_registration||{};const sourceSnapshot={boundary:fields.map(field=>field.boundary),registeredAssets:registeredAssets.map((asset:any)=>({id:asset.id,asset_type:asset.asset_type,asset_name:asset.asset_name,location:asset.location,location_source:asset.location_source,is_location_confirmed:asset.is_location_confirmed,metadata:asset.metadata})),registeredTrees:registeredTrees.map((tree:any)=>({id:tree.id,tree_code:tree.tree_code,location:tree.location,location_source:tree.location_source,is_location_confirmed:tree.is_location_confirmed,lifecycle_status:tree.lifecycle_status,age_years:tree.age_years,planting_date:tree.planting_date,metadata:tree.metadata})),regionalFeatures:regionalFeatures.map((feature:any)=>({id:feature.id,feature_type:feature.feature_type,osm_id:feature.attributes?.osm_id,is_geometry_confirmed:feature.is_geometry_confirmed})),crops:crops.map(c=>({crop_id:c.crop_id,crop_label:c.crop_label,variety_label:c.variety_label,crop_role:c.crop_role,tree_age_years:c.tree_age_years,tree_count:c.tree_count,plant_spacing_m:c.plant_spacing_m,row_spacing_m:c.row_spacing_m,planted_area:(c as any).planted_area})),waterStructures:farm.water_structures?.length?farm.water_structures:(profile.water_structures||profile.farm?.water_structures||[]),irrigationSystems:farm.irrigation_systems||[],irrigationMethod:farm.irrigation_method||profile.farm?.irrigation_method||null,irrigationEquipment:farm.irrigation_equipment||profile.farm?.irrigation_equipment||[]};
    const sourceFingerprint=snapshotFingerprint(sourceSnapshot);
    if(saved.designMode==="hybrid-farm-maquette-v2"&&saved.sourceFingerprint===sourceFingerprint&&Array.isArray(saved.items)&&saved.items.length){
     if(active){setItems(saved.items as Item[]);setFeatures(Array.isArray(saved.features)?saved.features as Feature[]:[]);}
     return;
    }
    const generated:Item[]=[];
    // Render registered farm assets at their recorded coordinates before adding
    // concept buildings, so the real inventory is never silently replaced.
    const registeredMapItems:Item[]=registeredAssets.flatMap((asset:any)=>{
     const coordinates=geometryPoint(asset.location);
     const position=coordinates?geoToLayout(coordinates,fields):null;
     if(!coordinates||!position)return [];
     const kind=mapAssetKind(asset);
     if(kind==="sensor")return [];
     return [{id:"farm-asset-"+asset.id,kind,label:String(asset.asset_name||"دارایی ثبت‌شده مزرعه"),x:position.x,y:position.y,size:76,rotation:0,geo:{type:"Point",coordinates},source:asset.location_source||"farm_assets",placement_status:asset.is_location_confirmed?"confirmed":"proposed",source_record_table:"farm_assets",source_record_id:asset.id} as Item];
    });
    generated.push(...registeredMapItems);
    const registeredTreeItems:Item[]=registeredTrees.flatMap((tree:any)=>{const coordinates=geometryPoint(tree.location),position=coordinates?geoToLayout(coordinates,fields):null;if(!coordinates||!position)return [];const metadata=tree.metadata||{},label=String(metadata.variety_label||metadata.crop_label||metadata.species_name||metadata.species||metadata.crop_name||"درخت ثبت‌شده")+(tree.tree_code?" · "+tree.tree_code:"");return [{id:"farm-tree-"+tree.id,kind:"tree",label,x:position.x,y:position.y,size:Math.max(58,Math.min(96,62+(Number(tree.age_years)||0)*.35)),rotation:0,geo:{type:"Point",coordinates},source:tree.location_source||"farm_trees",placement_status:tree.is_location_confirmed?"confirmed":"proposed",source_record_table:"farm_trees",source_record_id:tree.id,treeCode:tree.tree_code||undefined,treeLifecycleStatus:tree.lifecycle_status,treeAgeYears:tree.age_years,treeFieldId:tree.field_id} as Item];});
    generated.push(...registeredTreeItems);
    const occupied:[number,number][]=registeredTreeItems.flatMap(item=>item.geo?.coordinates?[[item.geo.coordinates[0],item.geo.coordinates[1]] as [number,number]]:[]);
    let visualCount=0;
    const maxVisualTrees=420;
    const eligible=crops.filter(c=>c.crop_label||c.variety_label);
    for(let index=0;index<eligible.length&&visualCount<maxVisualTrees;index++){
     const crop=eligible[index],cropName=[crop.crop_label,crop.variety_label].filter(Boolean).join(" · ")||"درخت";
     const measuredLayout=Number(crop.tree_count)>0&&Number(crop.plant_spacing_m)>0&&Number(crop.row_spacing_m)>0;
     const label=measuredLayout?cropName:cropName+" · چیدمان نمایشی";
     const spacing=Number(crop.plant_spacing_m)||defaultSpacing(cropName),rowSpacing=Number(crop.row_spacing_m)||spacing;
     const farmAreaValue=Number(farm.total_area)||.1,totalAreaHa=!farm.area_unit||farm.area_unit==="hectare"||farm.area_unit==="ha"?farmAreaValue:farmAreaValue/10000;const areaHa=Number((crop as any).planted_area)>0?Number((crop as any).planted_area):Math.max(.01,totalAreaHa||.1)/Math.max(1,eligible.length);
     const estimated=Math.max(1,Math.floor(areaHa*10000/(spacing*rowSpacing)));
     const cropNames=[crop.crop_label,crop.variety_label].filter(Boolean).map(value=>String(value).toLocaleLowerCase());
     const registeredForCrop=registeredTrees.filter((tree:any)=>{const meta=tree.metadata||{},names=[meta.crop_label,meta.variety_label,meta.species_name,meta.species,meta.crop_name].filter(Boolean).map((value:any)=>String(value).toLocaleLowerCase());return cropNames.length>0&&names.some((name:string)=>cropNames.some(cropName=>name.includes(cropName)||cropName.includes(name)));}).length;
     const requested=Math.max(0,Math.min(1500,(Number(crop.tree_count)>0?Number(crop.tree_count):estimated)-registeredForCrop));if(!requested)continue;
     const points=generateTreeGrid(fields,requested,spacing,rowSpacing,occupied,[]);
     if(!points.length){const position={x:50+(index%3-1)*12,y:48+Math.floor(index/3)*8};generated.push({id:"maquette-"+farmId+"-"+index+"-preview",kind:crop.crop_role==="forage"||crop.crop_role==="cover_crop"?"crop":"tree",label,x:position.x,y:position.y,size:62,rotation:0,source:measuredLayout?"questionnaire_data":"sarina_concept_design",placement_status:"proposed",treeAgeYears:Number(crop.tree_age_years)||null,treeFieldId:fields[0]?.id||null});visualCount++;continue;}
     const remaining=maxVisualTrees-visualCount,step=points.length>remaining?points.length/remaining:1;
     const selectedPoints=points.length>remaining?Array.from({length:remaining},(_,sampleIndex)=>points[Math.floor(sampleIndex*step)]):points;
     selectedPoints.forEach((point,treeIndex)=>{
      const position=geoToLayout(point,fields);if(!position)return;
      generated.push({id:"maquette-"+farmId+"-"+index+"-"+treeIndex,kind:crop.crop_role==="forage"||crop.crop_role==="cover_crop"?"crop":"tree",label,x:position.x,y:position.y,size:crop.crop_role==="forage"||crop.crop_role==="cover_crop"?42:Math.max(54,Math.min(86,58+(Number(crop.tree_age_years)||0)*.35)),rotation:(treeIndex%7)*7,geo:{type:"Point",coordinates:point},source:"questionnaire_data",placement_status:"proposed",treeAgeYears:Number(crop.tree_age_years)||null,treeFieldId:fields[0]?.id||null});
      occupied.push(point);
     });
     visualCount+=selectedPoints.length;
    }
    const generatedFeatures:Feature[]=regionalFeatures.flatMap((row:any)=>{
     const geometry=readGeometry(row.geometry),paths=geometryPaths(geometry);
     if(!paths.length)return [];
     const label=String(row.attributes?.name||(row.feature_type==="farm_route"?"راه ثبت‌شده در نقشه منطقه":row.feature_type==="drain"?"آبراهه زهکش ثبت‌شده":"آبراهه ثبت‌شده در نقشه منطقه"));
     return [{id:"osm-feature-"+row.id,kind:mapFeatureKind(row.feature_type),label,geo:geometry,source:"openstreetmap",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id} as Feature];
    });
    const structures=Array.isArray(farm.water_structures)&&farm.water_structures.length?farm.water_structures:(Array.isArray(profile.water_structures)?profile.water_structures:Array.isArray(profile.farm?.water_structures)?profile.farm.water_structures:[]);
    structures.forEach((water:any,index:number)=>{
     const position={x:82-(index%2)*14,y:20+Math.floor(index/2)*15};
     const rawArea=Number(water?.area)||0,area=water?.area_unit==="hectare"?rawArea*10000:rawArea;
     const size=area>0?Math.max(72,Math.min(150,Math.sqrt(area)*3)):86;
     generated.push({id:"maquette-"+farmId+"-water-"+index,kind:"pond",label:String(water?.name||water?.type||"استخر آب"),x:position.x,y:position.y,size,rotation:0,source:"questionnaire_data",placement_status:"proposed",width_m:Math.sqrt(Math.max(area,25)),length_m:Math.sqrt(Math.max(area,25))});
    });
    const irrigation=Array.isArray(farm.irrigation_systems)?farm.irrigation_systems:[];const irrigationMethod=farm.irrigation_method||profile.farm?.irrigation_method||null;const irrigationEquipment=farm.irrigation_equipment||profile.farm?.irrigation_equipment||[];const irrigationRows=irrigation.length?irrigation:irrigationMethod||irrigationEquipment.length?[{method:irrigationMethod||irrigationEquipment.join("، ")}]:[];
    if(irrigationRows.length){
     const rows=Math.min(3,Math.max(1,irrigationRows.length));
     for(let i=0;i<rows;i++){
      const y=42+i*9;
      generatedFeatures.push({id:"maquette-"+farmId+"-irrigation-"+i,kind:"irrigation",label:String(irrigationRows[i]?.method||irrigationRows[i]?.irrigation_method||"مسیر آبیاری"),points:[{x:16,y},{x:84,y}],source:"illustrative_auto_design",placement_status:"proposed"});
     }
    }
    // Complete the real farm data with a clearly-labelled SARINA concept design.
    // These are suggestions, never claims that the structures already exist.
    const conceptItems:Item[]=[];
    const conceptFeatures:Feature[]=[];
    if(fields.length){
     const addConcept=(id:string,kind:string,label:string,x:number,y:number,size:number)=>{
      if(kind==="house"&&hasConfirmedKind("house"))return;
      if(kind==="warehouse"&&hasConfirmedKind("warehouse"))return;
      if(kind==="greenhouse"&&hasConfirmedKind("greenhouse"))return;
      if(kind==="pump"&&hasConfirmedKind("pump"))return;
      conceptItems.push({id:"concept-"+farmId+"-"+id,kind,label,x,y,size,rotation:0,source:"sarina_concept_design",placement_status:"proposed"});
     };
     addConcept("farmhouse","house","خانه باغ · پیشنهاد SARINA",17,79,78);
     addConcept("store","warehouse","انبار و محل نگهداری · پیشنهادی",34,83,72);
     if(irrigationRows.length||structures.length)addConcept("pump","pump","ایستگاه پمپاژ · جانمایی پیشنهادی",80,76,58);
     addConcept("nursery","greenhouse","گلخانه کوچک / نهالستان · پیشنهادی",67,87,62);
     // A service access lane and perimeter treatment enrich the maquette without
     // claiming that surveyed roads or fences exist on the ground.
     conceptFeatures.push(
      {id:"concept-"+farmId+"-access-road",kind:"dirt_road",label:"مسیر دسترسی پیشنهادی",points:[{x:8,y:91},{x:92,y:91}],source:"sarina_concept_design",placement_status:"proposed"},
      {id:"concept-"+farmId+"-perimeter",kind:"fence",label:"حریم پیرامونی پیشنهادی",points:[{x:7,y:8},{x:93,y:8},{x:93,y:92},{x:7,y:92},{x:7,y:8}],source:"sarina_concept_design",placement_status:"proposed"}
     );
     // Decorative edge planting is intentionally separate from counted orchard trees.
     for(let i=0;i<10;i++){
      const x=11+i*8.6;
      conceptItems.push({id:"concept-"+farmId+"-landscape-"+i,kind:"tree",label:"درختچه فضای سبز پیشنهادی",x,y:i%2?13:87,size:42,rotation:0,source:"sarina_concept_design",placement_status:"proposed"});
     }
    }
    generated.push(...conceptItems);
    generatedFeatures.push(...conceptFeatures);
    const generatedAt=new Date().toISOString();
    const previousMaquettes=Array.isArray(saved.previousMaquettes)?saved.previousMaquettes.slice(-9):[];
    const previousSnapshot=saved.designMode==="hybrid-farm-maquette-v2"||saved.designMode==="aspirational-maquette-v1"?{generatedAt:saved.generatedAt,sourceFingerprint:saved.sourceFingerprint,items:saved.items,features:saved.features}:null;
    const initialMaquette=saved.initialMaquette||(previousSnapshot||{generatedAt,sourceFingerprint,items:generated,features:generatedFeatures});
    const payload={version:8,designMode:"hybrid-farm-maquette-v2",visualStatus:"hybrid_real_dossier_plus_proposed_design",source:"farmer_questionnaire_and_field_boundary",generatedAt,sourceFingerprint,sourceSnapshot,boundarySource:"farm_fields",regionalGis:regionalGisMeta,items:generated,features:generatedFeatures,initialMaquette,previousMaquettes:previousSnapshot?[...previousMaquettes,previousSnapshot]:previousMaquettes,legacyLayout:saved.designMode==="aspirational-maquette-v1"?saved.legacyLayout:(Object.keys(saved).length?saved:undefined)};
    if(active){setItems(generated);setFeatures(generatedFeatures);}
    const {error:saveError}=await db.from("farm_map_layouts").upsert({farm_id:farmId,layout:payload,updated_by_auth_user_id:(await db.auth.getUser()).data?.user?.id??null},{onConflict:"farm_id"});
    if(saveError)throw new Error("ماکت ساخته شد اما ذخیره پایدار آن انجام نشد: "+saveError.message);
   }catch(e){if(active)setError(e instanceof Error?e.message:"ساخت ماکت سه‌بعدی انجام نشد.");}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[farmId,fields,crops,farm]);
 useEffect(()=>{let active=true;if(!selectedTree?.source_record_id){setTreeObservations([]);return()=>{active=false;};}void db.from("farm_observations").select("id,observation_type,observed_at,description,severity").eq("farm_id",farmId).eq("tree_id",selectedTree.source_record_id).order("observed_at",{ascending:false}).limit(5).then(({data}:any)=>{if(active)setTreeObservations(data||[]);});return()=>{active=false;};},[farmId,selectedTree?.source_record_id]);
 const registerSelectedTree=async()=>{if(!selectedTree?.geo?.coordinates)return;setRegisteringTree(true);setObservationNotice("");try{const [longitude,latitude]=selectedTree.geo.coordinates,treeCode="SAR-"+farmId.slice(0,6).toUpperCase()+"-"+selectedTree.id.replace(/[^a-zA-Z0-9]/g,"").slice(-12).toUpperCase(),{data,error:insertError}=await db.from("farm_trees").insert({farm_id:farmId,field_id:selectedTree.treeFieldId||null,tree_code:treeCode,location:`SRID=4326;POINT(${longitude} ${latitude})`,location_source:"sarina_estimated",is_location_confirmed:false,lifecycle_status:"unknown",age_years:Number(selectedTree.treeAgeYears)>0?Number(selectedTree.treeAgeYears):null,age_source:Number(selectedTree.treeAgeYears)>0?"farmer_reported":null,age_observed_at:Number(selectedTree.treeAgeYears)>0?new Date().toISOString():null,metadata:{species_name:selectedTree.label,source:"sarina_questionnaire_grid",source_layout_item_id:selectedTree.id,source_asset_id:selectedTree.source_record_table==="farm_assets"?selectedTree.source_record_id:null,placement_status:"proposed",position_confidence:"estimated"}}).select("id,tree_code").single();if(insertError)throw insertError;setSelectedTree(previous=>previous?{...previous,source_record_table:"farm_trees",source_record_id:data.id,treeCode:data.tree_code,treeLifecycleStatus:"unknown",placement_status:"proposed"}:previous);setItems(previous=>previous.map(item=>item.id===selectedTree.id?{...item,source_record_table:"farm_trees",source_record_id:data.id,treeCode:data.tree_code,treeLifecycleStatus:"unknown",placement_status:"proposed"}:item));setObservationNotice("پرونده مستقل درخت ایجاد شد؛ موقعیت فعلاً تخمینی است و هنوز تأیید نشده.");}catch(error){setObservationNotice("ایجاد پرونده درخت انجام نشد: "+(error instanceof Error?error.message:String(error)));}finally{setRegisteringTree(false);}};
 const confirmSelectedTree=async()=>{if(!selectedTree?.source_record_id)return;setConfirmingTree(true);setObservationNotice("");try{const confirmedAt=new Date().toISOString(),{error:updateError}=await db.from("farm_trees").update({is_location_confirmed:true,location_confirmed_at:confirmedAt,location_source:"farmer_pin"}).eq("id",selectedTree.source_record_id).eq("farm_id",farmId);if(updateError)throw updateError;setSelectedTree(previous=>previous?{...previous,placement_status:"confirmed",source:"farmer_pin"}:previous);setItems(previous=>previous.map(item=>item.id===selectedTree.id?{...item,placement_status:"confirmed",source:"farmer_pin"}:item));setObservationNotice("موقعیت این درخت توسط کشاورز تأیید شد.");}catch(error){setObservationNotice("تأیید موقعیت انجام نشد: "+(error instanceof Error?error.message:String(error)));}finally{setConfirmingTree(false);}};
 const saveTreeObservation=async()=>{if(!selectedTree?.geo?.coordinates||!observationDescription.trim())return;setSavingObservation(true);setObservationNotice("");try{const [longitude,latitude]=selectedTree.geo.coordinates,{data:insertedObservation,error:insertError}=await db.from("farm_observations").insert({farm_id:farmId,field_id:selectedTree.treeFieldId||null,tree_id:selectedTree.source_record_id||null,observation_type:observationType,observed_at:new Date().toISOString(),description:observationDescription.trim(),severity:observationSeverity,location_latitude:latitude,location_longitude:longitude,location:`SRID=4326;POINT(${longitude} ${latitude})`}).select("id,observation_type,observed_at,description,severity").single();if(insertError)throw insertError;if(insertedObservation)setTreeObservations(previous=>[insertedObservation,...previous].slice(0,5));setObservationDescription("");setShowObservationForm(false);setObservationNotice("مشاهده با موفقیت به پرونده همین درخت متصل شد.");}catch(error){setObservationNotice("ثبت مشاهده انجام نشد: "+(error instanceof Error?error.message:String(error)));}finally{setSavingObservation(false);}};
 return <div aria-label="ماکت سه‌بعدی آرمانی مزرعه" style={{position:"absolute",inset:0,zIndex:8,pointerEvents:"none"}}>
  <div style={{position:"absolute",inset:0,pointerEvents:"auto"}}><FarmTerrain3D compact fields={fields} items={items} features={features} tools={[]} onSelectItem={item=>{setSelectedTree(item?.kind==="tree"?item:null);setShowObservationForm(false);setObservationNotice("");}}/></div>
  {selectedTree&&<div style={{position:"absolute",right:12,bottom:12,zIndex:18,maxWidth:"min(300px,calc(100% - 24px))",maxHeight:"70%",overflowY:"auto",padding:"11px 13px",borderRadius:14,background:"#17251def",border:"1px solid #78a987",boxShadow:"0 8px 26px #0005",color:"#f5f7ef",pointerEvents:"auto",direction:"rtl"}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}><b style={{fontSize:12}}>پرونده مکانی درخت</b><button type="button" onClick={()=>setSelectedTree(null)} aria-label="بستن پرونده درخت" style={{border:0,background:"transparent",color:"#fff",fontSize:18}}>×</button></div><div style={{fontSize:13,fontWeight:800,marginTop:5}}>{selectedTree.label}</div><div style={{display:"flex",gap:10,flexWrap:"wrap",fontSize:10,color:"#c4d7c8",marginTop:7}}>{selectedTree.treeCode&&<span>کد: {selectedTree.treeCode}</span>}{selectedTree.treeAgeYears!==null&&selectedTree.treeAgeYears!==undefined&&<span>سن: {selectedTree.treeAgeYears} سال</span>}<span>وضعیت: {selectedTree.treeLifecycleStatus==="alive"?"زنده":selectedTree.treeLifecycleStatus==="dead"?"خشک‌شده":selectedTree.treeLifecycleStatus==="removed"?"حذف‌شده":"نیازمند بررسی"}</span><span>{selectedTree.placement_status==="confirmed"?"موقعیت تأییدشده":"موقعیت پیشنهادی"}</span></div><div style={{fontSize:10,color:"#9db8a4",marginTop:6}}>جانمایی تخمینی تا زمان تأیید کشاورز، مختصات قطعی درخت محسوب نمی‌شود.</div>{selectedTree.source_record_table!=="farm_trees"?<button type="button" disabled={registeringTree||!selectedTree.geo?.coordinates} onClick={registerSelectedTree} style={{marginTop:9,border:0,borderRadius:9,padding:"7px 10px",background:"#2c7548",color:"#fff",fontSize:11,fontWeight:800,opacity:registeringTree||!selectedTree.geo?.coordinates?0.55:1}}>{registeringTree?"در حال ایجاد پرونده…":"ایجاد پرونده مستقل این درخت"}</button>:<><button type="button" disabled={selectedTree.placement_status==="confirmed"||confirmingTree} onClick={confirmSelectedTree} style={{marginTop:9,border:0,borderRadius:9,padding:"7px 10px",background:"#315e45",color:"#fff",fontSize:11,fontWeight:800,opacity:selectedTree.placement_status==="confirmed"||confirmingTree?0.55:1}}>{selectedTree.placement_status==="confirmed"?"موقعیت تأیید شده":confirmingTree?"در حال تأیید…":"تأیید موقعیت این درخت"}</button><button type="button" onClick={()=>{setShowObservationForm(v=>!v);setObservationNotice("");}} style={{marginTop:7,border:0,borderRadius:9,padding:"7px 10px",background:"#2c7548",color:"#fff",fontSize:11,fontWeight:800}}>ثبت مشاهده یا مشکل برای این درخت</button></>}{selectedTree.source_record_table==="farm_trees"&&showObservationForm&&<div style={{display:"grid",gap:7,marginTop:8}}><select value={observationType} onChange={e=>setObservationType(e.target.value)} style={{width:"100%",padding:7,borderRadius:8,border:"1px solid #718a78",background:"#f5f7ef",color:"#24352a"}}><option value="general">مشاهده عمومی</option><option value="disease">بیماری</option><option value="pest">آفت</option><option value="water_stress">تنش آبی</option><option value="nutrient_deficiency">کمبود عناصر غذایی</option><option value="growth">رشد و وضعیت ظاهری</option><option value="weather_damage">خسارت جوی</option><option value="soil_condition">وضعیت خاک اطراف</option></select><select value={observationSeverity} onChange={e=>setObservationSeverity(e.target.value)} style={{width:"100%",padding:7,borderRadius:8,border:"1px solid #718a78",background:"#f5f7ef",color:"#24352a"}}><option value="low">شدت کم</option><option value="moderate">شدت متوسط</option><option value="high">شدت زیاد</option><option value="critical">بحرانی</option><option value="unknown">نامشخص</option></select><textarea value={observationDescription} onChange={e=>setObservationDescription(e.target.value)} placeholder="شرح مشکل یا مشاهده این درخت…" rows={3} style={{width:"100%",boxSizing:"border-box",padding:8,borderRadius:8,border:"1px solid #718a78",background:"#f5f7ef",color:"#24352a",resize:"vertical"}}/><button type="button" disabled={savingObservation||!observationDescription.trim()} onClick={saveTreeObservation} style={{border:0,borderRadius:9,padding:8,background:"#21834f",color:"#fff",fontWeight:800,opacity:savingObservation||!observationDescription.trim()?0.55:1}}>{savingObservation?"در حال ثبت…":"ذخیره در پرونده درخت"}</button></div>}{treeObservations.length>0&&<div style={{marginTop:9,paddingTop:8,borderTop:"1px solid #536a58"}}><b style={{fontSize:10,color:"#d4e5d7"}}>آخرین مشاهده‌های ثبت‌شده</b>{treeObservations.map((observation:any)=><div key={observation.id} style={{marginTop:6,padding:"6px 7px",borderRadius:8,background:"#ffffff12"}}><div style={{fontSize:9,color:"#a9c8b0"}}>{new Date(observation.observed_at).toLocaleString("fa-IR")} · {observation.severity==="critical"?"بحرانی":observation.severity==="high"?"زیاد":observation.severity==="low"?"کم":"متوسط"}</div><div style={{fontSize:10,marginTop:3}}>{observation.description}</div></div>)}</div>}{observationNotice&&<div role="status" style={{fontSize:10,color:"#bde8c7",marginTop:7}}>{observationNotice}</div>}</div>}
  <FarmProductivityMapIndicator farmId={farmId}/>
  <div style={{position:"absolute",top:9,right:9,zIndex:12,padding:"5px 10px",borderRadius:999,background:"#10251dcc",color:"#fff",fontSize:10,fontWeight:700}}>ماکت ترکیبی · داده‌های پرونده + مسیرهای GIS منطقه + طراحی پیشنهادی SARINA</div>
  {regionalFeatureCount>0&&<div style={{position:"absolute",top:36,right:9,zIndex:12,padding:"3px 8px",borderRadius:8,background:"#ffffffdf",color:"#365b46",fontSize:9,fontWeight:700}}>© OpenStreetMap contributors · مسیرهای منطقه‌ای پیشنهادی و نیازمند تأیید</div>}
  {loading&&<div role="status" style={{position:"absolute",bottom:8,right:8,zIndex:12,padding:"5px 9px",borderRadius:9,background:"#10251dcc",color:"#fff",fontSize:11}}>در حال طراحی ماکت مزرعه…</div>}
  {error&&<div role="status" style={{position:"absolute",bottom:8,right:8,zIndex:12,padding:"5px 9px",borderRadius:9,background:"#4a2525e8",color:"#fff",fontSize:11}}>{error}</div>}
 </div>;
}
const specialistMapTools=[{kind:"drainage",label:"مسیر زهکش پیشنهادی",emoji:"💧",source:"specialist_drawn"},{kind:"irrigation",label:"مسیر اصلاح آبیاری",emoji:"🚰",source:"specialist_drawn"},{kind:"road",label:"مسیر دسترسی و عملیات",emoji:"🛤️",source:"specialist_drawn"},{kind:"action_zone",label:"محدوده اقدام تخصصی",emoji:"▧",source:"specialist_drawn"}];
export function FarmMapLayoutPreview({farmId,fields,specialistActions=false}:{farmId:string;fields:FieldLike[];specialistActions?:boolean}){
 const [items,setItems]=useState<Item[]>([]),[features,setFeatures]=useState<Feature[]>([]),[selectedTree,setSelectedTree]=useState<Item|null>(null),[treeObservations,setTreeObservations]=useState<any[]>([]),[drawingAction,setDrawingAction]=useState(false),[actionNotice,setActionNotice]=useState(""),[savingAction,setSavingAction]=useState(false);
useEffect(()=>{let active=true;if(!selectedTree?.source_record_id){setTreeObservations([]);return()=>{active=false;};}void db.from("farm_observations").select("id,observation_type,observed_at,description,severity").eq("farm_id",farmId).eq("tree_id",selectedTree.source_record_id).order("observed_at",{ascending:false}).limit(5).then(({data}:any)=>{if(active)setTreeObservations(data||[]);});return()=>{active=false;};},[farmId,selectedTree?.source_record_id]);
  useEffect(()=>{
  let active=true;
  async function load(){
   const [layoutResult,assetResult,featureResult,treeResult]=await Promise.all([
    db.from("farm_map_layouts").select("layout").eq("farm_id",farmId).maybeSingle(),
    db.from("farm_assets").select("id,asset_type,asset_name,location,location_source,is_location_confirmed,metadata,status").eq("farm_id",farmId).eq("status","active").limit(2000),
    db.from("farm_map_features").select("id,feature_type,geometry,geometry_source,is_geometry_confirmed,width_m,length_m,attributes,status,related_tree_id,related_observation_id,action_status").eq("farm_id",farmId).eq("status","active").limit(1000),
    db.from("farm_trees").select("id,field_id,crop_cycle_id,tree_code,location,location_source,position_accuracy_m,is_location_confirmed,lifecycle_status,age_years,planting_date,metadata,notes").eq("farm_id",farmId).limit(2000)
   ]);
   if(!active||layoutResult.error)return;
   const layout=layoutResult.data?.layout||{};
   const registeredTreeRows=treeResult.data||[];
   const savedItems=(Array.isArray(layout.items)?layout.items:[]).map((item:any)=>{const coordinates=item.geo?.type==="Point"?item.geo.coordinates:layoutToGeo(item,fields),matchedTree=item.kind==="tree"&&coordinates?registeredTreeRows.find((tree:any)=>{const point=geometryPoint(tree.location);return point&&Math.abs(point[0]-coordinates[0])<1e-8&&Math.abs(point[1]-coordinates[1])<1e-8;}):null;return {...item,geo:coordinates?{type:"Point",coordinates}:undefined,...(matchedTree?{source_record_table:"farm_trees",source_record_id:matchedTree.id,treeCode:matchedTree.tree_code||undefined,treeLifecycleStatus:matchedTree.lifecycle_status,treeAgeYears:matchedTree.age_years,treeFieldId:matchedTree.field_id}:{})};});
   const savedFeatures=(Array.isArray(layout.features)?layout.features:[]).map((feature:any)=>{const coordinates=feature.geo?.type?null:Array.isArray(feature.points)?feature.points.map((point:any)=>layoutToGeo(point,fields)).filter(Boolean):[];return {...feature,geo:feature.geo||(coordinates.length>1?{type:"LineString",coordinates}:undefined)};});
   const knownTreeIds=new Set(savedItems.filter((item:any)=>item.source_record_table==="farm_trees").map((item:any)=>item.source_record_id));
   const treeItems:Item[]=(treeResult.data||[]).flatMap((tree:any)=>{if(knownTreeIds.has(tree.id))return [];const coordinates=geometryPoint(tree.location),position=coordinates?geoToLayout(coordinates,fields):null;if(!coordinates||!position)return [];const metadata=tree.metadata||{},label=String(metadata.variety_label||metadata.crop_label||metadata.species_name||metadata.species||metadata.crop_name||"درخت ثبت‌شده")+(tree.tree_code?" · "+tree.tree_code:"");return [{id:"farm-tree-"+tree.id,kind:"tree",label,x:position.x,y:position.y,size:Math.max(58,Math.min(96,62+(Number(tree.age_years)||0)*.35)),rotation:0,geo:{type:"Point",coordinates},source:tree.location_source||"farm_trees",placement_status:tree.is_location_confirmed?"confirmed":"proposed",source_record_table:"farm_trees",source_record_id:tree.id,treeCode:tree.tree_code||undefined,treeLifecycleStatus:tree.lifecycle_status,treeAgeYears:tree.age_years,treeFieldId:tree.field_id} as Item];});
   const knownAssetIds=new Set(savedItems.filter((item:any)=>item.source_record_table==="farm_assets").map((item:any)=>item.source_record_id));
   const assetItems=(assetResult.data||[]).flatMap((row:any)=>{if(knownAssetIds.has(row.id))return [];const coordinates=geometryPoint(row.location),position=coordinates?geoToLayout(coordinates,fields):null;if(!coordinates||!position)return [];return [{id:"farm-asset-"+row.id,kind:mapAssetKind(row),label:String(row.asset_name||"دارایی مزرعه"),x:position.x,y:position.y,size:76,rotation:0,geo:{type:"Point",coordinates},source:row.location_source||"farmer_pin",placement_status:row.is_location_confirmed?"confirmed":"proposed",source_record_table:"farm_assets",source_record_id:row.id}];});
   const knownFeatureIds=new Set([...savedFeatures.filter((feature:any)=>feature.source_record_table==="farm_map_features").map((feature:any)=>feature.source_record_id),...savedItems.filter((item:any)=>item.source_record_table==="farm_map_features").map((item:any)=>item.source_record_id)]);
   const featureItems:Item[]=[],featureLines:Feature[]=[];
   for(const row of featureResult.data||[]){if(knownFeatureIds.has(row.id))continue;const geometry=readGeometry(row.geometry),paths=geometryPaths(geometry),label=String(row.attributes?.name||row.attributes?.label||"عارضه نقشه");if(paths.length){featureLines.push({id:"farm-feature-"+row.id,kind:mapFeatureKind(row.feature_type),label,geo:geometry,source:row.geometry_source||"farmer_drawn",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id});continue;}const center=geometryCenter(geometry),position=center?geoToLayout(center,fields):null;if(!center||!position)continue;const kind=row.feature_type==="pond"||row.feature_type==="reservoir"?"pond":row.feature_type==="greenhouse"?"greenhouse":row.feature_type==="building"?"house":row.feature_type==="crop_plot"?"crop":null;if(!kind)continue;const width=Number(row.width_m)||5,length=Number(row.length_m)||5;featureItems.push({id:"farm-feature-"+row.id,kind,label,x:position.x,y:position.y,size:sizeForMeters(Math.max(width,length),fields),rotation:0,geo:{type:"Point",coordinates:center},source:row.geometry_source||"farmer_drawn",placement_status:row.is_geometry_confirmed?"confirmed":"proposed",source_record_table:"farm_map_features",source_record_id:row.id,width_m:width,length_m:length});}
   if(active){setItems([...savedItems,...treeItems,...assetItems,...featureItems]);setFeatures([...savedFeatures,...featureLines]);}
  }
  void load();
  return()=>{active=false;};
 },[farmId,fields]);
 const productivityItems=items.filter(item=>item.kind==="productivity");
 const mapItems=items.filter(item=>item.kind!=="productivity");
 return <><div style={{position:"absolute",inset:0,zIndex:8,pointerEvents:"none"}}><FarmTerrain3D compact fields={fields} items={mapItems} features={features} tools={[]} onSelectItem={item=>setSelectedTree(item?.kind==="tree"?item:null)}/></div>{selectedTree&&<div style={{position:"absolute",right:12,bottom:12,zIndex:18,maxWidth:"min(290px,calc(100% - 24px))",maxHeight:"60%",overflowY:"auto",padding:"11px 13px",borderRadius:14,background:"#17251def",border:"1px solid #78a987",boxShadow:"0 8px 26px #0005",color:"#f5f7ef",pointerEvents:"auto",direction:"rtl"}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}><b style={{fontSize:12}}>پرونده مکانی درخت</b><button type="button" onClick={()=>setSelectedTree(null)} aria-label="بستن پرونده درخت" style={{border:0,background:"transparent",color:"#fff",fontSize:18}}>×</button></div><div style={{fontSize:13,fontWeight:800,marginTop:5}}>{selectedTree.label}</div><div style={{display:"flex",gap:10,flexWrap:"wrap",fontSize:10,color:"#c4d7c8",marginTop:7}}>{selectedTree.treeCode&&<span>کد: {selectedTree.treeCode}</span>}{selectedTree.treeAgeYears!==null&&selectedTree.treeAgeYears!==undefined&&<span>سن: {selectedTree.treeAgeYears} سال</span>}<span>وضعیت: {selectedTree.treeLifecycleStatus==="alive"?"زنده":selectedTree.treeLifecycleStatus==="dead"?"خشک‌شده":selectedTree.treeLifecycleStatus==="removed"?"حذف‌شده":"نیازمند بررسی"}</span><span>{selectedTree.placement_status==="confirmed"?"موقعیت تأییدشده":"موقعیت پیشنهادی"}</span></div>{treeObservations.length>0&&<div style={{marginTop:9,paddingTop:8,borderTop:"1px solid #536a58"}}><b style={{fontSize:10,color:"#d4e5d7"}}>آخرین مشاهده‌های ثبت‌شده</b>{treeObservations.map((observation:any)=><div key={observation.id} style={{marginTop:6,padding:"6px 7px",borderRadius:8,background:"#ffffff12"}}><div style={{fontSize:9,color:"#a9c8b0"}}>{new Date(observation.observed_at).toLocaleString("fa-IR")} · {observation.severity==="critical"?"بحرانی":observation.severity==="high"?"زیاد":observation.severity==="low"?"کم":"متوسط"}</div><div style={{fontSize:10,marginTop:3}}>{observation.description}</div></div>)}</div>}<div style={{fontSize:10,color:"#9db8a4",marginTop:7}}>نمای متخصص فقط‌خواندنی است؛ تغییرات مکانی و ثبت گزارش از کارتابل کشاورز انجام می‌شود.</div></div>}{productivityItems.map(item=><FarmProductivityMapIndicator key={item.id} farmId={farmId} position={{x:item.x,y:item.y}}/>)}</>;
}
