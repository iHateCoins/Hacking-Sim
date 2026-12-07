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
    say(registration?.active?'Offline files installed. Close/reopen or reload Bad Connection from the login screen to activate.':registration?.installing?'Preparing offline files…':'Offline installation not yet confirmed.');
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
  say('Offline game ready · '+result.release+' · '+result.cached+'/'+result.total+' files cached'+(registration?.waiting?' · Update ready after all Bad Connection windows close.':'')+'.');
}
check.onclick=()=>{inspect();inspectModel();};
async function start(){
  await storageStatus();
  if(!navigator.storage?.persist)protect.disabled=true;
  if(!window.isSecureContext||!navigator.serviceWorker){say('Offline mode requires HTTPS (or localhost) and service worker support.');check.disabled=true;return;}
  try{
    registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    const watch=worker=>worker?.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!registration.active)say('Offline installation failed; online play is still available.');else inspect();});
    watch(registration.installing);
    registration.addEventListener('updatefound',()=>watch(registration.installing));
    navigator.serviceWorker.addEventListener('controllerchange',()=>{inspect();inspectModel();});
    await inspect();await inspectModel();
  }catch{say('Offline installation unavailable. Online play is still available.');}
}
const modelStatusLabel=document.getElementById('model-status'),modelInstallButton=document.getElementById('model-install'),modelProgressBar=document.getElementById('model-progress');
let installingModel=false,installActivity=null,modelInspectEpoch=0;
async function modelRequest(type,timeout=10000){
 const controller=navigator.serviceWorker?.controller;
 if(!controller)return null;
 const channel=new MessageChannel();
 return await new Promise(resolve=>{
  let timer;
  const finish=value=>{clearTimeout(timer);channel.port1.close();if(type==='greyline-model-install')installActivity=null;resolve(value);};
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(null),timeout);};
  if(type==='greyline-model-install')installActivity=reset;
  reset();channel.port1.onmessage=e=>finish(e.data);
  try{controller.postMessage({type},[channel.port2]);}catch{finish(null);}
 });
}
async function inspectModel(){
 if(installingModel)return;
 const epoch=++modelInspectEpoch;
 if(!navigator.serviceWorker?.controller||!crossOriginIsolated){
  modelStatusLabel.textContent='Activate the offline game by reloading from the login screen, then install the local writing model.';
  modelInstallButton.disabled=true;return;
 }
 const s=await modelRequest('greyline-model-status');
 if(installingModel||epoch!==modelInspectEpoch)return;
 modelInstallButton.disabled=!s||!!s.installing||!navigator.onLine;
 modelInstallButton.textContent=s?.complete?'Verify / repair local model':'Install / repair local writing model';
 modelStatusLabel.textContent=s?.complete?'Local NPC writing ready · '+s.cached+'/'+s.total+' verified files cached.':s?.installing?'Model installation is running.':s?.installed?'Local model incomplete; repair when online.':s?'Local model not installed.':'Local model status unavailable.';
}
modelInstallButton.onclick=async()=>{
 if(installingModel)return;
 installingModel=true;modelInspectEpoch++;modelInstallButton.disabled=true;modelProgressBar.hidden=false;modelProgressBar.value=0;
 modelStatusLabel.textContent='Preparing verified model installation…';
 try{
  const s=await modelRequest('greyline-model-install',180000);
  if(!s?.ok)throw Error(s?.message||'Installation interrupted. Retry to reuse verified files.');
  modelProgressBar.value=100;modelStatusLabel.textContent='Local NPC writing ready · '+s.reused+' files reused / '+s.downloaded+' downloaded.';
  modelInstallButton.textContent='Verify / repair local model';
 }catch(e){modelStatusLabel.textContent='Installation failed: '+String(e?.message||e);}
 finally{installingModel=false;modelInstallButton.disabled=!navigator.onLine;}
};
navigator.serviceWorker?.addEventListener('message',e=>{
 const m=e.data;
 if(m?.type==='greyline-model-progress'){
  installActivity?.();modelProgressBar.hidden=false;modelProgressBar.value=100*m.bytes/m.totalBytes;
  modelStatusLabel.textContent='Verifying local model · '+m.done+'/'+m.total+' files · '+Math.round(m.bytes/1048576)+' MiB of '+Math.round(m.totalBytes/1048576)+' MiB';
 }
 if(m?.type==='greyline-model-ready'&&!installingModel)inspectModel();
 if(m?.type==='greyline-model-failed'&&!installingModel){modelStatusLabel.textContent='Model installation failed: '+m.message;modelInstallButton.disabled=!navigator.onLine;}
});
window.addEventListener('online',inspectModel);window.addEventListener('offline',inspectModel);
start();
