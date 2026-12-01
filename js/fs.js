// Virtual filesystem. A node is:
//   dir:  { t:'d', o:owner, p:public?, c:{ name: node } }
//   file: { t:'f', o:owner, p:public?, c:'text content', x?:true (executable) }
// public = readable by anyone. Write/delete needs owner or root.

export function dir(owner = 'root', pub = true) { return { t: 'd', o: owner, p: pub, c: {} }; }
export function file(content, owner = 'root', pub = true, exec = false) {
  const n = { t: 'f', o: owner, p: pub, c: content };
  if (exec) n.x = true;
  return n;
}

// Game-minute metadata. Missing legacy times are unknown, not invented.
export function markModified(n,minute){
  if(n&&Number.isFinite(minute))n.modified=minute;
  return n;
}
export function stampTree(n,minute,reset=false){
  if(!n||!Number.isFinite(minute))return n;
  if(reset||!Number.isFinite(n.created))n.created=minute;
  if(reset||!Number.isFinite(n.modified))n.modified=minute;
  if(n.t==='d')for(const child of Object.values(n.c))stampTree(child,minute,reset);
  return n;
}
export function updateContent(n,content,minute){
  if(!n||n.t!=='f')return false;
  if(n.c!==content){n.c=content;markModified(n,minute);}
  return true;
}
function utf8Size(text){
  let bytes=0;
  for(const ch of String(text)){const cp=ch.codePointAt(0);bytes+=cp<=127?1:cp<=2047?2:cp<=65535?3:4;}
  return bytes;
}
export function nodeMetadata(n){
  return {type:n.t==='d'?'Folder':n.x?'Executable':'File',owner:n.o,public:!!n.p,
    size:n.t==='f'?utf8Size(n.c):null,created:Number.isFinite(n.created)?n.created:null,
    modified:Number.isFinite(n.modified)?n.modified:null};
}
export function normalize(path, cwd = '/', home = '/') {
  if (!path || path === '~') path = home;
  else if (path.startsWith('~/')) path = home + path.slice(1);
  const parts = (path.startsWith('/') ? path : cwd + '/' + path).split('/');
  const out = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop(); else out.push(p);
  }
  return '/' + out.join('/');
}

export function getNode(root, abs) {
  if (abs === '/') return root;
  let n = root;
  for (const p of abs.split('/').filter(Boolean)) {
    if (!n || n.t !== 'd') return null;
    n = n.c[p];
  }
  return n || null;
}

export function parentOf(abs) {
  const i = abs.lastIndexOf('/');
  return [i <= 0 ? '/' : abs.slice(0, i), abs.slice(i + 1)];
}

// mkdir -p, returns final dir
export function mkdirp(root, abs, owner = 'root', pub = true, minute = null) {
  let n = root;
  for (const p of abs.split('/').filter(Boolean)) {
    if (!n.c[p]) {n.c[p]=stampTree(dir(owner,pub),minute);markModified(n,minute);}
    n = n.c[p];
  }
  return n;
}

export function put(root, abs, node, minute = null) {
  const [d, name] = parentOf(abs);
  const parent=getNode(root,d)||mkdirp(root,d,'root',true,minute);
  parent.c[name]=stampTree(node,minute);markModified(parent,minute);
  return node;
}

export function canRead(node, user) {
  return user === 'root' || node.o === user || node.p;
}
export function canWrite(node, user) {
  return user === 'root' || node.o === user;
}

export function clone(node) { return JSON.parse(JSON.stringify(node)); }

// All paths under a node (for find / tab completion)
export function walk(node, base = '', out = []) {
  if (node.t === 'd') {
    for (const [k, v] of Object.entries(node.c)) {
      const p = base + '/' + k;
      out.push(p);
      walk(v, p, out);
    }
  }
  return out;
}
