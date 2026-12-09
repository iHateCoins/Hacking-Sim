// Test the actual attachment and permission path, not a fabricated entitlement.
import assert from 'node:assert/strict';
import {saveMailAttachment} from '../js/structured-mail.js';
import {copySessionNode} from '../js/file-access.js';
import {INTRO_TOOLS} from '../js/netgen.js';
export function installIntroTools(g){
 const message=g.s.mail.find(m=>m.subject==='56k? Seriously?'&&m.attachments?.length===3);
 assert(message,'benefactor attachments exist');
 const sh=g.makeShell('install-fixture'),home='/home/'+g.p.user+'/Downloads/';
 for(const a of message.attachments)assert(saveMailAttachment(g,a).ok);
 assert(copySessionNode(g,sh.sess,home+INTRO_TOOLS[0],'/bin',true).err,'normal account cannot install system binaries');
 assert(sh.switchUser('root',g.homeNet.machines[1].pw.root).ok);
 for(const name of INTRO_TOOLS)assert(copySessionNode(g,sh.sess,home+name,'/bin',true).ok);
 sh.exitLocalRoot();g.dropShell(sh);assert(g.livingToolsReady());
}
