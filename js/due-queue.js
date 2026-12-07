// Persisted queues remain arrays; deterministic ordering, bounded processing.
// A due item is removed only by its owner after successful handling.
export function dueItems(rows,now,{limit=32,time=x=>x.at,id=x=>x.id}={}){
  if(!Number.isFinite(now)||!Number.isSafeInteger(limit)||limit<=0)return [];
  return rows.filter(x=>Number.isFinite(time(x))&&time(x)<=now)
    .sort((a,b)=>time(a)-time(b)||String(id(a)).localeCompare(String(id(b)),'en',{numeric:true})).slice(0,limit);
}
