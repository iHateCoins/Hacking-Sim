importScripts('./pack.js');
const root=new URL(self.registration.scope);
const key='greyline-slm:'+root.href+':'+PACK.release;
const paths=PACK.files.map(x=>new URL(x.path,root).href),known=new Set(paths);
const entry=new URL('index.html',root).href;
const gameEntry=new URL('game/index.html',root).href;
const hardwareEntry=new URL('hardware.html',root).href;
// Cache navigation by canonical path, never by fragment or search string.
function cachedTarget(request){
 const u=new URL(request.url);
 if(request.mode==='navigate'&&u.origin===root.origin){
  if(u.pathname===root.pathname||u.pathname===new URL(entry).pathname)return entry;
  if(u.pathname===new URL(hardwareEntry).pathname)return hardwareEntry;
  if(u.pathname===new URL('game/',root).pathname||u.pathname===new URL(gameEntry).pathname)return gameEntry;
 }
 return u.href;
}
async function report(message){
 console.log('[SLM install]',message);
 for(const client of await self.clients.matchAll({includeUncontrolled:true,type:'window'})){
  if(client.url.startsWith(root.href))client.postMessage({type:'install-status',message});
 }
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const c=await caches.open(key);
 const previous=(await caches.keys()).filter(name=>name.startsWith('greyline-slm:'+root.href+':')&&name!==key);
 let reused=0,downloaded=0;
 async function verified(res,f){if(!res?.ok||res.type==='opaque')return null;const data=await res.arrayBuffer();if(data.byteLength!==f.bytes)return null;const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');return digest===f.sha256?data:null;}
 try{
  let i=0;
  for(const f of PACK.files){
   await report('Installing '+(++i)+'/'+PACK.files.length+': '+f.path);
   const url=new URL(f.path,root).href;
   let res=null,data=null;
   // Revalidate same-scope previous bytes against this release, never trust path alone.
   for(const cacheName of previous){
    const candidate=await caches.match(url,{cacheName});
    if(!candidate)continue;
    try{const checked=await verified(candidate,f);if(checked){res=candidate;data=checked;reused++;break;}}catch{}
   }
   if(!data){
    res=await fetch(new Request(url,{cache:'reload',redirect:'error'}));
    data=await verified(res,f);
    if(!data)throw Error('Download or integrity verification failed: '+f.path);
    downloaded++;
   }
   const headers=new Headers(res.headers);headers.delete('content-encoding');headers.delete('content-length');
   headers.set('Cross-Origin-Resource-Policy','same-origin');
   if(url===entry||url===gameEntry||url===hardwareEntry){
    headers.set('Cross-Origin-Opener-Policy','same-origin');
    headers.set('Cross-Origin-Embedder-Policy','require-corp');
   }
   await c.put(url,new Response(data,{headers,status:200}));
  }
  await c.put(new URL('__install-report.json',root).href,new Response(JSON.stringify({reused,downloaded}),{headers:{'content-type':'application/json'}}));
  await report('Pack verified: '+reused+' reused, '+downloaded+' downloaded. Close and reopen or reload to activate.');
 }catch(e){await report('Install failed: '+String(e?.message||e)).catch(()=>{});await caches.delete(key);throw e;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('greyline-slm:'+root.href+':')&&name!==key)await caches.delete(name);
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;
 const target=cachedTarget(r);
 if(!known.has(target))return;
 event.respondWith((async()=>await caches.match(target,{cacheName:key})||new Response('SLM pack incomplete; reinstall this release.',{status:503}))());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='status'||!event.ports?.[0])return;
 event.waitUntil((async()=>{
  const hits=[];
  for(const path of paths)hits.push(!!await caches.match(path,{cacheName:key}));
  const stats=await caches.match(new URL('__install-report.json',root).href,{cacheName:key});
  const install=stats?await stats.json():null;
  event.ports[0].postMessage({install,complete:hits.every(Boolean),count:hits.filter(Boolean).length,total:paths.length,release:PACK.release});
 })());
});
