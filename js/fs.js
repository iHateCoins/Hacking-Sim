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
export function mkdirp(root, abs, owner = 'root', pub = true) {
  let n = root;
  for (const p of abs.split('/').filter(Boolean)) {
    if (!n.c[p]) n.c[p] = dir(owner, pub);
    n = n.c[p];
  }
  return n;
}

export function put(root, abs, node) {
  const [d, name] = parentOf(abs);
  const parent = getNode(root, d) || mkdirp(root, d);
  parent.c[name] = node;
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
