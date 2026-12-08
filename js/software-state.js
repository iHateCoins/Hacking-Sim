// Bad Connection-only declarative service packages. No native executables, host
// networking or host filesystem. The existing virtual service definitions
// remain the installed-service registry during M22 migration.
import {SERVICES,LIB_VERSIONS} from './data.js';
import {knownServiceVersion,availableServiceVersions,technologyNotes} from './technology.js';
import {getNode,put,file} from './fs.js';
const own=(o,k)=>Object.hasOwn(o,k);
const valid=s=>!!s&&own(SERVICES,s.name)&&SERVICES[s.name].lib===s.lib&&SERVICES[s.name].port===s.port&&knownServiceVersion(s.name,s.ver);
const manifestPath=name=>'/opt/prestigeos/services/'+name+'.gsp';
const settingsPath=name=>'/opt/prestigeos/settings/'+name+'.gcf';
const settingsText=mode=>JSON.stringify({format:'greyline.settings',schema:1,mode});
export function serviceMode(m,name){
 if(!own(SERVICES,name))return null;
 if(m.settingsSchema!==1)return 'ready';
 const n=getNode(m.fs,settingsPath(name));
 if(n?.t!=='f')return null;
 return ['ready','maintenance'].find(mode=>n.c===settingsText(mode))||null;
}
export function setServiceMode(m,name,mode,minute){
 if(!own(SERVICES,name)||!['ready','maintenance'].includes(mode)||!m.fs||!safeParent(m.fs,'/opt/prestigeos/settings'))return false;
 const path=settingsPath(name),old=getNode(m.fs,path);
 if(old&&old.t!=='f')return false;
 put(m.fs,path,file(settingsText(mode),'root',true),minute);return true;
}
export const libraryText=(lib,version)=>'library '+lib+'\nversion '+version;
export function servicePackageText(s){
 if(!valid(s))return null;
 return JSON.stringify({format:'greyline.service',schema:1,name:s.name,version:s.ver,requires:[{path:'/lib/'+s.lib,version:s.ver}]});
}
// Preserve existing directories/files and never heal a removed component
// merely by loading a save. Legacy service records get a descriptor once.
function safeParent(root,path){
 let n=root;
 for(const part of path.split('/').filter(Boolean)){
  if(n?.t!=='d')return false;
  if(!own(n.c,part))return true;
  n=n.c[part];
 }
 return n?.t==='d';
}
export function writeServicePackage(m,s,minute=null,root=m.fs,{replace=false}={}){
 const text=servicePackageText(s);
 if(!text||!root||!safeParent(root,'/opt/prestigeos/services'))return false;
 const path=manifestPath(s.name),old=getNode(root,path);
 if(old&&!replace)return old.t==='f'&&old.c===text;
 if(old&&old.t!=='f')return false;
 put(root,path,file(text,'root',true),minute);return true;
}
export function initDeviceSoftware(m,root=m.fs,minute=null){
 if(!root)return;
 const opt=getNode(root,'/opt');
 if(opt?.t==='d'&&Object.hasOwn(opt.c,'greyos')&&!Object.hasOwn(opt.c,'prestigeos')){
   opt.c.prestigeos=opt.c.greyos;delete opt.c.greyos;
 }
 if(m.softwareSchema!==1){
  for(const s of m.services||[])writeServicePackage(m,s,minute,root);
  m.softwareSchema=1;
 }
 if(m.settingsSchema!==1){
  for(const name of Object.keys(SERVICES)){
   if(!m.services?.some(s=>s.name===name)&&!getNode(root,manifestPath(name)))continue;
   const path=settingsPath(name);
   if(!getNode(root,path)&&safeParent(root,'/opt/prestigeos/settings'))put(root,path,file(settingsText('ready'),'root',true),minute);
  }
  m.settingsSchema=1;
 }
}
export function initWorldSoftware(world,minute){
 for(const net of Object.values(world.nets))for(const m of net.machines)initDeviceSoftware(m,m.fs,minute);
}
// Read-only resolution. Legacy isolated fixtures are left compatible until
// explicitly enrolled. Live game devices are enrolled on creation or load.
export function serviceHealth(m,s){
 if(!m||!s)return {state:'Unavailable',reason:'No installed service'};
 if(m.powered===false)return {state:'Stopped',reason:'Device powered off'};
 if(m.softwareSchema!==1)return {state:'Running',reason:'Legacy service'};
 if(!valid(s))return {state:'Unavailable',reason:'Unknown package'};
 const descriptor=getNode(m.fs,manifestPath(s.name));
 if(descriptor?.t!=='f'||descriptor.c!==servicePackageText(s))return {state:'Unavailable',reason:'Package descriptor missing or invalid'};
 const library=getNode(m.fs,'/lib/'+s.lib);
 if(library?.t!=='f')return {state:'Unavailable',reason:'Required component unavailable'};
 if(library.c!==libraryText(s.lib,s.ver))return {state:'Unavailable',reason:'Required component incompatible'};
 const mode=serviceMode(m,s.name);
 if(!mode)return {state:'Unavailable',reason:'Service settings missing or invalid'};
 if(mode==='maintenance')return {state:'Stopped',reason:'Maintenance mode'};
 return {state:'Running',reason:'Dependencies satisfied'};
}
export const serviceOperational=(m,s)=>serviceHealth(m,s).state==='Running';
export function serviceRows(m){
 return (m.services||[]).map(s=>({name:s.name,version:s.ver,...serviceHealth(m,s)}));
}
// Historical release metadata for the virtual package catalogue; no host
// downloads, executable payloads or real vulnerability information.
export function packageVersions(g=null){
 return Object.entries(SERVICES).map(([name,s])=>({name,library:s.lib,versions:availableServiceVersions(g,name),notes:technologyNotes(g,name)}));
}

// Explicit installation/repair transaction for authorized maintenance callers.
// Do not overwrite folders or recreate a corrupted directory tree implicitly.
export function installServicePackage(m,s,minute){
 if(!valid(s)||!m.fs||!safeParent(m.fs,'/lib')||!safeParent(m.fs,'/opt/prestigeos/services')||!safeParent(m.fs,'/opt/prestigeos/settings'))return false;
 const settings=getNode(m.fs,settingsPath(s.name));
 if(settings&&settings.t!=='f')return false;
 const path='/lib/'+s.lib,lib=getNode(m.fs,path),manifest=getNode(m.fs,manifestPath(s.name));
 if(lib&&lib.t!=='f'||manifest&&manifest.t!=='f')return false;
 if(!writeServicePackage(m,s,minute,m.fs,{replace:true}))return false;
 put(m.fs,path,file(libraryText(s.lib,s.ver),'root',true),minute);
 if(!settings||!serviceMode(m,s.name))setServiceMode(m,s.name,'ready',minute);
 return true;
}

// Inspect a stopped package without creating a process or changing routing.
export function stagedService(m,name){
 if(!own(SERVICES,name))return null;
 const n=getNode(m.fs,manifestPath(name));
 if(n?.t!=='f')return null;
 let d;try{d=JSON.parse(n.c);}catch{return null;}
 const s={name,...SERVICES[name],ver:d?.version};
 return valid(s)&&n.c===servicePackageText(s)?s:null;
}
export function removeStagedService(m,name){
 const s=stagedService(m,name);
 if(!s||m.services.some(x=>x.name===name))return false;
 const folder=getNode(m.fs,'/opt/prestigeos/services'),lib=getNode(m.fs,'/lib');
 if(folder?.t!=='d'||lib?.t!=='d'||lib.c[s.lib]?.t!=='f'||lib.c[s.lib].c!==libraryText(s.lib,s.ver))return false;
 const settings=getNode(m.fs,'/opt/prestigeos/settings');
 if(settings?.t==='d'&&settings.c[name+'.gcf']?.t==='f')delete settings.c[name+'.gcf'];
 delete folder.c[name+'.gsp'];delete lib.c[s.lib];return true;
}
