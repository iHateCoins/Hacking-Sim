import {readFileSync} from 'node:fs';
import {normalize} from '../js/fs.js';
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {Shell} from '../js/shell.js';
import {DAY} from '../js/clock.js';
import {policeDocket} from '../js/investigations.js';
import {civicReviewStep} from '../js/civic-records.js';
import {openDraft,resolveCommand,shellArgs,textPlan,runTextPlan} from '../js/commands.js';
let g=Game.newGame('quill','pi');
g.save=()=>{};
assert(g.livingCoffee().ok);
assert(g.livingGarage(g.garageListings()[0].id).ok);
assert.equal(policeDocket(g).length,0);
for(let d=1;d<=21&&!policeDocket(g).length;d++){
 g.clock.min=d*DAY;g.economicStep(1);g.s.econ.day=d;
 g.processAdmin();civicReviewStep(g);
}
const c=policeDocket(g)[0];
assert(c);
const id=c.source.id;

const sh=new Shell(g,1),out=[];
const ctx={g,sh,out:(s,k)=>{if(k==='err')throw Error(s);out.push(s)},res:p=>normalize(p,sh.sess.cwd,sh.sess.cwd),wait:async()=>{g.programs.tick(1);return true}};
openDraft(ctx,'~/DeskBrief.meth').save(readFileSync(new URL('../examples/DeskBrief.meth',import.meta.url),'utf8'));
for(const line of ['commands build DeskBrief ~/DeskBrief.meth','commands install deskbrief ~/Applications/DeskBrief.pex']){
 await resolveCommand(g,sh.sess,'commands').run({...ctx,line},shellArgs(line,sh.sess));
}
await runTextPlan(ctx,textPlan('inquiries docket | deskbrief | sort',sh.sess));
assert(out.some(x=>x.includes('TIMED | '+id)||x.includes('NO RESPONSE | '+id)));
openDraft(ctx,'~/sample').save([
 'A  Open $55  due tomorrow  reported Monday  response none  Market',
 'B  Filed EV-5  $55  Desk only  reported Monday  response none  Bank',
 'C  Open $55  due Friday  reported Monday  response Tuesday  Shop'
].join('\n'));
await runTextPlan(ctx,textPlan('cat ~/sample | deskbrief | sort > ~/digest',sh.sess));
const restored=new Game(JSON.parse(JSON.stringify(g.s)));
const copy={...ctx,g:restored,sh:new Shell(restored,2)};
assert.equal(openDraft(copy,'~/digest').text,'NO RESPONSE | A | Due tomorrow | Reported Monday | Market\nTIMED | C | Due Friday | Reported Monday | Response Tuesday  Shop');
assert(!c.citation);
console.log('DeskBrief compiled, installed and filtered the docket. Saved digest survived reload.');
