// Focused M18 application/resource/schedule integration without generating a city.
import assert from 'node:assert/strict';
import {dir,put,getNode} from '../js/fs.js';
import {resourceMethods} from '../js/resources.js';
import {ProgramRuntime} from '../js/program-runtime.js';
import {ProgramSchedules} from '../js/program-schedule.js';
import {packageProgram,readExecutable,startExecutable} from '../js/program-package.js';
import {saveAppPreferences,appPreferences,savedAppPreferences,removeSavedAppPreferences,setAppShortcut,appShortcuts} from '../js/program-app-settings.js';
import {exampleProject} from '../js/program-examples.js';

let count=0;const check=(ok,name)=>{assert.ok(ok,name);count++;};
const desktop={lan:'2',host:'fixture',active:true,fs:dir()},home={player:true,ip:'fixture',machines:[{lan:'1',isRouter:true},desktop]};
const p={user:'fixture',hw:{cpu:0,gpu:0,ram:0,net:0}};
const g={...resourceMethods,p,homeNet:home,s:{player:p,rig:{active:'laptop'},living:{wiredTier:0},defense:{devices:{}},compute:{devices:{}}},clock:{min:600},
 homeDevice(lan){return home.machines.find(m=>m.lan===lan);},devicePowered(net,m){return !!m&&m.active!==false;},spec(){return {mult:1};},rigFactor(){return 1;},livingOnline(){return true;},livingWired(){return true;},computeBandwidth(){return 25;},netMult(){return 1;},shells:new Set()};
g.initResources();g.programs=new ProgramRuntime(g);g.programSchedules=new ProgramSchedules(g);
put(desktop.fs,'/home/fixture',dir('fixture',false),g.clock.min);
const calc=exampleProject('calculator').program,built=packageProgram(g,calc,'Calculator');
check(built.ok,'example package builds using local permissions');
const exe=readExecutable(g,built.path);
check(exe.ok&&exe.revision===1,'graphical package read');
check(g.resourceCanOpenPlayerApp(),'idle starter machine admits window');
g.resourceWindows=()=>Array.from({length:3},(_,i)=>({id:'window'+i,name:'Terminal',kind:'terminal'}));
check(!g.resourceCanOpenPlayerApp()&&!startExecutable(g,built.path).ok,'window and execution admission respect RAM');
g.resourceWindows=()=>[{id:'gui',name:'Calculator',kind:'playerApp'}];
const before=g.resourceSnapshot('2',false).ram;
const started=startExecutable(g,built.path,{quantity:5,unitCost:4});
check(started.ok&&g.resourceSnapshot('2',false).ram>before,'GUI window and execution use separate memory rows');
for(let i=0;i<100&&g.programs.active;i++)g.programs.tick(.25);
check(started.job.status==='finished'&&started.job.result.variables.total===20&&g.resourceSnapshot('2',false).ram===before,'calculator runs and releases execution memory');
check(saveAppPreferences(g,exe.path,exe.text,{quantity:7,unitCost:3}).ok,'remember valid typed inputs');
check(appPreferences(g,exe).quantity===7&&setAppShortcut(g,exe.path,true,exe.text).ok,'remembered values and desktop shortcut independent');
const scheduled=g.programSchedules.add(exe.path,{quantity:2,unitCost:9},'once',1,0,exe.text);
check(scheduled.ok,'explicit schedule captured');
g.clock.min++;g.programSchedules.tick();
const job=g.programs.list().find(j=>j.scheduleId===scheduled.schedule.id);
check(!!job&&!scheduled.schedule.enabled,'one-time task launched once');
for(let i=0;i<100&&g.programs.active;i++)g.programs.tick(.25);
check(job.result.variables.total===18,'scheduled inputs remain independent of saved GUI preferences');
// A newly added event task must not consume an event already present,
 // while an older task must still see that event on its next tick.
 const oldMail=g.programSchedules.add(exe.path,{},'mail').schedule;
 g.s.mail=[{id:101}];
 const newMail=g.programSchedules.add(exe.path,{},'mail').schedule;
 g.programSchedules.tick();
 check(oldMail.runs===1&&newMail.runs===0,'event creation baseline applies only to the new task');
 for(let i=0;i<100&&g.programs.active;i++)g.programs.tick(.25);
 g.s.mail=[{id:102}];g.programSchedules.tick();
 check(oldMail.runs===2&&newMail.runs===1,'both tasks react to subsequent mail');
 for(let i=0;i<100&&g.programs.active;i++)g.programs.tick(.25);
 g.programSchedules.setEnabled(oldMail.id,false);g.s.mail=[{id:103}];g.programSchedules.setEnabled(oldMail.id,true);
 g.programSchedules.tick();
 check(oldMail.runs===2&&newMail.runs===2,'re-enabled task ignores events that arrived while disabled');
 for(let i=0;i<100&&g.programs.active;i++)g.programs.tick(.25);
 g.programSchedules.remove(oldMail.id);g.programSchedules.remove(newMail.id);
const parent=getNode(desktop.fs,'/home/fixture/Applications');delete parent.c['Calculator.gex'];
check(savedAppPreferences(g).length===1&&!readExecutable(g,exe.path).ok,'deleted application preferences remain visible');
const replacement=exampleProject('calculator').program;replacement.inputs[0].default=99;
check(packageProgram(g,replacement,'Calculator').ok,'replacement created at same path');
const replaced=readExecutable(g,exe.path);
check(replaced.revision===1&&Object.keys(appPreferences(g,replaced)).length===0,'replacement package at same revision does not inherit stale inputs');
check(appShortcuts(g).length===1,'shortcut still follows path');
check(removeSavedAppPreferences(g,exe.path).ok&&savedAppPreferences(g).length===0&&appShortcuts(g).length===1,'remove saved inputs preserves shortcut');
check(setAppShortcut(g,exe.path,false).ok&&appShortcuts(g).length===0,'remove shortcut releases settings entry');
for(let i=0;i<10;i++){const run=startExecutable(g,replaced.path);check(run.ok,'additional run admitted');for(let k=0;k<100&&g.programs.active;k++)g.programs.tick(.25);}
check(g.programs.recent.length===8&&!g.programs.list().includes(started.job),'recent results bounded');
console.log(count+' focused M18 lifecycle checks passed.');
