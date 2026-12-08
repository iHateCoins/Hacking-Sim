// M25.4 organization layouts. These describe fictional institutions only.
// Roles, staff and devices still belong to the existing society/network model.
import {ORG_KINDS} from './data.js';
const definitions={
 school:[['teaching',['teacher']],['student-services',['counselor']],['administration',['principal','admin']]],
 bank:[['customer-service',['teller']],['lending',['loan_officer']],['operations',['analyst']],['administration',['admin','manager']]],
 clinic:[['care',['doctor','nurse']],['intake',['receptionist']],['administration',['admin','office manager']]],
 logistics:[['transport',['driver','dispatcher']],['operations',['clerk']],['administration',['admin','manager']]],
 law:[['legal',['lawyer','paralegal']],['operations',['clerk']],['administration',['admin']]],
 retail:[['sales',['cashier']],['inventory',['stock']],['administration',['manager','admin']]],
 tech:[['engineering',['engineer','designer']],['support',['support']],['administration',['admin','ceo']]],
 news:[['editorial',['reporter','editor','photographer']],['administration',['admin']]],
 utility:[['operations',['technician','dispatcher','clerk']],['administration',['admin','manager']]]
};
export function organizationTemplate(org){
 const def=ORG_KINDS[org.kind]||org;
 const roles=Object.keys(org.roles||def.roles||{staff:1});
 const departments=(definitions[org.kind]||[]).map(([id,rs])=>({id,roles:rs.filter(r=>roles.includes(r))})).filter(d=>d.roles.length);
 const rest=roles.filter(r=>!departments.some(d=>d.roles.includes(r)));
 if(rest.length)departments.push({id:'general',roles:rest});
 const collections=[];
 if(org.ledger??def.ledger)collections.push({id:'accounts',department:'administration',path:'/srv/ledger/accounts.db',policy:'root',mode:'legacy-ledger'});
 if(org.grades??def.grades){
  collections.push({id:'grades',department:'administration',path:'/srv/db/grades.db',policy:'root',mode:'index'});
  collections.push({id:'education',department:'administration',path:'/srv/records/education',policy:'root',mode:'typed'});
 }
 if(org.customers??def.customers)collections.push({id:'clients',department:'administration',path:'/srv/data/clients.db',policy:'root',mode:'legacy-clients'});
 // Employment records use existing record servers; no synthetic extra devices.
 if(collections.length)collections.push({id:'employment',department:'administration',path:'/srv/records/employment',policy:'root',mode:'typed'});
 return {kind:org.kind,departments,collections,devices:{staffLimit:6,staffServices:['ssh','http','sql','rdp','ftp','smtp'],recordServices:['ssh','sql','http'],recordServer:collections.length>0}};
}
export function departmentForRole(org,role){
 return organizationTemplate(org).departments.find(d=>d.roles.includes(role))?.id||'general';
}
// Internal authoritative view, never a player-visible discovery API.
export function organizationView(g,orgId){
 const org=g.world.sim.orgs[orgId];if(!org||!Object.hasOwn(g.world.sim.orgs,orgId))return null;
 const template=organizationTemplate(org),net=Object.values(g.world.nets).find(n=>n.orgId===orgId);
 const departments=template.departments.map(d=>({...d,id:org.id+':'+d.id,employees:org.employees.filter(id=>{
  const p=g.world.sim.people[id];return p?.employer===org.id&&d.roles.includes(p.role);
 })}));
 const devices=(net?.machines||[]).map(m=>{
  const p=g.world.sim.people[m.personId],staff=m.role==='staff'&&p?.employer===org.id&&org.employees.includes(p.id);
  return {id:JSON.stringify([net.ip,m.lan]),lan:m.lan,role:m.role,department:org.id+':'+(staff?departmentForRole(org,p.role):'administration'),personId:staff?p.id:null,services:(m.services||[]).map(s=>s.name)};
 });
 return {id:org.id,template,departments,devices,network:net?.ip||null};
}
export function organizationRecordServer(g,org){
 if(!org||g.world.sim.orgs[org.id]!==org)return null;
 const net=Object.values(g.world.nets).find(n=>n.orgId===org.id);
 const m=net?.machines.find(m=>m.role==='server'&&!m.webDedicated);
 return m?{net,m}:null;
}
