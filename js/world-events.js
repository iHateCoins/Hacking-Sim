// M24: stable event references over the existing bounded world history.
// Public reports and private observations are distinct; no hidden facts are published here.
const LIMIT=400;
const validId=id=>typeof id==='string'&&/^EV-[1-9][0-9]*$/.test(id);
export function initWorldEvents(g){
 const rows=g.s.events??=[];
 const state=g.s.worldEvents??={next:1};
 let next=Number.isSafeInteger(state.next)&&state.next>0?state.next:1;
 for(const row of rows)if(validId(row.id))next=Math.max(next,Number(row.id.slice(3))+1);
 const seen=new Set();
 for(const row of rows){
  if(!validId(row.id)||seen.has(row.id))row.id='EV-'+next++;
  seen.add(row.id);
 }
 state.next=next;
 if(rows.length>LIMIT)rows.splice(0,rows.length-LIMIT);
 return state;
}
export function appendWorldEvent(g,kind,sev,text,pub=false,tags=null,cause=null){
 const state=g.s.worldEvents||initWorldEvents(g);
 const row={id:'EV-'+state.next++,m:g.clock.min,kind,sev,text,pub:pub===true,tags};
 if(validId(cause))row.cause=cause;
 g.s.events.push(row);
 if(g.s.events.length>LIMIT)g.s.events.splice(0,g.s.events.length-LIMIT);
 return row;
}
export function worldEvent(g,id){return validId(id)?(g.s.events||[]).find(e=>e.id===id)||null:null;}
export function publicEvent(g,id){
 const e=worldEvent(g,id);
 return e?.pub===true?{id:e.id,m:e.m,kind:e.kind,sev:e.sev,text:e.text}:null;
}
