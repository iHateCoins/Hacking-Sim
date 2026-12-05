// Verified local model assets, independent of the versioned game shell.
const MODEL_ID='lfm25-qad-q4_0-wllama-2.3.7-4.0.0';
const MODEL_BYTES=695755488, CHUNK_BYTES=16*1024*1024, CHUNK_COUNT=42;
const MODEL_SHA='bb741ebb106d543e9de114b843a3d3d73d51c74b5801e69da2abde821a0cb3e1';
const MODEL_ROOT=new URL('local-writing/',self.registration.scope);
const MODEL_CACHE='greyline-model:'+MODEL_ROOT.href+':'+MODEL_ID;
const MODEL_MANIFEST=new URL('model-pack.json',MODEL_ROOT).href;
const MODEL_READY=new URL('__verified-model.json',MODEL_ROOT).href;
const REQUIRED_RUNTIME=['runtime/esm/index.js','runtime/esm/single-thread/wllama.wasm','runtime/esm/multi-thread/wllama.wasm','runtime-v4/esm/index.js','runtime-v4/esm/wasm/wllama.wasm','runtime-v4/compat/wllama.wasm','models/chunks.json','models/LICENSE.txt','NOTICE.txt'];
let modelInstall=null;
function modelAsset(path){
 return typeof path==='string'&&/^(?:(?:runtime|runtime-v4|models)\/[a-zA-Z0-9_.\/-]+|NOTICE\.txt)$/.test(path)&&path.split('/').every(p=>p&&p!=='.'&&p!=='..');
}
function validateModelManifest(m){
 if(m?.id!==MODEL_ID||m.modelSha256!==MODEL_SHA||m.modelBytes!==MODEL_BYTES||!Array.isArray(m.files)||m.files.length>512)throw Error('Unexpected model manifest');
 const paths=new Map();let total=0;
 for(const f of m.files){
  if(!modelAsset(f.path)||paths.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<=0||f.bytes>128*1024*1024||!(/^[0-9a-f]{64}$/.test(f.sha256)))throw Error('Invalid model asset');
  paths.set(f.path,f);total+=f.bytes;
 }
 if(total!==m.bytes||total>900_000_000||REQUIRED_RUNTIME.some(p=>!paths.has(p)))throw Error('Incomplete runtime manifest');
 for(let i=0;i<CHUNK_COUNT;i++){
  const f=paths.get('models/chunk-'+String(i).padStart(3,'0')+'.bin');
  if(f?.bytes!==Math.min(CHUNK_BYTES,MODEL_BYTES-i*CHUNK_BYTES))throw Error('Incorrect model chunk layout');
 }
 if([...paths.keys()].filter(p=>/^models\/chunk-\d+\.bin$/.test(p)).length!==CHUNK_COUNT)throw Error('Unexpected model chunks');
 return m;
}
async function modelDigest(data){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');}
async function verifiedModelAsset(response,f){
 if(!response?.ok||response.type==='opaque')return null;
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength!==f.bytes||await modelDigest(bytes)!==f.sha256)return null;
 const headers=new Headers(response.headers);
 headers.delete('content-encoding');headers.delete('content-length');headers.set('Cross-Origin-Resource-Policy','same-origin');
 return new Response(bytes,{status:200,headers});
}
async function modelStatus(){
 const cache=await caches.open(MODEL_CACHE);
 let m;try{const saved=await cache.match(MODEL_MANIFEST);if(saved)m=validateModelManifest(await saved.json());}catch{}
 if(!m)return {id:MODEL_ID,complete:false,installed:false,installing:!!modelInstall};
 const marker=await cache.match(MODEL_READY);
 let cached=0,bytes=0;
 for(const f of m.files){if(await cache.match(new URL(f.path,MODEL_ROOT).href)){cached++;bytes+=f.bytes;}}
 return {id:MODEL_ID,complete:!!marker&&cached===m.files.length&&!modelInstall,installed:true,installing:!!modelInstall,cached,total:m.files.length,bytes,totalBytes:m.bytes};
}
async function modelProgress(message){
 try{for(const c of await self.clients.matchAll({includeUncontrolled:true,type:'window'}))if(c.url.startsWith(self.registration.scope))c.postMessage(message);}catch{}
}
// Known same-origin Greyline research pack. Revalidate every reused byte.
async function researchCaches(){
 const source=new URL('/greyhack-research/',MODEL_ROOT.origin);
 const prefix='greyline-slm:'+source.href+':';
 return (await caches.keys()).filter(n=>n.startsWith(prefix)).map(n=>({name:n,root:source}));
}
async function installModel(){
 const cache=await caches.open(MODEL_CACHE);
 let m;
 const current=await cache.match(MODEL_MANIFEST);
 if(current){try{m=validateModelManifest(await current.json());}catch{}}
 // Immutable manifest for this pinned asset set; repairs reuse it even offline.
 if(!m){
  const response=await fetch(new Request(MODEL_MANIFEST,{cache:'reload',redirect:'error'}));
  if(!response.ok)throw Error('Model assets are not available in this build');
  m=validateModelManifest(await response.json());
 }
 // Persist the validated manifest to resume interrupted installs, but withdraw readiness.
 await cache.delete(MODEL_READY);
 await cache.put(MODEL_MANIFEST,new Response(JSON.stringify(m),{headers:{'Content-Type':'application/json'}}));
 await modelProgress({type:'greyline-model-installing'});
 const old=await researchCaches();
 let downloaded=0,reused=0,done=0,bytes=0;
 for(const f of m.files){
  const url=new URL(f.path,MODEL_ROOT).href;
  let checked=null;
  try{checked=await verifiedModelAsset(await cache.match(url),f);}catch{}
  if(!checked)for(const prev of old){
   try{checked=await verifiedModelAsset(await (await caches.open(prev.name)).match(new URL(f.path,prev.root).href),f);}catch{}
   if(checked)break;
  }
  if(checked)reused++;
  else{
   checked=await verifiedModelAsset(await fetch(new Request(url,{cache:'reload',credentials:'same-origin',redirect:'error'})),f);
   if(!checked)throw Error('Model asset verification failed: '+f.path);
   downloaded++;
  }
  await cache.put(url,checked);done++;bytes+=f.bytes;
  await modelProgress({type:'greyline-model-progress',done,total:m.files.length,bytes,totalBytes:m.bytes,reused,downloaded});
 }
 // Commit readiness only when every asset passed verification.
 await cache.put(MODEL_READY,new Response(JSON.stringify({id:MODEL_ID}),{headers:{'Content-Type':'application/json'}}));
 return {reused,downloaded,bytes,total:m.files.length};
}
self.addEventListener('message',event=>{
 const type=event.data?.type,port=event.ports?.[0];
 if(!port||!['greyline-model-status','greyline-model-install'].includes(type))return;
 event.waitUntil((async()=>{
  if(type==='greyline-model-status'){try{port.postMessage(await modelStatus());}catch{port.postMessage({complete:false});}return;}
  if(!modelInstall)modelInstall=installModel().finally(()=>{modelInstall=null;});
  try{const result=await modelInstall;port.postMessage({ok:true,...result});await modelProgress({type:'greyline-model-ready'});}
  catch(e){const message=String(e?.message||e);port.postMessage({ok:false,message});await modelProgress({type:'greyline-model-failed',message});}
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const url=new URL(req.url);
 if(!url.href.startsWith(MODEL_ROOT.href))return;
 const path=url.pathname.slice(MODEL_ROOT.pathname.length);
 if(!modelAsset(path))return;
 // Requests made by the installer itself do not re-enter this handler.
 // Engine requests never silently download an unverified model.
 event.respondWith((async()=>await (await caches.open(MODEL_CACHE)).match(new URL(path,MODEL_ROOT).href)||new Response('Local model not installed or incomplete',{status:503}))());
});
