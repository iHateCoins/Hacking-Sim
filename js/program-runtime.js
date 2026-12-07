// Active-play scheduler. The interpreter yields before instructions and loop iterations.
// The task registry is runtime-only; saving never serializes generators or partial execution.
import {programExecution,serializeProgram,validateLaunchInputs,LIMITS} from './visual-program.js';
import {makeProgramSystem} from './program-system.js';
import {createExecutionContext} from './program-context.js';
const CHECKPOINTS_PER_SECOND=24, MAX_SLICE=48, SAFETY_MAX=64;
// Deliberately scaled game memory, not measurements of host memory. Small utilities retain their old base cost.
export const programRam=units=>Math.round((.18+.02*Math.ceil(Math.max(0,units-8192)/8192))*100)/100;
export class ProgramRuntime{
 constructor(game){this.game=game;this.jobs=new Map();this.recent=[];this.seq=0;}
 start(program,name='Untitled',options={}){
  const g=this.game,v=serializeProgram(program);
  if(!v.ok)return {ok:false,error:v.error};
  const launch=validateLaunchInputs(program,options.inputs??{});if(!launch.ok)return launch;
  const breakpoints=options.breakpoints??[];if(!Array.isArray(breakpoints)||breakpoints.length>LIMITS.nodes||breakpoints.some(x=>typeof x!=='string'||x.length>1024))return {ok:false,error:'Invalid breakpoints.'};
  if(g.s.busted||g.saveDisabled)return {ok:false,error:'Profile unavailable.'};
  const context=createExecutionContext(g,options.session||null);if(!context.available())return {ok:false,error:'Execution session unavailable.'};
  const session=context.session.local?null:context.session;
  if(this.jobs.size>=SAFETY_MAX)return {ok:false,error:'Engine safety limit reached (64 active programs).'};
  const id='visual-program:'+ ++this.seq,label='Program: '+String(name).slice(0,48);
  const sourceUnits=v.text.length,ram=programRam(sourceUnits+JSON.stringify(launch.values).length);
  if(!g.resourceStartTask(id,label,'cpu',ram,session))return {ok:false,error:'Insufficient available memory to run program.'};
  const job={id,label,status:'running',credit:0,ram,peakRam:ram,workKind:'cpu',execution:null,path:'Program',source:null,steps:0,result:null,breakpoints:new Set(breakpoints),stepOnce:false,pauseReason:null,inspect:null,wakeAt:null,remainingWait:null,workRemaining:null,workValid:null,history:[],session,context,dependencyCheck:options.dependencyCheck||null,interactive:options.interactive===true,inputPrompt:null};
  const reserve=units=>{const next=programRam(sourceUnits+units);if(!g.resourceResizeTask(id,next))return false;job.ram=next;job.peakRam=Math.max(job.peakRam,next);return true;};
  job.execution=programExecution(JSON.parse(v.text),makeProgramSystem(g,{timed:true,context}),launch.values,reserve);
  this.jobs.set(id,job);
  try{this.accept(job,job.execution.next());if(options.debug&&job.status==='running')this.pause(job,'Debug start');}catch(e){this.fail(job,e);}
  return {ok:true,job};
 }
 accept(job,next){
  if(next.done){job.result=next.value;job.steps=next.value.steps;job.status=next.value.ok?'finished':'error';this.release(job);}
  else{
   job.path=next.value.path;job.source=next.value.source;job.steps=next.value.steps;job.inspect=next.value.inspect;
   job.history.push({path:job.path,steps:job.steps,phase:next.value.inputPrompt!==undefined?'input':next.value.waitMinutes!==undefined?'wait':next.value.workSeconds!==undefined?'work':next.value.source?'instruction':'loop'});if(job.history.length>40)job.history.shift();
   if(next.value.inputPrompt!==undefined){
    if(!job.interactive){this.accept(job,job.execution.throw(Error('Interactive input unavailable for this launch.')));return;}
    job.inputPrompt=next.value.inputPrompt;job.status='input';job.credit=0;const t=this.game.resourceTasks.get(job.id);if(t)t.kind='idle';return;
   }
   if(next.value.waitMinutes!==undefined){job.wakeAt=this.game.clock.min+next.value.waitMinutes;job.status='waiting';job.credit=0;const t=this.game.resourceTasks.get(job.id);if(t)t.kind='idle';return;}
   if(next.value.workSeconds!==undefined){job.workRemaining=next.value.workSeconds;job.workKind=next.value.workKind;job.workValid=next.value.workValid;job.credit=0;const t=this.game.resourceTasks.get(job.id);if(t)t.kind=job.workKind;return;}
   if(job.stepOnce)this.pause(job,'Single step');
   else if(job.source&&job.breakpoints.has(job.source))this.pause(job,'Breakpoint');
  }
 }
 release(job){job.dependencyCheck=null;job.inputPrompt=null;job.inspect=null;job.execution=null;job.credit=0;job.stepOnce=false;job.wakeAt=null;job.remainingWait=null;job.workRemaining=null;job.workValid=null;job.ram=0;this.game.resourceEndTask(job.id);if(this.jobs.delete(job.id)){this.recent.unshift(job);this.recent.length=Math.min(8,this.recent.length);}}
 list(){return [...this.jobs.values(),...this.recent];}
 find(id){return this.list().find(j=>j.id===id||j.id==='visual-program:'+id)||null;}
 fail(job,e){job.status='error';job.result={ok:false,error:String(e?.message||e),output:[],variables:{},trace:[],steps:job.steps};this.release(job);}
 pause(job,reason='Paused by player'){
  if(this.jobs.get(job?.id)!==job||!['running','waiting'].includes(job.status))return false;
  if(job.status==='waiting'){job.remainingWait=Math.max(0,job.wakeAt-this.game.clock.min);job.wakeAt=null;}
  job.status='paused';job.credit=0;job.stepOnce=false;job.pauseReason=reason;
  const task=this.game.resourceTasks.get(job.id);if(task)task.kind='idle';
  return true;
 }
 resume(job){
  if(this.jobs.get(job?.id)!==job||job.status!=='paused')return false;
  const waiting=job.remainingWait!==null;
  job.status=waiting?'waiting':'running';job.credit=0;job.pauseReason=null;
  if(waiting){job.wakeAt=this.game.clock.min+job.remainingWait;job.remainingWait=null;}
  const task=this.game.resourceTasks.get(job.id);if(task)task.kind=waiting?'idle':job.workRemaining!==null?job.workKind:'cpu';
  return true;
 }
 step(job){
  if(job?.remainingWait!==null||!this.resume(job))return false;
  job.stepOnce=true;return true;
 }
 respond(job,value){
  if(this.jobs.get(job?.id)!==job||job.status!=='input'||typeof value!=='string'||value.length>LIMITS.text)return false;
  const g=this.game;if(!job.context.available()){this.stop(job,'Computer or profile unavailable.');return false;}
  const deps=job.dependencyCheck?.();if(deps&&!deps.ok){this.stop(job,deps.error);return false;}
  job.status='running';job.inputPrompt=null;job.credit=0;const t=g.resourceTasks.get(job.id);if(t)t.kind='cpu';
  try{this.accept(job,job.execution.next(value));}catch(e){this.fail(job,e);}
  return true;
 }
 stop(job,reason='Stopped by player.'){
  if(this.jobs.get(job?.id)!==job)return false;
  try{this.accept(job,job.execution.throw(Error(reason)));}catch(e){this.fail(job,e);}
  job.status='stopped';this.release(job);return true;
 }
 stopAll(reason){for(const job of [...this.jobs.values()])this.stop(job,reason);}
 get active(){return this.jobs.size;}
 tick(dt){
  const g=this.game;if(!this.jobs.size)return;
  if(g.s.busted||g.saveDisabled){this.stopAll('Computer or profile unavailable.');return;}
  for(const job of [...this.jobs.values()]){if(!job.context.available())this.stop(job,'Computer or execution session unavailable.');else{const deps=job.dependencyCheck?.();if(deps&&!deps.ok)this.stop(job,deps.error);}}
  if(!Number.isFinite(dt)||dt<=0)return;
  // Capacity is enforced per actual virtual machine (including jobs sharing a session host).
  const groups=new Map();
  for(const job of this.jobs.values()){
   const machine=job.context.session.m;
   if(!groups.has(machine))groups.set(machine,[]);groups.get(machine).push(job);
  }
  for(const jobs of groups.values()){
   const sample=jobs[0],h=sample.session?g.remoteResourceHardware(sample.session):g.resourceHardware();
   if(!h){for(const job of jobs)this.stop(job,'Computer unavailable.');continue;}
   const rows=sample.session?g.remoteResourceRows(sample.session):g.resourceRows(h.lan);
   let used=rows.reduce((sum,row)=>sum+row.ram,0);
   for(const job of jobs.reverse()){
    if(used<=h.ram+1e-9)break;used-=job.ram;this.stop(job,'Insufficient RAM after hardware or workload change.');
   }
  }
  for(const job of this.jobs.values())if(job.status==='waiting'&&g.clock.min>=job.wakeAt){
   job.status='running';job.wakeAt=null;job.credit=0;const task=g.resourceTasks.get(job.id);if(task)task.kind='cpu';
  }
  const running=[...this.jobs.values()].filter(j=>j.status==='running');
  if(!running.length)return;
  // Each workload class shares its own existing simulated resource allocation.
  const rates=new Map();for(const job of running){const kind=job.workRemaining!==null?job.workKind:'cpu',machine=job.context.session.m;if(!rates.has(machine))rates.set(machine,new Map());const byKind=rates.get(machine);if(!byKind.has(kind))byKind.set(kind,kind==='net'&&!g.livingOnline()?0:Math.max(0,g.resourceTaskRate(job.id,kind)));}
  for(const job of running){
   const rate=rates.get(job.context.session.m).get(job.workRemaining!==null?job.workKind:'cpu');
   try{
    if(job.workRemaining!==null){
     job.workRemaining=job.workValid&&!job.workValid()?0:Math.max(0,job.workRemaining-Math.min(dt,1)*rate);
     if(job.workRemaining===0){job.workRemaining=null;job.workValid=null;job.workKind='cpu';const task=g.resourceTasks.get(job.id);if(task)task.kind='cpu';this.accept(job,job.execution.next());}
     continue;
    }
    job.credit=Math.min(MAX_SLICE,job.credit+Math.min(dt,1)*CHECKPOINTS_PER_SECOND*rate);
    let n=Math.min(MAX_SLICE,Math.floor(job.credit));job.credit-=n;
    while(n--&&this.jobs.has(job.id)&&job.status==='running'&&job.workRemaining===null)this.accept(job,job.execution.next());
   }catch(e){this.fail(job,e);}
  }
 }
}
