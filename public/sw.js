const CACHE="sarina-shell-v13";
const SHELL=[
 "/",
 "/manifest.webmanifest",
 "/sarina-logo.svg",
 "/SARINA_Icon_192.png",
 "/SARINA_Icon_512.png",
 "/SARINA_Maskable_512-1.png",
 "/apple-touch-icon.png",
 "/SARINA_Apple_Touch_180.png"
];
const MAX_STATIC_ENTRIES=120;
const NEVER_CACHE_PREFIXES=["/rest/","/auth/","/storage/","/functions/"];

function isCacheable(response){
 if(!response||!response.ok||response.type==="opaque")return false;
 const control=(response.headers.get("Cache-Control")||"").toLowerCase();
 return !control.includes("no-store")&&!control.includes("private")&&!response.headers.has("Set-Cookie");
}

async function storeStatic(request,response){
 if(!isCacheable(response))return;
 const cache=await caches.open(CACHE);
 await cache.put(request,response.clone());
 const keys=await cache.keys();
 if(keys.length>MAX_STATIC_ENTRIES){
  const removable=keys.filter(key=>!SHELL.includes(new URL(key.url).pathname));
  await Promise.all(removable.slice(0,Math.max(0,keys.length-MAX_STATIC_ENTRIES)).map(key=>cache.delete(key)));
 }
}

async function staleWhileRevalidate(request){
 const cache=await caches.open(CACHE);
 const cached=await cache.match(request);
 const refresh=fetch(request).then(async response=>{
  await storeStatic(request,response);
  return response;
 }).catch(()=>null);
 if(cached){
  void refresh;
  return cached;
 }
 return (await refresh)||Response.error();
}

self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(SHELL);
 })());
});

self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith("sarina-shell-")&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
  const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  clients.forEach(client=>client.postMessage({type:"SARINA_UPDATE_READY"}));
 })());
});

self.addEventListener("message",event=>{
 if(event.data?.type==="SKIP_WAITING")void self.skipWaiting();
});

self.addEventListener("fetch",event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin)return;
 if(NEVER_CACHE_PREFIXES.some(prefix=>url.pathname.startsWith(prefix)))return;

 if(request.mode==="navigate"){
  event.respondWith((async()=>{
   try{
    const response=await fetch(request,{cache:"no-store"});
    if(response.ok){const copy=response.clone();void caches.open(CACHE).then(cache=>cache.put("/",copy));}
    return response;
   }catch{return (await caches.match("/"))||Response.error();}
  })());
  return;
 }

 const hashedAsset=url.pathname.startsWith("/assets/")&&/[-.][a-zA-Z0-9_-]{8,}\.(js|css|woff2?|png|svg|webp|jpg|jpeg)$/.test(url.pathname);
 if(hashedAsset){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   const cached=await cache.match(request);
   if(cached)return cached;
   try{
    const response=await fetch(request);
    await storeStatic(request,response);
    return response;
   }catch{return Response.error();}
  })());
  return;
 }

 if(["script","style","image","font"].includes(request.destination)){
  event.respondWith(staleWhileRevalidate(request));
 }
});

function safeNotificationPath(value){
 try{
  const target=new URL(typeof value==="string"?value:"/",self.location.origin);
  if(target.origin!==self.location.origin)return "/";
  return target.pathname+target.search+target.hash;
 }catch{return "/";}
}

self.addEventListener("push",event=>{
 let payload={};
 try{payload=event.data?.json()||{};}catch{payload={body:event.data?.text?.()||""};}
 const title=typeof payload.title==="string"?payload.title.slice(0,80):"SARINA";
 const body=typeof payload.body==="string"?payload.body.slice(0,180):"یک رویداد جدید در SARINA برای شما ثبت شده است.";
 const options={
  body,
  icon:"/SARINA_Icon_192.png",
  badge:"/SARINA_Icon_192.png",
  tag:typeof payload.tag==="string"?payload.tag.slice(0,100):"sarina-update",
  renotify:false,
  data:{url:safeNotificationPath(payload.url)}
 };
 event.waitUntil(self.registration.showNotification(title,options));
});

self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=safeNotificationPath(event.notification.data?.url);
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of windows){
   if(new URL(client.url).origin!==self.location.origin)continue;
   try{
    await client.navigate(target);
    await client.focus();
    return;
   }catch{}
  }
  await self.clients.openWindow(target);
 })());
});
