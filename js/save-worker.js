// Save serialization runs in an isolated worker; the browser clones the snapshot
// at postMessage time, preserving a coherent state even as gameplay continues.
import {packSnapshot} from './save-codec.js';
self.onmessage=({data})=>{
  try{
    const start=performance.now();
    const packet=packSnapshot(data.state);
    const encoded=new TextEncoder();
    const bytes=encoded.encode(JSON.stringify(packet)).byteLength;
    self.postMessage({packet,bytes,serializeMs:performance.now()-start});
  }catch(e){self.postMessage({error:String(e?.message||e)});}
};
