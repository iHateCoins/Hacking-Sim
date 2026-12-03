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
 if(process.argv.includes('--pwa')){
  const base='http://127.0.0.1:8765/';
  const evaluate=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async(expression)=>{for(let i=0;i<240;i++){try{if(await evaluate(expression))return;}catch{}await sleep(250);}throw Error('Timed out: '+expression);};
  await call('Page.navigate',{url:base});
  await until("document.getElementById('offline-status') && navigator.serviceWorker && !!document.getElementById('profile-count')?.textContent");
  await until("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)");
  await call('Page.reload');
  await until("document.getElementById('offline-status')?.textContent.includes('Offline game ready')");
  await evaluate(`(async()=>{const {Game}=await import('./js/game.js');const g=Game.newGame('pwatest','pwa-browser');g.saveKey=Game.newSlotKey();g.s.clock.min+=0.25;if(!await g.save())throw Error('Initial save failed');const raw=await Game.exportBackup(g.saveKey);const key=await Game.importBackup(raw);if(key===g.saveKey)throw Error('Overwritten slot');const imported=await Game.load(key);if(!imported||imported.s.seed!==g.s.seed||imported.p.money!==g.p.money||imported.s.clock.min!==g.s.clock.min)throw Error('Round trip failed');const original=await Game.exportBackup(g.saveKey);if(original!==raw)throw Error('Original changed');let failed=false;try{await Game.importBackup('{}')}catch{failed=true}if(!failed||(await Game.listSaves()).length!==2)throw Error('Bad import modified storage');window.testKeys=[g.saveKey,key];return true;})()`);
  await call('Network.enable');
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await call('Page.reload');
  await until("document.getElementById('offline-status')?.textContent.includes('Offline game ready') && document.querySelectorAll('.profile-sign').length===2");
  await evaluate(`(async()=>{const {Game}=await import('./js/game.js');const slots=await Game.listSaves();const g=await Game.load(slots[0].key);if(!g||g.s.seed!=='pwa-browser')throw Error('Offline load failed');if(!await g.save())throw Error('Offline save failed');return true;})()`);
  await evaluate("document.querySelector('.profile-sign').click();true");
  await until("document.getElementById('os') && !document.getElementById('os').hidden");
  await evaluate("document.getElementById('start-button').click();document.getElementById('start-logout').click();true");
  await until("document.getElementById('login') && !document.getElementById('login').hidden && document.querySelectorAll('.profile-sign').length===2");
  await call('Page.reload');
  await until("document.getElementById('offline-status')?.textContent.includes('Offline game ready') && document.querySelectorAll('.profile-sign').length===2");
  console.log('PWA real Chromium: install, activate, backup round trip, reject malformed backup, offline reload, load/save, login/logout and profile persistence passed');
 }else{
 await call('Page.navigate',{url:'http://127.0.0.1:8765/tests/browser.html'});
 let result=null;
 for(let i=0;i<240;i++){
  try{const r=await call('Runtime.evaluate',{expression:"({status:document.body?.dataset.result, text:document.getElementById('results')?.textContent})",returnByValue:true});result=r.result?.value;
   if(result?.status==='pass'||result?.status==='fail')break;
  }catch{}
  if(errors.length&&result?.status==='running'&&i>10)break;
  await sleep(250);
 }
 console.log(result?.text||'No browser results');
 if(errors.length)console.log('Browser diagnostics:\n'+errors.join('\n'));
 if(result?.status!=='pass')throw Error('Browser regression did not pass: '+result?.status);
 }
}finally{
 ws?.close();chrome.kill();await sleep(300);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
