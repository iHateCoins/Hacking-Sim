// Current alpha profile schema. Old v4 records remain untouched in profiles.
import {profileDatabase} from './deployment.js';
import {packSnapshot,unpackSnapshot} from './save-codec.js';
const DB=profileDatabase, STORE='profiles-v5', INDEX='profile-index-v5';
let opening;
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(Error('IndexedDB unavailable'));return;}
    const req=indexedDB.open(DB,2);
    req.onupgradeneeded=()=>{
      const d=req.result;
      for(const name of [STORE,INDEX])if(!d.objectStoreNames.contains(name))d.createObjectStore(name,{keyPath:'key'});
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
function persist(key,packet,meta,insert){
  return transact([STORE,INDEX],'readwrite',tx=>{
    const method=insert?'add':'put';
    tx.objectStore(STORE)[method]({key,packet});
    return tx.objectStore(INDEX)[method]({key,...meta});
  });
}
// Only serialization is delegated; the IndexedDB transaction remains atomic.
// A fresh worker per snapshot bounds retained memory and isolates failures.
function prepareSnapshot(state){
  if(typeof Worker==='undefined'){
    const start=performance.now(),packet=packSnapshot(state);
    return Promise.resolve({packet,serializeMs:performance.now()-start,transferMs:0,bytes:new TextEncoder().encode(JSON.stringify(packet)).byteLength,worker:false});
  }
  return new Promise((resolve,reject)=>{
    let worker,timer;
    const finish=(error,value)=>{clearTimeout(timer);worker?.terminate();error?reject(error):resolve(value);};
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
  await persist(key,prepared.packet,meta,false);
  const {packet,...metrics}=prepared;
  return {...metrics,writeMs:performance.now()-start};
}
export async function readProfile(key){
  const row=await transact([STORE],'readonly',tx=>tx.objectStore(STORE).get(key));
  return row?JSON.stringify(unpackSnapshot(row.packet)):null;
}
export function listProfiles(){return transact([INDEX],'readonly',tx=>tx.objectStore(INDEX).getAll());}
export function removeProfile(key){return transact([STORE,INDEX],'readwrite',tx=>{
  tx.objectStore(STORE).delete(key);return tx.objectStore(INDEX).delete(key);
});}
export function addProfile(key,raw,meta){return persist(key,packSnapshot(JSON.parse(raw)),meta,true);}
