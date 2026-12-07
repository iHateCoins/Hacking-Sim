// Player-observed fictional network results only. Never performs a probe or resolves a target.
const MAX_REPORTS=32,MAX_ROWS=128;
const text=(x,n=128)=>String(x??'').slice(0,n);
export function recordObservation(g,kind,subject,rows,publicTarget=null){
 if(g.s.busted||g.saveDisabled||!['lan','services'].includes(kind)||!Array.isArray(rows))return;
 const journal=g.s.programObservations??={seq:0,reports:[]};
 const safe=rows.slice(0,MAX_ROWS).map(r=>kind==='lan'?{address:text(r.address,64),host:text(r.host),router:!!r.router,self:!!r.self}:{address:text(r.address,64),service:text(r.service,64),version:text(r.version,64)});
 journal.reports.unshift({id:++journal.seq,kind,subject:text(subject),minute:g.clock.min,total:rows.length,rows:safe,...(kind==='services'&&typeof publicTarget==='string'&&publicTarget?{publicTarget:text(publicTarget,64)}:{})});
 journal.reports.length=Math.min(journal.reports.length,MAX_REPORTS);
}
const validPosition=x=>Number.isSafeInteger(x)&&x>=1;
const err=error=>({ok:false,value:null,error});
const ok=value=>({ok:true,value,error:null});
function page(rows,first,size){const offset=first-1,items=rows.slice(offset,offset+size);return {items,total:rows.length,next:offset+items.length<rows.length?offset+items.length+1:null};}
export function observationView(g,id,args){
 const reports=g.s.programObservations?.reports||[];
 if(id==='networkReports'){
  if(!validPosition(args[0]))return err('First item must be a positive integer.');
  return ok(page(reports.map(r=>({id:r.id,kind:r.kind,subject:r.subject,minute:r.minute,total:r.total,captured:r.rows.length})),args[0],12));
 }
 if(!validPosition(args[0])||!validPosition(args[1]))return err('Report ID and first item must be positive integers.');
 const r=reports.find(r=>r.id===args[0]);if(!r)return err('Observation expired or unavailable.');
 return ok({...page(r.rows.map(x=>({...x})),args[1],24),reportedTotal:r.total,kind:r.kind,subject:r.subject,minute:r.minute});
}
