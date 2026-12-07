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
