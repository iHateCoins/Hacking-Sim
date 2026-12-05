// Local, transactional profile storage. No network or cloud account required.
// v4 profiles are independent of the old localStorage save format.
import {profileDatabase} from './deployment.js';
const DB=profileDatabase, STORE='profiles';
let opening;
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(Error('IndexedDB unavailable'));return;}
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>{
      const d=req.result;
      if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'key'});
    };
    req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();opening=null;};resolve(d);};
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Profile database blocked by another tab'));
  }).catch(e=>{opening=null;throw e;});
  return opening;
}
async function transact(mode,action){
  const d=await database();
  return new Promise((resolve,reject)=>{
    const tx=d.transaction(STORE,mode);
    let req;
    tx.oncomplete=()=>resolve(req?.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||Error('Profile transaction failed'));
    try{req=action(tx.objectStore(STORE));}catch(e){tx.abort();reject(e);}
  });
}
export function writeProfile(key,raw,meta){return transact('readwrite',s=>s.put({key,raw,meta}));}
export async function readProfile(key){return (await transact('readonly',s=>s.get(key)))?.raw??null;}
export async function listProfiles(){
  const rows=await transact('readonly',s=>s.getAll());
  return rows.map(({key,meta})=>({key,...meta}));
}
export function removeProfile(key){return transact('readwrite',s=>s.delete(key));}

// Import is insert-only; a collision aborts the transaction instead of overwriting.
export function addProfile(key,raw,meta){return transact('readwrite',s=>s.add({key,raw,meta}));}
