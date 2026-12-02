// Focused M17 integration regressions. All state and traffic are fictional.
import { dir,file,put,getNode } from '../js/fs.js';
import { readSessionNode,writeSessionFile,createSessionNode,deleteSessionNode,copySessionNode,downloadSessionFile,uploadSessionFile,explorerError } from '../js/file-access.js';
import { trafficMethods } from '../js/traffic.js';
import { softwareMethods, npcAppWeight, selectNpcApp } from '../js/software.js';
import { npcActivityMethods } from '../js/npc-activity.js';
import { npcPlannerActivity } from '../js/npc-planner.js';
import { parseExecutable } from '../js/program-package.js';
import { financeSlot,financeInputs,runNpcFinance } from '../js/npc-finance-apps.js';
import { resourceMethods } from '../js/resources.js';

let count=0;
function check(ok,name){if(!ok)throw Error('M17: '+name);count++;}
const gateway={lan:'1',isRouter:true,fs:dir()};
const desktop={lan:'2',host:'desktop',active:true,fs:dir(),services:[]};
const server={lan:'3',host:'server',active:true,fs:dir(),services:[]};
const home={ip:'home',player:true,machines:[gateway,desktop,server]};
const machine={lan:'2',host:'office',role:'staff',personId:'p',active:false,
 users:['root','alice'],services:[{name:'http',ver:'1'}],fs:dir(),
 environment:{hardware:{cores:4,ram:8,condition:90,gpu:'Integrated'},packages:['GreyOS Desktop','Office Suite','Mail']}};
const net={ip:'town',name:'Example',sec:2,orgId:'org',machines:[{lan:'1',isRouter:true,fs:dir()},machine]};
const person={id:'p',login:'alice',role:'accountant',employer:'org',email:'alice@fictional',contacts:['q']};
const q={id:'q',login:'bob',email:'bob@fictional'};
const user={net,m:machine,user:'alice',kind:'shell'},readOnly={...user,kind:'file',user:'root'},root={...user,user:'root'};
const local={net:home,m:server,user:'root',kind:'shell'};
const shell={sessions:[user,readOnly,root,local]};
const sim={people:{p:person,q},orgs:{org:{id:'org',name:'Example',employees:['p','q'],domain:'example.fictional'}}};
let online=true,payment=true,spent=0;
const logs=[],audit=[];
const g={...resourceMethods,...trafficMethods,...softwareMethods,...npcActivityMethods,
 s:{seed:'m17-regression',busted:false,audit:{},living:{wiredTier:0},rig:{active:'laptop'},defense:{devices:{'3':{kind:'mini'}}},compute:{devices:{}}},
 p:{user:'player',items:[],money:2000,hw:{cpu:0,gpu:0,ram:0,net:0}},
 homeNet:home,world:{nets:{home,town:net},sim,domains:{'example.fictional':'town'}},
 clock:{min:600},shells:new Set([shell]),livingOnline:()=>online,livingWired:()=>true,livingWorkReady:()=>online,
 homeDevice(lan){return home.machines.find(m=>m.lan===lan);},spec(){return {mult:1};},rigFactor(){return 1;},computeBandwidth(){return 4;},
 netMult(){return 1;},hasItem(id){return this.p.items.includes(id);},spend(n){if(!payment)return null;spent+=n;this.p.money-=n;return {id:'tx'};},
 auditEvent(s,k,p){if(!s.local&&!s.net.player)audit.push({k,p});},log(m,t,minute){logs.push({m,t,minute});}};
g.initResources();g.initTraffic();
put(desktop.fs,'/home/player',dir('player',false));
const source=put(desktop.fs,'/home/player/note.txt',file('hello','player',false),500);
put(machine.fs,'/home/alice',dir('alice',false));
put(machine.fs,'/home/alice/Desktop',dir('alice',false));
const folder=put(machine.fs,'/home/alice/mixed',dir('alice',false));
put(machine.fs,'/home/alice/mixed/protected',file('keep','root',true));
check(!deleteSessionNode(g,user,'/home/alice/mixed',true).ok,'recursive delete protects descendants');
check(!copySessionNode(g,user,'/home/alice/mixed','/home/alice/renamed',true).ok,'move protects descendants');
check(getNode(machine.fs,'/home/alice/mixed')===folder,'denied operations atomic');
check(deleteSessionNode(g,root,'/home/alice/mixed',true).ok,'root recursive access');
const timed=async()=>true;
const upload=(s=user,progress=timed)=>uploadSessionFile(g,s,'/home/player/note.txt','/home/alice',progress);
check(!(await upload(readOnly)).ok,'root file access read-only');
check(!(await upload(user,async()=>{source.c='changed';return true;})).ok,'source race rejected');source.c='hello';
check(!(await upload(user,async()=>false)).ok,'cancelled upload');
check((await upload()).ok,'shell upload');
const remote=getNode(machine.fs,'/home/alice/note.txt');
check(remote.created===600&&remote.modified===600&&remote.o==='alice','upload metadata');
check(g.s.traffic.events.at(-1).bytes===5&&g.s.traffic.events.at(-1).direction==='out','upload accounting');
check(!writeSessionFile(g,readOnly,'/home/alice/note.txt',remote,'bad'),'read-only edit blocked');
check(!(await downloadSessionFile(g,readOnly,'/home/alice/note.txt',async()=>{remote.c='new';return true;})).ok,'download race');
check((await downloadSessionFile(g,readOnly,'/home/alice/note.txt',timed)).ok,'root file-only download');
check(getNode(desktop.fs,'/home/player/Downloads/note.txt').c==='new','download virtual content');
check(g.s.traffic.events.at(-1).direction==='in'&&g.s.traffic.events.at(-1).bytes===3,'download accounting');
shell.sessions=shell.sessions.filter(x=>x!==user);
check(!readSessionNode(g,user,'/home/alice/note.txt')&&!!explorerError(g,user),'revoked session');
check(!createSessionNode(g,user,'/home/alice/new','f').ok,'revoked mutation');
shell.sessions.push(user);
check(!!explorerError(g,{...user,m:net.machines[0]}),'unregistered session denied');
put(server.fs,'/shared',dir('root',true));online=false;
check((await uploadSessionFile(g,local,'/home/player/note.txt','/shared',timed)).ok,'owned LAN upload offline');
check((await downloadSessionFile(g,local,'/shared/note.txt',timed)).ok,'owned LAN download offline');
check(g.s.traffic.events.slice(-2).every(e=>e.direction==='local'),'local bytes not internet');
online=true;
check(g.trafficView()===null,'license gate');payment=false;
check(!g.buySoftware('netscope').ok&&spent===0,'failed ledger no license');payment=true;
check(g.buySoftware('netscope').ok&&spent===650,'purchase');
check(!g.buySoftware('netscope').ok&&spent===650,'no duplicate charge');
check(g.trafficView().sent===5&&g.trafficView().received===3,'internet totals exclude local');
check(g.resourceStartTask('one','Transfer','net'),'resource admission');
check(g.resourceStartTask('two','Transfer','net'),'second resource admission');
const snapshot=g.resourceSnapshot('2',false);
check(snapshot.net<=snapshot.netCapacity&&snapshot.netShare===.5,'shared network contention');
g.resourceEndTask('one');g.resourceEndTask('two');
check(g.resourceSnapshot('2',false).net===0,'allocation released');
g.trafficSample();g.trafficSample();check(g.s.traffic.samples.length===1,'sample deduplicated');
check(g.softwareInventory(net,machine).some(p=>p.name==='http service'&&p.active),'NPC service independent of user activity');
g.npcSaveDocument(net,machine,{active:true,app:'Office Suite'},600);
const doc=getNode(machine.fs,'/home/alice/Desktop/Work notes.txt');
check(doc?.c.includes('bob@fictional')&&doc.modified===600,'NPC document references and metadata');
check(logs.some(l=>l.t.includes('saved Work notes.txt')&&!l.t.includes('bob@fictional')&&l.minute===doc.modified),'distinct correlated log');
check(audit.every(e=>!e.p.endsWith('Work notes.txt')),'routine activity not player evidence');
g.npcNetworkRecord(net,'2','3','Service','GL-TEST',600,10);
const networkLog=getNode(net.machines[0].fs,'/var/network.log');
check(networkLog.c.includes('GL-TEST')&&networkLog.c.includes('10 B payload'),'gateway network record');
const saved=JSON.parse(JSON.stringify(g.s.traffic));g.s.traffic=saved;g.initTraffic();g.trafficSample();
check(g.s.traffic.samples.length===1&&g.trafficView().sent===5,'serialized traffic preserved');
machine.environment.packages.push('Work Planner');
const plannerSnap={active:true,app:'Work Planner'},plannerPath='/home/alice/Desktop/Work Planner.gex',reportPath='/home/alice/Desktop/Work Planner report.txt';
check(!npcPlannerActivity(g,net,machine,{...plannerSnap,active:false},600),'inactive NPC planner never executes');
check(npcPlannerActivity(g,net,machine,plannerSnap,600),'NPC planner executes trusted visual program');
const plannerFile=getNode(machine.fs,plannerPath),reportFile=getNode(machine.fs,reportPath);
check(plannerFile.x&&!plannerFile.p&&plannerFile.o==='alice'&&parseExecutable(plannerFile.c).ok,'NPC executable is private and valid player-readable package format');
check(reportFile.c.includes('Example')&&reportFile.c.includes('account paperwork')&&reportFile.modified===600,'NPC report reflects actual role and employer');
check(machine.environment.plannerRun.steps>0&&!npcPlannerActivity(g,net,machine,plannerSnap,660),'one completed planner run per resident device per day');
check(logs.some(x=>x.t.includes('prepared Work Planner report.txt')&&!x.t.includes('account paperwork')),'NPC planner activity log avoids duplicating report contents');
const originalPlanner=plannerFile.c;plannerFile.c='changed';check(!npcPlannerActivity(g,net,machine,plannerSnap,2040),'modified NPC executable never runs');plannerFile.c=originalPlanner;
reportFile.c='manual edit';check(!npcPlannerActivity(g,net,machine,plannerSnap,2040)&&reportFile.c==='manual edit','NPC report preserves manual edits');
check(npcAppWeight('Ledger Desk',person,true)>npcAppWeight('Ledger Desk',{role:'designer'},true),'accounting work prefers accounting software');
check(npcAppWeight('Developer Studio',{role:'engineer'},true)>npcAppWeight('Developer Studio',person,true),'technical work prefers development software');
check(npcAppWeight('Personal Planner',{goal:{kind:'save'}},false)>npcAppWeight('Personal Planner',{},false),'personal goals influence planner use');
check(selectNpcApp([],person,true,{next:()=>0})===null,'no app selected without eligible installed packages');
check(selectNpcApp([{name:'Mail'}],person,true,{next:()=>.99})==='Mail','selection respects installed choices');
machine.environment.packages.push('Business Summary');
const org=sim.orgs.org;org.accOp='org-account';
g.acct=id=>id==='org-account'?{owner:{type:'org',id:'org'},history:[{t:600,amt:500},{t:600,amt:-125}]}:null;
g.acctBalance=id=>id==='org-account'?2400:0;
const inputs=financeInputs(g,net,machine,'Business Summary');
check(inputs.amount0===2400&&inputs.amount1===2&&inputs.amount2===500&&inputs.amount3===125,'business report reads authoritative owned ledger');
const slot=Array.from({length:24},(_,h)=>h*60).find(min=>financeSlot(g.s.seed,net,machine,person,min)==='Business Summary');
check(Number.isFinite(slot),'weekday business report has deterministic slot');
g.clock.min=slot;
check(g.npcSnapshot(net,machine,slot).rows.some(x=>x.name==='Business Summary'&&x.kind==='scheduled'),'scheduled application appears in resource rows');
check(runNpcFinance(g,net,machine,'Business Summary',slot),'scheduled business report executes');
const businessReport=getNode(machine.fs,'/home/alice/Desktop/Business Summary report.txt');
check(businessReport.c.includes('Net recorded cash flow: 375')&&!businessReport.p,'private calculated business report');
check(!runNpcFinance(g,net,machine,'Business Summary',slot),'scheduled report deduplicated');
machine.powered=false;check(!financeSlot(g.s.seed,net,machine,person,slot),'powered off device skips scheduled activity');machine.powered=true;
org.accOp='foreign';check(financeInputs(g,net,machine,'Business Summary')===null,'foreign account rejected');
console.log(count+' M17/M18 integration checks passed.');
