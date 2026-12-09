import {installIntroTools} from './install-intro-tools.mjs';
// All sessions and files are simulated.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {DAY} from '../js/clock.js';
import {COMMANDS,LOCAL_COMMANDS,resolveCommand,complete} from '../js/commands.js';
import {downloadSessionFile,localFileSession,canModifyNode} from '../js/file-access.js';
import {getNode} from '../js/fs.js';
const g=Game.newGame('playtest','m25.1-fresh');g.saveDisabled=true;
assert.equal(g.homeNet.machines[1].host,'old-laptop');
assert(g.livingCoffee().ok);assert(g.livingGarage(g.garageListings()[0].id).ok);installIntroTools(g);assert(g.undergroundJoin('playtest').ok);
const job=g.s.jobs.open.find(j=>j.type==='steal'&&j.currency==='fiat'&&g.jobDoable(j));assert(job);assert(g.contractBoardAction('accept',job.id).ok);
const sh=g.makeShell('m25.1'),local=sh.sess,net=g.world.nets[job.ip],machine=net.machines.find(m=>m.lan===job.lan);
for(const name of LOCAL_COMMANDS)assert(resolveCommand(g,local,name),name+' is local');
sh.connect(net,machine,'root','shell','test fixture');
const lines=[],ctx={g,sh,out:t=>lines.push(t),history:[]};
for(const name of LOCAL_COMMANDS){assert.equal(resolveCommand(g,sh.sess,name),null,name+' remote');COMMANDS[name].run(ctx,[]);assert(lines.at(-1).includes('own desktop only'));}
for(const name of ['ls','cd','cat','ssh','nmap','scan','explorer','software','service','run','programs','get','exit'])assert(resolveCommand(g,sh.sess,name),name+' remains available');
assert(!complete(g,sh,'ma').hits.includes('mail'));assert(!complete(g,sh,'ri').hits.includes('rig'));COMMANDS.help.run(ctx,[]);assert(!lines.some(x=>x.startsWith('  mail —')||x.startsWith('  rig —')));
const start=g.p.money,owed=g.s.benefactor.owed,done=g.s.jobs.done;
const downloaded=await downloadSessionFile(g,sh.sess,job.path,async()=>true);assert(downloaded.ok);
assert(getNode(local.m.fs,local.cwd+'/Downloads/'+job.path.split('/').at(-1)));
assert(!canModifyNode(g,localFileSession(g),'/home'));assert(canModifyNode(g,localFileSession(g),local.cwd+'/Downloads'));
g.checkJobs();assert(!g.s.jobs.active.includes(job));assert.equal(g.s.jobs.done,done+1);assert.equal(g.p.money,start+job.reward-Math.min(owed,job.reward));const paid=g.p.money;g.checkJobs();assert.equal(g.p.money,paid);
sh.disconnectAll();g.earn(10000,'Rental fixture capital');
const listing=g.propertyListings().find(q=>q.kind==='apartment'),cash=g.p.money,utility=g.utilityMoveCost(),owner=g.world.sim.people[listing.owner],landlord=g.acctBalance(owner.accChk);
assert(g.livingRent(listing.kind,listing.id).ok);assert.equal(g.p.money,cash-4*listing.daily-utility);assert.equal(g.acctBalance(owner.accChk),landlord+4*listing.daily);
assert.equal(g.s.living.paidUntil,(Math.floor(g.clock.min/DAY)+4)*DAY);
const saved=JSON.parse(JSON.stringify(g.s)),savedHome=saved.world.nets[g.homeNet.ip].machines[1];savedHome.host='grey-laptop';
const opt=getNode(savedHome.fs,'/opt');if(opt?.c?.prestigeos){opt.c.greyos=opt.c.prestigeos;delete opt.c.prestigeos;}
const loaded=new Game(saved);assert.equal(loaded.homeNet.machines[1].host,'old-laptop');assert(!getNode(loaded.homeNet.machines[1].fs,'/opt/greyos'));
assert(!loaded.s.jobs.active.some(j=>j.id===job.id));
// Switch between devices and verify both identities on reload.
const models={board:'board0',cpu:'cpu0',ram:'ram0DDR3',gpu:'gpu0',psu:'psu0',storage:'storage0',case:'case0'};
const selection=Object.fromEntries(Object.entries(models).map(([slot,model])=>[slot,loaded.rigAdd(model,9000).id]));
assert(loaded.rigAssemble(selection).ok);assert.equal(loaded.homeNet.machines[1].host,'playtest-desktop');assert.equal(loaded.s.rig.inactive.laptop.host,'old-laptop');
const desktopReload=new Game(JSON.parse(JSON.stringify(loaded.s)));assert.equal(desktopReload.homeNet.machines[1].host,'playtest-desktop');assert(desktopReload.rigUseLaptop().ok);assert.equal(desktopReload.homeNet.machines[1].host,'old-laptop');assert.equal(loaded.p.money,g.p.money);
console.log('M25.1 native: session isolation, download completion, single payout, prepaid rent and reload passed');
