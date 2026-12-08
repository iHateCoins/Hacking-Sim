// M25.4 C: typed fictional institutional records on existing virtual servers.
// A record is a claim used by an institution, not the authoritative world event.
// File body owns the editable claim; org metadata owns provenance and versions.
import {getNode,put,file,updateContent} from './fs.js';
import {organizationTemplate,organizationRecordServer} from './organizations.js';
import {worldEvent,resolveWorldIdentity} from './world-events.js';
const PREFIX='/srv/records/',MAX_RECORDS=1024,MAX_HISTORY=12;
const own=(o,k)=>Object.hasOwn(o,k);
const equalKeys=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>own(obj,k));
const schemas={
 civic:{valid:d=>equalKeys(d,['status','finding','response'])&&['reported','reviewed','closed'].includes(d.status)&&['unattributed','insufficient evidence'].includes(d.finding)&&typeof d.response==='boolean'},
 credit:{valid:d=>equalKeys(d,['score'])&&Number.isInteger(d.score)&&d.score>=300&&d.score<=850},
 education:{
  source:(fact,org,person)=>org.kind==='school'&&fact?.subject?.type==='person'&&fact.subject.id===person.id&&fact.organization?.id===org.id&&['education.enrolled','education.assessed'].includes(fact.kind),
  fromFact:fact=>({status:fact.data.status,score:fact.data.score,attended:fact.data.attended}),
  valid:d=>equalKeys(d,['status','score','attended'])&&['enrolled','assessed'].includes(d.status)&&Number.isInteger(d.attended)&&d.attended>=0&&d.attended<=5&&(d.status==='enrolled'?d.score===null:Number.isInteger(d.score)&&d.score>=0&&d.score<=100&&d.attended===5)
 },
 employment:{
  source:(fact,org,person)=>fact?.subject?.type==='person'&&fact.subject.id===person.id&&fact.organization?.type==='org'&&fact.organization.id===org.id&&['employment.started','employment.ended','employment.salary'].includes(fact.kind),
  fromFact:fact=>({status:fact.kind==='employment.ended'?'ended':'active',role:fact.data.role,salary:fact.data.salary}),
  valid:d=>equalKeys(d,['status','role','salary'])&&['active','ended'].includes(d.status)&&typeof d.role==='string'&&d.role.length>0&&d.role.length<=80&&!/[\x00-\x1f]/.test(d.role)&&Number.isSafeInteger(d.salary)&&d.salary>=0&&d.salary<=10000000
 }
};
function collection(org,id){
 const c=organizationTemplate(org).collections.find(c=>c.id===id&&c.mode==='typed');
 return c&&own(schemas,id)?c:null;
}
const encode=(meta,data)=>meta.collection==='credit'?'member='+meta.member+'\nscore='+data.score:JSON.stringify({id:meta.id,subject:meta.subject,source:meta.source.id,...(meta.context?{context:meta.context}:{}),data},null,2);
const copy=x=>JSON.parse(JSON.stringify(x));
function parse(meta,text){
 if(typeof text!=='string'||text.length>4096)return null;
 if(meta.collection==='credit'){
  const match=/^member=([^\n]+)\nscore=(\d{3})\s*$/.exec(text);
  const data=match&&match[1]===meta.member?{score:Number(match[2])}:null;
  return schemas.credit.valid(data)?data:null;
 }
 try{
  const v=JSON.parse(text);
  if(!equalKeys(v,meta.context?['id','subject','source','context','data']:['id','subject','source','data'])||meta.context&&JSON.stringify(v.context)!==JSON.stringify(meta.context)||v.id!==meta.id||v.subject!==meta.subject||v.source!==meta.source.id||!schemas[meta.collection]?.valid(v.data))return null;
  return v.data;
 }catch{return null;}
}
function findHost(g,org,meta){
 const net=g.world.nets[meta.ip],m=net?.machines.find(m=>m.lan===meta.lan&&m.role==='server');
 return m&&(net?.orgId===org.id||org===g.s.civic&&net?.creditBureau&&g.s.credit?.ip===net.ip&&g.s.credit.lan===m.lan)?{net,m}:null;
}
function retain(meta,old,minute,actor){
 meta.history.push({version:meta.version,minute,actor,source:copy(meta.source),data:copy(old)});
 if(meta.history.length>MAX_HISTORY)meta.history.splice(0,meta.history.length-MAX_HISTORY);
 meta.version++;
}
// Internal only. No arbitrary fact creation, no lookup from public web or scripts.
export function publishInstitutionRecord(g,org,collectionId,subjectId,factId){
 if(resolveWorldIdentity(g,{type:'org',id:org?.id})!==org||!org)return null;
 const c=collection(org,collectionId),schema=schemas[collectionId],person=resolveWorldIdentity(g,{type:'person',id:subjectId}),fact=worldEvent(g,factId);
 if(!c||!person||!/^p[0-9]+$/.test(subjectId)||!schema.source(fact,org,person))return null;
 const data=schema.fromFact(fact);if(!schema.valid(data))return null;
 const id=org.id+':'+collectionId+':'+subjectId,path=c.path+'/'+subjectId+'.json';
 const records=org.institutionRecords??={};
 let meta=records[id];
 const source={id:fact.id,kind:fact.kind,minute:fact.m,revision:fact.revision,data:copy(fact.data)};
 if(meta){
  // Older events cannot silently undo a subsequent event or a manual correction.
  if(fact.revision<=meta.source.revision)return null;
  const host=findHost(g,org,meta),node=host&&getNode(host.m.fs,path),old=node?.t==='f'?parse(meta,node.c):null;
  if(!old)return null;
  retain(meta,old,g.clock.min,{type:'system',id:collectionId});
  meta.source=source;meta.updated=g.clock.min;updateContent(node,encode(meta,data),g.clock.min);
 }else{
  if(Object.keys(records).length>=MAX_RECORDS)return null;
  const host=organizationRecordServer(g,org);if(!host||getNode(host.m.fs,path))return null;
  meta={id,collection:collectionId,subject:subjectId,ip:host.net.ip,lan:host.m.lan,path,source,version:1,updated:g.clock.min,history:[]};
  put(host.m.fs,path,file(encode(meta,data),'root',false),g.clock.min);
  records[id]=meta;
 }
 return id;
}
export function institutionRecord(g,org,id){
 if(!org||(g.world.sim.orgs[org.id]!==org&&g.s.civic!==org)||!own(org.institutionRecords||{},id))return null;
 const meta=org.institutionRecords[id],host=findHost(g,org,meta),node=host&&getNode(host.m.fs,meta.path),data=node?.t==='f'?parse(meta,node.c):null;
 return data?{...copy(meta),data:copy(data)}:null;
}
// Only exact registered files on their original server are special. A copied
// record is ordinary text; no registry authority follows the copy.
export function protectedInstitutionRecord(g,s,path,ancestors=false){
 const org=s?.net?.creditBureau?g.s.civic:g?.world?.sim?.orgs?.[s?.net?.orgId];
 if(!org?.institutionRecords||typeof path!=='string')return null;
 if(!s.net.creditBureau&&!path.startsWith(PREFIX)&&!(ancestors&&PREFIX.startsWith(path+'/')))return null;
 return Object.values(org.institutionRecords).find(m=>m.ip===s.net.ip&&m.lan===s.m.lan&&(m.path===path||ancestors&&m.path.startsWith(path+'/')))||null;
}
export function editInstitutionRecord(g,s,path,node,text){
 const meta=protectedInstitutionRecord(g,s,path);
 if(!meta||s.kind!=='shell'||s.user!=='root'||node!==getNode(s.m.fs,path)||node.t!=='f'||node.x)return false;
 const old=parse(meta,node.c),next=parse(meta,text);
 if(!old||!next)return false;
 if(JSON.stringify(old)===JSON.stringify(next))return true;
 retain(meta,old,g.clock.min,{type:'session',user:s.user,device:JSON.stringify([s.net.ip,s.m.lan])});
 meta.updated=g.clock.min;updateContent(node,encode(meta,next),g.clock.min);return true;
}

// Registry-hosted collections use the same claim parser, versioning and file
// authorization as organization records. The existing credit file format is
// deliberately preserved. Domain owners alone supply source snapshots.
export function registryAuthority(g){
 return g.s.civic??={id:'civic-registry',cases:{},institutionRecords:{},lastReviewHour:-1};
}
function registryHost(g){
 const c=g.s.credit,net=g.world.nets[c?.ip],m=net?.machines.find(m=>m.lan===c?.lan&&m.role==='server');
 return net?.creditBureau&&m?{net,m}:null;
}
export function registryRecord(g,collection,subject){
 const org=g.s.civic;
 return org?institutionRecord(g,org,org.id+':'+collection+':'+subject):null;
}
export function publishRegistryClaim(g,collection,subject,source,data,context=null){
 if(!['civic','credit'].includes(collection)||!schemas[collection].valid(data)||!source||typeof source.id!=='string'||!Number.isSafeInteger(source.revision))return null;
 if(collection==='civic'&&!/^EV-[1-9][0-9]*$/.test(subject)||collection==='credit'&&subject!=='player')return null;
 const host=registryHost(g);if(!host)return null;
 const org=registryAuthority(g),records=org.institutionRecords??={},id=org.id+':'+collection+':'+subject;
 const path=collection==='credit'?g.s.credit.path:'/srv/records/civic/'+subject+'.json';
 let meta=records[id],node=getNode(host.m.fs,path);
 if(meta){
  if(source.revision<=meta.source.revision||!node||node.t!=='f')return null;
  const old=parse(meta,node.c);if(!old)return null;
  retain(meta,old,g.clock.min,{type:'system',id:collection});
  meta.source=copy(source);meta.updated=g.clock.min;updateContent(node,encode(meta,data),g.clock.min);
 }else{
  if(Object.keys(records).length>=MAX_RECORDS)return null;
  meta={id,collection,subject,ip:host.net.ip,lan:host.m.lan,path,source:copy(source),version:1,updated:g.clock.min,history:[],...(collection==='credit'?{member:g.p.user}:context?{context:copy(context)}:{})};
  if(node){
   // Only adopt the existing member record, never overwrite an arbitrary file.
   if(collection!=='credit'||node.t!=='f'||node.x||node.o!=='root'||node.p||!parse(meta,node.c))return null;
   if(parse(meta,node.c).score!==data.score)return null;
  }else{
   if(collection==='credit')return null;
   put(host.m.fs,path,file(encode(meta,data),'root',false),g.clock.min);
  }
  records[id]=meta;
 }
 return id;
}
export function removeCivicClaim(g,subject){
 const org=g.s.civic,id=org?.id+':civic:'+subject,meta=org?.institutionRecords?.[id];
 if(!meta)return;
 const host=findHost(g,org,meta),parent=host&&getNode(host.m.fs,'/srv/records/civic');
 if(parent?.t==='d')delete parent.c[subject+'.json'];
 delete org.institutionRecords[id];
}

// Keep bounded internal historical snapshots when an institution closes;
// no old server remains live and archives are not a discovery surface.
export function archiveInstitutionRecords(g,org){
 const records=Object.keys(org.institutionRecords||{}).map(id=>institutionRecord(g,org,id)).filter(Boolean);
 if(!records.length)return 0;
 const archive=g.s.institutionArchive??=[];
 for(const record of records)archive.push({organization:org.id,name:org.name||org.id,closedAt:g.clock.min,record});
 if(archive.length>256)archive.splice(0,archive.length-256);
 return records.length;
}
