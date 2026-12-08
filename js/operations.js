import {offerJob,removeJob} from './job-state.js';
import { installServicePackage } from './software-state.js';
import {latestServiceVersion} from './technology.js';
import {incidentDefenseOffer,isIncidentDefense,incidentDefenseDoable,incidentDefenseBrief,incidentDefenseObservation,closeIncidentDefense} from './incident-defense.js';
import {isWorldReview,incidentReviewDoable,submitIncidentReview,closeIncidentReview} from './investigations.js';
// Advanced contracts operate exclusively on Bad Connection's fictional world.
import * as D from './data.js';
import { RNG } from './rng.js';
import { DAY } from './clock.js';
import { getNode, put, file, walk, updateContent, markModified } from './fs.js';

export const OPERATIONS={unlock:4,offerDays:7,workDays:3,auditDays:2,historyCap:30};
const isAdvanced=j=>j.type==='operation'||j.type==='audit'||isWorldReview(j);
export const operationMethods={
  initOperations(){this.s.jobs.history??=[];},
  advancedJob(j){return isAdvanced(j);},
  operationEvidence(j,index=j.stage-1){
    const base='/home/'+this.p.user,home=this.homeNet.machines[1].fs,dir=getNode(home,base);
    return !!dir&&walk(dir,base).some(p=>{const n=getNode(home,p);return n?.t==='f'&&n.c.includes(j.proofs[index]);});
  },
  operationTarget(j){
    const net=this.world.nets[j.ip],m=net?.machines.find(x=>x.lan===j.lan);
    return {net,m,svc:m?.services.find(s=>s.port===j.port)};
  },
  operationDoable(j){
    if(isWorldReview(j))return incidentReviewDoable(this,j);
    if(isIncidentDefense(j))return incidentDefenseDoable(this,j);
    const {net,m,svc}=this.operationTarget(j);
    if(!net||!m||net.player||!this.world.sim.people[j.clientId]||(j.clientOrg&&!this.world.sim.orgs[j.clientOrg]))return false;
    if(j.type==='audit')return !!svc&&net.fwd[j.port]===m.lan&&svc.ver===j.version;
    if(j.stage===0&&(!svc||net.fwd[j.port]!==m.lan||svc.ver!==j.version))return false;
    if(j.stage===0||j.stage===1||j.stage===2){
      const c=this.caps(net,m);
      return j.path.startsWith('/root/')?c.root:c.ownerFile;
    }
    return false;
  },
  operationOffer(r,sponsor,level,taken){
    if(this.s.jobs.done<OPERATIONS.unlock)return null;
    if(!sponsor&&taken.some(j=>!j.sponsor&&isAdvanced(j)&&!isWorldReview(j)))return null;
    if(!sponsor){const followup=incidentDefenseOffer(this,level,taken);if(followup)return followup;}
    const sim=this.world.sim,candidates=[];
    for(const net of Object.values(this.world.nets)){
      if(net.player||net.sec>level+1)continue;
      // Reserve the whole network for an authorized audit; avoid overlapping
      // generated jobs or patches that would invalidate another assignment.
      if(taken.some(j=>j.ip===net.ip))continue;
      for(const m of net.machines){
        if(m.isRouter||!m.personId)continue;
        for(const svc of m.services)if(net.fwd[svc.port]===m.lan)candidates.push({net,m,svc});
      }
    }
    const auditFirst=r.chance(.40);
    for(const type of auditFirst?['audit','operation']:['operation','audit']){
      for(const {net,m,svc} of r.shuffle(candidates).slice(0,100)){
        const target=sim.people[m.personId],org=net.orgId&&sim.orgs[net.orgId];
        if(!target)continue;
        let client,clientOrg=null;
        if(type==='audit'){
          if(!org||svc.ver===latestServiceVersion(this,svc.name)||!this.vulns(svc.lib,svc.ver).length)continue;
          client=sim.people[org.adminId];clientOrg=org.id;
        }else{
          if(!this.feasibleTypes(net,m).includes('steal'))continue;
          client=sim.people[r.pick(target.contacts.filter(id=>id!==target.id))];
          if(!client)continue;
        }
        if(!client||!client.accChk)continue;
        const id=this.s.nextId++,where=net.domain||net.ip,now=this.s.clock.min;
        const j={id,type,source:type==='audit'?'defensive':'investigation',title:type==='audit'?'Authorized security review: '+net.name:'Evidence investigation: '+m.host,
          ip:net.ip,lan:m.lan,host:m.host,where,netType:net.type,sec:net.sec,
          client:client.full,clientId:client.id,clientEmail:client.email,clientOrg,targetId:target.id,targetName:target.full,targetOrg:net.orgId||null,
          port:svc.port,version:svc.ver,stage:0,posted:now,expires:now+OPERATIONS.offerDays*DAY,duration:(type==='audit'?OPERATIONS.auditDays:OPERATIONS.workDays)*DAY,deadline:null,
          currency:'fiat',reward:Math.round((type==='audit'?450+net.sec*180:900+net.sec*420)/50)*50,negotiated:false};
        if(sponsor)j.sponsor=sponsor;
        if(type==='operation'){
          const owner=net.sec>=3?'root':target.login;
          const base=owner==='root'?'/root/':'/home/'+owner+'/';
          j.path=base+'case_'+id+'_a.txt';j.secondPath=base+'case_'+id+'_b.txt';
          j.proofs=['#'+r.hex(16),'#'+r.hex(16)];
          // Evidence exists in the virtual filesystem; only the first
          // artifact is created now. The second is released after stage one.
          put(m.fs,j.path,file('CASE '+id+' / first record\nref '+j.proofs[0],owner,false),this.clock.min);
          j.owner=owner;
          if(level>=2&&r.chance(.3)){j.currency='crypto';j.rewardNul=this._nits(j.reward/this.nulPrice());}
        }
        j.desc=this.operationBrief(j);
        if(j.currency==='crypto')this.cryptoFundContract(j,client.id);
        else this.fundContract(j,client.id,clientOrg);
        if(!offerJob(this.s.jobs,j)){this.refundJob(j);return null;}return j;
      }
    }
    return null;
  },
  refreshOperations(){
    if(this.s.busted||this.s.jobs.done<OPERATIONS.unlock)return;
    const J=this.s.jobs,day=Math.floor(this.s.clock.min/DAY);
    if(J.lastAdvancedOfferDay===day||[...J.open,...J.active].some(j=>!j.sponsor&&isAdvanced(j)&&!isWorldReview(j)))return;
    J.lastAdvancedOfferDay=day;
    const level=Math.min(5,1+Math.floor(J.done/3));
    const j=this.operationOffer(new RNG('operation:'+this.s.seed+':'+day+':'+J.done),null,level,[...J.open,...J.active]);
    if(j)this.mail('nyx','Advanced contract available','A new '+(j.type==='audit'?'authorized security review':'evidence investigation')+' is available in Contracts. It has a deadline after acceptance and does not occupy an ordinary public slot.');
  },
  operationBrief(j){
    if(isIncidentDefense(j))return incidentDefenseBrief(j);
    const prefix=j.type==='audit'?'Authorized review commissioned by the network owner. ':'Client requests two corroborating records. ';
    if(j.stage===0)return prefix+'Inspect '+j.where+' in Terminal. Report the observed version of public service '+j.port+' using the contract answer field. '+(j.type==='audit'?'No intrusion is required or authorized.':'Further instructions follow after the survey.');
    if(j.type==='audit')return 'Finding verified. Apply the authorized update to public service '+j.port+' using Complete remediation. No remote login is needed.';
    return 'Retrieve '+(j.stage===1?j.path:j.secondPath)+' from '+j.host+' ('+j.lan+') on '+j.where+' into your workstation home folder. '+(j.stage===1?'The second record will be revealed after verification.':'Both records are required for payment.');
  },
  operationAccept(j){
    if(!isAdvanced(j))return true;
    if(this.s.clock.min>=j.expires||!this.operationDoable(j))return false;
    j.deadline=this.clock.min+j.duration;
    if(isIncidentDefense(j)){j.acceptedAt=this.clock.min;j.observationFloor=this.s.programObservations?.seq||0;}
    return true;
  },
  operationTime(j){
    if(!isAdvanced(j))return '';
    const remaining=Math.max(0,Math.ceil((j.deadline??j.expires)-this.s.clock.min));
    const h=Math.ceil(remaining/60);
    return (j.deadline!=null?'Deadline: ':'Offer expires: ')+h+' game hours · stage '+(j.stage+1)+'/'+(j.type==='audit'?2:3);
  },
  operationNegotiate(id){
    const j=this.s.jobs.open.find(x=>x.id===id);
    if(!j||!isAdvanced(j)||j.currency!=='fiat'||j.negotiated||this.s.busted||this.s.clock.min>=j.expires)return {err:'No negotiable offer.'};
    j.negotiated=true;
    const bonus=Math.round(j.reward*.15),src=j.escrowSrc;
    if(!src||!this.acct(src)||this.acctBalance(src)<bonus*5)return {err:'Client declined; original reward remains available.'};
    if(!this.tx(src,this.s.fin.escrow,bonus,'Negotiated contract supplement'))return {err:'Client funding unavailable.'};
    j.escrow+=bonus;j.reward+=bonus;return {ok:true,message:'Client accepted a $'+bonus+' supplement.'};
  },
  operationSubmit(j,answer){
    if(isWorldReview(j))return submitIncidentReview(this,j,answer);
    if(!isAdvanced(j)||!this.s.jobs.active.includes(j)||this.s.busted)return {err:'No active operation.'};
    if(this.s.clock.min>=j.deadline)return {err:'Deadline passed.'};
    if(j.stage!==0)return {err:'Complete the current objective first.'};
    if(!this.operationDoable(j))return {err:'The network changed; this operation will be cancelled.'};
    if(String(answer||'').trim()!==j.version)return {err:'That observation does not match the current service.'};
    if(isIncidentDefense(j)){const observation=incidentDefenseObservation(this,j);if(!observation)return {err:'Inspect the assigned public service after accepting this contract.'};j.observationId=observation.id;}
    j.stage=1;j.desc=this.operationBrief(j);this.mail(j.client,'Stage verified: '+j.title,j.desc);
    return {ok:true,message:'Survey verified. Next objective unlocked.'};
  },
  operationRemediate(id){
    const j=this.s.jobs.active.find(x=>x.id===id&&x.type==='audit');
    if(!j||j.stage!==1||this.s.busted||this.s.clock.min>=j.deadline||!this.operationDoable(j))return {err:'No current authorized remediation.'};
    const {net,m,svc}=this.operationTarget(j);
    const version=latestServiceVersion(this,svc.name);
    if(!installServicePackage(m,{...svc,ver:version},this.clock.min))return {err:'Authorized package update failed: filesystem conflict.'};
    svc.ver=version;
    if(isIncidentDefense(j)){j.remediatedVersion=version;this.log?.(m,'[security] ['+j.eventId+'] Authorized incident follow-up · service '+svc.name+' updated');}
    j.stage=2;
    this.completeJob(j);
    this.recordEvent('admin',0,net.name+' completed an authorized security update.',false,net.orgId?{org:net.orgId}:null,isIncidentDefense(j)?j.eventId:null);
    this.revalidateJobs();
    return {ok:true,message:'Authorized service updated; contract paid.'};
  },
  operationCheck(j){
    if(j.type!=='operation'||j.stage<1||j.stage>2||this.s.clock.min>=j.deadline||!this.operationEvidence(j))return;
    if(j.stage===2&&!this.operationEvidence(j,0))return;
    if(j.stage===1){
      const {m}=this.operationTarget(j);if(!m)return;
      put(m.fs,j.secondPath,file('CASE '+j.id+' / corroborating record\nref '+j.proofs[1],j.owner,false),this.clock.min);
      j.stage=2;j.desc=this.operationBrief(j);this.mail(j.client,'Second objective: '+j.title,j.desc);
    }else if(j.stage===2){
      j.stage=3;this.completeJob(j);
    }
  },
  operationCleanup(j){
    if(!isAdvanced(j))return;
    const {m}=this.operationTarget(j);if(!m||j.type!=='operation')return;
    for(const [i,path] of [j.path,j.secondPath].entries()){
      const n=getNode(m.fs,path);
      if(n?.t==='f'&&n.c.includes(j.proofs[i])){
        const parent=getNode(m.fs,path.slice(0,path.lastIndexOf('/'))||'/');
        if(parent?.t==='d'){delete parent.c[path.slice(path.lastIndexOf('/')+1)];markModified(parent,this.clock.min);}
      }
    }
  },
  operationHistory(j,status){
    if(!isAdvanced(j))return;
    this.s.jobs.history??=[];
    this.s.jobs.history.unshift({id:j.id,title:j.title,status,t:this.s.clock.min,reward:status==='completed'?this.rewardText(j):null,...(isWorldReview(j)?{eventId:j.eventId,conclusion:status==='completed'?j.conclusion:null,outcome:status==='completed'?(j.outcome||'complete'):null,verified:(j.verified||[]).map(v=>v.kind)}:isIncidentDefense(j)?{eventId:j.eventId,observationId:j.observationId??null,from:j.version,to:status==='completed'?j.remediatedVersion:null}:{})});
    if(this.s.jobs.history.length>OPERATIONS.historyCap)this.s.jobs.history.length=OPERATIONS.historyCap;
    if(isWorldReview(j))closeIncidentReview(this,j,status);
    if(isIncidentDefense(j))closeIncidentDefense(this,j,status);
    this.operationCleanup(j);
  },
  operationExpire(){
    const J=this.s.jobs,now=this.s.clock.min;
    // Feasibility checks are expensive; existing administrator and lifecycle
    // revalidation handles immediate network changes. Periodic validation
    // catches other changes without rescanning every UI frame.
    const minute=Math.floor(now);
    if(this.lastOperationMinute===minute)return;
    this.lastOperationMinute=minute;
    let changed=false;
    for(const arr of [J.open,J.active])for(const j of arr.slice()){
      if(!isAdvanced(j))continue;
      const active=arr===J.active;
      const timed=now>=(active?j.deadline:j.expires);
      if(!timed&&this.operationDoable(j))continue;
      removeJob(J,j,active);this.refundJob(j,timed?(active?'deadline missed':'offer expired'):'network changed');changed=true;
      if(active){
        if(timed)this.factionContractDropped(j);
        this.mail(j.client,'Closed: '+j.title,timed?'Deadline passed. Escrow returned.':'The network changed; contract cancelled without penalty.');
      }
    }
    if(changed||this.s.jobs.done>=OPERATIONS.unlock)while(this.normalOpenCount()<4)if(!this.genJob())break;
    this.refreshOperations();
  }
};
