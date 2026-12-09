// M28 PT-001–007 focused integration. All network identities and transactions
// are generated fictional game state; no host networking.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {getVulns} from '../js/world.js';
import {LIB_VERSIONS,SERVICES,VULN_KEYS,SHOP_ITEMS} from '../js/data.js';
import {COMMANDS} from '../js/commands.js';
import {BIN} from '../js/netgen.js';
import {scanCurrentLan,buildCurrentLanGraph,buildDiscoveredGraph,deviceKey} from '../js/network-discovery.js';
import {resolve,POS_WIKI_HOST} from '../js/web.js';
import {splitSnapshot,joinSnapshot} from '../js/save-codec.js';
const ids=new Set(),addresses=new Set(),keys=new Set();
for(const seed of ['m28-a','m28-b','m28-c'])for(const lib of Object.values(SERVICES).map(s=>s.lib))for(const ver of LIB_VERSIONS){
 const rows=getVulns(seed,lib,ver);assert.deepEqual(rows,getVulns(seed,lib,ver));
 for(const r of rows){assert.match(r.addr,/^0x[0-9A-F]{10}$/);assert.match(r.key,/^[a-z_]+_[0-9a-f]{4}$/);assert(VULN_KEYS.some(k=>r.key.startsWith(k+'_')));ids.add(r.addr+':'+r.key);addresses.add(r.addr);keys.add(r.key);}
}
assert(ids.size>100&&keys.size>100&&addresses.size>100);
assert(!Object.hasOwn(COMMANDS,'scanlan'));assert(!BIN.includes('scanlan'));
assert.equal(SHOP_ITEMS.find(x=>x.id==='scanlan').price,350);
const g=Game.newGame('m28check','m25.1-fresh');g.saveDisabled=true;
assert(resolve(g,POS_WIKI_HOST+'/networking').body.includes('Purchase ScanLAN'));
assert(g.livingCoffee().ok);assert.equal(resolve(g,'rentals.prestige').theme,'rentals');
assert(g.livingGarage(g.garageListings()[0].id).ok);assert(g.undergroundJoin('m28check').ok);
const sh=g.makeShell('m28-scan-fixture');
assert(scanCurrentLan(g,sh).err);assert(g.buySoftware('scanlan').err);
g.earn(350,'Test fixture funds');const balance=g.p.money;
assert(g.buySoftware('scanlan').ok);assert.equal(g.p.money,balance-350);assert(g.buySoftware('scanlan').err);
assert.equal(g.softwareCatalog().find(p=>p.id==='scanlan').app,'scanlan');
const networks=Object.values(g.world.nets).filter(n=>!n.player&&n.machines.some(m=>!m.isRouter));
const first=networks[0],second=networks[1];
sh.connect(first,first.machines.find(m=>!m.isRouter),'root','shell','fixture');
let result=scanCurrentLan(g,sh);assert(result.ok&&result.ids.length>0);
assert(buildCurrentLanGraph(g,sh,result.ids).nodes.every(n=>result.ids.includes(n.id)&&n.reachable));
assert(buildDiscoveredGraph(g,sh).nodes.some(n=>n.ip===first.ip));
sh.disconnectAll();sh.connect(second,second.machines.find(m=>!m.isRouter),'root','shell','fixture');
result=scanCurrentLan(g,sh);assert(result.ok);
const live=buildCurrentLanGraph(g,sh,result.ids);
assert(live.nodes.length>0&&live.nodes.every(n=>n.ip===second.ip&&n.reachable));
assert(buildDiscoveredGraph(g,sh).nodes.some(n=>n.ip===first.ip));
assert(!live.nodes.some(n=>n.ip===first.ip));
sh.disconnectAll();
const loaded=new Game(joinSnapshot(splitSnapshot(g.s)));loaded.saveDisabled=true;
assert(loaded.hasItem('scanlan'));assert.equal(loaded.p.money,g.p.money);
console.log('M28: stable expanded fictional identities, licensed scan scope, historical journal and save roundtrip passed');
