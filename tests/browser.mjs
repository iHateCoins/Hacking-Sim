// Real browser, real Game, disposable save slot. Never touches existing profiles.
import { Game } from '../js/game.js';
import { makeApps, makeExplorer } from '../js/apps.js';
import { localFileSession } from '../js/file-access.js';
import { getNode, put, file } from '../js/fs.js';
import { Terminal,parse } from '../js/terminal.js';
import { TouchAssistant,GreyClipboard,touchEnabled,touchSuggestions,commandArgument } from '../js/touch-terminal.js';
import { COMMANDS } from '../js/commands.js';

const output=document.getElementById('results'),fixture=document.getElementById('fixture');
const lines=[];let key=null,g=null;
function check(condition,name){
 if(!condition)throw Error(name);
 lines.push('PASS: '+name);output.textContent=lines.join('\n');
}
function mount(app){
 const body=document.createElement('div');fixture.append(body);
 app.mount(body);app.onOpen?.();app.refresh?.();return body;
}
function button(body,label){
 const b=[...body.querySelectorAll('button')].find(b=>b.textContent===label);
 if(!b)throw Error('Missing button: '+label);
 return b;
}
try{
 g=Game.newGame('m17test','m17-browser');
 const existing=await Game.listSaves();
 key=Game.newSlotKey();g.saveKey=key;
 check(!existing.some(x=>x.key===key),'unique temporary save key');
 check(g.homeNet.machines.length===2,'new profile primary computer and router');
 check(g.s.jobs.open.length>0&&g.s.jobs.open.every(j=>g.jobDoable(j)),'starter contracts feasible');
 const local=localFileSession(g),path=local.cwd+'/M17 smoke.txt';
 put(local.m.fs,path,file('original',g.p.user,false),g.clock.min);
 let opened=null,openedExecutable=null;
 const os={get g(){return g;},wm:{setTitle(){}},shell(){return null;},refresh(){},openFile(p,s){opened={p,s};},openExecutable(p,s){openedExecutable={p,s};},openApp(){},openTerminal(){}};
 const apps=makeApps(os);
 const explorer=apps.find(a=>a.id==='files'),body=mount(explorer);
 check(body.textContent.includes('M17 smoke.txt'),'local Explorer lists actual file');
 const address=body.querySelector('[aria-label="Virtual folder path"]');
 address.value='/';button(body,'Go').click();
 check(explorer.path==='/','direct virtual folder navigation');
 button(body,'Back').click();check(explorer.path===local.cwd,'history back');
 button(body,'Forward').click();check(explorer.path==='/','history forward');
 button(body,'Home').click();
 const filter=body.querySelector('[aria-label="Filter current folder"]');
 filter.value='M17 smoke';filter.dispatchEvent(new Event('change'));
 check(body.textContent.includes('M17 smoke.txt')&&!body.textContent.includes('README.txt'),'filename filtering');
 const item=[...body.querySelectorAll('button')].find(b=>b.textContent.includes('M17 smoke.txt'));
 item.click();check(opened?.p===path&&opened.s.local,'file opens in pinned local context');
 const editor=apps.find(a=>a.id==='notepad');mount(editor);editor.load(path,local);
 editor.text.value='changed';editor.text.dispatchEvent(new Event('input'));editor.write();
 check(getNode(local.m.fs,path).c==='changed','Notepad save writes real virtual file');
 editor.text.value='stale';editor.text.dispatchEvent(new Event('input'));
 getNode(local.m.fs,path).c='another change';editor.write();
 check(getNode(local.m.fs,path).c==='another change','Notepad rejects conflicting edit');
 // Touch assistance tests use actual command metadata and real DOM events.
 let enabled=false,submitted=0,allowed=true,valid=true;
 const clip=new GreyClipboard();
 function touchFixture(){
   const wrap=document.createElement('div');wrap.innerHTML='<div class="screen"><div class="out"></div><span class="prompt"></span><input class="cmd"></div><nav class="keys"></nav>';fixture.append(wrap);
   const term=new Terminal({out:wrap.querySelector('.out'),input:wrap.querySelector('.cmd'),prompt:wrap.querySelector('.prompt'),screen:wrap.querySelector('.screen')});
   term.onSubmit=()=>submitted++;
   const assist=new TouchAssistant({wrap,term,clipboard:clip,enabled:()=>enabled,context:()=>touchSuggestions({local:true,kind:'shell'},true),allowed:()=>allowed,confirmReplace:()=>false});assist.refresh();return {term,assist,wrap};
 }
 const first=touchFixture(),second=touchFixture();
 check(touchEnabled('auto',true)&&!touchEnabled('auto',false)&&touchEnabled('on',false)&&!touchEnabled('off',true),'touch preference modes');
 const desktop=first.term.out('plain desktop output','',[{command:'ls',copy:'ls'}]);
 check(desktop.textContent==='plain desktop output'&&!desktop.querySelector('button')&&first.assist.bar.hidden,'desktop output unchanged');
 enabled=true;first.assist.refresh();second.assist.refresh();
 const localShell=g.makeShell('touch-fixture');
 const touchCtx={g,sh:localShell,res:p=>p==='.'?local.cwd:p,out:(t,c,a)=>first.term.out(t,c,a?.map(x=>({...x,valid:()=>valid})))};
 COMMANDS.ls.run(touchCtx,['-l']);
 const fileRow=[...first.term.outEl.children].find(x=>x.textContent.includes('M17 smoke.txt'));
 check(!!fileRow?.querySelector('button[title^="Prepare cat"]'),'real ls supplies file action');
 fileRow.querySelector('button[title^="Prepare cat"]').click();
 check(parse(first.term.input.value)[1]===path&&submitted===0,'touch prepares quoted path without executing');
 fileRow.querySelector('button[title^="Save "]').click();
 check(clip.items[0]?.value===path,'clipboard receives explicit selected value');
 second.assist.refresh();second.assist.controls.lastChild.click();
 second.term.input.value='cat ';second.term.input.setSelectionRange(4,4);
 second.assist.panel.querySelector('button[title="Insert"]').click();
 check(parse(second.term.input.value)[1]===path&&submitted===0,'shared clipboard inserts quoted argument without execution');
 first.term.input.value='draft';fileRow.querySelector('button[title^="Prepare cat"]').click();
 check(first.term.input.value==='draft','existing draft protected');
 first.term.input.value='';valid=false;fileRow.querySelector('button[title^="Prepare cat"]').click();
 check(first.term.input.value==='','stale output cannot prepare command');
 valid=true;allowed=false;first.assist.refresh();fileRow.querySelector('button[title^="Prepare cat"]').click();
 check(first.term.input.value===''&&first.assist.controls.children.length===1,'unavailable command blocked and omitted from suggestions');
 allowed=true;first.term.setBusy(true);fileRow.querySelector('button[title^="Prepare cat"]').click();
 check(first.term.input.value==='','busy terminal cannot prepare command');first.term.setBusy(false);
 const literal=first.term.out('fake output: scan example');check(!literal.querySelector('button'),'arbitrary output does not create actions');
 check(commandArgument('a "b" \'c\'')===null,'unrepresentable path not prepared');
 enabled=false;first.assist.refresh();check(first.assist.bar.hidden&&!first.wrap.classList.contains('touch-assisted'),'manual off restores plain terminal');
 g.dropShell(localShell);
 const remote=Object.values(g.world.nets).find(n=>!n.player&&n.machines.some(m=>!m.isRouter));
 const m=remote.machines.find(m=>!m.isRouter);
 const shell=g.makeShell('browser-test');
 shell.connect(remote,m,'root','file','fixture');
 const s=shell.sess,remoteApp=makeExplorer(os,'browser-remote',s),remoteBody=mount(remoteApp);
 check(remoteBody.textContent.includes('read-only')&&!remoteBody.textContent.includes('New file'),'remote file-only GUI restricted');
 shell.disconnect();remoteApp.refresh();
 check(remoteBody.textContent.includes('live filesystem session'),'remote GUI revoked');
 const studio=apps.find(a=>a.id==='developer'),studioBody=mount(studio);
 function finishStudio(){for(let i=0;i<500&&studio.running();i++)g.programs.tick(.25);studio.liveUpdate();}
 check(studioBody.textContent.includes('When program starts'),'visual studio opens');
 const add=studioBody.querySelector('[aria-label="Add instruction"]');add.value='display';add.dispatchEvent(new Event('change'));
 check(studio.program.body[0]?.kind==='display','touch-compatible instruction insertion');
 const display=studioBody.querySelector('[aria-label="Display value"]');display.value='Browser logic test';display.dispatchEvent(new Event('input'));
 button(studioBody,'Run test').click();finishStudio();check(studio.console.textContent.includes('Browser logic test'),'logic preview executes actual program');
 studio.projectName.value='Browser Visual';studio.projectName.dispatchEvent(new Event('input'));button(studioBody,'Save').click();
 const projectPath=local.cwd+'/Projects/Browser Visual.gvs';
 check(getNode(local.m.fs,projectPath)?.c.includes('Browser logic test'),'visual project saved in real virtual filesystem');
 button(studioBody,'New').click();studio.projects.value='Browser Visual.gvs';button(studioBody,'Open project').click();
 check(studio.program.body[0]?.value.value==='Browser logic test','project reopens in visual editor');
 const addIf=studioBody.querySelector('[aria-label="Add instruction"]');addIf.value='if';addIf.dispatchEvent(new Event('change'));
 button(studioBody,'+ Else if').click();button(studioBody,'+ Else').click();
 check(studio.program.body[1].branches.length===2&&Array.isArray(studio.program.body[1].otherwise),'visual conditional branch editing');
 // Exercise actual editor controls for the extended language, not just injected AST.
 button(studioBody,'+ Function').click();
 const fnName=studioBody.querySelector('[aria-label="Function name"]');fnName.value='say';fnName.dispatchEvent(new Event('input'));
 const fnBlock=studioBody.querySelector('.studio-function'),addReturn=fnBlock.querySelector('[aria-label="Add instruction"]');addReturn.value='return';addReturn.dispatchEvent(new Event('change'));
 const fnNow=studioBody.querySelector('.studio-function');
 const returnType=fnNow.querySelector('[aria-label="Return value type"]');returnType.value='string';returnType.dispatchEvent(new Event('change'));
 const ret=studioBody.querySelector('[aria-label="Return value"]');ret.value='function result';ret.dispatchEvent(new Event('input'));
 const mainAdd=[...studioBody.querySelector('.studio-editor').children[1].children].find(e=>e.getAttribute('aria-label')==='Add instruction');mainAdd.value='call';mainAdd.dispatchEvent(new Event('change'));
 const mainAgain=studioBody.querySelector('.studio-editor').children[1],displayAdd=[...mainAgain.children].find(e=>e.getAttribute('aria-label')==='Add instruction');displayAdd.value='display';displayAdd.dispatchEvent(new Event('change'));
 const lastDisplay=[...studioBody.querySelector('.studio-editor').children[1].children].filter(e=>e.classList.contains('studio-display')).at(-1);
 const dtype=lastDisplay.querySelector('[aria-label="Display value type"]');dtype.value='variable';dtype.dispatchEvent(new Event('change'));
 const vinput=[...studioBody.querySelectorAll('[aria-label="Display value variable"]')].at(-1);vinput.value='result';vinput.dispatchEvent(new Event('input'));
 button(studioBody,'Run test').click();finishStudio();check(studio.console.textContent.includes('function result')&&studio.console.textContent.startsWith('Finished'),'visual editor authors and runs reusable function');
 const rootAdd=[...studioBody.querySelector('.studio-editor').children[1].children].find(e=>e.getAttribute('aria-label')==='Add instruction');rootAdd.value='repeat';rootAdd.dispatchEvent(new Event('change'));
 check(!!studioBody.querySelector('.studio-repeat [aria-label="Repeat count"]'),'visual repeat instruction insertion');
 const sysAdd=[...studioBody.querySelector('.studio-editor').children[1].children].find(e=>e.getAttribute('aria-label')==='Add instruction');sysAdd.value='system';sysAdd.dispatchEvent(new Event('change'));
 const sysBlock=studioBody.querySelector('.studio-system'),sysSelect=sysBlock.querySelector('[aria-label="GreyOS instruction"]');sysSelect.value='resources';sysSelect.dispatchEvent(new Event('change'));
 button(studioBody,'Run test').click();finishStudio();
 check(studio.console.textContent.startsWith('Finished')&&studio.console.textContent.includes('"ramTotal":4'),'visual GreyOS instruction reads actual simulated resources');
 button(studioBody,'Run test').click();
 check(studio.running()&&g.programs.active===1,'studio schedules program rather than running synchronously');
 button(studioBody,'Pause').click();check(studio.job.status==='paused'&&g.resourceTasks.get(studio.job.id).kind==='idle','studio pause releases CPU only');
 button(studioBody,'Resume').click();check(studio.job.status==='running','studio resumes scheduled program');
 button(studioBody,'Stop').click();check(studio.job.status==='stopped'&&g.programs.active===0&&!g.resourceTasks.has(studio.job.id),'studio stop releases resources');
 button(studioBody,'+ Input').click();
 const launchInput=studioBody.querySelector('[aria-label="Launch value"]');launchInput.value='Mobile input';launchInput.dispatchEvent(new Event('input'));
 const firstBlock=studioBody.querySelector('[data-source="Program.1"]');
 firstBlock.querySelector('[aria-label="Toggle breakpoint"]').click();
 button(studioBody,'Run test').click();
 check(studio.job.status==='paused'&&studio.job.pauseReason==='Breakpoint'&&studio.console.textContent.includes('Mobile input'),'visual breakpoint and launch input');
 check(studioBody.querySelector('[data-source="Program.1"]').classList.contains('studio-current'),'debugger highlights next block');
 button(studioBody,'Step').click();for(let i=0;i<100&&studio.job.status==='running';i++)g.programs.tick(.25);studio.liveUpdate();
 check(studio.job.status==='paused'&&studio.job.path==='Program.2'&&studio.console.textContent.includes('Browser logic test'),'visual single step and live output');
 button(studioBody,'Stop').click();check(!studioBody.querySelector('[aria-label="Launch value"]').disabled,'editor unlocked after stop');
 button(studioBody,'Debug').click();check(studio.job.status==='paused','visual debug launch paused');button(studioBody,'Stop').click();
 const systemHelp=studioBody.querySelector('.studio-result-help');check(systemHelp.textContent.includes('ramTotal')&&systemHelp.textContent.includes('error'),'system instruction result fields shown');
 button(studioBody,'Build app').click();
 const executablePath=local.cwd+'/Applications/Browser Visual.gex';
 check(getNode(local.m.fs,executablePath)?.x===true,'Studio builds executable file');
 const manager=apps.find(a=>a.id==='programs'),managerBody=mount(manager);
 manager.files.value=executablePath;manager.files.dispatchEvent(new Event('change'));
 check(managerBody.textContent.includes('Browser Visual')&&!!managerBody.querySelector('[aria-label="Launch input1"]'),'Program Manager loads package and inputs');
 managerBody.querySelector('[aria-label="Launch input1"]').value='Standalone';
 button(managerBody,'Launch').click();const standalone=manager.selected;
 check(standalone.status==='running'&&g.programs.active===1,'packaged app runs outside Studio');
 for(let i=0;i<500&&g.programs.active;i++)g.programs.tick(.25);manager.liveUpdate();
 check(standalone.status==='finished'&&manager.console.textContent.includes('Browser logic test'),'standalone output visible');
 managerBody.querySelector('[aria-label="Schedule mode"]').value='repeat';
 managerBody.querySelector('[aria-label="Schedule interval"]').value='120';
 managerBody.querySelector('[aria-label="Schedule delay"]').value='120';
 button(managerBody,'Add schedule').click();
 check(g.programSchedules.rows.length===1&&g.programSchedules.rows[0].interval===120&&managerBody.textContent.includes('Scheduled tasks'),'Program Manager creates recurring schedule');
 button(managerBody,'Disable').click();check(!g.programSchedules.rows[0].enabled,'schedule disable control');
 const scheduleId=g.programSchedules.rows[0].id;
 const waitAdd=[...studioBody.querySelector('.studio-editor').children[1].children].find(e=>e.getAttribute('aria-label')==='Add instruction');waitAdd.value='wait';waitAdd.dispatchEvent(new Event('change'));
 check(!!studioBody.querySelector('[aria-label="Game minutes"]'),'visual editor authors wait instruction');
 const savedLibrary={format:'greyline.visual',version:1,body:[],functions:[{name:'importedValue',params:[],body:[{kind:'return',value:{kind:'literal',value:17}}]}]};
 put(local.m.fs,local.cwd+'/Projects/Shared.gvs',file(JSON.stringify(savedLibrary),g.p.user,false),g.clock.min);studio.refresh();
 studio.projects.value='Shared.gvs';button(studioBody,'Import functions').click();
 check(studio.program.functions.some(fn=>fn.name==='importedValue'),'Studio imports function from virtual source project');
 const tryAdd=[...studioBody.querySelector('.studio-editor').children[1].children].find(e=>e.getAttribute('aria-label')==='Add instruction');tryAdd.value='try';tryAdd.dispatchEvent(new Event('change'));
 const tryBlock=studioBody.querySelector('.studio-try');
 check(tryBlock.textContent.includes('ON ERROR')&&!!tryBlock.querySelector('[aria-label="Error variable"]'),'visual try/recovery editor');
 const originalConfirm=window.confirm;try{window.confirm=()=>true;button(studioBody,'Rebuild app').click();}finally{window.confirm=originalConfirm;}
 check(JSON.parse(getNode(local.m.fs,executablePath).c).revision===2&&studio.status.textContent.includes('revision 2'),'Studio explicit rebuild');
 explorer.navigate(local.cwd+'/Applications');
 const packageItem=[...body.querySelectorAll('button.item')].find(e=>e.textContent.includes('Browser Visual.gex'));packageItem.click();
 check(openedExecutable?.p===executablePath&&openedExecutable.s.local,'Explorer routes local executable to launcher');
 manager.openPath(executablePath);
 check(manager.form.textContent.includes('revision 2'),'launcher opens rebuilt package from path');
 const software=apps.find(a=>a.id==='software'),softwareBody=mount(software);
 check(softwareBody.textContent.includes('Resource Monitor'),'Software Center lists built-ins');
 const netscope=apps.find(a=>a.id==='netscope'),netBody=mount(netscope);
 check(netBody.textContent.includes('not installed'),'NetScope license gate');
 // Fixture-only state: test purchase/ledger without requiring the tutorial.
 g.s.living.housing='legacy';g.s.living.link='wired';
 g.earn(1000,'Browser regression fixture');
 const balance=g.p.money;check(g.buySoftware('netscope').ok&&g.p.money===balance-650,'actual ledger software purchase');
 g.trafficSample();netscope.refresh();
 check(netBody.textContent.includes('Shared internet'),'purchased NetScope renders');
 // Exercise real full clock and all registered subsystems.
 g.tick(1);g.timeScale=90;g.tick(1);g.timeScale=1;
 check(g.s.audit.activityMinute<=g.clock.min,'NPC activity advanced');
 check(await g.save(),'IndexedDB save succeeds');
 const loaded=await Game.load(key);
 check(loaded?.hasItem('netscope')&&getNode(loaded.homeNet.machines[1].fs,path).c==='another change','IndexedDB round trip retains files and license');
 check(loaded.s.traffic.samples.length>0&&loaded.s.v===4,'traffic and save version retained');
 check(getNode(loaded.homeNet.machines[1].fs,projectPath)?.c.includes('Browser logic test'),'visual project persists in v4 save');
 check(getNode(loaded.homeNet.machines[1].fs,executablePath)?.x===true&&loaded.programs.active===0,'package persists but running processes do not');
 check(loaded.programSchedules.rows.some(r=>r.id===scheduleId&&!r.enabled),'schedule persists through IndexedDB save');
 // Simulate a v4 profile from before M17's additive fields.
 const legacy=JSON.parse(JSON.stringify(loaded.s));delete legacy.audit;delete legacy.traffic;
 for(const n of Object.values(legacy.world.nets))if(!n.player)for(const d of n.machines)delete d.environment;
 const migrated=new Game(legacy);
 check(migrated.hasItem('netscope')&&!!migrated.s.traffic&&!!migrated.s.audit,'legacy v4 migration retains entitlements');
 check(getNode(migrated.homeNet.machines[1].fs,path).c==='another change','legacy migration retains content');
 await g.saveQueue;
 check(await Game.wipe(key),'temporary profile removed');key=null;
 const remaining=await Game.listSaves();
 check(existing.every(x=>remaining.some(y=>y.key===x.key)),'existing profile keys untouched');
 document.body.dataset.result='pass';document.title='PASS: Greyline browser regression';
 lines.push('ALL '+lines.length+' BROWSER CHECKS PASSED');
}catch(e){
 lines.push('FAIL: '+(e?.stack||e));document.body.dataset.result='fail';document.title='FAIL: Greyline browser regression';
}finally{
 if(key){try{await g?.saveQueue;await Game.wipe(key);}catch{}}
 output.textContent=lines.join('\n');
}
