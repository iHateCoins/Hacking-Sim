// Wllama owns its inference worker. Do not nest it in another worker.
let llama=null,loaded=false;
const url=p=>new URL(p,import.meta.url).href;
const clean=s=>String(s).replace(/<\|(?:im_start|im_end|endoftext)\|>/g,'');
export async function generate(m,report){
 let stage='Import Wllama';
 const step=s=>{stage=s;report({type:'stage',stage});};
 try{
  if(m.backend!=='wasm')throw Error('Only single-thread CPU inference is enabled.');
  let loadMs=0;
  if(!loaded){
   step('Import Wllama');
   const {Wllama}=await import('./runtime/esm/index.js');
   const t=performance.now();
   const wasm=url('./runtime/esm/single-thread/wllama.wasm');
   llama=new Wllama({'single-thread/wllama.wasm':wasm,'multi-thread/wllama.wasm':wasm});
   step('Read verified GGUF from offline cache');
   const res=await fetch(url('./models/smollm2-360m-q4_k_m.gguf'));
   if(!res.ok)throw Error('Model cache read failed: '+res.status);
   const blob=await res.blob();
   if(!blob.size)throw Error('Empty model file');
   step('Initialize Wllama: single thread, 512-token context');
   await llama.loadModel([blob],{n_threads:1,n_ctx:512,n_batch:64});
   loaded=true;loadMs=performance.now()-t;
  }
  // SmolLM2 ChatML template, with explicit system role. No unrelated example.
  const prompt='<|im_start|>system\nWrite short first-person messages for ordinary residents. Speak as the resident, not as an AI. Use only the given situation. Return the message only.<|im_end|>\n<|im_start|>user\n'+clean(m.prompt)+'<|im_end|>\n<|im_start|>assistant\n';
  step('Generate text');
  const t=performance.now();
  const output=await llama.createCompletion(prompt,{nPredict:48,sampling:{temp:0,top_k:1,top_p:1,penalty_repeat:1.1}});
  const text=String(output??'').split('<|im_end|>')[0].split('<|im_start|>')[0].trim();
  if(!text)throw Error('Model returned no text');
  return {type:'result',text,loadMs,generateMs:performance.now()-t};
 }catch(e){
  try{await dispose();}catch{}
  return {type:'error',message:stage+': '+String(e?.message||e)};
 }
}
export async function dispose(){const instance=llama;llama=null;loaded=false;if(instance)await instance.exit();}
