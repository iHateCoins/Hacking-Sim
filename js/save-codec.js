// Lossless storage dictionary for exact repeated virtual file content.
// No regeneration, shared mutable nodes, or dependency on world generator versions.
export function packSnapshot(state){
  const strings=[], ids=new Map();
  const raw=JSON.stringify(state,function(key,value){
    if(key==='c'&&this?.t==='f'&&typeof value==='string'){
      let id=ids.get(value);
      if(id===undefined){id=strings.length;ids.set(value,id);strings.push(value);}
      return id;
    }
    return value;
  });
  return {format:1,raw,strings};
}
export function unpackSnapshot(packet){
  if(packet?.format!==1||typeof packet.raw!=='string'||!Array.isArray(packet.strings))throw Error('Invalid compact snapshot');
  const state=JSON.parse(packet.raw);
  // Restore only virtual file nodes; metadata, paths and permissions are unchanged.
  const stack=[state];
  while(stack.length){
    const value=stack.pop();
    if(!value||typeof value!=='object')continue;
    if(value.t==='f'&&typeof value.c==='number'){
      const id=value.c;
      if(!Number.isSafeInteger(id)||id<0||id>=packet.strings.length||typeof packet.strings[id]!=='string')throw Error('Invalid file reference');
      value.c=packet.strings[id];
    }
    for(const child of Object.values(value))if(child&&typeof child==='object')stack.push(child);
  }
  return state;
}

export function splitSnapshot(state){
  const sections=Object.create(null);
  const put=(key,value)=>{if(value!==undefined)sections[key]=packSnapshot(value);};
  const {world,...root}=state;
  if(!world||typeof world!=='object')throw Error('Missing world');
  for(const [key,value] of Object.entries(root))put('root:'+key,value);
  const {nets,sim,...worldRest}=world;
  put('world',worldRest);
  for(const [key,value] of Object.entries(nets))put('net:'+key,value);
  const {people,orgs,...simRest}=sim;
  put('sim',simRest);
  for(const [kind,items] of [['person',people],['org',orgs]]){
    // Stable groups by identifier prefix keep new records from shifting other groups.
    const groups=new Map();
    for(const [id,value] of Object.entries(items)){
      let hash=2166136261;
      for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619);
      const bucket=(hash>>>0)%32;
      if(!groups.has(bucket))groups.set(bucket,Object.create(null));
      groups.get(bucket)[id]=value;
    }
    // Persist original iteration order separately; simulation depends on it.
    put(kind+'-order',Object.keys(items));
    for(const [bucket,group] of groups)put(kind+':'+bucket,group);
  }
  put('net-order',Object.keys(nets));
  return sections;
}
export function joinSnapshot(sections){
  const root={},nets=Object.create(null),people=Object.create(null),orgs=Object.create(null);
  const decoded=key=>{if(!Object.hasOwn(sections,key))throw Error('Missing snapshot section '+key);return unpackSnapshot(sections[key]);};
  for(const key of Object.keys(sections)){
    if(key.startsWith('root:'))Object.defineProperty(root,key.slice(5),{value:decoded(key),writable:true,enumerable:true,configurable:true});
    else if(key.startsWith('net:'))nets[key.slice(4)]=decoded(key);
    else if(key.startsWith('person:'))Object.assign(people,decoded(key));
    else if(key.startsWith('org:'))Object.assign(orgs,decoded(key));
  }
  const ordered=(kind,rows)=>Object.fromEntries(decoded(kind+'-order').map(key=>{
    if(!Object.hasOwn(rows,key))throw Error('Missing snapshot row '+key);
    return [key,rows[key]];
  }));
  root.world={...decoded('world'),nets:ordered('net',nets),sim:{...decoded('sim'),people:ordered('person',people),orgs:ordered('org',orgs)}};
  return root;
}
export function changedSections(previous,next){
  const puts=[],deletes=[];
  for(const [key,packet] of Object.entries(next)){
    const before=previous?.[key];
    if(!before||before.raw!==packet.raw||before.strings.length!==packet.strings.length||before.strings.some((s,i)=>s!==packet.strings[i]))puts.push(key);
  }
  for(const key of Object.keys(previous||{}))if(!Object.hasOwn(next,key))deletes.push(key);
  return {puts,deletes};
}
