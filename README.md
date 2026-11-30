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
- A desktop with icons and windows: Terminal, Files, Notepad (edit files you have write access to), Mail, Contracts, Shop and Exploit DB. Drag windows by the title bar, resize from the corner, double-click to maximize. On phones each window fills the screen and the taskbar switches between them.
- Files and Notepad follow your terminal: when you're in a remote shell, they browse that machine with that user's permissions.

## Code map

| File | What lives there |
| --- | --- |
| `js/data.js` | Tables: names, passwords, services, library versions, shop items. Most content expansion starts here. |
| `js/rng.js` | Seeded RNG and fake password hashing. |
| `js/fs.js` | Virtual filesystem and permissions. |
| `js/world.js` | World generation, vulnerabilities, requirements. |
| `js/game.js` | State, save/load, sessions, logs, heat, trace, mail, contracts. |
| `js/commands.js` | Every terminal command. Add one by adding an entry to `COMMANDS`. |
| `js/terminal.js` | Terminal UI: history, tab completion, progress bars. |
| `js/wm.js` | Window manager: desktop icons, windows, taskbar, layout memory. |
| `js/apps.js` | Desktop apps. Add one by returning another app object from `makeApps`. |
| `js/main.js` | Boot and wiring. |

Save data lives in `localStorage` under `greyline.save.v1`.
