# Greyline

A single-player hacking sim in the spirit of Grey Hack. Runs in the browser, no build step, no dependencies.

## Play on GitHub Pages

1. Push this folder to the root of a repo.
2. Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Open `https://<you>.github.io/<repo>/`.

To run locally, serve the folder (ES modules don't load from `file://`):

```
python3 -m http.server 8000
```

## How it plays

- A seeded internet of ~36 networks (homes, businesses, universities, banks). Each has a router and a LAN of machines with real-ish filesystems, users and services.
- `nmap` shows open ports. Each forwards to a LAN machine.
- `scan` finds memory holes in a service library. Holes belong to a library *version*, so what you learn carries over to every machine running it (`exploits` lists your notes).
- `exploit` fires one: root/user/guest shell or read-only file access. Some holes need conditions (registered users, an active user, port forwards).
- From inside, `arp` and pivot to LAN machines; `scan local` to escalate through the box's own libraries.
- `decipher` cracks `/etc/passwd` hashes. `get` pulls files home.
- Logs record your IP. Admins may review them after you leave → heat. Security 3+ networks trace you live. Heat 10 = game over.
- Contracts (`jobs`) pay money; spend it in the `shop` on better tools.
- A desktop with icons and windows: Terminal, Files, Notepad (edit files you have write access to), Mail, Contracts, Shop, Exploit DB and a **Network Map** (the `map` command or its icon) that draws the current save's whole society — people, homes and organizations and how they link. Drag windows by the title bar, resize from the corner, double-click to maximize. On phones each window fills the screen and the taskbar switches between them.
- **Your rig has upgradeable hardware** (`rig`, or the Hardware app): CPU speeds up scan/exploit, GPU speeds up password cracking, Network speeds up nmap and transfers, and RAM sets how many terminal windows you can run at once.
- **Multiple terminals**: open more with the taskbar `+` button or the Terminal icon (up to your RAM limit). Each window is an independent shell with its own connection chain and its own trace meter, so you can hold several hacks at once.
- Files and Notepad follow your terminal: when you're in a remote shell, they browse that machine with that user's permissions.

## The world is a simulation

A new game builds a town before it builds a single machine (`js/sim.js`):

1. **Organizations** — banks, a school, clinics, law firms, logistics, shops, etc. Each has a security level and a set of roles to fill.
2. **People** — ~130-180 residents, each with an age and a security *habit* (careless -> paranoid) that sets how strong their passwords are and whether they reuse them or leave them in a text file.
3. **Households** — people grouped into homes, sharing a surname and a network.
4. **Jobs** — residents are hired into the organizations' roles. A network's admin is a real employee who works there.
5. **Accounts** — everyone gets an email address at a provider and a bank account at one of the generated banks; balances follow their salary.
6. **Relationships** — family, coworkers and a few friendships become each person's contacts and their email history.

Only then does `js/netgen.js` build the internet *from* that model. A workstation belongs to an employee and holds that employee's files; the bank's server lists the accounts of people who actually bank there; a home PC's login password is that resident's real password. Because careless people reuse passwords, cracking someone's home PC can unlock their work login or email.

Contracts are drawn from the graph: the client is a real person, and the target is someone in their life (a rival coworker, a suspicious partner), so the motive and the data line up. Everything is keyed by internal id (`p#`, `o#`, `h#`) and rebuilds identically from the seed, ready for later systems (a web browser, bank sites, an investigation when your heat climbs) to read the same data. World size lives in one table (`WORLD_SIZE` in `js/data.js`).

## Code map

| File | What lives there |
| --- | --- |
| `js/data.js` | Tables: names, org kinds, roles, traits, services, versions, world size. Most expansion starts here. |
| `js/rng.js` | Seeded RNG and fake password hashing. |
| `js/fs.js` | Virtual filesystem and permissions. |
| `js/sim.js` | The society model: people, orgs, jobs, accounts, relationships. |
| `js/netgen.js` | Builds networks and filesystems from the society. |
| `js/world.js` | Assembles sim + networks; vulnerabilities; address lookups; player box. |
| `js/game.js` | Shared state: save/load, hardware, logs, heat, mail, contracts. |
| `js/shell.js` | One terminal's connection chain and trace meter. |
| `js/commands.js` | Every terminal command. Add one by adding an entry to `COMMANDS`. |
| `js/terminal.js` | Terminal UI: history, tab completion, progress bars. |
| `js/wm.js` | Window manager: desktop icons, windows, taskbar, layout memory. |
| `js/apps.js` | Desktop apps. Add one by returning another app object from `makeApps`. |
| `js/map.js` | Live world-map view: builds the society graph and draws it on a canvas. |
| `js/main.js` | Boot and wiring. |

Save data lives in `localStorage` under `greyline.save.v1`.

## Testing

Open the game at `.../#dev` to start with plenty of cash for trying out hardware and upgrades.
