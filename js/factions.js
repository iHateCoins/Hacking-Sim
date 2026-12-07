// Persistent fictional collectives based on existing Relay residents.
import { RNG } from './rng.js';
import * as D from './data.js';
import { DAY } from './clock.js';
import { relayRelationship } from './underground.js';

export const FACTIONS={
  cipher:{name:'Cipher Guild',focus:'Research & knowledge exchange',description:'Values original library research and reliable technical information.'},
  switchboard:{name:'Switchboard',focus:'Contracts & introductions',description:'Values delivered commissions and reliability.'},
  wardens:{name:'Wardens',focus:'Personal network defense',description:'Values hardened infrastructure and responsible incident handling.'}
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function standingLabel(n){return n<=-25?'Distrusted':n<0?'Wary':n<15?'Unknown':n<35?'Known':n<65?'Trusted':'Inner circle';}
const libraries=()=>[...new Set([...Object.values(D.SERVICES).map(s=>s.lib),D.KERNEL_LIB,D.ROUTER_LIB])];
export const factionMethods={
  initFactions(){
    if(this.s.factions)return;
    const f=this.s.factions={standing:{cipher:0,switchboard:Math.min(15,this.s.jobs.done*4),wardens:0},events:[],shared:[],certified:[],lastReferral:null,lastReference:null,relations:{},memberByActor:{}};
    const groups={research:'cipher',contracts:'switchboard',trade:'wardens',recon:'wardens'};
    for(const h of Object.values(this.s.underground.actors))f.memberByActor[h.id]=groups[h.specialty]||'wardens';
  },
  factionDay(){return Math.floor(this.s.clock.min/DAY);},
  factionOf(h){return this.s.factions.memberByActor[h.id]||null;},
  factionStanding(id){return Object.hasOwn(FACTIONS,id)?this.s.factions.standing[id]:0;},
  factionChange(id,delta,reason){
    if(!Object.hasOwn(FACTIONS,id)||!Number.isFinite(delta))return;
    const f=this.s.factions,old=f.standing[id],next=clamp(old+delta,-100,100);
    if(next===old)return;
    f.standing[id]=next;f.events.unshift({id,delta:next-old,reason,day:this.factionDay()});
    if(f.events.length>40)f.events.length=40;
    if(this.s.underground.player.joined&&standingLabel(old)!==standingLabel(next))this.mail(FACTIONS[id].name,'Standing updated','Your standing is now '+standingLabel(next)+'. See Relay / Factions.');
  },
  factionContractComplete(job){
    if(job.type==='audit')this.factionChange('wardens',5,'Completed an authorized security review.');
    this.factionChange('switchboard',job.sponsor==='switchboard'?7:4,'Delivered '+(job.sponsor?'a private referral':'a commission')+'.');
    const p=this.s.underground.player;
    if(p.joined&&!['incidentReview','financialReview','personalReview'].includes(job.type)){const h=Object.values(this.s.underground.actors).find(x=>x.personId===job.clientId);if(h)h.contacts[p.alias]=clamp((h.contacts[p.alias]||0)+3,-20,20);}
  },
  factionContractDropped(job){if(job.sponsor==='switchboard')this.factionChange('switchboard',-6,'Abandoned an accepted private referral.');},
  factionRequestReferral(){
    const f=this.s.factions,day=this.factionDay();
    if(this.s.busted||!this.s.underground.player.joined||this.factionStanding('switchboard')<15)return {err:'Known standing with Switchboard is required.'};
    if(f.lastReferral!=null&&day-f.lastReferral<7)return {err:'A referral is available at most once every seven game days.'};
    if([...this.s.jobs.open,...this.s.jobs.active].some(j=>j.sponsor==='switchboard'))return {err:'You already have a private referral.'};
    const job=this.genJob('switchboard');
    if(!job)return {err:'No suitable client opportunity is available right now.'};
    f.lastReferral=day;this.mail('Switchboard','Private referral #'+job.id,'Review the referral in Contracts; accept only if you intend to deliver.');
    return {ok:true,message:'Private referral #'+job.id+' added to Contracts.'};
  },
  factionShareable(){
    const shared=new Set(this.s.factions.shared),out=[];
    for(const lib of libraries())for(const ver of D.LIB_VERSIONS){
      const key=lib+'@'+ver,known=this.p.db[key]||[];
      if(!shared.has(key)&&known.length&&this.vulns(lib,ver).some(v=>known.some(k=>k.addr===v.addr&&k.key===v.key)))out.push(key);
    }
    return out;
  },
  factionShare(key){
    if(this.s.busted||!this.s.underground.player.joined)return {err:'Join Relay first.'};
    if(!this.factionShareable().includes(key))return {err:'Reference is unknown or already shared.'};
    this.s.factions.shared.push(key);this.factionChange('cipher',3,'Shared a verified library reference.');
    return {ok:true,message:'Reference contributed to Cipher Guild.'};
  },
  factionRequestReference(){
    const f=this.s.factions,day=this.factionDay();
    if(this.s.busted||!this.s.underground.player.joined||this.factionStanding('cipher')<15)return {err:'Known standing with Cipher Guild is required.'};
    if(f.lastReference!=null&&day-f.lastReference<14)return {err:'Reference requests are limited to one every fourteen game days.'};
    const choices=[];
    for(const lib of libraries())for(const ver of D.LIB_VERSIONS){
      const key=lib+'@'+ver,records=this.vulns(lib,ver),known=this.p.db[key]||[];
      if(!f.shared.includes(key)&&records.some(v=>!known.some(k=>k.addr===v.addr)))choices.push({key,lib,ver,records});
    }
    if(!choices.length)return {err:'No undiscovered references available.'};
    const x=new RNG('cipher-ref:'+this.s.seed+':'+day).pick(choices);
    this.remember(x.lib,x.ver,x.records);f.shared.push(x.key);f.lastReference=day;
    return {ok:true,message:'New reference in Exploit DB: '+x.lib+' '+x.ver+'.'};
  },
  factionCertify(){
    if(this.s.busted||!this.s.underground.player.joined)return {err:'Join Relay first.'};
    const f=this.s.factions,d=this.s.defense,seen=new Set(f.certified);
    const award=(key,points)=>{if(seen.has(key))return 0;f.certified.push(key);seen.add(key);return points;};
    let gain=0;
    for(const m of this.homeNet.machines){
      const exposed=Object.values(this.homeNet.fwd).includes(m.lan);
      const current=(m.isRouter?m.routerVer:m.kernelVer)===D.LIB_VERSIONS.at(-1)&&m.services.every(s=>s.ver===D.LIB_VERSIONS.at(-1));
      if(!exposed&&current&&!d.devices[m.lan]?.weak&&!m.users.some(u=>m.pw[u]==='toor'))gain+=award('device:'+m.lan,5);
    }
    if(d.backup)gain+=award('backup',3);
    if(d.monitor&&d.autoContain&&d.firewall)gain+=award('containment',3);
    if(!gain)return {err:'No new verified security milestones. Harden devices, enable containment or create a backup.'};
    this.factionChange('wardens',gain,'Verified new personal security milestones.');
    return {ok:true,message:'Security review awarded '+gain+' standing.'};
  },
  factionHarden(){
    if(this.s.busted||!this.s.underground.player.joined||this.factionStanding('wardens')<15)return {err:'Known standing with Wardens is required.'};
    this.defenseSet('firewall',true);this.defenseSet('monitor',true);this.defenseSet('autoPatch',true);this.defenseSet('autoContain',true);
    for(const m of this.homeNet.machines)if(this.s.defense.devices[m.lan]?.weak||m.users.some(u=>m.pw[u]==='toor'))this.defenseRotate(m.lan);
    this.defensePatch();
    return {ok:true,message:'Protective settings enabled and defaults rotated. Explicit public rules are unchanged unless automatic containment is triggered.'};
  },
  factionIncident(outcome,op){
    if(outcome==='blocked'&&op.detected&&this.s.underground.player.joined)this.factionChange('wardens',2,'Contained a detected rival operation.');
  },
  factionRelation(a,b){
    if(!a||!b)return 0;if(a===b)return 20;
    return this.s.factions.relations[[a,b].sort().join(':')]||0;
  },
  factionNpcDispute(h,other){
    const a=this.factionOf(h),b=this.factionOf(other);if(!a||!b||a===b)return;
    const key=[a,b].sort().join(':'),r=this.s.factions.relations;r[key]=clamp((r[key]||0)-1,-20,20);
  },
  factionPlayerWeight(h){
    if(!this.s.underground.player.joined)return 1;
    const contact=h.contacts[this.s.underground.player.alias]||0,score=this.factionStanding(this.factionOf(h));
    // Negative trust never increases hostile preference above baseline.
    return Math.max(.25,1-Math.max(0,score)*.005-Math.max(0,contact)*.0125);
  },
  factionNpcWeight(h,other){
    const a=this.factionOf(h),b=this.factionOf(other);
    if(a&&a===b)return .2;
    const relation=this.factionRelation(a,b),contact=h.contacts[other.alias]||0;
    const mutual=relayRelationship(h,other)==='cooperative'?.85:1;
    return clamp((1-Math.max(0,relation)*.015-Math.max(0,contact)*.015)*mutual,.4,1);
  }
};
