// Wllama owns its inference worker. Do not nest it in another worker.
import {buildPrompt,inspectOutput} from './prompts.js';
import {samplingFor} from './sampling.js';
import {sentenceBoundary,matchingPrefix} from './generation-policy.js';
import {resolveConfig} from './config.js';
let llama=null,loaded=false,loadedKey=null;
const url=p=>new URL(p,import.meta.url).href;
export async function generate(m,report){
 let stage='Import Wllama';
 const step=s=>{stage=s;report({type:'stage',stage});};
 try{
  if(m.backend!=='wasm')throw Error('Unsupported inference backend');
  const cfg=resolveConfig(m.context,globalThis.crossOriginIsolated===true&&typeof SharedArrayBuffer!=='undefined');
  const key=cfg.threads+':'+cfg.contextTokens+':'+cfg.batchTokens;
  if(loaded&&loadedKey!==key)await dispose();
  let loadMs=0;
  if(!loaded){
   step('Import Wllama');
   const {Wllama}=await import('./runtime/esm/index.js');
   const t=performance.now();
   const wasm=url('./runtime/esm/single-thread/wllama.wasm');
   llama=new Wllama({'single-thread/wllama.wasm':wasm,'multi-thread/wllama.wasm':url('./runtime/esm/multi-thread/wllama.wasm')});
   step('Read verified Qwen GGUF from offline cache');
   const manifestResponse=await fetch(url('./models/chunks.json'));
   if(!manifestResponse.ok)throw Error('Model chunk manifest unavailable');
   const manifest=await manifestResponse.json();
   if(manifest.bytes!==824178784||!Array.isArray(manifest.chunks)||manifest.chunks.length!==50)throw Error('Invalid model chunk manifest');
   const parts=[];
   for(let i=0;i<manifest.chunks.length;i++){
    const part=manifest.chunks[i];
    if(part.path!=='models/chunk-'+String(i).padStart(3,'0')+'.bin')throw Error('Unexpected chunk order');
    step('Read verified Qwen chunk '+(i+1)+'/'+manifest.chunks.length);
    const res=await fetch(url('./'+part.path));
    if(!res.ok)throw Error('Model chunk read failed: '+part.path+' '+res.status);
    const blob=await res.blob();
    if(blob.size!==part.bytes||blob.size!==Math.min(16*1024*1024,824178784-i*16*1024*1024))throw Error('Unexpected Qwen chunk size');
    parts.push(blob);
   }
   const blob=new Blob(parts,{type:'application/octet-stream'});
   if(blob.size!==824178784)throw Error('Unexpected reconstructed Qwen size');
   step('Initialize Q3_K_M Wllama: '+cfg.threads+' requested thread(s), '+cfg.contextTokens+' context, batch '+cfg.batchTokens);
   await llama.loadModel([blob],{n_threads:cfg.threads,n_ctx:cfg.contextTokens,n_batch:cfg.batchTokens,seed:-1});
   loaded=true;loadedKey=key;loadMs=performance.now()-t;
  }
  const p=buildPrompt(m.context);
  const maxTokens=cfg.outputLimit==='prompt'?p.maxTokens:cfg.outputLimit;
  const actualThreads=llama.getNumThreads();
  const loadedInfo=llama.getLoadedContextInfo();
  const actualBatch=loadedInfo.n_batch;
  const actualContext=loadedInfo.n_ctx;
  const sampling=samplingFor(m.context.variation||'balanced');
  step('Check prompt context');
  const tokens=await llama.tokenize(p.formatted,true);
  if(tokens.length+maxTokens+8>actualContext)return {type:'error',message:'Prompt plus output budget exceeds '+actualContext+' tokens. Increase context or shorten input/output.'};
  const cacheRequested=m.context.prefixCache===true;
  const stopRequested=m.context.sentenceStop===true;
  let cachedPrefixTokens=0,cacheWarning=null,useCache=false;
  const t=performance.now();
  // Only v7's fixed system prefix is eligible; never reuse the previous NPC's facts.
  if(cacheRequested&&p.systemPrefix){
   step('Prepare shared instruction prefix');
   try{
    const seq=[...tokens],prefix=await llama.tokenize(p.systemPrefix,true);
    if(llama.mustAddBosToken()&&seq[0]!==llama.getBOS())seq.unshift(llama.getBOS());
    if(llama.mustAddBosToken()&&prefix[0]!==llama.getBOS())prefix.unshift(llama.getBOS());
    const old=await llama.getCachedTokens();
    cachedPrefixTokens=matchingPrefix(old,seq,matchingPrefix(prefix,seq,prefix.length));
    if(cachedPrefixTokens>0){await llama.kvRemove(cachedPrefixTokens,-1);useCache=true;}
   }catch(err){cachedPrefixTokens=0;useCache=false;cacheWarning='Prefix preparation failed; using fresh prompt: '+String(err?.message||err);}
  }
  step('Generate text');
  let firstTokenMs=null,lastTokenMs=null,sampledTokens=0,stopAt=null;
  const output=await llama.createCompletion(p.formatted,{nPredict:maxTokens,sampling,useCache,onNewToken:(_token,_piece,currentText,control)=>{
   const elapsed=performance.now()-t;
   if(firstTokenMs===null)firstTokenMs=elapsed;
   lastTokenMs=elapsed;sampledTokens++;
   if(stopRequested&&!p.prefix){const boundary=sentenceBoundary(currentText,m.context.channel);if(boundary!==null){stopAt=boundary;control.abortSignal();}}
  }});
  const generateMs=performance.now()-t;
  const raw=String(output??'');
  const accepted=stopAt===null?raw:raw.slice(0,stopAt);
  const displayedRaw=p.prefix?p.prefix+accepted.trimStart():accepted;
  const {text,flags}=inspectOutput(displayedRaw,m.context);
  const stopReason=stopAt!==null?'sentence boundary':sampledTokens>=maxTokens?'output limit':'model end';
  if(stopReason==='output limit')flags.push('output limit reached');
  if(!raw.trim()||!text)throw Error('Model returned no text');
  const outputTokens=(await llama.tokenize(text,false)).length;
  return {type:'result',text,raw,stopReason,cacheRequested,cachedPrefixTokens,cacheWarning,stopRequested,assistantPrefix:p.prefix||'',flags,firstTokenMs,lastTokenMs,sampledTokens,decodeTokPerSec:sampledTokens>1&&lastTokenMs>firstTokenMs?(sampledTokens-1)*1000/(lastTokenMs-firstTokenMs):null,promptVersion:p.version,promptTokens:tokens.length,outputTokens,prompt:p.formatted,sampling,config:{...cfg,actualThreads,actualBatch,actualContext,maxTokens,isolated:globalThis.crossOriginIsolated===true},loadMs,generateMs};
 }catch(e){
  try{await dispose();}catch{}
  return {type:'error',message:stage+': '+String(e?.message||e)};
 }
}
export async function dispose(){const instance=llama;llama=null;loaded=false;loadedKey=null;if(instance)await instance.exit();}
