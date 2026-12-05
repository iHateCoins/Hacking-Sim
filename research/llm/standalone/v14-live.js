// Browser adapter only. Game logic and saved content remain in v14-content.
import {LiveWriting,settings} from './v14-content.js';
const $=id=>document.getElementById(id);
let runtime=null,engine=null,modelReady=false,loading=false,last=performance.now(),goodTicks=0,lastRender=0;
const render=(g)=>{
 const status=$('v14-status'),toggle=$('v14-enable'),threads=$('v14-threads');
 if(!g||!runtime){toggle.checked=false;toggle.disabled=true;return;}
 const s=runtime.snapshot();toggle.checked=s.enabled;toggle.disabled=!modelReady&&!s.enabled;threads.value=String(s.threads);threads.disabled=s.active;
 status.textContent=(s.enabled?'Enhanced writing enabled':'Enhanced writing off')+' · '+(modelReady?'local pack ready':'install/update from research lab first')+
  (s.enabled?' · Day '+(s.day??'–')+' · SLM '+s.slm+'/'+s.target+' ('+s.slmPercent.toFixed(1)+'%) · procedural '+s.procedural+'/'+s.proceduralCap+' · combined '+s.combinedPercent.toFixed(1)+'% · '+s.prepared+' drafts · '+s.missed+' missed · '+(s.active?'generating':s.fault?'paused: '+s.fault:'ready'):'');
};
async function checkPack(){
 modelReady=false;
 try{
  const registration=await navigator.serviceWorker?.getRegistration(new URL('./',location.href).href);
  const expected=new URL('../',location.href).href;
  if(!registration||registration.scope!==expected||!navigator.serviceWorker.controller||!crossOriginIsolated)return;
  // The parent verified pack includes the model, both WASM variants and game.
  const c=new MessageChannel();
  const result=await new Promise(resolve=>{
   const timer=setTimeout(()=>resolve(null),15000);
   c.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};
   navigator.serviceWorker.controller.postMessage({type:'status'},[c.port2]);
  });
  c.port1.close();modelReady=result?.complete===true;
 }catch{}
}
async function generate(c,threads){
 // Check readiness again at dispatch; no implicit model download on the playable page.
 if(!modelReady) return {type:'error',message:'Verified local pack unavailable'};
 const run=async()=>{
  engine??=await import('./engine.js');
  return engine.generate({backend:'wasm',context:{...c,threads:String(threads),variation:'balanced',batchTokens:'64',contextTokens:'1024',outputLimit:'256',prefixCache:false,sentenceStop:false}},()=>{});
 };
 if(navigator.locks)return navigator.locks.request('greyline-v14-local-inference',{ifAvailable:true},lock=>lock?run():({type:'error',message:'Another playable session is using local inference'}));
 return run();
}
export function installLiveWriting({getGame,fs,sources,save}){
 const attach=g=>{
  if(runtime?.g===g)return;
  runtime?.stop();
  runtime=g?new LiveWriting(g,{fs,sources,generate}):null;
 };
 const refreshPack=async()=>{await checkPack();render(getGame());};
 refreshPack();
 navigator.serviceWorker?.addEventListener('controllerchange',refreshPack);
 $('v14-enable').addEventListener('change',()=>{
  const g=getGame();if(!g)return;attach(g);
  runtime.enable($('v14-enable').checked&&modelReady);save();render(g);
 });
 $('v14-threads').addEventListener('change',()=>{
  const g=getGame();if(!g)return;attach(g);runtime.setThreads(Number($('v14-threads').value));save();render(g);
 });
 $('v14-export').addEventListener('click',()=>{
  const g=getGame();if(!g||!runtime)return;
  const blob=new Blob([JSON.stringify({version:'V14.0',seed:g.s.seed,clock:g.clock.min,history:g.s.v14History??null,coverage:runtime.snapshot()},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='greyline-v14-coverage.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 setInterval(()=>{
  const now=performance.now(),dt=now-last;last=now;
  goodTicks=dt<450?Math.min(3,goodTicks+1):0;
  const g=getGame();attach(g);
  if(!g){render(null);return;}
  const s=settings(g);
  try{
   // Real foreground timer health: suppress new jobs on slow ticks, not fixed post-generation delays.
   runtime.pulse({allowed:modelReady&&!loading&&document.visibilityState==='visible'&&goodTicks>=3&&g.timeScale===1});
  }catch(e){runtime.enable(false);runtime.fault=String(e?.message||e);console.warn('V14 writing paused',e);}
  if(!s.enabled&&!runtime.active&&engine&&!loading){loading=true;const e=engine;engine=null;e.dispose().catch(()=>{}).finally(()=>{loading=false;});}
  if(now-lastRender>1000){lastRender=now;render(g);}
 },250);
}
