// Native Bad Connection browser adapter. Frozen V14.3.2 writing policy, production lifecycle.
import {LiveWriting,settings} from './v14-content.js';
import {effectiveBudget,metricSummary,mobileWritingDevice,writingBudget,writingRestMs,writingThreads} from './v14-policy.js';
const $=id=>document.getElementById(id);
let runtime=null,engine=null,engineKind=null,modelReady=false,loading=false,last=performance.now(),goodTicks=0,lastRender=0,nextAt=0,actualBackend='',lastResult=null,autoFailed=false,inFlight=false,needsDispose=false,fallbackCount=0,maxTimerGapMs=0,slowTicks=0,effective=0;
let monitorEvents=[],monitorRevision=0;
// Real-device preferences belong to profile selection, not the desktop fiction.
let nextProfilePrefs={};
const mobile=mobileWritingDevice(navigator);
let mobileRestUntil=0;
const restDeadline=()=>Math.max(nextAt,mobile?mobileRestUntil:0);
export function writingMonitorSnapshot(){
 if(location.hash!=='#dev'||!runtime)return null;
 const s=runtime.snapshot();return {ready:modelReady,enabled:s.enabled,active:s.active,fault:s.fault,backend:actualBackend||hardwareSettings(runtime.g).backend,budget:writingBudget(effective||hardwareSettings(runtime.g).budget,mobile),revision:monitorRevision,events:monitorEvents.slice()};
}
function hardwareSettings(g){const s=settings(g);if(!s.hardware){s.hardware={backend:'auto',budget:0};s.threads=2;}return s.hardware;}
function budgetFor(session,backend){const g=session.g,h=hardwareSettings(g),m=metricSummary(session.metrics),snap=session.snapshot();return writingBudget(h.budget||effectiveBudget({backend,pending:Math.max(1,snap.pending-snap.prepared),remainingMs:Math.max(1,((Math.floor(g.clock.min/1440)+1)*1440-g.clock.min)*1000),meanMs:m.meanMs,acceptance:m.acceptance}),mobile);}
const render=(g)=>{
 const status=$('v14-status'),toggle=$('v14-enable'),threads=$('v14-threads');
 if(!g||!runtime){toggle.checked=nextProfilePrefs.enabled??modelReady;toggle.disabled=!modelReady;threads.value=String(nextProfilePrefs.threads??2);threads.disabled=false;$('v14-backend').value=nextProfilePrefs.backend??'auto';$('v14-backend').disabled=false;$('v14-budget').value=String(nextProfilePrefs.budget??0);status.textContent='Changes here apply to the next profile you open. Untouched preferences remain as saved.';return;}
 const s=runtime.snapshot(),h=hardwareSettings(g);$('v14-backend').value=h.backend;$('v14-backend').disabled=s.active;$('v14-budget').value=String(h.budget);toggle.checked=s.enabled;toggle.disabled=!modelReady&&!s.enabled;threads.value=String(s.threads);threads.disabled=s.active;
 status.textContent=(s.enabled?'Enhanced writing enabled':'Enhanced writing off')+' · '+(modelReady?'local pack ready':'install the local model from the login screen')+
  (s.enabled?' · Day '+(s.day??'–')+' · SLM '+s.slm+'/'+s.target+' ('+s.slmPercent.toFixed(1)+'%) · procedural '+s.procedural+'/'+s.proceduralCap+' · combined '+s.combinedPercent.toFixed(1)+'% · '+s.prepared+' drafts · '+s.missed+' missed · '+(s.active?'generating':s.fault?'paused: '+s.fault:performance.now()<restDeadline()?(mobile?'mobile rest '+Math.ceil((restDeadline()-performance.now())/1000)+'s':'resource rest'):'ready')+' · backend '+(actualBackend||h.backend)+' · '+(h.budget===0?'adaptive '+effective+'%':writingBudget(h.budget,mobile)+'%')+' active budget':'')+(mobile?' · Mobile protection: max 25%, 20s minimum rest, max 2 CPU threads':'');
};
async function checkPack(){
 modelReady=false;
 try{
  const registration=await navigator.serviceWorker?.getRegistration(new URL('./',location.href).href);
  const expected=new URL('./',location.href).href;
  if(!registration||registration.scope!==expected||!navigator.serviceWorker.controller||!crossOriginIsolated)return;
  // The native worker independently verifies the pinned model and runtime assets.
  const c=new MessageChannel();
  const result=await new Promise(resolve=>{
   const timer=setTimeout(()=>resolve(null),15000);
   c.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};
   navigator.serviceWorker.controller.postMessage({type:'greyline-model-status'},[c.port2]);
  });
  c.port1.close();modelReady=result?.complete===true;
 }catch{}
}
async function generate(c,threads){
 if(!modelReady)return {type:'error',message:'Verified local pack unavailable'};
 const session=runtime,h=hardwareSettings(session.g),selected=h.backend,start=performance.now();
 if(inFlight||needsDispose)return {type:'error',message:'Inference session transition in progress'};
 inFlight=true;
 const attempt=async backend=>{
  const kind=backend==='wasm'?'legacy':'v4';
  if(engine&&engineKind!==kind){await engine.dispose();engine=null;}
  engine??=kind==='legacy'?await import('./engine.js'):await import('./engine-v4.js');engineKind=kind;
  const result=await engine.generate({backend,context:{...c,threads:String(backend==='webgpu'?1:writingThreads(threads,mobile)),variation:'balanced',batchTokens:'64',contextTokens:'1024',outputLimit:'256',prefixCache:false,sentenceStop:false}},()=>{});
  if(runtime!==session)return {...result,backend};
  actualBackend=backend;
  lastResult={backend,type:result.type,message:result.message??null,offloadedLayers:result.offloadedLayers??0,actualThreads:result.actualThreads??result.config?.actualThreads??null,loadMs:result.loadMs??null,generateMs:result.generateMs??null,timings:result.timings??null,compat:result.compat??null,nativeLog:result.nativeLog??null};
  return {...result,backend};
 };
 const run=async()=>{
  let result=await attempt(selected==='auto'?(navigator.gpu&&!autoFailed?'webgpu':'wasm'):selected);
  if(runtime===session&&settings(session.g).enabled&&selected==='auto'&&actualBackend==='webgpu'&&result.type==='error'&&document.visibilityState==='visible'){autoFailed=true;fallbackCount++;const failed=lastResult;result=await attempt('wasm');if(runtime===session&&lastResult)lastResult.gpuFailure=failed;}
  return result;
 };
 try{
  if(navigator.locks)return await navigator.locks.request('greyline-v14-local-inference',{ifAvailable:true},lock=>lock?run():({type:'error',message:'Another playable session is using local inference'}));
  return await run();
 }finally{
  inFlight=false;
  const finished=performance.now(),budget=budgetFor(session,actualBackend||'wasm'),rest=writingRestMs(finished-start,budget,mobile);
  if(mobile)mobileRestUntil=Math.max(mobileRestUntil,finished+rest);
  if(runtime===session){effective=budget;nextAt=finished+rest;}
 }
}
export function installLiveWriting({getGame,fs,sources,save}){
 const attach=g=>{
  if((runtime?.g??null)===g)return;
  if(runtime){runtime.stop();needsDispose=!!engine||inFlight;}
  monitorEvents=[];monitorRevision++;
  runtime=g?new LiveWriting(g,{fs,sources,generate,onEvent:event=>{if(runtime?.g!==g||location.hash!=='#dev')return;monitorEvents.push(event);if(monitorEvents.length>160)monitorEvents.shift();monitorRevision++;}}):null;if(g){const fresh=!g.s.v14Writing;const s=settings(g);hardwareSettings(g);if(fresh)s.autoEnableOnInstall=true;if(s.autoEnableOnInstall&&modelReady){runtime.enable(true);delete s.autoEnableOnInstall;}
  if(Object.keys(nextProfilePrefs).length){const q=nextProfilePrefs;nextProfilePrefs={};if(q.backend!==undefined)hardwareSettings(g).backend=q.backend;if(q.budget!==undefined)hardwareSettings(g).budget=q.budget;if(q.threads!==undefined)runtime.setThreads(q.threads);if(q.enabled!==undefined){delete s.autoEnableOnInstall;runtime.enable(q.enabled&&modelReady);}save();}
  }
  const controls=$('writing-controls'),home=$('writing-controls-home');if(g&&location.hash==='#dev')$('start-menu').append(controls);else home.before(controls);$('v14-export').hidden=!(g&&location.hash==='#dev');
  nextAt=0;actualBackend='';lastResult=null;autoFailed=false;fallbackCount=0;maxTimerGapMs=0;slowTicks=0;effective=0;
 };
 const refreshPack=async()=>{await checkPack();const g=getGame();attach(g);if(g&&modelReady&&settings(g).autoEnableOnInstall){runtime.enable(true);delete settings(g).autoEnableOnInstall;save();}render(g);};
 refreshPack();
 navigator.serviceWorker?.addEventListener('controllerchange',refreshPack);
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='greyline-model-ready'||e.data?.type==='greyline-model-failed')refreshPack();if(e.data?.type==='greyline-model-installing'){modelReady=false;runtime?.stop();needsDispose=!!engine||inFlight;}});
 window.addEventListener('pagehide',()=>{runtime?.stop();});
 $('v14-enable').addEventListener('change',()=>{
  const g=getGame();if(!g){nextProfilePrefs.enabled=$('v14-enable').checked;render(null);return;}attach(g);
  delete settings(g).autoEnableOnInstall;runtime.enable($('v14-enable').checked&&modelReady);save();render(g);
 });
 $('v14-threads').addEventListener('change',()=>{
  const g=getGame();if(!g){nextProfilePrefs.threads=Number($('v14-threads').value);render(null);return;}attach(g);runtime.setThreads(Number($('v14-threads').value));save();render(g);
 });
 $('v14-backend').addEventListener('change',()=>{
  const g=getGame();if(!g){nextProfilePrefs.backend=$('v14-backend').value;render(null);return;}if(runtime?.active)return;attach(g);hardwareSettings(g).backend=$('v14-backend').value;autoFailed=false;actualBackend='';runtime.enable(settings(g).enabled);nextAt=0;save();render(g);
 });
 $('v14-budget').addEventListener('change',()=>{
  const g=getGame();if(!g){nextProfilePrefs.budget=Number($('v14-budget').value);render(null);return;}attach(g);hardwareSettings(g).budget=Number($('v14-budget').value);nextAt=0;save();render(g);
 });
 $('v14-export').addEventListener('click',()=>{
  const g=getGame();if(!g||!runtime)return;
  const blob=new Blob([JSON.stringify({version:'V15',hardware:{...hardwareSettings(g),effectiveBudget:effective,mobileProtection:mobile,remainingRestMs:Math.max(0,restDeadline()-performance.now()),effectiveCpuThreads:writingThreads(settings(g).threads,mobile),actualBackend,lastResult,fallbackCount,maxTimerGapMs,slowTicks,hardwareConcurrency:navigator.hardwareConcurrency,webgpu:!!navigator.gpu,userAgent:navigator.userAgent},seed:g.s.seed,clock:g.clock.min,history:g.s.v14History??null,coverage:runtime.snapshot(),reviewSamples:runtime.reviewSamples()},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='greyline-v15-coverage.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 setInterval(()=>{
  const now=performance.now(),dt=now-last;last=now;
  goodTicks=dt<450?Math.min(3,goodTicks+1):0;
  const g=getGame();attach(g);
  if((needsDispose||!g||!modelReady||!settings(g).enabled)&&!inFlight&&!loading){needsDispose=false;if(engine){loading=true;const e=engine;engine=null;e.dispose().catch(()=>{}).finally(()=>{loading=false;});}}
  if(!g){render(null);return;}
  maxTimerGapMs=Math.max(maxTimerGapMs,dt);if(dt>=450)slowTicks++;
  const s=settings(g);
  try{
   // Real foreground timer health: suppress new jobs on slow ticks, not fixed post-generation delays.
   if(s.enabled&&modelReady)runtime.pulse({allowed:modelReady&&!loading&&!inFlight&&!needsDispose&&now>=restDeadline()&&document.visibilityState==='visible'&&goodTicks>=3&&g.timeScale===1});
  }catch(e){runtime.enable(false);runtime.fault=String(e?.message||e);console.warn('Local writing paused',e);}
  if(document.visibilityState==='visible'&&now-lastRender>1000){lastRender=now;render(g);}
 },250);
}
