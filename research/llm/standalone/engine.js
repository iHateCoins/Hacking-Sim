let runtime=null,generator=null,backend=null;
export async function generate(m,report){
 let stage='Import inference library';
 try{
  if(!['wasm','webgpu'].includes(m.backend))throw Error('Unsupported backend');
  if(m.backend==='webgpu'&&!navigator.gpu)throw Error('WebGPU unavailable. Try CPU / WASM.');
  report({type:'stage',stage});
  if(!runtime)runtime=await import('./runtime/transformers.web.min.js');
  stage='Configure local runtime';report({type:'stage',stage});
  const {pipeline,env}=runtime;
  env.allowLocalModels=true;env.allowRemoteModels=false;
  env.localModelPath=new URL('./models/',import.meta.url).href;
  env.useBrowserCache=false;
  env.backends.onnx.wasm.wasmPaths=new URL('./runtime/',import.meta.url).href;
  env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
  let loadMs=0;
  if(!generator||backend!==m.backend){
   if(generator){await generator.dispose();generator=null;}
   stage='Load model / initialize '+m.backend;report({type:'stage',stage});
   const t=performance.now();
   generator=await pipeline('text-generation','smollm2-135m',{device:m.backend,dtype:'q4',progress_callback:p=>report({type:'progress',status:p.status,file:p.file,progress:p.progress})});
   backend=m.backend;loadMs=performance.now()-t;
  }
  stage='Generate text';report({type:'stage',stage});
  const t=performance.now(),out=await generator([{role:'user',content:m.prompt}],{max_new_tokens:64,do_sample:false,return_full_text:false});
  const v=out[0]?.generated_text,text=typeof v==='string'?v:Array.isArray(v)?v.at(-1)?.content:'';
  if(typeof text!=='string'||!text.trim())throw Error('Model returned no text');
  return {type:'result',text,loadMs,generateMs:performance.now()-t};
 }catch(e){return {type:'error',message:stage+': '+String(e?.message||e)};}
}
export async function dispose(){if(generator){await generator.dispose();generator=null;backend=null;}}
