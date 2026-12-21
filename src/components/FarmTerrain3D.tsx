import {useEffect,useMemo,useRef,useState} from "react";
import {X} from "lucide-react";
import { adaptFarmAssetToTerrain3D } from "../engine/assets/farmTerrain3DAdapter";
import { distanceToPath, keepPointOutsidePaths } from "../engine/terrain/drainageGeometry.js";

type FieldLike={field_name:string;boundary:any};
type FarmItem={id:string;kind:string;label:string;x:number;y:number;size:number;rotation:number;geo?:{type:"Point";coordinates:[number,number]};source?:string;placement_status?:"proposed"|"confirmed";location_hint?:string;source_record_table?:"farm_assets"|"farm_map_features"|"farm_trees";source_record_id?:string;treeCode?:string;treeLifecycleStatus?:string;treeAgeYears?:number|null;treeFieldId?:string|null};
type FarmFeature={id:string;kind:string;label:string;points?:{x:number;y:number}[];x?:number;y?:number;w?:number;h?:number;geo?:{type:"LineString"|"MultiLineString"|"Polygon"|"MultiPolygon";coordinates:any};source?:string;placement_status?:"proposed"|"confirmed";location_hint?:string};
type AssetPlacement={id?:string;assetId?:string;kind:string;label?:string;x:number;z:number;size:number;rotation:number};
type P2={x:number;z:number};
type P3=[number,number,number];
const FARM_MAP_SCALE=3.7;
// Presentation-only widening prevents long, narrow parcels from collapsing into a thin strip.
// Adaptive presentation-only aspect correction: expand whichever parcel dimension is shorter, regardless of orientation.
// Geographic measurements stay untouched; all geometry and pointer inversion share this transform.
function farmDisplayAspect(width:number,depth:number){const safeWidth=Math.max(width,1e-10),safeDepth=Math.max(depth,1e-10),ratio=Math.min(safeWidth,safeDepth)/Math.max(safeWidth,safeDepth),targetRatio=1.05,stretch=Math.max(1,Math.pow(targetRatio/Math.max(ratio,1e-8),.9));return width<depth?{x:stretch,z:1}:{x:1,z:stretch};}
type ApproximateFarmLocation={latitude:number;longitude:number;label?:string;source?:string;precision?:string;confidence?:string};

function parseRings(fields:FieldLike[]):P2[][] {
 const rings:P2[][]=[];
 for(const field of fields){
  try{
   const g=typeof field.boundary==="string"?JSON.parse(field.boundary):field.boundary;
   const polygons=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];
   for(const poly of polygons){
    const raw=poly?.[0]||[];
    if(raw.length<4)continue;
    const ring=raw.slice(0,-1).map((p:any)=>({x:Number(p[0]),z:Number(p[1])})).filter((p:P2)=>Number.isFinite(p.x)&&Number.isFinite(p.z));
    if(ring.length>=3)rings.push(ring);
   }
  }catch{}
 }
 if(!rings.length)return [];
 const all=rings.flat(),minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x)),minZ=Math.min(...all.map(p=>p.z)),maxZ=Math.max(...all.map(p=>p.z));
 const centerLat=(minZ+maxZ)/2,cosLat=Math.max(.1,Math.cos(centerLat*Math.PI/180)),width=(maxX-minX)*cosLat,depth=maxZ-minZ,scale=FARM_MAP_SCALE/Math.max(width,depth,1e-8),aspect=farmDisplayAspect(width,depth);
 return rings.map(r=>r.map(p=>({x:(p.x-(minX+maxX)/2)*cosLat*scale*aspect.x,z:(p.z-(minZ+maxZ)/2)*scale*aspect.z})));
}
function rotateFarmPoint(p:P2,rotation:number):P2{const cs=Math.cos(rotation),sn=Math.sin(rotation);return {x:p.x*cs-p.z*sn,z:p.x*sn+p.z*cs};}
function farmOrientationRotation(rings:P2[][]){
 const ring=rings[0]||[];if(ring.length<3)return 0;
 const center=ring.reduce((a,p)=>({x:a.x+p.x/ring.length,z:a.z+p.z/ring.length}),{x:0,z:0});
 let xx=0,zz=0,xz=0;
 for(const p of ring){const x=p.x-center.x,z=p.z-center.z;xx+=x*x;zz+=z*z;xz+=x*z;}
 xx/=ring.length;zz/=ring.length;xz/=ring.length;
 const trace=xx+zz,disc=Math.sqrt(Math.max(0,(xx-zz)*(xx-zz)+4*xz*xz)),major=(trace+disc)/2,minor=(trace-disc)/2;
 if(major<=1e-12||major/Math.max(minor,1e-12)<1.12)return 0;
 const theta=.5*Math.atan2(2*xz,xx-zz);
 let rotation=Math.PI/2-theta;
 while(rotation>Math.PI/2)rotation-=Math.PI;
 while(rotation< -Math.PI/2)rotation+=Math.PI;
 return rotation;
}
function area(poly:P2[]){let a=0;for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length];a+=p.x*q.z-q.x*p.z;}return a/2;}
function triangulate(poly:P2[]):number[]{
 const ids=poly.map((_,i)=>i);if(area(poly)<0)ids.reverse();
 const out:number[]=[];let guard=0;
 const cross=(a:P2,b:P2,c:P2)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
 const inTri=(p:P2,a:P2,b:P2,c:P2)=>{const x=cross(a,b,p),y=cross(b,c,p),z=cross(c,a,p);return x>=-1e-9&&y>=-1e-9&&z>=-1e-9;};
 while(ids.length>3&&guard++<poly.length*poly.length){
  let cut=false;
  for(let i=0;i<ids.length;i++){
   const ia=ids[(i+ids.length-1)%ids.length],ib=ids[i],ic=ids[(i+1)%ids.length],a=poly[ia],b=poly[ib],c=poly[ic];
   if(cross(a,b,c)<=1e-10)continue;
   if(ids.some(id=>id!==ia&&id!==ib&&id!==ic&&inTri(poly[id],a,b,c)))continue;
   out.push(ia,ib,ic);ids.splice(i,1);cut=true;break;
  }
  if(!cut)break;
 }
 if(ids.length===3)out.push(ids[0],ids[1],ids[2]);
 return out;
}

function addCylinder(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,x:number,z:number,r:number,y0:number,y1:number,segments:number,side:[number,number,number],top: [number,number,number]=side){
 for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;const p0:P3=[x+Math.cos(a)*r,y0,z+Math.sin(a)*r],p1:P3=[x+Math.cos(b)*r,y0,z+Math.sin(b)*r],q0:P3=[p0[0],y1,p0[2]],q1:P3=[p1[0],y1,p1[2]];tri(p0,p1,q1,side);tri(p0,q1,q0,side);tri([x,y1,z],q0,q1,top);tri([x,y0,z],p1,p0,side);}
}
function addBox(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,x:number,z:number,w:number,d:number,y0:number,y1:number,color:[number,number,number],rotation=0){
 const c=Math.cos(rotation),s=Math.sin(rotation),pt=(a:number,b:number,y:number):P3=>[x+a*c-b*s,y,z+a*s+b*c];
 const p=[pt(-w/2,-d/2,y0),pt(w/2,-d/2,y0),pt(w/2,d/2,y0),pt(-w/2,d/2,y0),pt(-w/2,-d/2,y1),pt(w/2,-d/2,y1),pt(w/2,d/2,y1),pt(-w/2,d/2,y1)];
 const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
 faces.forEach((f,i)=>{const col:[number,number,number]=i===1?[Math.min(1,color[0]*1.18),Math.min(1,color[1]*1.18),Math.min(1,color[2]*1.18)]:i===0?[color[0]*.72,color[1]*.72,color[2]*.72]:color;tri(p[f[0]],p[f[1]],p[f[2]],col);tri(p[f[0]],p[f[2]],p[f[3]],col);});
}
function addPalmFrond(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,x:number,z:number,angle:number,length:number,baseY:number,index:number,detailLevel=2){
 const dx=Math.cos(angle),dz=Math.sin(angle),px=-dz,pz=dx;
 const segments=detailLevel===0?4:detailLevel===1?6:8,points:P3[]=[];
 for(let j=0;j<=segments;j++){const t=j/segments,reach=length*t,drop=length*(.05*t+.23*t*t),lift=Math.sin(t*Math.PI)*length*.13;points.push([x+dx*reach,baseY+lift-drop,z+dz*reach]);}
 const greens:[[number,number,number],[number,number,number],[number,number,number]]=[[.12,.34,.16],[.20,.46,.20],[.29,.55,.24]];
 const green=greens[index%3];
 for(let j=0;j<segments;j++){
  const a=points[j],b=points[j+1],w0=length*(.095*(1-j/segments)+.012),w1=length*(.095*(1-(j+1)/segments)+.008);
  const aL:P3=[a[0]+px*w0,a[1]+.012,a[2]+pz*w0],aR:P3=[a[0]-px*w0,a[1]+.012,a[2]-pz*w0],bL:P3=[b[0]+px*w1,b[1]+.008,b[2]+pz*w1],bR:P3=[b[0]-px*w1,b[1]+.008,b[2]-pz*w1];
  tri(aL,aR,bR,green);tri(aL,bR,bL,[green[0]*.86,green[1]*.9,green[2]*.86]);
 }
 // Individual leaflets along both sides create the characteristic feathered date-palm canopy.
 if(detailLevel>=1)for(let j=1;j<segments;j++)for(const side of [-1,1]){
  const t=j/segments,p=points[j],next=points[Math.min(segments,j+1)],leafLen=length*(.20*(1-t)+.045),fan=length*(.075*(1-t)+.012),tipY=p[1]-leafLen*.38;
  const root:P3=[p[0],p[1]+.006,p[2]],tip:P3=[p[0]+dx*leafLen+px*fan*side,tipY,p[2]+dz*leafLen+pz*fan*side],base:P3=[next[0],next[1],next[2]];
  tri(root,base,tip,side===1?green:[green[0]*.78,green[1]*.88,green[2]*.8]);
 }
}
function addSphere(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,x:number,y:number,z:number,r:number,color:[number,number,number],segments=9){
 for(let lat=0;lat<segments;lat++){const t0=-Math.PI/2+lat*Math.PI/segments,t1=-Math.PI/2+(lat+1)*Math.PI/segments;for(let lon=0;lon<segments*2;lon++){const p0=lon*Math.PI/segments,p1=(lon+1)*Math.PI/segments,point=(t:number,p:number):P3=>[x+r*Math.cos(t)*Math.cos(p),y+r*Math.sin(t),z+r*Math.cos(t)*Math.sin(p)],a=point(t0,p0),b=point(t1,p0),c=point(t1,p1),d=point(t0,p1),shade=lat>segments*.55?1.08:lat<segments*.2 ? .78 : 1;const col:[number,number,number]=[Math.min(1,color[0]*shade),Math.min(1,color[1]*shade),Math.min(1,color[2]*shade)];tri(a,b,c,col);tri(a,c,d,col);}}
}
function addAsset(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,item:AssetPlacement,detailLevel=2){
 const {x,z,kind,rotation}=item,label=String(item.label||"").toLowerCase(),s=Math.max(.075,Math.min(.34,item.size)),y=.308;
 // Every symbol sits on a 0.5 mm ground-hugging plinth; the object itself rises naturally above it.
 addCylinder(tri,x,z,s*.47,.30,y,detailLevel===0?8:detailLevel===1?12:16,[.39,.30,.20],[.48,.37,.24]);
 if(kind==="tree"||kind==="crop"){
  const isPalm=/نخل|خرما|palm|date|برحی|استعمران/.test(label)||(!label&&kind==="tree"),isBanana=/موز|banana/.test(label)||kind==="crop",isCitrus=/پرتقال|مرکبات|لیمو|نارنگی|orange|citrus|lemon|mandarin/.test(label),isGrape=/انگور|grape|vine/.test(label);
  const height=isPalm?s*1.22:isBanana?s*.75:s*.9,trunk=isPalm?s*.078:s*.055;
  if(isPalm){
   const trunkBands=detailLevel===0?4:detailLevel===1?5:7;for(let band=0;band<trunkBands;band++){const y0=y+height*band/trunkBands,y1=y+height*(band+1)/trunkBands,r=trunk*(1-band*.045);addCylinder(tri,x,z,r,y0,y1,12,band%2?[.39,.23,.12]:[.48,.29,.15]);}
   if(detailLevel>=1)for(let k=0;k<9;k++){const a=k*Math.PI*2/9;addCylinder(tri,x+Math.cos(a)*s*.018,z+Math.sin(a)*s*.018,s*.012,y+height*.48,y+height*.52,7,[.29,.17,.09]);}
   const crownY=y+height*.94;
   const frondCount=detailLevel===0?2:detailLevel===1?5:9;for(let frond=0;frond<frondCount;frond++)addPalmFrond(tri,x,z,rotation+frond*Math.PI*2/frondCount,s*(.48+(frond%3)*.035),crownY,frond,detailLevel);
   if(detailLevel>=2)for(let cluster=0;cluster<3;cluster++){const a=rotation+cluster*Math.PI*2/3,cx=x+Math.cos(a)*s*.13,cz=z+Math.sin(a)*s*.13;for(let fruit=0;fruit<4;fruit++){const aa=fruit*2.4;addCylinder(tri,cx+Math.cos(aa)*s*.035,cz+Math.sin(aa)*s*.035,s*.026,crownY-s*.22,crownY-s*.16,7,[.62,.35,.10]);}}
  }else if(isBanana){
   addCylinder(tri,x,z,s*.12,y,y+s*.28,9,[.38,.32,.16],[.52,.43,.22]);
   const bladeCount=detailLevel===0?8:detailLevel===1?12:17;
   for(let i=0;i<bladeCount;i++){const angle=rotation+i*Math.PI*2/bladeCount,dx=Math.cos(angle),dz=Math.sin(angle),length=s*(.48+(i%5)*.075),lean=s*(.13+(i%4)*.035),width=s*(.035+(i%3)*.008),base:P3=[x,y+s*.04,z],mid:P3=[x+dx*lean*.48-dz*width*.15,y+length*.58,z+dz*lean*.48+dx*width*.15],tip:P3=[x+dx*lean,y+length,z+dz*lean],side:P3=[x-dz*width,y+length*.2,z+dx*width];tri(base,side,mid,[.19,.43,.17]);tri(side,tip,mid,[.32,.57,.22]);tri(mid,base,tip,[.25,.49,.19]);}
  }else{
   addCylinder(tri,x,z,trunk,y,y+height*.58,10,[.40,.25,.13],[.54,.35,.19]);
   const crownY=y+height*.67,foliage:[number,number,number]=isCitrus?[.22,.43,.19]:isGrape?[.19,.39,.19]:[.24,.46,.22];
   if(isGrape)addBox(tri,x,z,s*.95,s*.38,y+height*.48,y+height*.55,[.40,.29,.17],rotation);
   const clusters=isGrape?5:3;
   for(let j=0;j<clusters;j++){const a=rotation+j*Math.PI*2/clusters,cx=x+Math.cos(a)*s*.16,cz=z+Math.sin(a)*s*.16;addSphere(tri,cx,crownY+(j%2)*s*.045,cz,s*(isGrape ? .22 : .27),foliage,8);}
   if(isCitrus){const fruitColor:[number,number,number]=/لیمو|lemon/.test(label)?[.78,.69,.16]:[.91,.48,.08];for(let j=0;j<7;j++){const a=j*2.399,cx=x+Math.cos(a)*s*.22,cz=z+Math.sin(a)*s*.22,fy=crownY+Math.sin(j*1.7)*s*.15;addSphere(tri,cx,fy,cz,s*.045,fruitColor,5);}}
  }
 }else if(["house","warehouse","livestock","greenhouse"].includes(kind)){
  const body=s*.78,wallH=s*.46,base=y;
  const wall: [number,number,number]=kind==="greenhouse"?[.42,.65,.59]:kind==="warehouse"?[.57,.43,.30]:[.69,.51,.34];
  addBox(tri,x,z,body,body*.72,base,base+wallH,wall,rotation);
  const roof: [number,number,number]=kind==="warehouse"?[.34,.25,.19]:kind==="greenhouse"?[.33,.58,.52]:[.55,.20,.14];
  const ridgeY=base+wallH+s*.27;
  addBox(tri,x,z,body*1.12,body*.82,ridgeY-s*.07,ridgeY,roof,rotation);
  addBox(tri,x,z,s*.1,s*.12,base,base+wallH*.72,[.25,.16,.1],rotation);
 }else if(kind==="pump"||kind==="well"){
  addCylinder(tri,x,z,s*.24,y,y+s*.5,16,[.48,.55,.50],[.76,.78,.67]);
  addBox(tri,x,z,s*.55,s*.13,y+s*.49,y+s*.57,[.70,.47,.19],rotation);
  addCylinder(tri,x+s*.2,z,s*.055,y+s*.54,y+s*.82,8,[.37,.43,.39]);
 }else if(kind==="pond"){
  const w=s*.9,d=s*.72,rim=s*.1,co=Math.cos(rotation),si=Math.sin(rotation);
  const offset=(a:number,b:number)=>({x:x+a*co-b*si,z:z+a*si+b*co});
  const back=offset(0,-d/2+rim/2),front=offset(0,d/2-rim/2),left=offset(-w/2+rim/2,0),right=offset(w/2-rim/2,0);
  addBox(tri,back.x,back.z,w,rim,y,y+s*.17,[.40,.28,.16],rotation);
  addBox(tri,front.x,front.z,w,rim,y,y+s*.17,[.40,.28,.16],rotation);
  addBox(tri,left.x,left.z,rim,d-rim*2,y,y+s*.17,[.40,.28,.16],rotation);
  addBox(tri,right.x,right.z,rim,d-rim*2,y,y+s*.17,[.40,.28,.16],rotation);
  addBox(tri,x,z,w-rim*2,d-rim*2,y+s*.065,y+s*.07,[.18,.43,.61],rotation);
 }else if(kind==="gate"||kind==="fence"){
  for(const dx of [-.32,.32])addBox(tri,x+Math.cos(rotation)*s*dx,z+Math.sin(rotation)*s*dx,s*.075,s*.075,y,y+s*.72,[.42,.27,.14],rotation);
  for(let k=0;k<3;k++)addBox(tri,x,z,s*.78,s*.06,y+s*(.2+k*.19),y+s*(.25+k*.19),[.57,.38,.20],rotation);
 }else{
  addBox(tri,x,z,s*.62,s*.55,y,y+s*.35,[.38,.53,.42],rotation);
  addCylinder(tri,x,z,s*.2,y+s*.35,y+s*.68,12,[.30,.48,.55],[.55,.70,.72]);
 }
}
function itemPlacements(fields:FieldLike[],items:FarmItem[],features:FarmFeature[]):AssetPlacement[]{
 const coords:any[]=[];
 for(const f of fields){try{const g=typeof f.boundary==="string"?JSON.parse(f.boundary):f.boundary;const polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];for(const p of polys){for(const xy of (p?.[0]||[])){coords.push([Number(xy[0]),Number(xy[1])]);}}}catch{}}
 if(!coords.length)return [];
 const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...ys),maxZ=Math.max(...ys),rangeX=Math.max(maxX-minX,1e-8),rangeZ=Math.max(maxZ-minZ,1e-8),cosLat=Math.max(.1,Math.cos(((minZ+maxZ)/2)*Math.PI/180)),scale=FARM_MAP_SCALE/Math.max(rangeX*cosLat,rangeZ,1e-8),aspect=farmDisplayAspect(rangeX*cosLat,rangeZ);
 const parcelRings=parseRings(fields);
 const insideRing=(p:P2,ring:P2[])=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(((a.z>p.z)!==(b.z>p.z))&&(p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x))inside=!inside;}return inside;};
 const closestOnRing=(p:P2,ring:P2[])=>{let best={x:ring[0].x,z:ring[0].z},distance=Infinity;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1))),q={x:a.x+t*dx,z:a.z+t*dz},d=(p.x-q.x)**2+(p.z-q.z)**2;if(d<distance){distance=d;best=q;}}return best;};
 const footprintInside=(p:P2,radius:number,ring:P2[])=>insideRing(p,ring)&&Array.from({length:16},(_,i)=>i*Math.PI/8).every(a=>insideRing({x:p.x+Math.cos(a)*radius,z:p.z+Math.sin(a)*radius},ring));
 const layoutToMap=(p:{x:number;y:number}):P2=>{const sx=(p.x*10-500)/420,sy=(p.y*6-300)/180,nx=(sx+sy+1)/2,nz=(sy+1-sx)/2;return {x:(nx-.5)*rangeX*cosLat*scale*aspect.x,z:(nz-.5)*rangeZ*scale*aspect.z};};
 // Match the renderer's GIS/layout transform so plant clearance follows the visible drainage centreline.
 const drainagePaths=features.filter(f=>f.kind==="drainage").flatMap(f=>{
  const paths=f.geo?.type==="MultiLineString"?f.geo.coordinates:f.geo?.type==="LineString"?[f.geo.coordinates]:f.points?.length?[f.points]:[];
  return paths.filter((path:any[])=>path.length>1).map((path:any[])=>f.geo?path.map(([lon,lat]:[number,number])=>({x:(lon-(minX+maxX)/2)*cosLat*scale*aspect.x,z:(lat-(minZ+maxZ)/2)*aspect.z})):path.map((p:{x:number;y:number})=>layoutToMap(p)));
 });
 const keepInsideParcel=(p:P2,radius=0):P2=>{
  if(!parcelRings.length)return p;
  const containing=parcelRings.find(r=>insideRing(p,r));if(containing&&footprintInside(p,radius,containing))return p;
  let best:{point:P2;ring:P2[];distance:number}|null=null;
  for(const ring of parcelRings){const q=closestOnRing(p,ring),d=(p.x-q.x)**2+(p.z-q.z)**2;if(!best||d<best.distance)best={point:q,ring,distance:d};}
  if(!best)return p;
  const ring=best.ring,center=ring.reduce((a,v)=>({x:a.x+v.x/ring.length,z:a.z+v.z/ring.length}),{x:0,z:0});
  if(!insideRing(center,ring))return best.point;
  let low=0,high=1;
  for(let i=0;i<20;i++){const t=(low+high)/2,q={x:best.point.x+(center.x-best.point.x)*t,z:best.point.z+(center.z-best.point.z)*t};if(footprintInside(q,radius,ring))high=t;else low=t;}
  const t=Math.min(1,high+.002);
  return {x:best.point.x+(center.x-best.point.x)*t,z:best.point.z+(center.z-best.point.z)*t};
 };
 const placed=items.map(item=>{let mapped:AssetPlacement;if(item.geo?.type==="Point"&&item.geo.coordinates?.length===2){const [lon,lat]=item.geo.coordinates;mapped={id:item.id,kind:item.kind,label:item.label,x:(lon-(minX+maxX)/2)*cosLat*scale*aspect.x,z:(lat-(minZ+maxZ)/2)*scale*aspect.z,size:item.size*FARM_MAP_SCALE/840,rotation:item.rotation*Math.PI/180};}else{const p=layoutToMap({x:item.x,y:item.y});mapped={id:item.id,kind:item.kind,label:item.label,x:p.x,z:p.z,size:item.size*FARM_MAP_SCALE/840,rotation:item.rotation*Math.PI/180};}const footprint=Math.max(.018,Math.min(.2,mapped.size*.54)),safe=keepInsideParcel({x:mapped.x,z:mapped.z},footprint);let placement={...mapped,x:safe.x,z:safe.z};if(!item.geo&&["tree","crop"].includes(item.kind)&&drainagePaths.length){const valid=(p:P2)=>parcelRings.some(r=>footprintInside(p,footprint,r));const clear=keepPointOutsidePaths(placement,drainagePaths,valid,.225);if(clear)placement={...placement,x:clear.x,z:clear.z};else if(drainagePaths.some(path=>distanceToPath(placement,path)<.225))return null;}return placement;}).filter((item):item is AssetPlacement=>Boolean(item));
 const ponds=features.filter(f=>f.kind==="pond"&&f.x!==undefined&&f.y!==undefined).map(f=>{const px=((f.x||0)+(f.w||5)/2),py=((f.y||0)+(f.h||5)/2),sx=(px*10-500)/420,sy=(py*6-300)/180,nx=(sx+sy+1)/2,nz=(sy+1-sx)/2;return {kind:"pond",x:(nx-.5)*rangeX*cosLat*scale*aspect.x,z:(nz-.5)*rangeZ*scale*aspect.z,size:Math.max(f.w||5,f.h||5)*10*FARM_MAP_SCALE/840,rotation:0};});
 return [...placed,...ponds].filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
}
function featureLines(fields:FieldLike[],features:FarmFeature[]){
 const coords:any[]=[];for(const f of fields){try{const g=typeof f.boundary==="string"?JSON.parse(f.boundary):f.boundary;const polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];for(const p of polys)for(const xy of(p?.[0]||[]))coords.push([Number(xy[0]),Number(xy[1])]);}catch{}}
 if(!coords.length)return [];
 const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...ys),maxZ=Math.max(...ys),rx=Math.max(maxX-minX,1e-8),rz=Math.max(maxZ-minZ,1e-8),cosLat=Math.max(.1,Math.cos(((minZ+maxZ)/2)*Math.PI/180)),scale=FARM_MAP_SCALE/Math.max(rx*cosLat,rz,1e-8),aspect=farmDisplayAspect(rx*cosLat,rz);
 const convert=(p:{x:number;y:number})=>{const sx=(p.x*10-500)/420,sy=(p.y*6-300)/180,nx=(sx+sy+1)/2,nz=(sy+1-sx)/2;return {x:(nx-.5)*rx*cosLat*scale*aspect.x,z:(nz-.5)*rz*scale*aspect.z};};
 return features.filter(f=>["road","dirt_road","irrigation","drainage","fence"].includes(f.kind)&&((f.geo?.type==="LineString"&&f.geo.coordinates.length>1)||(f.geo?.type==="MultiLineString"&&f.geo.coordinates.some((line:any[])=>line.length>1))||(f.points&&f.points.length>1))).flatMap(f=>{const paths=f.geo?.type==="MultiLineString"?f.geo.coordinates:f.geo?.type==="LineString"?[f.geo.coordinates]:[f.points!.map((p:{x:number;y:number})=>convert(p))];return paths.filter((path:any[])=>path.length>1).map((path:any[])=>({kind:f.kind,points:f.geo?path.map(([lon,lat]:[number,number])=>({x:(lon-(minX+maxX)/2)*cosLat*scale*aspect.x,z:(lat-(minZ+maxZ)/2)*scale*aspect.z})):path}));});
}


type SolarState={altitude:number;azimuth:number;daylight:number};
type MoonState={altitude:number;azimuth:number;phase:number};
function calculateMoonPosition(latitude:number,longitude:number,timestamp=Date.now()):MoonState{
 const d=(timestamp-Date.UTC(2000,0,1,12))/86400000,rad=Math.PI/180;
 const N=(125.1228-.0529538083*d)*rad,i=5.1454*rad,w=(318.0634+.1643573223*d)*rad,e=.0549,M=((115.3654+13.0649929509*d)%360)*rad;
 const E=M+e*Math.sin(M)*(1+e*Math.cos(M)),xv=Math.cos(E)-e,yv=Math.sqrt(1-e*e)*Math.sin(E),v=Math.atan2(yv,xv),r=Math.hypot(xv,yv);
 const xh=r*(Math.cos(N)*Math.cos(v+w)-Math.sin(N)*Math.sin(v+w)*Math.cos(i)),yh=r*(Math.sin(N)*Math.cos(v+w)+Math.cos(N)*Math.sin(v+w)*Math.cos(i)),zh=r*Math.sin(v+w)*Math.sin(i);
 const lon=Math.atan2(yh,xh),lat=Math.atan2(zh,Math.hypot(xh,yh)),eps=(23.4393-3.563e-7*d)*rad;
 const xe=Math.cos(lon)*Math.cos(lat),ye=Math.sin(lon)*Math.cos(lat)*Math.cos(eps)-Math.sin(lat)*Math.sin(eps),ze=Math.sin(lon)*Math.cos(lat)*Math.sin(eps)+Math.sin(lat)*Math.cos(eps);
 const ra=Math.atan2(ye,xe)/rad,dec=Math.asin(ze)/rad,jd=2451545+d,T=(jd-2451545)/36525;
 const gmst=(280.46061837+360.98564736629*(jd-2451545)+.000387933*T*T-T*T*T/38710000)%360;
 const hourAngle=((((gmst+longitude-ra)%360)+540)%360)*rad-Math.PI,phi=latitude*rad,delta=dec*rad;
 const sinAlt=Math.max(-1,Math.min(1,Math.sin(phi)*Math.sin(delta)+Math.cos(phi)*Math.cos(delta)*Math.cos(hourAngle)));
 let azimuth=Math.atan2(Math.sin(hourAngle),Math.cos(hourAngle)*Math.sin(phi)-Math.tan(delta)*Math.cos(phi))+Math.PI;azimuth=(azimuth+2*Math.PI)%(2*Math.PI);
 const phase=((d-5.76)%29.530588853+29.530588853)%29.530588853/29.530588853;
 return {altitude:Math.asin(sinAlt),azimuth,phase};
}
const MOON_PHASES=["🌑","🌒","🌓","🌔","🌕","🌖","🌗","🌘"];
function moonPhaseIcon(phase:number){return MOON_PHASES[Math.round(phase*8)%8];}
function calculateSolarPosition(latitude:number,longitude:number,timestamp=Date.now()):SolarState{
 const date=new Date(timestamp),year=date.getUTCFullYear(),day=Math.floor((timestamp-Date.UTC(year,0,1))/86400000)+1;
 const hour=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
 const gamma=2*Math.PI/365*(day-1+(hour-12)/24),c=Math.cos,s=Math.sin;
 const eq=229.18*(.000075+.001868*c(gamma)-.032077*s(gamma)-.014615*c(2*gamma)-.040849*s(2*gamma));
 const decl=.006918-.399912*c(gamma)+.070257*s(gamma)-.006758*c(2*gamma)+.000907*s(2*gamma)-.002697*c(3*gamma)+.00148*s(3*gamma);
 const lat=latitude*Math.PI/180,solarMinutes=((hour*60+eq+4*longitude)%1440+1440)%1440,ha=(solarMinutes/4-180)*Math.PI/180;
 const sinAlt=Math.max(-1,Math.min(1,s(lat)*s(decl)+c(lat)*c(decl)*c(ha))),altitude=Math.asin(sinAlt);
 let azimuth=Math.atan2(s(ha),c(ha)*s(lat)-Math.tan(decl)*c(lat))+Math.PI;
 azimuth=(azimuth+2*Math.PI)%(2*Math.PI);
 return {altitude,azimuth,daylight:Math.max(0,Math.min(1,(sinAlt+.08)/.88))};
}
function addGroundShadow(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,item:AssetPlacement,solar:SolarState,cloudCover:number,detailLevel=2){
 if(solar.altitude<=.035)return;
 const s=Math.max(.075,Math.min(.34,item.size)),height=(item.kind==="tree"?1.22:item.kind==="crop"?.75:.73)*s;
 const altitude=Math.max(.12,solar.altitude),length=Math.min(1.65,height/Math.tan(altitude)*.68);
 if(length<.012)return;
 const dx=-Math.sin(solar.azimuth),dz=-Math.cos(solar.azimuth),cx=item.x+dx*length*.48,cz=item.z+dz*length*.48;
 const along=length*.56+s*.24,across=item.kind==="tree"?s*.39:s*.34,angle=Math.atan2(dz,dx);
 const cloud=Math.max(0,Math.min(100,cloudCover))/100,alpha=(.14+.20*(1-cloud*.82))*Math.max(.35,Math.sin(solar.altitude));
 const soil:[number,number,number]=[.50,.385,.235],dark:[number,number,number]=[.13,.115,.085];
 const layers=[{scale:1.16,a:alpha*.38,y:.3032},{scale:1,a:alpha*.68,y:.3038},{scale:.78,a:alpha,y:.3044}];
 for(const layer of layers){
  const color:[number,number,number]=[soil[0]*(1-layer.a)+dark[0]*layer.a,soil[1]*(1-layer.a)+dark[1]*layer.a,soil[2]*(1-layer.a)+dark[2]*layer.a];
  const points:P3[]=[];
  const shadowSegments=detailLevel===0?8:detailLevel===1?12:16;for(let i=0;i<shadowSegments;i++){const t=i*Math.PI*2/shadowSegments,localX=Math.cos(t)*along*layer.scale,localZ=Math.sin(t)*across*layer.scale;points.push([cx+localX*Math.cos(angle)-localZ*Math.sin(angle),layer.y,cz+localX*Math.sin(angle)+localZ*Math.cos(angle)]);}
  const center:P3=[cx,layer.y,cz];
  for(let i=0;i<points.length;i++)tri(center,points[i],points[(i+1)%points.length],color);
 }
}

function addTreeGroundDetail(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,item:AssetPlacement,detailLevel:number){const radius=Math.max(.035,Math.min(.085,item.size*.0007)),segments=12,outer:[number,number,number]=[.43,.39,.27],inner:[number,number,number]=[.37,.39,.25],center:P3=[item.x,.3048,item.z];for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments,p:P3=[item.x+Math.cos(a)*radius,.3048,item.z+Math.sin(a)*radius],q:P3=[item.x+Math.cos(b)*radius,.3048,item.z+Math.sin(b)*radius];tri(center,p,q,outer);const r=radius*.68,p2:P3=[item.x+Math.cos(a)*r,.3052,item.z+Math.sin(a)*r],q2:P3=[item.x+Math.cos(b)*r,.3052,item.z+Math.sin(b)*r];tri(p2,p,q,inner);tri(p2,q,q2,inner);}if(detailLevel>=2){for(let i=0;i<5;i++){const angle=item.rotation+i*2.399,dx=Math.cos(angle),dz=Math.sin(angle),x=item.x+dx*radius*.72,z=item.z+dz*radius*.72,h=radius*(.18+(i%3)*.035),w=radius*.075,base:P3=[x,.306,z],left:P3=[x-dz*w,.306,z+dx*w],tip:P3=[x+dx*h,.306+h*.12,z+dz*h],right:P3=[x+dz*w,.306,z-dx*w],green:[number,number,number]=i%2?[.20,.39,.17]:[.27,.46,.20];tri(base,left,tip,green);tri(base,tip,right,[green[0]*.88,green[1]*.92,green[2]*.86]);}}}
function addSelectionRing(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,item:AssetPlacement){
 const radius=Math.max(.065,Math.min(.12,item.size*.0011)),inner=radius*.82,segments=28,color:[number,number,number]=[.12,.72,.34];
 for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments,p:P3=[item.x+Math.cos(a)*radius,.311,item.z+Math.sin(a)*radius],q:P3=[item.x+Math.cos(b)*radius,.311,item.z+Math.sin(b)*radius],u:P3=[item.x+Math.cos(a)*inner,.311,item.z+Math.sin(a)*inner],v:P3=[item.x+Math.cos(b)*inner,.311,item.z+Math.sin(b)*inner];tri(u,p,q,color);tri(u,q,v,color);}
 // Four bright, raised touch handles indicate the resize axes without opening a toolbar.
 const handleRadius=Math.max(.018,Math.min(.032,item.size*.00032)),offset=radius+.055;
 for(const [dx,dz] of [[offset,0],[-offset,0],[0,offset],[0,-offset]]){
  const cx=item.x+dx,cz=item.z+dz,steps=12,y=.323;
  for(let i=0;i<steps;i++){const a=i*Math.PI*2/steps,b=(i+1)*Math.PI*2/steps,center:P3=[cx,y,cz],p:P3=[cx+Math.cos(a)*handleRadius,y,cz+Math.sin(a)*handleRadius],q:P3=[cx+Math.cos(b)*handleRadius,y,cz+Math.sin(b)*handleRadius];tri(center,p,q,[.96,.98,.91]);}
 }
}
function addDrainageSegment(tri:(a:P3,b:P3,c:P3,color:[number,number,number])=>void,a:P2,b:P2,detailLevel:number){
 const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len,topWidth=.17,bedWidth=.055,outerWidth=.19,groundY=.302,bedY=.255,waterY=.270;
 const point=(p:P2,o:number,y:number):P3=>[p.x+nx*o,y,p.z+nz*o],quad=(p0:P3,p1:P3,p2:P3,p3:P3,k:[number,number,number])=>{tri(p0,p1,p2,k);tri(p0,p2,p3,k);};
 // Excavated trapezoidal section: the shoulders stay at field level and the side slopes descend to a recessed bed.
 const s=[{o:-outerWidth,y:groundY},{o:-topWidth/2,y:groundY},{o:-bedWidth/2,y:bedY},{o:bedWidth/2,y:bedY},{o:topWidth/2,y:groundY},{o:outerWidth,y:groundY}];
 for(let j=0;j<s.length-1;j++){const u=s[j],v=s[j+1],k:[number,number,number]=j===0||j===4?[.43,.34,.23]:j===1||j===3?[.48,.35,.22]:[.31,.22,.14];quad(point(a,u.o,u.y),point(b,u.o,u.y),point(b,v.o,v.y),point(a,v.o,v.y),k);}
 // Narrow grass lips define the banks without turning them into raised parallel ridges.
 for(const side of [-1,1]){const center=side*(topWidth/2+.004),half=.006;quad(point(a,center-half,groundY+.001),point(b,center-half,groundY+.001),point(b,center+half,groundY+.001),point(a,center+half,groundY+.001),[.22,.39,.15]);const count=Math.max(2,Math.ceil(len/(detailLevel===0?.12:.065)));
  for(let j=0;j<=count;j++){const t=(j+.23)/(count+1),px=a.x+(b.x-a.x)*t,pz=a.z+(b.z-a.z)*t,base=point({x:px,z:pz},center,groundY+.003),lean=side*.006,along=((j%3)-1)*.006,tip:P3=[base[0]+nx*lean+dx/len*along,groundY+.019+(j%3)*.004,base[2]+nz*lean+dz/len*along],left:P3=[base[0]-dz/len*.004,groundY+.003,base[2]+dx/len*.004],right:P3=[base[0]+dz/len*.004,groundY+.003,base[2]-dx/len*.004];tri(left,right,tip,j%2?[.16,.37,.12]:[.25,.48,.16]);}
 }
 quad(point(a,-bedWidth/2+.002,waterY),point(b,-bedWidth/2+.002,waterY),point(b,bedWidth/2-.002,waterY),point(a,bedWidth/2-.002,waterY),[.12,.43,.69]);
}
function pointInsideRing2D(p:P2,ring:P2[]){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(((a.z>p.z)!==(b.z>p.z))&&(p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x))inside=!inside;}return inside;}
function makeMesh(rings:P2[][],assets:AssetPlacement[],lines:{kind:string;points:{x:number;z:number}[]}[],showImageryContext=false,solar:SolarState={altitude:Math.PI/2,azimuth:Math.PI,daylight:1},cloudCover=0,detailLevel=0,selectedId?:string|null){
 const positions:number[]=[],colors:number[]=[],uvs:number[]=[],textureMix:number[]=[];
 const tri=(a:P3,b:P3,c:P3,color:[number,number,number],uv?:[[number,number],[number,number],[number,number]],useTexture=false)=>{[a,b,c].forEach((p,i)=>{positions.push(...p);colors.push(...color);uvs.push(...(uv?.[i]||[0,0]));textureMix.push(useTexture?1:0);});};
 // A broad, continuous earth-colored ground replaces the visible checkerboard tiles.
 // Low-frequency color variation keeps the surface natural without adding texture downloads.
 const groundBounds=rings.flat(),groundSpan=groundBounds.length?Math.max(Math.max(...groundBounds.map(p=>p.x))-Math.min(...groundBounds.map(p=>p.x)),Math.max(...groundBounds.map(p=>p.z))-Math.min(...groundBounds.map(p=>p.z))):2.55;const cells=28,extent=Math.max(1.45,groundSpan*.5+.48),groundY=.12,step=(extent*2)/cells;
 for(let iz=0;iz<cells;iz++)for(let ix=0;ix<cells;ix++){
  const x=-extent+ix*step,z=-extent+iz*step;
  const broad=Math.sin(x*1.35+Math.cos(z*.72))*.012+Math.cos(z*1.08-x*.38)*.009;
  const fine=Math.sin(x*4.1+z*2.7)*.003;
  const shade=broad+fine;
  const base:[number,number,number]=[.47+shade,.405+shade*.82,.315+shade*.58];
  const a:P3=[x,groundY,z],b:P3=[x+step,groundY,z],c:P3=[x+step,groundY,z+step],d:P3=[x,groundY,z+step];
  tri(a,b,c,base);tri(a,c,d,[base[0]*.995,base[1]*.995,base[2]*.99]);
 }
 if(showImageryContext){
  const half=FARM_MAP_SCALE,y=groundY+0.002,a:P3=[-half,y,-half],b:P3=[half,y,-half],c:P3=[half,y,half],d:P3=[-half,y,half],neutral:[number,number,number]=[.28,.31,.27];
  tri(a,b,c,neutral,[[0,0],[1,0],[1,1]],true);tri(a,c,d,neutral,[[0,0],[1,1],[0,1]],true);
 }
 const top:[number,number,number]=[0.52,0.405,0.255],sideA:[number,number,number]=[0.42,0.27,0.15];
 const ringPoints=rings.flat(),minRX=Math.min(...ringPoints.map(p=>p.x)),maxRX=Math.max(...ringPoints.map(p=>p.x)),minRZ=Math.min(...ringPoints.map(p=>p.z)),maxRZ=Math.max(...ringPoints.map(p=>p.z));
 const uv=(p:P2):[number,number]=>[(p.x-minRX)/Math.max(maxRX-minRX,1e-8),(p.z-minRZ)/Math.max(maxRZ-minRZ,1e-8)];
 // The raised plinth is deliberately larger than the farmer-drawn boundary.
 // This gives mapped assets a continuous surface while keeping the true field outline visible.
 const padMargin=.18,padBaseW=(maxRX-minRX)+padMargin*2,padBaseD=(maxRZ-minRZ)+padMargin*2;
 // Widen only the raised plinth's shorter visual axis. Keep its center, field rings,
 // item coordinates, geographic measurements, and pointer-to-layout transform unchanged.
 const padRatio=Math.min(padBaseW,padBaseD)/Math.max(padBaseW,padBaseD,1e-8),padTargetRatio=.94,padStretch=Math.max(1,padTargetRatio/Math.max(padRatio,1e-8));
 const padW=padBaseW<padBaseD?padBaseW*padStretch:padBaseW,padD=padBaseD<padBaseW?padBaseD*padStretch:padBaseD;
 addBox(tri,(minRX+maxRX)/2,(minRZ+maxRZ)/2,padW,padD,.12,.245,[.49,.37,.235]);
 const drainagePaths=lines.filter(line=>line.kind==="drainage").map(line=>line.points).filter(path=>path.length>1);
 rings.forEach((ring)=>{
  if(!drainagePaths.length){
   const ids=triangulate(ring);
   for(let i=0;i<ids.length;i+=3){const a=ring[ids[i]],b=ring[ids[i+1]],c=ring[ids[i+2]];tri([a.x,.302,a.z],[b.x,.302,b.z],[c.x,.302,c.z],top,[uv(a),uv(b),uv(c)],true);}
  }else{
   // Subdivide the parcel surface and omit the narrow corridor occupied by the drainage channel.
   // This creates a real opening in the continuous field surface instead of painting a ditch over soil.
   const minX=Math.min(...ring.map(p=>p.x)),maxX=Math.max(...ring.map(p=>p.x)),minZ=Math.min(...ring.map(p=>p.z)),maxZ=Math.max(...ring.map(p=>p.z));
   const cells=Math.max(72,Math.min(120,Math.ceil(Math.max(maxX-minX,maxZ-minZ)*30))),stepX=(maxX-minX)/cells,stepZ=(maxZ-minZ)/cells,cutRadius=.19;
   const emitSurface=(a:P2,b:P2,c:P2)=>{const center={x:(a.x+b.x+c.x)/3,z:(a.z+b.z+c.z)/3};if(!pointInsideRing2D(center,ring))return;if(drainagePaths.some(path=>Math.min(distanceToPath(a,path),distanceToPath(b,path),distanceToPath(c,path),distanceToPath(center,path))<cutRadius))return;tri([a.x,.302,a.z],[b.x,.302,b.z],[c.x,.302,c.z],top,[uv(a),uv(b),uv(c)],true);};
   for(let iz=0;iz<cells;iz++)for(let ix=0;ix<cells;ix++){const x=minX+ix*stepX,z=minZ+iz*stepZ,a={x,z},b={x:x+stepX,z},c={x:x+stepX,z:z+stepZ},d={x,z:z+stepZ};emitSurface(a,b,c);emitSurface(a,c,d);}
  }
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,nx=-dz/len*.012,nz=dx/len*.012;
   const p0:P3=[a.x+nx,.304,a.z+nz],p1:P3=[a.x-nx,.304,a.z-nz],p2:P3=[b.x-nx,.304,b.z-nz],p3:P3=[b.x+nx,.304,b.z+nz];
   tri(p0,p1,p2,sideA);tri(p0,p2,p3,sideA);
  }
 });
 const effectiveDetail=assets.length>450?0:assets.length>180?Math.min(detailLevel,1):detailLevel,shadowStride=assets.length>900?7:assets.length>420?4:assets.length>180?2:1;
 assets.forEach((item,index)=>{if(index%shadowStride===0)addGroundShadow(tri,item,solar,cloudCover,effectiveDetail);});
 if(effectiveDetail>=1)assets.filter(item=>item.kind==="tree"||item.kind==="crop").forEach(item=>addTreeGroundDetail(tri,item,effectiveDetail));
 assets.forEach(item=>{const adapted=adaptFarmAssetToTerrain3D(item,effectiveDetail);addAsset(tri,{...adapted,kind:adapted.rendererKey},adapted.lod);});
 if(selectedId)assets.filter(item=>item.id===selectedId).forEach(item=>addSelectionRing(tri,item));
 // Raised grass-capped earthen ditch with a recessed blue water bed.
  lines.forEach(line=>{for(let i=0;i<line.points.length-1;i++){const a=line.points[i],b=line.points[i+1];
   if(line.kind==="drainage"){addDrainageSegment(tri,a,b,detailLevel);continue;}
   const width=line.kind==="road"?.028:line.kind==="dirt_road"?.024:line.kind==="fence"?.004:.006,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,nx=-dz/len*width,nz=dx/len*width,y=.306,p0:P3=[a.x+nx,y,a.z+nz],p1:P3=[a.x-nx,y,a.z-nz],p2:P3=[b.x-nx,y,b.z-nz],p3:P3=[b.x+nx,y,b.z+nz],color:[number,number,number]=line.kind==="irrigation"?[.18,.48,.70]:line.kind==="dirt_road"?[.55,.37,.22]:line.kind==="fence"?[.49,.31,.16]:[.43,.39,.32];
   tri(p0,p1,p2,color);tri(p0,p2,p3,color);
  }});
  return {positions:new Float32Array(positions),colors:new Float32Array(colors),uvs:new Float32Array(uvs),textureMix:new Float32Array(textureMix)};
}
const vs=`attribute vec3 aPosition;attribute vec3 aColor;attribute vec2 aUV;attribute float aTextureMix;uniform mat4 uMVP;varying vec3 vColor;varying vec2 vUV;varying float vTextureMix;varying float vLight;void main(){gl_Position=uMVP*vec4(aPosition,1.0);vColor=aColor;vUV=aUV;vTextureMix=aTextureMix;vLight=1.0;}`;
const fs=`precision mediump float;varying vec3 vColor;varying vec2 vUV;varying float vTextureMix;varying float vLight;uniform sampler2D uTexture;uniform float uUseTexture;uniform float uDaylight;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}void main(){vec3 base=vColor;if(vTextureMix>0.5){if(uUseTexture>0.5){base=mix(vColor,texture2D(uTexture,vUV).rgb,0.96);}else{float fine=noise(vUV*vec2(260.0,210.0));float broad=noise(vUV*vec2(34.0,28.0));base*=1.0+(fine-0.5)*0.045+(broad-0.5)*0.065;}}gl_FragColor=vec4(base*vLight*uDaylight,1.0);}`;
function shader(gl:WebGLRenderingContext,type:number,src:string){const s=gl.createShader(type)!;gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||"shader");return s;}
function perspective(f:number,aspect:number,n:number,far:number){const t=1/Math.tan(f/2),nf=1/(n-far);return new Float32Array([t/aspect,0,0,0,0,t,0,0,0,0,(far+n)*nf,-1,0,0,2*far*n*nf,0]);}
function multiply(a:Float32Array,b:Float32Array){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
function viewMatrix(yaw:number,pitch:number,dist:number,targetX=0,targetZ=0){
 const ex=targetX+Math.sin(yaw)*Math.cos(pitch)*dist,ey=Math.sin(pitch)*dist,ez=targetZ+Math.cos(yaw)*Math.cos(pitch)*dist;
 const fx=-ex/dist,fy=-ey/dist,fz=-ez/dist,rx=fz,rz=-fx,rl=Math.hypot(rx,rz)||1,ux=fy*rz/rl,uy=(fz*rx-fx*rz)/rl,uz=-fy*rx/rl;
 return new Float32Array([rx,ux,-fx,0,0,uy,-fy,0,rz,uz,-fz,0,-(rx*ex+rz*ez),-(ux*ex+uy*ey+uz*ez),(fx*ex+fy*ey+fz*ez),1]);
}
export default function FarmTerrain3D({fields,items,features,onClose,tools,onSave,onAddItem,onAddFeature,onUpdateItem,onResizeItem,onDeleteItem,onRotateItem,onGenerateTreeLayout,onSelectItem,saving,error,notice,approximateLocation,farmAreaHa,compact=false}:{fields:FieldLike[];items:FarmItem[];features:FarmFeature[];approximateLocation?:ApproximateFarmLocation;farmAreaHa?:number|null;onClose?:()=>void;tools:{kind:string;label:string;emoji:string;source?:string;location_hint?:string;size?:number;width_m?:number;length_m?:number}[];onSave?:()=>void;onAddItem?:(tool:{kind:string;label:string;emoji:string;source?:string;location_hint?:string;size?:number;width_m?:number;length_m?:number},x:number,y:number)=>void;onUpdateItem?:(id:string,x:number,y:number)=>void;onResizeItem?:(id:string,size:number)=>void;onDeleteItem?:(id:string)=>void;onRotateItem?:(id:string)=>void;onGenerateTreeLayout?:()=>void;onSelectItem?:(item:FarmItem|null)=>void;onAddFeature?:(tool:{kind:string;label:string;emoji:string;source?:string;location_hint?:string},points:{x:number;y:number}[])=>void;saving?:boolean;error?:string;notice?:string;compact?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),compass=useRef<HTMLDivElement>(null),skyMarker=useRef<HTMLDivElement>(null),meshRef=useRef<any>(null),requestDrawRef=useRef<()=>void>(()=>{}),solarRef=useRef<SolarState>({altitude:Math.PI/2,azimuth:Math.PI,daylight:1}),moonRef=useRef<MoonState>({altitude:0,azimuth:0,phase:0}),cloudCoverRef=useRef(12),weatherCodeRef=useRef<number|null>(null),cameraRef=useRef({yaw:-.55,pitch:.72,dist:4.2,panX:0,panZ:0}),cameraTargetDistRef=useRef<number|null>(null),cameraFitDoneRef=useRef(false),lodLevelRef=useRef(0),addItemRef=useRef(onAddItem),updateItemRef=useRef(onUpdateItem),selectItemRef=useRef(onSelectItem),[lodLevel,setLodLevel]=useState(0),[contextVersion,setContextVersion]=useState(0),[renderError,setRenderError]=useState(""),[imageryReady,setImageryReady]=useState(false),[imageryFailed,setImageryFailed]=useState(false),[imageryUrl,setImageryUrl]=useState<string|null>(null),[imageryAttribution,setImageryAttribution]=useState("Copernicus Sentinel-2 via Microsoft Planetary Computer"),[imageryDateLabel,setImageryDateLabel]=useState("در حال جستجوی تصویر آرشیوی…"),[satelliteOn,setSatelliteOn]=useState(true),[activeTool,setActiveTool]=useState<{kind:string;label:string;emoji:string;source?:string;location_hint?:string;size?:number;width_m?:number;length_m?:number}|null>(null),[toolGroup,setToolGroup]=useState(tools.some(t=>["road","dirt_road","irrigation","drainage","plot","furrow_plot","action_zone"].includes(t.kind))?"layout":"plants"),[selectedId,setSelectedId]=useState<string|null>(null),[drawingPoints,setDrawingPoints]=useState<{x:number;y:number}[]>([]),[gestureMode,setGestureMode]=useState<"pan"|"rotate">(compact?"rotate":"pan");
 useEffect(()=>{addItemRef.current=onAddItem;updateItemRef.current=onUpdateItem;selectItemRef.current=onSelectItem;},[onAddItem,onUpdateItem,onSelectItem]);
 const farmLocation=useMemo(()=>{for(const field of fields){try{const g=typeof field.boundary==="string"?JSON.parse(field.boundary):field.boundary,polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];const pts:any[]=[];for(const poly of polys)for(const p of(poly?.[0]||[]))pts.push(p);if(pts.length){const lon=pts.reduce((a,p)=>a+Number(p[0]),0)/pts.length,lat=pts.reduce((a,p)=>a+Number(p[1]),0)/pts.length;if(Number.isFinite(lat)&&Number.isFinite(lon))return {latitude:lat,longitude:lon};}}catch{}}if(approximateLocation&&Number.isFinite(approximateLocation.latitude)&&Number.isFinite(approximateLocation.longitude))return {latitude:approximateLocation.latitude,longitude:approximateLocation.longitude};return null;},[fields,approximateLocation]);
 const [solar,setSolar]=useState<SolarState>(()=>farmLocation?calculateSolarPosition(farmLocation.latitude,farmLocation.longitude):{altitude:Math.PI/2,azimuth:Math.PI,daylight:1}),[cloudCover,setCloudCover]=useState(12),[weatherCode,setWeatherCode]=useState<number|null>(null);
 useEffect(()=>{if(!farmLocation)return;const update=()=>{const now=Date.now();setSolar(calculateSolarPosition(farmLocation.latitude,farmLocation.longitude,now));moonRef.current=calculateMoonPosition(farmLocation.latitude,farmLocation.longitude,now);};update();const timer=window.setInterval(update,60000);return()=>window.clearInterval(timer);},[farmLocation]);
 useEffect(()=>{if(!farmLocation)return;const controller=new AbortController();let active=true;const loadWeather=()=>{fetch("https://api.open-meteo.com/v1/forecast?latitude="+farmLocation.latitude+"&longitude="+farmLocation.longitude+"&current=cloud_cover,visibility,weather_code,precipitation,rain,showers,snowfall&timezone=auto",{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error("weather unavailable");return r.json();}).then(data=>{const value=Number(data?.current?.cloud_cover);if(active&&Number.isFinite(value))setCloudCover(Math.max(0,Math.min(100,value)));const code=Number(data?.current?.weather_code);if(active&&Number.isFinite(code))setWeatherCode(code);}).catch(()=>{});};loadWeather();const timer=window.setInterval(loadWeather,1800000);return()=>{active=false;controller.abort();window.clearInterval(timer);};},[farmLocation]);
 const rings=useMemo(()=>parseRings(fields),[fields]),farmRotation=useMemo(()=>farmOrientationRotation(rings),[rings]),assets=useMemo(()=>itemPlacements(fields,items,features),[fields,items,features]),lines=useMemo(()=>featureLines(fields,features),[fields,features]),displayRings=useMemo(()=>rings.map(r=>r.map(p=>rotateFarmPoint(p,farmRotation))),[rings,farmRotation]),displayAssets=useMemo(()=>assets.map(item=>{const p=rotateFarmPoint({x:item.x,z:item.z},farmRotation);return {...item,x:p.x,z:p.z};}),[assets,farmRotation]),displayLines=useMemo(()=>lines.map(line=>({...line,points:line.points.map((p:P2)=>rotateFarmPoint(p,farmRotation))})),[lines,farmRotation]),mesh=useMemo(()=>makeMesh(displayRings,displayAssets,displayLines,Boolean(approximateLocation&&!rings.length),{...solar,azimuth:solar.azimuth-farmRotation},cloudCover,lodLevel,selectedId),[displayRings,displayAssets,displayLines,approximateLocation,rings.length,solar,cloudCover,lodLevel,selectedId]);meshRef.current=mesh;solarRef.current=solar;cloudCoverRef.current=cloudCover;weatherCodeRef.current=weatherCode;
 useEffect(()=>{requestDrawRef.current();},[mesh,solar,cloudCover,weatherCode,satelliteOn]);
 useEffect(()=>{if(!rings.length||cameraFitDoneRef.current)return;const points=displayRings.flat(),width=Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)),depth=Math.max(...points.map(p=>p.z))-Math.min(...points.map(p=>p.z)),el=canvas.current,aspect=(el?.clientWidth||1)/Math.max(1,el?.clientHeight||1),fitSpan=Math.max(depth,width/Math.max(.55,aspect)),fitDistance=Math.max(2.4,Math.min(14,fitSpan/(2*Math.tan(.36))*.98));cameraRef.current={...cameraRef.current,dist:fitDistance*1.08};cameraTargetDistRef.current=fitDistance;cameraFitDoneRef.current=true;},[displayRings]);
 const imageryBounds=useMemo(()=>{const points:any[]=[];for(const field of fields){try{const g=typeof field.boundary==="string"?JSON.parse(field.boundary):field.boundary,polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];for(const poly of polys)for(const p of(poly?.[0]||[]))points.push([Number(p[0]),Number(p[1])]);}catch{}}if(points.length){const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);return {minX:Math.min(...xs),minY:Math.min(...ys),maxX:Math.max(...xs),maxY:Math.max(...ys)};}if(approximateLocation&&Number.isFinite(approximateLocation.latitude)&&Number.isFinite(approximateLocation.longitude)){const halfMeters=Math.max(750,Math.sqrt(Math.max(0.01,Number(farmAreaHa)||1)*10000)*2),halfLat=halfMeters/111320,halfLon=halfMeters/(111320*Math.max(.1,Math.cos(approximateLocation.latitude*Math.PI/180)));return {minX:approximateLocation.longitude-halfLon,minY:approximateLocation.latitude-halfLat,maxX:approximateLocation.longitude+halfLon,maxY:approximateLocation.latitude+halfLat};}return null;},[fields,approximateLocation,farmAreaHa]);
 const customSatelliteTemplate=import.meta.env.VITE_SARINA_SATELLITE_EXPORT_TEMPLATE as string|undefined;
 const customSatelliteDate=(import.meta.env.VITE_SARINA_SATELLITE_DATE_LABEL as string|undefined)||"2026-10-11";
 const customSatelliteAttribution=(import.meta.env.VITE_SARINA_SATELLITE_ATTRIBUTION as string|undefined)||"منبع تصویری تنظیم‌شده برای SARINA";
 useEffect(()=>{
  let cancelled=false;
  if(compact){setImageryUrl(null);setImageryReady(false);setImageryFailed(false);setImageryDateLabel("ماکت آرمانی بر اساس اطلاعات ثبت‌شده");return()=>{cancelled=true;};}
  const bounds=imageryBounds!;
  if(!bounds){setImageryUrl(null);setImageryDateLabel("برای دریافت تصویر، مرز مکانی مزرعه لازم است.");return;}
  const width=1024,aspect=(bounds.maxX-bounds.minX)/Math.max(bounds.maxY-bounds.minY,1e-8),height=Math.max(256,Math.min(2048,Math.round(width/Math.max(.25,aspect))));
   if(customSatelliteTemplate){
   setImageryReady(false);setImageryFailed(false);setImageryUrl(customSatelliteTemplate.replaceAll("{minLon}",String(bounds.minX)).replaceAll("{minLat}",String(bounds.minY)).replaceAll("{maxLon}",String(bounds.maxX)).replaceAll("{maxLat}",String(bounds.maxY)).replaceAll("{width}",String(width)).replaceAll("{height}",String(height)).replaceAll("{date}",customSatelliteDate));
   setImageryAttribution(customSatelliteAttribution);setImageryDateLabel(customSatelliteDate);return()=>{cancelled=true;};
  }
  async function loadArchivedSentinel(){
   setImageryUrl(null);setImageryReady(false);setImageryFailed(false);setImageryDateLabel("در حال جستجوی برداشت آرشیوی Sentinel-2…");
   try{
    const searchScenes=async(cloudLimit?:number)=>{
     const body:any={collections:["sentinel-2-l2a"],bbox:[bounds.minX,bounds.minY,bounds.maxX,bounds.maxY],datetime:"2017-01-01T00:00:00Z/"+new Date().toISOString().slice(0,10)+"T23:59:59Z",limit:50,sortby:[{"field":"datetime","direction":"desc"}]};
     if(cloudLimit!==undefined)body.query={"eo:cloud_cover":{"lt":cloudLimit}};
     const response=await fetch("https://planetarycomputer.microsoft.com/api/stac/v1/search",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/geo+json"},body:JSON.stringify(body)});
     if(!response.ok)throw new Error("STAC search "+response.status);
     return response.json();
    };
    let catalog=await searchScenes(35),candidates=(catalog.features||[]).filter((feature:any)=>feature?.id&&feature?.collection==="sentinel-2-l2a"&&feature.assets?.visual);
    if(!candidates.length){catalog=await searchScenes();candidates=(catalog.features||[]).filter((feature:any)=>feature?.id&&feature?.collection==="sentinel-2-l2a"&&feature.assets?.visual);}
    const covering=candidates.filter((feature:any)=>Array.isArray(feature.bbox)&&feature.bbox[0]<=bounds.minX&&feature.bbox[1]<=bounds.minY&&feature.bbox[2]>=bounds.maxX&&feature.bbox[3]>=bounds.maxY);
    const ranked=[...(covering.length?covering:candidates)].sort((a:any,b:any)=>{const cloudA=Number(a.properties?.["eo:cloud_cover"]),cloudB=Number(b.properties?.["eo:cloud_cover"]);return (Number.isFinite(cloudA)?cloudA:101)-(Number.isFinite(cloudB)?cloudB:101)||String(b.properties?.datetime||"").localeCompare(String(a.properties?.datetime||""));});
    const item=ranked[0];
    if(!item)throw new Error("No archived Sentinel-2 scene");
    if(cancelled)return;
    const date=String(item.properties?.datetime||"").slice(0,10),cloud=Number(item.properties?.["eo:cloud_cover"]);
    const query=new URLSearchParams({collection:"sentinel-2-l2a",item:item.id,assets:"visual","asset_bidx":"visual|1,2,3",nodata:"0",format:"png"});
    const imageUrl="https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/"+[bounds.minX,bounds.minY,bounds.maxX,bounds.maxY].join(",")+"/"+width+"x"+height+".png?"+query.toString();
    setImageryUrl(imageUrl);setImageryAttribution("Copernicus Sentinel-2 L2A · Microsoft Planetary Computer · 10 m");setImageryDateLabel("Sentinel-2 · "+(date||"تاریخ نامشخص")+" · ابر صحنه "+(Number.isFinite(cloud)?cloud.toFixed(1)+"٪":"نامشخص")+" · 10 متر"+(covering.length?"":" · پوشش کامل محدوده تأیید نشد"));
   }catch{if(!cancelled){setImageryUrl(null);setImageryReady(false);setImageryFailed(true);setImageryDateLabel("تصویر آرشیوی از منبع رایگان دریافت نشد؛ نقشه بدون تصویر باقی می‌ماند.");}}
  }
  void loadArchivedSentinel();
  return()=>{cancelled=true;};
 },[imageryBounds,customSatelliteTemplate,customSatelliteDate,customSatelliteAttribution,compact]);
 useEffect(()=>{
  const el=canvas.current;if(!el||!mesh.positions.length)return;
  const gl=el.getContext("webgl",{antialias:true,alpha:false});if(!gl){setRenderError("مرورگر از WebGL پشتیبانی نمی‌کند.");return;}
  let program:WebGLProgram;
  try{program=gl.createProgram()!;gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||"link");}catch(e){setRenderError(String(e));return;}
  const pos=gl.createBuffer()!,col=gl.createBuffer()!,uvBuffer=gl.createBuffer()!,mixBuffer=gl.createBuffer()!;
  let uploadedMesh:any=null;const uploadMesh=()=>{const current=meshRef.current;if(!current||current===uploadedMesh)return;gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferData(gl.ARRAY_BUFFER,current.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,col);gl.bufferData(gl.ARRAY_BUFFER,current.colors,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,uvBuffer);gl.bufferData(gl.ARRAY_BUFFER,current.uvs,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mixBuffer);gl.bufferData(gl.ARRAY_BUFFER,current.textureMix,gl.DYNAMIC_DRAW);uploadedMesh=current;};uploadMesh();
  gl.useProgram(program);
  const ap=gl.getAttribLocation(program,"aPosition"),ac=gl.getAttribLocation(program,"aColor"),au=gl.getAttribLocation(program,"aUV"),am=gl.getAttribLocation(program,"aTextureMix");
  gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,col);gl.enableVertexAttribArray(ac);gl.vertexAttribPointer(ac,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,uvBuffer);gl.enableVertexAttribArray(au);gl.vertexAttribPointer(au,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,mixBuffer);gl.enableVertexAttribArray(am);gl.vertexAttribPointer(am,1,gl.FLOAT,false,0,0);
  const loc=gl.getUniformLocation(program,"uMVP"),textureLoc=gl.getUniformLocation(program,"uTexture"),useTextureLoc=gl.getUniformLocation(program,"uUseTexture"),daylightLoc=gl.getUniformLocation(program,"uDaylight");
  const texture=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([75,110,65,255]));
  let textureReady=false;const image=new Image();image.crossOrigin="anonymous";image.onload=()=>{try{gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);textureReady=true;setImageryReady(true);setImageryFailed(false);}catch{setImageryReady(false);setImageryFailed(true);}};image.onerror=()=>{setImageryReady(false);setImageryFailed(true);};if(imageryUrl){setImageryReady(false);setImageryFailed(false);image.src=imageryUrl;}
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(.88,.90,.85,1);
  let {yaw,pitch,dist,panX,panZ}=cameraRef.current,frame=0,down=false,lastX=0,lastY=0,dragItem:string|null=null,dragPoint:{x:number;y:number}|null=null,dragged=false,resizeItem:string|null=null,resizeStartSize=0,resizeDraft=0,pointers=new Map<number,{x:number;y:number}>(),pinchDistance=0,suppressClick=false;
  const draw=()=>{if(cameraTargetDistRef.current!==null){dist+=(cameraTargetDistRef.current-dist)*.055;if(Math.abs(cameraTargetDistRef.current-dist)<.012){dist=cameraTargetDistRef.current;cameraTargetDistRef.current=null;}}const memoryGB=Number((navigator as any).deviceMemory||0),lowPowerDevice=window.innerWidth<720||(memoryGB>0&&memoryGB<=4),nextLod=Math.min(lowPowerDevice?1:2,dist<=3.35?2:dist<=5.4?1:0);if(nextLod!==lodLevelRef.current){lodLevelRef.current=nextLod;setLodLevel(nextLod);}cameraRef.current={yaw,pitch,dist,panX,panZ};const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.sin(pitch);if(compass.current){const fr=Math.cos(farmRotation),fs=Math.sin(farmRotation),cardinals:{[key:string]:[number,number]}={north:[-fs,fr],east:[fr,fs],south:[fs,-fr],west:[-fr,-fs]},dirs:{[key:string]:[number,number]}={};for(const [key,[wx,wz]] of Object.entries(cardinals))dirs[key]=[-c*wx+s*wz,-p*s*wx-p*c*wz];for(const [key,v] of Object.entries(dirs)){const node=compass.current.querySelector<HTMLElement>(`[data-dir="${key}"]`);if(node){node.style.left=`${50+v[0]*42}%`;node.style.top=`${50+v[1]*38}%`;}}}const sp=solarRef.current,mp=moonRef.current,night=sp.altitude<=-.04,sky=skyMarker.current;if(sky){const pos=night?mp:sp,visible=night?mp.altitude>-.04:sp.altitude>-.04,code=weatherCodeRef.current,cloudy=cloudCoverRef.current>=72||code===3||code===45||code===48,partly=cloudCoverRef.current>=32||code===2,wet=code!==null&&((code>=51&&code<=67)||(code>=80&&code<=82)||(code>=95&&code<=99)),icon=night?moonPhaseIcon(mp.phase):wet?"🌧️":cloudy?"☁️":partly?"🌤️":"☀️";sky.style.display=visible?"flex":"none";if(visible){const rawX=Math.sin(pos.azimuth)*Math.cos(pos.altitude),sy=Math.sin(pos.altitude),rawZ=Math.cos(pos.azimuth)*Math.cos(pos.altitude),sx=rawX*Math.cos(farmRotation)-rawZ*Math.sin(farmRotation),sz=rawX*Math.sin(farmRotation)+rawZ*Math.cos(farmRotation),screenX=-c*sx+s*sz,up=-p*s*sx+Math.cos(p)*sy-p*c*sz;sky.style.left=`${50+screenX*36}%`;sky.style.top=`${48-up*31}%`;sky.textContent=night?(wet?icon+"🌧️":cloudy?icon+"☁️":icon):icon;}}uploadMesh();const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(window.devicePixelRatio||1,window.innerWidth<720?1.25:1.75);const W=Math.max(1,Math.floor(w*dpr)),H=Math.max(1,Math.floor(h*dpr));if(el.width!==W||el.height!==H){el.width=W;el.height=H;}gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const m=multiply(perspective(.72,W/H,.1,30),viewMatrix(yaw,pitch,dist,panX,panZ));gl.uniformMatrix4fv(loc,false,m);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(textureLoc,0);gl.uniform1f(useTextureLoc,textureReady&&satelliteOn?1:0);gl.uniform1f(daylightLoc,Math.max(.42,Math.min(1,.54+solarRef.current.daylight*.46-cloudCoverRef.current*.0007)));gl.drawArrays(gl.TRIANGLES,0,(meshRef.current?.positions.length||0)/3);if(cameraTargetDistRef.current!==null)renderOnce();};
  const screenToLayout=(clientX:number,clientY:number)=>{const r=el.getBoundingClientRect(),ndcX=((clientX-r.left)/r.width)*2-1,ndcY=1-((clientY-r.top)/r.height)*2,ex=panX+Math.sin(yaw)*Math.cos(pitch)*dist,ey=Math.sin(pitch)*dist,ez=panZ+Math.cos(yaw)*Math.cos(pitch)*dist,fx=-Math.sin(yaw)*Math.cos(pitch),fy=-Math.sin(pitch),fz=-Math.cos(yaw)*Math.cos(pitch),rl=Math.hypot(fz,-fx)||1,rx=fz/rl,rz=-fx/rl,ux=fy*rz/rl,uy=(fz*rx-fx*rz)/rl,uz=-fy*rx/rl,tan=Math.tan(.72/2),dx=fx+rx*ndcX*tan*(r.width/r.height)+ux*ndcY*tan,dy=fy+uy*ndcY*tan,dz=fz+rz*ndcX*tan*(r.width/r.height)+uz*ndcY*tan;if(Math.abs(dy)<1e-6)return null;const hit=(.30-ey)/dy;if(hit<=0)return null;const hitX=ex+dx*hit,hitZ=ez+dz*hit,wx=hitX*Math.cos(farmRotation)+hitZ*Math.sin(farmRotation),wz=-hitX*Math.sin(farmRotation)+hitZ*Math.cos(farmRotation),coords:any[]=[];for(const field of fields){try{const g=typeof field.boundary==="string"?JSON.parse(field.boundary):field.boundary,polys=g?.type==="MultiPolygon"?g.coordinates:g?.type==="Polygon"?[g.coordinates]:[];for(const poly of polys)for(const xy of(poly?.[0]||[]))coords.push([Number(xy[0]),Number(xy[1])]);}catch{}}if(!coords.length)return null;const xs=coords.map(p=>p[0]),zs=coords.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs),cosLat=Math.max(.1,Math.cos(((minZ+maxZ)/2)*Math.PI/180)),scale=FARM_MAP_SCALE/Math.max((maxX-minX)*cosLat,maxZ-minZ,1e-8),aspect=farmDisplayAspect((maxX-minX)*cosLat,maxZ-minZ),nx=wx/((maxX-minX)*cosLat*scale*aspect.x)+.5,nz=wz/((maxZ-minZ)*scale*aspect.z)+.5,sx=nx-nz,sy=nx+nz-1;return{x:(sx*420+500)/10,y:(sy*180+300)/6};};
  const downFn=(e:PointerEvent)=>{pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>=2){down=false;dragItem=null;dragPoint=null;const pts=[...pointers.values()];pinchDistance=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);suppressClick=true;el.setPointerCapture(e.pointerId);return;}if(activeTool)return;down=true;lastX=e.clientX;lastY=e.clientY;dragItem=null;dragPoint=null;dragged=false;const p=screenToLayout(e.clientX,e.clientY);if(selectedId&&p){const selected=items.find(i=>i.id===selectedId);if(selected){const radius=Math.max(18,selected.size*.42),dx=p.x-selected.x,dy=p.y-selected.y,handleRadius=Math.max(7,radius*.24);if(Math.abs(Math.abs(dx)-radius)<handleRadius&&Math.abs(dy)<handleRadius||Math.abs(Math.abs(dy)-radius)<handleRadius&&Math.abs(dx)<handleRadius){resizeItem=selectedId;resizeStartSize=selected.size;resizeDraft=selected.size;}else if(Math.hypot(dx,dy)<radius){dragItem=selectedId;dragPoint=p;}}}el.setPointerCapture(e.pointerId);};
  const moveFn=(e:PointerEvent)=>{if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>=2){const pts=[...pointers.values()],next=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);if(pinchDistance>0&&next>0)dist=Math.max(1.15,Math.min(14,dist*pinchDistance/next));pinchDistance=next;down=false;renderOnce();return;}if(!down)return;if(resizeItem){const next=screenToLayout(e.clientX,e.clientY),selected=items.find(i=>i.id===resizeItem);if(next&&selected){resizeDraft=Math.max(24,Math.min(180,Math.round(Math.max(Math.abs(next.x-selected.x),Math.abs(next.y-selected.y))/.42)));dragged=true;}lastX=e.clientX;lastY=e.clientY;return;}if(dragItem){const next=screenToLayout(e.clientX,e.clientY);if(next&&dragPoint&&Math.hypot(next.x-dragPoint.x,next.y-dragPoint.y)>.8){dragPoint=next;dragged=true;}lastX=e.clientX;lastY=e.clientY;return;}if(gestureMode==="pan"){const factor=dist*.0028;panX-=(e.clientX-lastX)*Math.cos(yaw)*factor;panZ+=(e.clientX-lastX)*Math.sin(yaw)*factor;panX+=(e.clientY-lastY)*Math.sin(yaw)*factor*.7;panZ+=(e.clientY-lastY)*Math.cos(yaw)*factor*.7;}else{yaw+=(e.clientX-lastX)*.009;pitch=Math.max(.18,Math.min(1.38,pitch+(e.clientY-lastY)*.008));}lastX=e.clientX;lastY=e.clientY;renderOnce();};
  const upFn=(e:PointerEvent)=>{pointers.delete(e.pointerId);if(pointers.size<2)pinchDistance=0;if(resizeItem&&dragged){const selected=items.find(i=>i.id===resizeItem);if(selected&&resizeDraft!==resizeStartSize)onResizeItem?.(resizeItem,resizeDraft);}else if(dragItem&&dragPoint&&dragged)updateItemRef.current?.(dragItem,dragPoint.x,dragPoint.y);down=false;dragItem=null;dragPoint=null;resizeItem=null;renderOnce();};
  const clickFn=(e:MouseEvent)=>{if(suppressClick){suppressClick=false;return;}if(dragged){dragged=false;return;}const p=screenToLayout(e.clientX,e.clientY);if(!p){if(!activeTool){setSelectedId(null);selectItemRef.current?.(null);}return;}if(activeTool){if(activeTool.kind==="action_zone"){setDrawingPoints([...drawingPoints,p]);return;}if(["road","dirt_road","irrigation","drainage","fence"].includes(activeTool.kind)){if(drawingPoints.length===0){setDrawingPoints([p]);return;}onAddFeature?.(activeTool,[...drawingPoints,p]);setDrawingPoints([]);setActiveTool(null);return;}addItemRef.current?.(activeTool,p.x,p.y);setActiveTool(null);return;}const hit=items.reduce<{item:FarmItem|null;distance:number}>((best,item)=>{const distance=Math.hypot(item.x-p.x,item.y-p.y),radius=item.kind==="tree"?5.2:Math.max(7,Math.min(14,item.size*.12));return distance<=radius&&distance<best.distance?{item,distance}:best;},{item:null,distance:Infinity}).item;const nextHit=hit?.id===selectedId?null:hit;setSelectedId(nextHit?.id||null);selectItemRef.current?.(nextHit||null);};
  const wheelFn=(e:WheelEvent)=>{e.preventDefault();dist=Math.max(1.15,Math.min(14,dist+e.deltaY*.004));renderOnce();};
  const renderOnce=()=>{if(frame||document.visibilityState==="hidden")return;frame=requestAnimationFrame(()=>{frame=0;draw();});};
  requestDrawRef.current=renderOnce;
  const onContextLost=(event:Event)=>{event.preventDefault();cancelAnimationFrame(frame);frame=0;setRenderError("شتاب‌دهنده گرافیکی موقتاً متوقف شد؛ در حال بازیابی نقشه…");};
  const onContextRestored=()=>{setRenderError("");setContextVersion(value=>value+1);};
  const onResize=()=>renderOnce();
  const onVisibility=()=>{if(document.visibilityState==="visible")renderOnce();else{cancelAnimationFrame(frame);frame=0;}};
  el.addEventListener("webglcontextlost",onContextLost);el.addEventListener("webglcontextrestored",onContextRestored);window.addEventListener("resize",onResize);document.addEventListener("visibilitychange",onVisibility);
  el.addEventListener("pointerdown",downFn);el.addEventListener("pointermove",moveFn);el.addEventListener("click",clickFn);el.addEventListener("pointerup",upFn);el.addEventListener("pointercancel",upFn);el.addEventListener("wheel",wheelFn,{passive:false});renderOnce();
  return()=>{cancelAnimationFrame(frame);if(requestDrawRef.current===renderOnce)requestDrawRef.current=()=>{};el.removeEventListener("webglcontextlost",onContextLost);el.removeEventListener("webglcontextrestored",onContextRestored);window.removeEventListener("resize",onResize);document.removeEventListener("visibilitychange",onVisibility);el.removeEventListener("pointerdown",downFn);el.removeEventListener("pointermove",moveFn);el.removeEventListener("click",clickFn);el.removeEventListener("pointerup",upFn);el.removeEventListener("pointercancel",upFn);el.removeEventListener("wheel",wheelFn);image.onload=null;image.onerror=null;gl.deleteBuffer(pos);gl.deleteBuffer(col);gl.deleteBuffer(uvBuffer);gl.deleteBuffer(mixBuffer);gl.deleteTexture(texture);gl.deleteProgram(program);};
 },[activeTool,fields,items,selectedId,gestureMode,drawingPoints,onAddFeature,imageryUrl,satelliteOn,contextVersion]);
 return <div dir="rtl" style={{position:compact?"relative":"fixed",inset:compact?undefined:0,zIndex:compact?1:2147483000,width:compact?"100%":"100vw",height:compact?"100%":"100dvh",minHeight:compact?220:undefined,maxHeight:compact?"100%":"100dvh",overflow:"hidden",isolation:"isolate",pointerEvents:"auto",background:"#e8ece3",display:"flex",flexDirection:"column",color:"#26372d"}}>
  {!compact&&<header style={{position:"relative",zIndex:3,pointerEvents:"auto",minHeight:62,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 12px",background:"#171c20",borderBottom:"1px solid #30383e",gap:8}}><div style={{minWidth:0}}><b style={{fontSize:15}}>ویرایش سه‌بعدی مزرعه</b><div style={{fontSize:11,color:"#aeb9bf"}}>افزودن عناصر روی زمین و ذخیره تغییرات</div></div><div style={{display:"flex",gap:7,alignItems:"center"}}><button type="button" onClick={(e)=>{e.stopPropagation();setSatelliteOn(v=>!v);}} style={{border:0,borderRadius:18,padding:"9px 10px",background:imageryUrl?(satelliteOn?"#315a42":"#2c343a"):"#2c343a",color:"#fff",fontWeight:700,whiteSpace:"nowrap"}} disabled={!imageryUrl||imageryFailed}>{imageryFailed?"تصویر آرشیوی در دسترس نیست":!imageryUrl?"در حال دریافت تصویر":satelliteOn?"ماهواره روشن":"ماهواره خاموش"}</button>{onSave&&<button type="button" onClick={(e)=>{e.stopPropagation();onSave();}} disabled={saving} style={{border:0,borderRadius:18,padding:"9px 13px",background:"#21834f",color:"#fff",fontWeight:800,whiteSpace:"nowrap",opacity:saving?.65:1}}>{saving?"در حال ذخیره…":"ذخیره نقشه"}</button>}<button type="button" onClick={(e)=>{e.stopPropagation();onClose?.();}} aria-label="بستن" style={{border:0,borderRadius:20,padding:9,background:"#2c343a",color:"#fff"}}><X size={18}/></button></div></header>}
  <div style={{position:"relative",zIndex:1,flex:"1 1 0",minHeight:0,minWidth:0,overflow:"hidden",background:"#e8ece3"}}><canvas ref={canvas} style={{width:"100%",height:"100%",display:"block",touchAction:"none",cursor:activeTool?"crosshair":selectedId?"move":gestureMode==="pan"?"grab":"crosshair"}}/><div ref={compass} aria-label="جهت‌های جغرافیایی" style={{position:"absolute",inset:0,pointerEvents:"none",color:"#304538",fontSize:11,fontWeight:800,textShadow:"0 1px 3px rgba(255,255,255,.95)"}}><span data-dir="north" style={{position:"absolute",left:"50%",top:"18%",transform:"translate(-50%,-50%)",padding:"3px 6px",borderRadius:8,background:"#f4f4e8cc"}}>شمال</span><span data-dir="east" style={{position:"absolute",left:"82%",top:"50%",transform:"translate(-50%,-50%)",padding:"3px 6px",borderRadius:8,background:"#f4f4e8cc"}}>شرق</span><span data-dir="south" style={{position:"absolute",left:"50%",top:"82%",transform:"translate(-50%,-50%)",padding:"3px 6px",borderRadius:8,background:"#f4f4e8cc"}}>جنوب</span><span data-dir="west" style={{position:"absolute",left:"18%",top:"50%",transform:"translate(-50%,-50%)",padding:"3px 6px",borderRadius:8,background:"#f4f4e8cc"}}>غرب</span></div><div ref={skyMarker} aria-label="موقعیت خورشید یا ماه و وضعیت ابر و بارش بر اساس زمان و مختصات مزرعه" style={{position:"absolute",left:"50%",top:"18%",transform:"translate(-50%,-50%)",pointerEvents:"none",zIndex:2,minWidth:30,height:34,padding:"0 3px",borderRadius:18,display:"none",alignItems:"center",justifyContent:"center",whiteSpace:"nowrap",fontSize:23,textShadow:"0 1px 4px rgba(30,38,45,.55)",filter:"drop-shadow(0 1px 2px rgba(40,40,30,.4))"}}>☀</div><div style={{position:"absolute",top:12,left:12,pointerEvents:"none",padding:"5px 9px",borderRadius:12,background:"#17251dcc",color:"#f7f3df",fontSize:10,fontWeight:700}}>{solar.altitude<=-.04?"🌙 شب":weatherCode!==null&&((weatherCode>=51&&weatherCode<=67)||(weatherCode>=80&&weatherCode<=82)||(weatherCode>=95&&weatherCode<=99))?"🌧️ بارندگی":cloudCover>=72||weatherCode===3?"☁️ ابری":cloudCover>=32||weatherCode===2?"🌤️ نیمه‌ابری":"☀️ صاف"} · ابرناکی {Math.round(cloudCover)}٪</div>{imageryReady&&satelliteOn?<div style={{position:"absolute",bottom:7,left:8,pointerEvents:"none",padding:"4px 7px",borderRadius:6,background:"#101820bb",color:"#fff",fontSize:9}}>{imageryDateLabel||"تاریخ برداشت نامشخص"} · {imageryAttribution}</div>:imageryFailed?<div style={{position:"absolute",bottom:7,left:8,pointerEvents:"none",padding:"4px 7px",borderRadius:6,background:"#101820bb",color:"#f5d9a8",fontSize:10}}>تصویر آرشیوی این تاریخ در دسترس نبود؛ سطح زمین بدون تصویر نمایش داده می‌شود</div>:!imageryReady&&imageryUrl?<div style={{position:"absolute",bottom:7,left:8,pointerEvents:"none",padding:"4px 7px",borderRadius:6,background:"#101820bb",color:"#f5d9a8",fontSize:10}}>در حال دریافت تصویر ماهواره‌ای آرشیوی…</div>:!imageryUrl?<div style={{position:"absolute",bottom:7,left:8,pointerEvents:"none",padding:"4px 7px",borderRadius:6,background:"#101820bb",color:"#f5d9a8",fontSize:10}}>{imageryDateLabel}</div>:null}{!rings.length?<div style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"#e5e7eb"}}>{approximateLocation?`ناحیه تقریبی: ${approximateLocation.label||"مکان گزارش‌شده"}. این تصویر مرز زمین نیست.`:"برای نمایش، ابتدا مرز واقعی زمین را ثبت کنید."}</div>:null}{renderError?<div style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"#ffb4a9"}}>{renderError}</div>:null}</div>
  {!compact&&error?<div role="alert" style={{padding:"7px 12px",background:"#4a2525",color:"#ffd8d2",fontSize:12,textAlign:"center"}}>{error}</div>:null}{!compact&&notice?<div role="status" style={{padding:"7px 12px",background:"#1e4935",color:"#d5f3df",fontSize:12,textAlign:"center"}}>{notice}</div>:null}
  {!compact&&<div style={{position:"relative",zIndex:4,pointerEvents:"auto",flex:"0 0 auto",minHeight:0,maxHeight:"min(46dvh,380px)",overflowY:"auto",overscrollBehavior:"contain",touchAction:"pan-y",WebkitOverflowScrolling:"touch",background:"#171c20",borderTop:"1px solid #30383e",padding:"8px 10px calc(8px + env(safe-area-inset-bottom))"}}><div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5,marginBottom:7}}>{[{id:"plants",label:"درخت و کشت"},{id:"structures",label:"ساختمان"},{id:"water",label:"آب و تجهیزات"},{id:"layout",label:"مسیر و قطعه‌بندی"}].map(g=><button type="button" key={g.id} onClick={(e)=>{e.stopPropagation();setToolGroup(g.id);setActiveTool(null);}} style={{border:0,borderRadius:10,padding:"8px 3px",background:toolGroup===g.id?"#275b3d":"#252d31",color:"#fff",fontSize:11,fontWeight:700}}>{g.label}</button>)}</div><div style={{display:"flex",gap:8,overflowX:"auto",overflowY:"hidden",overscrollBehaviorX:"contain",WebkitOverflowScrolling:"touch",touchAction:"pan-x",padding:"2px 2px 7px",scrollbarWidth:"thin",pointerEvents:"auto"}}>{tools.filter(t=>toolGroup==="plants"?["tree","crop"].includes(t.kind):toolGroup==="structures"?["house","warehouse","livestock","greenhouse","gate","fence"].includes(t.kind):toolGroup==="water"?["pond","pump","well"].includes(t.kind):["road","dirt_road","irrigation","drainage","plot","furrow_plot","action_zone"].includes(t.kind)).map((t,i)=><button type="button" key={t.kind+"-"+i} onClick={(e)=>{e.stopPropagation();setActiveTool(activeTool?.kind===t.kind?null:t);}} style={{flex:"0 0 78px",minWidth:78,border:activeTool===t?"2px solid #8bd6a5":"1px solid #46534b",borderRadius:12,padding:"7px 4px",background:activeTool===t?"#254f37":"#20282b",color:"#fff",display:"flex",alignItems:"center",flexDirection:"column",gap:4}}><span style={{fontSize:24}}>{t.emoji|| (t.kind==="pond"?"▱":t.kind==="well"?"◉":"▰")}</span><small style={{fontSize:10,whiteSpace:"nowrap"}}>{t.label}</small></button>)}</div><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,marginTop:4,flexWrap:"wrap"}}>{onGenerateTreeLayout&&<button type="button" onClick={()=>onGenerateTreeLayout()} style={{border:0,borderRadius:8,padding:"7px 10px",background:"#315d3d",color:"#fff",fontWeight:700}}>جانمایی پیشنهادی درختان</button>}{selectedId&&<><span style={{fontSize:10,color:"#a9e3bb"}}>عنصر انتخاب‌شده</span><button type="button" onClick={()=>onRotateItem?.(selectedId)} style={{border:0,borderRadius:8,padding:"6px 10px",background:"#34423a",color:"#fff"}}>چرخش ↻</button><button type="button" onClick={()=>{onDeleteItem?.(selectedId);setSelectedId(null);}} style={{border:0,borderRadius:8,padding:"6px 10px",background:"#6b302d",color:"#fff"}}>حذف</button>{onSave&&<button type="button" onClick={()=>onSave()} disabled={saving} aria-label="تأیید و ذخیره تغییرات دارایی" style={{border:0,borderRadius:999,padding:"7px 13px",background:"#21834f",color:"#fff",fontWeight:900}}>✓ تأیید تغییرات</button>}</>}<button type="button" onClick={()=>setGestureMode(v=>v==="pan"?"rotate":"pan")} style={{border:0,borderRadius:8,padding:"6px 10px",background:"#34423a",color:"#fff"}}>{gestureMode==="pan"?"حالت چرخش":"حالت جابه‌جایی بوم"}</button></div><div style={{fontSize:10,textAlign:"center",color:activeTool?"#a9e3bb":"#aeb9bf"}}>{activeTool?.kind==="action_zone"&&drawingPoints.length>=3&&<button type="button" onClick={()=>{onAddFeature?.(activeTool,drawingPoints);setDrawingPoints([]);setActiveTool(null);}} style={{border:0,borderRadius:8,padding:"6px 10px",background:"#28764b",color:"#fff",fontWeight:800}}>ثبت محدوده پیشنهادی</button>}{drawingPoints.length>0&&<button type="button" onClick={()=>setDrawingPoints([])} style={{border:0,borderRadius:8,padding:"5px 9px",background:"#6b302d",color:"#fff"}}>لغو نقطه شروع</button>}{activeTool?.kind==="action_zone"?(drawingPoints.length<3?"نقاط مرزی محدوده پیشنهادی را انتخاب کن؛ حداقل سه نقطه لازم است":"مرز محدوده آماده ثبت است؛ دکمه ثبت محدوده را بزن"):activeTool&&["road","dirt_road","irrigation","drainage","fence"].includes(activeTool.kind)?(drawingPoints.length===0?"ابزار «"+activeTool.label+"» فعال است؛ نقطه شروع مسیر را لمس کن":"نقطه شروع ثبت شد؛ نقطه پایان مسیر را لمس کن"):activeTool?"ابزار «"+activeTool.label+"» انتخاب شد؛ محل قرارگیری را روی زمین لمس کن":selectedId?"برای جابه‌جایی، آیکون را بکش؛ اندازه و حذف از همین نوار":"بوم را بکش تا جابه‌جا شود؛ حالت چرخش را جداگانه انتخاب کن"}</div></div>}
 </div>;
}
