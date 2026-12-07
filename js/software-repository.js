// Official Prestige OS archive: inert fictional packages, never host downloads or code.
import {SERVICES,LIB_VERSIONS} from './data.js';
import {knownServiceVersion,availableServiceVersions} from './technology.js';
import {servicePackageText,libraryText} from './software-state.js';
import {hostingStatus} from './hosting-status.js';
import {localFileSession,readSessionNode,createSessionNode} from './file-access.js';
import {nodeMetadata} from './fs.js';
export const REPOSITORY_HOST='softwaredepot.net';
export function release(name,version){
 if(!knownServiceVersion(name,version))return null;
 const spec={name,...SERVICES[name],ver:version};
 const text=JSON.stringify({format:'greyline.archive',schema:1,package:JSON.parse(servicePackageText(spec)),component:libraryText(spec.lib,version)});
 return {name,version,library:spec.lib,filename:name+'-'+version+'.gpk',text,spec};
}
export function parseRelease(text){
 if(typeof text!=='string'||text.length>4096)return null;
 let data;try{data=JSON.parse(text);}catch{return null;}
 if(!data||typeof data!=='object'||data.format!=='greyline.archive'||data.schema!==1)return null;
 const r=release(data.package?.name,data.package?.version);
 return r&&r.text===text?r:null;
}
export function downloadRelease(g,name,version){
 const r=release(name,version);
 if(!r||!availableServiceVersions(g,name).includes(version))return {err:'Unknown or unreleased version.'};
 if(g.s.busted||!g.livingOnline()||!hostingStatus(g,REPOSITORY_HOST).ok)return {err:'Repository unavailable.'};
 const s=localFileSession(g),folder=s.cwd+'/Downloads';
 if(!readSessionNode(g,s,folder)){
  const made=createSessionNode(g,s,folder,'d');if(!made.ok)return made;
 }
 const path=folder+'/'+r.filename,old=readSessionNode(g,s,path);
 if(old)return old.t==='f'&&old.c===r.text?{ok:true,message:'Release already downloaded.',path}:{err:'A different item already occupies this filename.'};
 const result=createSessionNode(g,s,path,'f',r.text);
 if(!result.ok)return result;
 const n=readSessionNode(g,s,path);
 g.trafficRecord?.({lan:s.m.lan,app:'Software Center',peer:REPOSITORY_HOST,direction:'in',bytes:nodeMetadata(n).size,kind:'Package download'});
 return {ok:true,path,message:'Saved to ~/Downloads/'+r.filename};
}
export function localReleases(g){
 const s=localFileSession(g),folder=s.cwd+'/Downloads',node=readSessionNode(g,s,folder);
 if(node?.t!=='d')return [];
 return Object.keys(node.c).sort().flatMap(name=>{
  const path=folder+'/'+name,n=readSessionNode(g,s,path),r=n?.t==='f'&&!n.x?parseRelease(n.c):null;
  return r&&availableServiceVersions(g,r.name).includes(r.version)?[{...r,path}]:[];
 });
}
export function readLocalRelease(g,path){
 const s=localFileSession(g),folder=s.cwd+'/Downloads/';
 if(typeof path!=='string'||!path.startsWith(folder)||path.slice(folder.length).includes('/'))return null;
 const n=readSessionNode(g,s,path);
 const r=n?.t==='f'&&!n.x?parseRelease(n.c):null;
 return r&&availableServiceVersions(g,r.name).includes(r.version)?r:null;
}
