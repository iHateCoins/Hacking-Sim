// Contract board membership is authoritative here; callers own domain side effects.
export function offerJob(jobs,job){
  if(!job||!Number.isSafeInteger(job.id)||job.id<=0||[...jobs.open,...jobs.active].some(x=>x.id===job.id))return false;
  jobs.open.push(job);return true;
}
export function removeJob(jobs,job,active=false){
  const rows=active?jobs.active:jobs.open,index=rows.indexOf(job);
  if(index<0)return false;
  rows.splice(index,1);return true;
}
export function activateJob(jobs,job){
  if(jobs.active.length>=3||!jobs.open.includes(job)||jobs.active.some(x=>x.id===job.id))return false;
  removeJob(jobs,job);jobs.active.push(job);return true;
}
export function finishJob(jobs,job){
  if(!removeJob(jobs,job,true))return false;
  if(job.outcome!=='partial')jobs.done++;
  return true;
}
