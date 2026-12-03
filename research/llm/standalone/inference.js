// No game imports. Runtime and weights must come from this static release.
import {pipeline,env} from './runtime/transformers.web.min.js';
env.allowLocalModels=true;
env.allowRemoteModels=false;
env.localModelPath=new URL('./models/',self.location.href).href;
env.useBrowserCache=false; // release service worker owns persistent cache
env.backends.onnx.wasm.wasmPaths=new URL('./runtime/',self.location.href).href;
env.backends.onnx.wasm.numThreads=1;
let generator=null,backend=null,busy=false;
self.onmessage=async({data:m})=>{
 if(m?.type!=='generate'||busy)return;
 busy=true;
 try{
  if(!['wasm','webgpu'].includes(m.backend))throw Error('Unsupported backend');
  if(m.backend==='webgpu'&&!navigator.gpu)throw Error('WebGPU unavailable. Try CPU / WASM.');
  let loadMs=0;
  if(!generator||backend!==m.backend){
   if(generator){await generator.dispose();generator=null;}
   const t=performance.now();
   generator=await pipeline('text-generation','smollm2-135m',{device:m.backend,dtype:'q4',progress_callback:p=>self.postMessage({type:'progress',status:p.status,file:p.file,progress:p.progress})});
   backend=m.backend;loadMs=performance.now()-t;
  }
  const messages=[{role:'user',content:m.prompt}];
  const t=performance.now();
  const out=await generator(messages,{max_new_tokens:64,do_sample:false,return_full_text:false});
  const v=out[0]?.generated_text;
  const text=typeof v==='string'?v:Array.isArray(v)?v.at(-1)?.content:'';
  if(typeof text!=='string'||!text.trim())throw Error('Model returned no text');
  self.postMessage({type:'result',text,loadMs,generateMs:performance.now()-t});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e)});}
 finally{busy=false;}
};