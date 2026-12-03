// Voluntary public activity after a real current-hour browser visit.
import { DAY } from './clock.js';
import { hostingStatus } from './hosting-status.js';
import { socialPurposePost } from './social.js';
import { technicalPurposeQuestion } from './technical.js';
import { classifiedPurposeNotice } from './classifieds.js';
import { activePurpose } from './npc-tasks.js';
import { hashStr } from './rng.js';
const allowed=new Set(['consensus.net','stackline.net','localpost.net']);
export function purposefulParticipation(g,p,host,minute){
 if(!allowed.has(host)||p.age<18||g.world.sim.people[p.id]!==p||!hostingStatus(g,host).ok||Math.floor(minute/60)!==Math.floor(g.clock.min/60))return false;
 const purpose=activePurpose(p,minute);if(!purpose)return false;
 const day=Math.floor(minute/DAY),s=g.s.npcPublic??={day:-1,count:0};
 if(s.day!==day){s.day=day;s.count=0;}
 if(s.count>=6||p.lastPublicPurpose?.day===day||hashStr(g.s.seed+':public-purpose:'+p.id+':'+day+':'+host)%100>=30)return false;
 let ok=false;
 if(host==='consensus.net'&&purpose.kind==='contact')ok=socialPurposePost(g,p);
 if(host==='stackline.net'&&['upgradeRam','upgradeCondition','promotion'].includes(purpose.kind))ok=technicalPurposeQuestion(g,p,purpose.kind);
 if(host==='localpost.net'&&['upgradeRam','upgradeCondition'].includes(purpose.kind))ok=classifiedPurposeNotice(g,p,purpose.kind);
 if(ok){s.count++;p.lastPublicPurpose={day,host};}
 return ok;
}
