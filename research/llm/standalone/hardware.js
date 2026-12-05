import {createResearchCity,residentCase} from './v12.js';
import {qualityCases} from './v14-review.js';
import {Game} from './sim-game/game.js';
import {NPC_PACKAGES as packages} from './sim-game/software.js';
import {PARTS as parts} from './sim-game/rig.js';
import {hostingStatus} from './sim-game/hosting-status.js';
import {repeatFlag} from './v14-quality.js';
const $=id=>document.getElementById(id);
let ready=false,running=false,stop=false,rows=[],adapter=null;
async function probe(){
 try{
  const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(a)adapter={description:a.info?.description??null,device:a.info?.device??null,vendor:a.info?.vendor??null,isFallbackAdapter:a.info?.isFallbackAdapter??a.isFallbackAdapter??null,maxBufferSize:a.limits.maxBufferSize,maxStorageBufferBindingSize:a.limits.maxStorageBufferBindingSize};
 }catch(e){adapter={error:String(e)};}
 try{
  if(navigator.serviceWorker.controller&&crossOriginIsolated){
   const ch=new MessageChannel();
   const status=await new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),15000);ch.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};navigator.serviceWorker.controller.postMessage({type:'status'},[ch.port2]);});
   ch.port1.close();ready=status?.complete===true;
  }
 }catch{}
 $('cap').textContent=(ready?'Verified offline pack ready':'Return to lab and install/update, then reload')+' · WebGPU adapter: '+(adapter&&!adapter.error?'available':'not confirmed')+' · logical CPU threads '+navigator.hardwareConcurrency;
 $('run').disabled=!ready||running;
}
const city=createResearchCity(Game,'greyline-v14-hardware');
const id=city.g.world.sim.order.find(id=>city.g.world.sim.people[id].age>=18);
const context=residentCase(city,id,'Private journal',null);
$('stop').onclick=()=>{stop=true;$('status').textContent='Stopping after current generation';};
$('run').onclick=async()=>{
 if(!ready||running)return;
 running=true;stop=false;$('run').disabled=true;$('stop').disabled=false;$('backend').disabled=true;$('threads').disabled=true;$('suite').disabled=true;$('policy').disabled=true;
 const backend=$('backend').value,threads=$('threads').value,count=Number($('suite').value),policy=$('policy').value;
 let engine=null;
 const run=async()=>{
  try{
   $('status').textContent='Preparing selected test cases';
   const cases=count===3?Array(3).fill(context):qualityCases(Game,count,{packages,parts,hostingStatus});
   const reviewHistory=[];
   engine=backend==='wasm'?await import('./engine.js'):await import('./engine-v4.js');
   for(let i=0;i<cases.length&&!stop&&document.visibilityState==='visible';i++){
    const start=performance.now();let lastTick=start,maxTimerGap=0;
    const monitor=setInterval(()=>{const now=performance.now();maxTimerGap=Math.max(maxTimerGap,now-lastTick);lastTick=now;},100);
    let r;
    try{r=await engine.generate({backend,context:{...cases[i],promptMode:policy,threads,variation:count===3?'liquid':'balanced',batchTokens:'64',contextTokens:'1024',outputLimit:'256',prefixCache:false,sentenceStop:false}},m=>{if(m.type==='stage')$('status').textContent=(i+1)+'/'+cases.length+' · '+m.stage;});}
    finally{clearInterval(monitor);}
    if(count!==3&&['simulation-v14.3.1','simulation-v14.3.2'].includes(policy)&&r.type==='result'&&repeatFlag(r.text,cases[i].channel,reviewHistory))r.flags=[...new Set([...(r.flags||[]),'near-duplicate recent draft'])];
    if(r.type==='result')reviewHistory.push({channel:cases[i].channel,text:r.text,acceptedDraft:!r.flags?.length});
    rows.push({...r,policy,suite:count,reviewId:cases[i].reviewId??null,channel:cases[i].channel,context:cases[i].contextPacket,quotedMessage:cases[i].quotedMessage||'',source:cases[i].simulationEvidence.source,requestedBackend:backend,requestedThreads:Number(threads),iteration:i+1,totalMs:performance.now()-start,maxTimerGapMs:maxTimerGap,visibility:document.visibilityState,at:new Date().toISOString()});
    $('results').textContent=rows.map(x=>x.requestedBackend+' / '+x.channel+' / '+x.iteration+' · '+(x.type==='error'?x.message:(x.generateMs/1000).toFixed(2)+' s · '+(x.offloadedLayers??0)+' GPU layers · '+x.text)).join('\n\n');
    $('export').disabled=false;
    if(r.type==='error')break;
   }
  }finally{if(engine)await engine.dispose();}
 };
 try{
  if(navigator.locks)await navigator.locks.request('greyline-v14-local-inference',{ifAvailable:true},lock=>{if(!lock)throw Error('Another session is using inference');return run();});
  else await run();
  $('status').textContent='Test ended. Export results or compare another backend.';
 }catch(e){$('status').textContent=String(e?.message||e);}
 finally{running=false;$('run').disabled=!ready;$('stop').disabled=true;$('backend').disabled=false;$('threads').disabled=false;$('suite').disabled=false;$('policy').disabled=false;}
};
$('export').onclick=()=>{
 const blob=new Blob([JSON.stringify({version:'V14.3.2',adapter,hardwareConcurrency:navigator.hardwareConcurrency,userAgent:navigator.userAgent,rows},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='greyline-v14.3.2-hardware.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
probe();
