// Fictional credit bureau. The protected virtual record is authoritative.
import {DAY} from './clock.js';
import {RNG,fakeHash} from './rng.js';
import {baseFS,publicIP} from './netgen.js';
import {file,put,getNode,stampTree,updateContent} from './fs.js';
import * as D from './data.js';
import {ensureNpcEnvironment} from './npc-devices.js';
import {appendInstitutionFact} from './world-events.js';
import {registryRecord,publishRegistryClaim,registryAuthority} from './institution-records.js';
import {syncCivicRegistry} from './civic-records.js';
export const CREDIT_HOST='civiccredit.prestige';
// Cumulative settlement counts survive journal retention and reloads.
const paidWork=g=>g.s.investigations?.books?.paidWork||0;
const shopUnits=g=>g.s.planShop?.units||0;
const scorePath='/srv/credit/member.record';
const clamp=n=>Math.max(300,Math.min(850,Math.round(n)));
export const creditMethods={
 initCredit(){
   if(!this.s.living?.m25Start)return;
   if(this.s.credit){
     this.s.credit.lastPaidWork??=paidWork(this);
     this.s.credit.lastShopUnits??=shopUnits(this);
     this.creditEnsureRecord('credit.adopted');syncCivicRegistry(this);return;
   }
   const world=this.world,sim=world.sim,r=new RNG('credit-bureau:'+this.s.seed),used=new Set(Object.keys(world.nets)),ip=publicIP(r,used);
   const bank=sim.orgs[this.p.bank],keeper=sim.people[bank?.adminId]||sim.people[sim.order[0]],lanBase='10.77.0';
   const net={ip,type:'business',name:'Civic Credit Registry',domain:CREDIT_HOST,sec:2,slug:'civic-credit',lanBase,admin:{name:keeper?.full||'Registry operator',email:keeper?.email||'operator@'+CREDIT_HOST},label:'Regional credit bureau',creditBureau:true,machines:[],fwd:{},player:false};
   const ver=D.LIB_VERSIONS[0],ssh=D.SERVICES.ssh;
   const service=()=>({name:'ssh',port:ssh.port,lib:ssh.lib,ver});
   const make=(n,host,router,users,pw,services)=>{const m={lan:lanBase+'.'+n,isRouter:router,host,users,pw,services,routerVer:router?ver:null,kernelVer:router?null:ver,active:true,personId:null,role:router?'router':'server'};m.fs=stampTree(baseFS(m),this.clock.min);return m;};
   const password=()=> 'registry'+r.int(100,999),gateway=make(1,'registry-gw',true,['root'],{root:password()},[]),front=make(2,'registry-intake',false,['root','clerk'],{root:password(),clerk:password()},[service()]),vault=make(3,'registry-records',false,['root','reviewer'],{root:password(),reviewer:password()},[service()]);
   // New registries have distinct intake and records segments. Keep the
   // existing intended intake-to-records route; the reverse is not implicit.
   vault.lan='10.77.1.3';
   net.segments=[{id:'intake',members:[front.lan]},{id:'records',members:[vault.lan]}];
   net.routes=[{from:'intake',to:'records'}];
   for(const m of [gateway,front,vault])for(const pw of Object.values(m.pw))sim.pw[fakeHash(pw)]={pw,s:2};
   put(front.fs,'/home/clerk/Desktop/routing-note.txt',file('Registry intake and protected records are separate machines. Internal records service: '+vault.lan+'. Review operators maintain the authoritative member record.', 'clerk',false),this.clock.min);
   put(front.fs,'/root/registry-access.txt',file('Internal review service: '+vault.lan+'\nreviewer '+vault.pw.reviewer,'root',false),this.clock.min);
   put(vault.fs,scorePath,file('member='+this.p.user+'\nscore=482','root',false),this.clock.min);
   net.machines.push(gateway,front,vault);for(const m of net.machines)ensureNpcEnvironment(this.s.seed,net,m,null);net.fwd[ssh.port]=front.lan;world.nets[ip]=net;world.domains[CREDIT_HOST]=ip;if(Array.isArray(world.used))world.used.push(ip);
   this.s.credit={ip,lan:vault.lan,path:scorePath,base:482,declined:false,lastReviewDay:Math.floor(this.clock.min/DAY),lastJobs:this.s.jobs.done,lastPaidWork:paidWork(this),lastShopUnits:shopUnits(this)};
   this.creditEnsureRecord('credit.opened');syncCivicRegistry(this);
   this.creditRefreshResidents();
 },
 creditRefreshResidents(){const c=this.s.credit,m=this.world.nets[c?.ip]?.machines.find(x=>x.lan===c.lan);if(!m)return;const path='/srv/credit/residents.db',text=this.world.sim.order.map(id=>id+' '+this.npcCreditScore(id)).join('\n'),n=getNode(m.fs,path);if(n?.t==='f'){if(n.c!==text)updateContent(n,text,this.clock.min);}else put(m.fs,path,file(text,'root',false),this.clock.min);},
 creditNode(){const c=this.s.credit;return c?getNode(this.world.nets[c.ip]?.machines.find(m=>m.lan===c.lan)?.fs,c.path):null;},
 creditScore(){this.initCredit();const n=this.creditNode(),match=n?.t==='f'&&String(n.c).match(/^member=([^\n]+)\nscore=(\d{3})\s*$/);return match&&match[1]===this.p.user?clamp(Number(match[2])):300;},
 creditDeclined(){this.initCredit();const c=this.s.credit;if(!c||c.declined)return;c.declined=true;this.mentorMail('A door that stays closed','The lender uses Civic Credit Registry ('+CREDIT_HOST+'). Its public intake and internal records systems are separate. Your application reads the protected member record. You can also build a legitimate payment and work history, or buy outright. Your choice.');},
 creditEnsureRecord(kind){
   const c=this.s.credit;if(!c)return null;
   const existing=registryRecord(this,'credit','player');if(existing)return existing;
   if(this.s.civic?.institutionRecords?.['civic-registry:credit:player'])return null;
   const n=this.creditNode(),m=n?.t==='f'&&/^member=([^\n]+)\nscore=(\d{3})\s*$/.exec(n.c);
   if(!m||m[1]!==this.p.user||Number(m[2])<300||Number(m[2])>850)return null;
   const score=Number(m[2]),f=appendInstitutionFact(this,kind,{type:'player',id:'player'},{score},1);
   publishRegistryClaim(this,'credit','player',{id:f.id,kind:f.kind,minute:f.m,revision:1,data:f.data},{score});
   return registryRecord(this,'credit','player');
 },
 creditRecordUpdate(kind,delta,detail){
   const record=this.creditEnsureRecord('credit.adopted');if(!record)return false;
   const score=clamp(record.data.score+delta);if(score===record.data.score)return false;
   const revision=record.source.revision+1;
   const f=appendInstitutionFact(this,kind,{type:'player',id:'player'},{previous:record.data.score,score,recordVersion:record.version,...detail},revision);
   return !!publishRegistryClaim(this,'credit','player',{id:f.id,kind:f.kind,minute:f.m,revision,data:f.data},{score});
 },
 creditLendingDecision(bank,property,score,approved,mortgage=null){
   const record=registryRecord(this,'credit','player');if(!record||!bank||record.data.score!==score)return;
   const state=registryAuthority(this),decisions=state.lending??=[];
   const last=decisions.at(-1);if(last?.minute===this.clock.min&&last.bank===bank&&last.property===property&&last.approved===approved&&last.recordVersion===record.version)return;
   const revision=(state.lendingRevision||0)+1;state.lendingRevision=revision;
   const f=appendInstitutionFact(this,'credit.lending',{type:'player',id:'player'},{bank,property,score,approved,recordId:record.id,recordVersion:record.version,mortgage},revision);
   decisions.push({id:f.id,minute:f.m,...f.data});if(decisions.length>64)decisions.shift();
 },
 creditPayment(ok){if(this.s.credit)this.creditRecordUpdate('credit.payment',ok?1:-25,{onTime:!!ok});},
 creditTick(){
   const c=this.s.credit;if(!c)return;const day=Math.floor(this.clock.min/DAY);if(day<=c.lastReviewDay)return;
   const elapsed=day-c.lastReviewDay;c.lastReviewDay=day;
   const jobs=Math.max(0,this.s.jobs.done-c.lastJobs);c.lastJobs=this.s.jobs.done;
   const practice=Math.max(0,paidWork(this)-c.lastPaidWork);
   const sales=Math.max(0,shopUnits(this)-c.lastShopUnits);
   c.lastPaidWork=paidWork(this);c.lastShopUnits=shopUnits(this);
   const n=this.creditNode();if(!n||n.t!=='f')return;
   const l=this.s.living,onTime=l.housing!=='street'&&!l.rentArrears&&!l.netArrears&&!l.utility?.arrears&&!this.mortgage()?.missed;
   // A busy day in the shop counts once, regardless of how many units sold.
   const workPoints=Math.min(8,2*(jobs+practice+Number(sales>0)));
   const increase=workPoints+(onTime?Math.min(7,elapsed):0);
   this.creditRefreshResidents();
   const detail={jobs,practice,sales,onTime,days:elapsed};
   const previous=this.creditScore();
   const posted=increase&&this.creditRecordUpdate('credit.review',increase,detail);
   c.lastStatement={...detail,minute:this.clock.min,change:posted?this.creditScore()-previous:0};
 },
 npcCreditScore(id){
   const p=this.world.sim.people[id];if(!p)return null;
   const loans=this.loansOf(id),late=loans.reduce((sum,l)=>sum+(l.missed||0),0);
   return clamp(620+Math.min(130,Math.floor(Math.max(0,p.balance||0)/1000))-late*25-(loans.some(l=>l.status==='default')?70:0)+(p.employer?30:-30));
 }
};
