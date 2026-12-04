const $=id=>document.getElementById(id);
const crashKey='greyline-slm:inference-stage:'+location.pathname;
function markStage(stage){try{sessionStorage.setItem(crashKey,stage);}catch{}}
function clearStage(){try{sessionStorage.removeItem(crashKey);}catch{}}
try{const previous=sessionStorage.getItem(crashKey);if(previous)$('status').textContent='Previous inference interrupted at: '+previous+'. No automatic retry.';}catch{}
const presets={
 job:['Private journal','Reserved, practical, frugal','Recently lost job. Looking for work. Budget tight.','Reflect on the situation without inventing an outcome.'],
 raise:['Private email','Optimistic, cautious with money','Received a raise at existing job.','Share the good news without mentioning an amount.'],
 social:['Public Consensus comment','Frugal, friendly','Public post asks about affordable computer upgrades.','Give a general opinion without naming businesses or sharing private details.'],
 friend:['Private email','Warm, sociable','Has not contacted friend for several weeks.','Check in without inventing shared experiences or plans.'],
 save:['Personal planner note','Organized, determined','Saving for an emergency fund. Goal not reached. Financial strain recently eased.','Express a realistic next priority without an amount or promise.']
};
function preset(){const p=presets[$('scenario').value];if(!p)return;['channel','personality','facts','intent'].forEach((id,i)=>$(id).value=p[i]);}
$('scenario').onchange=preset;preset();
let registration=null,ready=false,worker=null,timer=null,pending=null,history=[],info=null,lastStage='Worker startup',directBusy=false,directEngine=null;
const setReady=v=>{ready=v;$('generate').disabled=!v||!!pending;};
async function inspect(){
 const ctrl=navigator.serviceWorker?.controller;setReady(false);
 if(!ctrl){$('ready').textContent=registration?.active?'Pack installed. Close/reopen or reload this page to activate.':registration?.installing?'Installing pack. Keep this page open.':'Offline pack not installed.';return;}
 const channel=new MessageChannel();
 const data=await new Promise(resolve=>{const timer=setTimeout(()=>{channel.port1.close();resolve(null);},5000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};ctrl.postMessage({type:'status'},[channel.port2]);});
 setReady(!!data?.complete);$('ready').textContent=data?.complete?'Offline ready · '+data.count+'/'+data.total+' files · '+data.release.slice(0,12)+(registration?.waiting?' · Update installed; close all lab windows and reopen.':''):registration?.installing?'Installing updated pack…':'Pack incomplete or unavailable.';
}
$('check').onclick=()=>inspect();
$('reset').onclick=()=>{if(directBusy){$('status').textContent='Close this lab to stop direct inference, then open the reset page.';return;}unload('Opening lab reset…');location.assign('./reset.html');};
$('install').onclick=async()=>{
 if(!navigator.serviceWorker||!isSecureContext){$('ready').textContent='HTTPS or localhost is required.';return;}
 $('install').disabled=true;
 try{
  await navigator.storage?.persist?.().catch(()=>false);
  registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  await registration.update().catch(()=>{});
  const watch=w=>w?.addEventListener('statechange',()=>{if(w.state==='redundant'&&!registration.active)$('ready').textContent='Install failed. Check storage, network and reload to retry.';else inspect();});
  watch(registration.installing);registration.addEventListener('updatefound',()=>watch(registration.installing));
  await inspect();
 }catch(e){$('ready').textContent='Install failed: '+e.message;}
 finally{$('install').disabled=false;}
};
async function start(){
 try{info=await (await fetch('./metadata.json')).json();$('size').textContent=info.model+' · Pack: '+(info.bytes/1e6).toFixed(1)+' MB · release '+info.release.slice(0,12);}
 catch{$('size').textContent='Pack metadata unavailable.';}
 if(navigator.serviceWorker){registration=await navigator.serviceWorker.getRegistration('./');navigator.serviceWorker.addEventListener('controllerchange',inspect);await inspect();if(navigator.onLine)registration?.update().catch(()=>{});}
}
function unload(message){if(directBusy){$('status').textContent='Direct inference running; close the lab to stop.';return;}directEngine?.dispose().catch(()=>{});clearStage();clearTimeout(timer);worker?.terminate();worker=null;pending=null;$('status').textContent=message;$('unload').disabled=true;setReady(ready);}
$('unload').onclick=()=>unload('Model unloaded.');
function receive(m){
 if(!pending)return;
 if(m.type==='stage'){lastStage=m.stage;markStage(m.stage);$('status').textContent=m.stage+'…';return;}
 if(m.type==='progress'){markStage('Model '+(m.status||'loading')+' '+(m.file||''));$('status').textContent='Model '+(m.status||'loading')+' '+(m.file||'')+' '+(Number.isFinite(m.progress)?Math.round(m.progress)+'%':'');return;}
 clearTimeout(timer);
 if(m.type==='error'){unload('Inference failed: '+m.message);return;}
 if(m.type!=='result')return;
 clearStage();
 $('output').textContent=m.text;
 $('metrics').textContent='Model load: '+(m.loadMs/1000).toFixed(2)+' s · Generation: '+(m.generateMs/1000).toFixed(2)+' s';
 const identityFailure=/\b(smollm|hugging face|language model|ai assistant|helpful ai)\b/i.test(m.text);
 history.push({...pending,text:m.text,identityFailure,loadMs:m.loadMs,generateMs:m.generateMs,at:new Date().toISOString()});if(history.length>50)history.shift();
 pending=null;setReady(ready);$('export').disabled=false;$('status').textContent=identityFailure?'Complete. Rejected: model identity leaked into NPC response.':'Complete. Model stays loaded for the next response.';
 $('unload').disabled=false;
}
$('generate').onclick=async()=>{
 if(!ready||pending||directBusy)return;
 const c={channel:$('channel').value,personality:$('personality').value.slice(0,180),facts:$('facts').value.slice(0,700),intent:$('intent').value.slice(0,240),backend:$('backend').value,execution:$('execution').value};
 if(!c.facts.trim()||!c.intent.trim()){$('status').textContent='Enter known facts and an intent.';return;}
 pending=c;setReady(ready);$('unload').disabled=false;$('output').textContent='';$('metrics').textContent='';$('status').textContent='Loading or generating locally…';
 const prompt='Situation: '+c.facts+' Personality: '+c.personality+'. Write a '+c.channel.toLowerCase()+'. '+c.intent+' One or two sentences. Do not invent details.';
 lastStage='Worker startup';markStage(lastStage);
 try{
  if(c.execution==='direct'){
   worker?.terminate();worker=null;directBusy=true;$('unload').disabled=true;
   try{directEngine=await import('./engine.js');const result=await directEngine.generate({backend:c.backend,prompt},receive);directBusy=false;receive(result);}
   catch(e){directBusy=false;unload('Direct browser startup: '+String(e?.message||e));}
   return;
  }
  if(directEngine){await directEngine.dispose();directEngine=null;}
  if(!worker){
   worker=new Worker('./inference.js',{type:'module'});
   worker.onerror=e=>unload('Worker failed at '+lastStage+': '+(e.message||e.type||'no error detail')+'. Try Direct browser mode.');
   worker.onmessage=({data:m})=>receive(m);
  }
  timer=setTimeout(()=>unload('Inference timed out; model unloaded.'),180000);
  worker.postMessage({type:'generate',backend:c.backend,prompt});
 }catch(e){unload('Unable to start: '+e.message);}
};
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({pack:info,userAgent:navigator.userAgent,outputs:history},null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='greyline-slm-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('pagehide',()=>{worker?.terminate();worker=null;});
start().catch(e=>$('ready').textContent='Initialization failed: '+e.message);
