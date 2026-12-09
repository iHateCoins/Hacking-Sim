import {hashStr} from '../js/rng.js';
// V14 first playable slice. Actual publication, not a simulated generation count.
// One author slot per day; model never controls decisions, credentials or balances.
import {residentCase,scheduledPublicCase} from './v12.js';
import {freshPublicPost} from './v12-writing.js';
import {refinedFlags,repeatFlag,finalFlags,finalMode} from './v14-quality.js';
import {groundedFlags,recordMetric,metricSummary} from './v14-policy.js';
import {immersionFlags,proceduralFallback} from './v13-queue.js';
const DAY=1440, HISTORY_DAYS=30, RETAIN=7;
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const pick=(a,key)=>a[hash(key)%a.length];
const dayOf=g=>Math.floor(g.clock.min/DAY);
const keyOf=(g,id,day,tag)=>g.s.seed+'|v14|'+day+'|'+id+'|'+tag;
const adult=p=>p&&p.age>=18;
const validContact=(g,p,id)=>id!==p.id&&adult(g.world.sim.people[id])&&!!g.world.sim.people[id].email&&p.contacts?.includes(id);
function chooseContact(p,contacts,key,day){
 const weight=id=>{const e=p.relationships?.[id];return e?1+Math.min(2,e.familiarity/50+e.trust/100)+Math.min(.5,Math.max(0,day-(e.lastContact??e.since)-3)/28):1;};
 let draw=hash(key)/4294967296*contacts.reduce((sum,id)=>sum+weight(id),0);
 return contacts.find(id=>(draw-=weight(id))<0)||contacts.at(-1);
}
const notes=[
 'Keep a short list of things to do rather than trying to remember everything.',
 'Sort old documents into folders. Keep anything important where I can find it.',
 'Compare options before replacing something that still works.',
 'Set aside time to catch up with people. A quick note is better than putting it off.',
 'Make a list before going shopping. Check what is already in the cupboard.',
 'Review the week, pick one priority, and leave some time for myself.',
 'Try keeping fewer windows open when working on the computer.',
 'Write down questions before making a decision.'
];
const mailNotes=[
 ['Checking in','How are things going? Just wanted to say hello.'],
 ['A quick note','Anything interesting going on lately? We should catch up sometime.'],
 ['Weekend thoughts','Hope you get a little time to yourself this weekend.'],
 ['Keeping in touch','Been meaning to ask how things are with you. Let me know when you have a moment.'],
 ['Hello','Hope all is well. No rush to write back.']
];
const publicNotes=[
 'What do you do to keep track of little tasks during a busy week?',
 'Anyone else prefer fixing things instead of replacing them?',
 'I like hearing about useful local websites. Any recommendations?',
 'A short list of priorities usually works better for me than a long one.',
 'What is one small habit that makes your day easier?',
 'Curious what people here enjoy doing away from the computer.',
 'I am always looking for a better way to organize notes.',
 'What makes a local business worth coming back to?'
];
const replies=['Keeping things simple usually helps.','That is worth thinking about.','I tend to prefer the practical option.','It depends on how much time you have.','I would like to hear what other people do.'];
export function homeDevices(g,fs){
 const map=new Map();
 for(const net of Object.values(g.world.nets))if(!net.player)for(const m of net.machines||[]){
  const p=g.world.sim.people[m.personId];
  if(m.role!=='home'||!adult(p)||map.has(p.id)||!m.fs)continue;
  const root=fs.getNode(m.fs,'/home/'+p.login+'/Desktop');
  if(root?.t==='d'&&root.o===p.login)map.set(p.id,{net,m,root,path:'/home/'+p.login+'/Desktop'});
 }
 return map;
}
// Optional writing is a separate, bounded layer over ordinary resident files.
// Never classify a file as disposable by filename alone. Existing routine
// work documents, programs, ordinary notes and protected records are baseline.
export const OPTIONAL_NOTE_CAP=5;
function noteRotationPlan(g,d,p){
 const generated=Object.entries(d.root.c).filter(([,n])=>n?.t==='f'&&n.npcWriting?.owner===p.id);
 const need=Math.max(0,generated.length-OPTIONAL_NOTE_CAP+1);
 if(!need)return [];
 // Conservatively pin all optional files on a machine with live offered or
 // assigned work. Retained evidence can outlive a contract; pin its exact path.
 const jobs=[...(g.s.jobs?.open||[]),...(g.s.jobs?.active||[])];
 if(jobs.some(j=>j.ip===d.net.ip&&(!j.lan||j.lan===d.m.lan)))return null;
 const inv=g.s.investigations||{},cases=[...(inv.incidents||[]),...(inv.financials||[]),...(inv.personal||[])];
 const evidence=new Set(cases.filter(q=>q.ip===d.net.ip&&q.lan===d.m.lan).flatMap(q=>[q.observation?.path,q.response?.path]).filter(Boolean));
 const safe=generated.filter(([name,n])=>n.o===p.login&&!n.p&&!n.x&&!n.playerDesktopEdit&&!n.npcDocument&&!n.npcPlanner&&!n.npcChecklist&&
  typeof n.c==='string'&&n.npcWriting.hash===hashStr(n.c)&&Number.isFinite(n.created)&&Number.isFinite(n.modified)&&
  /^(?:journal|planner|note-archive)-\d+\.txt$/.test(name)&&!evidence.has(d.path+'/'+name))
  .sort((a,b)=>a[1].created-b[1].created||a[0].localeCompare(b[0]));
 return safe.length>=need?safe.slice(0,need):null;
}
export function addNote(g,fs,devices,id,name,body,minute){
 const p=g.world.sim.people[id],d=devices.get(id);
 if(!d||!adult(p)||d.m.personId!==id||d.m.role!=='home'||g.world.nets[d.net.ip]!==d.net||!d.net.machines.includes(d.m)||fs.getNode(d.m.fs,d.path)!==d.root||d.root.o!==p.login||
  !/^(?:journal|planner|note-archive)-\d+\.txt$/.test(name)||typeof body!=='string'||!body.trim()||!Number.isFinite(minute)||fs.getNode(d.m.fs,d.path+'/'+name))return false;
 const rotate=noteRotationPlan(g,d,p);if(!rotate)return false;
 // Synchronous publication: validate and construct the replacement before
 // removing any old optional notes. No mutation on a protected/full desktop.
 const n=fs.file(body,p.login,false);n.npcWriting={owner:p.id,hash:hashStr(body)};
 fs.put(d.m.fs,d.path+'/'+name,n,minute);
 for(const [old,node] of rotate)if(d.root.c[old]===node)delete d.root.c[old];
 return true;
}
// Only fresh profiles. Historical flavor uses timeless interests, not invented past job/financial events.
export function seedDigitalHistory(g,fs){
 if(g.s.v14History)return g.s.v14History;
 const sim=g.world.sim,devices=homeDevices(g,fs),now=g.clock.min;
 let files=0,mails=0,posts=0,comments=0;
 for(const id of sim.order){
  const p=sim.people[id];if(!adult(p))continue;
  const k=keyOf(g,id,0,'history');
  for(let n=0;n<3;n++){
   const days=1+n*10+hash(k+n)%10;
   const minute=now-days*DAY;
   if(addNote(g,fs,devices,id,'note-archive-'+days+'.txt',pick(notes,k+'note'+n),minute))files++;
  }
  const contacts=(p.contacts||[]).filter(q=>validContact(g,p,q));
  if(!p.email||!contacts.length)continue;
  for(let n=0;n<2;n++){
   const q=sim.people[pick(contacts,k+'contact'+n)],t=now-(1+n*15+hash(k+'mail'+n)%15)*DAY;
   const [subj,body]=pick(mailNotes,k+'message'+n);
   if(!Array.isArray(q.mail)||q.mail.length>=24||(p.sent?.length||0)>=12)continue;
   const msg={from:p.email,to:q.email,subj,body:'Hi '+q.full.split(' ')[0]+',\n\n'+body,t,read:true};
   q.mail.unshift({...msg});(p.sent??=[]).unshift({...msg});mails++;
  }
 }
 // Existing profiles only, bounded by the real Consensus retention limit.
 const s=g.s.social,members=Object.keys(s?.profiles||{}).filter(id=>adult(sim.people[id]));
 if(s&&members.length){
  for(let d=1;d<=HISTORY_DAYS;d++)for(let n=0;n<4&&s.posts.length<180;n++){
   const k=keyOf(g,n,-d,'social'),id=pick(members,k);
   const post={id:s.nextId++,author:id,body:pick(publicNotes,k+'body'),minute:now-d*DAY-60-n*80,likes:[],comments:[]};
   const contacts=(sim.people[id].contacts||[]).filter(q=>q!==id&&members.includes(q));
   if(contacts.length){const author=pick(contacts,k+'reply');post.comments.push({author,body:pick(replies,k+'text'),minute:post.minute+30});comments++;}
   s.posts.push(post);posts++;
  }
  s.posts.sort((a,b)=>b.minute-a.minute||b.id-a.id);
  for(const id of members)s.profiles[id].joined=Math.min(s.profiles[id].joined??now,now-HISTORY_DAYS*DAY-360);
 }
 // Preserve undated legacy mail order, sort dated historical messages chronologically.
 for(const p of Object.values(sim.people))for(const list of [p.mail,p.sent])if(Array.isArray(list))list.sort((a,b)=>(a.t??now)-(b.t??now));
 return g.s.v14History={days:HISTORY_DAYS,files,mails,posts,comments};
}
function state(g){
 return g.s.v14Writing??={enabled:false,threads:6,day:null,slots:[],history:[],lastSlm:{},lastAny:{},attempted:0,rejected:0,busyMs:0};
}
export function settings(g){return state(g);}
function summary(g,s){
 const slm=s.slots.filter(r=>r.status==='slm').length,procedural=s.slots.filter(r=>r.status==='procedural').length,missed=s.slots.filter(r=>r.status==='missed').length;
 const population=g.world.sim.order.length,channels={};
 for(const r of s.slots){const a=channels[r.kind]??={slm:0,procedural:0,missed:0,pending:0};a[r.status]++;}
 return {channels,day:s.day,population,slm,procedural,combined:slm+procedural,slmPercent:100*slm/population,combinedPercent:100*(slm+procedural)/population,slmShare:slm+procedural?100*slm/(slm+procedural):0,missed,pending:s.slots.filter(r=>r.status==='pending').length,prepared:s.slots.filter(r=>r.status==='pending'&&r.draft).length,eligible:s.eligible??0,target:Math.ceil(population*.25),proceduralCap:Math.floor(population*.25),attempted:s.attempted,rejected:s.rejected,acceptedDrafts:s.acceptedDrafts??0,rejectionReasons:{...s.reasons},busyMs:s.busyMs};
}
function plan(g,s,devices,sources){
 const day=dayOf(g),sim=g.world.sim,now=g.clock.min;
 if(s.day===day)return;
 if(s.day!==null){
  for(const r of s.slots)if(r.status==='pending'){r.status='missed';delete r.draft;}
  s.history.push(summary(g,s));s.history=s.history.slice(-RETAIN);
 }
 const candidates=[],social=g.s.social,publicPosts=(social?.posts||[]).filter(post=>adult(sim.people[post.author])&&Object.hasOwn(social.profiles,post.author)&&freshPublicPost(post,now)&&post.comments.length<12).slice(0,48);
 for(const id of sim.order){
  const p=sim.people[id];if(!adult(p))continue;
  const contacts=(p.contacts||[]).filter(q=>validContact(g,p,q));
  const canMail=!!p.email&&contacts.length>0,canNote=devices.has(id);
  const canSocial=typeof sources.publishResidentWriting==='function'&&social&&Object.hasOwn(social.profiles,id);
  if(!canMail&&!canNote&&!canSocial)continue;
  const k=keyOf(g,id,day,'plan');
  // A modest public-writing share; people without a private channel can still participate.
  if(canSocial&&((!canMail&&!canNote)||(hash(k+'social')>>>16)%4===0)){
   const parents=publicPosts.filter(post=>post.author!==id&&!post.comments.some(x=>x.author===id));
   if(parents.length&&(hash(k+'kind')>>>16)%2===0)candidates.push({id,kind:'comment',postId:pick(parents,k+'parent').id});
   else candidates.push({id,kind:'post',topic:pick(publicNotes,k+'topic')});
   continue;
  }
  const useMail=canMail&&(!canNote||hash(k)%3!==0);
  candidates.push({id,kind:useMail?'email':(hash(k+'document')>>>16)%4===0?'planner':'journal',recipientId:useMail?chooseContact(p,contacts,k+'recipient',day):null});
 }
 // First prioritize residents without recent SLM or any creative writing, then seeded rotation.
 candidates.sort((a,b)=>(s.lastSlm[a.id]??-1e9)-(s.lastSlm[b.id]??-1e9)||(s.lastAny[a.id]??-1e9)-(s.lastAny[b.id]??-1e9)||hash(keyOf(g,a.id,day,'order'))-hash(keyOf(g,b.id,day,'order')));
 const count=Math.min(candidates.length,Math.ceil(sim.order.length*.5));
 const remaining=(day+1)*DAY-now;
 s.day=day;s.eligible=candidates.length;s.attempted=0;s.rejected=0;s.busyMs=0;s.reasons={};s.acceptedDrafts=0;
 s.slots=candidates.slice(0,count).map((c,i)=>({...c,key:day+':'+c.id,due:now+(i+1)*remaining/(count+1),status:'pending'}));
}
const signature=c=>JSON.stringify([c.identity,c.contextPacket,c.quotedMessage,c.quotedSpeaker,c.simulationEvidence.source]);
const channelOf={email:'Private email',journal:'Private journal',planner:'Personal planner note'};
function resolve(g,r,sources){
 try{
  const p=g.world.sim.people[r.id];if(!adult(p))return null;
  if(r.kind==='email'&&!validContact(g,p,r.recipientId))return null;
  const city={g,seed:g.s.seed,sources};
  if(r.kind==='post'||r.kind==='comment')return scheduledPublicCase(city,r.id,r);
  return residentCase(city,r.id,channelOf[r.kind],r.recipientId);
 }catch{return null;}
}
function publish(g,fs,devices,r,c,body,sources){
 if(!body?.trim()||!c)return false;
 const p=g.world.sim.people[r.id];
 if(r.kind==='email'){
  if(!validContact(g,p,r.recipientId)||!p.email)return false;
  const q=g.world.sim.people[r.recipientId];
  const subjects={lostJob:'Work update',foundJob:'New job',changedJob:'Work update',raise:'Good news from work',financialStrain:'Checking in',financialRecovery:'Checking in'};
  return g.sendEmail(p.email,q.email,subjects[c.simulationEvidence.source.event?.kind]||'Checking in',body).ok===true;
 }
 if(r.kind==='post'||r.kind==='comment')return sources.publishResidentWriting?.(g,{id:r.id,kind:r.kind,postId:r.postId,body})===true;
 if(r.kind!=='journal'&&r.kind!=='planner')return false;
 return addNote(g,fs,devices,r.id,r.kind+'-'+dayOf(g)+'.txt',body,g.clock.min);
}
// Bounded saved plan. Drafts are not visible until published; only unchanged optional writing may rotate at its cap.
export class LiveWriting{
 constructor(g,{fs,sources={},generate=null,clock=()=>performance.now(),promptMode=finalMode,onEvent=null}){
  this.g=g;this.fs=fs;this.sources=sources;this.generate=generate;this.clock=clock;this.active=null;this.devices=homeDevices(g,fs);this.fault='';this.generation=0;this.metrics={rows:[]};this.review=[];this.promptMode=promptMode;this.onEvent=onEvent;
 }
 snapshot(){const s=state(this.g);return {...summary(this.g,s),enabled:s.enabled,threads:s.threads,active:!!this.active,fault:this.fault,history:s.history.slice(),metrics:metricSummary(this.metrics)};}
 reviewSamples(){return this.review.slice();}
 emit(r,phase,detail={}){if(!this.onEvent)return;try{this.onEvent({minute:this.g.clock.min,slot:r.key,id:r.id,name:this.g.world.sim.people[r.id]?.full||r.id,kind:r.kind,phase,...detail});}catch{}}
 enable(value){const s=state(this.g);s.enabled=!!value;this.generation++;this.fault='';}
 setThreads(value){const s=state(this.g);if([1,2,3,4,6].includes(value)){s.threads=value;this.generation++;this.fault='';}}
 stop(){this.generation++;}
 // Called from gameplay clock, not a wall-clock scheduler. No inference wait in tick.
 pulse({allowed=false}={}){
  const g=this.g,s=state(g);
  if(!s.enabled||g.s.busted)return;
  if(s.day!==dayOf(g)){this.devices=homeDevices(g,this.fs);plan(g,s,this.devices,this.sources);}
  const now=g.clock.min,cap=Math.floor(g.world.sim.order.length*.25);
  let proc=s.slots.filter(r=>r.status==='procedural').length;
  for(const r of s.slots){
   if(r.status!=='pending'||r.due>now)continue;
   const c=resolve(g,r,this.sources),d=r.draft;delete r.draft;
   let ok=false;
   if(d&&c&&(signature(c)===d.signature||(!c.quotedMessage&&JSON.stringify([c.identity,c.contextPacket,c.simulationEvidence.source])===d.signature)))ok=publish(g,this.fs,this.devices,r,c,d.text,this.sources);
   if(ok){r.status='slm';s.lastSlm[r.id]=s.day;s.lastAny[r.id]=s.day;this.emit(r,'Published',{text:d.text});continue;}
   if(proc<cap&&c&&publish(g,this.fs,this.devices,r,c,proceduralFallback(c),this.sources)){
    r.status='procedural';proc++;s.lastAny[r.id]=s.day;
   }else r.status='missed';
   if(d)this.emit(r,'Draft not published',{flags:[r.status==='procedural'?'Procedural fallback':'Context or target unavailable']});
  }
  if(!allowed||!this.generate||this.active||this.fault)return;
  // Skip already imminent slots; procedural publishing handles those independently.
  const m=metricSummary(this.metrics),lead=Math.max(12,Math.ceil(m.meanMs/1000*1.5));
  const r=s.slots.find(r=>r.status==='pending'&&!r.draft&&!r.tried&&r.due>=now+lead)||s.slots.find(r=>r.status==='pending'&&!r.draft&&r.tried&&r.retry===true&&r.due>=now+lead*2);
  if(!r)return;
  const c=resolve(g,r,this.sources),corrective=r.retry===true;r.tried=true;r.retry=false;
  if(!c)return;
  const start=this.clock(),epoch=this.generation,day=s.day;
  s.attempted++;this.emit(r,corrective?'Retrying':'Generating',{context:c.contextPacket});
  this.active=(async()=>{
   try{
    const result=await this.generate({...c,promptMode:this.promptMode,corrective},s.threads);
    if(s.day!==day||this.generation!==epoch||!s.enabled){this.emit(r,'Cancelled');return;}
    if(result?.type==='error'){recordMetric(this.metrics,result,this.clock()-start);this.fault=result.message||'Inference failed';this.emit(r,'Error',{flags:[this.fault],ms:this.clock()-start});return;}
    const fresh=resolve(g,r,this.sources);
    const stale=r.status!=='pending'||g.clock.min>=r.due||!fresh||signature(fresh)!==signature(c);
    const flags=[...new Set([...(result?.flags||[]),...(['post','comment'].includes(r.kind)&&String(result?.text??'').trim().length>400?['public body exceeds limit']:[]),...immersionFlags(result?.text),...(this.promptMode===finalMode?finalFlags(result?.text,c):this.promptMode==='simulation-v14.3.1'?refinedFlags(result?.text,c):groundedFlags(result?.text,c)),...([finalMode,'simulation-v14.3.1'].includes(this.promptMode)&&repeatFlag(result?.text,c.channel,this.review)?['near-duplicate recent draft']:[]),...(!result?.text?.trim()?['empty result']:[]),...(stale?['stale context or deadline']:[])])];
    recordMetric(this.metrics,{...result,flags},this.clock()-start);
    this.review.push({day,slot:r.key,kind:r.kind,channel:c.channel,context:c.contextPacket,quotedMessage:c.quotedMessage||'',source:c.simulationEvidence.source,text:String(result?.text??'').slice(0,2400),flags,corrective,acceptedDraft:flags.length===0,backend:result?.backend??null,promptVersion:result?.promptVersion??null,generateMs:result?.generateMs??null});
    if(this.review.length>128)this.review.shift();
    this.emit(r,flags.length?'Rejected':'Accepted',{text:String(result?.text??'').slice(0,2400),flags,ms:this.clock()-start,backend:result?.backend});
    if(flags.length){s.rejected++;s.reasons??={};for(const flag of flags)s.reasons[flag]=(s.reasons[flag]||0)+1;
     if(!stale&&!corrective&&r.due-g.clock.min>=lead*2)r.retry=true;
     return;
    }
    s.acceptedDrafts=(s.acceptedDrafts??0)+1;
    r.draft={text:result.text.trim().slice(0,2400),signature:signature(c)};
   }catch(e){if(this.generation===epoch){this.fault=String(e?.message||e);this.emit(r,'Error',{flags:[this.fault]});}}
   finally{if(s.day===day)s.busyMs+=Math.max(0,this.clock()-start);this.active=null;}
  })();
 }
}
