import {installIntroTools} from './install-intro-tools.mjs';
// All authentication, networks and data in this fixture are virtual.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {COMMANDS,resolveCommand} from '../js/commands.js';
import {sessionLive,readSessionNode,canModifyNode,createSessionNode,downloadSessionFile} from '../js/file-access.js';
import {getNode,put,file} from '../js/fs.js';
import {fakeHash} from '../js/rng.js';
import {FIRST_NAMES,LAST_NAMES} from '../js/data.js';
import {generateSociety} from '../js/sim.js';
import {wirelessReception,wirelessThroughput} from '../js/living.js';
const g=Game.newGame('admincheck','m25.2-admin','Game-root-41');g.saveDisabled=true;
const sh=g.makeShell('m25.2-admin'),lines=[],ctx={g,sh,out:(t,c)=>lines.push({t,c}),wait:async()=>true};
const laptop=g.homeNet.machines[1],oldUser=sh.sess;
assert.equal(laptop.pw.root,'Game-root-41');assert.notEqual(laptop.pw[g.p.user],laptop.pw.root);
assert.equal(canModifyNode(g,oldUser,'/home'),false);assert.equal(readSessionNode(g,oldUser,'/root'),null);
await COMMANDS.su.run(ctx,['root','wrong']);assert.equal(sh.sess,oldUser);
await COMMANDS.su.run(ctx,['root','Game-root-41']);const root=sh.sess;
assert(root.local&&root.user==='root'&&!sh.remote&&sessionLive(g,root));
assert.equal(sh.prompt().sym,'#');assert(resolveCommand(g,root,'mail'));assert(resolveCommand(g,root,'rig'));
assert(canModifyNode(g,root,'/home'));assert(createSessionNode(g,root,'/root/admin-fixture.txt','f','local administration').ok);
COMMANDS.passwd.run(ctx,['wrong','Game-root-42']);assert.equal(laptop.pw.root,'Game-root-41');
COMMANDS.passwd.run(ctx,['Game-root-41','Game-root-42']);assert.equal(laptop.pw.root,'Game-root-42');
assert(getNode(laptop.fs,'/etc/passwd').c.includes('root:'+fakeHash('Game-root-42')));
assert.equal(g.crackSeconds(fakeHash('Game-root-42')).pw,'Game-root-42');
COMMANDS.exit.run(ctx,[]);assert.equal(sh.sess.user,g.p.user);assert.equal(sessionLive(g,root),false);
assert.equal(readSessionNode(g,root,'/root/admin-fixture.txt'),null);
await COMMANDS.su.run(ctx,['root','Game-root-41']);assert.equal(sh.sess.user,g.p.user);
await COMMANDS.su.run(ctx,['root','Game-root-42']);assert.equal(sh.sess.user,'root');COMMANDS.exit.run(ctx,[]);
assert(g.livingCoffee().ok);assert(g.livingGarage(g.garageListings()[0].id).ok);installIntroTools(g);
const neighbor=g.livingAccessPoints().filter(a=>a.security<=2).sort((a,b)=>b.baseSignal-a.baseSignal)[0];assert(neighbor);
const waitSignal=(id,predicate)=>{for(let i=0;i<300;i++){if(predicate(g.livingSignal(id)))return;g.clock.min+=10;}throw Error('No matching simulated reception interval');};
waitSignal(neighbor.id,n=>n>0);assert(g.linkStart(neighbor.id).ok);
const advanceLink=()=>{g.clock.min=g.s.living.linkLab.work.due;g.linkTick();};
advanceLink();assert(g.linkSelect(neighbor.id,'auto').err);
let q=g.linkStatus().report;assert(q.quality>0&&q.methods.length===4);
for(let attempts=0;attempts<5&&!g.linkKnown(neighbor.id);attempts++){
 q=g.linkStatus().report;
 if(q.quality<Math.max(68,q.resistance-14)){waitSignal(neighbor.id,n=>n>0);const quality=q.quality;assert(g.linkSelect(neighbor.id,'extend').ok);advanceLink();assert(g.linkStatus().report.quality>quality);}
 else {assert(g.linkSelect(neighbor.id,'deep').ok);advanceLink();}
}
assert(g.linkKnown(neighbor.id));waitSignal(neighbor.id,n=>n>0);assert(g.livingConnect(neighbor.id).ok);
const net=g.world.nets[neighbor.id],machine=net.machines.find(m=>!m.isRouter);
sh.connect(net,machine,'root','shell','fictional fixture');assert.equal(resolveCommand(g,sh.sess,'mail'),null);assert(resolveCommand(g,sh.sess,'passwd'));sh.disconnectAll();
g.livingGuest();
// Move this supported neighbor to the edge of the fixture's coverage list.
const ids=g.s.living.garageNeighborIds;ids.splice(ids.indexOf(neighbor.id),1);ids.push(neighbor.id);
assert.equal(g.livingBaseSignal(neighbor.id),1);waitSignal(neighbor.id,n=>n===1);assert(g.livingConnect(neighbor.id).ok);
assert(g.resourceNetworkCapacity()<2);assert(g.netMult()<.1);
sh.connect(net,machine,'root','file','fictional transfer fixture');const remote=sh.sess;
put(machine.fs,'/m252-transfer.txt',file('virtual sample','root',true),g.clock.min);
const epoch=g.connectionEpoch;const result=await downloadSessionFile(g,remote,'/m252-transfer.txt',async()=>{
 waitSignal(neighbor.id,n=>n===0);g.livingTick();return true;
});
assert(result.err);assert.equal(g.s.living.link,'wired');assert.equal(g.resourceNetworkCapacity(),.056);assert(!sessionLive(g,remote));assert(!sh.remote);assert(g.connectionEpoch!==epoch);
assert(g.linkKnown(neighbor.id));assert(!getNode(laptop.fs,'/home/'+g.p.user+'/Downloads/m252-transfer.txt'));
waitSignal(neighbor.id,n=>n>0);assert(g.livingConnect(neighbor.id).ok);assert(g.livingGuest().ok);
g.earn(10000,'Fictional fixture capital');
const studio=g.propertyListings().find(q=>q.kind==='studio');assert(g.livingRent(studio.kind,studio.id).ok);
const models={board:'board0',cpu:'cpu0',ram:'ram0DDR3',gpu:'gpu0',psu:'psu0',storage:'storage0',case:'case0'};
const selection=Object.fromEntries(Object.entries(models).map(([slot,model])=>[slot,g.rigAdd(model,9000).id]));
assert(g.rigAssemble(selection,'Desktop-game-99').ok);assert.equal(g.homeNet.machines[1].pw.root,'Desktop-game-99');
assert.equal(g.s.rig.inactive.laptop.pw.root,'Game-root-42');
const restored=new Game(JSON.parse(JSON.stringify(g.s)));assert.equal(restored.homeNet.machines[1].pw.root,'Desktop-game-99');assert(restored.rigUseLaptop().ok);assert.equal(restored.homeNet.machines[1].pw.root,'Game-root-42');
assert(FIRST_NAMES.length>=1000&&LAST_NAMES.length>=1000);
const s1=generateSociety('m252-names',{people:500,orgs:20}),s2=generateSociety('m252-names',{people:500,orgs:20});
const names=s=>s.order.map(id=>s.people[id].full),people=s1.order.map(id=>s1.people[id]);
assert.deepEqual(names(s1),names(s2));assert.equal(new Set(names(s1)).size,500);assert.equal(new Set(people.map(p=>p.login)).size,500);
assert(new Set(people.map(p=>p.first)).size>=450);
const counts=[0,0,0,0,0];for(let i=0;i<1000;i++)counts[wirelessReception('fixture','neighbor',1,i*10)]++;
assert(counts[0]>0&&counts[1]>0);assert(wirelessThroughput(1)<wirelessThroughput(2)&&wirelessThroughput(2)<wirelessThroughput(4));
console.log('M25.2 local credentials, session revocation, deterministic names, deliberate analysis, weak link transfer cancellation and reconnect passed');
