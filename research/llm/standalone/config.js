export const threadChoices=[1,2,3,4,6];
export const contextChoices=[512,1024,2048,4096,8192,16384,32768];
export const batchChoices=[32,64,128,256,512];
export const outputChoices=[32,64,128,256,512,1024];
export function resolveConfig(input={},isolated=false){
 const requestedThreads=Number(input.threads??3),contextTokens=Number(input.contextTokens??2048);
 const batchTokens=Number(input.batchTokens??64);
 const outputLimit=input.outputLimit==='prompt'||input.outputLimit==null?'prompt':Number(input.outputLimit);
 if(!batchChoices.includes(batchTokens)||!threadChoices.includes(requestedThreads)||!contextChoices.includes(contextTokens)||(outputLimit!=='prompt'&&!outputChoices.includes(outputLimit)))throw Error('Unsupported inference configuration');
 return {requestedThreads,threads:isolated?requestedThreads:1,contextTokens,outputLimit,batchTokens};
}
