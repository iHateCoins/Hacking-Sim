// Native Node 22 + installed Chromium; no third-party test dependency.
// Use real wall time, not --virtual-time-budget (IndexedDB is asynchronous).
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import {resolveConfig} from './standalone/config.js';
assert.equal(resolveConfig({},false).threads,1);
assert.equal(resolveConfig({},true).threads,3);
assert.throws(()=>resolveConfig({contextTokens:123},true));
assert.equal(resolveConfig({},true).batchTokens,64);
assert.equal(resolveConfig({batchTokens:128},true).batchTokens,128);
assert.throws(()=>resolveConfig({batchTokens:100},true));
import {samplingFor} from './standalone/sampling.js';
assert.equal(samplingFor('deterministic').top_k,1);
assert.equal(samplingFor('balanced').temp,0.65);
assert.equal(samplingFor('precise').temp,0.25);
assert.deepEqual(samplingFor('liquid'),{temp:0.1,top_k:50,top_p:1,penalty_repeat:1.05});
assert.ok(buildPrompt({promptMode:'behavior',facts:'Test',channel:'Private journal'}).formatted.startsWith('<|startoftext|><|im_start|>system'));
assert.deepEqual({...samplingFor('precise'),temp:0.45},samplingFor('restrained'));
assert.throws(()=>samplingFor('unknown'));
import { buildPrompt,inspectOutput,fixtureHints,comparisonModes,refinementModes,finalModes } from './standalone/prompts.js';
const fixture={facts:'Received a raise at existing job.',personality:'Optimistic',intent:'Share the news.',channel:'Public Consensus comment',promptMode:'focused'};
assert.equal(buildPrompt(fixture).version,'npc-v4');
assert.equal(buildPrompt({...fixture,promptMode:'revised'}).version,'npc-v3');
assert.equal(buildPrompt({...fixture,promptMode:'baseline'}).maxTokens,48);
assert.equal(buildPrompt(fixture).maxTokens,64);
assert.ok(inspectOutput('Hey [friend\'s name], how are',fixture).flags.includes('possible placeholder'));
assert.ok(inspectOutput('I am feeling',fixture).flags.includes('unfinished ending'));
assert.ok(fixtureHints('raise',fixture.channel,'Congratulations on your new salary!').includes('possible speaker inversion'));
assert.ok(fixtureHints('save','Personal planner note','I am planning ahead.').includes('main subject may be missing'));
assert.deepEqual(fixtureHints('raise',fixture.channel,'I got a raise at work!'),[]);
assert.ok(inspectOutput('I am Qwen, created by Alibaba Cloud.').flags.includes('assistant identity'));
assert.ok(!inspectOutput('I got a raise! 🎉').flags.includes('unfinished ending'));
for(const mode of comparisonModes){
 const p=buildPrompt({...fixture,promptMode:mode});
 assert.ok(p.formatted.includes(fixture.facts)&&p.formatted.includes(fixture.personality)&&p.formatted.includes(fixture.intent));
 assert.equal(p.maxTokens,64);
 assert.equal(!!p.prefix,mode==='completion');
}
assert.equal(new Set(comparisonModes.map(promptMode=>buildPrompt({...fixture,promptMode}).formatted)).size,6);
const compact=buildPrompt({...fixture,promptMode:'compact'});
assert.ok(compact.formatted.includes(fixture.facts)&&compact.formatted.includes(fixture.personality)&&compact.formatted.includes(fixture.intent));
assert.ok(compact.formatted.length<buildPrompt({...fixture,promptMode:'roleplay'}).formatted.length);
assert.deepEqual(refinementModes,['direct','roleplay','compact']);
import {sentenceBoundary,matchingPrefix} from './standalone/generation-policy.js';
assert.deepEqual(finalModes,['roleplay','compact','behavior']);
for(const channel of ['Private journal','Private email','Public Consensus comment','Personal planner note']){
 const p=buildPrompt({...fixture,channel,promptMode:'behavior'});
 assert.ok(p.formatted.includes(fixture.facts)&&p.formatted.startsWith(p.systemPrefix));
}
assert.equal(sentenceBoundary('I need $2.50 for this repair. ', 'Personal planner note'),'I need $2.50 for this repair.'.length);
assert.equal(sentenceBoundary('I need $2.50 for this. ', 'Personal planner note'),null);
assert.equal(sentenceBoundary('I need $2.','Personal planner note'),null);
assert.equal(sentenceBoundary('I lost my job today. ', 'Private journal'),null);
assert.ok(sentenceBoundary('I lost my job today. I need a break. Next','Private journal')>0);
assert.equal(matchingPrefix([1,2,3,4],[1,2,3,9],2),2);
assert.equal(matchingPrefix([1,2,3],[1,2,3],99),2);
import {monthlyBudget,responseLength,structuredModes} from './standalone/structured.js';
assert.deepEqual(structuredModes,['behavior','structured']);
const budget=monthlyBudget({income:2400,expenses:2900,savings:3200});
assert.ok(budget.includes('Monthly shortfall: $500')&&budget.includes('Savings: $3,200'));
assert.throws(()=>monthlyBudget({income:2400,expenses:-1,savings:3200}));
const v8Fixture={...fixture,scenario:'marcus',identity:'Marcus',derivedFacts:budget,requiredDetails:'Oliver; Daniel; $500 monthly shortfall',responseLength:'auto'};
const v8=buildPrompt({...v8Fixture,promptMode:'structured'});
assert.equal(v8.version,'npc-v8-structured');
assert.ok(v8.formatted.includes('Oliver; Daniel; $500 monthly shortfall')&&v8.formatted.includes(budget));
assert.equal(v8.maxSentences,4);
assert.equal(responseLength({channel:'Public Consensus comment'}).maxSentences,1);
assert.equal(buildPrompt({...v8Fixture,promptMode:'behavior'}).formatted,buildPrompt({...fixture,promptMode:'behavior'}).formatted);
assert.equal(sentenceBoundary('I have enough for rent. I will call Daniel. Oliver needs me. Next', 'Private journal',4),null);
import {requiredTermHints,prioritizedModes} from './standalone/prioritized.js';
assert.deepEqual(prioritizedModes,['structured','prioritized']);
const v9Fixture={...v8Fixture,priorityFacts:'Unemployed. $500 monthly shortfall. Baby Oliver. Daniel works in computer repair.',priorityIntent:'Mention $500, Oliver and Daniel as a possible contact.',requiredTerms:'$500\nOliver\nDaniel'};
const v9=buildPrompt({...v9Fixture,promptMode:'prioritized'});
assert.equal(v9.version,'npc-v9-prioritized');
assert.ok(v9.formatted.includes(v9Fixture.priorityFacts)&&v9.formatted.includes(v9Fixture.priorityIntent));
assert.ok(!v9.formatted.includes(v9Fixture.derivedFacts));
assert.equal(v9.maxSentences,v8.maxSentences);
assert.ok(buildPrompt({...v8Fixture,promptMode:'prioritized'}).formatted.includes(budget));
assert.deepEqual(requiredTermHints("Oliver and Daniel. We're short 500 dollars.",v9Fixture.requiredTerms),[]);
assert.deepEqual(requiredTermHints('Oliver and Daniel. $5,000.',v9Fixture.requiredTerms),['required wording missing: $500']);
assert.deepEqual(requiredTermHints('Oliver and Daniela. $500.',v9Fixture.requiredTerms),['required wording missing: Daniel']);
assert.deepEqual(requiredTermHints('$3,200 saved. Emergency fund.', '$3200\nemergency fund'),[]);
assert.ok(inspectOutput('Oliver and Daniel.',{...v9Fixture,promptMode:'prioritized'}).flags.includes('required wording missing: $500'));
import {documentProbe,renderDocument,assembleDocument} from './standalone/v10.js';
const probe=documentProbe();
assert.equal(probe.checked,6000);
assert.equal(Object.keys(probe.byType).length,6);
assert.ok(Object.values(probe.byType).every(n=>n>100));
assert.equal(probe.modelCalls,0);
assert.ok(probe.unique>100);
assert.throws(()=>renderDocument({seed:1,id:1,type:'bank',facts:{account:'SIM-1'}}));
const v10=buildPrompt({...v9Fixture,promptMode:'voice-v10'});
assert.equal(v10.version,'npc-v10-voice');
assert.ok(v10.formatted.includes(v9Fixture.priorityFacts));
assert.ok(buildPrompt({...fixture,promptMode:'voice-v10'}).formatted.includes('do not claim their news as mine'));
import {worldCase,worldCaseCount,selectWorldText} from './standalone/v10-world.js';
assert.equal(worldCaseCount,5);
const w0=worldCase(0);
const w1=worldCase(1,['Lost my job.']);
assert.equal(w1.quotedSpeaker,'Adrian');
assert.equal(w1.quotedMessage,'Lost my job.');
assert.ok(buildPrompt(w1).formatted.includes('Quoted message from Adrian'));
assert.throws(()=>worldCase(1));
assert.ok(worldCase(3).facts.includes('$800'));
assert.ok(!worldCase(4).facts.includes('$800'));
assert.ok(!worldCase(0).facts.includes('$800'));
assert.equal(selectWorldText(0,{text:'Bad',flags:['unfinished ending']}).source,'procedural fallback');
assert.equal(selectWorldText(0,{text:'Lost my job.',flags:[]}).source,'model candidate');
assert.equal(responseLength({channel:'Public Consensus post'}).maxSentences,1);
import {simulationPacket,completionParts,joinCompletion} from './standalone/v11.js';
const resident={full:'Adrian',persona:{sociability:.2,frugality:.8},experience:{events:[{minute:100,kind:'lostJob'},{minute:200,kind:'financialStrain'},{minute:400,kind:'raise'}]},intent:{focus:'career',goals:{career:{kind:'employment',status:'active'}}}};
const before=JSON.stringify(resident);
const diary=simulationPacket(resident,{channel:'Private journal',minute:300});
assert.deepEqual(diary.context,['Money is tight.','Lost my job.','Goal: Find work.']);
assert.deepEqual(simulationPacket(resident,{channel:'Public Consensus post',minute:300,topic:'computer'}).context,['Affordable computer upgrades']);
assert.deepEqual(simulationPacket(resident,{channel:'Private email',minute:300,recipient:'Nora',relationship:'friend'}).context,[]);
assert.equal(JSON.stringify(resident),before);
const c11={...fixture,scenario:'friend',channel:'Private email',v11Fixture:true,promptMode:'completion-v11'};
const p11=buildPrompt(c11),control11=buildPrompt({...c11,promptMode:'direct-v11'});
assert.equal(p11.version,'npc-v11.1-completion');
assert.equal(p11.maxTokens,256);
assert.equal(control11.maxTokens,256);
assert.equal(p11.maxSentences,undefined);
assert.equal(joinCompletion('Hey, ','! Good to hear from you.'),'Hey! Good to hear from you.');
assert.equal(joinCompletion('Hey Nora, ','\n\nGood news.'),'Hey Nora, Good news.');
assert.equal(joinCompletion('Ugh, ','this is tough.'),'Ugh, this is tough.');
const longPost='I am still looking for work. '.repeat(25).trim();
assert.ok(!inspectOutput(longPost,{...c11,channel:'Public Consensus post'}).flags.includes('overlong response'));
assert.ok(inspectOutput(longPost,{...c11,promptMode:'voice-v10',channel:'Public Consensus post'}).flags.includes('overlong response'));
assert.equal(selectWorldText(0,{text:longPost,flags:[],promptVersion:p11.version}).source,'model candidate');
assert.equal(selectWorldText(0,{text:longPost,flags:['unfinished ending'],promptVersion:p11.version}).source,'procedural fallback');
assert.equal(selectWorldText(0,{text:longPost,flags:[],promptVersion:'npc-v10-voice'}).source,'procedural fallback');
assert.equal(p11.prefix,'Hey, ');
assert.equal(p11.formatted.slice(0,-p11.prefix.length),control11.formatted);
const m11=completionParts({...v9Fixture,scenario:'marcus',v11Fixture:true,promptMode:'completion-v11'});
assert.ok(m11.user.includes('Oliver is my baby son')&&m11.user.includes('Daniel is my friend'));
console.log('V11 packet and completion checks passed');
console.log('V10 procedural checks:',probe);
console.log('Prompt policy and diagnostic fixture checks passed');
await import('./v12-check.mjs');
await import('./v13-check.mjs');
await import('./v14-check.mjs');
await import('./v14.2-check.mjs');
await import('./v14.3-check.mjs');
await import('./v14.3.1-check.mjs');
await import('./v14.3.2-check.mjs');
await import('./hardware-ui-check.mjs');
const {observedOffload}=await import('./standalone/engine-v4.js');
assert.equal(observedOffload(['ggml_backend_webgpu: adapter found','load_tensors: offloaded 17/17 layers to GPU']),17);
assert.equal(observedOffload(['WebGPU supported','offloaded 0/17 layers to GPU']),0);
assert.equal(observedOffload(['WebGPU supported']),0);
console.log('V14.1 GPU evidence screening passed');
// Exercise the actual service worker route resolver in both root and Pages subdirectory scopes.
const {runInNewContext}=await import('node:vm');
const {readFileSync}=await import('node:fs');
const swSource=readFileSync(new URL('./standalone/sw.js',import.meta.url),'utf8');
for(const scope of ['https://example.test/','https://example.test/greyhack-research/']){
 const ctx={URL,importScripts(){},PACK:{release:'fixture',files:[]},self:{registration:{scope},addEventListener(){}}};
 runInNewContext(swSource+'\nthis.resolveRoute=cachedTarget;',ctx);
 for(const path of ['game/','game/index.html','game/index.html#dev','game/index.html?test=1#dev']){
  assert.equal(ctx.resolveRoute({mode:'navigate',url:new URL(path,scope).href}),new URL('game/index.html',scope).href);
 }
 assert.equal(ctx.resolveRoute({mode:'navigate',url:new URL('index.html?test=1',scope).href}),new URL('index.html',scope).href);
 assert.equal(ctx.resolveRoute({mode:'cors',url:new URL('engine.js?test=1',scope).href}),new URL('engine.js?test=1',scope).href);
}
console.log('V14 offline navigation routes passed (root and Pages subdirectory)');
if(process.argv.includes('--policy-only'))process.exit(0);
import { mkdtemp,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const full=process.argv.includes('--full'),extended=process.argv.includes('--extended');
const quick=!full&&!extended;
console.log('Test mode:',full?'Extended lab + recovery':extended?'Extended lab inference':'V14 quick playable offline smoke (one real generation)');
const profile=await mkdtemp(join(tmpdir(),'greyline-browser-'));
const chrome=spawn(process.argv[2],['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let startupError='',diagnostics='';chrome.on('error',e=>{startupError=e.message;});chrome.stderr.on('data',chunk=>{diagnostics=(diagnostics+chunk.toString()).slice(-8000);});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try{
 let page;
 for(let i=0;i<100;i++){
  if(startupError||chrome.exitCode!==null)break;
  try{const port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];if(!/^\d+$/.test(port))throw Error('Port pending');page=(await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json()).find(p=>p.type==='page');if(page)break;}catch{}
  await sleep(200);
 }
 if(!page)throw Error('Chrome debugging page unavailable: '+startupError+'\n'+diagnostics);
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Timed out opening browser WebSocket')),10000);
  ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
  ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Browser WebSocket failed'));},{once:true});
 });
 let seq=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',event=>{
  const msg=JSON.parse(event.data);
  if(msg.id&&pending.has(msg.id)){const {resolve,reject,timer}=pending.get(msg.id);clearTimeout(timer);pending.delete(msg.id);if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);}
  if(msg.method==='Runtime.exceptionThrown'){const d=msg.params.exceptionDetails;errors.push(d.exception?.description||d.text);}
  if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')errors.push(msg.params.entry.text);
 });
 const failPending=reason=>{for(const [id,p] of pending){clearTimeout(p.timer);p.reject(Error(reason));pending.delete(id);}};
 ws.addEventListener('close',()=>failPending('Browser connection closed'));
 ws.addEventListener('error',()=>failPending('Browser connection failed'));
 chrome.once('exit',()=>failPending('Chromium exited'));
 const call=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method+' '+String(params.expression||params.url||'').slice(0,200)));},15000);
  pending.set(id,{resolve,reject,timer});
  try{ws.send(JSON.stringify({id,method,params}));}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}
 });
 await call('Runtime.enable');await call('Log.enable');await call('Page.enable');
 const evaluate=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const until=async(expression,maxPolls=2400)=>{
  const limit=quick?Math.min(maxPolls*250,120000):Math.min(maxPolls*250,600000);
  const end=Date.now()+limit;let lastError='',nextLog=Date.now()+10000;
  while(Date.now()<end){
   try{const value=await evaluate(expression);if(value)return value;}
   catch(e){lastError=String(e?.message||e);if(/CDP timeout|Browser connection|Chromium exited/.test(lastError))throw e;}
   if(Date.now()>=nextLog){console.log('Still checking:',expression.slice(0,140),lastError);nextLog=Date.now()+10000;}
   await sleep(250);
  }
  const page=await evaluate("({url:location.href,title:document.title,ready:document.getElementById('ready')?.textContent,status:document.getElementById('status')?.textContent,gameStatus:document.getElementById('v14-status')?.textContent,formReady:document.getElementById('new-profile')?.dataset.ready,profileCount:document.getElementById('profile-count')?.textContent,documentReady:document.readyState,loginError:document.getElementById('login-error')?.textContent,isolated:crossOriginIsolated})").catch(()=>null);
  throw Error('Timed out: '+expression+'; last error='+lastError+'; page='+JSON.stringify(page)+'; browser errors='+JSON.stringify(errors.slice(-15)));
 };
 console.log('Phase: open lab and verify installation');
 await call('Page.navigate',{url:'http://127.0.0.1:8765/'});
 await until("!!document.getElementById('install')&&!!document.getElementById('install').onclick");
 // Simulate an older scoped release: one valid chunk and one same-length corrupt chunk.
 await evaluate("(async()=>{const root=new URL('./',location.href);const c=await caches.open('greyline-slm:'+root.href+':upgrade-fixture');const first=new URL('models/chunk-000.bin',root);const second=new URL('models/chunk-001.bin',root);await c.put(first,await fetch(first));const r=await fetch(second);const b=new Uint8Array(await r.arrayBuffer());b[0]^=1;await c.put(second,new Response(b));return true;})()");
 await evaluate("document.getElementById('install').click();true");
 await until("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)");
 await call('Page.reload');
 await until("document.getElementById('ready')?.textContent.includes('Offline ready')");
 const reuseReady=await evaluate("document.getElementById('ready').textContent");
 if(!reuseReady.includes('1 reused / '))throw Error('Upgrade reuse/hash rejection not verified: '+reuseReady);
 console.log('Upgrade fixture verified: '+reuseReady);
 await call('Network.enable');await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await call('Page.reload');
 await until("document.getElementById('ready')?.textContent.includes('Offline ready')");
 const model=await evaluate("fetch('./metadata.json').then(r=>r.json()).then(m=>m.model)");
 if(model!=='LFM2.5-1.2B-Instruct')throw Error('Wrong model: '+model);
 const meta=await evaluate("fetch('./metadata.json').then(r=>r.json())");
 if(meta.runtime!=='Wllama 2.3.7'||meta.context_tokens!==512||meta.dtype!=='QAD-Q4_0'||meta.revision!=='430bea1a9fa4d973ce789c15f15e9ed214846f4f'||meta.model_sha256!=='bb741ebb106d543e9de114b843a3d3d73d51c74b5801e69da2abde821a0cb3e1')throw Error('Wrong runtime or model configuration: '+JSON.stringify(meta));
 console.log('Model under test:',model,meta.runtime,meta.dtype);
 // Current release gate: exercise real V12 city generation and two offline messages.
 if(!await evaluate("crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'"))throw Error('Offline page lacks shared memory');
 if(await evaluate("!!document.getElementById('priority-test')||!!document.getElementById('v11-suite')||!!document.getElementById('prompt-mode')"))throw Error('Retired controls remain visible in active lab');
 if(!await evaluate("document.getElementById('variation').value==='balanced'&&document.getElementById('threads').value==='6'&&document.getElementById('context-tokens').value==='1024'&&document.getElementById('batch-tokens').value==='64'"))throw Error('Unexpected V12 defaults');
 if(!quick){
 console.log('Phase: extended lab inference');
 await evaluate("document.getElementById('city-seed').value='greyline-v12-check';document.getElementById('city-create').click();true");
 await until("document.getElementById('city-status').textContent.startsWith('City ready.')",1200);
 await evaluate("document.getElementById('city-days').value='7';document.getElementById('city-advance').click();true");
 await until("document.getElementById('city-status').textContent.startsWith('City advanced.')",1200);
 await evaluate("document.getElementById('threads').value='3';document.getElementById('variation').value='liquid';true");
 const journal=()=>evaluate("JSON.parse(sessionStorage.getItem('greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname)).history");
 await evaluate("(()=>{const el=document.getElementById('city-resident');const option=[...el.options].find(o=>/· [1-9][0-9]* contact/.test(o.textContent));if(!option)throw Error('No resident with contact');el.value=option.value;el.dispatchEvent(new Event('change'));return true;})()");
 for(const channel of ['Private journal']){
  await evaluate("document.getElementById('city-channel').value="+JSON.stringify(channel)+";document.getElementById('city-preview').click();true");
  const packet=await evaluate("JSON.parse(document.getElementById('city-packet').textContent)");
  if(packet.packet.channel!==channel||!packet.evidence.residentId||packet.evidence.day<7)throw Error('V12 packet preview mismatch');
  await evaluate("document.getElementById('city-generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status').textContent;return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()",1200);
  const row=(await journal()).at(-1);
  if(!status.startsWith('Complete')||!row.text?.trim()||row.identityFailure||row.promptVersion!=='npc-v13-scheduled'||row.config.actualThreads!==3||row.config.actualBatch!==64||row.config.maxTokens!==256||row.cachedPrefixTokens!==0||row.channel!==channel||!row.simulationEvidence)throw Error('V12 offline inference mismatch: '+status+' '+JSON.stringify(row));
  console.log('V12 offline:',JSON.stringify({channel,promptTokens:row.promptTokens,text:row.text,flags:row.flags,generateMs:row.generateMs}));
 }
 if(!await evaluate("!document.getElementById('queue-run').disabled"))throw Error('No queued requests after advancing actual city');
 await evaluate("document.getElementById('queue-run').click();document.getElementById('queue-stop').click();true");
 const queueStatus=await until("(()=>{const s=document.getElementById('queue-progress').textContent;return /^(Queue paused|Queue batch complete|Inference failed|Queue stopped|No eligible|Paused because)/.test(s)?s:false})()",1200);
 const scheduled=(await journal()).at(-1);
 if(!queueStatus.startsWith('Queue paused')||scheduled.promptVersion!=='npc-v13-scheduled'||scheduled.error||!scheduled.text?.trim()||!scheduled.queueRequestId||!scheduled.queueOutcome||!['generated','fallback'].includes(scheduled.queueOutcome.disposition))throw Error('Scheduled offline inference failed: '+queueStatus+' '+JSON.stringify(scheduled));
 console.log('V13 scheduled offline:',JSON.stringify({channel:scheduled.channel,reason:scheduled.queueOutcome.reason,generateMs:scheduled.generateMs}));
 if((await journal()).length!==2||!await evaluate("!document.getElementById('export').disabled"))throw Error('V12 journal/export failed');
 console.log('V13 two-response offline smoke passed (one manual, one scheduled)');
 if(extended||full){
  await evaluate("document.getElementById('city-suite').click();true");
  const status=await until("(()=>{const s=document.getElementById('compare-progress').textContent;return /^(Comparison complete|Comparison stopped)/.test(s)?s:false})()",2400);
  const rows=(await journal()).slice(2);
  if(!status.startsWith('Comparison complete')||!rows.length||rows.some(r=>r.error||!r.text?.trim()||r.identityFailure||!r.simulationEvidence))throw Error('V12 city sample failed: '+status);
  console.log('V12 extended city sample passed:',rows.length);
 }
 }
 if(full){
 await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await evaluate("caches.open('greyline-main-regression-sentinel').then(c=>c.put('/sentinel',new Response('keep'))).then(()=>{localStorage.setItem('greyline-main-regression-sentinel','keep');return true;})");
 await evaluate("document.getElementById('unload').click();true");
 await until("document.getElementById('status')?.textContent==='Model unloaded.'",240);
 console.log('Model explicitly unloaded before recovery navigation');
 await evaluate("document.getElementById('reset').click();true").catch(()=>{});
 await until("!!document.getElementById('confirm-reset')&&!!document.getElementById('confirm-reset').onclick",240);
 await evaluate("document.getElementById('confirm-reset').click();true");
 const resetStatus=await until("(()=>{const s=document.getElementById('reset-status')?.textContent||'';return /^(Reset complete|Reset not confirmed)/.test(s)?s:false})()",480);
 if(!resetStatus.startsWith('Reset complete.'))throw Error(resetStatus);
 const verified=await evaluate("(async()=>{const root=new URL('./',location.href).href;const keys=await caches.keys();return {labCaches:keys.filter(k=>k.startsWith('greyline-slm:'+root+':')).length,labRegistrations:(await navigator.serviceWorker.getRegistrations()).filter(r=>r.scope===root).length,unrelatedCache:keys.includes('greyline-main-regression-sentinel'),unrelatedStorage:localStorage.getItem('greyline-main-regression-sentinel')};})()");
 if(verified.labCaches||verified.labRegistrations||!verified.unrelatedCache||verified.unrelatedStorage!=='keep')throw Error('Reset isolation failed: '+JSON.stringify(verified));
 console.log('Scoped offline reset verified:',JSON.stringify(verified));
 await call('Page.navigate',{url:'http://127.0.0.1:8765/?fresh=1'});
 await until("document.getElementById('ready')?.textContent==='Offline pack not installed.'");
 await evaluate("document.getElementById('install').click();true");
 await until("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)");
 await call('Page.reload');
 await until("document.getElementById('ready')?.textContent.includes('Offline ready')");
 console.log('Fresh reinstall after reset passed');
 }

 // V14 playable edition: actual offline navigation, disposable profile and real worker publication.
 // #dev exposes the existing debug handle; the fixture freezes time only to set a generous deadline.
 if(quick){
  // No lab model was loaded in quick mode, so navigation cannot depend on its worker teardown.
  console.log('Phase: navigate to cold playable game (offline)');
  const cachedGame=await evaluate("(async()=>{const u=new URL('game/index.html',location.href);const r=await fetch(u);return {url:r.url,status:r.status,coop:r.headers.get('Cross-Origin-Opener-Policy'),coep:r.headers.get('Cross-Origin-Embedder-Policy'),title:(await r.text()).includes('Greyline — V14.3.2 research')};})()");
  console.log('Offline game entry response:',JSON.stringify(cachedGame));
  if(cachedGame.status!==200||!cachedGame.title||cachedGame.coop!=='same-origin'||cachedGame.coep!=='require-corp')throw Error('Cached game entry invalid: '+JSON.stringify(cachedGame));
  // Follow the real UI link with no fragment. Only set the debug hash once the document is loaded.
  await evaluate("(()=>{const a=document.querySelector('a[href=\"game/index.html\"]');if(!a)throw Error('Playable link missing');a.click();return true;})()").catch(e=>{if(!/Execution context was destroyed|Cannot find context/.test(e.message))throw e;});
  await until("document.title.includes('V14.3.2')&&crossOriginIsolated&&!!document.getElementById('profile-handle')",120);
  console.log('Phase: wait for playable module initialization');
  await until("document.getElementById('new-profile')?.dataset.ready==='true'&&document.getElementById('profile-count')?.textContent.includes('profile')",160);
  console.log('Phase: create disposable game profile');
  await evaluate("history.replaceState(null,'','#dev');true");
  await evaluate("document.getElementById('profile-handle').value='v14smoke';document.getElementById('new-profile').requestSubmit();true");
  await until("!!window.__greyline?.s.v14History&&!document.getElementById('v14-enable').disabled",160);
  console.log('Phase: configure real local inference');
  if(!await evaluate("document.getElementById('v14-threads').value==='2'&&document.getElementById('v14-budget').value==='0'&&document.getElementById('v14-backend').value==='auto'"))throw Error('Unsafe or unexpected V14.2 default settings');
  await evaluate("(()=>{const g=window.__greyline;g.timeScale=0;const b=document.getElementById('v14-backend');b.value='wasm4';b.dispatchEvent(new Event('change'));const t=document.getElementById('v14-threads');t.value='3';t.dispatchEvent(new Event('change'));const e=document.getElementById('v14-enable');e.checked=true;e.dispatchEvent(new Event('change'));return true;})()");
  await until("window.__greyline.s.v14Writing?.slots?.length>0",240);
  await evaluate("(()=>{const g=window.__greyline,s=g.s.v14Writing;const r=s.slots.find(r=>r.kind==='email');if(!r)throw Error('No email fixture');r.due=g.clock.min+180;s.slots=[r];g.timeScale=1;return true;})()");
  console.log('Phase: one real playable generation');
  await until("(()=>{const s=window.__greyline.s.v14Writing;return s.slots[0].draft||s.rejected>0||s.slots[0].status!=='pending'||document.getElementById('v14-status').textContent.includes('paused:');})()",480);
  const before=await evaluate("(()=>{const g=window.__greyline,s=g.s.v14Writing,r=s.slots[0];return {attempted:s.attempted,rejected:s.rejected,busyMs:s.busyMs,minute:g.clock.min,due:r.due,draft:!!r.draft};})()");
  if(before.attempted!==1||before.busyMs<=0||(!before.draft&&!before.rejected))throw Error('Playable worker did not complete: '+JSON.stringify(before)+' '+await evaluate("document.getElementById('v14-status').textContent"));
  console.log('Phase: verify timed publication',JSON.stringify(before));
  await evaluate("(()=>{const g=window.__greyline,r=g.s.v14Writing.slots[0];if(g.clock.min<r.due)g.advanceClock(r.due-g.clock.min);return true;})()");
  const published=await until("(()=>{const g=window.__greyline,r=g.s.v14Writing.slots[0];if(r.status==='pending')return false;const p=g.world.sim.people[r.id],q=g.world.sim.people[r.recipientId];return {status:r.status,delivered:p.sent.some(m=>m.t>=r.due&&m.to===q.email&&q.mail.some(n=>n.t===m.t&&n.from===p.email&&n.body===m.body))};})()",80);
  if(!['slm','procedural'].includes(published.status)||!published.delivered)throw Error('Playable publication failed: '+JSON.stringify(published));
  console.log('V14 real offline worker + timed publication:',JSON.stringify({before,published}));
 }

}finally{console.log('Phase: close test browser');ws?.close();chrome.kill('SIGKILL');await sleep(300);await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(e=>console.warn('Temporary profile cleanup:',e.message));}
