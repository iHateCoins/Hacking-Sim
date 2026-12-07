// Optional player-authored case notebook. No hidden world queries.
const MAX_CASES=24;
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function notebook(g){return g.s.notebook??={next:1,cases:[]};}
export function createNote(g,title){
 const s=notebook(g);title=clean(title,80);
 if(g.s.busted||!title||s.cases.length>=MAX_CASES)return {err:'Enter a title; maximum 24 investigations.'};
 const item={id:s.next++,title,created:g.clock.min,updated:g.clock.min,event:'',recipient:'',records:'',notes:'',conclusion:''};
 s.cases.unshift(item);return {ok:true,item};
}
export function editNote(g,id,fields){
 const n=notebook(g).cases.find(x=>x.id===id);
 if(!n||g.s.busted||!fields||typeof fields!=='object')return {err:'Notebook entry unavailable.'};
 for(const [key,max] of Object.entries({title:80,event:40,recipient:160,records:1500,notes:4000,conclusion:80})){
  if(Object.hasOwn(fields,key)){const v=clean(fields[key],max);if(key==='title'&&!v)continue;n[key]=v;}
 }
 n.updated=g.clock.min;return {ok:true,item:n};
}
export function deleteNote(g,id){
 const s=notebook(g);if(g.s.busted)return false;
 const index=s.cases.findIndex(n=>n.id===id);if(index<0)return false;s.cases.splice(index,1);return true;
}
export function noteReport(n){
 return {event:n.event,recipient:n.recipient,conclusion:n.conclusion,records:n.records.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};
}
