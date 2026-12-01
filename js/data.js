// Static game data. Expanding the game mostly means adding to these tables:
// more names, more organization kinds, more roles. The generator reads them
// generically, so a new org kind or role needs no code change.

// ---- people ----
export const FIRST_NAMES = ['alex','brook','casey','dana','eli','frankie','gale','harper','indy','jordan','kai','lane','morgan','nico','oak','parker','quinn','reese','sage','tatum','uma','val','wren','yuri','zane','mara','otto','ilse','bram','cora','dex','fern','hugo','juno','lev','mina','nell','pip','rory','sol','ada','ben','cleo','dmitri','esme','finn','greta','hana','ivan','jade','knox','lila','milo','noor','omar','petra','raj','sana','theo','vera','wade','ximena','yusuf','zoe','clara','derek','faye','gus','hugh','iris','joel','kira','liam','maya','nadia','oscar','priya','rosa','seth','tess'];
export const LAST_NAMES = ['ashford','bell','crane','dorsey','ellis','frost','grant','hale','iverson','kerr','lowe','marsh','novak','orr','pike','reyes','stroud','thorne','vance','webb','york','zeller','okafor','lindqvist','moreau','tanaka','varga','quill','bauer','costa','dunn','esposito','falk','gupta','holt','ingram','jensen','kowalski','larsen','mercer','nguyen','olsen','patel','rivera','santos','tran','underwood','voss','walsh','xu','yamada'];

// Household surname can differ from either member; people keep their own.
// Password behaviour is driven by a person's trait, not a flat list.
export const WORDS = ['dragon','sunshine','shadow','falcon','winter','summer','rocket','coffee','orange','silver','cookie','matrix','phoenix','raven','nebula','pepper','ginger','harbor','maple','cedar','river','copper','ember','basil','otter','willow','cobalt','marble','violet','bramble'];
// Weak, guessable passwords for careless people.
export const WEAK_PW = ['123456','password','qwerty','letmein','iloveyou','welcome','abc123','admin','changeme','password1','111111','monkey','football','trustno1','starwars'];

// A person's security habit. Drives password strength, reuse and sloppiness.
export const TRAITS = {
  careless: { weight: 4, strength: 0, reuse: 0.9,  notes: 0.6 },
  average:  { weight: 6, strength: 2, reuse: 0.55, notes: 0.3 },
  careful:  { weight: 3, strength: 5, reuse: 0.2,  notes: 0.08 },
  paranoid: { weight: 1, strength: 8, reuse: 0.0,  notes: 0.0 },
};

// ---- organizations ----
// kind: display label; sec range; headcount range; roles with weights;
// customers true = keeps records of ordinary people; tld for the domain.
// adminRole = whoever runs the network (their account is the real admin).
export const ORG_KINDS = {
  clinic:    { label: 'Medical Clinic', sec: [2, 3], size: [4, 10], tld: 'health', customers: true,  roles: { receptionist: 3, nurse: 4, doctor: 3, admin: 1, 'office manager': 1 }, adminRole: 'office manager' },
  bank:      { label: 'Bank',           sec: [4, 5], size: [5, 12], tld: 'com',    customers: true,  roles: { teller: 4, loan_officer: 2, analyst: 2, admin: 1, manager: 1 }, adminRole: 'admin', ledger: true },
  logistics: { label: 'Logistics',      sec: [2, 4], size: [5, 14], tld: 'net',    customers: true,  roles: { driver: 4, dispatcher: 3, clerk: 3, admin: 1, manager: 1 }, adminRole: 'admin' },
  law:       { label: 'Law Firm',       sec: [3, 4], size: [3, 8],  tld: 'com',    customers: true,  roles: { paralegal: 3, lawyer: 4, clerk: 2, admin: 1 }, adminRole: 'admin' },
  retail:    { label: 'Retail',         sec: [1, 2], size: [3, 9],  tld: 'com',    customers: false, roles: { cashier: 4, stock: 3, manager: 1, admin: 1 }, adminRole: 'manager' },
  tech:      { label: 'Tech Startup',   sec: [2, 4], size: [4, 12], tld: 'io',     customers: false, roles: { engineer: 5, designer: 2, support: 2, admin: 1, ceo: 1 }, adminRole: 'admin' },
  school:    { label: 'School',         sec: [2, 3], size: [5, 14], tld: 'edu',    customers: false, roles: { teacher: 5, counselor: 2, admin: 1, principal: 1 }, adminRole: 'admin', grades: true },
  news:      { label: 'News Outlet',    sec: [2, 3], size: [3, 8],  tld: 'press',  customers: false, roles: { reporter: 4, editor: 2, photographer: 2, admin: 1 }, adminRole: 'admin' },
  utility:   { label: 'Utility Co.',    sec: [3, 4], size: [4, 10], tld: 'net',    customers: true,  roles: { technician: 4, dispatcher: 2, clerk: 2, admin: 1, manager: 1 }, adminRole: 'admin' },
};

// Name parts for organizations, chosen by kind where it matters.
export const ORG_A = ['Helix','Nova','Iron','Blue','Vector','Apex','Cobalt','Nimbus','Ember','Quartz','Atlas','Orbit','Pine','Granite','Lumen','Cipher','Harbor','Summit','Delta','Echo','Meridian','Cardinal','Sable','Fjord','Birch'];
export const BANK_A = ['First','Meridian','Granite','Harbor','Summit','Union','Pioneer','Keystone','Sterling','Liberty'];
export const BANK_B = ['Bank','Savings','Trust','Credit Union','Financial'];
export const CLINIC_B = ['Clinic','Medical Center','Family Practice','Health Group','Care'];
export const ORG_B = { logistics: ['Logistics','Freight','Shipping','Haulage'], law: ['& Associates','Legal','Law Group','Partners'], retail: ['Goods','Market','Supply','Mercantile','Outfitters'], tech: ['Labs','Systems','Software','Digital','Works'], news: ['Gazette','Herald','Tribune','Dispatch','Post'], utility: ['Power','Water','Energy','Utilities','Grid'] };
export const SCHOOL_PRE = ['Westbrook','Kingsgate','Ravenhill','Stonebridge','Marlow','Ashgrove','Fairview','Lakeside','Oakdale'];
export const SCHOOL_SUF = ['High School','Academy','Elementary','Preparatory','College'];

// Town flavour.
export const TOWN_NAMES = ['Ashford','Brookhaven','Cedar Falls','Dunmore','Elkridge','Fairport','Glenwood','Harlow','Ironton','Kestrel'];
export const STREETS = ['Maple','Oak','Cedar','Pine','Elm','Birch','Walnut','Chestnut','Willow','Ash','Hazel','Linden','Spruce','Alder','Rowan'];
export const STREET_SUF = ['St','Ave','Rd','Ln','Dr','Ct','Way','Pl'];

// Independent mail providers people use for personal email.
export const MAIL_PROVIDERS = ['mailbox.net','postbox.org','quicksend.com','cloudpost.net','inbox.io'];

// ---- machines / networking ----
export const HOSTNAMES = ['nexus','box','node','srv','ws','dev','db','mail','web','core','gate','vault','lab','term'];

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

export const LIB_VERSIONS = ['1.0.0','1.0.4','1.1.2','1.2.0','1.3.1','1.4.7','2.0.0','2.0.3','2.1.5','2.2.0','3.0.1'];
export const VULN_KEYS = ['auth_buffer','check_user','parse_header','strcpy_pass','alloc_chunk','session_init','read_packet','decode_utf','handle_login','map_shared','net_recv','cfg_loader','token_cmp','queue_push','free_slot'];

// World size presets. Everything scales from here, so a bigger town is one number.
export const WORLD_SIZE = { people: [400, 600], orgs: [72, 108] };

// Shop: one-off software tools. Effects are read in game.js via hasItem().
export const SHOP_ITEMS = [
  { id: 'netscope', name: 'NetScope', price: 650, desc: 'Read-only network activity monitor for your own devices. View shared bandwidth allocations, recent traffic events and recorded payload totals.' },
  { id: 'scanpro',    name: 'ScanPro 2.0',        price: 900,  desc: 'scan shows each exploit\'s requirements before you fire it.' },
  { id: 'logwipe',    name: 'LogWipe',            price: 1200, desc: 'Adds the "wipelog" command: clears your IP from a log with shell write permission.' },
  { id: 'proxy',      name: 'Bounce Proxy',       price: 2500, desc: 'Traces run 50% slower against you.' },
];

// ---- hardware ----
// Your rig has four components, each a ladder of tiers you upgrade in order.
// mult = speed multiplier for the activity that component drives; terms = how
// many terminal windows RAM lets you run at once. Tier 0 is the starting part.
export const HARDWARE = {
  cpu: { label: 'CPU', affects: 'scan & exploit speed', unit: 'x', tiers: [
    { name: 'Stock 2-core',     mult: 1,   price: 0 },
    { name: 'Quad-core 3.4GHz', mult: 1.7, price: 1200 },
    { name: 'Octa-core 4.2GHz', mult: 2.6, price: 3400 },
    { name: 'Threadripper 32c', mult: 4.0, price: 7800 },
  ] },
  gpu: { label: 'GPU', affects: 'password cracking speed', unit: 'x', tiers: [
    { name: 'Integrated',       mult: 1,   price: 0 },
    { name: 'GTX gaming card',  mult: 2.5, price: 1500 },
    { name: 'RTX compute card', mult: 5,   price: 4200 },
    { name: '4x mining rig',    mult: 9,   price: 9500 },
  ] },
  ram: { label: 'RAM', affects: 'how many terminals run at once', unit: 'win', tiers: [
    { name: '4 GB',  terms: 1, price: 0 },
    { name: '8 GB',  terms: 2, price: 900 },
    { name: '16 GB', terms: 3, price: 2200 },
    { name: '32 GB', terms: 4, price: 4800 },
    { name: '64 GB', terms: 6, price: 9000 },
  ] },
  net: { label: 'Network', affects: 'scan, nmap & transfer speed', unit: 'x', tiers: [
    { name: 'DSL line',   mult: 1,   price: 0 },
    { name: 'Cable modem', mult: 1.8, price: 700 },
    { name: 'Fiber 1Gb',  mult: 3,   price: 2600 },
    { name: 'Leased line', mult: 5,   price: 6200 },
  ] },
};
