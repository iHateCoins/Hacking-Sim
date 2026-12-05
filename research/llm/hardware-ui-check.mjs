// Exercise the actual benchmark page controller with a fake DOM, pack and engine.
// This catches integration errors in the loop without loading the 700 MB model.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {repeatFlag} from './standalone/v14-quality.js';
const nodes=Object.fromEntries(['run','stop','backend','threads','suite','policy','cap','status','results','export'].map(id=>[id,{disabled:true,value:'',textContent:''}]));
Object.assign(nodes.backend,{value:'webgpu'});
Object.assign(nodes.threads,{value:'4'});
Object.assign(nodes.suite,{value:'20'});
Object.assign(nodes.policy,{value:'simulation-v14.3.1'});
const text='I have been thinking a lot about this lately and I want to take things one day at a time.';
const fixture={channel:'Private journal',contextPacket:{writer:'Test resident'},simulationEvidence:{source:{kind:'journal'}}};
let calls=0,disposals=0,exported=null,port;
const fakeEngine={generate:async()=>{calls++;return {type:'result',text,flags:[],generateMs:100,offloadedLayers:17};},dispose:async()=>{disposals++;}};
const sandbox={
 document:{getElementById:id=>nodes[id],visibilityState:'visible',createElement:()=>({click(){}})},
 navigator:{hardwareConcurrency:4,gpu:{requestAdapter:async()=>null},serviceWorker:{controller:{postMessage(){port.onmessage({data:{complete:true}});}}}},
 crossOriginIsolated:true,MessageChannel:class {constructor(){this.port1=port={close(){}};this.port2={};}},
 performance,Date,setTimeout,clearTimeout,setInterval,clearInterval,
 Blob:class {constructor(parts){exported=JSON.parse(parts.join(''));}},
 URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){}},
 createResearchCity:()=>({g:{world:{sim:{order:['p1'],people:{p1:{age:30}}}}}}),
 residentCase:()=>fixture,qualityCases:(_g,count)=>Array.from({length:count},(_,i)=>({...fixture,reviewId:'test-'+i})),
 Game:{},packages:{},parts:{},hostingStatus(){},repeatFlag,mockEngine:async()=>fakeEngine
};
let source=readFileSync(new URL('./standalone/hardware.js',import.meta.url),'utf8').replace(/^import .*;\r?$/gm,'');
const anchor="engine=backend==='wasm'?await import('./engine.js'):await import('./engine-v4.js');";
assert.ok(source.includes(anchor));
source=source.replace(anchor,'engine=await mockEngine();');
vm.runInNewContext(source,sandbox,{filename:'hardware.js'});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(nodes.run.disabled,false);
await nodes.run.onclick();
assert.equal(calls,20);
assert.equal(disposals,1);
assert.match(nodes.status.textContent,/Test ended/);
assert.equal(nodes.export.disabled,false);
nodes.export.onclick();
assert.equal(exported.rows.length,20);
assert.deepEqual(exported.rows[0].flags,[]);
assert.ok(exported.rows.slice(1).every(r=>r.flags.includes('near-duplicate recent draft')));
nodes.policy.value='simulation-v14.2';
await nodes.run.onclick();
nodes.export.onclick();
assert.equal(calls,40);
assert.ok(exported.rows.slice(20).every(r=>r.flags.length===0));
nodes.suite.value='3';nodes.policy.value='simulation-v14.3.1';
await nodes.run.onclick();
nodes.export.onclick();
assert.equal(calls,43);
assert.equal(disposals,3);
assert.ok(exported.rows.slice(40).every(r=>r.flags.length===0));
nodes.suite.value='100';nodes.policy.value='simulation-v14.3.2';
await nodes.run.onclick();nodes.export.onclick();
assert.equal(calls,143);assert.equal(disposals,4);
assert.equal(exported.version,'V14.3.2');assert.equal(exported.rows.length,143);
assert.deepEqual(exported.rows[43].flags,[]);
assert.ok(exported.rows.slice(44).every(r=>r.policy==='simulation-v14.3.2'&&r.flags.includes('near-duplicate recent draft')));
console.log('Hardware controller regression: 143 mocked results across comparison modes, final policy and quick benchmark');
