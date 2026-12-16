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
  if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')errors.push([msg.params.entry.text,msg.params.entry.url].filter(Boolean).join(' '));
 });
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 await call('Runtime.enable');await call('Log.enable');await call('Page.enable');
 if(process.argv.includes('--v15-model')){
  const base='http://127.0.0.1:8765/';
  const evaluate=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async(expression,seconds=60)=>{for(let i=0;i<seconds*4;i++){try{const value=await evaluate(expression);if(value)return value;}catch{}await sleep(250);}throw Error('Timed out: '+expression+'; '+errors.slice(-8).join('\n'));};
  const modelStatus="(async()=>{const c=new MessageChannel();const s=await new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),5000);c.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};navigator.serviceWorker.controller.postMessage({type:'greyline-model-status'},[c.port2]);});c.port1.close();return s;})()";
  console.log('V15: install native shell without model');
  await call('Page.navigate',{url:base});
  await until("document.getElementById('new-profile')?.dataset.ready==='true'");
  await until("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)");
  await call('Page.reload');
  await until("crossOriginIsolated&&document.getElementById('offline-status')?.textContent.includes('Offline game ready')");
  await until("document.getElementById('model-install')&&!document.getElementById('model-install').disabled&&document.getElementById('model-status').textContent.includes('not installed')");
  const initial=await evaluate(modelStatus);if(!initial||initial.complete)throw Error('Fresh model status incorrect: '+JSON.stringify(initial));
  const clicked=await evaluate("(()=>{const b=document.getElementById('model-install');if(b.disabled)return false;b.click();return b.disabled;})()");
  if(!clicked)throw Error('Model install button did not start installation');
  let installed=null,lastProgress='';
  const installDeadline=Date.now()+240000;
  while(Date.now()<installDeadline){
   const ui=await evaluate("document.getElementById('model-status').textContent");
   installed=await evaluate(modelStatus);
   if(ui!==lastProgress){console.log('V15 model install:',ui,JSON.stringify(installed));lastProgress=ui;}
   if(installed?.complete)break;
   if(/installation failed/i.test(ui))throw Error('Model install failed: '+ui);
   await sleep(1000);
  }
  if(!installed?.complete)throw Error('Model install did not complete: '+lastProgress+'; '+JSON.stringify(installed)+'; '+errors.slice(-8).join(' | '));
  await until("document.getElementById('model-status').textContent.includes('Local NPC writing ready')&&!document.getElementById('model-install').disabled");
  console.log('V15: installed',JSON.stringify(installed));
  await call('Network.enable');
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  // The game's initial speed is evaluated at module load, not profile creation.
  // Enter developer mode BEFORE reload to prevent automatic inference at login.
  await evaluate("history.replaceState(null,'','#dev');true");
  await call('Page.reload');
  await until("location.hash==='#dev'&&crossOriginIsolated&&document.getElementById('new-profile')?.dataset.ready==='true'&&document.getElementById('model-status')?.textContent.includes('Local NPC writing ready')");
  if(!(await evaluate(modelStatus)).complete)throw Error('Model cache not retained offline');
  console.log('V15: offline shell and model reopened');
  // Real login flow; a disposable debug city gives a controlled publication deadline.
  await evaluate("history.replaceState(null,'','#dev');document.getElementById('profile-handle').value='v15smoke';document.getElementById('profile-root-password').value='fixture-game-password';document.getElementById('new-profile').requestSubmit();true");
  await until("!!window.__greyline?.s.v14History&&document.getElementById('v14-enable')?.checked");
  if(!await evaluate("document.getElementById('v14-backend').value==='auto'&&document.getElementById('v14-budget').value==='0'&&document.getElementById('v14-threads').value==='2'"))throw Error('Default local writing settings incorrect');
  const configured=await evaluate("(async()=>{const g=window.__greyline;const initialSpeed=g.timeScale;g.timeScale=0;const {writingMonitorSnapshot}=await import('./local-writing/live.js');const monitor=writingMonitorSnapshot();if(initialSpeed!==90||!monitor||monitor.active)throw Error('Unexpected inference state at developer login: '+JSON.stringify({initialSpeed,active:monitor?.active}));const b=document.getElementById('v14-backend');b.value='wasm4';b.dispatchEvent(new Event('change'));const d=document.getElementById('v14-budget');d.value='100';d.dispatchEvent(new Event('change'));return {hardware:{...g.s.v14Writing.hardware},selected:b.value,disabled:b.disabled,attempted:g.s.v14Writing.attempted};})()");
  if(configured.hardware.backend!=='wasm4'||configured.hardware.budget!==100||configured.attempted!==0)throw Error('Explicit V4 CPU selection was not applied: '+JSON.stringify(configured));
  console.log('V15: deterministic CPU selection',JSON.stringify(configured));
  await until("window.__greyline.s.v14Writing?.slots?.length>0");
  await evaluate("(()=>{const g=window.__greyline,s=g.s.v14Writing;const slots=s.slots.filter(r=>r.kind==='email'&&!r.tried).slice(0,3);if(slots.length!==3)throw Error('No suitable mail fixtures');const due=Math.min((s.day+1)*1440-1,g.clock.min+300);if(due-g.clock.min<90)throw Error('Insufficient fixture deadline');slots.forEach((r,i)=>r.due=due+i*.01);s.slots=slots;g.timeScale=1;return true;})()");
  console.log('V15: real offline V4 CPU generation in native desktop');
  await until("(()=>{const s=window.__greyline.s.v14Writing;return s.slots.some(r=>r.draft)||s.rejected>=3||document.getElementById('v14-status').textContent.includes('paused:');})()",180);
  const before=await evaluate("(()=>{const g=window.__greyline,s=g.s.v14Writing;g.timeScale=0;return {attempted:s.attempted,rejected:s.rejected,busyMs:s.busyMs,accepted:s.slots.filter(r=>r.draft).length,status:document.getElementById('v14-status').textContent};})()");
  if(before.attempted<1||before.busyMs<=0||before.accepted<1)throw Error('No acceptable real draft: '+JSON.stringify(before));
  const acceptedBackends=await evaluate("(async()=>{const {writingMonitorSnapshot}=await import('./local-writing/live.js');return writingMonitorSnapshot().events.filter(e=>e.phase==='Accepted').map(e=>e.backend);})()");
  if(!acceptedBackends.length||acceptedBackends.some(x=>x!=='wasm4'))throw Error('Accepted draft did not come from selected V4 CPU backend: '+JSON.stringify(acceptedBackends));
  // advanceClock takes real seconds and multiplies by timeScale. Temporarily
  // unpause for one synchronous step, then let the normal scheduler publish.
  // Bring the chosen fixture's deadline forward to avoid unrelated NPC changes.
  const draft=await evaluate("(()=>{const g=window.__greyline,s=g.s.v14Writing,r=s.slots.find(r=>r.draft);if(!r||r.status!=='pending')throw Error('Draft unavailable');const start=g.clock.min;r.due=start+1;const expected={key:r.key,id:r.id,recipientId:r.recipientId,body:r.draft.text,due:r.due,day:s.day};g.timeScale=1;try{g.advanceClock(1.01);}finally{g.timeScale=0;}if(g.clock.min<r.due)throw Error('Clock did not reach publication deadline');return expected;})()");
  console.log('V15: accepted real draft reached scheduled deadline',JSON.stringify({key:draft.key,due:draft.due,bodyLength:draft.body.length}));
  const expectedDraft=JSON.stringify(draft);
  const published=await until("(()=>{const e="+expectedDraft+",g=window.__greyline,r=g.s.v14Writing.slots.find(r=>r.key===e.key);if(!r||r.status==='pending')return false;const p=g.world.sim.people[e.id],q=g.world.sim.people[e.recipientId],sent=p.sent.filter(m=>m.t>=e.due&&m.to===q.email&&m.body===e.body),received=q.mail.filter(m=>m.t>=e.due&&m.from===p.email&&m.body===e.body);return {id:e.id,recipientId:e.recipientId,minute:sent[0]?.t,body:e.body,day:g.s.v14Writing.day,key:e.key,history:g.s.v14History,status:r.status,sent:sent.length,received:received.length,matchingTime:sent[0]?.t===received[0]?.t,clock:g.clock.min};})()",30);
  if(published.status!=='slm'||published.sent!==1||published.received!==1||!published.matchingTime||published.day!==draft.day)throw Error('Exact real draft publication failed: '+JSON.stringify(published));
  console.log('V15: real SLM mail published',JSON.stringify({attempted:before.attempted,accepted:before.accepted,day:published.day}));
  const expected=JSON.stringify(published);
  await evaluate("document.getElementById('start-button').click();document.getElementById('start-logout').click();true");
  await until("document.getElementById('login')&&!document.getElementById('login').hidden&&document.querySelectorAll('.profile-sign').length===1");
  const restored=await evaluate("(async()=>{const e="+expected+";const {Game}=await import('./js/game.js');const slot=(await Game.listSaves())[0],g=await Game.load(slot.key),p=g.world.sim.people[e.id],q=g.world.sim.people[e.recipientId];return {sent:p.sent.filter(m=>m.t===e.minute&&m.to===q.email&&m.body===e.body).length,received:q.mail.filter(m=>m.t===e.minute&&m.from===p.email&&m.body===e.body).length,history:JSON.stringify(g.s.v14History)===JSON.stringify(e.history),saved:g.s.v14Writing.slots.some(r=>r.key===e.key&&r.status==='slm'),hardware:g.s.v14Writing.hardware};})()");
  if(restored.sent!==1||restored.received!==1||!restored.history||!restored.saved||restored.hardware.backend!=='wasm4'||restored.hardware.budget!==100)throw Error('Native save round trip failed: '+JSON.stringify(restored));
  await evaluate("document.querySelector('.profile-sign').click();true");
  await until("!!window.__greyline&&!document.getElementById('os').hidden");
  await evaluate("window.__greyline.timeScale=0;true");
  await until("document.getElementById('v14-status').textContent.includes('Enhanced writing enabled')");
  const afterReload=await evaluate("(()=>{const e="+expected+",g=window.__greyline,p=g.world.sim.people[e.id],q=g.world.sim.people[e.recipientId];return {sent:p.sent.filter(m=>m.t===e.minute&&m.to===q.email&&m.body===e.body).length,received:q.mail.filter(m=>m.t===e.minute&&m.from===p.email&&m.body===e.body).length,status:g.s.v14Writing.slots.find(r=>r.key===e.key)?.status};})()");
  if(afterReload.sent!==1||afterReload.received!==1||afterReload.status!=='slm')throw Error('Reload duplicated or lost generated writing: '+JSON.stringify(afterReload));
  if(!(await evaluate(modelStatus)).complete)throw Error('Offline model lost on profile reload');
  console.log('V15 native release: verified model install, offline reload, automatic defaults, real SLM publication, durable save and profile reload passed');
 }else if(process.argv.includes('--pwa')){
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
  await evaluate("history.replaceState(null,'','#dev');document.querySelector('.profile-sign').click();true");
  await until("document.getElementById('os') && !document.getElementById('os').hidden && !!window.__greyline");
  await evaluate(`(()=>{const g=window.__greyline;g.timeScale=0;
   const check=(v,m)=>{if(!v)throw Error(m);};
   const icons=()=>[...document.querySelectorAll('#icons .icon')].map(e=>e.dataset.app).sort().join(',');
   check(icons()==='browser,files,mail,map,new-term,notepad,pos-wiki','Default desktop pins');
   const wikiIcon=document.querySelector('#icons .icon[data-app="pos-wiki"]');wikiIcon.click();
   check(document.querySelector('.waddr')?.value==='help.pos.local'&&document.querySelector('.wcontent')?.textContent.includes('POS Wiki'),'Offline POS Wiki desktop launch');
   document.querySelector('.win[aria-label="Browser"] .b-close').click();
   document.getElementById('start-button').click();
   const rows=()=>[...document.querySelectorAll('#start-apps .start-app-row')];
   check(rows().some(r=>r.firstChild.textContent==='Contracts')&&rows().some(r=>r.firstChild.textContent==='News'),'Web launcher entries missing');
   document.querySelector('[aria-label="Unpin Mail"]').click();check(!icons().split(',').includes('mail'),'Unpin failed');
   document.querySelector('[aria-label="Pin Mail"]').click();check(icons().split(',').includes('mail'),'Repin failed');
   document.getElementById('start-site-title').value='Statusphere shortcut';document.getElementById('start-site-url').value='statusphere.net';document.getElementById('start-add-site').click();
   check(g.s.desktopLayout.websites.some(x=>x.url==='statusphere.net')&&document.querySelector('#icons .icon[data-app^="web-shortcut-"]'),'Website shortcut missing');
   const row=rows().find(r=>r.firstChild.textContent==='Contracts');row.firstChild.click();
   check(document.querySelector('.waddr')?.value.includes('/work'),'Offline Contracts shortcut lost its requested route');
   check(document.querySelector('.wcontent').textContent.includes('establish an internet connection'),'Offline page missing');
   const originalLink=g.s.living.link,originalPlayer={...g.s.underground.player};
   g.s.living.link='shared';Object.assign(g.s.underground.player,{invited:true,joined:true,alias:'fixture'});
   [...document.querySelectorAll('.wtoolbar button')].find(x=>x.textContent==='⟳').click();
   check(document.querySelector('.wcontent').textContent.includes('Contract exchange'),'Online Contracts page did not render');
   check(!!document.querySelector('.wcontent form[data-action="contract-accept"]'),'Contract accept action absent');
   g.s.living.link=originalLink;Object.assign(g.s.underground.player,originalPlayer);
   document.querySelector('.win[aria-label="Browser"] .b-close').click();
   document.querySelector('#icons .icon[data-app="map"]').click();
   check(document.querySelector('.map-meta').textContent.startsWith('0 remote devices · 0 observed links'),'Initial map exposes hidden topology');
   const sh=[...g.shells][0],net=Object.values(g.world.nets).find(n=>!n.player&&n.machines.some(m=>!m.isRouter&&g.devicePowered(n,m)&&m.services.some(s=>s.name==='ssh')));
   if(!sh||!net)throw Error('No virtual router/terminal fixture');
   const dest=net.machines.find(m=>!m.isRouter&&g.devicePowered(net,m)&&m.services.some(s=>s.name==='ssh')),port=dest.services.find(s=>s.name==='ssh').port,user=dest.users[0];
   sh.connect(net,net.machines[0],'root','shell','fixture');sh.onPromptChange();
   window.m205Fixture={sh,net,dest,count:g.shells.size,online:g.livingOnline};g.livingOnline=()=>true;
   document.querySelector('.map-search').value=dest.host;document.querySelector('.map-find').click();
   const fields=[...document.querySelectorAll('.map-login input')];check(fields.length===4,'Discovered device login missing');
   [user,dest.pw[user],dest.lan,String(port)].forEach((v,i)=>{fields[i].value=v;});
   const connect=[...document.querySelectorAll('.map-card button')].find(x=>x.textContent==='Connect');check(connect&&!connect.disabled,'Map Connect unavailable');connect.click();return true;
  })()`);
  await until("(()=>{const f=window.m205Fixture,g=window.__greyline;return f&&g.shells.size===f.count&&f.sh.sess.m===f.dest&&f.sh.sessions.length===3;})()");
  await evaluate("(()=>{const f=window.m205Fixture,g=window.__greyline;f.sh.disconnectAll();g.livingOnline=f.online;f.sh.onPromptChange();document.querySelector('.win[aria-label=\\\"Network Map\\\"] .b-close').click();return true;})()");
  console.log('M20.5 real desktop: default pins, Start pin/unpin, website shortcut, Contracts web launch, concealed map, actual Connect reused terminal and extended virtual route passed');
  await evaluate("document.getElementById('start-button').click();document.getElementById('start-logout').click();true");
  await until("document.getElementById('login') && !document.getElementById('login').hidden && document.querySelectorAll('.profile-sign').length===2");
  await call('Page.reload');
  await until("document.getElementById('offline-status')?.textContent.includes('Offline game ready') && document.querySelectorAll('.profile-sign').length===2");
  console.log('PWA real Chromium: install, activate, backup round trip, reject malformed backup, offline reload, load/save, login/logout and profile persistence passed');
 }else if(process.argv.includes('--offline-save')){
  const base='http://127.0.0.1:8765/';
  const evaluate=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async(expression)=>{for(let i=0;i<240;i++){try{if(await evaluate(expression))return;}catch{}await sleep(250);}throw Error('Timed out: '+expression+'; '+errors.slice(-8).join(' | '));};
  await call('Page.navigate',{url:base});
  await until("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)");
  await call('Page.reload');
  await until("crossOriginIsolated&&!!navigator.serviceWorker.controller&&document.getElementById('offline-status')?.textContent.includes('Offline game ready')&&document.getElementById('new-profile')?.dataset.ready==='true'");
  const first=await evaluate("(async()=>{const {Game}=await import('./js/game.js');const g=Game.newGame('offlinesave','m246-offline');g.saveKey=Game.newSlotKey();g.saveDiagnostics=[];if(!await g.save())throw Error('Save under active shell failed');return {key:g.saveKey,worker:g.saveDiagnostics.at(-1).worker,minute:g.clock.min};})()");
  if(!first.worker)throw Error('COEP worker did not start under active shell');
  await call('Network.enable');
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await call('Page.reload');
  await until("crossOriginIsolated&&!!navigator.serviceWorker.controller&&document.querySelectorAll('.profile-sign').length===1");
  const result=await evaluate("(async()=>{const {Game}=await import('./js/game.js');const key="+JSON.stringify(first.key)+",g=await Game.load(key);if(!g)throw Error('Offline reload failed');g.saveDiagnostics=[];g.clock.min+=1;if(!await g.save()||!g.saveDiagnostics.at(-1).worker)throw Error('Offline worker save failed');const original=window.Worker;window.Worker=class{constructor(){throw Error('Forced worker startup failure');}};try{g.clock.min+=1;if(!await g.save()||g.saveDiagnostics.at(-1).worker!==false)throw Error('Fallback save failed');}finally{window.Worker=original;}const copy=await Game.load(key);if(!copy||copy.clock.min!==g.clock.min)throw Error('Fallback not durable');return true;})()");
  if(!result)throw Error('Offline save check failed');
  console.log('M24.6: isolated shell worker, fully offline reload/save and forced main-thread fallback passed');
  // M27: use the actual production-style desktop after host network disable
  // and reload from the existing service-worker cache, not a mocked router.
  await evaluate("document.querySelector('.profile-sign').click();true");
  await until("!document.getElementById('os').hidden&&!!document.querySelector('#icons .icon[data-app=pos-wiki]')");
  await evaluate(`(()=>{const input=document.querySelector('.termwrap input.cmd');
    input.value='cat Documents/budget.txt | grep Garage | wc -l > Documents/count.txt';
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true;})()`);
  await until("document.querySelector('.termwrap').textContent.includes('Saved /home/offlinesave/Documents/count.txt')");
  await evaluate(`(async()=>{const input=document.querySelector('.termwrap input.cmd');
    for(const line of ['alias costs="cat Documents/budget.txt | grep Garage"','costs | wc -l > Documents/alias-count.txt']){
      input.value=line;input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
      await Promise.resolve();
    }
    return true;})()`);
  await until("document.querySelector('.termwrap').textContent.includes('Saved /home/offlinesave/Documents/alias-count.txt')");
  console.log('M29: real offline terminal pipeline, alias and file redirection passed');
  await evaluate(`(async()=>{
    const input=document.querySelector('.termwrap input.cmd');
    const enter=async line=>{
      input.value=line;input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
      await Promise.resolve();
    };
    await enter('export DIR="$HOME/Documents"');
    await enter('edit "$DIR/stock list.txt"');
    const editor=document.querySelector('.term-editor'),area=editor.querySelector('textarea');
    if(!area.clientHeight||!editor.clientWidth)throw Error('Editor has no space');
    area.value='oats,5\\ncoffee,2';area.dispatchEvent(new Event('input'));
    editor.querySelector('[data-edit=find]').click();
    editor.querySelector('input').value='coffee';
    editor.querySelector('form').dispatchEvent(new Event('submit',{cancelable:true}));
    if(area.selectionStart!==7||area.selectionEnd!==13)throw Error('Editor search failed');
    editor.querySelector('[data-edit=cancel]').click();
    area.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true,cancelable:true}));
    if(editor.querySelector('[role=status]').textContent!=='Saved')throw Error('Editor save failed');
    editor.querySelector('[data-edit=close]').click();await Promise.resolve();
    await enter('cat "$DIR/stock list.txt" | cut -d , -f 1 | sort > "$DIR/items.txt"');
    await enter('edit "$DIR/items.txt"');
    const reopened=document.querySelector('.term-editor textarea');
    if(reopened.value!=='coffee\\noats')throw Error('Edited pipeline result mismatch');
    reopened.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    return true;
  })()`);
  await until("!document.querySelector('.term-editor')&&!document.querySelector('.termwrap .screen.busy')");
  console.log('M29: offline editor, find, save, variables, selection, sort and reopen passed');
  await evaluate(`(()=>{const input=document.querySelector('.termwrap input.cmd');
    input.value='top -w';input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true;})()`);
  await until("document.querySelectorAll('.term-monitor meter').length===4&&document.querySelector('.tm-rows').textContent.includes('Prestige OS system')");
  await evaluate("document.querySelector('.term-monitor').dispatchEvent(new KeyboardEvent('keydown',{key:'q',bubbles:true}));true");
  await until("!document.querySelector('.term-monitor')&&!document.querySelector('.termwrap .screen.busy')");
  console.log('M29: offline live resource monitor and return to command prompt passed');
  await evaluate("document.querySelector('#icons .icon[data-app=pos-wiki]').click();true");
  await until("document.querySelector('.waddr')?.value==='help.pos.local'&&document.querySelector('.wcontent')?.textContent.includes('POS Wiki')");
  await evaluate("document.querySelector('.wcontent [data-url=\\\"help.pos.local/method\\\"]').click();true");
  await until("document.querySelector('.waddr')?.value==='help.pos.local/method'&&document.querySelector('.wcontent')?.textContent.includes('METHOD — LANGUAGE REFERENCE')");
  console.log('M27: actual POS Wiki desktop shortcut and Method reference work after real offline PWA reload');
  await evaluate("document.querySelector('.wcontent [data-url=\\\"help.pos.local/lessons\\\"]').click();true");
  await until("document.querySelector('.waddr')?.value==='help.pos.local/lessons'");
  await evaluate("document.querySelector('.wcontent [data-url=\\\"help.pos.local/lesson/hello\\\"]').click();true");
  await until("document.querySelector('.waddr')?.value==='help.pos.local/lesson/hello'");
  await evaluate("document.querySelector('.wcontent form[data-action=wiki-lesson] button').click();true");
  await until("document.querySelector('[aria-label=\\\"Method source\\\"]')?.value.includes('Hello, Prestige OS!')");
  await evaluate(`(()=>{
    const pick=document.querySelector('option[value="filters"]').closest('select');
    pick.value='filters';
    const click=label=>Array.from(document.querySelectorAll('.studio-row button')).find(b=>b.textContent===label).click();
    click('Open lesson');
    const area=document.querySelector('[aria-label="Method source"]');
    if(!area.value.includes('text.upper'))throw Error('Filter lesson failed to open');
    area.value=area.value.replace('text.upper','text.lower');
    area.dispatchEvent(new Event('input',{bubbles:true}));
    click('Build app');
    return true;
  })()`);
  const terminalLine=async(line,result)=>{
    await evaluate(`(()=>{const input=document.querySelector('.termwrap input.cmd');
      input.value=${JSON.stringify(line)};input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true;})()`);
    await until(`!document.querySelector('.termwrap .screen.busy')&&document.querySelector('.termwrap').textContent.includes(${JSON.stringify(result)})`);
  };
  await terminalLine('commands install taglines ~/Applications/TagLines.pex','Installed taglines');
  await terminalLine('echo COFFEE | taglines | sort > ~/method-result.txt','Saved /home/offlinesave/method-result.txt');
  await terminalLine('cat ~/method-result.txt','- coffee');
  await terminalLine('export PROMPT=clock','PROMPT=clock');
  await until("document.querySelector('.termwrap .inline .prompt').textContent.startsWith('[')");
  await terminalLine('export PROMPT=compact','PROMPT=compact');
  await until("!document.querySelector('.termwrap .inline .prompt').textContent.includes('@')");
  await terminalLine('unset PROMPT','unset PROMPT');
  await until("document.querySelector('.termwrap .inline .prompt').textContent.includes('offlinesave@')");
  await terminalLine('alias daily="echo DAILY | taglines"','daily = echo DAILY');
  await terminalLine('daily | sort','- daily');
  console.log('M30: offline Studio lesson edit, build, install, native pipeline and file readback passed');
  await evaluate("document.getElementById('notice-button').click();true");
  await until("!document.getElementById('notice-panel').hidden");
  await evaluate("document.getElementById('notice-mute').click();true");
  await until("document.getElementById('notice-mute').checked");
  console.log('M27 C/D: offline editable lesson launch and notice panel/mute UI passed');
  await evaluate("document.getElementById('notice-close').click();document.getElementById('start-button').click();document.getElementById('presentation-settings').open=true;true");
  await until("document.querySelector('#bar').getBoundingClientRect().height===0&&document.querySelector('#heat').hidden&&!document.querySelector('#bar').contains(document.querySelector('#trace'))");
  await evaluate("(()=>{for(const [id,v] of [['ui-hud','on'],['ui-heat','on'],['ui-text','larger'],['ui-motion','reduced'],['ui-contrast','high'],['ui-wallpaper','aurora']]){const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));}return true;})()");
  await until("document.documentElement.dataset.uiText==='larger'&&document.documentElement.dataset.uiMotion==='reduced'&&document.documentElement.dataset.uiContrast==='high'&&document.documentElement.dataset.uiWallpaper==='aurora'");
  await evaluate("document.getElementById('start-button').click();true");
  await until("getComputedStyle(document.querySelector('.studio')).fontSize!=='13px'");
  await call('Page.reload');
  await until("document.getElementById('new-profile')?.dataset.ready==='true'&&document.documentElement.dataset.uiText==='larger'&&document.documentElement.dataset.uiMotion==='reduced'&&document.documentElement.dataset.uiContrast==='high'");
  await evaluate("document.querySelector('.profile-sign').click();true");
  await until("!document.getElementById('os').hidden");
  await until("document.querySelector('#bar').offsetHeight>0&&document.querySelector('#heat').offsetWidth>0");
  await evaluate("document.getElementById('start-button').click();document.getElementById('presentation-settings').open=true;document.getElementById('ui-reset').click();true");
  await until("document.documentElement.dataset.uiText==='normal'&&document.documentElement.dataset.uiMotion==='system'&&document.documentElement.dataset.uiContrast==='normal'&&document.documentElement.dataset.uiWallpaper==='classic'");
  await until("document.querySelector('#bar').offsetHeight===0&&document.querySelector('#heat').hidden");
  console.log('M27 E/F: actual offline UI preference changes, reload persistence and reset passed');
  await evaluate("document.getElementById('start-button').click();true");
  await until("document.getElementById('profile-root-password').type==='text'&&document.getElementById('profile-root-password').autocomplete==='off'&&document.getElementById('desk').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))===false");
  console.log('M28: simulated profile credential field and desktop context-menu interception passed');
   await evaluate("document.getElementById('clock').click();true");
   await until("!document.getElementById('calendar-panel').hidden&&!!document.querySelector('#calendar-grid [aria-current=date]')");
   await evaluate("document.getElementById('clock').click();true");
   await until("document.getElementById('calendar-panel').hidden");
   await evaluate("document.getElementById('sound-tray').click();true");
   await until("!document.getElementById('sound-panel').hidden&&document.getElementById('sound-volume').value==='30'");
   await evaluate("(()=>{const v=document.getElementById('sound-volume');v.value='55';v.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('sound-muted').click();return true;})()");
   await until("document.getElementById('sound-level').textContent==='55%'&&document.getElementById('sound-tray').classList.contains('muted')");
   await evaluate("document.getElementById('sound-close').click();true");
   await until("document.getElementById('sound-panel').hidden");
   // M44: real desktop window switcher — browser-compatible Alt+Backquote shortcut,
   // Tab cycling, Escape cancel focus restoration and Enter commit.
   await evaluate(`(async()=>{
     const switcher=document.getElementById('window-switcher');
     const isOpen=()=>!switcher.hidden;
     const items=()=>[...switcher.querySelectorAll('.ws-item')];
     const backquote=String.fromCharCode(96);
     document.querySelector('#icons .icon[data-app=notepad]').click();
     await Promise.resolve();
     const termInput=document.querySelector('.termwrap input.cmd');
     termInput.focus();
     termInput.dispatchEvent(new KeyboardEvent('keydown',{key:backquote,code:'Backquote',altKey:true,bubbles:true,cancelable:true}));
     if(!isOpen())throw Error('Switcher did not open with Alt+Backquote');
     if(items().length<2)throw Error('Expected at least two open windows in the switcher');
     if(!switcher.contains(document.activeElement)||!document.activeElement.classList.contains('ws-item'))throw Error('Switcher did not focus a window entry');
     const beforeSel=switcher.querySelector('.ws-item.sel')?.dataset.app;
     switcher.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
     const afterSel=switcher.querySelector('.ws-item.sel')?.dataset.app;
     if(!beforeSel||!afterSel||beforeSel===afterSel)throw Error('Switcher Tab did not advance the highlight');
     switcher.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
     if(isOpen())throw Error('Switcher did not close on Escape');
     if(document.activeElement!==termInput)throw Error('Focus did not return to the terminal input on cancel');
     termInput.dispatchEvent(new KeyboardEvent('keydown',{key:backquote,code:'Backquote',altKey:true,bubbles:true,cancelable:true}));
     if(!isOpen())throw Error('Switcher did not reopen');
     const activeBefore=document.querySelector('.win.active')?.getAttribute('aria-label');
     switcher.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
     if(isOpen())throw Error('Switcher did not close on Enter');
     const activeAfter=document.querySelector('.win.active')?.getAttribute('aria-label');
     if(!activeAfter||activeAfter===activeBefore)throw Error('Switcher Enter did not activate a different window');
     return true;
   })()`);
   console.log('M44: real desktop window switcher open, cycle, cancel focus restoration and commit passed');
   await call('Page.reload');
   await until("document.getElementById('new-profile')?.dataset.ready==='true'&&document.getElementById('sound-volume').value==='55'&&document.getElementById('sound-muted').checked");
   console.log('M28.2: real offline shell sound tray controls and persisted preferences passed');
 }else{
 await call('Page.navigate',{url:'http://127.0.0.1:8765/tests/browser.html'});
 let result=null;
 for(let i=0;i<480;i++){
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
