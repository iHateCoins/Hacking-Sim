// Active-play scheduler. The interpreter yields before instructions and loop iterations.
// The task registry is runtime-only; saving never serializes generators or partial execution.
import {programExecution,serializeProgram,validateLaunchInputs,LIMITS} from './visual-program.js';
import {makeProgramSystem} from './program-system.js';
const CHECKPOINTS_PER_SECOND=24, MAX_SLICE=48, MAX_RUNNING=4;
export class ProgramRuntime{
 constructor(game){this.game=game;this.jobs=new Map();this.recent=[];this.seq=0;}
 start(program,name='Untitled',options={}){
  const g=this.game,v=serializeProgram(program);
  if(!v.ok)return {ok:false,error:v.error};
  const launch=validateLaunchInputs(program,options.inputs??{});if(!launch.ok)return launch;
  const breakpoints=options.breakpoints??[];if(!Array.isArray(breakpoints)||breakpoints.length>LIMITS.nodes||breakpoints.some(x=>typeof x!=='string'||x.length>1024))return {ok:false,error:'Invalid breakpoints.'};
  if(g.s.busted||g.saveDisabled)return {ok:false,error:'Profile unavailable.'};
  if(this.jobs.size>=MAX_RUNNING)return {ok:false,error:'Too many active programs.'};
  const id='visual-program:'+ ++this.seq,label='Program: '+String(name).slice(0,48);
  if(!g.resourceStartTask(id,label,'cpu'))return {ok:false,error:'Insufficient available memory to run program.'};
  const job={id,label,status:'running',credit:0,execution:programExecution(JSON.parse(v.text),makeProgramSystem(g),launch.values),path:'Program',source:null,steps:0,result:null,breakpoints:new Set(breakpoints),stepOnce:false,pauseReason:null,inspect:null};
  this.jobs.set(id,job);
  try{this.accept(job,job.execution.next());if(options.debug&&job.status==='running')this.pause(job,'Debug start');}catch(e){this.fail(job,e);}
  return {ok:true,job};
 }
 accept(job,next){
  if(next.done){job.result=next.value;job.steps=next.value.steps;job.status=next.value.ok?'finished':'error';this.release(job);}
  else{
   job.path=next.value.path;job.source=next.value.source;job.steps=next.value.steps;job.inspect=next.value.inspect;
   if(job.stepOnce)this.pause(job,'Single step');
   else if(job.source&&job.breakpoints.has(job.source))this.pause(job,'Breakpoint');
  }
 }
 release(job){job.inspect=null;job.execution=null;job.credit=0;job.stepOnce=false;this.game.resourceEndTask(job.id);if(this.jobs.delete(job.id)){this.recent.unshift(job);this.recent.length=Math.min(8,this.recent.length);}}
 list(){return [...this.jobs.values(),...this.recent];}
 find(id){return this.list().find(j=>j.id===id||j.id==='visual-program:'+id)||null;}
 fail(job,e){job.status='error';job.result={ok:false,error:String(e?.message||e),output:[],variables:{},trace:[],steps:job.steps};this.release(job);}
 pause(job,reason='Paused by player'){
  if(this.jobs.get(job?.id)!==job||job.status!=='running')return false;
  job.status='paused';job.credit=0;job.stepOnce=false;job.pauseReason=reason;
  const task=this.game.resourceTasks.get(job.id);if(task)task.kind='idle';
  return true;
 }
 resume(job){
  if(this.jobs.get(job?.id)!==job||job.status!=='paused')return false;
  job.status='running';job.credit=0;job.pauseReason=null;
  const task=this.game.resourceTasks.get(job.id);if(task)task.kind='cpu';
  return true;
 }
 step(job){
  if(!this.resume(job))return false;
  job.stepOnce=true;return true;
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
  const h=g.resourceHardware();
  if(g.s.busted||g.saveDisabled||!h?.active){this.stopAll('Computer or profile unavailable.');return;}
  if(!Number.isFinite(dt)||dt<=0)return;
  const running=[...this.jobs.values()].filter(j=>j.status==='running');
  if(!running.length)return;
  // Snapshot once: all running programs get the same fair CPU share this tick.
  const rate=Math.max(0,g.resourceTaskRate(running[0].id,'cpu'));
  for(const job of running){
   job.credit=Math.min(MAX_SLICE,job.credit+Math.min(dt,1)*CHECKPOINTS_PER_SECOND*rate);
   let n=Math.min(MAX_SLICE,Math.floor(job.credit));job.credit-=n;
   try{while(n--&&this.jobs.has(job.id)&&job.status==='running')this.accept(job,job.execution.next());}
   catch(e){this.fail(job,e);}
  }
 }
}
