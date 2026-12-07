// Local, versioned backup envelope. No network access or active-game mutation.
export const BACKUP_LIMIT=100*1024*1024;
const FORMAT='greyline.profile.backup';
export function decodeBackup(text,saveVersion){
  if(typeof text!=='string'||text.length>BACKUP_LIMIT)throw Error('Backup exceeds the 100 MiB limit.');
  let packet;
  try{packet=JSON.parse(text,(key,value)=>{if(key==='__proto__')throw Error('Unsafe key');return value;});}
  catch{throw Error('Invalid backup JSON.');}
  if(packet?.format!==FORMAT||packet.version!==1)throw Error('Not a supported Bad Connection backup.');
  return validateState(packet.state,saveVersion);
}
export function validateState(s,saveVersion){
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  if(!object(s)||s.v!==saveVersion)throw Error('Incompatible save version.');
  if(typeof s.seed!=='string'||!object(s.player)||typeof s.player.user!=='string'||!(/^[a-z][a-z0-9_]{1,11}$/i.test(s.player.user))||
    !object(s.world)||!object(s.world.nets)||!object(s.world.sim)||!object(s.world.sim.people)||!object(s.world.sim.orgs)||
    typeof s.player.ip!=='string'||!Object.hasOwn(s.world.nets,s.player.ip)||!Array.isArray(s.world.nets[s.player.ip]?.machines)||
    !object(s.clock)||!Number.isFinite(s.clock.min)||s.clock.min<0||s.clock.min>1e10||!object(s.jobs)||!Number.isSafeInteger(s.jobs.done)||s.jobs.done<0||
    !Array.isArray(s.jobs.open)||!Array.isArray(s.jobs.active)||!Number.isFinite(s.player.money))
    throw Error('Backup is missing required world data.');
  return s;
}
export function encodeBackup(raw,saveVersion){
  if(typeof raw!=='string'||raw.length>BACKUP_LIMIT)throw Error('Saved profile unavailable or too large.');
  const text='{"format":"'+FORMAT+'","version":1,"state":'+raw+'}';
  if(new TextEncoder().encode(text).length>BACKUP_LIMIT)throw Error('Backup exceeds the 100 MiB limit.');
  decodeBackup(text,saveVersion);
  return text;
}
