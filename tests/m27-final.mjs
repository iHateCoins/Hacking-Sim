// M27 E/F: device preferences and seeded real-game progression, with and
// without optional guidance. Fixture connection represents an authorized virtual
// session; settlement uses the ordinary transfer and contract APIs.
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {introGuidance,setGuidanceMode,guidanceMode} from '../js/onboarding.js';
import {downloadSessionFile} from '../js/file-access.js';
import {resolve,POS_WIKI_HOST} from '../js/web.js';
import {splitSnapshot,joinSnapshot} from '../js/save-codec.js';
import {normalizeUI,readUI,writeUI,applyUI,DEFAULT_UI,UI_PREFERENCE_KEY} from '../js/ui-preferences.js';
import {NoticePresenter,MailToastPresenter,noticesMuted,setNoticesMuted,noticeLevel,normalizeSound,readSound,writeSound,soundEnabled,DEFAULT_SOUND} from '../js/notifications.js';
const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
assert.deepEqual(readUI(storage),DEFAULT_UI);
assert.deepEqual(normalizeUI({text:'garbage',motion:'no',contrast:42}),DEFAULT_UI);
const legacy={text:'larger',motion:'reduced',contrast:'high',wallpaper:'aurora'};
assert.deepEqual(normalizeUI(legacy),{...legacy,hud:'off',heat:'off'});
for(const hud of ['on','off'])for(const heat of ['on','off']){
 const value={...legacy,hud,heat};
 assert(writeUI(storage,value));assert.deepEqual(readUI(storage),value);
}
const settings={...legacy,hud:'on',heat:'off'};
assert(writeUI(storage,settings));assert.deepEqual(readUI(storage),settings);
assert.equal(store.size,1);assert(store.has(UI_PREFERENCE_KEY));
const css=new Map(),root={dataset:{},style:{setProperty:(k,v)=>css.set(k,v)}};
applyUI(root,settings);assert.equal(root.dataset.uiText,'larger');assert.equal(root.dataset.uiMotion,'reduced');assert.equal(root.dataset.uiContrast,'high');assert.equal(root.dataset.uiWallpaper,'aurora');assert.equal(css.get('--ui-scale'),'1.3');
assert.equal(writeUI(null,settings),false);assert.deepEqual(readUI(null),DEFAULT_UI);
assert.equal(noticeLevel({from:'Prestige OS Network',subject:'Subscription suspended'}),'critical');
// M28.2 notification presentation, not a second mailbox.
const mailbox={p:{mail:[{subj:'old unread',read:false}]}},toast=new MailToastPresenter(mailbox);
assert.equal(toast.update(mailbox,0).message,null);
const message={subj:'new mail',read:false};mailbox.p.mail.push(message);
assert.deepEqual(toast.update(mailbox,10),{message,fresh:true});
assert.deepEqual(toast.update(mailbox,20),{message,fresh:false});toast.dismiss();
assert.equal(toast.update(mailbox,30).message,null);assert.equal(message.read,false);
const next={subj:'next mail',read:false};mailbox.p.mail.push(next);
assert.equal(toast.update(mailbox,40,true).message,null);
assert.equal(toast.update(mailbox,50,false).message,null);
const third={subj:'third',read:false};mailbox.p.mail.push(third);
assert.equal(toast.update(mailbox,60).message,third);assert.equal(toast.update(mailbox,7000).message,null);
const soundStore=new Map(),ss={getItem:k=>soundStore.get(k)??null,setItem:(k,v)=>soundStore.set(k,v)};
assert.deepEqual(readSound(ss),DEFAULT_SOUND);const sound=normalizeSound({volume:120,mail:false});
assert.equal(sound.volume,100);assert.equal(soundEnabled(sound,'mail'),false);assert.equal(soundEnabled(sound,'startup'),true);
assert(writeSound(ss,{...sound,muted:true}));assert(!soundEnabled(readSound(ss),'startup'));assert(!soundEnabled(DEFAULT_SOUND,'transfer'));assert(!soundEnabled(DEFAULT_SOUND,'typing'));
console.log('M28.2 inbox notification suppression, deduplication, timeout and sound preference fixtures passed');
for(const skip of [false,true]){
 const g=Game.newGame('m27player','m25.1-fresh');g.saveDisabled=true;
 const before=g.p.money;assert.equal(introGuidance(g).stage,'connect');
 if(skip)setGuidanceMode(g,'skip');
 assert.equal(introGuidance(g).automatic,!skip);
 assert(resolve(g,POS_WIKI_HOST+'/accessibility').local);
 assert(g.livingCoffee().ok);assert.equal(introGuidance(g).stage,'rent');
 assert(g.livingGarage(g.garageListings()[0].id).ok);assert.equal(introGuidance(g).stage,'invitation');
 assert(g.undergroundJoin('m27player').ok);assert.equal(introGuidance(g).stage,'first-job');
 g.mentorTick();assert.equal(g.s.mail.some(m=>m.subject==='Finding your footing'),!skip);
 const job=g.s.jobs.open.find(j=>j.type==='steal'&&j.currency==='fiat'&&g.jobDoable(j));assert(job);
 assert(g.contractBoardAction('accept',job.id).ok);assert.equal(introGuidance(g).stage,'assignment');
 const sh=g.makeShell('m27-integration'),net=g.world.nets[job.ip],machine=net.machines.find(m=>m.lan===job.lan);
 sh.connect(net,machine,'root','shell','test fixture');
 const balance=g.p.money,owed=g.s.benefactor.owed;
 const downloaded=await downloadSessionFile(g,sh.sess,job.path,async()=>true);assert(downloaded.ok);
 g.checkJobs();assert.equal(g.s.jobs.done,1);assert.equal(g.p.money,balance+job.reward-Math.min(owed,job.reward));
 assert.equal(introGuidance(g).stage,'independent');assert.equal(introGuidance(g).automatic,false);
 const paid=g.p.money;g.checkJobs();assert.equal(g.p.money,paid);
 sh.disconnectAll();setNoticesMuted(g,true);
 const loaded=new Game(joinSnapshot(splitSnapshot(g.s)));loaded.saveDisabled=true;
 assert.equal(loaded.p.money,paid);assert.equal(loaded.s.jobs.done,1);assert.equal(guidanceMode(loaded),skip?'off':'on');assert(noticesMuted(loaded));
 loaded.livingDisconnect();assert(resolve(loaded,POS_WIKI_HOST+'/lesson/hello').local);
 assert.equal(introGuidance(loaded).automatic,false);
 assert.equal(new NoticePresenter(loaded).update(loaded,0).transient,null);
 assert(before===120);
}
console.log('M27 final: device presentation normalization and persistence; real transfer/contract settlement, optional onboarding, mentor bypass, offline Wiki and save roundtrip passed');
