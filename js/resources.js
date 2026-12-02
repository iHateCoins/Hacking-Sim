// GreyOS simulated hardware and runtime accounting. No host resource access.
const RAM=[4,8,16,32,64], CPU=[2,4,8,32], GPU=[1,2.5,5,9];
const NET=[25,100,500,1000], DISK={storage0:256,storage1:512};
const APP_RAM={terminal:1.25,browser:.35,files:.08,notepad:.08,map:.25,resources:.06,netscope:.12,software:.10,developer:.30,programs:.10,playerApp:.10};
const SYSTEM_RAM=1.0, TASK_RAM=.18;
const round=n=>Math.round(n*100)/100;
const pct=(used,total)=>total>0?Math.min(100,Math.round(used/total*100)):0;
function bytes(n){if(!n)return 0;if(n.t==='f')return typeof n.c==='string'?n.c.length*2:0;return Object.values(n.c||{}).reduce((sum,v)=>sum+bytes(v),0);}
function allocation(kind,rs){
      const background=rs.filter(r=>!r.foreground).reduce((n,r)=>n+r[kind],0);
      const foreground=rs.filter(r=>r.foreground).reduce((n,r)=>n+r[kind],0);
      // Keep a small interactive share even when background traffic is fully
      // booked. Short bursts do not alter the existing paid compute cycles.
      const reserved=Math.min(foreground?.9:1,background);
      const share=foreground?Math.min(1,(1-reserved)/foreground):1;
      return {used:reserved+foreground*share,share,reserved,backgroundShare:background?reserved/background:1};
}
const modeName={mining:'Mining client',distributed:'Distributed compute',research:'Research engine'};
export const resourceMethods={
  initResources(){
    // Runtime-only foreground processes; persistent compute/link work is
    // derived from its authoritative state, never duplicated in saves.
    this.resourceTasks=new Map();
    this.resourceWindows=()=>[];
  },
  resourceHardware(lan=this.homeNet.machines[1].lan){
    const m=this.homeDevice(lan);if(!m||m.isRouter)return null;
    const primary=m===this.homeNet.machines[1],kind=this.s.defense.devices[lan]?.kind;
    if(primary){
      const laptop=this.s.rig.active==='laptop',h=this.p.hw;
      const storage=laptop?128:DISK[this.rigInstalled('storage')?.model]||256;
      return {lan,host:m.host,active:m.active!==false,cpu:CPU[h.cpu]||2,cpuSpeed:this.spec('cpu').mult*this.rigFactor('cpu'),
        gpu:GPU[h.gpu]||1,gpuSpeed:this.spec('gpu').mult*this.rigFactor('gpu'),ram:RAM[h.ram]||4,
        storage,storageType:laptop?'Laptop drive':this.rigInstalled('storage')?.model==='storage1'?'SSD':'Hard drive',
        condition:this.rigFactor(),primary:true};
    }
    const large=kind==='workstation',condition=Math.max(.2,(this.s.compute.devices[lan]?.condition||10000)/10000);
    return {lan,host:m.host,active:m.active!==false,cpu:large?8:4,cpuSpeed:(large?2.6:1.7)*condition,
      gpu:large?5:1,gpuSpeed:(large?5:1)*condition,ram:large?16:8,storage:large?512:256,storageType:'SSD',condition,primary:false};
  },
  resourceNetworkCapacity(){
    const l=this.s.living;if(!this.livingOnline())return 0;
    return this.livingWired()?(NET[l.wiredTier]||25):l.link==='shared'?15:8;
  },
  resourceRows(lan){
    const h=this.resourceHardware(lan);if(!h||!h.active)return [];
    const rows=[{id:'system',name:'GreyOS system',ram:SYSTEM_RAM,cpu:0,gpu:0,net:0}];
    if(h.primary){
      for(const w of this.resourceWindows()){
        rows.push({id:w.id,name:w.name,ram:APP_RAM[w.kind]??.08,cpu:0,gpu:0,net:0});
      }
      for(const [id,t] of this.resourceTasks)if(t.lan===lan){
        rows.push({id:'task:'+id,name:t.label,ram:t.ram??TASK_RAM,cpu:t.kind==='cpu'?1:0,gpu:t.kind==='gpu'?1:0,net:t.kind==='net'?1:0,foreground:true});
      }
      const work=this.s.living.linkLab?.work;
      if(work&&['survey','decode'].includes(work.stage))rows.push({id:'linklab',name:'LinkLab '+work.stage,ram:.15,cpu:work.stage==='decode'?.25:0,gpu:0,net:0});
    }
    const run=this.s.compute.devices[lan]?.run;
    if(run)rows.push({id:'compute',name:modeName[run.mode]||'Compute workload',ram:.5+run.capacity*.25,cpu:run.mode==='mining'?.08:.25,gpu:run.mode==='mining'?.25:0,
      net:this.computeBandwidth()>0?run.capacity/this.computeBandwidth():0,background:true});
    return rows;
  },
  resourceNetworkRows(){
    return this.homeNet.machines.filter(m=>!m.isRouter).flatMap(m=>this.resourceRows(m.lan).filter(r=>r.net>0).map(r=>({...r,lan:m.lan})));
  },
  resourceNetworkState(){
    const rows=this.resourceNetworkRows(),a=allocation('net',rows),capacity=this.resourceNetworkCapacity();
    return {capacity,allocated:capacity?round(capacity*a.used):0,
      rows:rows.map(r=>({...r,mbps:round(capacity*r.net*(r.foreground?a.share:a.backgroundShare))}))};
  },
  resourceSnapshot(lan=this.homeNet.machines[1].lan,includeStorage=true){
    const h=this.resourceHardware(lan);if(!h)return null;
    const rows=this.resourceRows(lan),ram=rows.reduce((n,r)=>n+r.ram,0);
    const cpu=allocation('cpu',rows),gpu=allocation('gpu',rows),net=allocation('net',this.resourceNetworkRows());
    const capacity=this.resourceNetworkCapacity(),disk=includeStorage?bytes(this.homeDevice(lan).fs)/1e9:0;
    const allocated=rows.map(r=>({...r,
      cpuPct:pct(r.cpu*(r.foreground?cpu.share:cpu.backgroundShare),1),
      gpuPct:pct(r.gpu*(r.foreground?gpu.share:gpu.backgroundShare),1),
      mbps:round(capacity*r.net*(r.foreground?net.share:net.backgroundShare))}));
    return {hardware:h,rows:allocated,ram:round(ram),cpu:pct(cpu.used,1),gpu:pct(gpu.used,1),cpuShare:cpu.share,gpuShare:gpu.share,
      net:capacity?round(capacity*net.used):0,netCapacity:capacity,netShare:net.share,disk,storage:h.storage,
      bottlenecks:[...(ram>=h.ram*.85?['Memory']:[]),...(cpu.used>=.95?['CPU']:[]),...(gpu.used>=.95?['GPU']:[]),...(capacity&&net.used>=.95?['Network']:[])]};
  },
  resourceCanFit(lan,ram){
    const h=this.resourceHardware(lan);if(!h||!h.active)return false;
    return this.resourceRows(lan).reduce((n,r)=>n+r.ram,0)+ram<=h.ram+1e-9;
  },
  resourceCanOpenPlayerApp(){
    return this.resourceCanFit(this.homeNet.machines[1].lan,APP_RAM.playerApp);
  },
  resourceCanOpenTerminal(){
    return this.resourceCanFit(this.homeNet.machines[1].lan,APP_RAM.terminal+TASK_RAM);
  },
  resourceCanCompute(lan,capacity){
    return this.resourceCanFit(lan,.5+capacity*.25);
  },
  resourceStartTask(id,label,kind,ram=TASK_RAM){
    if(!['cpu','gpu','net'].includes(kind))return true;
    const lan=this.homeNet.machines[1].lan;
    if(!Number.isFinite(ram)||ram<TASK_RAM||!this.resourceCanFit(lan,ram))return false;
    this.resourceTasks.set(id,{id,lan,label,kind,ram});return true;
  },
  resourceResizeTask(id,ram){
    const t=this.resourceTasks.get(id);if(!t||!Number.isFinite(ram)||ram<TASK_RAM)return false;
    const delta=ram-(t.ram??TASK_RAM);if(delta>0&&!this.resourceCanFit(t.lan,delta))return false;
    t.ram=ram;return true;
  },
  resourceEndTask(id){this.resourceTasks.delete(id);},
  resourceTaskRate(id,kind){
    if(!['cpu','gpu','net'].includes(kind))return 1;
    const q=this.resourceSnapshot(this.homeNet.machines[1].lan,false);
    if(kind==='cpu')return q.hardware.cpuSpeed*q.cpuShare;
    if(kind==='gpu')return q.hardware.gpuSpeed*q.gpuShare;
    return this.netMult()*q.netShare;
  }
};
