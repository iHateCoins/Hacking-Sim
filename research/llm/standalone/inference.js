// Bootstrap with no static imports, so startup errors are reported.
let busy=false;
self.postMessage({type:'stage',stage:'Worker started'});
self.onmessage=async({data:m})=>{
 if(m?.type!=='generate'||busy)return;
 busy=true;
 try{
  self.postMessage({type:'stage',stage:'Import shared engine'});
  const {generate}=await import('./engine.js');
  self.postMessage(await generate(m,x=>self.postMessage(x)));
 }catch(e){self.postMessage({type:'error',message:'Worker bootstrap: '+String(e?.message||e)});}
 finally{busy=false;}
};
