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
if(process.argv.includes('--policy-only'))process.exit(0);
import { mkdtemp,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const full=process.argv.includes('--full'),extended=process.argv.includes('--extended');
console.log('Test mode:',full?'full NPC benchmark + recovery':extended?'extended architecture benchmark':'quick two-response offline smoke');
const profile=await mkdtemp(join(tmpdir(),'greyline-browser-'));
const chrome=spawn(process.argv[2],['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let startupError='',diagnostics='';chrome.on('error',e=>{startupError=e.message;});chrome.stderr.on('data',chunk=>{diagnostics=(diagnostics+chunk.toString()).slice(-8000);});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try{
 let page;
 for(let i=0;i<300;i++){
  if(startupError||chrome.exitCode!==null)break;
  try{const port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];if(!/^\d+$/.test(port))throw Error('Port pending');page=(await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json()).find(p=>p.type==='page');if(page)break;}catch{}
  await sleep(200);
 }
 if(!page)throw Error('Chrome debugging page unavailable: '+startupError+'\n'+diagnostics);
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let seq=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',event=>{
  const msg=JSON.parse(event.data);
  if(msg.id&&pending.has(msg.id)){const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);}
  if(msg.method==='Runtime.exceptionThrown'){const d=msg.params.exceptionDetails;errors.push(d.exception?.description||d.text);}
  if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')errors.push(msg.params.entry.text);
 });
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 await call('Runtime.enable');await call('Log.enable');await call('Page.enable');
 const evaluate=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const until=async(expression,maxPolls=2400)=>{for(let i=0;i<maxPolls;i++){try{const value=await evaluate(expression);if(value)return value;}catch{}await sleep(250);}throw Error('Timed out: '+expression+'; page='+JSON.stringify(await evaluate("({url:location.href,title:document.title,ready:document.getElementById('ready')?.textContent,status:document.getElementById('status')?.textContent,reset:document.getElementById('reset-status')?.textContent,isolated:crossOriginIsolated})").catch(()=>null))+'; browser errors='+JSON.stringify(errors.slice(-15)));};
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
 if(!full&&!extended){
  // Minimal real-inference deployment gate: one paired planner test, with actual offline weights.
  if(!await evaluate("crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'"))throw Error('Offline page lacks shared memory');
  await evaluate("document.getElementById('scenario').value='save';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('threads').value='3';document.getElementById('context-tokens').value='1024';document.getElementById('batch-tokens').value='64';document.getElementById('output-limit').value='64';document.getElementById('variation').value='liquid';document.getElementById('priority-test').click();true");
  const status=await until("(()=>{const s=document.getElementById('compare-progress')?.textContent||'';return /^(Comparison complete|Comparison stopped)/.test(s)?s:false})()",1200);
  const journal=await evaluate("JSON.parse(sessionStorage.getItem('greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname)).history");
  if(!status.startsWith('Comparison complete')||journal.length!==2)throw Error('Quick pair failed: '+status);
  const [v8,v9]=journal;
  if(v8.promptVersion!=='npc-v8-structured'||v9.promptVersion!=='npc-v9-prioritized'||v9.promptTokens>=v8.promptTokens)throw Error('V9 compression or comparison failed');
  for(const row of journal){
   if(!row.text?.trim()||row.identityFailure||row.config.actualThreads!==3||row.config.actualBatch!==64||row.config.maxTokens!==64||row.cachedPrefixTokens!==0)throw Error('Offline inference mismatch: '+JSON.stringify(row));
   console.log('Offline pair:',JSON.stringify({mode:row.promptVersion,promptTokens:row.promptTokens,text:row.text,flags:row.flags,generateMs:row.generateMs}));
  }
  if(!await evaluate("document.getElementById('cache-test').disabled&&document.getElementById('prefix-cache').disabled&&!document.getElementById('export').disabled"))throw Error('Hybrid safety or export controls failed');
  await evaluate("document.getElementById('unload').click();true");
  await until("document.getElementById('status')?.textContent==='Model unloaded.'",240);
  console.log('Quick offline pair passed. --extended and --full retain broader inference checks.');
 }else{

  // A real cold offline generation using the pinned release is the deployment gate.
  if(!await evaluate("crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'"))throw Error('Offline page lacks shared memory');
  await evaluate("document.getElementById('prompt-mode').value='focused';document.getElementById('scenario').value='raise';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('threads').value='3';document.getElementById('context-tokens').value='2048';document.getElementById('output-limit').value='128';document.getElementById('variation').value='deterministic';document.getElementById('generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()",1200);
  const output=await evaluate("document.getElementById('output').textContent");
  const timing=await evaluate("document.getElementById('metrics').textContent");
  if(!status.startsWith('Complete')||!output.trim()||inspectOutput(output).flags.includes('assistant identity')||!timing.includes('3 actual thread(s) / 3 requested')||!timing.includes('2048 context')||!timing.includes('128 output limit'))throw Error('Quick offline inference failed: '+status+'; '+timing);
  console.log('Quick offline inference passed:',JSON.stringify({status,output,timing}));
  // Current refinement gate; prior six-method suite remains preserved in Git.
  const terminal="(()=>{const s=document.getElementById('compare-progress')?.textContent||'';return /^(Comparison complete|Comparison stopped)/.test(s)?s:false})()";
  await evaluate("document.getElementById('scenario').value='voice';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('context-tokens').value='1024';document.getElementById('output-limit').value='64';document.getElementById('variation').value='liquid';document.getElementById('final-test').click();true");
  const finalStatus=await until(terminal,3600);
  const finalText=await evaluate("document.getElementById('comparison').textContent");
  console.log('Final prompt comparison:',finalStatus,'\n'+finalText);
  if(!finalStatus.startsWith('Comparison complete')||finalModes.some(mode=>!finalText.includes(mode.toUpperCase()+' · ')))throw Error(finalStatus);
  await evaluate("document.getElementById('prompt-mode').value='behavior';document.getElementById('sentence-stop').checked=true;document.getElementById('channels-test').click();true");
  const channelStatus=await until(terminal,3600);
  const channels=await evaluate("document.getElementById('comparison').textContent");
  console.log('V7 channels with stopping:',channelStatus,'\n'+channels);
  if(!channelStatus.startsWith('Comparison complete')||!channels.includes('Personal planner note / BEHAVIOR'))throw Error(channelStatus);
  // Run V8 on all four channels and the long Marcus scenario against identical V7 base inputs.
  await evaluate("document.getElementById('output-limit').value='256';document.getElementById('structured-suite').click();true");
  const structuredStatus=await until(terminal,3600);
  const structuredText=await evaluate("document.getElementById('comparison').textContent");
  console.log('Structured comparison:',structuredStatus,'\n'+structuredText);
  if(!structuredStatus.startsWith('Comparison complete'))throw Error(structuredStatus);
  for(const scenario of ['VOICE','RAISE','SOCIAL','SAVE','MARCUS'])for(const mode of ['V7','V8'])if(!structuredText.includes(scenario+' / '+mode+' · '))throw Error('Missing '+scenario+' '+mode);
  const v8Journal=await evaluate("JSON.parse(sessionStorage.getItem('greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname)).history.slice(-10)");
  if(v8Journal.length!==10||v8Journal.filter(r=>r.promptVersion==='npc-v8-structured').length!==5)throw Error('Structured export missing results');
  const marcusV8=v8Journal.find(r=>r.scenario==='marcus'&&r.promptMode==='structured');
  if(!marcusV8?.prompt.includes('Monthly shortfall: $500')||!marcusV8.prompt.includes('son Oliver;'))throw Error('Marcus structured context not included');
  // Hybrid-state safety: every inference clears the state, cache control is disabled.
  const disabled=await evaluate("document.getElementById('cache-test').disabled&&document.getElementById('prefix-cache').disabled");
  if(!disabled)throw Error('Hybrid prefix cache should remain disabled');
  const journal=await evaluate("JSON.parse(sessionStorage.getItem('greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname))");
  if(!journal||journal.history.length<8||journal.history.some(r=>r.cachedPrefixTokens!==0))throw Error('LFM benchmark journal missing fresh results');
  console.log('LFM2 fresh-state and journal controls verified');
  await evaluate("document.getElementById('unload').click();true");
  await until("document.getElementById('status')?.textContent==='Model unloaded.'",240);
  // V9 comprehensive pair is on demand, not a routine deployment cost.
  await evaluate("document.getElementById('output-limit').value='256';document.getElementById('priority-suite').click();true");
  const priorityStatus=await until(terminal,3600);
  const priorityText=await evaluate("document.getElementById('comparison').textContent");
  if(!priorityStatus.startsWith('Comparison complete'))throw Error(priorityStatus);
  for(const scenario of ['VOICE','RAISE','SOCIAL','SAVE','MARCUS'])for(const mode of ['V8','V9'])if(!priorityText.includes(scenario+' / '+mode+' · '))throw Error('Missing '+scenario+' '+mode);
  const latest=await evaluate("JSON.parse(sessionStorage.getItem('greyline-slm:lfm25:benchmark-journal:'+new URL('./',location.href).pathname)).history.slice(-10)");
  if(latest.length!==10||latest.filter(r=>r.promptVersion==='npc-v9-prioritized').length!==5)throw Error('V9 journal missing results');
  for(let i=0;i<latest.length;i+=2)if(latest[i+1].promptTokens>=latest[i].promptTokens)throw Error('V9 did not compress '+latest[i].scenario);
  console.log('V8/V9 comparison:',priorityText);
  await evaluate("document.getElementById('unload').click();true");
  await until("document.getElementById('status')?.textContent==='Model unloaded.'",240);
  console.log('Extended benchmark complete.');
 }
 if(full){
 await evaluate("document.getElementById('threads').value='1';document.getElementById('context-tokens').value='512';document.getElementById('output-limit').value='prompt';true");
 const cases=[
  ['job','Private journal'],['raise','Private email'],['raise','Public Consensus comment'],['raise','Private journal'],
  ['social','Public Consensus comment'],['friend','Private email'],['save','Personal planner note']
 ];
 await evaluate("document.getElementById('variation').value='deterministic';true");
 const results=[];
 for(const [scenario,channel] of cases){
  await evaluate("document.getElementById('prompt-mode').value='focused';document.getElementById('scenario').value="+JSON.stringify(scenario)+";document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('channel').value="+JSON.stringify(channel)+";document.getElementById('generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Worker failed|Inference failed|Unable|Inference timed)/.test(s)?s:false})()");
  const output=await evaluate("document.getElementById('output').textContent");
  const timing=await evaluate("document.getElementById('metrics').textContent");
  const hints=fixtureHints(scenario,channel,output);
  const flags=inspectOutput(output,{promptMode:'focused',channel}).flags;
  console.log('NPC v4 case:',JSON.stringify({scenario,channel,status,output,timing,flags,hints}));
  if(!status.startsWith('Complete')||!output.trim())throw Error('Inference failure: '+status);
  if(inspectOutput(output).flags.includes('assistant identity'))throw Error('Assistant identity leaked: '+scenario);
  if(!timing.includes('output tokens'))throw Error('Token metrics missing');
  results.push({output:output.trim(),flags,hints});
  if(results.length===1){
   await evaluate("document.getElementById('threads').value='3';document.getElementById('context-tokens').value='2048';true");
   console.log('Single-thread compatibility case passed; remaining comparisons use 3 threads / 2048 context to bound CI time.');
  }
 }
 if(new Set(results.map(r=>r.output)).size<5)throw Error('Insufficient scenario differentiation');
 console.log('NPC v4 review summary:',JSON.stringify({cases:results.length,unfinished:results.filter(r=>r.flags.includes('unfinished ending')).length,placeholder:results.filter(r=>r.flags.includes('possible placeholder')).length,overlong:results.filter(r=>r.flags.includes('overlong response')).length,fixtureHints:results.filter(r=>r.hints.length).length}));
 // Compare the hardest cases directly with the exact preceding prompt.
 for(const [scenario,channel] of [['raise','Public Consensus comment'],['save','Personal planner note']]){
  await evaluate("document.getElementById('prompt-mode').value='revised';document.getElementById('scenario').value="+JSON.stringify(scenario)+";document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('channel').value="+JSON.stringify(channel)+";document.getElementById('generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()");
  if(!status.startsWith('Complete'))throw Error(status);
  const output=await evaluate("document.getElementById('output').textContent");
  console.log('NPC v3 comparison:',JSON.stringify({scenario,channel,output,status,hints:fixtureHints(scenario,channel,output),timing:await evaluate("document.getElementById('metrics').textContent")}));
 }
 console.log('Seven offline v4 NPC cases plus two v3 controls passed technical checks; semantic quality requires review.');
 // Hold facts, instructions, channel and runtime constant; vary sampling only.
 await evaluate("document.getElementById('prompt-mode').value='focused';document.getElementById('scenario').value='raise';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('channel').value='Public Consensus comment';document.getElementById('personality').value='Optimistic';document.getElementById('variation').value='balanced';true");
 const variations=[];
 for(let i=0;i<3;i++){
  await evaluate("document.getElementById('generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()");
  const output=await evaluate("document.getElementById('output').textContent");
  const timing=await evaluate("document.getElementById('metrics').textContent");
  if(!status.startsWith('Complete')||!output.trim()||!timing.includes('temperature 0.65'))throw Error('Variation inference failed: '+status);
  if(inspectOutput(output).flags.includes('assistant identity'))throw Error('Assistant identity leaked during sampling');
  console.log('Balanced variation:',JSON.stringify({i,output,timing,flags:inspectOutput(output,{promptMode:'focused',channel:'Public Consensus comment'}).flags,hints:fixtureHints('raise','Public Consensus comment',output)}));
  variations.push(output.trim());
 }
 if(new Set(variations).size<2)throw Error('Sampling failed to produce distinct responses to identical input');
 console.log('Same-input variation verified:',new Set(variations).size,'of',variations.length);
 // User's same-facts mood experiment; log raw output for manual review.
 await evaluate("document.getElementById('prompt-mode').value='focused';document.getElementById('scenario').value='job';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('channel').value='Public Consensus comment';document.getElementById('facts').value='Recently lost job. Looking for get rich quick schemes.';document.getElementById('variation').value='deterministic';true");
 for(const mood of ['Excited','Depressed','Angry']){
  await evaluate("document.getElementById('personality').value="+JSON.stringify(mood)+";document.getElementById('generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()");
  const output=await evaluate("document.getElementById('output').textContent");
  if(!status.startsWith('Complete')||!output.trim())throw Error('Mood inference failed: '+status);
  if(inspectOutput(output).flags.includes('assistant identity'))throw Error('Assistant identity in mood case');
  console.log('Qwen mood case:',JSON.stringify({mood,output,status,timing:await evaluate("document.getElementById('metrics').textContent")}));
 }
 // Verify real multi-thread inference on a controlled, offline, isolated page.
 const isolated=await evaluate("crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'");
 if(!isolated)throw Error('Service-worker navigation did not enable cross-origin isolation');
 await evaluate("document.getElementById('scenario').value='raise';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('prompt-mode').value='focused';document.getElementById('threads').value='3';document.getElementById('context-tokens').value='2048';document.getElementById('output-limit').value='128';document.getElementById('variation').value='deterministic';document.getElementById('generate').click();true");
 const expandedStatus=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()");
 const expandedTiming=await evaluate("document.getElementById('metrics').textContent");
 console.log('Expanded profile:',expandedStatus,expandedTiming,await evaluate("document.getElementById('output').textContent"));
 if(!expandedStatus.startsWith('Complete')||!expandedTiming.includes('3 actual thread(s) / 3 requested')||!expandedTiming.includes('2048 context')||!expandedTiming.includes('128 output limit'))throw Error('Expanded profile failed');
 // Reuse the exact owner's Marcus test as an additional synthesis benchmark.
 await evaluate("document.getElementById('scenario').value='marcus';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('prompt-mode').value='focused';document.getElementById('variation').value='creative';document.getElementById('output-limit').value='1024';document.getElementById('generate').click();true");
 const marcusStatus=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()");
 const marcusOutput=await evaluate("document.getElementById('output').textContent");
 if(!marcusStatus.startsWith('Complete')||!marcusOutput.trim()||inspectOutput(marcusOutput).flags.includes('assistant identity'))throw Error('Marcus case failed: '+marcusStatus);
 console.log('Marcus synthesis case:',JSON.stringify({output:marcusOutput,status:marcusStatus,timing:await evaluate("document.getElementById('metrics').textContent"),hints:{child:/\bOliver\b/i.test(marcusOutput),friend:/\bDaniel\b/i.test(marcusOutput),monthlyShortfall:/\b500\b/.test(marcusOutput)}}));
 // Restore network, seed an unrelated cache and storage marker, and exercise the real recovery UI.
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
}finally{ws?.close();chrome.kill();await sleep(300);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
