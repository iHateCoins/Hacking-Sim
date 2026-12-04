import {createResearchCity,advanceResearchCity,citySummary,residentChoices,contactChoices,residentCase,connectedCases} from './v12.js';
import {simulationPacket} from './v11.js';
import {worldCase,worldCaseCount,selectWorldText} from './v10-world.js';
import {renderDocument,documentProbe,documentFacts} from './v10.js';
import {comparisonModes,refinementModes,finalModes} from './prompts.js';
import {monthlyBudget,structuredModes} from './structured.js';
import {prioritizedModes} from './prioritized.js';
const $=id=>document.getElementById(id);
const crashKey='greyline-slm:inference-stage:'+location.pathname;
function markStage(stage){try{sessionStorage.setItem(crashKey,stage);}catch{}}
function clearStage(){try{sessionStorage.removeItem(crashKey);}catch{}}
try{const previous=sessionStorage.getItem(crashKey);if(previous)$('status').textContent='Previous inference interrupted at: '+previous+'. No automatic retry.';}catch{}
const presets={
 shortvoice:['Private journal','Blunt, casual, sarcastic',"Unemployed father. $800 monthly shortfall. Job offer covers expenses but costs evenings with my daughter. Not accepted.",'Vent about the choice.'],
 voice:['Private journal','Casual, blunt, sarcastic. Uses everyday words and short sentences. Hides fear behind humor. Never sounds formal.',"I lost my job. We're short $800 every month. A new job would pay the bills, but I'd miss evenings with my daughter. I haven't accepted it yet.",'Vent about the unfair choice between paying bills and being there for my daughter. Sound like a real person writing to themselves.'],
 marcus:["Private journal","Analytical, cautious, frustrated","My name is Marcus. I am 34 years old. I recently lost my job at a manufacturing company. My wife earns $2,400 per month. We have $3,200 in savings. Our monthly rent is $1,100. Our other monthly expenses total $1,800. We recently had a baby named Oliver. My friend Daniel works at a computer repair business. I have five years of experience repairing computers. I have an interview next Tuesday with a logistics company. My long-term goal is to own a home. My former employer offered me no severance.","Reflect on my financial situation, employment opportunities, and family responsibilities. Mention my child's name and how my friend might help."],
 job:['Private journal','Reserved, practical, frugal','Recently lost job. Looking for work. Budget tight.','Reflect on the situation without inventing an outcome.'],
 raise:['Private email','Optimistic, cautious with money','Received a raise at existing job.','Share the good news without mentioning an amount.'],
 social:['Public Consensus comment','Frugal, friendly','Public post asks about affordable computer upgrades.','Give a general opinion without naming businesses or sharing private details.'],
 friend:['Private email','Warm, sociable','Has not contacted friend for several weeks.','Check in without inventing shared experiences or plans.'],
 save:['Personal planner note','Organized, determined','Saving for an emergency fund. Goal not reached. Financial strain recently eased.','Express a realistic next priority without an amount or promise.']
};
// V8 extras are deliberately separate; old prompts keep the exact original facts and task.
const extras={
 voice:{identity:'Adrian, unemployed father',requiredDetails:'$800 monthly shortfall; job offer would pay bills but cost evenings with my daughter; offer not accepted'},
 shortvoice:{identity:'Adrian, unemployed father',requiredDetails:'$800 monthly shortfall; job offer would cover bills but cost evenings with my daughter; offer not accepted'},
 marcus:{identity:'Marcus, 34, unemployed father',derivedFacts:monthlyBudget({income:2400,expenses:1100+1800,savings:3200}),requiredDetails:'$500 monthly shortfall; son Oliver; Daniel as a possible employment contact at the computer repair business'},
 job:{requiredDetails:'Lost my job; looking for work'},
 raise:{requiredDetails:'I received a raise at my existing job'},
 social:{requiredDetails:'A specific affordable computer upgrade suggestion'},
 friend:{requiredDetails:'Check in with my friend'},
 save:{requiredDetails:'Emergency fund goal; next step toward saving'}
};
// V9 consciously omits unrelated background; explicit editable replacements.
const priorityPresets={
 voice:{priorityFacts:"Lost my job. We're $800 short per month. New job offer would cover bills but I'd miss evenings with my daughter. Not accepted.",priorityIntent:"Vent about the unfair choice. Mention $800, my daughter and the still-undecided offer.",requiredTerms:'$800\ndaughter'},
 shortvoice:{priorityFacts:"Lost my job. We're $800 short per month. New job offer would cover bills but I'd miss evenings with my daughter. Not accepted.",priorityIntent:"Vent about the unfair choice. Mention $800, my daughter and the still-undecided offer.",requiredTerms:'$800\ndaughter'},
 marcus:{priorityFacts:"Household shortfall: $500/month. Savings: $3,200. Baby son Oliver. Friend Daniel works in computer repair; I have five years of computer repair experience. Logistics interview next Tuesday.",priorityIntent:"Reflect on money and job options. Mention $500, Oliver and Daniel as a possible employment contact.",requiredTerms:'$500\nOliver\nDaniel'},
 job:{priorityFacts:"Lost my job. Looking for work. Tight budget.",priorityIntent:"Reflect on job loss without claiming an outcome."},
 raise:{priorityFacts:"I received a raise at my existing job.",priorityIntent:"Share my good news, no amount or promotion.",requiredTerms:'raise'},
 social:{priorityFacts:"Public post: What are some affordable computer upgrades?",priorityIntent:"Recommend a specific budget upgrade without naming businesses or disclosing private details."},
 friend:{priorityFacts:"Haven't contacted my friend for several weeks.",priorityIntent:"Check in, without inventing plans or shared experiences."},
 save:{priorityFacts:"Saving for an emergency fund, not reached yet. Financial pressure recently eased.",priorityIntent:"Give one realistic next step for the emergency fund, no amount or promise.",requiredTerms:'emergency fund'}
};
function presetContext(scenario){
 const p=presets[scenario];if(!p)return null;
 const [channel,personality,facts,intent]=p;
 return {scenario,channel,personality,facts,intent,identity:'',derivedFacts:'',requiredDetails:'',responseLength:'auto',priorityFacts:'',priorityIntent:'',requiredTerms:'',...extras[scenario],...priorityPresets[scenario]};
}
function preset(){
 const s=presetContext($('scenario').value);
 if(s){['channel','personality','facts','intent'].forEach(id=>$(id).value=s[id]);}
 for(const [id,key] of [['identity','identity'],['derived-facts','derivedFacts'],['required-details','requiredDetails'],['response-length','responseLength'],['priority-facts','priorityFacts'],['priority-intent','priorityIntent'],['required-terms','requiredTerms']])$(id).value=s?.[key]??(key==='responseLength'?'auto':'');
}
$('scenario').onchange=preset;preset();
let city=null,cityBusy=false;
let registration=null,ready=false,timer=null,pending=null,history=[],info=null,lastStage='Wllama startup',engine=null,disposing=false,comparing=false;
const journalKey='greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname;
let batchResume=null;
try{
 const saved=JSON.parse(sessionStorage.getItem(journalKey)||'null');
 if(saved?.version===1){
  history=Array.isArray(saved.history)?saved.history.slice(-50):[];
  batchResume=saved.batchResume||null;
  $('comparison').textContent=saved.comparison||'';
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
  const state={version:1,history:history.slice(-50),batchResume,comparison:$('comparison').textContent,progress:$('compare-progress').textContent,inFlight};
  let encoded=JSON.stringify(state);
  while(encoded.length>1800000&&state.history.length>1){state.history.shift();encoded=JSON.stringify(state);}
  sessionStorage.setItem(journalKey,encoded);
 }catch{$('journal-warning').textContent='Session storage unavailable or full; export results before reloading.';}
}
let installMessage='';
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='install-status'){installMessage=e.data.message;$('ready').textContent=installMessage;}});
function showCapabilities(){const isolated=globalThis.crossOriginIsolated===true&&typeof SharedArrayBuffer!=='undefined';$('capability').textContent=isolated?'Shared memory available; multiple threads can be tested.':'Shared memory unavailable on this page; inference falls back to one thread. Reload after installation.';}
const setReady=v=>{ready=v;updateCityControls();$('generate').disabled=!v||!!pending||disposing||comparing;$('compare').disabled=!v||!!pending||disposing||comparing;$('refine').disabled=!v||!!pending||disposing||comparing;$('batch-test').disabled=!v||!!pending||disposing||comparing;$('channels-test').disabled=!v||!!pending||disposing||comparing;$('final-test').disabled=!v||!!pending||disposing||comparing;$('structured-test').disabled=!v||!!pending||disposing||comparing;$('structured-suite').disabled=!v||!!pending||disposing||comparing;$('v10-suite').disabled=!v||!!pending||disposing||comparing;$('v10-world').disabled=!v||!!pending||disposing||comparing;for(const id of ['v11-suite','v11-world','v11-pair'])$(id).disabled=!v||!!pending||disposing||comparing;$('priority-test').disabled=!v||!!pending||disposing||comparing;$('priority-suite').disabled=!v||!!pending||disposing||comparing;$('cache-test').disabled=true;$('resume-batch').disabled=!v||!!pending||disposing||comparing||!batchResume?.length;$('reset').disabled=!!pending||disposing||comparing;};
async function inspect(){
 const ctrl=navigator.serviceWorker?.controller;setReady(false);
 if(!ctrl){$('ready').textContent=registration?.active?'Pack installed. Close/reopen or reload this page to activate.':registration?.installing?(installMessage||'Installing pack. Keep this page open.'):'Offline pack not installed.';return;}
 const channel=new MessageChannel();
 const data=await new Promise(resolve=>{const timer=setTimeout(()=>{channel.port1.close();resolve(null);},15000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};ctrl.postMessage({type:'status'},[channel.port2]);});
 setReady(!!data?.complete);$('ready').textContent=data?.complete?'Offline ready · '+data.count+'/'+data.total+' files · '+data.release.slice(0,12)+(data.install?' · '+data.install.reused+' reused / '+data.install.downloaded+' downloaded':'')+(registration?.waiting?' · Update installed; close all lab windows and reopen.':''):registration?.installing?'Installing updated pack…':'Pack incomplete or unavailable.';
}
$('check').onclick=()=>inspect();
$('reset').onclick=async()=>{if(pending||disposing||comparing)return;clearStage();disposing=true;setReady(ready);$('unload').disabled=true;$('status').textContent='Unloading model before recovery…';try{await engine?.dispose();engine=null;}catch(e){console.warn('Unload before reset failed:',e);}finally{location.assign('./reset.html');}};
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
 $('output').textContent=m.text;
 $('metrics').textContent='Model load: '+(m.loadMs/1000).toFixed(2)+' s · Generation: '+(m.generateMs/1000).toFixed(2)+' s · '+m.outputTokens+' output tokens · '+(m.outputTokens/(m.generateMs/1000)).toFixed(2)+' tok/s (incl. prompt processing) · '+pending.variation+' (temperature '+m.sampling.temp+') · '+m.config.actualThreads+' actual thread(s) / '+m.config.requestedThreads+' requested · '+m.config.contextTokens+' context · '+m.config.maxTokens+' output limit · batch '+m.config.actualBatch+' actual / '+m.config.batchTokens+' requested · '+m.promptTokens+' prompt tokens · '+m.sampledTokens+' sampled tokens · first token '+(m.firstTokenMs==null?'n/a':(m.firstTokenMs/1000).toFixed(2)+' s')+' · subsequent decode '+(m.decodeTokPerSec==null?'n/a':m.decodeTokPerSec.toFixed(2)+' tok/s')+' · stop: '+m.stopReason+' · prefix retained '+m.cachedPrefixTokens+' tokens'+(m.cacheWarning?' · '+m.cacheWarning:'');
 const identityFailure=m.flags.includes('assistant identity');
 history.push({...pending,text:m.text,raw:m.raw,stopReason:m.stopReason,cachedPrefixTokens:m.cachedPrefixTokens,cacheWarning:m.cacheWarning,assistantPrefix:m.assistantPrefix,firstTokenMs:m.firstTokenMs,lastTokenMs:m.lastTokenMs,sampledTokens:m.sampledTokens,decodeTokPerSec:m.decodeTokPerSec,flags:m.flags,promptVersion:m.promptVersion,sampling:m.sampling,config:m.config,prompt:m.prompt,promptTokens:m.promptTokens,outputTokens:m.outputTokens,identityFailure,loadMs:m.loadMs,generateMs:m.generateMs,at:new Date().toISOString()});if(history.length>50)history.shift();
 pending=null;setReady(ready);$('export').disabled=false;$('status').textContent=identityFailure?'Complete. Rejected: model identity leaked into NPC response.':m.flags.length?'Complete. Review: '+m.flags.join(', ')+'. Model stays loaded.':'Complete. Model stays loaded for the next response.';
 $('unload').disabled=false;persist();
 return true;
}
function readContext(){return {scenario:$('scenario').value,identity:$('identity').value.slice(0,240),derivedFacts:$('derived-facts').value.slice(0,4000),requiredDetails:$('required-details').value.slice(0,4000),responseLength:$('response-length').value,priorityFacts:$('priority-facts').value.slice(0,120000),priorityIntent:$('priority-intent').value.slice(0,4000),requiredTerms:$('required-terms').value.slice(0,1000),promptMode:$('prompt-mode').value,variation:$('variation').value,channel:$('channel').value,personality:$('personality').value.slice(0,180),facts:$('facts').value.slice(0,120000),intent:$('intent').value.slice(0,4000),threads:$('threads').value,batchTokens:$('batch-tokens').value,contextTokens:$('context-tokens').value,outputLimit:$('output-limit').value,prefixCache:false,sentenceStop:$('sentence-stop').checked,backend:$('backend').value,execution:'wllama-internal-worker'};}
async function run(c){
 if(cityBusy)return false;
 if(!c.facts.trim()||!c.intent.trim()){$('status').textContent='Enter known facts and an intent.';return;}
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
$('generate').onclick=()=>{if(ready&&!pending&&!disposing&&!comparing)return run(readContext());};
// Each suite snapshots settings before running; no concurrent inference or silent retries.
async function compareCases(cases,label,{append=false,batches=false}={}){
 if(!ready||pending||disposing||comparing||cityBusy)return;
 if(cases.some(c=>!c.facts.trim()||!c.intent.trim())){$('status').textContent='Enter known facts and an intent.';return;}
 comparing=true;setReady(ready);if(!append)$('comparison').textContent='';
 try{
  for(const [i,c] of cases.entries()){
   const name=c.testLabel||c.promptMode.toUpperCase();
   $('compare-progress').textContent='Comparing '+(i+1)+'/'+cases.length+': '+name;
   if(batches){batchResume=cases.slice(i+1);}
   persist(c);
   const ok=await run(c);
   if(!ok){$('comparison').textContent+='\n\nFAILED: '+name+' · '+(history.at(-1)?.error||$('status').textContent);$('compare-progress').textContent='Comparison stopped at '+name+'; earlier results retained.'+(batches&&batchResume?.length?' Resume remaining batches to skip this failure.':'');persist();return;}
   const result=history.at(-1);
   $('comparison').textContent+=(i?'\n\n':'')+name+' · '+(result.generateMs/1000).toFixed(2)+' s · '+result.promptTokens+' input / '+result.sampledTokens+' sampled tokens · first token '+(result.firstTokenMs==null?'n/a':(result.firstTokenMs/1000).toFixed(2)+' s')+' · batch '+result.config.actualBatch+' · '+result.variation+' · stop '+result.stopReason+' · prefix '+result.cachedPrefixTokens+' tokens\n'+result.text+(result.flags.length?'\nReview: '+result.flags.join(', '):'');
   persist();
  }
  if(batches)batchResume=null;
  $('compare-progress').textContent='Comparison complete. All '+cases.length+' '+label+' results are included in the JSON export.';persist();
 }finally{comparing=false;setReady(ready);}
}
$('compare').onclick=()=>{const fixed=readContext();return compareCases(comparisonModes.map(promptMode=>({...fixed,promptMode})),'original prompt');};
$('refine').onclick=()=>{const fixed=readContext();return compareCases(refinementModes.map(promptMode=>({...fixed,promptMode})),'refinement');};
$('batch-test').onclick=()=>{const fixed=readContext();return compareCases([32,64,128,256,512].map(batchTokens=>({...fixed,batchTokens:String(batchTokens),variation:'deterministic',prefixCache:false,sentenceStop:false,testLabel:'BATCH '+batchTokens})),'batch',{batches:true});};
$('channels-test').onclick=()=>{const fixed=readContext();return compareCases(['voice','raise','social','save'].map(scenario=>{const preset=presetContext(scenario);return {...fixed,...preset,testLabel:preset.channel+' / '+fixed.promptMode.toUpperCase()};}),'channel');};
$('resume-batch').onclick=()=>{if(batchResume?.length)return compareCases(batchResume,'remaining batch',{append:true,batches:true});};
$('final-test').onclick=()=>{const fixed=readContext();return compareCases(finalModes.map(promptMode=>({...fixed,promptMode,prefixCache:false,sentenceStop:false})),'final prompt');};
// V7 ignores the new fields; V8 uses them. Compare the full context strategy, not just wording.
function structuredPair(fixed){
 return structuredModes.map(promptMode=>({...fixed,promptMode,prefixCache:false,sentenceStop:false,testLabel:fixed.scenario.toUpperCase()+' / '+(promptMode==='behavior'?'V7':'V8')}));
}
$('structured-test').onclick=()=>compareCases(structuredPair(readContext()),'V7/V8 prompt and context');
$('structured-suite').onclick=()=>{const fixed=readContext();return compareCases(['voice','raise','social','save','marcus'].flatMap(scenario=>structuredPair({...fixed,...presetContext(scenario)})),'V7/V8 channel and Marcus');};
function priorityPair(fixed){
 return prioritizedModes.map(promptMode=>({...fixed,promptMode,prefixCache:false,sentenceStop:false,testLabel:fixed.scenario.toUpperCase()+' / '+(promptMode==='structured'?'V8':'V9')}));
}
$('priority-test').onclick=()=>compareCases(priorityPair(readContext()),'V8/V9 context compression');
$('priority-suite').onclick=()=>{const fixed=readContext();return compareCases(['voice','raise','social','save','marcus'].flatMap(scenario=>priorityPair({...fixed,...presetContext(scenario)})),'V8/V9 channel and Marcus');};
let documentId=0,latestDocumentProbe=null;
$('doc-next').onclick=()=>{
 const doc=renderDocument({seed:42,id:documentId++,type:$('doc-type').value,style:$('doc-style').value,facts:documentFacts});
 $('doc-output').textContent=doc.filename+'\n\n'+doc.text;
};
$('doc-probe').onclick=()=>{try{const r=latestDocumentProbe=documentProbe();$('doc-metrics').textContent=r.checked+' checked · '+r.unique+' distinct documents · '+r.elapsedMs.toFixed(1)+' ms · '+r.modelCalls+' model calls · '+Object.entries(r.byType).map(([k,v])=>k+': '+v).join(', ');}catch(e){$('doc-metrics').textContent='FAIL: '+e.message;}};
$('v10-suite').onclick=()=>{
 const fixed=readContext();
 const cases=['voice','raise','social','friend','marcus'].map(scenario=>{const preset=presetContext(scenario);return {...fixed,...preset,promptMode:'voice-v10',prefixCache:false,sentenceStop:false,testLabel:scenario.toUpperCase()+' / V10 VOICE'};});
 return compareCases(cases,'V10 voice');
};
async function connectedWorld(v11=false){
 if(!ready||pending||disposing||comparing||cityBusy)return;
 const fixed=readContext(),prior=[];
 comparing=true;setReady(ready);$('comparison').textContent='';
 try{
  for(let i=0;i<worldCaseCount;i++){
   const c={...fixed,...worldCase(i,prior),...(v11?{promptMode:'completion-v11',v11Fixture:true}:{} )};
   $('compare-progress').textContent='World '+(i+1)+'/'+worldCaseCount+' · '+c.testLabel;
   const ok=await run(c);
   if(!ok){$('compare-progress').textContent='World stopped on inference error; completed results retained.';persist();return;}
   const result=history.at(-1),chosen=selectWorldText(i,result);
   prior.push(chosen.text);
   Object.assign(result,{worldAccepted:chosen.text,worldSource:chosen.source,worldReviewRequired:chosen.reviewRequired});
   $('comparison').textContent+=(i?'\n\n':'')+c.testLabel+' · '+(result.generateMs/1000).toFixed(2)+' s · '+result.promptTokens+' input tokens\n'+chosen.text+'\n['+chosen.source+']'+(result.flags.length?'\nRaw: '+result.text+'\nFlags: '+result.flags.join(', '):'');
   persist();
  }
  $('compare-progress').textContent='World complete: five generations, no retries. Review factual continuity and voice; export JSON.';
  persist();
 }finally{comparing=false;setReady(ready);}
};
$('v10-world').onclick=()=>connectedWorld();
$('v11-world').onclick=()=>connectedWorld(true);
$('v11-suite').onclick=()=>{
 const fixed=readContext();
 return compareCases(['voice','raise','social','friend','marcus'].map(scenario=>({...fixed,...presetContext(scenario),promptMode:'completion-v11',v11Fixture:true,prefixCache:false,sentenceStop:false,testLabel:scenario.toUpperCase()+' / V11.1 COMPLETION'})),'V11.1 voice');
};
$('v11-pair').onclick=()=>{
 const fixed=readContext();
 return compareCases(['direct-v11','completion-v11'].map(promptMode=>({...fixed,...presetContext('friend'),promptMode,v11Fixture:true,prefixCache:false,sentenceStop:false,testLabel:'FRIEND / '+promptMode.toUpperCase()})),'V11.1 opening comparison');
};
$('packet-preview').onclick=()=>{
 const sample={full:'Adrian',persona:{sociability:.3,frugality:.8,ambition:.7},experience:{events:[{minute:1440,kind:'lostJob'},{minute:2880,kind:'financialStrain'}]},intent:{focus:'career',goals:{career:{kind:'employment',status:'active'}}}};
 const channel=$('packet-channel').value;
 const packet=simulationPacket(sample,{channel,minute:4320,topic:'computer',recipient:'Nora',relationship:'friend'});
 const serialized=JSON.stringify(packet);
 $('packet-output').textContent=JSON.stringify(packet,null,2);
 $('packet-metrics').textContent=new TextEncoder().encode(serialized).length+' UTF-8 bytes · no model calls';
};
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
 $('city-summary').textContent=JSON.stringify(s,null,2);
 fillOptions(el,residentChoices(city).map(p=>({id:p.id,label:p.name+' · '+p.events+' recent event(s) · '+p.contacts+' contact(s)'})),old);
 refreshContacts();$('city-packet').textContent='';
}
function cityError(e){$('city-status').textContent='Research city: '+String(e?.message||e);}
$('city-create').onclick=async()=>{
 if(cityBusy||pending||disposing||comparing)return;
 cityBusy=true;updateCityControls();$('city-status').textContent='Creating separate in-memory city…';
 try{
  const {Game}=await import('./sim-game/game.js');
  city=createResearchCity(Game,$('city-seed').value);refreshCity();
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
  const fixed=readContext(),residents=residentChoices(city),cases=[],used=new Set();
  const add=(channel,filter)=>{for(const p of residents){if(used.has(p.id)||!filter(p))continue;try{cases.push({...fixed,...residentCase(city,p.id,channel)});used.add(p.id);return;}catch{}}};
  add('Private journal',p=>p.events>0);
  add('Private journal',p=>p.events>0);
  add('Personal planner note',p=>p.events>0);
  add('Private email',p=>p.contacts>0);
  add('Public Consensus post',()=>true);
  if(!cases.length)throw Error('No eligible cases. Advance the city first.');
  $('city-status').textContent=cases.length+' real resident cases selected; packets exported with each result.';
  return compareCases(cases,'V12 city');
 }catch(e){cityError(e);}
};
$('city-connected').onclick=async()=>{
 if(!ready||pending||disposing||comparing||cityBusy)return;
 let chain;try{chain=connectedCases(city);}catch(e){cityError(e);return;}
 const fixed=readContext();comparing=true;setReady(ready);$('comparison').textContent='';
 try{
  let c=chain.first;
  for(let i=0;i<3;i++){
   showCityPacket(c);$('compare-progress').textContent='V12 conversation '+(i+1)+'/3';
   if(!await run({...fixed,...c})){$('compare-progress').textContent='V12 stopped on inference error; earlier results retained.';return;}
   const result=history.at(-1),usable=!result.flags.length&&!!result.text.trim();
   result.worldSource=usable?'model candidate':'structural rejection';result.worldReviewRequired=true;
   $('comparison').textContent+=(i?'\n\n':'')+c.testLabel+' · '+(result.generateMs/1000).toFixed(2)+' s · '+result.promptTokens+' input tokens\n'+result.text+'\n['+result.worldSource+']'+(usable?'':'\nFlags: '+result.flags.join(', '));
   persist();
   if(!usable){$('compare-progress').textContent='V12 conversation stopped on structural rejection; no fabricated reply or retry.';return;}
   if(i===0)c=chain.next(result.text);
   if(i===1)c=chain.last(result.text);
  }
  $('compare-progress').textContent='V12 conversation complete. Review against exported simulation evidence.';
 }catch(e){cityError(e);}finally{comparing=false;setReady(ready);}
};
updateCityControls();
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({pack:info,userAgent:navigator.userAgent,outputs:history,remainingBatches:batchResume,documentProbe:latestDocumentProbe},null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='greyline-slm-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('pagehide',()=>{engine?.dispose().catch(()=>{});});
start().catch(e=>$('ready').textContent='Initialization failed: '+e.message);
