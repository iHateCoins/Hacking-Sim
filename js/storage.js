// Current alpha profile schema. Old v4 records remain untouched in profiles.
import {profileDatabase} from './deployment.js';
import {splitSnapshot,joinSnapshot,changedSections} from './save-codec.js';
const DB=profileDatabase, STORE='profile-sections-v5', INDEX='profile-index-v5';
let opening;
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(Error('IndexedDB unavailable'));return;}
    const req=indexedDB.open(DB,3);
    req.onupgradeneeded=event=>{
      const d=req.result;
      if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:['key','section']});
      if(!d.objectStoreNames.contains(INDEX))d.createObjectStore(INDEX,{keyPath:'key'});
      // Intermediate alpha v5 monolithic index is not a released format.
      if(event.oldVersion===2)req.transaction.objectStore(INDEX).clear();
    };
    req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();opening=null;};resolve(d);};
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Profile database blocked by another tab'));
  }).catch(e=>{opening=null;throw e;});
  return opening;
}
async function transact(names,mode,action){
  const d=await database();
  return new Promise((resolve,reject)=>{
    const tx=d.transaction(names,mode);
    let req;
    tx.oncomplete=()=>resolve(req?.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||Error('Profile transaction failed'));
    try{req=action(tx);}catch(e){tx.abort();reject(e);}
  });
}
const committed=new Map();
const range=key=>IDBKeyRange.bound([key,''],[key,'\uffff']);
async function persist(key,sections,meta,insert){
  const previous=committed.get(key),diff=changedSections(previous,sections);
  await transact([STORE,INDEX],'readwrite',tx=>{
    const records=tx.objectStore(STORE),index=tx.objectStore(INDEX);
    if(!previous&&!insert)records.delete(range(key));
    for(const section of diff.deletes)records.delete([key,section]);
    for(const section of diff.puts)records[insert?'add':'put']({key,section,packet:sections[section]});
    return index[insert?'add':'put']({key,...meta});
  });
  committed.set(key,sections);
  return {sectionsWritten:diff.puts.length,sectionsDeleted:diff.deletes.length,sectionsTotal:Object.keys(sections).length};
}
// Only serialization is delegated; the IndexedDB transaction remains atomic.
// A fresh worker per snapshot bounds retained memory and isolates failures.
let workerUnavailable=false;
function localSnapshot(state){
  const start=performance.now(),sections=splitSnapshot(state);
  return {sections,serializeMs:performance.now()-start,transferMs:0,bytes:new TextEncoder().encode(JSON.stringify(sections)).byteLength,worker:false};
}
async function prepareSnapshot(state){
  if(workerUnavailable||typeof Worker==='undefined')return localSnapshot(state);
  try{return await workerSnapshot(state);}catch(error){
    // A worker startup/clone failure must never prevent a durable save.
    workerUnavailable=true;console.warn('Save worker unavailable; using local serialization.',error);
    return localSnapshot(state);
  }
}
function workerSnapshot(state){
  return new Promise((resolve,reject)=>{
    let worker,timer,finished=false;
    const finish=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);worker?.terminate();error?reject(error):resolve(value);};
    try{
      worker=new Worker(new URL('./save-worker.js',import.meta.url),{type:'module'});
      let transferMs=0;
      worker.onmessage=({data})=>data.error?finish(Error(data.error)):finish(null,{...data,transferMs,worker:true});
      worker.onerror=e=>finish(Error(e.message||'Save worker failed'));
      worker.onmessageerror=()=>finish(Error('Save worker response could not be decoded'));
      timer=setTimeout(()=>finish(Error('Save worker timed out')),60000);
      const start=performance.now();worker.postMessage({state});transferMs=performance.now()-start;
    }catch(e){finish(e);}
  });
}
export async function writeProfile(key,state,meta){
  const prepared=await prepareSnapshot(state);
  const start=performance.now();
  const counts=await persist(key,prepared.sections,meta,false);
  const {sections,...metrics}=prepared;
  return {...metrics,...counts,writeMs:performance.now()-start};
}
export async function readProfile(key){
  const rows=await transact([STORE],'readonly',tx=>tx.objectStore(STORE).getAll(range(key)));
  if(!rows.length)return null;
  const sections=Object.fromEntries(rows.map(row=>[row.section,row.packet]));
  const state=joinSnapshot(sections);committed.set(key,sections);
  return JSON.stringify(state);
}
export function listProfiles(){return transact([INDEX],'readonly',tx=>tx.objectStore(INDEX).getAll());}
export async function removeProfile(key){await transact([STORE,INDEX],'readwrite',tx=>{
  tx.objectStore(STORE).delete(range(key));return tx.objectStore(INDEX).delete(key);
});committed.delete(key);}
export function addProfile(key,raw,meta){return persist(key,splitSnapshot(JSON.parse(raw)),meta,true);}
