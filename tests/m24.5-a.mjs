// M24.5 Block A focused invariants. Run: node tests/m24.5-a.mjs
import assert from 'node:assert/strict';
import {developerBuild,developerSession,profileDatabase} from '../js/deployment.js';
import {foregroundDelta} from '../js/clock.js';
import {Game,installGameMethods} from '../js/game.js';
import {RNG} from '../js/rng.js';

assert.equal(developerBuild,false,'public build must not expose preview tools');
assert.equal(developerSession('#dev'),false,'URL hash cannot authorize developer tools');
assert.equal(profileDatabase,'greyline.profiles','ordinary profile database unchanged');
assert.equal(foregroundDelta(3600,false),0,'hidden time cannot advance simulation');
assert.equal(foregroundDelta(7200,true),1,'suspended foreground callback cannot jump time');
assert.equal(foregroundDelta(.25,true),.25,'normal gameplay cadence remains unchanged');
assert.equal(foregroundDelta(-1,true),0);
assert.equal(foregroundDelta(Number.NaN,true),0);
assert.equal(typeof Game.prototype.tick,'function','Game mixins loaded without collisions');
assert.equal(typeof Game.prototype._word,'function','NPC word helper retained');
assert.equal(typeof Game.prototype._cryptoWord,'function','crypto word helper has independent owner');
assert.throws(()=>installGameMethods({},[['one',{alpha(){}}],['two',{alpha(){}}]]),/Duplicate Game method alpha/);
assert.throws(()=>installGameMethods({native(){}},[['one',{native(){}}]]),/already owned by Game/);
const sample=seed=>new RNG(seed).int(5000,11999);
assert.equal(sample('breach-loss:seed:42'),sample('breach-loss:seed:42'),'same authoritative event must reproduce its outcome');
console.log('M24.5 Block A focused invariants PASS');
