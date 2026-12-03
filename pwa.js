// Host-only PWA controls. No dependency on the simulation or its saved data.
const status=document.getElementById('offline-status');
const protect=document.getElementById('offline-protect');
const check=document.getElementById('offline-check');
const storage=document.getElementById('offline-storage');
const say=text=>status.textContent=text;
let registration=null;
async function storageStatus(){
  try{
    const persistent=await navigator.storage?.persisted?.();
    storage.textContent=persistent===true?'Persistent storage granted. Keep external save backups.':persistent===false?'Storage may be evicted by the browser.':'Storage protection status unavailable.';
  }catch{storage.textContent='Storage protection status unavailable.';}
}
protect.onclick=async()=>{
  protect.disabled=true;
  try{await navigator.storage?.persist?.();}catch{}
  await storageStatus();protect.disabled=false;
};
async function inspect(){
  const controller=navigator.serviceWorker?.controller;
  if(!controller){
    say(registration?.active?'Offline files installed. Close/reopen or reload Greyline from the login screen to activate.':registration?.installing?'Preparing offline files…':'Offline installation not yet confirmed.');
    return;
  }
  const channel=new MessageChannel();
  const result=await new Promise(resolve=>{
    const timer=setTimeout(()=>{channel.port1.close();resolve(null);},5000);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
    try{controller.postMessage({type:'greyline-offline-status'},[channel.port2]);}
    catch{clearTimeout(timer);channel.port1.close();resolve(null);}
  });
  if(!result?.complete){say('Offline readiness not confirmed. Keep internet access for now.');return;}
  say('Offline game ready · '+result.release+' · '+result.cached+'/'+result.total+' files cached'+(registration?.waiting?' · Update ready after all Greyline windows close.':'')+'. AI model not included yet.');
}
check.onclick=()=>inspect();
async function start(){
  await storageStatus();
  if(!navigator.storage?.persist)protect.disabled=true;
  if(!window.isSecureContext||!navigator.serviceWorker){say('Offline mode requires HTTPS (or localhost) and service worker support.');check.disabled=true;return;}
  try{
    registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    const watch=worker=>worker?.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!registration.active)say('Offline installation failed; online play is still available.');else inspect();});
    watch(registration.installing);
    registration.addEventListener('updatefound',()=>watch(registration.installing));
    navigator.serviceWorker.addEventListener('controllerchange',inspect);
    await inspect();
  }catch{say('Offline installation unavailable. Online play is still available.');}
}
start();
