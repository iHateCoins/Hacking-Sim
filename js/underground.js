// Fictional, in-memory NPC hacker community. No real networking.
// Player-directed operations use the staged defensive subsystem.
import { RNG } from './rng.js';
import * as D from './data.js';
import { DAY } from './clock.js';
import {recordIncidentObservation} from './investigations.js';
import {serviceOperational} from './software-state.js';
import {planRivalObjective,refreshRivalObjective,finishRivalObjective,rivalCandidateWeight} from './rival-objectives.js';

export const UNDERGROUND = {
  host: '198.51.100.73', legacyHost: 'accomplice.hidden', population: 6, tiers: [0,0,1,1,2,3],
  graceDays: 7, playerCooldown: [3,7], actorCooldown: [7,21],
  maxPlayerOperations: 1, playerAttacks: true,
  forumCap: 60, operationCap: 40, competitionDays: 7, jobAgeDays: 3,
  activity: [['research',25],['contracts',20],['trade',15],['forum',15],['upgrade',10],['recon',10],['operation',5]],
  researchPerTier: [36,85,200], upgradeCost: [1800,6200,22000], minUpgradeReserve: 1500,
  intelCap: 24, ownedIntelCap: 40, intelExpiry: 30
};
const ALIASES = ['moth','cinder','relay','silica','vesper','rook','sable','hush','drift','oxide','quill','ghostwire'];
const SPECIALTIES = ['research','contracts','trade','research','contracts','recon'];
const clamp = (n,lo,hi)=>Math.max(lo,Math.min(hi,n));
// Alias-only familiarity: never infer a Accomplice identity from civilian contacts.
export function relayRelationship(a,b){
 const toward=clamp(Number(a?.contacts?.[b?.alias])||0,-20,20);
 const back=clamp(Number(b?.contacts?.[a?.alias])||0,-20,20);
 return toward<=-3||back<=-3?'strained':toward>=6&&back>=6?'cooperative':'ordinary';
}
export function relayTradeWeight(a,b){
 const state=relayRelationship(a,b);
 return state==='cooperative'?1.5:state==='strained'?.5:1;
}
export function targetPreference(attacker, target) {
  // Capability is not vulnerability. A slightly stronger mark is appealing;
  // a vastly stronger one is too risky, while punching down pays poorly.
  const gap = target - attacker;
  if (gap >= 4) return 0.35;
  if (gap >= 1.25) return 0.90;
  if (gap >= -1.25) return 0.75;
  if (gap >= -4) return 0.25;
  return 0.05;
}
const activity = (r) => {
  let x=r.next()*100;
  for(const [name,w] of UNDERGROUND.activity){x-=w;if(x<0)return name;}
  return 'forum';
};
const CATALOG = [{id:'scanpro',price:90},{id:'logwipe',price:120},{id:'proxy',price:250}];
export const undergroundMethods = {
  initUnderground() {
    if(this.s.underground) {
      const u=this.s.underground;
      if(!u.intel)u.intel=[];
      if(!u.player.intel)u.player.intel=[];
      this.initMentor();
      return;
    }
    const day=Math.floor(this.s.clock.min/DAY),r=new RNG('underground:'+this.s.seed);
    const sim=this.world.sim;
    // Select existing adults, favoring technical inclination but keep distinct
    // personalities. Their real ledger accounts and wallets remain authoritative.
    const people=r.shuffle(sim.order.map(id=>sim.people[id]).filter(p=>p.age>=20 && p.age<=67));
    people.sort((a,b)=>((b.persona?.risk||0)+(b.persona?.ambition||0)+(sim.orgs[b.employer]?.kind==='tech'?0.4:0))-((a.persona?.risk||0)+(a.persona?.ambition||0)+(sim.orgs[a.employer]?.kind==='tech'?0.4:0)));
    const u=this.s.underground={actors:{},posts:[],operations:[],seq:1,lastDay:day,createdDay:day,lastCompetition:day,seenJobs:{},intel:[],player:{invited:false,joined:false,alias:'',rep:0,lastPostDay:-1,lastTargetDay:null,intel:[]}};
    const aliases=r.shuffle(ALIASES);
    for(let i=0;i<Math.min(UNDERGROUND.population,people.length);i++){
      const p=people[i],tier=UNDERGROUND.tiers[i],id='hacker'+(i+1);
      const w=this.wallet(p.cryptoWallet);
      if(!w || w.owner.type!=='person' || w.owner.id!==p.id) p.cryptoWallet=this._newWallet({type:'software',owner:{type:'person',id:p.id},label:'Personal wallet'},r).id;
      u.actors[id]={id,personId:p.id,alias:aliases[i],tier,hardware:tier,software:CATALOG.slice(0,tier).map(x=>x.id),research:0,
        risk:clamp(p.persona?.risk??0.5,0,1),ambition:p.persona?.ambition??0.5,patience:r.next(),aggression:r.next()*0.65,
        specialty:SPECIALTIES[i],reputation:tier*12+5,contracts:0,attempts:0,successes:0,lastOperationDay:day-r.int(0,7),nextOperationDay:day+r.int(2,7),lastActivity:'forum',contacts:{},earnings:0};
      this.undergroundPost(aliases[i],'Introductions',tier===0?'Getting set up. Looking for small contracts.':tier===3?'Selective work only. No interest in low-value targets.':'Available for research and selected contracts.');
    }
    this.initMentor();
  },
  // Pin the initial elite; later rival upgrades never change the sender.
  initMentor(){
    const u=this.s.underground;
    if(u.mentor)return;
    const h=u.actors['hacker'+(UNDERGROUND.tiers.indexOf(3)+1)];
    if(h)u.mentor={actorId:h.id,advice:false,invitation:false,stage:0,revealed:false};
  },
  mentorActor(){return this.s.underground.actors[this.s.underground.mentor?.actorId]||null;},
  mentorMail(subject,body,attachments=[]){
    const h=this.mentorActor();if(!h)return;
    this.mail(this.s.underground.mentor.revealed?h.alias:'Unknown',subject,body,attachments);
  },
  mentorTick(){
    const u=this.s.underground,m=u.mentor;
    if(!m||!this.s.living?.firstConnected||!this.livingOnline()||!u.player.joined||this.s.busted)return;
    // Optional correspondence: only public membership and completed board work.
    // No personal finances, hidden observations, targets, or mentor identity.
    // Existing advice and signal invitation retain their original conditions.
    const day=Math.floor(this.s.clock.min/DAY);
    if(this.s.living.m25Start&&this.s.onboarding?.mode!=='off'&&!m.revealed&&this.s.jobs.done<3){
      const notes=m.guidance??={welcome:false,firstWork:false,lastDay:null};
      if(notes.lastDay!==day){
        if(!notes.welcome){
          notes.welcome=true;notes.lastDay=day;
          this.mentorMail('Finding your footing','Saw your introduction on Accomplice. Take a look at the beginner work and read the terms before accepting anything. POS Wiki has a contracts section at help.pos.local/contracts, even without a connection. No need to rush.');
        }else if(!notes.firstWork&&this.s.jobs.done>=1&&this.s.jobs.done<3){
          notes.firstWork=true;notes.lastDay=day;
          this.mentorMail('One job at a time','Word travels on the board. A completed commission is a start, not a career. Think about what you want to specialize in, and keep some reserve for your next move. The local wiki has a hardware and infrastructure section.');
        }
      }
    }
    if(!m.advice&&this.s.jobs.done>=3){
      m.advice=true;
      this.mentorMail('A little advice','Good work. Save for independent equipment and a reliable connection. Research is worth your time, too. There are things a normal commission will never teach you. — Your anonymous contact');
    }
    if(!m.invitation&&this.s.jobs.done>=6&&this.s.rig?.active==='desktop'&&this.livingWired()&&(this.s.compute?.totals?.discoveries||0)>=1){
      m.invitation=true;
      this.mentorMail('A signal worth following','You have the equipment and experience for a different sort of problem. There is a sealed communications exercise at '+UNDERGROUND.host+'/signal. Compare the relay receipts, then verify the identity seal. No contract, no payment, no obligation.');
    }
  },
  mentorAccess(){
    const u=this.s.underground,m=u.mentor;
    return !!(!this.s.busted&&this.livingOnline()&&u.player.joined&&m?.invitation&&(m.revealed||(this.s.rig?.active==='desktop'&&this.livingWired())));
  },
  // Invented local signal receipts and identity seals, not real tracing.
  mentorPuzzle(){
    const h=this.mentorActor();if(!h)return null;
    const rng=new RNG('mentor-signal:'+this.s.seed+':'+h.id);
    const used=new Set(),unique=()=>{let v;do{v=rng.hex(6).toUpperCase();}while(used.has(v));used.add(v);return v;};
    const actors=Object.values(this.s.underground.actors).sort((a,b)=>a.id.localeCompare(b.id));
    const routes=rng.shuffle(actors.map(a=>({actorId:a.id,alias:a.alias,seal:unique()})));
    const route=routes.find(a=>a.actorId===h.id);
    const slips=rng.shuffle([0,1,2].map(i=>({order:i+1,fragment:route.seal.slice(i*2,i*2+2)})));
    const people=this.world.sim.people;if(!people[h.personId])return null;
    const others=rng.shuffle(this.world.sim.order.filter(id=>id!==h.personId&&people[id])).slice(0,5);
    const records=rng.shuffle([h.personId,...others].map(id=>({id,name:people[id].full,seal:unique()})));
    const identity=records.find(a=>a.id===h.personId),v=identity.seal;
    const encoded=v[0]+v[3]+v[1]+v[4]+v[2]+v[5];
    return {slips,routes,route,records,identity,encoded};
  },
  mentorSubmit(stage,answer){
    const m=this.s.underground.mentor,h=this.mentorActor();
    if(!this.mentorAccess()||!h)return {err:'The signal exercise requires your wired desktop and an invitation.'};
    if(m.revealed)return {ok:true,message:'Identity already verified.'};
    if(Number(stage)!==m.stage)return {err:'Complete the current exercise first.'};
    const q=this.mentorPuzzle();if(!q)return {err:'Signal record unavailable.'};
    const value=String(answer||'').trim();
    if(m.stage===0){
      if(value!==q.route.alias)return {err:'The receipt sequence does not match that route. Compare the fragments again.'};
      m.stage=1;return {ok:true,message:'Accomplice alias correlated. A sealed resident record is now available.'};
    }
    if(m.stage!==1||value.toUpperCase()!==q.identity.seal)return {err:'Identity seal does not match. Reconstruct the six symbols in the stated order.'};
    m.stage=2;m.revealed=true;
    const person=this.world.sim.people[h.personId];
    this.mentorMail('You found me','Yes. '+person.full+' is my name. '+h.alias+' is my Accomplice handle. I was the one who sent your first invitation. Keep what you learned between us.');
    this.recordEvent('mentor',0,'Verified the identity of the anonymous mentor.');
    return {ok:true,message:'Identity verified. Read your private mail.'};
  },
  hackerCapability(h){return 1+h.tier*2+h.hardware*0.4+h.software.length*0.4;},
  hackerResearchGoal(h){return UNDERGROUND.researchPerTier[h.tier]??UNDERGROUND.researchPerTier[2];},
  playerCapability(){return 1+Object.values(this.p.hw).reduce((a,b)=>a+b,0)*0.35+this.p.items.length*0.65+Math.min(2,this.s.jobs.done*0.12);},
  undergroundPost(alias,topic,body){
    const u=this.s.underground;
    u.posts.unshift({id:u.seq++,alias,topic,body,day:Math.floor(this.s.clock.min/DAY)});
    if(u.posts.length>UNDERGROUND.forumCap)u.posts.length=UNDERGROUND.forumCap;
  },
  undergroundInvite(){
    const p=this.s.underground.player;
    if(this.s.living?.housing==='legacy'&&!p.invited && this.s.jobs.done>=1){p.invited=true;this.s.living.mentor=this.mentorActor()?.id||null;this.mentorMail('A quieter corner of the net','You have earned a little trust. Open '+UNDERGROUND.host+' in the Browser. Choose an alias and keep your real identity private.');}
  },
  undergroundJoin(alias){
    const u=this.s.underground,p=u.player;
    if(!p.invited)return {err:'An invitation is required.'};
    if(p.joined)return {err:'Alias already registered.'};
    alias=String(alias||'').trim().toLowerCase();
    if(!/^[a-z][a-z0-9_]{1,15}$/.test(alias)||Object.values(u.actors).some(h=>h.alias===alias)||alias==='nyx')return {err:'Choose a unique alias, 2–16 characters.'};
    p.alias=alias;p.joined=true;this.undergroundPost(alias,'Introductions','New member joined Accomplice.');return {ok:true};
  },
  undergroundPlayerPost(topic,body){
    const u=this.s.underground,p=u.player,day=Math.floor(this.s.clock.min/DAY);
    if(!p.joined)return {err:'Join first.'};
    if(p.lastPostDay===day)return {err:'One post per game day.'};
    topic=String(topic||'').trim().slice(0,60);body=String(body||'').trim().slice(0,300);
    if(!topic||!body)return {err:'Enter a topic and message.'};
    p.lastPostDay=day;this.undergroundPost(p.alias,topic,body);return {ok:true};
  },
  undergroundListings(){
    const u=this.s.underground;
    return CATALOG.flatMap(item=>{
      const sellers=Object.values(u.actors).filter(h=>h.software.includes(item.id));
      const seller=sellers.sort((a,b)=>b.reputation-a.reputation||a.id.localeCompare(b.id))[0];
      return seller?[{...item,seller:seller.id,alias:seller.alias,name:D.SHOP_ITEMS.find(x=>x.id===item.id)?.name||item.id}]:[];
    });
  },
  undergroundPurchase(id,walletId){
    const u=this.s.underground,p=u.player;
    if(!p.joined)return {err:'Join first.'};
    const listing=this.undergroundListings().find(x=>x.id===id);
    if(!listing||this.hasItem(id))return {err:'Unavailable or already owned.'};
    const seller=u.actors[listing.seller],person=this.world.sim.people[seller.personId],to=this.wallet(person.cryptoWallet),from=this.wallet(walletId);
    if(!from||from.owner.type!=='player'||from.type==='cold')return {err:'Choose an owned online wallet.'};
    const amount=this._nits(listing.price);
    if(!to||to.owner.type!=='person'||to.owner.id!==person.id||!Number.isSafeInteger(amount)||!Number.isSafeInteger(from.balance)||!Number.isSafeInteger(to.balance+amount)||from.balance<amount)return {err:'Insufficient funds or unavailable seller.'};
    // A specific merchant purchase, not a general fee-free transfer.
    this._debit(from,amount,'Accomplice software: '+listing.name,to.addr);
    this._credit(to,amount,'Accomplice software: '+listing.name,from.addr,from.prov);
    this.p.items.push(id);seller.reputation=Math.min(100,seller.reputation+1);
    seller.contacts[p.alias]=Math.min(20,(seller.contacts[p.alias]||0)+1);
    p.rep=Math.min(100,p.rep+1);
    return {ok:true};
  },
  undergroundRecordIntel(h,t,day){
    const u=this.s.underground,net=t.net;
    if(net.player || !Object.keys(net.fwd||{}).length)return;
    if(u.intel.some(x=>x.target===net.ip&&day-x.day<5))return;
    const org=net.orgId&&this.world.sim.orgs[net.orgId];
    const ports=Object.entries(net.fwd).filter(([port,lan])=>{
      const m=net.machines.find(x=>x.lan===lan),svc=m?.services.find(s=>s.port===Number(port));
      return m&&this.devicePowered(net,m)&&svc&&serviceOperational(m,svc);
    }).length;
    const report={id:'intel'+u.seq++,seller:h.id,target:net.ip,name:net.name,day,minute:this.clock.min,security:net.sec,ports,observationFormat:1,
      note:org?'Organization network. Observed '+org.kind+' activity.':'Residential network. Observation only.',
      price:3+net.sec*2};
    u.intel.unshift(report);if(u.intel.length>UNDERGROUND.intelCap)u.intel.length=UNDERGROUND.intelCap;
  },
  undergroundIntelListings(){
    const u=this.s.underground,day=Math.floor(this.s.clock.min/DAY);
    return u.intel.filter(x=>day-x.day<=UNDERGROUND.intelExpiry&&this.world.nets[x.target]&&!u.player.intel.some(y=>y.id===x.id));
  },
  undergroundBuyIntel(id,walletId){
    const u=this.s.underground,p=u.player;
    if(!p.joined)return {err:'Join first.'};
    const listing=this.undergroundIntelListings().find(x=>x.id===id);
    if(!listing)return {err:'Report no longer available.'};
    const seller=u.actors[listing.seller],person=seller&&this.world.sim.people[seller.personId],to=person&&this.wallet(person.cryptoWallet),from=this.wallet(walletId);
    if(!from||from.owner.type!=='player'||from.type==='cold')return {err:'Choose an owned online wallet.'};
    const amt=this._nits(listing.price);
    if(!to||to.owner.type!=='person'||to.owner.id!==person.id||!Number.isSafeInteger(from.balance)||!Number.isSafeInteger(to.balance+amt)||from.balance<amt)return {err:'Insufficient funds or unavailable seller.'};
    this._debit(from,amt,'Accomplice intelligence',to.addr);this._credit(to,amt,'Accomplice intelligence',from.addr,from.prov);
    p.intel.unshift({...listing,alias:seller.alias,purchasedMinute:this.clock.min});if(p.intel.length>UNDERGROUND.ownedIntelCap)p.intel.length=UNDERGROUND.ownedIntelCap;
    seller.contacts[p.alias]=Math.min(20,(seller.contacts[p.alias]||0)+1);p.rep=Math.min(100,p.rep+1);
    return {ok:true};
  },
  // Privately compare two dated fictional observations, never disclose seller identity.
  undergroundIntelObservations(id){
    const p=this.s.underground.player,owned=p.intel.find(x=>x.id===id);
    if(!p.joined||!owned||owned.review||owned.observationFormat!==1)return [];
    return (this.s.programObservations?.reports||[]).filter(r=>r.kind==='services'&&r.publicTarget===owned.target&&r.minute>owned.minute&&r.minute>=owned.purchasedMinute&&r.minute<=this.clock.min&&this.clock.min-r.minute<=7*DAY)
      .map(r=>({id:r.id,minute:r.minute,total:r.total}));
  },
  undergroundReviewIntel(id,observationId,conclusion,walletId){
    const u=this.s.underground,p=u.player,owned=p.intel.find(x=>x.id===id);
    if(this.s.busted||!p.joined||!this.livingOnline()||!owned||owned.review)return {err:'No eligible purchased report.'};
    if(!Number.isSafeInteger(observationId))return {err:'Choose a later recorded observation.'};
    const current=this.undergroundIntelObservations(id).find(r=>r.id===observationId);
    if(!current)return {err:'Choose a recent observation of the same network, made after purchase.'};
    if(!['changed','unchanged'].includes(conclusion)||(current.total===owned.ports)!==(conclusion==='unchanged'))return {err:'The comparison does not support that conclusion.'};
    const seller=u.actors[owned.seller];
    if(!seller)return {err:'Seller unavailable.'};
    // A comparison is worth standing, and a changed count may qualify for a
    // small seller-funded rebate. The historical observation was not necessarily false.
    let rebate=0;
    if(conclusion==='changed'){
      const person=this.world.sim.people[seller.personId],from=person&&this.wallet(person.cryptoWallet),to=this.wallet(walletId),amount=this._nits(Math.floor(owned.price/2));
      if(!to||to.owner.type!=='player'||to.type==='cold')return {err:'Choose an owned online wallet.'};
      if(from?.owner.type==='person'&&from.owner.id===person.id&&Number.isSafeInteger(amount)&&amount>0&&Number.isSafeInteger(from.balance)&&from.balance>=amount&&Number.isSafeInteger(to.balance+amount)){
        this._debit(from,amount,'Intelligence review rebate',to.addr);this._credit(to,amount,'Intelligence review rebate',from.addr,from.prov);rebate=amount;
      }
    }
    owned.review={minute:this.clock.min,observationId,conclusion,observedCount:current.total,rebate};
    p.rep=Math.min(100,p.rep+1);seller.contacts[p.alias]=Math.min(20,(seller.contacts[p.alias]||0)+1);
    this.recordEvent('intel-review',0,'A purchased Accomplice observation was privately reviewed.',false);
    return {ok:true,message:conclusion==='changed'?'Later observation differs; the historical report may be outdated.'+(rebate?' Seller paid a '+this.fmtNul(rebate)+' HUSH rebate.':' No funded rebate available.'):'The recorded service counts agree. This does not prove the whole network is unchanged.'};
  },
  undergroundCompete(h,day,r){
    const u=this.s.underground;
    if(day-u.lastCompetition<UNDERGROUND.competitionDays||this.normalOpenCount()<4)return false;
    // Advanced investigations may be claimed only after five game days.
    // Never compete for an accepted job, private referral or authorized audit.
    const choices=this.s.jobs.open.filter(j=>!j.sponsor&&day-(u.seenJobs[j.id]??day)>=(j.type==='operation'?5:UNDERGROUND.jobAgeDays)&&((j.source==='personal'&&['creds','steal'].includes(j.type))||(j.type==='operation'&&h.tier>=1&&this.s.clock.min<j.expires))&&j.clientId!==h.personId&&j.targetId!==h.personId&&j.sec<=h.tier+1&&this.jobDoable(j));
    if(!choices.length)return false;
    const j=r.pick(choices),p=this.world.sim.people[h.personId];
    if(!p?.accChk)return false;
    if(j.currency==='crypto'){
      const w=this.wallet(p.cryptoWallet),esc=this.wallet(this.s.crypto.escrow),amt=j.escrowNul||0;
      if(!w||!esc||amt!==j.rewardNul||esc.balance<amt)return false;
      this._debit(esc,amt,'Accomplice commission',w.addr);this._credit(w,amt,'Contract: '+j.title,'escrow','unverified');j.escrowNul=0;
    }else{
      const amt=j.escrow||0,rest=j.reward-amt;
      if(amt>0)this.tx(this.s.fin.escrow,p.accChk,amt,'Contract: '+j.title);
      if(rest>0)this.tx(this.s.fin.extWorld,p.accChk,rest,'Contract: '+j.title);
      j.escrow=0;
    }
    this.s.jobs.open=this.s.jobs.open.filter(x=>x!==j);this.operationHistory(j,'claimed by rival');u.lastCompetition=day;h.contracts++;h.reputation=Math.min(100,h.reputation+2);
    this.undergroundPost(h.alias,'Contracts','Completed an available private commission.');
    this.recordEvent('contract',0,'An independent contractor completed an open commission.');
    while(this.normalOpenCount()<4){if(!this.genJob())break;}
    return true;
  },
  undergroundTarget(h,r,includePlayer=false,day=Math.floor(this.s.clock.min/DAY)){
    const u=this.s.underground,sim=this.world.sim;
    const targets=[];
    for(const other of Object.values(u.actors)){
      if(other.id===h.id)continue;
      const p=sim.people[other.personId];if(!p)continue;
      const net=Object.values(this.world.nets).find(n=>!n.player&&n.machines.some(m=>m.personId===p.id)&&n.type==='home');
      if(!net)continue;
      targets.push({net,alias:other.alias,score:targetPreference(this.hackerCapability(h),this.hackerCapability(other))*(0.5+Math.min(1,(p.balance||0)/15000))*this.factionNpcWeight(h,other)});
    }
    for(const org of Object.values(sim.orgs)){
      const net=Object.values(this.world.nets).find(n=>n.orgId===org.id&&!n.player);
      if(!net)continue;
      targets.push({net,alias:null,score:targetPreference(this.hackerCapability(h),1+net.sec*1.6)*(0.5+Math.min(1,Math.max(0,org.cash||0)/60000))});
    }
    const viable=targets.filter(t=>t.score>=0.15&&t.net.sec<=h.tier+2).map(t=>({...t,score:t.score*(1-(1-h.risk)*0.09*t.net.sec)*rivalCandidateWeight(this,h,t.net,day)}));
    const playerScore=includePlayer?this.defenseTargetScore(h,day):0;
    if(playerScore>0)viable.push({net:this.homeNet,alias:u.player.alias||null,score:playerScore*Math.min(1,rivalCandidateWeight(this,h,this.homeNet,day))});
    let x=r.next()*viable.reduce((s,t)=>s+t.score,0);
    for(const t of viable){x-=t.score;if(x<=0)return t;}
    return null;
  },
  undergroundOperation(h,day,r){
    const u=this.s.underground;if(day<h.nextOperationDay||refreshRivalObjective(this,h,day)?.stage==='active')return;
    const t=this.undergroundTarget(h,r,true,day);if(!t)return;
    if(t.net.player){this.defenseStartOperation(h,day,r);return;}
    planRivalObjective(this,h,t,day,'active');
    h.nextOperationDay=day+r.int(...UNDERGROUND.actorCooldown);h.lastOperationDay=day;h.attempts++;
    // Abstract fictional probes: defensive security and an actually feasible
    // simulated service constrain outcomes. No player asset mutations.
    const machines=t.net.machines.filter(m=>!m.isRouter&&this.feasible(t.net,m));
    const m=machines.length?r.pick(machines):null;
    const success=!!m&&r.chance(clamp(0.30+(h.tier+1-t.net.sec)*0.12,0.05,0.65));
    if(success){h.successes++;h.reputation=Math.min(100,h.reputation+1);this.undergroundRecordIntel(h,t,day);}
    const noticed=!!m&&r.chance(0.35+t.net.sec*0.1);
    const observation=this.npcIncidentAudit?.(t.net,m,success,noticed,h);
    if(noticed){
      const event=this.recordEvent('incident',1,'Suspicious network activity reported at '+t.net.name+'.',true,t.net.orgId?{org:t.net.orgId}:null);
      const retained=recordIncidentObservation(this,event,t.net,m,observation);
      this.scheduleAdmin(t.net,m,retained?event.id:null);
    }
    u.operations.unshift({day,actor:h.id,target:t.net.ip,targetAlias:t.alias,success,noticed});
    if(u.operations.length>UNDERGROUND.operationCap)u.operations.length=UNDERGROUND.operationCap;
    finishRivalObjective(h,day,success?'completed':m?'unsuccessful':'unavailable');
    if(t.alias){const other=Object.values(u.actors).find(a=>a.alias===t.alias);if(other&&noticed){other.contacts[h.alias]=Math.max(-20,(other.contacts[h.alias]||0)-1);this.factionNpcDispute(h,other);}}
  },
  undergroundStep(days){
    const u=this.s.underground;if(!u)return;
    this.undergroundInvite();
    const end=Math.floor(this.s.clock.min/DAY),start=Math.max(u.lastDay+1,end-Math.max(1,days)+1);
    for(let day=start;day<=end;day++){
      const r=new RNG('relay:'+this.s.seed+':'+day),sim=this.world.sim;
      u.intel=u.intel.filter(x=>day-x.day<=UNDERGROUND.intelExpiry&&this.world.nets[x.target]);
      const activeIds=new Set(this.s.jobs.open.map(j=>String(j.id)));
      for(const id of Object.keys(u.seenJobs))if(!activeIds.has(id))delete u.seenJobs[id];
      for(const j of this.s.jobs.open)if(u.seenJobs[j.id]==null)u.seenJobs[j.id]=day;
      for(const h of r.shuffle(Object.values(u.actors))){
        const p=sim.people[h.personId];if(!p)continue;
        refreshRivalObjective(this,h,day);
        const act=activity(r);h.lastActivity=act;
        if(act==='research'){
          h.research=Math.min(this.hackerResearchGoal(h),h.research+1+(h.specialty==='research'?1:0));
        }else if(act==='upgrade'){
          const reserve=Math.max(UNDERGROUND.minUpgradeReserve,this._monthlyNeed(p)*2);
          const cost=UNDERGROUND.upgradeCost[h.tier];
          if(h.tier<3&&h.research>=this.hackerResearchGoal(h)&&p.balance>=reserve+cost&&r.chance(0.3+h.ambition*0.7)){
            this.tx(p.accChk,this.s.fin.extWorld,cost,'Specialist computing upgrade');h.tier++;h.hardware=h.tier;h.research=0;
            h.software=CATALOG.slice(0,h.tier).map(x=>x.id);this.undergroundPost(h.alias,'Research','Finished a new tool and workstation upgrade.');
          }
        }else if(act==='contracts'){
          if(!this.undergroundCompete(h,day,r)&&r.chance(0.35)){
            // External regional contract work is an explicit source, limited
            // to a modest side income instead of invented personal balances.
            const amt=r.int(40,110)*(h.tier+1);this.tx(this.s.fin.extWorld,p.accChk,amt,'Regional specialist contract');h.earnings+=amt;h.contracts++;h.reputation=Math.min(100,h.reputation+1);
          }
        }else if(act==='trade'){
          const w=this.wallet(p.cryptoWallet),pool=Object.values(u.actors).filter(x=>x.id!==h.id);
          let draw=r.next()*pool.reduce((sum,x)=>sum+relayTradeWeight(h,x),0);
          const other=pool.find(x=>(draw-=relayTradeWeight(h,x))<0)||pool.at(-1);
          const ow=other&&this.wallet(sim.people[other.personId]?.cryptoWallet),amount=this._nits(1+h.tier);
          if(w&&ow&&w.balance>=amount&&other.software.length){
            this._debit(w,amount,'Accomplice research notes',ow.addr);this._credit(ow,amount,'Accomplice research notes',w.addr,w.prov);h.research=Math.min(this.hackerResearchGoal(h),h.research+1);
            h.contacts[other.alias]=Math.min(20,(h.contacts[other.alias]||0)+1);
            other.contacts[h.alias]=Math.min(20,(other.contacts[h.alias]||0)+1);
          }
        }else if(act==='forum'){
          // Reading a public post alone is not evidence of a relationship.
          const topic=r.pick(['Research','Contracts','Security','Market']);
          const body=topic==='Research'?'Working on a tool update.':topic==='Contracts'?'Watching for suitable commissions.':topic==='Security'?'Keeping my own workstation current.':'Checking prices and available tools.';
          this.undergroundPost(h.alias,topic,body);
        }else if(act==='recon'){
          const t=this.undergroundTarget(h,r);if(t){h.lastRecon=t.net.ip;planRivalObjective(this,h,t,day);if(r.chance(0.45))this.undergroundRecordIntel(h,t,day);}
        }else if(act==='operation'&&r.chance(0.4+h.aggression*0.6))this.undergroundOperation(h,day,r);
      }
      u.lastDay=day;
    }
  }
};
