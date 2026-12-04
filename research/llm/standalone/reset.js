// Recovery is intentionally network-only, so even an old lab SW can serve it.
const root=new URL('./',location.href);
const prefix='greyline-slm:'+root.href+':';
const button=document.getElementById('confirm-reset');
const status=document.getElementById('reset-status');
const back=document.getElementById('return-lab');
const ownRegistrations=async()=> (await navigator.serviceWorker.getRegistrations()).filter(r=>r.scope===root.href);
const ownKeys=async()=> (await caches.keys()).filter(k=>k.startsWith(prefix));
button.onclick=async()=>{
 button.disabled=true;back.hidden=true;status.textContent='Checking lab storage…';
 try{
  if(!navigator.serviceWorker||!globalThis.caches)throw Error('Browser storage is unavailable.');
  const registrations=await ownRegistrations();
  // An installing worker may still be writing assets. Never race an install.
  if(registrations.some(r=>r.installing))throw Error('A lab installation is in progress. Close other lab windows and try again after installation ends.');
  for(const r of registrations){
   if(!await r.unregister()&&(await ownRegistrations()).length)throw Error('Lab service worker could not be unregistered.');
  }
  const keys=await ownKeys();
  for(const k of keys)await caches.delete(k);
  // Clear only this lab's best-effort crash markers.
  try{for(const path of [root.pathname,new URL('index.html',root).pathname])sessionStorage.removeItem('greyline-slm:inference-stage:'+path);sessionStorage.removeItem('greyline-slm:lfm25:benchmark-journal:'+root.pathname);}catch{}
  if((await ownKeys()).length||(await ownRegistrations()).length)throw Error('Lab storage was recreated. Close other lab windows and retry.');
  status.textContent='Reset complete. '+keys.length+' offline cache(s) deleted. 0 lab caches remaining; lab service worker unregistered. Main game data untouched.';
  back.hidden=false;
 }catch(e){status.textContent='Reset not confirmed: '+String(e?.message||e);button.disabled=false;}
};
