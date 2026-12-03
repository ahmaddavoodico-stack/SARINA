import {useEffect,useMemo,useRef,useState} from "react";
import {X} from "lucide-react";

type FieldLike={field_name:string;boundary:any};
type P2={x:number;z:number};
type P3=[number,number,number];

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
 const scale=2.15/Math.max(maxX-minX,maxZ-minZ,1e-8);
 return rings.map(r=>r.map(p=>({x:(p.x-(minX+maxX)/2)*scale,z:(p.z-(minZ+maxZ)/2)*scale})));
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
function makeMesh(rings:P2[][]){
 const positions:number[]=[],colors:number[]=[];
 const tri=(a:P3,b:P3,c:P3,color:[number,number,number])=>{for(const p of [a,b,c]){positions.push(...p);colors.push(...color);}};
 // A continuous lower soil surface surrounds the raised farm parcel.
 // Subtle deterministic color variation gives the earth a natural, non-flat appearance.
 const cells=32,extent=4.2,groundY=-.16,step=(extent*2)/cells;
 for(let iz=0;iz<cells;iz++)for(let ix=0;ix<cells;ix++){
  const x=-extent+ix*step,z=-extent+iz*step;
  const n=((ix*37+iz*71+(ix*iz*13))%17)/100;
  const base:[number,number,number]=[.34+n,.235+n*.72,.145+n*.48];
  const a:P3=[x,groundY,z],b:P3=[x+step,groundY,z],c:P3=[x+step,groundY,z+step],d:P3=[x,groundY,z+step];
  tri(a,b,c,base);tri(a,c,d,[base[0]*.97,base[1]*.97,base[2]*.96]);
 }
 const top:[number,number,number]=[0.34,0.53,0.23],sideA:[number,number,number]=[0.34,0.19,0.105],sideB:[number,number,number]=[0.25,0.135,0.075];
 rings.forEach((ring)=>{
  const ids=triangulate(ring);
  for(let i=0;i<ids.length;i+=3){const a=ring[ids[i]],b=ring[ids[i+1]],c=ring[ids[i+2]];tri([a.x,0.12,a.z],[b.x,0.12,b.z],[c.x,0.12,c.z],top);}
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],at:P3=[a.x,.12,a.z],bt:P3=[b.x,.12,b.z],ab:P3=[a.x,-.12,a.z],bb:P3=[b.x,-.12,b.z],col=i%2?sideA:sideB;
   tri(at,ab,bb,col);tri(at,bb,bt,col);
  }
 });
 return {positions:new Float32Array(positions),colors:new Float32Array(colors)};
}
const vs=`attribute vec3 aPosition;attribute vec3 aColor;uniform mat4 uMVP;varying vec3 vColor;varying float vLight;void main(){gl_Position=uMVP*vec4(aPosition,1.0);vColor=aColor;vLight=0.92;}`;
const fs=`precision mediump float;varying vec3 vColor;varying float vLight;void main(){gl_FragColor=vec4(vColor*vLight,1.0);}`;
function shader(gl:WebGLRenderingContext,type:number,src:string){const s=gl.createShader(type)!;gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||"shader");return s;}
function perspective(f:number,aspect:number,n:number,far:number){const t=1/Math.tan(f/2),nf=1/(n-far);return new Float32Array([t/aspect,0,0,0,0,t,0,0,0,0,(far+n)*nf,-1,0,0,2*far*n*nf,0]);}
function multiply(a:Float32Array,b:Float32Array){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
function viewMatrix(yaw:number,pitch:number,dist:number){
 const ex=Math.sin(yaw)*Math.cos(pitch)*dist,ey=Math.sin(pitch)*dist,ez=Math.cos(yaw)*Math.cos(pitch)*dist;
 const fx=-ex/dist,fy=-ey/dist,fz=-ez/dist,rx=fz,rz=-fx,rl=Math.hypot(rx,rz)||1,ux=fy*rz/rl,uy=(fz*rx-fx*rz)/rl,uz=-fy*rx/rl;
 return new Float32Array([rx,ux,-fx,0,0,uy,-fy,0,rz,uz,-fz,0,-(rx*ex+rz*ez),-(ux*ex+uy*ey+uz*ez),(fx*ex+fy*ey+fz*ez),1]);
}
export default function FarmTerrain3D({fields,onClose}:{fields:FieldLike[];onClose:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),compass=useRef<HTMLDivElement>(null),[error,setError]=useState("");
 const rings=useMemo(()=>parseRings(fields),[fields]),mesh=useMemo(()=>makeMesh(rings),[rings]);
 useEffect(()=>{
  const el=canvas.current;if(!el||!mesh.positions.length)return;
  const gl=el.getContext("webgl",{antialias:true,alpha:false});if(!gl){setError("مرورگر از WebGL پشتیبانی نمی‌کند.");return;}
  let program:WebGLProgram;
  try{program=gl.createProgram()!;gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||"link");}catch(e){setError(String(e));return;}
  const pos=gl.createBuffer()!,col=gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,col);gl.bufferData(gl.ARRAY_BUFFER,mesh.colors,gl.STATIC_DRAW);
  gl.useProgram(program);
  const ap=gl.getAttribLocation(program,"aPosition"),ac=gl.getAttribLocation(program,"aColor");
  gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,col);gl.enableVertexAttribArray(ac);gl.vertexAttribPointer(ac,3,gl.FLOAT,false,0,0);
  const loc=gl.getUniformLocation(program,"uMVP");gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(.055,.067,.075,1);
  let yaw=-.55,pitch=.72,dist=4.2,frame=0,down=false,lastX=0,lastY=0;
  const draw=()=>{if(compass.current)compass.current.style.transform=`rotate(${180+yaw*180/Math.PI}deg)`;const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(window.devicePixelRatio||1,2);const W=Math.max(1,Math.floor(w*dpr)),H=Math.max(1,Math.floor(h*dpr));if(el.width!==W||el.height!==H){el.width=W;el.height=H;}gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const m=multiply(perspective(.72,W/H,.1,30),viewMatrix(yaw,pitch,dist));gl.uniformMatrix4fv(loc,false,m);gl.drawArrays(gl.TRIANGLES,0,mesh.positions.length/3);};
  const downFn=(e:PointerEvent)=>{down=true;lastX=e.clientX;lastY=e.clientY;el.setPointerCapture(e.pointerId);};
  const moveFn=(e:PointerEvent)=>{if(!down)return;yaw+=(e.clientX-lastX)*.009;pitch=Math.max(.18,Math.min(1.38,pitch+(e.clientY-lastY)*.008));lastX=e.clientX;lastY=e.clientY;};
  const upFn=()=>{down=false;};
  const wheelFn=(e:WheelEvent)=>{e.preventDefault();dist=Math.max(2.6,Math.min(8,dist+e.deltaY*.004));};
  const loop=()=>{draw();frame=requestAnimationFrame(loop);};
  el.addEventListener("pointerdown",downFn);el.addEventListener("pointermove",moveFn);el.addEventListener("pointerup",upFn);el.addEventListener("pointercancel",upFn);el.addEventListener("wheel",wheelFn,{passive:false});loop();
  return()=>{cancelAnimationFrame(frame);el.removeEventListener("pointerdown",downFn);el.removeEventListener("pointermove",moveFn);el.removeEventListener("pointerup",upFn);el.removeEventListener("pointercancel",upFn);el.removeEventListener("wheel",wheelFn);gl.deleteBuffer(pos);gl.deleteBuffer(col);gl.deleteProgram(program);};
 },[mesh]);
 return <div dir="rtl" style={{position:"fixed",inset:0,zIndex:20000,background:"#0e1114",display:"flex",flexDirection:"column",color:"#fff"}}>
  <header style={{height:58,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 16px",background:"#171c20",borderBottom:"1px solid #30383e"}}><div><b style={{fontSize:15}}>مدل سه‌بعدی زمین</b><div style={{fontSize:11,color:"#aeb9bf"}}>هندسه ساخته‌شده از مرز ثبت‌شدهٔ مزرعه</div></div><button onClick={onClose} aria-label="بستن" style={{border:0,borderRadius:20,padding:9,background:"#2c343a",color:"#fff"}}><X size={18}/></button></header>
  <div style={{position:"relative",flex:1,minHeight:0,background:"#0e1114"}}><canvas ref={canvas} style={{width:"100%",height:"100%",display:"block",touchAction:"none",cursor:"grab"}}/><div ref={compass} aria-label="جهت‌های جغرافیایی" style={{position:"absolute",top:18,left:18,width:88,height:88,pointerEvents:"none",color:"#fff",fontSize:12,fontWeight:700,textShadow:"0 1px 4px rgba(0,0,0,.95)",transform:"rotate(180deg)"}}><span style={{position:"absolute",top:0,left:"50%",transform:"translateX(-50%)"}}>شمال</span><span style={{position:"absolute",bottom:0,left:"50%",transform:"translateX(-50%)"}}>جنوب</span><span style={{position:"absolute",top:"50%",right:0,transform:"translateY(-50%)"}}>شرق</span><span style={{position:"absolute",top:"50%",left:0,transform:"translateY(-50%)"}}>غرب</span><span style={{position:"absolute",top:"50%",left:"50%",width:5,height:5,borderRadius:"50%",background:"#f5c46b",transform:"translate(-50%,-50%)"}}/></div>{!rings.length?<div style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"#e5e7eb"}}>برای نمایش، ابتدا مرز واقعی زمین را ثبت کنید.</div>:null}{error?<div style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"#ffb4a9"}}>{error}</div>:null}</div>
  <footer style={{padding:"10px 14px calc(10px + env(safe-area-inset-bottom))",background:"#171c20",fontSize:12,color:"#c4cdd2",textAlign:"center"}}>برای چرخاندن زمین بکشید · برای نزدیک و دور شدن اسکرول کنید</footer>
 </div>;
}
