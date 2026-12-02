// Persistent launch definitions, not saved execution stacks. Only the fictional game clock drives them.
import {readExecutable,startExecutable} from './program-package.js';
import {validateLaunchInputs,LIMITS} from './visual-program.js';
const MAX=12,MAX_MINUTES=43200;
const error=error=>({ok:false,error});
const duration=n=>Number.isSafeInteger(n)&&n>=1&&n<=MAX_MINUTES;
export const SCHEDULE_MODES=Object.freeze({once:'Run once after delay',repeat:'Repeat at interval',connection:'On connection change',mail:'On new operator mail',security:'On new security alert',observation:'On new manual network observation'});
const eventMode=mode=>['connection','mail','security','observation'].includes(mode);
const eventSnapshot=g=>({connection:g.connectionEpoch||0,mail:g.s.mail?.[0]?.id??0,security:g.s.defense?.events?.find(e=>e.level!=='info')?.id??0,observation:g.s.programObservations?.seq??0});
function validRow(r){
 return r&&Number.isSafeInteger(r.id)&&r.id>0&&typeof r.path==='string'&&r.path.length<=512&&Object.hasOwn(SCHEDULE_MODES,r.mode)&&typeof r.enabled==='boolean'&&
  (eventMode(r.mode)?r.next===null:Number.isFinite(r.next))&&(r.mode==='repeat'?duration(r.interval):r.interval===0)&&
  r.inputs&&typeof r.inputs==='object'&&!Array.isArray(r.inputs)&&Object.keys(r.inputs).length<=LIMITS.parameters&&Object.entries(r.inputs).every(([k,v])=>/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)&&(typeof v==='string'&&v.length<=LIMITS.text||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)))&&
  typeof r.last==='string'&&r.last.length<=256&&Number.isSafeInteger(r.runs)&&r.runs>=0;
}
export class ProgramSchedules{
 constructor(g){
  this.g=g;
  const saved=g.s.programSchedules,rows=Array.isArray(saved?.rows)?saved.rows.filter(validRow).slice(0,MAX):[];
  const ids=new Set(),unique=rows.filter(r=>!ids.has(r.id)&&ids.add(r.id));
  g.s.programSchedules={seq:Math.max(0,...unique.map(r=>r.id),Number.isSafeInteger(saved?.seq)&&saved.seq>=0&&saved.seq<Number.MAX_SAFE_INTEGER-100?saved.seq:0),rows:unique};
  this.events=eventSnapshot(g);
  // Runtime-only floors for newly created/re-enabled event tasks. On reload,
  // the constructor baseline already excludes all prior events.
  this.eventFloors=new Map();
 }
 get rows(){return this.g.s.programSchedules.rows;}
 add(path,inputs,mode,delay=1,interval=0,expectedText=null){
  const g=this.g;if(g.s.busted||g.saveDisabled)return error('Profile unavailable.');
  if(this.rows.length>=MAX)return error('Maximum 12 scheduled tasks. Remove an old task first.');
  if(!Object.hasOwn(SCHEDULE_MODES,mode)||!eventMode(mode)&&!duration(delay)||mode==='repeat'&&!duration(interval))return error('Use whole game minutes from 1 to 43200.');
  const exe=readExecutable(g,path);if(!exe.ok)return exe;
  if(expectedText!==null&&exe.text!==expectedText)return error('Executable changed. Open it again.');
  const v=validateLaunchInputs(exe.program,inputs);if(!v.ok)return v;
  if(exe.path.length>512)return error('Executable path is too long.');
  const state=g.s.programSchedules;
  const r={id:++state.seq,path:exe.path,inputs:{...v.values},mode,enabled:true,next:eventMode(mode)?null:g.clock.min+delay,interval:mode==='repeat'?interval:0,last:'Not run yet',runs:0};
  this.rows.push(r);this.markEventFloor(r);return {ok:true,schedule:r};
 }
 markEventFloor(r){
  if(!eventMode(r.mode))return;
  const current=eventSnapshot(this.g)[r.mode];
  this.eventFloors.set(r.id,r.mode==='connection'?current:Math.max(current,this.events[r.mode]));
 }
 remove(id){if(this.g.s.busted||this.g.saveDisabled)return false;const i=this.rows.findIndex(r=>r.id===id);if(i<0)return false;this.rows.splice(i,1);this.eventFloors.delete(id);return true;}
 setEnabled(id,enabled){
  const r=this.rows.find(r=>r.id===id);if(!r||this.g.s.busted||this.g.saveDisabled||typeof enabled!=='boolean')return false;
  if(enabled&&r.mode==='once'&&r.last!=='Not run yet')return false;
  if(enabled&&!r.enabled&&r.mode==='repeat'&&r.next<=this.g.clock.min)r.next=this.g.clock.min+r.interval;
  if(enabled&&!r.enabled&&r.mode==='once'&&r.next<=this.g.clock.min)r.next=this.g.clock.min+1;
  if(enabled&&!r.enabled)this.markEventFloor(r);
  r.enabled=enabled;return true;
 }
 tick(){
  const g=this.g,current=eventSnapshot(g),previous=this.events;this.events=current;
  // New monotonically numbered records only; reading or removing mail is not an event.
  const changed={connection:current.connection!==previous.connection};
  for(const mode of ['mail','security','observation']){changed[mode]=current[mode]>previous[mode];this.events[mode]=Math.max(current[mode],previous[mode]);}
  if(g.s.busted||g.saveDisabled||!this.rows.length)return;
  const now=g.clock.min;
  for(const r of this.rows){
   if(!r.enabled||!(eventMode(r.mode)?changed[r.mode]:now>=r.next))continue;
   if(eventMode(r.mode)&&this.eventFloors.has(r.id)){
    const floor=this.eventFloors.get(r.id);
    if(r.mode==='connection'?current.connection===floor:current[r.mode]<=floor)continue;
    this.eventFloors.delete(r.id);
   }
   // Coalesce missed intervals and never launch a second copy of the same task.
   if(r.mode==='once')r.enabled=false;
   else if(r.mode==='repeat')r.next+= (Math.floor((now-r.next)/r.interval)+1)*r.interval;
   if([...g.programs.jobs.values()].some(j=>j.scheduleId===r.id)){r.last='Skipped: previous instance still active';continue;}
   const launched=startExecutable(g,r.path,r.inputs);
   if(!launched.ok){r.last=('Skipped: '+launched.error).slice(0,256);continue;}
   launched.job.scheduleId=r.id;r.runs++;r.last='Launched at game minute '+Math.floor(now);
  }
 }
}
