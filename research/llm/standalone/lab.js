const $=id=>document.getElementById(id);
const crashKey='greyline-slm:inference-stage:'+location.pathname;
function markStage(stage){try{sessionStorage.setItem(crashKey,stage);}catch{}}
function clearStage(){try{sessionStorage.removeItem(crashKey);}catch{}}
try{const previous=sessionStorage.getItem(crashKey);if(previous)$('status').textContent='Previous inference interrupted at: '+previous+'. No automatic retry.';}catch{}
const presets={
 marcus:["Private journal","Analytical, cautious, frustrated","My name is Marcus. I am 34 years old. I recently lost my job at a manufacturing company. My wife earns $2,400 per month. We have $3,200 in savings. Our monthly rent is $1,100. Our other monthly expenses total $1,800. We recently had a baby named Oliver. My friend Daniel works at a computer repair business. I have five years of experience repairing computers. I have an interview next Tuesday with a logistics company. My long-term goal is to own a home. My former employer offered me no severance.","Reflect on my financial situation, employment opportunities, and family responsibilities. Mention my child's name and how my friend might help."],
 job:['Private journal','Reserved, practical, frugal','Recently lost job. Looking for work. Budget tight.','Reflect on the situation without inventing an outcome.'],
 raise:['Private email','Optimistic, cautious with money','Received a raise at existing job.','Share the good news without mentioning an amount.'],
 social:['Public Consensus comment','Frugal, friendly','Public post asks about affordable computer upgrades.','Give a general opinion without naming businesses or sharing private details.'],
 friend:['Private email','Warm, sociable','Has not contacted friend for several weeks.','Check in without inventing shared experiences or plans.'],
 save:['Personal planner note','Organized, determined','Saving for an emergency fund. Goal not reached. Financial strain recently eased.','Express a realistic next priority without an amount or promise.']
};
function preset(){const p=presets[$('scenario').value];if(!p)return;['channel','personality','facts','intent'].forEach((id,i)=>$(id).value=p[i]);}
$('scenario').onchange=preset;preset();
let registration=null,ready=false,timer=null,pending=null,history=[],info=null,lastStage='Wllama startup',engine=null,disposing=false;
let installMessage='';
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='install-status'){installMessage=e.data.message;$('ready').textContent=installMessage;}});
function showCapabilities(){const isolated=globalThis.crossOriginIsolated===true&&typeof SharedArrayBuffer!=='undefined';$('capability').textContent=isolated?'Shared memory available; multiple threads can be tested.':'Shared memory unavailable on this page; inference falls back to one thread. Reload after installation.';}
const setReady=v=>{ready=v;$('generate').disabled=!v||!!pending||disposing;$('reset').disabled=!!pending||disposing;};
async function inspect(){
 const ctrl=navigator.serviceWorker?.controller;setReady(false);
 if(!ctrl){$('ready').textContent=registration?.active?'Pack installed. Close/reopen or reload this page to activate.':registration?.installing?(installMessage||'Installing pack. Keep this page open.'):'Offline pack not installed.';return;}
 const channel=new MessageChannel();
 const data=await new Promise(resolve=>{const timer=setTimeout(()=>{channel.port1.close();resolve(null);},15000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};ctrl.postMessage({type:'status'},[channel.port2]);});
 setReady(!!data?.complete);$('ready').textContent=data?.complete?'Offline ready · '+data.count+'/'+data.total+' files · '+data.release.slice(0,12)+(registration?.waiting?' · Update installed; close all lab windows and reopen.':''):registration?.installing?'Installing updated pack…':'Pack incomplete or unavailable.';
}
$('check').onclick=()=>inspect();
$('reset').onclick=async()=>{if(pending||disposing)return;clearStage();disposing=true;setReady(ready);$('unload').disabled=true;$('status').textContent='Unloading model before recovery…';try{await engine?.dispose();engine=null;}catch(e){console.warn('Unload before reset failed:',e);}finally{location.assign('./reset.html');}};
$('install').onclick=async()=>{
 if(!navigator.serviceWorker||!isSecureContext){$('ready').textContent='HTTPS or localhost is required.';return;}
 $('install').disabled=true;
 try{
  await navigator.storage?.persist?.().catch(()=>false);
  const existing=await navigator.serviceWorker.getRegistration('./');
  registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  if(existing?.active&&!registration.installing)await registration.update().catch(()=>{});
  const watch=w=>w?.addEventListener('statechange',()=>{if(w.state==='redundant'&&!registration.active)$('ready').textContent=installMessage.startsWith('Install failed:')?installMessage:'Install failed. Check storage, network and reload to retry.';else inspect();});
  watch(registration.installing);registration.addEventListener('updatefound',()=>watch(registration.installing));
  await inspect();
 }catch(e){$('ready').textContent='Install failed: '+e.message;}
 finally{$('install').disabled=false;}
};
async function start(){
 showCapabilities();
 try{info=await (await fetch('./metadata.json')).json();$('size').textContent=info.model+' · '+info.dtype+' · Pack: '+(info.bytes/1e6).toFixed(1)+' MB · release '+info.release.slice(0,12);}
 catch{$('size').textContent='Pack metadata unavailable.';}
 if(navigator.serviceWorker){registration=await navigator.serviceWorker.getRegistration('./');navigator.serviceWorker.addEventListener('controllerchange',inspect);await inspect();if(navigator.onLine)registration?.update().catch(()=>{});}
}
async function unload(message){
 clearStage();clearTimeout(timer);
 if(pending){pending=null;setReady(false);location.reload();return;}
 disposing=true;setReady(ready);$('unload').disabled=true;
 try{await engine?.dispose();engine=null;$('status').textContent=message;}
 catch(e){$('status').textContent='Unload failed; reload the lab: '+String(e?.message||e);}
 finally{disposing=false;setReady(ready);}
}
$('unload').onclick=()=>unload('Model unloaded.');
function receive(m){
 if(!pending)return;
 if(m.type==='stage'){lastStage=m.stage;markStage(m.stage);$('status').textContent=m.stage+'…';return;}
 if(m.type==='progress'){markStage('Model '+(m.status||'loading')+' '+(m.file||''));$('status').textContent='Model '+(m.status||'loading')+' '+(m.file||'')+' '+(Number.isFinite(m.progress)?Math.round(m.progress)+'%':'');return;}
 clearTimeout(timer);
 if(m.type==='error'){pending=null;clearStage();unload('Inference failed: '+m.message);return;}
 if(m.type!=='result')return;
 clearStage();
 $('output').textContent=m.text;
 $('metrics').textContent='Model load: '+(m.loadMs/1000).toFixed(2)+' s · Generation: '+(m.generateMs/1000).toFixed(2)+' s · '+m.outputTokens+' output tokens · '+(m.outputTokens/(m.generateMs/1000)).toFixed(2)+' tok/s (incl. prompt processing) · '+pending.variation+' (temperature '+m.sampling.temp+') · '+m.config.actualThreads+' actual thread(s) / '+m.config.requestedThreads+' requested · '+m.config.contextTokens+' context · '+m.config.maxTokens+' output limit';
 const identityFailure=m.flags.includes('assistant identity');
 history.push({...pending,text:m.text,raw:m.raw,flags:m.flags,promptVersion:m.promptVersion,sampling:m.sampling,config:m.config,prompt:m.prompt,promptTokens:m.promptTokens,outputTokens:m.outputTokens,identityFailure,loadMs:m.loadMs,generateMs:m.generateMs,at:new Date().toISOString()});if(history.length>50)history.shift();
 pending=null;setReady(ready);$('export').disabled=false;$('status').textContent=identityFailure?'Complete. Rejected: model identity leaked into NPC response.':m.flags.length?'Complete. Review: '+m.flags.join(', ')+'. Model stays loaded.':'Complete. Model stays loaded for the next response.';
 $('unload').disabled=false;
}
$('generate').onclick=async()=>{
 if(!ready||pending||disposing)return;
 const c={scenario:$('scenario').value,promptMode:$('prompt-mode').value,variation:$('variation').value,channel:$('channel').value,personality:$('personality').value.slice(0,180),facts:$('facts').value.slice(0,120000),intent:$('intent').value.slice(0,4000),threads:$('threads').value,contextTokens:$('context-tokens').value,outputLimit:$('output-limit').value,backend:$('backend').value,execution:'wllama-internal-worker'};
 if(!c.facts.trim()||!c.intent.trim()){$('status').textContent='Enter known facts and an intent.';return;}
 pending=c;setReady(ready);$('unload').disabled=false;$('output').textContent='';$('metrics').textContent='';$('status').textContent='Loading or generating locally…';
 lastStage='Wllama startup';markStage(lastStage);
 try{
  timer=setTimeout(()=>{if(pending){markStage(lastStage+' (timed out)');pending=null;setReady(false);location.reload();}},600000);
  engine=await import('./engine.js');
  receive(await engine.generate({backend:c.backend,context:c},receive));
 }catch(e){pending=null;clearStage();unload('Unable to start: '+String(e?.message||e));}
};
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({pack:info,userAgent:navigator.userAgent,outputs:history},null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='greyline-slm-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('pagehide',()=>{engine?.dispose().catch(()=>{});});
start().catch(e=>$('ready').textContent='Initialization failed: '+e.message);
