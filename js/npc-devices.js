// Persistent fictional device identity. Independent RNG avoids changing existing
// society, network, credential or contract generation. No real hardware access.
import { RNG } from './rng.js';
import { reconcileNpcPackages } from './software.js';
import { enrollApplications } from './application-state.js';
export function ensureNpcEnvironment(seed, net, m, person) {
  if(net.player)return m.environment;
  if(m.environment){reconcileNpcPackages(m,person);enrollApplications(m);return m.environment;}
  const r=new RNG('device:'+seed+':'+net.ip+':'+m.lan);
  const router=m.isRouter, server=m.role==='server', staff=m.role==='staff';
  const technical=/admin|engineer|developer|design|technician|it manager/i.test(person?.role||'');
  const tier=router?0:server?3:technical?2:staff?1:r.pick([0,1,1,2]);
  const hardware={cores:[2,4,8,16][tier],ram:[4,8,16,32][tier],storage:[128,256,512,1024][tier],
    gpu:router||server?'Integrated':tier>=2?'Dedicated':'Integrated',
    condition:r.int(55,100)};
  const packages=router?['Prestige Router']:server?['Prestige OS Server','Service Console']:['Prestige OS Desktop','Files','Notepad','Browser','Mail'];
  if(staff) packages.push('Office Suite','Work Planner');
  if(m.role==='home') packages.push('Personal Planner','Personal Budget');
  if(staff && /account|teller|loan|clerk|office/i.test(person?.role||'')) packages.push('Ledger Desk','Business Summary');
  if(!router&&!server&&technical) packages.push('MAD Studio');
  if(!router&&!server&&tier>=2&&!staff) packages.push('Media Studio');
  m.environment={hardware,packages};enrollApplications(m);return m.environment;
}
export function initNpcEnvironments(world,seed){
  for(const net of Object.values(world.nets))if(!net.player)
    for(const m of net.machines)ensureNpcEnvironment(seed,net,m,world.sim.people[m.personId]);
}
