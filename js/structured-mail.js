import {dueItems} from './due-queue.js';
// Structured Mail uses typed intents, never parsing free-form prose.
// All files, people, timing and transactions belong to the fictional world.
import {DAY,dateOf,fmt} from './clock.js';
import {RNG} from './rng.js';
import {normalize,file,put,getNode} from './fs.js';
import {localFileSession,readSessionNode} from './file-access.js';
import {discoveredReports,isWorldReview,submitIndependentReport,submitIncidentReview,requestReviewRecord,reviewMailContext} from './investigations.js';

import {REVIEW_HYPOTHESES} from './review-truth.js';
export const CONCLUSIONS=[...new Set(Object.values(REVIEW_HYPOTHESES).flat())];
const field=(key,label,kind='text',options=null)=>({key,label,kind,options});
export const MAIL_INTENTS=Object.freeze({
 general:{label:'Custom / general correspondence',fields:[field('subj','Subject')],attachments:true},
 'investigation.submit':{label:'Investigation findings',reference:d=>d.event,validate:d=>/^EV-[1-9][0-9]*$/.test(d.event)&&d.conclusion?'':'Enter the event reference and select a conclusion.',body:d=>'I am submitting findings for '+d.event+'. Conclusion: '+d.conclusion+'.',requiresEvidence:()=>true,fields:[field('event','Public event reference'),field('conclusion','Conclusion','select',CONCLUSIONS),field('references','Public event references (one per line)','textarea')],attachments:true,
  run(g,q){return submitIndependentReport(g,{event:q.data.event,recipient:q.to,conclusion:q.data.conclusion,records:q.snapshot.records},{snapshot:q.snapshot,mail:true});}},
 'contract.submit':{label:'Investigation contract submission',reference:d=>'#'+d.contract,validate:d=>!validContract(d.contract)?'Enter a contract number.':!d.mode||d.mode==='final findings'&&(!d.conclusion||d.conclusion==='inconclusive')?'Select a submission type and a supported final conclusion (or limited findings).':'',body:d=>'I am submitting '+d.mode+' for contract #'+d.contract+(d.mode==='final findings'?'. Conclusion: '+d.conclusion:'')+'.',requiresEvidence:d=>d.mode==='supporting evidence',fields:[field('contract','Contract number'),field('mode','Submission type','select',['supporting evidence','final findings','limited findings']),field('conclusion','Conclusion','select',CONCLUSIONS),field('references','Public event references (one per line)','textarea')],attachments:true,
  run(g,q){const j=matchingJob(g,q);if(!j)return {err:'The contract is no longer active or this is not its client.'};
   if(q.data.mode==='final findings'&&q.data.conclusion==='inconclusive')return {err:'Select limited findings to close an inconclusive review.'};
   let accepted=0;
   for(const a of q.snapshot.records){for(let pass=0;pass<2&&j.stage<2;pass++){const r=submitIncidentReview(g,j,a,q.snapshot);if(!r.ok)break;accepted++;}}
   if(q.data.mode==='supporting evidence')return accepted?{ok:true,message:'Evidence received. '+j.desc}:{err:'No new matching evidence in this submission.'};
   const r=submitIncidentReview(g,j,q.data.mode==='limited findings'?'inconclusive':q.data.conclusion,q.snapshot);
   if(r.ok&&!g.s.jobs.active.includes(j)&&q.data.mode!=='limited findings')r.message+=' Payment: '+g.rewardText(j)+'.';
   else if(r.err&&accepted)r.err+=' '+accepted+' supporting record(s) verified; the contract remains active.';
   return r;
  }},
 'contract.request-record':{label:'Request supporting documentation',reference:d=>'#'+d.contract,validate:d=>validContract(d.contract)?'':'Enter a contract number.',body:d=>'Please provide a retained supporting record for contract #'+d.contract+'.',fields:[field('contract','Contract number')],attachments:false,
  run(g,q){const j=matchingJob(g,q);return j?requestReviewRecord(g,j):{err:'No matching active investigation.'};}}
});
const validContract=v=>/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v));
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const lines=v=>clean(v,2048).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
const state=g=>g.s.structuredMail??={next:1,pending:[]};
export function mailReviewStatus(g,msg){
 const id=msg?.structured?.requestId;if(!Number.isSafeInteger(id))return null;
 const pending=g.s.structuredMail?.pending?.find(q=>q.id===id);
 if(pending){const due=fmt(pending.at);return 'Awaiting review — '+due.date+' '+due.time;}
 const result=g.s.structuredMail?.completed?.find(q=>q.id===id);
 if(result)return result.ok?'Review processed — see Inbox for details.':'Review declined — see Inbox for details.';
 return 'Request no longer pending.';
}
function matchingJob(g,q){
 const j=g.s.jobs.active.find(j=>j.id===Number(q.data.contract)&&isWorldReview(j));
 return j&&j.clientEmail?.toLowerCase()===q.to.toLowerCase()?j:null;
}
export function attachmentPaths(g){
 const s=localFileSession(g),home=readSessionNode(g,s,s.cwd);
 if(!home||home.t!=='d')return [];
 // Do not expose names below unreadable folders.
 const out=[];let inspected=0;function visit(n,path,depth=0){if(out.length>=120||inspected>=1000||depth>24)return;for(const [name,child] of Object.entries(n.c||{})){
  if(out.length>=120||++inspected>1000)break;const p=path+'/'+name;if(!readSessionNode(g,s,p))continue;
  if(child.t==='d')visit(child,p,depth+1);else if(child.t==='f')out.push(p);
 }}visit(home,s.cwd);return out;
}
export function captureAttachments(g,paths){
 if(!Array.isArray(paths)||paths.length>6)return {err:'Attach up to six virtual files.'};
 const s=localFileSession(g),attachments=[],seen=new Set();let size=0;
 for(const raw of paths){
  if(typeof raw!=='string'||raw.length>256)return {err:'Invalid attachment path.'};
  const path=normalize(raw,s.cwd,s.cwd);
  if(!path.startsWith(s.cwd+'/'))return {err:'Attachments must be readable local files in your home folder.'};
  if(seen.has(path))continue;seen.add(path);
  const n=readSessionNode(g,s,path);
  if(n?.t!=='f'||typeof n.c!=='string')return {err:'Attachment unavailable: '+raw};
  size+=n.c.length;
  if(n.c.length>32768||size>65536)return {err:'Attachments exceed the message size limit (32K characters each, 64K total).'};
  attachments.push({name:path.split('/').at(-1),content:n.c,executable:!!n.x,source:path});
 }
 return {ok:true,attachments};
}
export function saveMailAttachment(g,attachment){
 if(g.s.busted||!attachment||typeof attachment.content!=='string'||attachment.content.length>32768)return {err:'Attachment unavailable.'};
 const s=localFileSession(g),name=String(attachment.name||'attachment.txt').replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,100);
 if(!name||['.','..','__proto__','constructor','prototype'].includes(name))return {err:'Invalid attachment name.'};
 const home=readSessionNode(g,s,s.cwd);if(home?.t!=='d'||home.o!==s.user)return {err:'Home folder unavailable.'};
 const folder=attachment.executable===true&&getNode(s.m.fs,s.cwd+'/Downloads')?.t==='d'?s.cwd+'/Downloads':s.cwd;
 let path=folder+'/'+name,number=1;while(getNode(s.m.fs,path)&&number<=99)path=folder+'/'+number+++'-'+name;
 if(getNode(s.m.fs,path))return {err:'No free filename.'};
 put(s.m.fs,path,file(attachment.content,s.user,false,attachment.executable===true),g.clock.min);
 g.save();return {ok:true,message:'Saved '+path};
}
export function mailDue(g,business,key,now=g.clock.min){
 const rng=new RNG('structured-mail:'+g.s.seed+':'+key),delay=rng.int(60,120);
 if(!business)return now+delay;
 const isBusinessDay=m=>{const d=dateOf(m).getUTCDay();return d!==0&&d!==6;};
 const day=Math.floor(now/DAY)*DAY,open=day+8*60,close=day+17*60;
 if(isBusinessDay(now)&&now>=open&&now<close)return now+delay;
 if(isBusinessDay(now)&&now<open)return open;
 let next=day+DAY;while(!isBusinessDay(next))next+=DAY;
 return next+8*60;
}
function readDraft(intent,f){
 const spec=MAIL_INTENTS[intent];if(!spec)return {err:'Unknown message purpose.'};
 const data={};
 for(const field of spec.fields){
  const value=clean(f[field.key],field.kind==='textarea'?2048:160);
  if(field.kind==='select'&&value&&!field.options.includes(value))return {err:'Invalid '+field.label+'.'};
  data[field.key]=value;
 }
 const error=spec.validate?.(data);if(error)return {err:error};
 return {ok:true,data};
}
export function composeBody(intent,data,comments){
 const intro=MAIL_INTENTS[intent]?.body?.(data)||'';
 return [intro,data.references?'Public references: '+lines(data.references).join(', '):'',comments].filter(Boolean).join('\n\n');
}
export function sendPlayerMail(g,fields){
 if(g.s.busted||!g.livingOnline()||!g.p.email)return {err:'Connect to the network before sending.'};
 const intent=fields.intent||'general',spec=Object.hasOwn(MAIL_INTENTS,intent)?MAIL_INTENTS[intent]:null;
 if(!spec)return {err:'Unknown message purpose.'};
 const to=clean(fields.to,160),recipient=g.personByEmail(to);
 if(!recipient)return {err:'No account at that address.'};
 const draft=readDraft(intent,fields);if(!draft.ok)return draft;
 const data=draft.data,comments=clean(fields.body,2000);
 const paths=lines(fields.attachments);
 if(!spec.attachments&&paths.length)return {err:'This request does not accept attachments.'};
 const captured=captureAttachments(g,paths);if(!captured.ok)return captured;
 const attachments=captured.attachments;
 if(intent==='general'){
  if(!comments&&!attachments.length)return {err:'Enter a message or attach a file.'};
  const r=g.playerSendEmail(to,clean(data.subj,80),comments,attachments);
  if(r.ok)g.save();return r.ok?{ok:true,message:'Message sent.'}:{err:'Message not delivered.'};
 }
 if(recipient.personId==null)return {err:'Choose an NPC recipient for an actionable request.'};
 const refs=[...new Set(lines(data.references))];
 const visited=discoveredReports(g).map(x=>x.id);
 if(refs.some(x=>!/^EV-[1-9][0-9]*$/.test(x)||!visited.includes(x)))return {err:'Public references must be reports you have visited.'};
 if(refs.length+attachments.length>8)return {err:'Use at most eight evidence records.'};
 const records=[...attachments.map((a,i)=>'attachment:'+i),...refs];
 if(spec.requiresEvidence?.(data)&&!records.length)return {err:'Attach evidence or enter a visited public reference.'};
 const st=state(g);
 if(st.pending.length>=24)return {err:'Too many requests pending; wait for a response.'};
 const j=data.contract&&g.s.jobs.active.find(j=>j.id===Number(data.contract)&&isWorldReview(j));
 if(data.contract&&(!j||j.clientEmail?.toLowerCase()!==to.toLowerCase()))return {err:'Choose an active investigation and its client email.'};
 const eventId=data.event||j?.eventId,key=eventId?'event:'+eventId:'contract:'+data.contract;
 if(st.pending.some(q=>q.key===key||q.eventId===eventId))return {err:'A request for this reference is already pending.'};
 const business=reviewMailContext(g,data.event,j,recipient.personId);
 const at=mailDue(g,business,st.next);
 if(j&&at>=j.deadline)return {err:'The expected reply would arrive after this contract deadline. Use the existing contract submission route.'};
 const subject=spec.label+' — '+spec.reference(data),body=composeBody(intent,data,comments);
 const snapshot={sent:g.clock.min,records,attachments:attachments.map(a=>({...a})),visited:visited.filter(x=>x===eventId||refs.includes(x))};
 const res=g.sendEmail(g.p.email,to,subject,body,attachments,{intent,data:{...data},requestId:st.next});
 if(!res.ok)return {err:'Message not delivered.'};
 st.pending.push({id:st.next++,key,eventId,intent,data,to,npc:recipient.personId,subject,at,snapshot});
 g.save();const time=fmt(at);return {ok:true,message:'Request sent. Expected review '+time.date+' '+time.time+'.',at};
}
export function processStructuredMail(g){
 const st=g.s.structuredMail;if(!st?.pending?.length||g.s.busted)return;
 const due=dueItems(st.pending,g.clock.min,{limit:24});if(!due.length)return;
 for(const q of due){
  // Keep the case pinned until processing is complete.
  const spec=Object.hasOwn(MAIL_INTENTS,q.intent)?MAIL_INTENTS[q.intent]:null;
  const person=g.world.sim.people[q.npc],recipient=g.personByEmail(q.to);
  let result;
  if(!spec?.run||!person||recipient?.personId!==q.npc)result={err:'The recipient or request is no longer available.'};
  else result=spec.run(g,q);
  st.pending=st.pending.filter(x=>x.id!==q.id);
  st.completed??=[];st.completed.push({id:q.id,ok:!!result.ok,minute:g.clock.min});
  if(st.completed.length>128)st.completed.splice(0,st.completed.length-128);
  if(q.intent!=='contract.request-record'||!result.ok)g.sendEmail(person?.email||q.to,g.p.email,'Re: '+q.subject,result.err||result.message||'Request processed.');
 }
 g.save();
}
