importScripts('./pack.js');
const root=new URL(self.registration.scope);
const key='greyline-slm:'+root.href+':'+PACK.release;
const paths=PACK.files.map(x=>new URL(x.path,root).href),known=new Set(paths);
const entry=new URL('index.html',root).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 if((await caches.keys()).includes(key))throw Error('Release ID already exists');
 const c=await caches.open(key);
 try{
  for(const f of PACK.files){
   const url=new URL(f.path,root).href;
   const res=await fetch(new Request(url,{cache:'reload',redirect:'error'}));
   if(!res.ok||res.type==='opaque')throw Error('Download failed: '+f.path);
   // Validate the model and runtime bytes before trusting this release. One file at a time.
   const data=await res.arrayBuffer();
   if(data.byteLength!==f.bytes)throw Error('Size mismatch: '+f.path);
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
   if(digest!==f.sha256)throw Error('Integrity mismatch: '+f.path);
   const headers=new Headers(res.headers);headers.delete('content-encoding');headers.delete('content-length');
   await c.put(url,new Response(data,{headers,status:200}));
  }
 }catch(e){await caches.delete(key);throw e;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('greyline-slm:'+root.href+':')&&name!==key)await caches.delete(name);
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;
 const u=new URL(r.url);
 const target=r.mode==='navigate'&&u.origin===root.origin&&(u.pathname===root.pathname||u.pathname===new URL(entry).pathname)?entry:u.href;
 if(!known.has(target))return;
 event.respondWith((async()=>{const c=await caches.open(key);return await c.match(target)||new Response('SLM pack incomplete; reinstall this release.',{status:503});})());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='status'||!event.ports?.[0])return;
 event.waitUntil((async()=>{
  const c=await caches.open(key),hits=await Promise.all(paths.map(x=>c.match(x)));
  event.ports[0].postMessage({complete:hits.every(Boolean),count:hits.filter(Boolean).length,total:paths.length,release:PACK.release});
 })());
});
