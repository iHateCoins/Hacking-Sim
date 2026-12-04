// Wllama owns its inference worker. Do not nest it in another worker.
import {buildPrompt,inspectOutput} from './prompts.js';
import {samplingFor} from './sampling.js';
let llama=null,loaded=false;
const url=p=>new URL(p,import.meta.url).href;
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
   step('Read verified Qwen GGUF from offline cache');
   const res=await fetch(url('./models/qwen2.5-0.5b-instruct-q4_k_m.gguf'));
   if(!res.ok)throw Error('Model cache read failed: '+res.status);
   const blob=await res.blob();
   if(blob.size!==397808192)throw Error('Unexpected Qwen GGUF size: '+blob.size);
   step('Initialize Wllama: single thread, 512-token context');
   await llama.loadModel([blob],{n_threads:1,n_ctx:512,n_batch:64,seed:-1});
   loaded=true;loadMs=performance.now()-t;
  }
  const p=buildPrompt(m.context);
  const sampling=samplingFor(m.context.variation||'balanced');
  step('Check prompt context');
  const tokens=await llama.tokenize(p.formatted,true);
  if(tokens.length+p.maxTokens+8>512)return {type:'error',message:'Prompt is too long for the 512-token context. Shorten facts or intent and retry.'};
  step('Generate text');
  const t=performance.now();
  const output=await llama.createCompletion(p.formatted,{nPredict:p.maxTokens,sampling});
  const generateMs=performance.now()-t;
  const raw=String(output??'');
  const {text,flags}=inspectOutput(raw,m.context);
  if(!text)throw Error('Model returned no text');
  const outputTokens=(await llama.tokenize(text,false)).length;
  return {type:'result',text,raw,flags,promptVersion:p.version,promptTokens:tokens.length,outputTokens,prompt:p.formatted,sampling,loadMs,generateMs};
 }catch(e){
  try{await dispose();}catch{}
  return {type:'error',message:stage+': '+String(e?.message||e)};
 }
}
export async function dispose(){const instance=llama;llama=null;loaded=false;if(instance)await instance.exit();}
