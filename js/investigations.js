import {REVIEW_HYPOTHESES,reviewCategory,evaluateReview} from './review-truth.js';
import {offerJob,removeJob} from './job-state.js';
// M24 world-backed investigation contracts. All sources are virtual simulation records.
// Capture observations at the event boundary, never on demand for a contract.
import {DAY,fmt} from './clock.js';
import {publicEvent} from './world-events.js';
import {civicReport,civicResponse} from './civic-records.js';
import {getNode,normalize,file,put,updateContent} from './fs.js';
import {localFileSession,readSessionNode} from './file-access.js';
import {playerImpression,recordInvestigationImpression} from './relationships.js';
import {hostingStatus} from './hosting-status.js';
import {rememberIntroduction} from './npc-memory.js';
import {RNG} from './rng.js';

export const INCIDENT_REVIEW='incidentReview', FINANCIAL_REVIEW='financialReview', PERSONAL_REVIEW='personalReview';
export const isWorldReview=j=>j?.type===INCIDENT_REVIEW||j?.type===FINANCIAL_REVIEW||j?.type===PERSONAL_REVIEW;
const CAP=48, AGE=14*DAY, OFFER=5*DAY, WORK=3*DAY, MIN_REWARD=250;
const FIN_PATH='/var/finance-review.log';
function state(g){
 const s=g.s.investigations??={incidents:[],lastHour:-1};
 s.incidents??=[];s.financials??=[];s.personal??=[];s.viewed??=[];return s;
}
const cases=g=>{const s=state(g);return [...s.incidents,...s.financials,...s.personal];};
const lookup=(g,id)=>cases(g).find(x=>x.id===id);
const machine=(g,c)=>g.world.nets[c.ip]?.machines.find(m=>m.lan===c.lan&&(!c.borrower||m.personId===c.borrower));
const reviewType=c=>c.borrower?PERSONAL_REVIEW:c.family?FINANCIAL_REVIEW:INCIDENT_REVIEW;
function reviewClient(g,c){
 const org=g.world.sim.orgs[c.org],people=g.world.sim.people;
 if(c.family==='shortfall'&&org){
  // The actual owner has a financial stake and authority over company records.
  // A funded offer pins the client, so changing balances cannot swap sponsors.
  const owner=people[org.ownerId],admin=people[org.adminId];
  const ownerChoice={org,client:owner,payer:owner?.accChk,fundingOrg:null};
  const companyChoice={org,client:admin,payer:org.accOp,fundingOrg:org.id};
  if(c.sponsor)return c.sponsor==='owner'?ownerChoice:companyChoice;
  if(owner?.email&&owner.accChk&&g.acctBalance(owner.accChk)>=rewardMin(c)*10)return {...ownerChoice,sponsor:'owner'};
  if(admin?.email&&org.accOp&&g.acctBalance(org.accOp)>=rewardMin(c)*10)return {...companyChoice,sponsor:'company'};
  return {org,client:null,payer:null,fundingOrg:null};
 }
 const client=people[c.borrower||org?.adminId];
 return {org,client,payer:c.borrower?client?.accChk:org?.accOp,fundingOrg:c.borrower?null:org?.id};
}
const rewardCap=c=>c.borrower?400:800, rewardMin=c=>c.borrower?100:MIN_REWARD;
function retainLine(g,m,path,line,marker){
 const parent=m?.fs&&getNode(m.fs,'/var'),old=m?.fs&&getNode(m.fs,path);
 if(parent?.t!=='d'||old&&(old.t!=='f'||typeof old.c!=='string'||old.o!=='root'||old.p||old.x||old[marker]!==true))return false;
 const content=(old?.c?old.c.split('\n'):[]).concat(line).slice(-16).join('\n');
 const n=old||put(m.fs,path,file(content,'root',false),g.clock.min);
 if(!n)return false;
 if(old)updateContent(n,content,g.clock.min);n[marker]=true;return true;
}
// A resident's own delivered bank notice, not a new allegation or public disclosure.
// Public reporting is already emitted by the existing missed-payment simulation.
export function recordPersonalObservation(g,event,loan,borrower,notice){
 if(event?.kind!=='finance'||event.pub!==true||event.tags?.org!==loan?.bank||loan.missed!==2||!borrower||loan.borrower!==borrower.id||g.s.fin.loans[loan.id]!==loan||lookup(g,event.id))return false;
 if(!notice?.ok||!borrower.mail?.includes(notice.msg)||notice.msg.to!==borrower.email||!notice.msg.subj?.includes(loan.no)||notice.msg.t!==event.m)return false;
 const bank=g.world.sim.orgs[loan.bank];
 if(!bank||notice.msg.from!=='collections@'+bank.domain)return false;
 const net=Object.values(g.world.nets).find(n=>!n.player&&n.type==='home'&&n.machines.some(m=>m.personId===borrower.id&&m.fs&&!m.isRouter));
 const m=net?.machines.find(m=>m.personId===borrower.id&&m.fs&&!m.isRouter);
 const path='/var/loan-notices.log',line=event.id+' | '+notice.msg.subj+' | '+notice.msg.body.replace(/[\r\n]/g,' ');
 if(!m||!retainLine(g,m,path,line,'loanNotice'))return false;
 state(g).personal.unshift({id:event.id,minute:event.m,org:loan.bank,borrower:borrower.id,ip:net.ip,lan:m.lan,report:event.text,family:'arrears',truth:{kind:'arrears',missed:loan.missed},conclusion:'missed payment recorded',
 observation:{eventId:event.id,minute:event.m,path,line,kind:'loan notice'},response:{eventId:event.id,minute:event.m,kind:'public report'},offered:false,status:'observed'});
 trim(g);return !!lookup(g,event.id);
}
export function recordPersonalRecovery(g,event,loan,borrower,notice,transaction,previousMissed){
 if(!event?.pub||event.kind!=='finance'||event.tags?.org!==loan.bank||lookup(g,event.id)||g.s.fin.loans[loan.id]!==loan||loan.borrower!==borrower?.id||loan.missed!==0||previousMissed<2)return false;
 const bank=g.world.sim.orgs[loan.bank];
 if(!bank||transaction?.src!==borrower.accChk||transaction.dst!==bank.accOp||transaction.t!==event.m||!(transaction.amount>0)||!notice?.ok||!borrower.mail?.includes(notice.msg)||notice.msg.t!==event.m||notice.msg.from!=='collections@'+bank.domain||notice.msg.to!==borrower.email)return false;
 const net=Object.values(g.world.nets).find(n=>!n.player&&n.type==='home'&&n.machines.some(m=>m.personId===borrower.id&&m.fs&&!m.isRouter));
 const m=net?.machines.find(m=>m.personId===borrower.id&&m.fs&&!m.isRouter);
 const path='/var/loan-notices.log',line=event.id+' | '+notice.msg.subj+' | '+notice.msg.body.replace(/[\r\n]/g,' ');
 if(!m||!retainLine(g,m,path,line,'loanNotice'))return false;
 state(g).personal.unshift({id:event.id,minute:event.m,org:loan.bank,borrower:borrower.id,ip:net.ip,lan:m.lan,report:event.text,family:'resumed',truth:{kind:'resumed',previousMissed,amount:transaction.amount},observation:{eventId:event.id,minute:event.m,path,line,kind:'loan notice'},response:{eventId:event.id,minute:event.m,kind:'public report'},offered:false,status:'observed'});
 trim(g);return !!lookup(g,event.id);
}
const lineExists=(m,line,path='/var/system.log')=>{
 const n=m?.fs&&getNode(m.fs,path);return typeof line==='string'&&!!line&&n?.t==='f'&&typeof n.c==='string'&&n.c.split('\n').includes(line);
};
const pinned=(g,id)=>[...g.s.jobs.open,...g.s.jobs.active].some(j=>(isWorldReview(j)||j.source==='incident-defense')&&j.eventId===id)||(g.s.structuredMail?.pending||[]).some(q=>q.eventId===id||q.data?.event===id);
function trim(g){
 const s=state(g);
 for(const key of ['incidents','financials','personal']){
  s[key]=s[key].filter(c=>pinned(g,c.id)||g.clock.min-c.minute<=AGE);
  while(s[key].length>CAP){
   const index=s[key].findLastIndex(c=>!pinned(g,c.id));
   if(index<0)break;s[key].splice(index,1);
  }
 }
 s.viewed=s.viewed.filter(v=>pinned(g,v.id)||g.clock.min-v.minute<=AGE).slice(0,128);
}
export function recordIncidentObservation(g,event,net,m,line){
 if(!event?.id||event.pub!==true||event.kind!=='incident'||net.player||!net.orgId||!m||!lineExists(m,line))return false;
 if(lookup(g,event.id))return false;
 state(g).incidents.unshift({id:event.id,minute:event.m,org:net.orgId,ip:net.ip,lan:m.lan,report:event.text,truth:{kind:'security',responseRecorded:false},
  observation:{eventId:event.id,minute:event.m,path:'/var/system.log',line,kind:'observation'},response:null,offered:false,status:'observed'});
 trim(g);const retained=lookup(g,event.id);if(retained)civicReport(g,event,retained);return !!retained;
}
export function recordIncidentResponse(g,id,event,net,m,line){
 const c=lookup(g,id);
 if(!c||c.family||c.response||event?.kind!=='admin'||event.cause!==id||c.ip!==net.ip||c.lan!==m.lan||!lineExists(m,line))return false;
 c.response={eventId:event.id,minute:event.m,path:'/var/system.log',line,kind:'response'};
 c.truth={kind:'security',responseRecorded:true};c.status='response recorded';civicResponse(g,id,event,c);return true;
}
// Financial records are generated from real balance changes at the source.
// No customer details, account numbers or private transaction history enter public news.
export function recordFinancialObservation(g,event,org,detail){
 if(!event?.id||event.pub!==true||event.tags?.org!==org?.id||lookup(g,event.id)||!detail)return false;
 if(g.world.sim.orgs[org.id]!==org||!org.accOp)return false;
 let line,conclusion;
 if(detail.kind==='capital'){
  const t=detail.transaction;
  if(event.kind!=='finance'||org.kind!=='bank'||!t||t.dst!==org.accOp||t.desc!=='Emergency bank recapitalization'||!Number.isFinite(t.amount)||t.amount<=0||t.t!==event.m)return false;
  const account=g.acct(org.accOp);
  if(!account?.history?.some(h=>h.t===t.t&&h.amt===t.amount&&h.desc===t.desc))return false;
  line=event.id+' | Treasury receipt '+t.id+' | Emergency capital received: $'+t.amount;
  conclusion='capital received';
 }else if(detail.kind==='recovery'){
  if(event.kind!=='business'||event.tags.kind!=='thriving'||!Number.isFinite(detail.before)||!Number.isFinite(detail.after)||detail.before>=12000||detail.after<12000||detail.after!==g.acctBalance(org.accOp))return false;
  line=event.id+' | Operating balance review | Opening $'+detail.before+' | Closing $'+detail.after;
  conclusion='cash recovery';
 }else if(detail.kind==='shortfall'){
  if(event.kind!=='business'||event.tags.kind!=='struggling'||!Number.isFinite(detail.before)||!Number.isFinite(detail.after)||detail.before<0||detail.after>=0||detail.after!==g.acctBalance(org.accOp))return false;
  line=event.id+' | Operating balance review | Opening $'+detail.before+' | Closing $'+detail.after;
  conclusion='operating shortfall';
 }else return false;
 const net=Object.values(g.world.nets).find(n=>!n.player&&n.orgId===org.id);
 const m=net?.machines.find(m=>m.role==='server'&&!m.isRouter&&m.fs)||net?.machines.find(m=>m.personId===org.adminId&&!m.isRouter&&m.fs);
 if(!m)return false;
 const parent=getNode(m.fs,'/var'),old=getNode(m.fs,FIN_PATH);
 if(parent?.t!=='d'||old&&(old.t!=='f'||typeof old.c!=='string'||old.o!=='root'||old.p||old.x||old.financeReview!==true))return false;
 const content=(old?.c?old.c.split('\n'):[]).concat(line).slice(-16).join('\n');
 const n=old||put(m.fs,FIN_PATH,file(content,'root',false),g.clock.min);
 if(old)updateContent(n,content,g.clock.min);
 n.financeReview=true;
 const c={id:event.id,minute:event.m,org:org.id,ip:net.ip,lan:m.lan,report:event.text,family:detail.kind,conclusion,truth:detail.kind==='capital'?{kind:'capital',amount:detail.transaction.amount}:{kind:detail.kind,before:detail.before,after:detail.after},
  observation:{eventId:event.id,minute:event.m,path:FIN_PATH,line,kind:'accounting'},
  response:{eventId:event.id,minute:event.m,kind:'public report'},offered:false,status:'observed'};
 state(g).financials.unshift(c);trim(g);return !!lookup(g,c.id);
}
// Retained case reports originated as public events; never include private observations.
export function retainedPublicReport(g,id){const c=lookup(g,id);return c?{id:c.id,text:c.report,m:c.minute}:null;}
// Called only on the actual Dispatch article/detail rendering boundary.
export function observePublicReport(g,id,text){
 const event=publicEvent(g,id),archived=(g.s.news||[]).flatMap(e=>e.items||[]).find(it=>it.eventId===id),retained=retainedPublicReport(g,id);
 const publicText=event?.text||archived?.b||retained?.text;
 if(typeof publicText!=='string'||publicText!==text)return false;
 const s=state(g),existing=s.viewed.find(v=>v.id===id);
 if(existing?.text===text)return true;
 if(existing){existing.text=text;existing.eventMinute=event?.m??retained?.m??existing.minute;}
 else{s.viewed.unshift({id,minute:g.clock.min,eventMinute:event?.m??retained?.m??g.clock.min,text});if(s.viewed.length>128)s.viewed.length=128;}
 g.save?.();return true;
}
export function incidentReviewDoable(g,j){
 const c=lookup(g,j.eventId);if(!c?.response)return false;
 const {org,client,payer}=reviewClient(g,c);
 return !!(org&&client&&client.id===j.clientId&&payer===j.escrowSrc&&machine(g,c)&&j.escrow===j.reward);
}
export function worldReviewChoices(j){
 return REVIEW_HYPOTHESES[j.type===PERSONAL_REVIEW?'personal':j.type===FINANCIAL_REVIEW?'finance':'security'].filter(x=>x!=='inconclusive');
}
const labels={observation:'activity observation',response:'administrator response',accounting:'internal accounting record','loan notice':'borrower’s retained notice','public report':'public report'};
export function incidentReviewBrief(g,j){
 const c=lookup(g,j.eventId);
 if(!c)return 'Investigation record unavailable.';
 const when=fmt(c.minute),verified=j.verified||[];
 const missing=[c.observation,c.response].filter(e=>e&&!verified.some(v=>v.kind===e.kind));
 const base='Review '+c.id+' · '+when.date+' '+when.time+'. '+c.report+' Client email: '+j.clientEmail+'. Use Mail → Investigation contract submission, contract #'+j.id+', attach local evidence and enter visited event references. Allow time for a response before the deadline. The contract board also accepts direct submissions. ';
 if(missing.length){
  const experienced=cases(g).some(other=>other.id!==c.id&&reviewCategory(other)===reviewCategory(c)&&other.settlement?.outcome==='complete');
  const instructions=experienced?'Use the public report and relevant internal records at the organization named in the event or borrower environment. Compare the dated records with the reported event; do not assume the cause. ':c.borrower?'Review the borrower’s own retained notice from '+j.host+' ('+j.where+'), '+c.observation.path+', and the existing public report in The Dispatch. The notice documents a dated payment event, not fraud or current debt status. Submit a local copy or visited event reference. ':c.family?'Collect the internal accounting record from '+j.host+' ('+j.where+'), '+FIN_PATH+', and the public report in The Dispatch. Submit a readable local record path, or visit the relevant Dispatch article and submit its event reference '+c.id+'. ':'Collect the actual observation and administrator response from '+j.host+' ('+j.where+'), /var/system.log. Submit a readable local copy or transcription. ';
  return base+instructions+'Records may be submitted in either order. Still needed: '+missing.map(e=>labels[e.kind]).join(', ')+'. '+(!j.requestedRecord?'A trusted client may supply one retained record on request.':'Client-assisted record already requested.');
 }
 return base+'Submit the supported conclusion: '+worldReviewChoices(j).map(x=>'"'+x+'"').join(', ')+'. Report only what the records establish.';
}
export function refreshIncidentReviews(g){
 const s=state(g),hour=Math.floor(g.clock.min/60);
 if(s.lastHour===hour)return null;s.lastHour=hour;trim(g);
 if(g.s.busted||g.s.jobs.done<4)return null;
 const jobs=[...g.s.jobs.open,...g.s.jobs.active];
 for(const c of cases(g).sort((a,b)=>b.minute-a.minute||a.id.localeCompare(b.id))){
  const type=reviewType(c);
  if(jobs.some(j=>j.type===type)||c.offered||c.settlement||!c.response||g.clock.min-c.minute>AGE||g.clock.min<c.response.minute)continue;
  const net=g.world.nets[c.ip],m=machine(g,c),{org,client,payer,fundingOrg,sponsor}=reviewClient(g,c);
  if(!net||!m||!client?.accChk||!payer||!lineExists(m,c.observation.line,c.observation.path)||(!c.family&&!lineExists(m,c.response.line,c.response.path)))continue;
  if(jobs.some(j=>j.ip===net.ip&&(j.lan===m.lan||j.source==='incident-defense')))continue;
  const balance=g.acctBalance(payer),reward=Math.min(rewardCap(c),Math.floor(balance*.1/50)*50);
  if(!Number.isFinite(reward)||reward<rewardMin(c))continue;
  const j={id:g.s.nextId++,type,source:c.borrower?'world-personal':c.family?'world-finance':'world-incident',eventId:c.id,
   title:c.borrower?'Personal payment review: '+client.full:(c.family?'Financial review: ':'Incident review: ')+org.name,client:client.full,clientId:client.id,clientEmail:client.email,clientOrg:fundingOrg,targetOrg:c.borrower?null:org.id,targetId:m.personId||null,
   ip:net.ip,lan:m.lan,host:m.host,where:net.domain||net.ip,netType:net.type,sec:net.sec,
   currency:'fiat',reward,posted:g.clock.min,expires:g.clock.min+OFFER,duration:WORK,deadline:null,stage:0,negotiated:false,verified:[]};
  j.desc=incidentReviewBrief(g,j);g.fundContract(j,client.id,fundingOrg);
  if(j.escrow!==reward){g.refundContract(j);continue;}
  if(!offerJob(g.s.jobs,j)){g.refundContract(j);continue;}if(sponsor)c.sponsor=sponsor;c.offered=true;c.status='offered';return j;
 }
 return null;
}
// A relationship offers an alternative to remote discovery, not extra authority.
// At most one still-missing private record, from the actual commissioning admin.
export function requestReviewRecord(g,j){
 if(!isWorldReview(j)||!g.s.jobs.active.includes(j)||g.s.busted||g.clock.min>=j.deadline||!incidentReviewDoable(g,j))return {err:'No active investigation.'};
 if(j.requestedRecord)return {err:'The client has already supplied a record for this review.'};
 const trust=playerImpression(g,j.clientId);
 if(!trust||trust.trust<12||trust.familiarity<25)return {err:'The client is not sufficiently familiar with you to share an internal record.'};
 const c=lookup(g,j.eventId),m=machine(g,c),client=g.world.sim.people[j.clientId];
 const evidence=[c.observation,c.response].find(e=>e?.line&&!j.verified.some(v=>v.kind===e.kind)&&lineExists(m,e.line,e.path));
 if(!evidence||!client.email||!g.p.email)return {err:'No retained record is available for sharing.'};
 const result=g.sendEmail(client.email,g.p.email,'Review '+c.id+' — retained record',evidence.line+'\n\nThis is the retained '+labels[evidence.kind]+'. Save the attached record or a readable transcription and submit it with your other observation.',[{name:c.id+'-'+evidence.kind.replace(/[^a-z]+/g,'-')+'.txt',content:evidence.line,executable:false}]);
 if(!result.ok)return {err:'Client correspondence could not be delivered.'};
 j.requestedRecord=evidence.kind;j.desc=incidentReviewBrief(g,j);
 return {ok:true,message:'One retained record was sent to your webmail. Other evidence and a supported conclusion are still required.'};
}
function localEvidence(g,answer,expected){
 if(typeof answer!=='string'||answer.length>256||!expected?.line)return false;
 const s=localFileSession(g),path=normalize(answer.trim(),s.cwd,s.cwd);
 if(!path.startsWith(s.cwd+'/'))return false;
 const n=readSessionNode(g,s,path);
 return n?.t==='f'&&!n.x&&typeof n.c==='string'&&n.c.split(/\r?\n/).includes(expected.line);
}
function evidenceMatches(g,c,answer,expected,snapshot=null){
 if(expected.kind==='public report')return answer===c.id&&(snapshot?snapshot.visited.includes(c.id):state(g).viewed.some(v=>v.id===c.id));
 if(snapshot){const match=/^attachment:(\d+)$/.exec(answer),a=match&&snapshot.attachments[Number(match[1])];return !!a&&!a.executable&&typeof a.content==='string'&&a.content.split(/\r?\n/).includes(expected.line);}
 return localEvidence(g,answer,expected);
}
// Used only to schedule correspondence; never expose case or recipient eligibility to UI.
export function reviewMailContext(g,event,j,personId){
 const c=lookup(g,event||j?.eventId);
 if(c&&reviewClient(g,c).client?.id===personId)return !c.borrower;
 return Object.values(g.world.sim.orgs).some(o=>o.adminId===personId);
}
export function submitIncidentReview(g,j,answer,snapshot=null){
 if(!g.s.jobs.active.includes(j)||g.s.busted||g.clock.min>=j.deadline||!incidentReviewDoable(g,j))return {err:'Investigation unavailable.'};
 if(typeof answer!=='string'||answer.length>256)return {err:'Enter a record path or a conclusion.'};
 answer=answer.trim();
 const c=lookup(g,j.eventId);j.verified??=[];
 if(answer.toLowerCase()==='inconclusive'){
  if(evaluateReview(c,j.verified,'inconclusive')!=='partial')return {err:'At least one internal record must be verified for a limited settlement.'};
  const original=j.reward,reward=Math.min(200,Math.floor(original*.25));
  if(reward<1||!g.acct(j.escrowSrc)||!g.acct(g.s.fin.escrow)||!g.acct(g.p.accChk)||g.acctBalance(g.s.fin.escrow)<original)return {err:'Settlement funding unavailable.'};
  const refund=original-reward;
  if(refund>0&&!g.tx(g.s.fin.escrow,j.escrowSrc,refund,'Unused review escrow'))return {err:'Settlement refund unavailable.'};
  j.reward=reward;j.escrow=reward;j.stage=3;j.conclusion='inconclusive';j.outcome='partial';
  g.completeJob(j);
  return {ok:true,message:'Limited findings accepted. Review closed for $'+reward+'; the remaining escrow was returned.'};
 }
 if(j.stage<2){
  const expected=[c.observation,c.response].find(e=>e&&!j.verified.some(v=>v.kind===e.kind)&&evidenceMatches(g,c,answer,e,snapshot));
  if(!expected)return {err:'No new matching observation found. Check the record or public report reference.'};
  j.verified.push({kind:expected.kind,eventId:expected.eventId,minute:g.clock.min});
  j.stage=j.verified.length;j.desc=incidentReviewBrief(g,j);
  return {ok:true,message:'Record verified. '+(j.stage===2?'Submit your conclusion.':'One more observation required.')};
 }
 if(j.stage!==2||j.verified.length!==2)return {err:'Required observations are missing.'};
 if(evaluateReview(c,j.verified,answer.toLowerCase())!=='complete')return {err:'That conclusion is not established by the submitted records.'};
 j.stage=3;j.conclusion=answer.toLowerCase();j.outcome='complete';g.completeJob(j);
 return {ok:true,message:'Findings accepted. Review completed.'};
}
export function closeIncidentReview(g,j,status){
 const c=lookup(g,j.eventId);
 if(c){c.status=status;c.closed=g.clock.min;if(status==='completed'&&!c.settlement){c.settlement={minute:g.clock.min,amount:j.reward,conclusion:j.conclusion,route:'contract',outcome:j.outcome||'complete',verified:(j.verified||[]).map(v=>v.kind)};applyReviewConsequences(g,c);}}
}

// Only reports actually visited through the public browser; no hidden facts.
export function discoveredReports(g){
 return state(g).viewed.filter(v=>g.clock.min-v.minute<=AGE).map(v=>{const fallback=retainedPublicReport(g,v.id);return {id:v.id,text:v.text??fallback?.text,minute:v.eventMinute??fallback?.m??v.minute};}).filter(v=>typeof v.text==='string');
}
// A report may be offered directly to the relevant fictional organization.
// No Accomplice membership, prior jobs or external subsidy required.
export function submitIndependentReport(g,report,options={}){
 const snapshot=options.snapshot||null;
 if(g.s.busted||(!snapshot&&!g.livingOnline())||!g.p.email)return {err:'Connect to the network and set up email first.'};
 if(!report||typeof report.event!=='string'||typeof report.recipient!=='string'||typeof report.conclusion!=='string'||!Array.isArray(report.records)||report.records.length<1||report.records.length>8||report.records.some(x=>typeof x!=='string'||x.length>256))return {err:'Provide an event, client email, conclusion and up to eight record references.'};
 const id=report.event.trim(),c=lookup(g,id);
 const observedAt=snapshot?.sent??g.clock.min;
 if(!c||!(snapshot?snapshot.visited.includes(id):state(g).viewed.some(v=>v.id===id))||observedAt-c.minute>AGE||observedAt<c.minute)return {err:'No current, visited public report matches that reference.'};
 const {org,client,payer,sponsor}=reviewClient(g,c);
 if(!client?.email||client.email.toLowerCase()!==report.recipient.trim().toLowerCase())return {err:'The recipient is not the appropriate contact for this report.'};
 if([...g.s.jobs.open,...g.s.jobs.active].some(j=>j.source==='incident-defense'&&j.eventId===id))return {err:'An authorized incident follow-up is already assigned to this event. Submit an independent review after it closes.'};
 if(c.settlement||c.status==='completed'||c.status==='independent completed'||c.status==='independent partial')return {err:'This event has already been settled.'};
 if(g.s.jobs.active.some(j=>isWorldReview(j)&&j.eventId===id))return {err:'You already accepted the related contract. Submit findings through Contracts.'};
 const conclusion=report.conclusion.trim().toLowerCase();
 const records=[...new Set(report.records.map(x=>x.trim()))];
 const evidence=[c.observation,c.response].filter(e=>e&&records.some(a=>evidenceMatches(g,c,a,e,snapshot)));
 const outcome=evaluateReview(c,evidence,conclusion),full=outcome==='complete',partial=outcome==='partial';
 if(!full&&!partial)return {err:'The report does not establish that conclusion. Corroborate the records or explicitly report an inconclusive finding.'};
 if(!payer||!g.acct(payer)||!g.acct(g.p.accChk))return {err:'Client payment account unavailable.'};
 const open=g.s.jobs.open.find(j=>isWorldReview(j)&&j.eventId===id);
 const ownEscrow=open?.escrowSrc===payer?open.escrow||0:0;
 const available=g.acctBalance(payer)+ownEscrow;
 const reward=Math.min(full?rewardCap(c):c.borrower?100:200,Math.floor(available*.1/50)*50);
 if(!Number.isFinite(reward)||reward<(full?rewardMin(c):100))return {err:'The client cannot fund this report at present.'};
 if(open){removeJob(g.s.jobs,open);g.refundJob(open,'superseded by independent report');}
 if(g.acctBalance(payer)<reward||!g.tx(payer,g.p.accChk,reward,'Independent report '+id))return {err:'Client funding unavailable.'};
 if(sponsor)c.sponsor=sponsor;c.offered=true;c.status=full?'independent completed':'independent partial';c.closed=g.clock.min;
 c.settlement={minute:g.clock.min,amount:reward,conclusion,route:'independent',outcome:full?'complete':'partial',verified:evidence.map(e=>e.kind)};
 applyReviewConsequences(g,c);
 const body=(full?'The report is supported by the retained records.':'The limited findings are useful, but do not establish a complete explanation.')+' Payment: $'+reward+'. This event is settled.';
 if(!options.mail)g.sendEmail(client.email,g.p.email,'Report decision — '+id,body);
 return {ok:true,outcome:full?'complete':'partial',amount:reward,message:body};
}

// Apply a single bounded, fact-based downstream response only after settlement.
// Anonymous contract work never creates civilian or alias identity linkage.
function applyReviewConsequences(g,c){
 const settlement=c.settlement;if(!settlement||settlement.effect)return;
 const {client}=reviewClient(g,c),m=machine(g,c),net=g.world.nets[c.ip],full=settlement.outcome==='complete';
 settlement.effect='recorded';
 if(settlement.route==='independent'&&client)recordInvestigationImpression(g,client.id,full);
 if(full&&!c.family&&net&&m){
  const rng=new RNG('review-followup:'+g.s.seed+':'+c.id);
  if(g.patchService(net,m,rng)){settlement.effect='maintenance';g.revalidateJobs();}
 }
 if(m){
  const text=c.id+' | '+(full?'Verified review retained':'Limited findings retained')+(settlement.effect==='maintenance'?' | Follow-up service maintenance completed':'');
  // No private findings or reporter identity included in public notices.
  retainLine(g,m,'/var/review-receipts.log',text,'reviewReceipt');
 }
 g.recordEvent('review',0,full?'A verified investigation was retained by its client.':'Limited investigation findings were retained by their client.',false,null,c.id);
}


// Civilian employment inquiries. Retain only the two income postings around
// an actual departure. No bank account numbers or other customers' records.
// The book is a projection of successful bank transfers. Reserves and returns
// are shown for reconciliation, but neither is revenue or earned payroll.
export function bookReview(g,tx,label,inquiryId){
 book(g,tx,'income',label,inquiryId);
 const books=state(g).books;
 books.reviews=(books.reviews||0)+1;
}
export function book(g,tx,kind,label,inquiryId){
 const s=state(g),b=s.books??={income:0,wages:0,days:[],rows:[]};
 const day=Math.floor(tx.t/DAY);
 if(b.days[0]?.day!==day)b.days.unshift({day,income:0,wages:0});
 b.days=b.days.filter(x=>x.day>day-7);
 if(kind==='income')b.paidWork=(b.paidWork||0)+1;
 if(kind==='income'||kind==='wages'){
  b[kind]+=tx.amount;b.days[0][kind]+=tx.amount;
 }
 b.rows.unshift({minute:tx.t,id:tx.id,kind,label,amount:tx.amount,...(inquiryId?{inquiryId}:{})});
 if(b.rows.length>40)b.rows.length=40;
}
export function practiceBooks(g){
 const s=g.s.investigations,b=s?.books,day=Math.floor(g.clock.min/DAY);
 const days=Array.from({length:7},(_,i)=>b?.days.find(x=>x.day===day-i)||{day:day-i,income:0,wages:0}).filter(x=>x.day>=0);
 return {days,rows:b?.rows||[],income:b?.income||0,wages:b?.wages||0,held:s?.office?.coordinator?.held||0};
}
// Keep the case reference on the player's copy only, including outbound
// messages. It is never part of the text or attachments shared with a client.
export function sendInquiryMail(g,id,from,to,...args){
 const result=g.sendEmail(from,to,...args);
 if(result.ok){
  const copy=to===g.p.email?result.msg:from===g.p.email?g.p.sent.at(-1):null;
  if(copy)copy.inquiryId=id;
 }
 return result;
}
export function inquiryMail(g,id){
 if(!id)return [];
 return [...g.p.mail,...g.p.sent].filter(m=>m.inquiryId===id).reverse().sort((a,b)=>b.t-a.t);
}
export function payCases(g){return g.s.investigations?.payCases||[];}
// Rental reconciliation uses the same desk and capacity, but never enters payroll referrals.
export function inquiryList(g){
 const jobs=payCases(g),r=g.s.rentReview;
 return r?[...jobs,r]:jobs;
}
export function payStatus(g,c){
 if(c.paid!=null)return 'Paid';
 if(g.clock.min>=c.until||!g.world.sim.people[c.person])return 'Expired';
 return c.accepted!=null?'Active':'Available';
}
// Recommendations expire and are earned only by a settled private review.
function recommend(g,s,p,pending,next){
 const now=g.clock.min;
 if(!s.recommendations?.length||s.payCases.some(c=>c.referred&&payStatus(g,c)==='Available'))return false;
 const ref=s.recommendations.find(x=>x.person!==p.id&&x.paid<=now&&now<x.paid+30*DAY&&
   (p.contacts||[]).includes(x.person)&&g.world.sim.people[x.person]&&(playerImpression(g,x.person)?.trust||0)>0);
 if(!ref)return false;
 const fee=s.practice?.live?s.practice.fee:ref.fee;
 const budget=40+new RNG(g.s.seed+':referral:'+pending.id).int(0,20)-Math.round(4*(p.persona?.frugality??.5));
 if(fee>budget||g.acctBalance(p.accChk)<fee+200)return false;
 if(!sendInquiryMail(g,pending.id,'requests@citydirectory.net',g.p.email,'Recommended review · '+pending.id,
  'A previous client passed your name along. Their contact needs a deposit review and has agreed to $'+fee+'. Accept within three days to receive the records.\n\ncitydirectory.net/inquiries?id='+pending.id).ok)return false;
 addCase(g,{...pending,next,fee,referred:true,until:now+3*DAY});
 s.recommendations=s.recommendations.filter(x=>x!==ref);
 return true;
}
export function employmentRound(g,income){
 const s=state(g),now=g.clock.min,sim=g.world.sim;
 if(s.payRound===now)return;
 s.payRound=now;
 const list=s.payCases??=[];
 // Placement precedes the next payroll. Only the first matching credit can
 // prompt this client to return. Never infer a paycheck from salary alone.
 for(const prior of leadCases(g).slice()){
  const a=prior.application;
  // The hiring round follows payroll. Keep only the actual assistance credit
  // from the day of placement, then wait for the new employer's first payment.
  if(prior.community&&a?.awaitingPay&&now===a.started){
   const row=income.get(prior.person);
   if(row&&!row.org&&row.minute===now)prior.next=row;
   else a.awaitingPay=false;
   continue;
  }
  if(!a?.awaitingPay||now<=a.started)continue;
  const next=income.get(prior.person),p=sim.people[prior.person];
  if(!next&&now<a.started+3*DAY)continue;
  a.awaitingPay=false;
  if(!p||next?.org!==a.org||next.minute<=a.started||g.acctBalance(p.accChk)<prior.fee+120||
     g.personByEmail(p.email)?.personId!==p.id)continue;
  const id=prior.id+'-R';
  if(!prior.next)continue;
  if(!sendInquiryMail(g,id,p.email,g.p.email,id+' · My first paycheck',
   prior.community?'Thanks for the lead. Can you compare my first take-home pay with my last assistance deposit? I can pay $'+prior.fee+'. I’ll send the records if you accept.\n\ncitydirectory.net/inquiries?id='+id+'\n\n'+p.full:
   'That lead worked out. Could you compare my new take-home pay with the assistance payment you checked for me? I can pay the same $'+prior.fee+' fee. I’ll send both records if you accept.\n\ncitydirectory.net/inquiries?id='+id+'\n\n'+p.full).ok)continue;
  addCase(g,{id,person:p.id,repeat:prior.id,openingTeam:a.team,listed:a.sent,placement:!!prior.community,first:prior.next,next,fee:prior.fee,until:now+3*DAY});
 }
 const ad=s.practice;
 if(ad)ad.leads=ad.leads.filter(x=>x.until>now);
 // Match a later actual deposit, even if the client has changed jobs again.
 for(const pending of s.departures||[]){
  const p=sim.people[pending.person],next=income.get(pending.person);
  if(!p||!next||next.minute<=pending.first.minute||next.org===pending.first.org||
    !p.email||g.personByEmail(p.email)?.personId!==p.id||g.acctBalance(p.accChk)<300)continue;
  if(list.some(c=>c.person===p.id))continue;
  if(list.filter(c=>payStatus(g,c)==='Active').length>=caseLimit(g))break;
  if(list.some(c=>!c.direct&&!c.repeat&&!c.referred&&payStatus(g,c)==='Available')){
   if(recommend(g,s,p,pending,next))continue;
   // Only unmatched residents can independently seek out an advertised service.
   if(ad?.live&&ad.leads.length<8&&!ad.leads.some(x=>x.person===p.id))
    ad.leads.push({...pending,next,until:now+4*DAY});
   continue;
  }
  if(ad)ad.leads=ad.leads.filter(x=>x.person!==p.id);
  addCase(g,{...pending,next,fee:36,until:now+4*DAY});
 }
 s.departures=[];
 const facts=g.s.worldEvents?.facts||[];
 for(let i=facts.length-1;i>=0;i--){
  const fact=facts[i];
  if(fact.m<now)break;
  if(fact.kind!=='employment.ended'||fact.m!==now)continue;
  const person=fact.subject.id,p=sim.people[person],first=income.get(person);
  if(!p||p.age<18||!first||first.org!==fact.organization.id)continue;
  if(!p.employer){
   p.searchStarted=now;
   const friend=(p.contacts||[]).map(id=>sim.people[id]).find(q=>q?.email&&q.id!==person&&g.personByEmail(q.email)?.personId===q.id);
   if(friend&&p.email&&g.personByEmail(p.email)?.personId===p.id)
    g.sendEmail(p.email,friend.email,'Looking for work','I finished at '+first.source+' today. If you hear of an opening, could you send it my way? I’m putting off big purchases for a bit.\n\n'+p.full);
  }
  if(s.departures.length<16)s.departures.push({id:'PI-'+fact.id.slice(3),person,event:fact.id,first,formerRole:fact.data?.role,revision:fact.revision});
 }
}
export function payDocuments(c){
 if(c.rental)return [
  {name:'rent-posting.txt',content:fmt(c.minute).long+' '+fmt(c.minute).time+' | '+c.place+'\nGarage advance | '+c.ref+' | $'+c.amount},
  {name:'rent-terms.txt',content:c.place+'\nDaily rent $'+c.daily+' | Electricity billed separately.\nDivide the posted advance by the daily rent to confirm the number of days covered.'}
 ];
 const rows=[c.first,c.next];
 return [
  {name:c.id+'-statement.txt',content:'Posting | Reference | Credit | Tax withheld\n'+rows.map(x=>fmt(x.minute).long+' '+fmt(x.minute).time+' | '+x.ref+' | $'+x.amount+' | $'+x.tax).join('\n')},
  {name:c.id+'-employment.txt',content:(c.repeat?(c.placement?'Employment lead ':'Previous review ')+c.repeat:'Separation '+c.event)+' | '+fmt(c.first.minute).long+' '+fmt(c.first.minute).time+' | '+c.first.source+'\nRemittance advice by reference\n'+rows.slice().sort((a,b)=>a.source.localeCompare(b.source)).map(x=>x.ref+' | '+x.source).join('\n')}
 ];
}
export function payAction(g,action,f){
 const c=inquiryList(g).find(x=>x.id===f.id),p=c&&g.world.sim.people[c.person];
 if(!p||g.s.busted||g.saveDisabled||!g.livingFullInternet()||g.personByEmail(p.email)?.personId!==p.id)return 'Case unavailable.';
 const status=payStatus(g,c);
 if(action==='pi-accept'&&status==='Available'){
  if(inquiryList(g).filter(x=>payStatus(g,x)==='Active').length>=caseLimit(g))return 'Finish an active case before accepting another.';
  if(g.acctBalance(p.accChk)<c.fee)return 'Client funds unavailable.';
  if(c.rental){
   if(!sendInquiryMail(g,c.id,p.email,g.p.email,c.id+' · Rent reconciliation',
    'I have your advance, but my ledger is missing the prepaid term. Please check the attached records and send the posting reference and days covered. You have my permission to use these extracts.\n\ncitydirectory.net/inquiries?id='+c.id+'\n\n'+p.full,payDocuments(c)).ok)return 'Mail delivery failed.';
   c.accepted=g.clock.min;
   return 'Rental records delivered to Mail.';
  }
  if(!sendInquiryMail(g,c.id,p.email,g.p.email,c.id+' · Deposit review',
    (c.repeat?'I need the difference between my first paycheck after tax and my earlier assistance deposit.':'I left '+c.first.source+' and need to document the first deposit after my departure. Please match the posting to its sender and report how much remained after tax.')+' I authorize you to review the two attached extracts.\n\ncitydirectory.net/inquiries?id='+c.id+'\n\n'+p.full,payDocuments(c)).ok)return 'Mail delivery failed.';
  c.accepted=g.clock.min;c.until=g.clock.min+3*DAY;
  return 'Client authorization and two records delivered to Mail.';
 }
 if(action!=='pi-file'||status!=='Active')return 'This request is no longer available.';
 if(c.rental){
  if(String(f.ref).trim().toLowerCase()!==c.ref||String(f.days??'').trim()!==String(c.amount/c.daily))return 'Check the posting reference and divide the advance by the daily rent.';
  const tx=g.acctBalance(p.accChk)>=c.fee&&g.tx(p.accChk,g.p.accChk,c.fee,'Rent reconciliation '+c.id);
  if(!tx)return 'Client payment unavailable. The case remains open.';
  bookReview(g,tx,'Rent review '+c.id,c.id);
  c.paid=g.clock.min;
  recordInvestigationImpression(g,p.id,true);
  const request=offerIntroduction(g);
  return 'Ledger confirmed. $'+c.fee+' deposited in checking.'+(request?' The Employment Desk has a request for a '+request.formerRole+' opening. See inquiries leads or citydirectory.net/openings.':'');
 }
 const row=c.next;
 const delta=row.amount-row.tax-(c.first.amount-c.first.tax);
 if(c.repeat&&String(f.change??'').trim()!==String(delta))return 'Check the difference. Subtract the earlier net payment from the new net payment.';
 if(String(f.ref).trim().toLowerCase()!==row.ref.toLowerCase()||f.finding!==(row.org?'new':'assistance')||String(f.net).trim()!==String(row.amount-row.tax))
  return 'The finding does not match the records. Check the date, sender and amount after tax.';
 const credit=g.acctBalance(p.accChk)>=c.fee&&g.tx(p.accChk,g.p.accChk,c.fee,'Private inquiry '+c.id);
 if(!credit)return 'Client payment unavailable. The case remains open.';
 bookReview(g,credit,(c.repeat?'Return':c.referred?'Referral':c.direct?'Direct':'Review')+' '+c.id,c.id);
 c.paid=g.clock.min;
 recordInvestigationImpression(g,p.id,true);
 const s=state(g);
 s.recommendations=[{person:p.id,paid:c.paid,fee:c.fee},...(s.recommendations||[]).filter(x=>x.person!==p.id&&c.paid-x.paid<30*DAY)].slice(0,32);
 const ask=!row.org&&!p.employer&&p.age>=20&&p.age<=67&&c.formerRole&&c.revision===p.employmentRevision;
 if(ask)c.leadUntil=g.clock.min+7*DAY;
 if(c.repeat&&p.employer===row.org&&row.org&&(playerImpression(g,p.id)?.trust||0)>=4){
  c.contact={until:g.clock.min+7*DAY,org:row.org};
 }
 const invitation=c.contact?'\n\nThanks for getting me here. If you’re taking on business clients, check in with me this week. I can ask about introductions at work.\ncitydirectory.net/inquiries?id='+c.id:ask?'\n\nI’m still looking for work as a '+c.formerRole+'. If you see a place hiring this week, send me a lead. Please keep my statement between us.\ncitydirectory.net/inquiries?id='+c.id:'';
 sendInquiryMail(g,c.id,p.email,g.p.email,c.id+' · Finding accepted','Your report confirmed the deposit from '+row.source+'. I’ve transferred $'+c.fee+' for your work.'+invitation+'\n\n'+p.full);
 return 'Finding accepted. $'+c.fee+' deposited into checking.'+(c.contact?' Client invited a follow-up. Use inquiries checkin '+c.id+' or reopen the case.':'');
}

// Public employer listings are independent of private requests and case records.
export function jobOpenings(g){
 return Object.values(g.world.sim.orgs).filter(o=>o.cash>0&&o.employees.length<o.sizeTarget&&Object.keys(o.roles||{}).length)
  .map(o=>({id:o.id,name:o.name,domain:o.domain,roles:Object.keys(o.roles).sort()}))
  .sort((a,b)=>a.name.localeCompare(b.name));
}
export function searchOpenings(listings,query){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return listings.filter(o=>{
  const text=[o.name,o.domain,...o.roles].join(' ').toLowerCase();
  return terms.every(term=>text.includes(term));
 });
}
// A single opt-in placement request. Until a lead is sent, the ordinary
// labor market continues without reservations or changes to resident state.
function offerIntroduction(g){
 if(g.s.communityLead)return;
 const openings=jobOpenings(g);
 const roles=['cashier','stock','clerk','support','receptionist','driver'].filter(role=>openings.filter(o=>o.roles.includes(role)).length>=2);
 const candidates=Object.values(g.world.sim.people).filter(p=>!p.employer&&p.age>=20&&p.age<=60&&
  p.jobSearchUntil>g.clock.min&&p.email&&p.id!==g.s.rentReview.person&&g.personByEmail(p.email)?.personId===p.id);
 if(!roles.length||!candidates.length)return;
 const random=new RNG(g.s.seed+':community-lead'),p=random.pick(candidates);
 return g.s.communityLead={id:'JOB-01',community:true,person:p.id,formerRole:random.pick(roles),
  revision:p.employmentRevision,leadUntil:g.clock.min+3*DAY,fee:24};
}
export function leadCases(g){
 const jobs=payCases(g);
 return g.s.communityLead?[...jobs,g.s.communityLead]:jobs;
}
export function matchingOpenings(g,c){
 return wantsLead(g,c)?jobOpenings(g).filter(o=>fits(c,o)):[];
}
export function wantsLead(g,c){
 const p=g.world.sim.people[c.person];
 return !!((c.paid!=null||c.community)&&c.leadUntil>g.clock.min&&p&&!p.employer&&p.employmentRevision===c.revision&&!c.application?.pending);
}
const fits=(c,o)=>o.id!==c.first?.org&&o.roles.includes(c.formerRole);
export function forwardOpening(g,f){
 const c=leadCases(g).find(x=>x.id===f.id);
 if(g.s.busted||g.saveDisabled||!g.livingFullInternet()||!c||!wantsLead(g,c))return 'No open request for a lead.';
 const o=matchingOpenings(g,c).find(x=>x.id===f.org);
 if(!o)return 'That employer is no longer a match. Check the latest openings.';
 return deliverLead(g,c,o)?'Lead sent to '+g.world.sim.people[c.person].full+'. Check Mail after the next hiring round.':'Could not deliver this lead.';
}
// Capture only the membership shown on a reachable public Team page.
export function teamListing(g,o){
 if(!o||!hostingStatus(g,o.domain).ok||o.employees.length>64)return null;
 return o.employees.map(id=>g.world.sim.people[id]).filter(Boolean)
  .map(p=>({ref:p.id.toUpperCase(),name:p.full})).sort((a,b)=>a.ref.localeCompare(b.ref));
}
function deliverLead(g,c,o){
 const p=g.world.sim.people[c.person];
 if(g.personByEmail(p.email)?.personId!==p.id||
   !sendInquiryMail(g,c.id,g.p.email,p.email,'Opening at '+o.name,'I saw your line of work listed at '+o.name+'. Take a look at '+o.domain+' when you get a chance.').ok)return false;
 rememberIntroduction(p,g.clock.min,'openingReceived');
 c.application={org:o.id,name:o.name,team:teamListing(g,g.world.sim.orgs[o.id]),sent:g.clock.min,pending:true,status:'Awaiting the next hiring round'};
 return true;
}
export function reviewOpenings(g){
 for(const c of leadCases(g)){
  const a=c.application;
  if(!a?.pending||Math.floor(a.sent/DAY)>=Math.floor(g.clock.min/DAY))continue;
  a.pending=false;
  const p=g.world.sim.people[c.person];
  if(!p)continue;
  const o=jobOpenings(g).find(x=>x.id===a.org&&fits(c,x));
  if(p.employer||p.employmentRevision!==c.revision)a.status='My work situation changed before the interview.';
  else if(!o)a.status='The opening at '+a.name+' closed before I could get in.';
  else {
   const r=new RNG(g.s.seed+':placement:'+c.id+':'+o.id);
   const hired=g.employPerson(p,g.world.sim.orgs[o.id],r,c.formerRole);
   a.status=hired?'I joined '+o.name+' as '+p.role+'. Thanks for the lead.':'I couldn’t take the position at '+o.name+'.';
   if(hired){
    a.started=g.clock.min;a.awaitingPay=true;
    recordInvestigationImpression(g,p.id,true);
   }
  }
  rememberIntroduction(p,g.clock.min,a.started!=null?'placement':'closedLead');
  if(g.personByEmail(p.email)?.personId===p.id)sendInquiryMail(g,c.id,p.email,g.p.email,'Re: Opening at '+a.name,a.status+'\n\n'+p.full);
 }
}

// The assistant researches public roles on a per-delivery contract. A separate
// practice rule routes the result to the client without sharing their records.
export const leadRate=8,shiftRate=3,termDays=7;
const today=g=>Math.floor(g.clock.min/DAY);
export function caseLimit(g){
 const a=g.s.investigations?.office?.coordinator;
 return a&&a.last===today(g)&&a.last>a.start?3:2;
}
function releaseTerm(g,office){
 const a=office.coordinator;
 if(a.held){
  const src=g.s.fin.escrow;
  const tx=g.acctBalance(src)>=a.held&&g.tx(src,g.p.accChk,a.held,'Unused coordination reserve');
  if(!tx)return 'Refund unavailable. Contract unchanged.';
  book(g,tx,'refund','Unused shifts');
 }
 office.coordinator=null;office.version++;
 return office.coordStatus='Term ended. $'+a.held+' returned to checking. Accepted reviews stay open.';
}
export function coordinatorRound(g){
 const office=g.s.investigations?.office,a=office?.coordinator,day=today(g);
 if(!a||day<=a.last||g.s.busted||g.saveDisabled)return;
 const p=g.world.sim.people[a.worker];
 if(!p||!g.acct(p.accChk)||p.accChk===g.p.accChk){releaseTerm(g,office);return;}
 const shifts=Math.min(termDays,day-a.start)-(a.last-a.start);
 if(shifts>0){
  const amount=shifts*shiftRate,src=g.s.fin.escrow;
  const tx=amount<=a.held&&g.acctBalance(src)>=amount&&g.tx(src,p.accChk,amount,'Case coordination · '+p.full);
  if(!tx){office.coordStatus='Shift payment unavailable.';return;}
  a.last+=shifts;a.held-=amount;
  book(g,tx,'wages','Coordination · '+shifts+' shift'+(shifts===1?'':'s'));
  office.log.unshift({id:tx.id,minute:tx.t,name:p.full,employer:'Case coordination',amount:tx.amount});
  if(office.log.length>30)office.log.length=30;
  office.total+=tx.amount;
  office.coordStatus=p.full+' · '+(a.last-a.start)+' of '+termDays+' shifts paid.';
  const active=payCases(g).filter(c=>payStatus(g,c)==='Active').sort((x,y)=>x.until-y.until);
  if(day===a.last&&(active.length||!a.held)){
   const lines=active.map(c=>c.id+' · '+fmt(c.until).long+' '+fmt(c.until).time+' · citydirectory.net/inquiries?id='+c.id);
   if(!a.held)lines.push('Last shift today. Tomorrow the limit returns to two. Your accepted cases stay open.');
   g.sendEmail('requests@citydirectory.net',g.p.email,'Case desk · '+fmt(g.clock.min).date,lines.join('\n'));
  }
 }
 if(day>a.start+termDays)releaseTerm(g,office);
}
export function assistants(g){
 const sim=g.world.sim;
 return sim.order.map(id=>sim.people[id]).filter(p=>p.age>=20&&p.age<=67&&!p.employer&&p.accChk&&
  p.id!==g.s.investigations?.office?.worker&&p.id!==g.s.investigations?.office?.coordinator?.worker&&
  p.email&&g.personByEmail(p.email)?.personId===p.id&&!payCases(g).some(c=>c.person===p.id)).slice(0,5);
}
export function staffingAction(g,action,f){
 if(!g.livingFullInternet()||g.s.busted||g.saveDisabled)return 'Connect to City Directory first.';
 const s=state(g),office=s.office??={version:0,log:[],total:0};
 if(String(f.version)!==String(office.version))return 'Staffing changed. Refresh this page.';
 if(action==='coord-end'&&office.coordinator)return releaseTerm(g,office);
 if(action==='coord-hire'){
  const worker=assistants(g).find(p=>p.id===f.person),amount=termDays*shiftRate;
  if(!worker||office.coordinator)return 'Choose an available coordinator.';
  const tx=g.acctBalance(g.p.accChk)>=amount&&g.tx(g.p.accChk,g.s.fin.escrow,amount,'Case coordination reserve');
  if(!tx)return 'Checking cannot cover the $'+amount+' reserve.';
  book(g,tx,'reserve','Coordinator term');
  office.coordinator={worker:worker.id,start:today(g),last:today(g),held:amount};
  office.version++;
  return office.coordStatus=worker.full+' starts tomorrow. $'+amount+' reserved.';
 }
 if(action==='staff-end'&&office.worker){
  office.version++;office.worker=null;office.left=0;
  return office.status='Contract ended. Pending applications stay in review.';
 }
 const worker=assistants(g).find(p=>p.id===f.person),count=Number(f.count);
 if(action!=='staff-hire'||office.worker||!worker||!Number.isInteger(count)||count<1||count>5)return 'Select an available assistant and one to five leads.';
 if(g.acctBalance(g.p.accChk)<leadRate)return 'Checking cannot cover the first lead.';
 office.version++;office.worker=worker.id;office.left=count;
 office.start=Math.floor(g.clock.min/DAY);
 return office.status=worker.full+' starts next day. Spending limit $'+count*leadRate+'.';
}
export function staffRound(g){
 const office=g.s.investigations?.office,day=Math.floor(g.clock.min/DAY);
 if(!office?.worker||g.s.busted||g.saveDisabled||day<=office.start||office.last===day)return;
 office.last=day;
 const p=g.world.sim.people[office.worker];
 if(!p||!p.accChk||!g.s.fin.accounts[p.accChk]||p.accChk===g.p.accChk){
  office.worker=null;office.left=0;office.version++;office.status='Assistant unavailable. Contract ended.';return;
 }
 const waiting=payCases(g).filter(c=>wantsLead(g,c)&&!c.assisted&&c.person!==p.id).sort((a,b)=>a.leadUntil-b.leadUntil);
 if(!waiting.length){office.status='No outstanding requests. No charge.';return;}
 const orgs=g.world.sim.orgs;
 const room=o=>orgs[o.id].sizeTarget-orgs[o.id].employees.length;
 const offers=jobOpenings(g).sort((a,b)=>room(b)-room(a));
 for(const c of waiting){
  const offer=offers.find(o=>fits(c,o)&&o.id!==c.application?.org);
  if(!offer)continue;
  if(g.acctBalance(g.p.accChk)<leadRate){office.status='Waiting for $'+leadRate+' in checking.';return;}
  if(!Number.isSafeInteger(g.acctBalance(p.accChk)+leadRate)||!deliverLead(g,c,offer)){
   office.status='Delivery unavailable. No charge.';return;
  }
  const tx=g.tx(g.p.accChk,p.accChk,leadRate,'Lead research · '+p.full);
  if(!tx){
   office.worker=null;office.left=0;office.version++;
   office.status='Payment failed. Contract suspended.';return;
  }
  c.assisted=true;
  book(g,tx,'wages','Lead '+c.id,c.id);
  office.log.unshift({id:tx.id,minute:tx.t,name:p.full,employer:offer.name,amount:tx.amount,caseId:c.id});
  office.log.length=Math.min(office.log.length,30);
  office.total+=tx.amount;office.left--;
  office.status=p.full+' found an opening at '+offer.name+'. Lead delivered.';
  if(!office.left){office.worker=null;office.version++;office.status+=' Spending limit reached.';}
  sendInquiryMail(g,c.id,'requests@citydirectory.net',g.p.email,'Research desk · '+c.id,
    office.status+' Checking charged $'+tx.amount+'. '+office.left+' authorized deliveries left.\n\ncitydirectory.net/staff');
  return;
 }
 office.status='No matching openings today. No charge.';
}

// Police records desk. A citation substantiates the public chronology only.
// The civic finding and anonymous attribution remain under registry authority.
export const dispatchHost=g=>String(g.world.sim.town).toLowerCase().replace(/[^a-z0-9]+/g,'')+'.news';
export function dispatchArchive(g){
 return (g.s.investigations?.incidents||[]).filter(c=>c.minute<=g.clock.min&&g.clock.min-c.minute<=AGE)
  .map(({id,minute,report})=>({id,minute,report}));
}
export function policeDocket(g){
 const retained=g.s.investigations?.incidents||[];
 return Object.values(g.s.civic?.cases||{}).filter(c=>c.status==='closed'&&c.source?.kind==='civic.review'&&
   c.minute<=g.clock.min&&g.clock.min<c.minute+10*DAY&&
   retained.some(r=>r.id===c.id&&r.report===c.report&&r.minute===c.minute))
   .sort((a,b)=>b.minute-a.minute).slice(0,12);
}
export function fileChronology(g,f){
 if(g.s.busted||g.saveDisabled||!g.livingFullInternet())return 'Full city access required.';
 const c=policeDocket(g).find(x=>x.source.id===f.docket);
 if(!c||c.citation)return 'This review is no longer open.';
 const id=String(f.ref||'').trim().toUpperCase();
 const viewed=discoveredReports(g).find(x=>x.id===id);
 if(!viewed)return 'Open the matching Dispatch report before citing it.';
 if(id!==c.id||viewed.text!==c.report||viewed.minute!==c.minute)return 'That report does not match this case.';
 const delay=c.response?String(Math.floor(c.response.minute)-Math.floor(c.minute)):'none';
 if(String(f.delay||'').trim().toLowerCase()!==delay)return 'Check the elapsed minutes across both dates. Use none if no response was logged.';
 if(f.finding!=='unattributed')return 'The retained records do not identify a person.';
 const route=f.route??'desk';
 if(!['desk','dispatch'].includes(route))return 'Choose desk or dispatch.';
 const share=route==='dispatch';
 if(share&&(g.s.investigations?.pressQueue?.length||0)>=12)return 'The next edition is full. File with the desk only or wait for the morning edition.';
 const tx=g.tx(g.s.fin.extWorld,g.p.accChk,55,'Police records review '+c.source.id);
 if(!tx)return 'The civic payment could not be processed.';
 bookReview(g,tx,'Police '+c.id);
 c.citation={minute:g.clock.min,report:id,response:c.response?.id||null,fee:tx.amount,route};
 // Copy only the public reference, headline and verified timing. Keep the
 // source, internal records and payment out of the newspaper.
 if(share)(state(g).pressQueue??=[]).push({ref:id,headline:viewed.text,delay,submitted:g.clock.min});
 const receipt=share?'A public timeline will run in the next Dispatch. Your name will be withheld.':'Filed with the records desk only.';
 g.sendEmail('records@citydirectory.net',g.p.email,'Chronology accepted · '+id,
  'We received your chronology for '+id+'. The record does not identify a person. We transferred $55 to checking. '+receipt+'\n\ncitydirectory.net/police');
 g.recordEvent('review',0,'Police records desk accepted an incident chronology.',false,{org:c.org},c.id);
 return 'Citation filed. $55 deposited into checking. Attribution remains unresolved. '+receipt;
}


// A classified is a standing offer. No client evidence appears on the ad.
function addCase(g,c){
 const list=state(g).payCases??=[];
 const keep=c=>c.contact&&!c.contact.closed&&c.contact.until>g.clock.min;
 list.unshift(c);
 if(list.length>10){
  const i=list.findLastIndex(x=>['Paid','Expired'].includes(payStatus(g,x))&&!x.application?.pending&&!x.application?.awaitingPay&&!wantsLead(g,x)&&!keep(x));
  if(i>=0)list.splice(i,1);
  // Allow a short overflow for open leads, never displace a queued interview.
  else if(list.length>20){
   const closed=list.findLastIndex(x=>!keep(x)&&x.paid!=null&&!x.application?.pending&&!x.application?.awaitingPay);
   if(closed>=0)list.splice(closed,1);
  }
 }
}
export function updatePractice(g,action,f){
 if(g.s.busted||g.saveDisabled||!g.livingFullInternet())return {err:'Full internet access required.'};
 const s=state(g),old=s.practice;
 if(String(f.version||'0')!==String(old?.version||0))return {err:'Listing changed. Open it again.'};
 if(action==='practice-close'){
  if(!old?.live)return {err:'Listing already closed.'};
  old.live=false;old.version++;old.leads=[];
  return {message:'Ad withdrawn. Current quotes remain valid.'};
 }
 const name=String(f.name||'').trim(),fee=Number(f.fee);
 if(!name||name.length>48||/[\x00-\x1f]/.test(name)||!Number.isInteger(fee)||fee<20||fee>60)
  return {err:'Use a business name and a whole fee of $20–60.'};
 s.practice={name,fee,live:true,posted:g.clock.min,version:(old?.version||0)+1,leads:old?.leads||[],views:0,requests:0};
 return {message:'Published '+name+' on City Directory.'};
}
export function considerPractice(g,p,minute){
 const ad=g.s.investigations?.practice;
 if(!ad?.live||!ad.leads.length||ad.posted>minute||g.s.busted||g.saveDisabled||
   Math.floor(minute/60)!==Math.floor(g.clock.min/60))return false;
 const x=ad.leads.find(q=>q.person===p.id&&q.until>g.clock.min);
 if(!x||g.personByEmail(p.email)?.personId!==p.id)return false;
 const day=Math.floor(minute/DAY),list=payCases(g);
 if(x.seen===day||list.some(c=>c.person===p.id||c.direct&&payStatus(g,c)==='Available')||
    list.filter(c=>payStatus(g,c)==='Active').length>=caseLimit(g))return false;
 x.seen=day;ad.views++;
 const trust=playerImpression(g,p.id)?.trust||0;
 const budget=28+new RNG(g.s.seed+':quote:'+x.id).int(0,31)-Math.round(10*(p.persona?.frugality??.5))+Math.min(8,trust);
 if(ad.fee>budget||g.acctBalance(p.accChk)<ad.fee+200)return true;
 const message='A resident requested a deposit review through '+ad.name+' at your listed fee of $'+ad.fee+'. Accept to receive authorized records.\n\ncitydirectory.net/inquiries?id='+x.id;
 if(!sendInquiryMail(g,x.id,'requests@citydirectory.net',g.p.email,'Private request · '+x.id,message).ok)return true;
 ad.leads=ad.leads.filter(q=>q!==x);ad.requests++;
 addCase(g,{...x,direct:ad.name,fee:ad.fee,until:g.clock.min+3*DAY});
 return true;
}
