// Seeded virtual service release timeline. The saved start day anchors the
// schedule. Only already-due releases/advisories are exposed to the player.
import {SERVICES,LIB_VERSIONS} from './data.js';
import {hashStr} from './rng.js';
import {DAY} from './clock.js';
export const FEATURE_RELEASE='3.1.0',CORRECTIVE_RELEASE='3.1.1';
const serviceNames=Object.keys(SERVICES);
export const knownServiceVersion=(name,version)=>Object.hasOwn(SERVICES,name)&&(LIB_VERSIONS.includes(version)||version===FEATURE_RELEASE||version===CORRECTIVE_RELEASE);
export function initTechnology(g){
 const day=Math.floor(g.clock.min/DAY),saved=g.s.softwareEvolution;
 if(!saved||saved.schema!==1||!Number.isSafeInteger(saved.startDay)||saved.startDay<0||saved.startDay>day)g.s.softwareEvolution={schema:1,startDay:day};
}
function timeline(g,name){
 if(!g?.s?.softwareEvolution||!Object.hasOwn(SERVICES,name))return null;
 const base=g.s.softwareEvolution.startDay,seed=g.s.seed+':technology:'+name;
 const released=base+14+serviceNames.indexOf(name)*7+hashStr(seed)%7;
 const disclosed=released+7+hashStr(seed+':advisory')%7;
 return {released:released*DAY,disclosed:disclosed*DAY,corrected:(disclosed+7+hashStr(seed+':fix')%7)*DAY};
}
export function availableServiceVersions(g,name){
 if(!Object.hasOwn(SERVICES,name))return [];
 const t=timeline(g,name),now=g?.clock?.min??0;
 return [...LIB_VERSIONS,...(t&&now>=t.released?[FEATURE_RELEASE]:[]),...(t&&now>=t.corrected?[CORRECTIVE_RELEASE]:[])];
}
export const latestServiceVersion=(g,name)=>availableServiceVersions(g,name).at(-1);
export function technologyNotes(g,name){
 const t=timeline(g,name);if(!t)return [];
 const now=g.clock.min,notes=[];
 if(now>=t.released)notes.push({minute:t.released,version:FEATURE_RELEASE,kind:'Release',text:'Prestige OS service compatibility and reliability update.'});
 if(now>=t.disclosed)notes.push({minute:t.disclosed,version:FEATURE_RELEASE,kind:'Advisory',text:'A simulated weakness has been documented in this release. A corrective update is being prepared.'});
 if(now>=t.corrected)notes.push({minute:t.corrected,version:CORRECTIVE_RELEASE,kind:'Release',text:'Corrects the documented simulated weakness in 3.1.0.'});
 return notes.reverse();
}
export function weaknessDisclosed(g,lib,version){
 if(version!==FEATURE_RELEASE)return true;
 const name=serviceNames.find(n=>SERVICES[n].lib===lib),t=timeline(g,name);
 return !!t&&g.clock.min>=t.disclosed;
}
