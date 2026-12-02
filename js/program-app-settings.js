// Per-profile application preferences. Only explicit user saves, no runtime snapshots.
import {readExecutable} from './program-package.js';
import {validateLaunchInputs} from './visual-program.js';
import {hashStr} from './rng.js';
const CAP=16, BYTES=8192;
const error=error=>({ok:false,error});
const rows=g=>Array.isArray(g.s.programAppSettings)?g.s.programAppSettings:[];
const current=(g,path)=>rows(g).find(x=>x?.path===path);
// Compatibility identity only, not a security or authorization check.
const signature=text=>typeof text==='string'?text.length+':'+hashStr(text):null;
function editable(g,path,expected){
 if(g.saveDisabled||g.s.busted)return error('Profile unavailable.');
 const r=readExecutable(g,path);
 if(!r.ok)return r;
 if(!r.program.interface)return error('Graphical application required.');
 if(expected!==null&&r.text!==expected)return error('Application changed. Reopen it first.');
 return r;
}
function store(g,path,patch){
 const all=rows(g),old=current(g,path);
 const next={path,shortcut:!!old?.shortcut,preferences:old?.preferences??null,...patch};
 const kept=all.filter(x=>x?.path!==path);
 if(next.shortcut||next.preferences){
  if(kept.length>=CAP)return error('Application preference limit reached (16 applications).');
  kept.push(next);
 }
 g.s.programAppSettings=kept;
 return {ok:true};
}
export function appPreferences(g,executable){
 const p=current(g,executable.path)?.preferences;
 if(!p||p.revision!==executable.revision||!p.values||typeof p.values!=='object'||Array.isArray(p.values)||JSON.stringify(p.values).length>BYTES)return {};
 if(p.signature!==undefined&&p.signature!==signature(executable.text))return {};
 const valid=validateLaunchInputs(executable.program,p.values);
 return valid.ok?valid.values:{};
}
export function saveAppPreferences(g,path,expected,values){
 const r=editable(g,path,expected);if(!r.ok)return r;
 const valid=validateLaunchInputs(r.program,values);if(!valid.ok)return valid;
 if(JSON.stringify(valid.values).length>BYTES)return error('Saved inputs exceed 8192 characters.');
 return store(g,r.path,{preferences:{revision:r.revision,signature:signature(r.text),values:JSON.parse(JSON.stringify(valid.values))}});
}
export function resetAppPreferences(g,path,expected){
 const r=editable(g,path,expected);return r.ok?store(g,r.path,{preferences:null}):r;
}
export function setAppShortcut(g,path,enabled,expected=null){
 if(g.saveDisabled||g.s.busted)return error('Profile unavailable.');
 if(typeof enabled!=='boolean')return error('Invalid shortcut setting.');
 if(!enabled){if(!current(g,path))return {ok:true};return store(g,path,{shortcut:false});}
 const r=editable(g,path,expected);return r.ok?store(g,r.path,{shortcut:true}):r;
}
export function savedAppPreferences(g){
 return rows(g).filter(x=>x?.preferences&&typeof x.path==='string'&&x.path.length<=512).slice(0,CAP).map(x=>({path:x.path,revision:x.preferences.revision}));
}
export function removeSavedAppPreferences(g,path){
 if(g.saveDisabled||g.s.busted)return error('Profile unavailable.');
 return current(g,path)?store(g,path,{preferences:null}):{ok:true};
}
export function appShortcuts(g){
 return rows(g).filter(x=>x?.shortcut===true&&typeof x.path==='string'&&x.path.length<=512).slice(0,CAP).map(x=>({path:x.path}));
}
