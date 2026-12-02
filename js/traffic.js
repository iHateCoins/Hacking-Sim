// NetScope: fictional traffic accounting. Never accesses host networking.
import { getNode, put, file, updateContent, nodeMetadata } from './fs.js';
import { fmt } from './clock.js';
const EVENT_CAP=160, SAMPLE_CAP=120, LOG_CAP=120;
const nonnegative=x=>Number.isFinite(x)?Math.max(0,Math.floor(x)):0;
export const trafficMethods={
  initTraffic(){
    this.s.traffic??={seq:1,events:[],samples:[]};
    this.s.traffic.events??=[];this.s.traffic.samples??=[];
    this.s.traffic.seq??=1;
    this.trafficLastSample=null;
  },
  trafficRecord({lan,app,peer,direction,bytes=null,kind='activity'}){
    const t=this.s.traffic;
    if(!t||!this.homeNet.machines.some(m=>m.lan===lan&&!m.isRouter))return;
    if(!['in','out','local'].includes(direction))return;
    t.events.push({id:t.seq++,minute:this.clock.min,lan,attachment:this.livingAttachmentInfo?.()||null,app:String(app),peer:String(peer||'Unspecified simulated peer'),direction,
      bytes:bytes==null?null:nonnegative(bytes),kind});
    if(t.events.length>EVENT_CAP)t.events.splice(0,t.events.length-EVENT_CAP);
  },
  trafficLocal(s){return !!s.net.player||this.livingAttachment?.()?.net===s.net;},
  trafficSession(s,kind){
    if(!s||s.local||s.net.player||!this.livingOnline())return;
    this.trafficRecord({lan:this.homeNet.machines[1].lan,app:'Terminal',peer:s.net.name||s.net.ip,
      direction:this.trafficLocal(s)?'local':'out',kind});
  },
  trafficDownload(s,n){
    if(!s||s.local||(!s.net.player&&!this.livingOnline()))return;
    this.trafficRecord({lan:this.homeNet.machines[1].lan,app:'File transfer',peer:s.net.name||s.net.ip,
      direction:this.trafficLocal(s)?'local':'in',bytes:nodeMetadata(n).size,kind:'Completed download'});
  },
  trafficUpload(s,n){
    if(!s||s.local||(!s.net.player&&!this.livingOnline()))return;
    this.trafficRecord({lan:this.homeNet.machines[1].lan,app:'File transfer',peer:s.net.name||s.net.ip,
      direction:this.trafficLocal(s)?'local':'out',bytes:nodeMetadata(n).size,kind:'Completed upload'});
  },
  trafficLive(){
    const q=this.resourceNetworkState(),hosts=new Map(this.homeNet.machines.map(m=>[m.lan,m.host]));
    return {capacity:q.capacity,allocated:q.allocated,rows:q.rows.map(r=>({lan:r.lan,host:hosts.get(r.lan),name:r.name,mbps:r.mbps}))};
  },
  trafficSample(){
    const t=this.s.traffic;if(!t||!this.hasItem('netscope'))return;
    const slot=Math.floor(this.clock.min/5);
    if(this.trafficLastSample===slot||t.samples.at(-1)?.slot===slot)return;
    this.trafficLastSample=slot;
    const q=this.trafficLive();
    t.samples.push({slot,minute:this.clock.min,allocated:q.allocated,capacity:q.capacity});
    if(t.samples.length>SAMPLE_CAP)t.samples.splice(0,t.samples.length-SAMPLE_CAP);
  },
  trafficView(lan=null){
    if(!this.hasItem('netscope'))return null;
    const q=this.trafficLive(),t=this.s.traffic;
    const events=t.events.filter(e=>!lan||e.lan===lan);
    return {...q,attachment:this.livingAttachmentInfo?.()||null,rows:q.rows.filter(r=>!lan||r.lan===lan),events:events.slice().reverse(),
      samples:t.samples.slice(),received:events.reduce((n,e)=>n+(e.direction==='in'?e.bytes||0:0),0),
      sent:events.reduce((n,e)=>n+(e.direction==='out'?e.bytes||0:0),0)};
  },
  npcNetworkRecord(net,source,destination,service,id,minute,bytes=null){
    if(!net||net.player)return;
    const m=net.machines.find(x=>x.isRouter);if(!m)return;
    const path='/var/network.log',old=getNode(m.fs,path);
    const folder=getNode(m.fs,'/var');
    if(folder&&folder.t!=='d'||old&&(old.t!=='f'||old.x))return;
    const stamp=fmt(minute);
    const line='['+stamp.date+' '+stamp.time+'] ['+id+'] '+source+' → '+destination+' · '+service+(bytes==null?'':' · '+nonnegative(bytes)+' B payload');
    const content=((old?.c?old.c.split('\n'):[]).concat(line.replace(/[\r\n]/g,' '))).slice(-LOG_CAP).join('\n');
    if(old)updateContent(old,content,Math.max(old.modified??minute,minute));
    else put(m.fs,path,file(content,'root',true),minute);
  }
};
