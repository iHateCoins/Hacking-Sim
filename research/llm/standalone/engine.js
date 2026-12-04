let runtime=null,generator=null,backend=null;
export async function generate(m,report){
 let stage='Import inference library';
 try{
  if(m.backend!=='wasm')throw Error('This diagnostic release supports CPU / WASM only.');
  report({type:'stage',stage});
  if(!runtime)runtime=await import('./runtime/transformers.min.js');
  stage='Configure local runtime';report({type:'stage',stage});
  const {pipeline,env}=runtime;
  env.allowLocalModels=true;env.allowRemoteModels=false;
  env.localModelPath=new URL('./models/',import.meta.url).href;
  env.useBrowserCache=false;
  env.backends.onnx.wasm.wasmPaths={mjs:new URL('./runtime/ort-wasm-simd-threaded.mjs',import.meta.url).href,wasm:new URL('./runtime/ort-wasm-simd-threaded.wasm',import.meta.url).href};
  env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
  let loadMs=0;
  if(!generator||backend!==m.backend){
   if(generator){await generator.dispose();generator=null;}
   stage='Load model / initialize '+m.backend;report({type:'stage',stage});
   const t=performance.now();
   generator=await pipeline('text-generation','smollm2-360m',{device:m.backend,dtype:'q4',progress_callback:p=>report({type:'progress',status:p.status,file:p.file,progress:p.progress})});
   backend=m.backend;loadMs=performance.now()-t;
  }
  stage='Generate text';report({type:'stage',stage});
  const messages=[
   {role:'system',content:'Write short first-person messages for ordinary residents. Speak as the resident, not as an AI. Use only the given situation. Return the message only.'},
   {role:'user',content:'Situation: My bicycle needs a repair. I am careful with money. Write a diary entry.'},
   {role:'assistant',content:'My bike needs fixing. I need to watch what I spend on the repair.'},
   {role:'user',content:m.prompt}
  ];
  // Apply the checkpoint chat template explicitly, avoiding implicit default identity.
  const formatted=generator.tokenizer.apply_chat_template(messages,{tokenize:false,add_generation_prompt:true});
  const t=performance.now(),out=await generator(formatted,{max_new_tokens:48,do_sample:false,return_full_text:false,add_special_tokens:false});
  const v=out[0]?.generated_text,text=typeof v==='string'?v:Array.isArray(v)?v.at(-1)?.content:'';
  if(typeof text!=='string'||!text.trim())throw Error('Model returned no text');
  return {type:'result',text,loadMs,generateMs:performance.now()-t};
 }catch(e){return {type:'error',message:stage+': '+String(e?.message||e)};}
}
export async function dispose(){if(generator){await generator.dispose();generator=null;backend=null;}}
