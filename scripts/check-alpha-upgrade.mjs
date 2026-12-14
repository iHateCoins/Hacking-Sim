// Pass a trusted local checkout of the previous release as the only argument.
// Uses disposable in-memory profiles. The browser suite covers IndexedDB.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {Game} from '../js/game.js';
import {decodeBackup} from '../js/profile-backup.js';
import {getNode} from '../js/fs.js';
import {payAction} from '../js/investigations.js';
import {registryRecord} from '../js/institution-records.js';

assert(process.argv[2],'Expected previous release directory');
const old=name=>import(pathToFileURL(resolve(process.argv[2],'js',name+'.js')).href);
const {Game:Prior}=await old('game');
assert.notEqual(Prior,Game);
const {encodeBackup}=await old('profile-backup');
const {payAction:priorAction}=await old('investigations');
const {put,file}=await old('fs');
for(const seed of ['pi','north','trade']){
 const source=Prior.newGame('quill',seed);
 assert(source.livingCoffee().ok&&source.livingGarage(source.garageListings()[0].id).ok);
 const {id,ref,fee,until}=source.s.rentReview;
 assert.match(priorAction(source,'pi-accept',{id}),/delivered/);
 const path='/home/quill/Documents/statement.txt';
 put(source.homeNet.machines[1].fs,path,file(ref,'quill',false),source.clock.min);
 const upgrade=()=>new Game(decodeBackup(encodeBackup(JSON.stringify(source.s),source.s.v),5));
 const loaded=upgrade();
 assert.equal(loaded.s.rentReview.until,until);
 assert.deepEqual(getNode(loaded.homeNet.machines[1].fs,path),getNode(source.homeNet.machines[1].fs,path));
 assert.equal(loaded.p.money,source.p.money);
 assert.match(payAction(loaded,'pi-file',{id,ref,days:4}),/deposited/);
 assert.equal(loaded.p.money,source.p.money+fee);
 source.earn(30000,'Fixture savings');
 source.creditRecordUpdate('credit.review',200,{});
 assert(source.propertyBuy(source.propertyForSale()[0].id,true).ok);
 source.spend(source.p.money-100,'Fixture loss');
 source.clock.min=source.mortgage().nextDue;source.mortgageTick();
 assert(source.mortgagePay(100).ok);
 const owner=upgrade();
 assert.deepEqual(owner.mortgageView(),source.mortgageView());
 assert.equal(owner.mortgage().days,120);
 assert.equal(owner.mortgageView().arrears,584);
 assert.equal(registryRecord(owner,'credit','player').version,registryRecord(source,'credit','player').version);
 owner.earn(584,'Fixture income');owner.mortgageTick();
 assert.equal(owner.mortgageView().arrears,0);
 assert.equal(owner.mortgage().paid,684);
 assert.equal(owner.p.money,0);
 console.log(seed,'open assignment, private file, credit version and mortgage carried forward');
}
