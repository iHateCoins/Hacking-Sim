// Stackline: public GreyOS technical questions, practical guidance and references.
// Only documented GreyOS capabilities; no private files or unpublished NPC programs.
import { DAY } from './clock.js';
import { recordPlayerContact,recordRelationshipContact } from './relationships.js';
import { SYSTEM_INSTRUCTIONS, SYSTEM_GROUPS } from './program-library.js';
import { EXAMPLES } from './program-examples.js';
export const TECH_HOST='stackline.net';
export const TOPICS=Object.freeze({
 programming:{label:'Visual programming',title:'How do I start a visual program?',answer:'Open Developer Studio and choose an editable example project from the Example projects menu. Load Example Calculator to see inputs, arithmetic and a graphical interface. Run test before building an app.',guide:'examples'},
 resources:{label:'Hardware & resources',title:'How can I check which resource is limiting my computer?',answer:'Open Resource Monitor to inspect CPU, GPU, RAM and network use. In Developer Studio, Read computer resources returns a snapshot. Example Resource Dashboard shows how to present that information.',guide:'resources'},
 files:{label:'Files & organization',title:'Can a program create a report file?',answer:'Use Create text file for a new writable path, or Append text to file for an existing editable file. Normal permissions still apply. Check the instruction result before continuing.',guide:'create'},
 interfaces:{label:'Applications & interfaces',title:'How do I display results in a window?',answer:'Use Developer Studio to build an application interface. Bind a value or table component to a variable, and use a button to run the program. Example Software Inventory demonstrates a paginated table.',guide:'examples'},
 scheduling:{label:'Automation & scheduling',title:'How can I check scheduled application status?',answer:'Use Program Manager for saved schedules. List scheduled applications reads status and launch counts without exposing inputs. Read system time can provide a timestamp for a report.',guide:'scheduleList'},
 diagnostics:{label:'Diagnostics & maintenance',title:'Can an application report its own computer protection settings?',answer:'Read own protection status and Read own security audit return the existing protection settings and summary counts. They do not inspect other networks. Use the result fields to present a local maintenance checklist.',guide:'protectionAudit'}
});
const MAX_QUESTIONS=90, MAX_ANSWERS=10;
const own=(o,k)=>Object.hasOwn(o,k);
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const trait=(p,k)=>Number.isFinite(p.persona?.[k])?Math.max(0,Math.min(1,p.persona[k])):.5;
const dayOf=g=>Math.floor(g.clock.min/DAY);
export function initTechnical(g){
 if(!g.s.technical)g.s.technical={day:-1,nextId:1,questions:[],postDay:-1,postCount:0};
}
function addQuestion(g,author,topic,title,body,generated=false){
 const s=g.s.technical,q={id:s.nextId++,author,topic,title,body,minute:g.clock.min,generated,answers:[],accepted:null};
 s.questions.unshift(q);if(s.questions.length>MAX_QUESTIONS)s.questions.length=MAX_QUESTIONS;return q;
}
export function technicalStep(g){
 initTechnical(g);const s=g.s.technical,day=dayOf(g);if(s.day>=day)return;s.day=day;
 const sim=g.world.sim;
 const people=sim.order.map(id=>sim.people[id]).filter(p=>p?.full);
 const technical=people.filter(p=>sim.orgs[p.employer]?.kind==='tech'||/admin|engineer|developer|technician|it manager/i.test(p.role||''));
 const h=k=>hash(g.s.seed+'|stackline|'+day+'|'+k);
 const choose=(k,pool)=>{if(!pool.length)return null;let x=h(k)/4294967296*pool.reduce((n,p)=>n+.15+trait(p,'sociability'),0);for(const p of pool){x-=.15+trait(p,'sociability');if(x<0)return p;}return pool.at(-1);};
 // A question is a public authored post, not a mirror of private activity.
 const topics=Object.keys(TOPICS).filter(k=>!s.questions.some(q=>q.generated&&q.topic===k&&q.minute>=g.clock.min-21*DAY));
 if(topics.length&&people.length){
  const topic=topics[h('topic')%topics.length],t=TOPICS[topic],p=choose('ask',people);
  addQuestion(g,p.id,topic,t.title,'I would appreciate a practical GreyOS example or a reference to the relevant tool.',true);
 }
 // Reply to up to two recent unanswered questions on subsequent game days.
 // A custom question receives a category reference, not a claim it was solved.
 const pending=s.questions.filter(q=>q.minute<day*DAY&&q.minute>=g.clock.min-14*DAY&&!q.answers.some(a=>a.author!=='self')&&q.answers.length<MAX_ANSWERS);
 pending.sort((a,b)=>Number(b.author==='self')-Number(a.author==='self')||a.minute-b.minute||a.id-b.id);
 for(const q of pending.slice(0,2)){
  const p=choose('answer-'+q.id,technical.filter(p=>p.id!==q.author));if(!p)continue;
  const t=TOPICS[q.topic];if(!t)continue;
  q.answers.push({id:s.nextId++,author:p.id,body:q.generated?t.answer:'For this topic, this GreyOS reference may be useful. '+t.answer,guide:t.guide,minute:g.clock.min});
  if(q.author==='self'){recordPlayerContact(g,p.id,'technical','received');recordPlayerContact(g,p.id,'technical','answered');}
  else recordRelationshipContact(g,p.id,q.author,'comment');
 }
}
export function technicalAction(g,action,f={}){
 if(g.s.busted||!g.livingOnline())return {err:'Connect first.'};
 initTechnical(g);const s=g.s.technical,day=dayOf(g);
 const q=s.questions.find(q=>String(q.id)===String(f.id));
 if(action==='accept'){
  if(!q||q.author!=='self')return {err:'Only the question author can mark an answer.'};
  const a=q.answers.find(a=>String(a.id)===String(f.answer));
  if(!a||a.author==='self')return {err:'Choose a resident answer.'};
  q.accepted=q.accepted===a.id?null:a.id;return {ok:true,path:'/question/'+q.id};
 }
 if(action!=='ask'&&action!=='answer')return {err:'Unknown action.'};
 const body=clean(f.body,1200);
 if(!body)return {err:'Enter a message.'};
 if(s.postDay!==day){s.postDay=day;s.postCount=0;}
 if(s.postCount>=6)return {err:'Daily posting limit reached.'};
 if(action==='answer'){
  if(!q||q.answers.length>=MAX_ANSWERS)return {err:'Question unavailable or full.'};
  q.answers.push({id:s.nextId++,author:'self',body,minute:g.clock.min});s.postCount++;
  if(q.author!=='self')recordPlayerContact(g,q.author,'technical','received');
  return {ok:true,path:'/question/'+q.id};
 }
 const title=clean(f.title,100),topic=f.topic;
 if(!title||!own(TOPICS,topic))return {err:'Choose a topic and enter a question title.'};
 const n=addQuestion(g,'self',topic,title,body);s.postCount++;return {ok:true,path:'/question/'+n.id};
}
export function technicalReferences(){
 return Object.entries(SYSTEM_GROUPS).map(([group,ids])=>({group,items:ids.filter(id=>own(SYSTEM_INSTRUCTIONS,id)).map(id=>({id,...SYSTEM_INSTRUCTIONS[id]}))}));
}
export function technicalReference(id){return own(SYSTEM_INSTRUCTIONS,id)?SYSTEM_INSTRUCTIONS[id]:null;}
export function technicalExamples(){return Object.entries(EXAMPLES);}

export function technicalPurposeQuestion(g,p,kind){
 initTechnical(g);const s=g.s.technical,minute=g.clock.min;
 const topic=kind==='upgradeRam'||kind==='upgradeCondition'?'resources':kind==='promotion'?'programming':null;
 if(!topic||s.questions.some(q=>q.author===p.id&&q.topic===topic&&q.minute>=minute-21*DAY))return false;
 const t=TOPICS[topic];addQuestion(g,p.id,topic,t.title,'I would appreciate a practical GreyOS example or reference.',true);return true;
}
