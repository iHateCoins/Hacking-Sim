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
export function writeProfile(key,state,meta){return persist(key,packSnapshot(state),meta,false);}
export async function readProfile(key){
  const row=await transact([STORE],'readonly',tx=>tx.objectStore(STORE).get(key));
  return row?JSON.stringify(unpackSnapshot(row.packet)):null;
}
export function listProfiles(){return transact([INDEX],'readonly',tx=>tx.objectStore(INDEX).getAll());}
export function removeProfile(key){return transact([STORE,INDEX],'readwrite',tx=>{
  tx.objectStore(STORE).delete(key);return tx.objectStore(INDEX).delete(key);
});}
export function addProfile(key,raw,meta){return persist(key,packSnapshot(JSON.parse(raw)),meta,true);}
