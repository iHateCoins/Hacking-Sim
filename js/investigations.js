// M24 world-backed investigation contracts. All sources are virtual simulation records.
// Capture observations at the event boundary, never on demand for a contract.
import {DAY,fmt} from './clock.js';
import {publicEvent} from './world-events.js';
import {getNode,normalize,file,put,updateContent} from './fs.js';
import {localFileSession,readSessionNode} from './file-access.js';
import {playerImpression} from './relationships.js';

export const INCIDENT_REVIEW='incidentReview', FINANCIAL_REVIEW='financialReview';
export const isWorldReview=j=>j?.type===INCIDENT_REVIEW||j?.type===FINANCIAL_REVIEW;
const CAP=48, AGE=14*DAY, OFFER=5*DAY, WORK=3*DAY, MIN_REWARD=250;
const FIN_PATH='/var/finance-review.log';
function state(g){
 const s=g.s.investigations??={incidents:[],lastHour:-1};
 s.incidents??=[];s.financials??=[];s.viewed??=[];return s;
}
const cases=g=>{const s=state(g);return [...s.incidents,...s.financials];};
const lookup=(g,id)=>cases(g).find(x=>x.id===id);
const machine=(g,c)=>g.world.nets[c.ip]?.machines.find(m=>m.lan===c.lan);
const lineExists=(m,line,path='/var/system.log')=>{
 const n=m?.fs&&getNode(m.fs,path);return typeof line==='string'&&!!line&&n?.t==='f'&&typeof n.c==='string'&&n.c.split('\n').includes(line);
};
const pinned=(g,id)=>[...g.s.jobs.open,...g.s.jobs.active].some(j=>isWorldReview(j)&&j.eventId===id);
function trim(g){
 const s=state(g);
 for(const key of ['incidents','financials']){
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
 state(g).incidents.unshift({id:event.id,minute:event.m,org:net.orgId,ip:net.ip,lan:m.lan,report:event.text,
  observation:{eventId:event.id,minute:event.m,path:'/var/system.log',line,kind:'observation'},response:null,offered:false,status:'observed'});
 trim(g);return !!lookup(g,event.id);
}
export function recordIncidentResponse(g,id,event,net,m,line){
 const c=lookup(g,id);
 if(!c||c.family||c.response||event?.kind!=='admin'||event.cause!==id||c.ip!==net.ip||c.lan!==m.lan||!lineExists(m,line))return false;
 c.response={eventId:event.id,minute:event.m,path:'/var/system.log',line,kind:'response'};
 c.status='response recorded';return true;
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
 const c={id:event.id,minute:event.m,org:org.id,ip:net.ip,lan:m.lan,report:event.text,family:detail.kind,conclusion,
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
 const c=lookup(g,j.eventId),org=c&&g.world.sim.orgs[c.org],client=g.world.sim.people[j.clientId];
 return !!(c?.response&&org&&client&&org.adminId===client.id&&machine(g,c)&&j.escrow===j.reward);
}
export function worldReviewChoices(j){
 return j.type===FINANCIAL_REVIEW?['capital received','cash recovery','fraud confirmed']:['confirmed breach','documented response','identified actor'];
}
const labels={observation:'activity observation',response:'administrator response',accounting:'internal accounting record','public report':'public report'};
export function incidentReviewBrief(g,j){
 const c=lookup(g,j.eventId);
 if(!c)return 'Investigation record unavailable.';
 const when=fmt(c.minute),verified=j.verified||[];
 const missing=[c.observation,c.response].filter(e=>e&&!verified.some(v=>v.kind===e.kind));
 const base='Review '+c.id+' · '+when.date+' '+when.time+'. '+c.report+' ';
 if(missing.length){
  const instructions=c.family?'Collect the internal accounting record from '+j.host+' ('+j.where+'), '+FIN_PATH+', and the public report in The Dispatch. Submit a readable local record path, or visit the relevant Dispatch article and submit its event reference '+c.id+'. ':'Collect the actual observation and administrator response from '+j.host+' ('+j.where+'), /var/system.log. Submit a readable local copy or transcription. ';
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
  const type=c.family?FINANCIAL_REVIEW:INCIDENT_REVIEW;
  if(jobs.some(j=>j.type===type)||c.offered||c.settlement||!c.response||g.clock.min-c.minute>AGE||g.clock.min<c.response.minute)continue;
  const net=g.world.nets[c.ip],m=machine(g,c),org=g.world.sim.orgs[c.org],client=org&&g.world.sim.people[org.adminId];
  if(!net||!m||!client?.accChk||!org.accOp||!lineExists(m,c.observation.line,c.observation.path)||(!c.family&&!lineExists(m,c.response.line,c.response.path)))continue;
  if(jobs.some(j=>j.ip===net.ip&&j.lan===m.lan))continue;
  const balance=g.acctBalance(org.accOp),reward=Math.min(800,Math.floor(balance*.1/50)*50);
  if(!Number.isFinite(reward)||reward<MIN_REWARD)continue;
  const j={id:g.s.nextId++,type,source:c.family?'world-finance':'world-incident',eventId:c.id,
   title:(c.family?'Financial review: ':'Incident review: ')+org.name,client:client.full,clientId:client.id,clientEmail:client.email,clientOrg:org.id,targetOrg:org.id,targetId:m.personId||null,
   ip:net.ip,lan:m.lan,host:m.host,where:net.domain||net.ip,netType:net.type,sec:net.sec,
   currency:'fiat',reward,posted:g.clock.min,expires:g.clock.min+OFFER,duration:WORK,deadline:null,stage:0,negotiated:false,verified:[]};
  j.desc=incidentReviewBrief(g,j);g.fundContract(j,client.id,org.id);
  if(j.escrow!==reward){g.refundContract(j);continue;}
  g.s.jobs.open.push(j);c.offered=true;c.status='offered';return j;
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
 const result=g.sendEmail(client.email,g.p.email,'Review '+c.id+' — retained record',evidence.line+'\n\nThis is the retained '+labels[evidence.kind]+'. Save a readable transcription and submit it with your other observation.');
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
function evidenceMatches(g,c,answer,expected){
 if(expected.kind==='public report')return answer===c.id&&state(g).viewed.some(v=>v.id===c.id);
 return localEvidence(g,answer,expected);
}
export function submitIncidentReview(g,j,answer){
 if(!g.s.jobs.active.includes(j)||g.s.busted||g.clock.min>=j.deadline||!incidentReviewDoable(g,j))return {err:'Investigation unavailable.'};
 if(typeof answer!=='string'||answer.length>256)return {err:'Enter a record path or a conclusion.'};
 answer=answer.trim();
 const c=lookup(g,j.eventId);j.verified??=[];
 if(answer.toLowerCase()==='inconclusive'){
  if(!j.verified.some(v=>v.kind!=='public report'))return {err:'At least one internal record must be verified for a limited settlement.'};
  const original=j.reward,reward=Math.min(200,Math.floor(original*.25));
  if(reward<1||!g.acct(j.escrowSrc)||!g.acct(g.s.fin.escrow)||!g.acct(g.p.accChk)||g.acctBalance(g.s.fin.escrow)<original)return {err:'Settlement funding unavailable.'};
  const refund=original-reward;
  if(refund>0&&!g.tx(g.s.fin.escrow,j.escrowSrc,refund,'Unused review escrow'))return {err:'Settlement refund unavailable.'};
  j.reward=reward;j.escrow=reward;j.stage=3;j.conclusion='inconclusive';j.outcome='partial';
  g.completeJob(j);
  return {ok:true,message:'Limited findings accepted. Review closed for $'+reward+'; the remaining escrow was returned.'};
 }
 if(j.stage<2){
  const expected=[c.observation,c.response].find(e=>e&&!j.verified.some(v=>v.kind===e.kind)&&evidenceMatches(g,c,answer,e));
  if(!expected)return {err:'No new matching observation found. Check the record or public report reference.'};
  j.verified.push({kind:expected.kind,eventId:expected.eventId,minute:g.clock.min});
  j.stage=j.verified.length;j.desc=incidentReviewBrief(g,j);
  return {ok:true,message:'Record verified. '+(j.stage===2?'Submit your conclusion.':'One more observation required.')};
 }
 if(j.stage!==2||j.verified.length!==2)return {err:'Required observations are missing.'};
 if(answer.toLowerCase()!==(c.conclusion||'documented response'))return {err:'That conclusion is not established by the submitted records.'};
 j.stage=3;j.conclusion=answer.toLowerCase();j.outcome='complete';g.completeJob(j);
 return {ok:true,message:'Findings accepted. Review completed.'};
}
export function closeIncidentReview(g,j,status){
 const c=lookup(g,j.eventId);
 if(c){c.status=status;c.closed=g.clock.min;if(status==='completed')c.settlement={minute:g.clock.min,amount:j.reward,conclusion:j.conclusion,route:'contract',outcome:j.outcome||'complete',verified:(j.verified||[]).map(v=>v.kind)};}
}

// Only reports actually visited through the public browser; no hidden facts.
export function discoveredReports(g){
 return state(g).viewed.filter(v=>g.clock.min-v.minute<=AGE).map(v=>{const fallback=retainedPublicReport(g,v.id);return {id:v.id,text:v.text??fallback?.text,minute:v.eventMinute??fallback?.m??v.minute};}).filter(v=>typeof v.text==='string');
}
// A report may be offered directly to the relevant fictional organization.
// No Accomplice membership, prior jobs or external subsidy required.
export function submitIndependentReport(g,report){
 if(g.s.busted||!g.livingOnline()||!g.p.email)return {err:'Connect to the network and set up email first.'};
 if(!report||typeof report.event!=='string'||typeof report.recipient!=='string'||typeof report.conclusion!=='string'||!Array.isArray(report.records)||report.records.length<1||report.records.length>8||report.records.some(x=>typeof x!=='string'||x.length>256))return {err:'Provide an event, client email, conclusion and up to eight record references.'};
 const id=report.event.trim(),c=lookup(g,id);
 if(!c||!state(g).viewed.some(v=>v.id===id)||g.clock.min-c.minute>AGE||g.clock.min<c.minute)return {err:'No current, visited public report matches that reference.'};
 const org=g.world.sim.orgs[c.org],client=org&&g.world.sim.people[org.adminId];
 if(!client?.email||client.email.toLowerCase()!==report.recipient.trim().toLowerCase())return {err:'The recipient is not the appropriate contact for this report.'};
 if(c.settlement||c.status==='completed'||c.status==='independent completed'||c.status==='independent partial')return {err:'This event has already been settled.'};
 if(g.s.jobs.active.some(j=>isWorldReview(j)&&j.eventId===id))return {err:'You already accepted the related contract. Submit findings through Contracts.'};
 const conclusion=report.conclusion.trim().toLowerCase();
 const records=[...new Set(report.records.map(x=>x.trim()))];
 const evidence=[c.observation,c.response].filter(e=>e&&records.some(a=>evidenceMatches(g,c,a,e)));
 const full=!!c.response&&evidence.length===2&&conclusion===(c.conclusion||'documented response');
 const partial=!full&&evidence.some(e=>e.line)&&conclusion==='inconclusive';
 if(!full&&!partial)return {err:'The report does not establish that conclusion. Corroborate the records or explicitly report an inconclusive finding.'};
 if(!org.accOp||!g.acct(org.accOp)||!g.acct(g.p.accChk))return {err:'Client payment account unavailable.'};
 const open=g.s.jobs.open.find(j=>isWorldReview(j)&&j.eventId===id);
 const ownEscrow=open?.escrowSrc===org.accOp?open.escrow||0:0;
 const available=g.acctBalance(org.accOp)+ownEscrow;
 const reward=Math.min(full?800:200,Math.floor(available*.1/50)*50);
 if(!Number.isFinite(reward)||reward<(full?MIN_REWARD:100))return {err:'The client cannot fund this report at present.'};
 if(open){g.s.jobs.open=g.s.jobs.open.filter(j=>j!==open);g.refundJob(open,'superseded by independent report');}
 if(g.acctBalance(org.accOp)<reward||!g.tx(org.accOp,g.p.accChk,reward,'Independent report '+id))return {err:'Client funding unavailable.'};
 c.offered=true;c.status=full?'independent completed':'independent partial';c.closed=g.clock.min;
 c.settlement={minute:g.clock.min,amount:reward,conclusion,route:'independent',verified:evidence.map(e=>e.kind)};
 const body=(full?'The report is supported by the retained records.':'The limited findings are useful, but do not establish a complete explanation.')+' Payment: $'+reward+'. This event is settled.';
 g.sendEmail(client.email,g.p.email,'Report decision — '+id,body);
 return {ok:true,outcome:full?'complete':'partial',amount:reward,message:body};
}
