// Experimental pinned Wllama 4.0.0. Keep the proven 2.3.7 engine independent.
import {buildPrompt,inspectOutput} from './prompts.js';
import {joinCompletion} from './v11.js';
import {samplingFor} from './sampling.js';
let llama=null,key=null,offloaded=0,logs=[],compat=false;
const url=p=>new URL(p,import.meta.url).href;
export function observedOffload(lines){
 let count=0;
 for(const line of lines){
  const m=String(line).match(/offloaded\s+(\d+)\s*\/\s*\d+\s+layers\s+to\s+GPU/i);
  if(m)count=Number(m[1]);
 }
 return count;
}
export async function dispose(){const x=llama;llama=null;key=null;offloaded=0;if(x)await x.exit();}
export async function generate(m,report=()=>{}){
 let stage='Checking hardware',loadMs=0;
 const step=s=>{stage=s;report({type:'stage',stage:s});};
 try{
  const gpu=m.backend==='webgpu',threads=gpu?1:Math.max(1,Math.min(4,Number(m.context.threads)||2));
  if(!gpu&&m.backend!=='wasm4')throw Error('Unsupported backend');
  if(gpu&&!await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}))throw Error('No WebGPU adapter');
  const nextKey=m.backend+':'+threads;
  if(key!==nextKey&&llama)await dispose();
  if(!llama){
   const start=performance.now();
   step('Import Wllama 4.0.0');
   const {Wllama}=await import('./runtime-v4/esm/index.js');
   logs=[];const log=(...args)=>{logs.push(args.map(a=>{try{return typeof a==='string'?a:JSON.stringify(a);}catch{return String(a);}}).join(' '));if(logs.length>500)logs.shift();};
   llama=new Wllama({default:url('./runtime-v4/esm/wasm/wllama.wasm')},{logger:{debug:log,info:log,warn:log,error:log,log},allowOffline:true});
   llama.setCompat({wasm:url('./runtime-v4/compat/wllama.wasm')});
   step('Read verified model');
   const manifestResponse=await fetch(url('./models/chunks.json'));
   if(!manifestResponse.ok)throw Error('Model chunk manifest unavailable');
   const manifest=await manifestResponse.json();
   if(manifest.bytes!==695755488||!Array.isArray(manifest.chunks)||manifest.chunks.length!==42)throw Error('Invalid model chunk manifest');
   const parts=[];
   for(let i=0;i<manifest.chunks.length;i++){
    const part=manifest.chunks[i];
    if(part.path!=='models/chunk-'+String(i).padStart(3,'0')+'.bin')throw Error('Unexpected chunk order');
    step('Read verified LFM2.5 chunk '+(i+1)+'/'+manifest.chunks.length);
    const res=await fetch(url('./'+part.path));
    if(!res.ok)throw Error('Model chunk read failed: '+part.path+' '+res.status);
    const blob=await res.blob();
    if(blob.size!==part.bytes||blob.size!==Math.min(16*1024*1024,695755488-i*16*1024*1024))throw Error('Unexpected LFM2.5 chunk size');
    parts.push(blob);
   }
   const blob=new Blob(parts,{type:'application/octet-stream'});
   if(blob.size!==695755488)throw Error('Unexpected reconstructed LFM2.5 size');

   step('Initialize '+(gpu?'WebGPU':'V4 CPU')+' model');
   await llama.loadModel([blob],{n_threads:threads,n_ctx:1024,n_batch:64,n_parallel:1,n_gpu_layers:gpu?99999:0,rpc_workers:0});
   offloaded=observedOffload(logs);
   compat=!!llama.getWorkerResources().compat;
   if(gpu&&offloaded===0)throw Error('GPU offload not confirmed by runtime; refusing silent CPU fallback');
   if(!gpu&&offloaded!==0)throw Error('CPU comparison unexpectedly offloaded layers');
   if(llama.getModelMetadata().meta['general.architecture']!=='lfm2')throw Error('Unexpected model architecture');
   key=nextKey;loadMs=performance.now()-start;
  }
  const p=buildPrompt(m.context),sampling=samplingFor(m.context.variation||'balanced');
  const maxTokens=Math.min(256,Number(m.context.outputLimit)||256);
  const tokens=await llama.tokenize(p.formatted,{addSpecial:false,parseSpecial:true});
  if(tokens[0]!==llama.getBOS()||tokens.length+maxTokens+8>1024)throw Error('Invalid prompt token budget or BOS');
  step('Generate '+m.backend+' text');
  const start=performance.now();
  const result=await llama.createCompletion({prompt:p.formatted,max_tokens:maxTokens,temperature:sampling.temp,top_k:sampling.top_k,top_p:sampling.top_p,penalty_repeat:sampling.penalty_repeat,cache_prompt:false,stream:false});
  const generateMs=performance.now()-start;
  const raw=result.choices?.[0]?.text||'';
  const {text,flags}=inspectOutput(joinCompletion(p.prefix,raw),m.context);
  if(result.choices?.[0]?.finish_reason==='length')flags.push('output limit reached');
  if(!text.trim())throw Error('No generated text');
  return {type:'result',text,raw,flags,loadMs,generateMs,promptVersion:p.version,promptTokens:tokens.length,outputTokens:result.usage?.completion_tokens??null,timings:result.timings??null,backend:m.backend,offloadedLayers:offloaded,compat,actualThreads:llama.getNumThreads(),runtime:'4.0.0'};
 }catch(e){
  const message=stage+': '+String(e?.message||e),nativeLog=logs.slice(-40);
  try{await dispose();}catch{}
  return {type:'error',message,backend:m.backend,nativeLog};
 }
}
