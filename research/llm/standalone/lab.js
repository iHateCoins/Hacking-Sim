import {createResearchCity,advanceResearchCity,citySummary,residentChoices,contactChoices,residentCase,connectedCases} from './v12.js';
import {renderDocument,documentProbe,documentFacts} from './v10.js';
const $=id=>document.getElementById(id);
const crashKey='greyline-slm:inference-stage:'+location.pathname;
function markStage(stage){try{sessionStorage.setItem(crashKey,stage);}catch{}}
function clearStage(){try{sessionStorage.removeItem(crashKey);}catch{}}
try{const previous=sessionStorage.getItem(crashKey);if(previous)$('status').textContent='Previous inference interrupted at: '+previous+'. No automatic retry.';}catch{}
let city=null,cityBusy=false;
let registration=null,ready=false,timer=null,pending=null,history=[],info=null,lastStage='Wllama startup',engine=null,disposing=false,comparing=false;
const journalKey='greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname;
try{
 const saved=JSON.parse(sessionStorage.getItem(journalKey)||'null');
 if(saved?.version===1){
  history=Array.isArray(saved.history)?saved.history.slice(-50):[];
  $('comparison').textContent=saved.comparison||'';$('comparison').hidden=!saved.comparison;
  $('compare-progress').textContent=saved.progress||'';
  if(saved.inFlight){
   history.push({...saved.inFlight,error:'Interrupted before completion; no automatic retry',at:new Date().toISOString()});
   $('comparison').textContent+='\n\nINTERRUPTED: '+(saved.inFlight.testLabel||saved.inFlight.promptMode)+' · batch '+saved.inFlight.batchTokens;
   $('compare-progress').textContent='Previous comparison interrupted. Earlier results retained.';
  }
  $('export').disabled=!history.length;
  persist();
 }
}catch{}
function persist(inFlight=null){
 try{
  const state={version:1,history:history.slice(-50),comparison:$('comparison').textContent,progress:$('compare-progress').textContent,inFlight};
  let encoded=JSON.stringify(state);
  while(encoded.length>1800000&&state.history.length>1){state.history.shift();encoded=JSON.stringify(state);}
  sessionStorage.setItem(journalKey,encoded);
 }catch{$('journal-warning').textContent='Session storage unavailable or full; export results before reloading.';}
}
let installMessage='';
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='install-status'){installMessage=e.data.message;$('ready').textContent=installMessage;}});
function showCapabilities(){const isolated=globalThis.crossOriginIsolated===true&&typeof SharedArrayBuffer!=='undefined';$('capability').textContent=isolated?'Shared memory available; multiple threads can be tested.':'Shared memory unavailable on this page; inference falls back to one thread. Reload after installation.';}
const setReady=v=>{ready=v;updateCityControls();$('reset').disabled=cityBusy||!!pending||disposing||comparing;};
async function inspect(){
 const ctrl=navigator.serviceWorker?.controller;setReady(false);
 if(!ctrl){$('ready').textContent=registration?.active?'Pack installed. Close/reopen or reload this page to activate.':registration?.installing?(installMessage||'Installing pack. Keep this page open.'):'Offline pack not installed.';return;}
 const channel=new MessageChannel();
 const data=await new Promise(resolve=>{const timer=setTimeout(()=>{channel.port1.close();resolve(null);},15000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};ctrl.postMessage({type:'status'},[channel.port2]);});
 setReady(!!data?.complete);$('ready').textContent=data?.complete?'Offline ready · '+data.count+'/'+data.total+' files · '+data.release.slice(0,12)+(data.install?' · '+data.install.reused+' reused / '+data.install.downloaded+' downloaded':'')+(registration?.waiting?' · Update installed; close all lab windows and reopen.':''):registration?.installing?'Installing updated pack…':'Pack incomplete or unavailable.';
}
$('check').onclick=()=>inspect();
$('reset').onclick=async()=>{if(cityBusy||pending||disposing||comparing)return;clearStage();disposing=true;setReady(ready);$('unload').disabled=true;$('status').textContent='Unloading model before recovery…';try{await engine?.dispose();engine=null;}catch(e){console.warn('Unload before reset failed:',e);}finally{location.assign('./reset.html');}};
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
 if(m.type==='error'){history.push({...pending,error:m.message,at:new Date().toISOString()});if(history.length>50)history.shift();pending=null;clearStage();$('export').disabled=false;persist();return false;}
 if(m.type!=='result')return;
 clearStage();
 $('output').textContent=m.text;$('output').hidden=comparing;
 $('metrics').hidden=comparing;
 $('metrics').textContent='Model load: '+(m.loadMs/1000).toFixed(2)+' s · Generation: '+(m.generateMs/1000).toFixed(2)+' s · '+m.outputTokens+' output tokens · '+(m.outputTokens/(m.generateMs/1000)).toFixed(2)+' tok/s (incl. prompt processing) · '+pending.variation+' (temperature '+m.sampling.temp+') · '+m.config.actualThreads+' actual thread(s) / '+m.config.requestedThreads+' requested · '+m.config.contextTokens+' context · '+m.config.maxTokens+' output limit · batch '+m.config.actualBatch+' actual / '+m.config.batchTokens+' requested · '+m.promptTokens+' prompt tokens · '+m.sampledTokens+' sampled tokens · first token '+(m.firstTokenMs==null?'n/a':(m.firstTokenMs/1000).toFixed(2)+' s')+' · subsequent decode '+(m.decodeTokPerSec==null?'n/a':m.decodeTokPerSec.toFixed(2)+' tok/s')+' · stop: '+m.stopReason+' · prefix retained '+m.cachedPrefixTokens+' tokens'+(m.cacheWarning?' · '+m.cacheWarning:'');
 const identityFailure=m.flags.includes('assistant identity');
 history.push({...pending,text:m.text,raw:m.raw,stopReason:m.stopReason,cachedPrefixTokens:m.cachedPrefixTokens,cacheWarning:m.cacheWarning,assistantPrefix:m.assistantPrefix,firstTokenMs:m.firstTokenMs,lastTokenMs:m.lastTokenMs,sampledTokens:m.sampledTokens,decodeTokPerSec:m.decodeTokPerSec,flags:m.flags,performanceDiagnostics:m.performanceDiagnostics,promptVersion:m.promptVersion,sampling:m.sampling,config:m.config,prompt:m.prompt,promptTokens:m.promptTokens,outputTokens:m.outputTokens,identityFailure,loadMs:m.loadMs,generateMs:m.generateMs,at:new Date().toISOString()});if(history.length>50)history.shift();
 pending=null;setReady(ready);$('export').disabled=false;$('status').textContent=identityFailure?'Complete. Rejected: model identity leaked into NPC response.':m.flags.length?'Complete. Review: '+m.flags.join(', ')+'. Model stays loaded.':'Complete. Model stays loaded for the next response.';
 $('unload').disabled=false;persist();
 return true;
}
function readContext(){return {variation:$('variation').value,threads:$('threads').value,batchTokens:$('batch-tokens').value,contextTokens:$('context-tokens').value,outputLimit:'256',prefixCache:false,sentenceStop:false,backend:'wasm',execution:'wllama-internal-worker'};}
async function run(c){
 if(cityBusy)return false;
 if(!c.facts.trim()||!c.intent.trim()){$('status').textContent='Enter known facts and an intent.';return;}
 if(!comparing){$('comparison').hidden=true;}
 pending=c;setReady(ready);$('unload').disabled=false;$('output').textContent='';$('metrics').textContent='';$('status').textContent='Loading or generating locally…';
 lastStage='Wllama startup';markStage(lastStage);persist(c);
 try{
  timer=setTimeout(()=>{if(pending){markStage(lastStage+' (timed out)');pending=null;setReady(false);location.reload();}},600000);
  engine=await import('./engine.js');
  const result=await engine.generate({backend:c.backend,context:c},receive);
  const ok=receive(result);
  if(!ok){await unload('Inference failed: '+(result.message||'Unknown error'));}
  return ok;
 }catch(e){history.push({...c,error:String(e?.message||e),at:new Date().toISOString()});pending=null;clearStage();$('export').disabled=false;persist();await unload('Unable to start: '+String(e?.message||e));return false;}
}
// Each suite snapshots settings before running; no concurrent inference or silent retries.
async function compareCases(cases,label){
 if(!ready||pending||disposing||comparing||cityBusy)return;
 if(cases.some(c=>!c.facts.trim()||!c.intent.trim())){$('status').textContent='Enter known facts and an intent.';return;}
 comparing=true;setReady(ready);$('comparison').textContent='';$('comparison').hidden=false;
 try{
  for(const [i,c] of cases.entries()){
   const name=c.testLabel||c.promptMode.toUpperCase();
   $('compare-progress').textContent='Comparing '+(i+1)+'/'+cases.length+': '+name;
   persist(c);
   const ok=await run(c);
   if(!ok){$('comparison').textContent+='\n\nFAILED: '+name+' · '+(history.at(-1)?.error||$('status').textContent);$('compare-progress').textContent='Comparison stopped at '+name+'; earlier results retained.';persist();return;}
   const result=history.at(-1);
   $('comparison').textContent+=(i?'\n\n':'')+name+' · '+(result.generateMs/1000).toFixed(2)+' s · '+result.promptTokens+' input / '+result.sampledTokens+' sampled tokens · first token '+(result.firstTokenMs==null?'n/a':(result.firstTokenMs/1000).toFixed(2)+' s')+' · batch '+result.config.actualBatch+' · '+result.variation+' · stop '+result.stopReason+' · prefix '+result.cachedPrefixTokens+' tokens\n'+result.text+(result.flags.length?'\nReview: '+result.flags.join(', '):'');
   persist();
  }
  $('compare-progress').textContent='Comparison complete. All '+cases.length+' '+label+' results are included in the JSON export.';persist();
 }finally{comparing=false;setReady(ready);}
}
let documentId=0,latestDocumentProbe=null;
$('doc-next').onclick=()=>{
 const doc=renderDocument({seed:42,id:documentId++,type:$('doc-type').value,style:$('doc-style').value,facts:documentFacts});
 $('doc-output').textContent=doc.filename+'\n\n'+doc.text;
};
$('doc-probe').onclick=()=>{try{const r=latestDocumentProbe=documentProbe();$('doc-metrics').textContent=r.checked+' checked · '+r.unique+' distinct documents · '+r.elapsedMs.toFixed(1)+' ms · '+r.modelCalls+' model calls · '+Object.entries(r.byType).map(([k,v])=>k+': '+v).join(', ');}catch(e){$('doc-metrics').textContent='FAIL: '+e.message;}};
// The city is isolated from all normal profiles. It advances only on explicit requests.
function updateCityControls(){
 const busy=cityBusy||!!pending||disposing||comparing;
 $('city-create').disabled=busy;
 for(const id of ['city-advance','city-resident','city-contact','city-preview'])$(id).disabled=busy||!city;
 for(const id of ['city-generate','city-suite','city-connected'])$(id).disabled=busy||!city||!ready;
 if(city&&city.days>=90)$('city-advance').disabled=true;
}
function fillOptions(el,items,previous){
 el.replaceChildren(...items.map(item=>{const o=document.createElement('option');o.value=item.id;o.textContent=item.label;return o;}));
 if(items.some(x=>x.id===previous))el.value=previous;
}
function refreshContacts(){
 if(!city||!$('city-resident').value)return;
 const el=$('city-contact'),old=el.value;
 fillOptions(el,contactChoices(city,$('city-resident').value).map(p=>({id:p.id,label:p.name+' · '+p.relationship})),old);
}
function refreshCity(){
 const s=citySummary(city),el=$('city-resident'),old=el.value;
 $('city-summary').hidden=false;$('city-summary').textContent=s.town+' · '+s.population+' residents · day '+s.day+' · '+s.withEvents+' with recent events';
 fillOptions(el,residentChoices(city).map(p=>({id:p.id,label:p.name+' · '+p.events+' recent event(s) · '+p.contacts+' contact(s)'})),old);
 refreshContacts();$('city-packet').textContent='';
}
function cityError(e){$('city-status').textContent='Research city: '+String(e?.message||e);}
$('city-create').onclick=async()=>{
 if(cityBusy||pending||disposing||comparing)return;
 cityBusy=true;updateCityControls();$('city-status').textContent='Creating separate in-memory city…';
 try{
  const [{Game},{NPC_PACKAGES},{PARTS},{hostingStatus}]=await Promise.all([import('./sim-game/game.js'),import('./sim-game/software.js'),import('./sim-game/rig.js'),import('./sim-game/hosting-status.js')]);
  city=createResearchCity(Game,$('city-seed').value,{packages:NPC_PACKAGES,parts:PARTS,hostingStatus});refreshCity();
  $('city-status').textContent='City ready. Advance days to observe actual resident events.';
 }catch(e){cityError(e);}finally{cityBusy=false;updateCityControls();}
};
$('city-advance').onclick=async()=>{
 if(!city||cityBusy||pending||disposing||comparing)return;
 cityBusy=true;updateCityControls();
 try{
  const days=Number($('city-days').value);
  if(city.days+days>90)throw Error('90-day limit; select fewer days or create a new city.');
  // Yield between days so a phone can paint progress and process UI events.
  for(let i=0;i<days;i++){
   $('city-status').textContent='Advancing '+(i+1)+'/'+days+' days…';
   await new Promise(resolve=>setTimeout(resolve,0));advanceResearchCity(city,1);
  }
  refreshCity();$('city-status').textContent='City advanced. Select a resident with recent events.';
 }catch(e){cityError(e);refreshCity();}finally{cityBusy=false;updateCityControls();}
};
$('city-resident').onchange=()=>{refreshContacts();$('city-packet').textContent='';};
$('city-contact').onchange=$('city-channel').onchange=()=>{$('city-packet').textContent='';};
function showCityPacket(c){
 $('city-packet').textContent=JSON.stringify({packet:c.contextPacket,evidence:c.simulationEvidence,...(c.quotedMessage?{quotedMessage:c.quotedMessage}:{} )},null,2);
 $('city-status').textContent=new TextEncoder().encode(JSON.stringify(c.contextPacket)).length+' packet bytes · day '+c.simulationEvidence.day+' · no changes to city state from inference';
}
function selectedCityCase(){
 return {...readContext(),...residentCase(city,$('city-resident').value,$('city-channel').value,$('city-contact').value)};
}
$('city-preview').onclick=()=>{try{showCityPacket(selectedCityCase());}catch(e){cityError(e);}};
$('city-generate').onclick=()=>{if(!ready||pending||disposing||comparing||cityBusy)return;try{const c=selectedCityCase();showCityPacket(c);return run(c);}catch(e){cityError(e);}};
$('city-suite').onclick=()=>{
 if(!ready||pending||disposing||comparing||cityBusy)return;
 try{
  const fixed=readContext(),residents=residentChoices(city),cases=[],used=new Set(),styles=new Set(),events=new Set();
  const add=(channel,filter)=>{const ranked=residents.filter(p=>!used.has(p.id)&&filter(p)).sort((a,b)=>Number(styles.has(a.style))-Number(styles.has(b.style))||Number(events.has(a.eventKind))-Number(events.has(b.eventKind))||b.events-a.events);for(const p of ranked){try{cases.push({...fixed,...residentCase(city,p.id,channel)});used.add(p.id);styles.add(p.style);if(p.eventKind)events.add(p.eventKind);return;}catch{}}};
  add('Private journal',p=>p.events>0);
  add('Private journal',p=>p.events>0);
  add('Personal planner note',p=>p.events>0);
  add('Private email',p=>p.contacts>0);
  add('Public Consensus post',()=>true);
  if(!cases.length)throw Error('No eligible cases. Advance the city first.');
  $('city-status').textContent=cases.length+' real resident cases selected; packets exported with each result.';
  return compareCases(cases,'V12.2 city');
 }catch(e){cityError(e);}
};
$('city-connected').onclick=async()=>{
 if(!ready||pending||disposing||comparing||cityBusy)return;
 let chain;try{chain=connectedCases(city);}catch(e){cityError(e);return;}
 const fixed=readContext();comparing=true;setReady(ready);$('comparison').textContent='';$('comparison').hidden=false;
 try{
  let c=chain.first;
  for(let i=0;i<3;i++){
   showCityPacket(c);$('compare-progress').textContent='V12.2 conversation '+(i+1)+'/3';
   if(!await run({...fixed,...c})){$('compare-progress').textContent='V12.2 stopped on inference error; earlier results retained.';return;}
   const result=history.at(-1),usable=!result.flags.length&&!!result.text.trim();
   result.worldSource=usable?'model candidate':'structural rejection';result.worldReviewRequired=true;
   $('comparison').textContent+=(i?'\n\n':'')+c.testLabel+' · '+(result.generateMs/1000).toFixed(2)+' s · '+result.promptTokens+' input tokens\n'+result.text+'\n['+result.worldSource+']'+(usable?'':'\nFlags: '+result.flags.join(', '));
   persist();
   if(!usable){$('compare-progress').textContent='V12.2 conversation stopped on structural rejection; no fabricated reply or retry.';return;}
   if(i===0)c=chain.next(result.text);
   if(i===1)c=chain.last(result.text);
  }
  $('compare-progress').textContent='V12.2 conversation complete. Review against exported simulation evidence.';
 }catch(e){cityError(e);}finally{comparing=false;setReady(ready);}
};
updateCityControls();
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({pack:info,userAgent:navigator.userAgent,outputs:history,remainingBatches:null,documentProbe:latestDocumentProbe},null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='greyline-slm-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('pagehide',()=>{engine?.dispose().catch(()=>{});});
start().catch(e=>$('ready').textContent='Initialization failed: '+e.message);
