importScripts('./pack.js');
const root=new URL(self.registration.scope);
const key='greyline-slm:'+root.href+':'+PACK.release;
const paths=PACK.files.map(x=>new URL(x.path,root).href),known=new Set(paths);
const entry=new URL('index.html',root).href;
async function report(message){
 console.log('[SLM install]',message);
 for(const client of await self.clients.matchAll({includeUncontrolled:true,type:'window'})){
  if(client.url.startsWith(root.href))client.postMessage({type:'install-status',message});
 }
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const c=await caches.open(key);
 try{
  let i=0;
  for(const f of PACK.files){
   await report('Installing '+(++i)+'/'+PACK.files.length+': '+f.path);
   const url=new URL(f.path,root).href;
   const res=await fetch(new Request(url,{cache:'reload',redirect:'error'}));
   if(!res.ok||res.type==='opaque')throw Error('Download failed: '+f.path+' ('+res.status+')');
   // Each model transport chunk is at most 16 MiB. Avoid a full GGUF allocation here.
   const data=await res.arrayBuffer();
   if(data.byteLength!==f.bytes)throw Error('Size mismatch: '+f.path);
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
   if(digest!==f.sha256)throw Error('Integrity mismatch: '+f.path);
   const headers=new Headers(res.headers);headers.delete('content-encoding');headers.delete('content-length');
   headers.set('Cross-Origin-Resource-Policy','same-origin');
   if(url===entry){
    headers.set('Cross-Origin-Opener-Policy','same-origin');
    headers.set('Cross-Origin-Embedder-Policy','require-corp');
   }
   await c.put(url,new Response(data,{headers,status:200}));
  }
  await report('Pack verified. Close and reopen or reload to activate.');
 }catch(e){await report('Install failed: '+String(e?.message||e)).catch(()=>{});await caches.delete(key);throw e;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('greyline-slm:'+root.href+':')&&name!==key)await caches.delete(name);
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;
 const u=new URL(r.url);
 const target=r.mode==='navigate'&&u.origin===root.origin&&(u.pathname===root.pathname||u.pathname===new URL(entry).pathname)?entry:u.href;
 if(!known.has(target))return;
 event.respondWith((async()=>await caches.match(target,{cacheName:key})||new Response('SLM pack incomplete; reinstall this release.',{status:503}))());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='status'||!event.ports?.[0])return;
 event.waitUntil((async()=>{
  const hits=[];
  for(const path of paths)hits.push(!!await caches.match(path,{cacheName:key}));
  event.ports[0].postMessage({complete:hits.every(Boolean),count:hits.filter(Boolean).length,total:paths.length,release:PACK.release});
 })());
});
