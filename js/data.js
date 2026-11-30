// Static game data: names, services, libraries, shop items.
// Expanding the game mostly means adding to these tables.

export const FIRST_NAMES = ['alex','brook','casey','dana','eli','frankie','gale','harper','indy','jordan','kai','lane','morgan','nico','oak','parker','quinn','reese','sage','tatum','uma','val','wren','yuri','zane','mara','otto','ilse','bram','cora','dex','fern','hugo','juno','lev','mina','nell','pip','rory','sol'];
export const LAST_NAMES = ['ashford','bell','crane','dorsey','ellis','frost','grant','hale','iverson','kerr','lowe','marsh','novak','orr','pike','reyes','stroud','thorne','vance','webb','york','zeller','okafor','lindqvist','moreau','tanaka','varga','quill'];

// Passwords, roughly ordered weakest to strongest. Index drives crack time.
export const PASSWORDS = ['123456','password','qwerty','letmein','dragon','monkey','sunshine','shadow','master','football','baseball','welcome','trustno1','iloveyou','princess','starwars','whatever','freedom','hunter2','superman','batman','pepper','ginger','cheese','summer','winter','autumn','orange','purple','silver','tigger','cookie','coffee','banana','rocket','falcon','zxcvbn','asdfgh','abc123','passw0rd','admin','root','changeme','secret','matrix','phoenix','raven','vortex','nebula','quasar'];

export const COMPANY_A = ['Helix','Nova','Iron','Blue','Vector','Apex','Cobalt','Nimbus','Ember','Quartz','Atlas','Orbit','Pine','Granite','Lumen','Cipher','Harbor','Summit','Delta','Echo'];
export const COMPANY_B = ['Medical','Logistics','Dynamics','Systems','Bank','Foods','Labs','Media','Energy','Freight','Insurance','Robotics','Pharma','Capital','Telecom','Security'];
export const UNI_NAMES = ['Westbrook','Kingsgate','Ravenhill','Stonebridge','Marlow','Ashgrove'];
export const TLDS = ['com','net','org','io'];

export const HOSTNAMES = ['nexus','box','node','srv','ws','dev','db','mail','web','core','gate','vault','lab','term'];

// Services that can run on a machine. lib = library file in /lib.
export const SERVICES = {
  ssh:  { port: 22,   lib: 'libssh.so' },
  ftp:  { port: 21,   lib: 'libftp.so' },
  http: { port: 80,   lib: 'libhttp.so' },
  smtp: { port: 25,   lib: 'libsmtp.so' },
  sql:  { port: 3306, lib: 'libsql.so' },
  rdp:  { port: 3389, lib: 'librdp.so' },
};
export const ROUTER_LIB = 'kernel_router.so';
export const KERNEL_LIB = 'kernel_module.so';

// Each library has a list of versions. Older versions tend to have more holes.
export const LIB_VERSIONS = ['1.0.0','1.0.4','1.1.2','1.2.0','1.3.1','1.4.7','2.0.0','2.0.3','2.1.5','2.2.0','3.0.1'];

// Memory function names that show up in scan output.
export const VULN_KEYS = ['auth_buffer','check_user','parse_header','strcpy_pass','alloc_chunk','session_init','read_packet','decode_utf','handle_login','map_shared','net_recv','cfg_loader','token_cmp','queue_push','free_slot'];

// Network types: weights and LAN size ranges, security level range.
export const NET_TYPES = {
  home:       { weight: 10, lan: [1, 2], sec: [1, 2] },
  business:   { weight: 7,  lan: [2, 5], sec: [2, 4] },
  university: { weight: 2,  lan: [3, 5], sec: [2, 3] },
  bank:       { weight: 1,  lan: [3, 5], sec: [4, 5] },
};

// Shop: id, name, price, description. Effects are read in game.js via hasItem().
export const SHOP_ITEMS = [
  { id: 'scanpro',    name: 'ScanPro 2.0',        price: 900,  desc: 'scan shows each exploit\'s requirements before you fire it.' },
  { id: 'decipher2',  name: 'Decipher XL',        price: 1400, desc: 'Cracks password hashes 4x faster.' },
  { id: 'logwipe',    name: 'LogWipe',            price: 1200, desc: 'Adds the "wipelog" command: clears your IP from a log with user access.' },
  { id: 'proxy',      name: 'Bounce Proxy',       price: 2500, desc: 'Traces run 50% slower against you.' },
  { id: 'crackrig',   name: 'GPU Crack Rig',      price: 4000, desc: 'Cracks hashes another 3x faster (stacks with Decipher XL).' },
];
