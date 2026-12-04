// Native Node 22 + installed Chromium; no third-party test dependency.
// Use real wall time, not --virtual-time-budget (IndexedDB is asynchronous).
import { spawn } from 'node:child_process';
import { mkdtemp,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
 const until=async(expression)=>{for(let i=0;i<720;i++){try{const value=await evaluate(expression);if(value)return value;}catch{}await sleep(250);}throw Error('Timed out: '+expression);};
 await call('Page.navigate',{url:'http://127.0.0.1:8765/'});
 await until("!!document.getElementById('install')");
 await evaluate("document.getElementById('install').click();true");
 await until("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)");
 await call('Page.reload');
 await until("document.getElementById('ready')?.textContent.includes('Offline ready')");
 await call('Network.enable');await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await call('Page.reload');
 await until("document.getElementById('ready')?.textContent.includes('Offline ready')");
 const model=await evaluate("fetch('./metadata.json').then(r=>r.json()).then(m=>m.model)");
 if(model!=='SmolLM2-360M-Instruct')throw Error('Wrong model: '+model);
 const meta=await evaluate("fetch('./metadata.json').then(r=>r.json())");
 if(meta.runtime!=='Wllama 2.3.7'||meta.context_tokens!==512||meta.dtype!=='Q4_K_M')throw Error('Wrong runtime or model configuration: '+JSON.stringify(meta));
 console.log('Model under test:',model,meta.runtime,meta.dtype);
 const cases=[
  ['job','Private journal'],['raise','Private email'],['raise','Public Consensus comment'],['raise','Private journal'],
  ['social','Public Consensus comment'],['friend','Private email'],['save','Personal planner note']
 ];
 const results=[];
 for(const [scenario,channel] of cases){
  await evaluate("document.getElementById('scenario').value="+JSON.stringify(scenario)+";document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('channel').value="+JSON.stringify(channel)+";document.getElementById('generate').click();true");
  const status=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Worker failed|Inference failed|Unable|Inference timed)/.test(s)?s:false})()");
  const output=await evaluate("document.getElementById('output').textContent");
  const timing=await evaluate("document.getElementById('metrics').textContent");
  console.log('NPC case:',JSON.stringify({scenario,channel,status,output,timing}));
  if(!status.startsWith('Complete')||!output.trim())throw Error('Inference failure: '+status);
  if(/\b(smollm|hugging face|language model|ai assistant|helpful ai)\b/i.test(output))throw Error('Assistant identity leaked: '+scenario);
  if(!timing.includes('output tokens'))throw Error('Token metrics missing');
  results.push(output.trim());
 }
 if(new Set(results).size<5)throw Error('Insufficient scenario differentiation');
 // Original instructions retained as an A/B control, not a quality gate.
 await evaluate("document.getElementById('prompt-mode').value='baseline';document.getElementById('scenario').value='raise';document.getElementById('scenario').dispatchEvent(new Event('change'));document.getElementById('channel').value='Public Consensus comment';document.getElementById('generate').click();true");
 const baselineStatus=await until("(()=>{const s=document.getElementById('status')?.textContent||'';return /^(Complete|Inference failed|Unable)/.test(s)?s:false})()");
 if(!baselineStatus.startsWith('Complete'))throw Error(baselineStatus);
 console.log('Baseline pay raise public:',await evaluate("document.getElementById('output').textContent"));
 console.log('Seven offline NPC cases plus baseline passed technical checks; semantic quality requires review.');
 // Restore network, seed an unrelated cache and storage marker, and exercise the real recovery UI.
 await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await evaluate("caches.open('greyline-main-regression-sentinel').then(c=>c.put('/sentinel',new Response('keep'))).then(()=>{localStorage.setItem('greyline-main-regression-sentinel','keep');return true;})");
 await evaluate("document.getElementById('reset').click();true").catch(()=>{});
 await until("!!document.getElementById('confirm-reset')");
 await evaluate("document.getElementById('confirm-reset').click();true");
 await until("document.getElementById('reset-status')?.textContent.startsWith('Reset complete.')");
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
}finally{ws?.close();chrome.kill();await sleep(300);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
