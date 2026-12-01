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
- Logs record your IP. Admins may review them after you leave → heat. Security 3+ networks trace you live. Heat 10 disconnects remote sessions. Documented incidents can trigger a recoverable civic case review, not instant game over.
- Contracts (`jobs`) pay money; spend it in the `shop` on better tools.
- A desktop with icons and windows: Terminal, Files, Notepad (edit files you have write access to), Mail, Contracts, Shop, Exploit DB and a **Network Map** (the `map` command or its icon) that draws the current save's whole society — people, homes and organizations and how they link. Drag windows by the title bar, resize from the corner, double-click to maximize. On phones each window fills the screen and the taskbar switches between them.
- **Your rig has upgradeable hardware** (`rig`, or the Hardware app): CPU speeds up scan/exploit, GPU speeds up password cracking, Network speeds up nmap and transfers, and RAM sets how many terminal windows you can run at once.
- **Multiple terminals**: open more with the taskbar `+` button or the Terminal icon (up to your RAM limit). Each window is an independent shell with its own connection chain and its own trace meter, so you can hold several hacks at once.
- Files and Notepad follow your terminal: when you're in a remote shell, they browse that machine with that user's permissions.

## The world is a simulation

A new game builds a town before it builds a single machine (`js/sim.js`):

1. **Organizations** — banks, a school, clinics, law firms, logistics, shops, etc. Each has a security level and a set of roles to fill.
2. **People** — 400–600 residents, each with an age and a security *habit* (careless -> paranoid) that sets how strong their passwords are and whether they reuse them or leave them in a text file.
3. **Households** — people grouped into homes, sharing a surname and a network.
4. **Jobs** — residents are hired into the organizations' roles. A network's admin is a real employee who works there.
5. **Accounts** — everyone gets an email address at a provider and a bank account at one of the generated banks; balances follow their salary.
6. **Relationships** — family, coworkers and a few friendships become each person's contacts and their email history.

Only then does `js/netgen.js` build the internet *from* that model. A workstation belongs to an employee and holds that employee's files; the bank's server lists the accounts of people who actually bank there; a home PC's login password is that resident's real password. Because careless people reuse passwords, cracking someone's home PC can unlock their work login or email.

Contracts emerge from the simulation's real structure — a corporate rivalry between two firms in the same trade, a resident in debt to a real bank, or a grudge between two people who actually know each other. The client is a real person, the target's machine holds the real data, and the motive matches; espionage and debt jobs pay more and point at the bigger systems. Everything is keyed by internal id (`p#`, `o#`, `h#`) and rebuilds identically from the seed, ready for later systems (web browser, bank sites and the civic case system) to read the same data. World size lives in one table (`WORLD_SIZE` in `js/data.js`).

## A living world (in progress)

The town now runs on a clock and keeps turning while you play.

- **In-game clock** (`time`, shown in the status bar): one in-game minute per real second, so a day is 24 real minutes.
- **Economy**: each in-game day, residents earn their salary, pay for living costs and their wealth drifts; employers take in revenue and pay wages, and a business crossing into the red (or into a strong run) is a real event. Add `#dev` to the URL to run time ~90x and start with cash for testing.
- **Event log**: the simulation records what actually happens — break-ins that get detected, business troubles, contracts you finish — with in-game timestamps.
- **Newspaper** (`news`, or the News app): every morning at 5am the town Dispatch compiles the previous day's *real* events into a dated edition. Stay undetected and the crime page stays empty; get traced and you make the headlines.

- **Reactive administrators**: when a break-in is *detected* (you got traced and your IP was in the logs), the target's admin responds after a delay that shrinks with the network's security. They rotate the machine's passwords (anything you cracked stops working, but the new one is crackable again), patch the software you likely came through (that exploit is gone), close an exposed port (forcing a router pivot), and — at banks and the like — lock down the whole LAN and go on alert so traces run faster for a day. Serious lockdowns make the papers. Stay clean and nothing changes; get sloppy and the town hardens against you.

- **A moving labour market**: each day people are hired, laid off by struggling firms, poached between firms and given raises, and acquaintances form and fade. Network boxes stay put, but who-works-where and who-knows-whom drift, which keeps the emergent contracts fresh. When a firm's admin leaves, the role is reassigned and `whois`/the map update to match.

- **Business lifecycle**: firms live and die. One that stays deep in the red for several days goes out of business — everyone is laid off (and may be hired elsewhere later), its network goes offline for good, contracts against it are cancelled, and the town reads about it. New firms are founded over time, hiring from the unemployed and coming online with their own network. And your own espionage/sabotage contracts drain a target firm's finances, so hitting the same company repeatedly can be what pushes it under — your actions permanently reshape the town.

- **A coherent money economy**: residents earn wages and spend on cost of living; a share of that spending is local business revenue. Firms also earn external/B2B income, pay wages and overhead, and net slightly profitable on average — with enough variance that weak ones slip into the red and can fail. Owners draw the surplus as personal income (so business owners become the town's wealthy, and runaway firm cash is capped). Employed residents accumulate wealth slowly; the unemployed draw down savings. Balances are written live into the simulated bank ledgers and home `bank.txt` files, so the money is something you *read by hacking*, not a free readout — break into a mark's home PC to see their real worth, or a bank's server to see the whole town's accounts.
- **Banking you can use and abuse**: every account is a real ledger account and every flow of money is a recorded transaction (see Money & banking, below). Each bank has an **online-banking site** — sign in to your own with your handle to check balances, read statements and move money between checking and savings; or crack a target's banking password, sign in as them, and drain their account (flagged as fraud). Banks also issue real **loans** that NPCs take out, repay, and sometimes default on — and a debt contract now erases an actual loan from the books.
- **Living NPCs**: residents have persistent personalities (ambition, sociability, frugality, risk tolerance, honesty, loyalty) and dynamic circumstances (financial stress, job satisfaction, personal goals), and make their own utility-based decisions each day — saving, cutting back, borrowing, changing jobs, chasing goals — that read from and feed back into the real economy and labour market. They correspond by **email** about their actual lives, you have your own webmail account to write to them (and they write back), and cracking a mailbox is intel. See Living NPCs, below.
- **A competitive marketplace**: businesses sell procedurally-generated products and services to identifiable customers, residents buy by need and preference, and firms build reputation, compete for market share, adjust prices and trade with each other. Corporate contracts arise from real competitive pressure, and you can shop at a firm's storefront — buying hardware and tools from a tech business funds it directly. See Commerce & competition, below.
- **Cryptocurrency**: a fictional coin, NullCoin (NUL), runs alongside the banks with a live volatile market (swings and crashes that make the news), multiple wallets (software, cold, exchange-held) with recovery phrases, a working exchange with fees, slippage and confirmations, and some contracts that pay in crypto. It's an underground resource and an asset worth protecting, not a get-rich button — two 10% fees make day-trading a loser. See Cryptocurrency, below.

This is the foundation for the larger vision: contracts that emerge from simulated events, administrators that react to incidents, NPCs that change jobs and relationships, and businesses that open and fail — all reading and writing the same clock, event log and economy.

## Code map

| File | What lives there |
| --- | --- |
| `js/data.js` | Tables: names, org kinds, roles, traits, services, versions, world size. Most expansion starts here. |
| `js/rng.js` | Seeded RNG and fake password hashing. |
| `js/fs.js` | Virtual filesystem and permissions. |
| `js/sim.js` | The society model: people, orgs, jobs, accounts, relationships. |
| `js/netgen.js` | Builds networks and filesystems from the society. |
| `js/world.js` | Assembles sim + networks; vulnerabilities; address lookups; player box. |
| `js/game.js` | The simulation hub: state, save/load, clock, heat/trace, exploit knowledge, messaging. Subsystem methods are mixed onto `Game.prototype` from the modules below. |
| `js/economy.js` | The money loop: wages, spending, business books, owner draws, live ledgers (`ECON` tuning). All flows route through the ledger in `finance.js`. |
| `js/finance.js` | The financial subsystem: uniquely-identified accounts, the central transaction ledger, and loans. One authoritative balance per entity, bounded history. |
| `js/society.js` | Labour market + relationships, reusable hire/leave operations, and keeping workstations/accounts/files in step with employment. |
| `js/npc.js` | Living NPCs: persistent personalities, dynamic circumstances, utility-based decisions, and the email system (persistent send/receive, the player's webmail, NPC correspondence and replies). |
| `js/commerce.js` | Commerce & competition: per-firm products/services, reputation, customer/revenue/market-share metrics, price adjustment, individual NPC purchasing, B2B trade, and the player storefront. |
| `js/crypto.js` | NullCoin (NUL): the market, wallets (software/cold/exchange), buy/sell/transfer with fees, slippage, provenance, crypto contract escrow, and NPC wallets. Fiat side routes through the ledger. Parameters in `CRYPTO`. |
| `js/lifecycle.js` | Business lifecycle: bankruptcy (network teardown) and founding (new firms online). |
| `js/security.js` | Reactive administrators: rotate, patch, close ports, lock down, alert. |
| `js/contracts.js` | Feasibility, emergent lead generation, contract completion and board upkeep. |
| `js/clock.js` | In-game time: 1 min/sec, day length, paper schedule. |
| `js/news.js` | The town newspaper: compiles a daily edition from public events. |
| `js/web.js` | The simulated internet: a modular site registry/router and the site handlers (search, directory, business, **online banking**, webmail, news). |
| `js/shell.js` | One terminal's connection chain and trace meter. |
| `js/commands.js` | Every terminal command. Add one by adding an entry to `COMMANDS`. |
| `js/terminal.js` | Terminal UI: history, tab completion, progress bars. |
| `js/wm.js` | Window manager: desktop icons, windows, taskbar, layout memory. |
| `js/apps.js` | Desktop apps. Add one by returning another app object from `makeApps`. |
| `js/map.js` | Live world-map view: builds the society graph and draws it on a canvas. |
| `js/main.js` | Boot and wiring. |
| `tests/regression.mjs` | Node regression suite (see Testing). |

`game.js` is the simulation hub. Each subsystem lives in its own module (`economy`, `society`, `lifecycle`, `security`, `contracts`, `news`) that reads game state and owns none of its own; their methods are mixed onto `Game.prototype` via `Object.assign`, so they call one another as plain `this.` methods with no behaviour change. This keeps `game.js` small while letting each subsystem evolve independently.

## Saves and profiles

The GreyOS login screen lists independent local profiles. Select one to sign in, create a new world by entering a handle, or delete an unused profile after confirmation. Start > Save game saves immediately; Start > Log out saves and returns to profile selection. Simulation time stops when logged out. Autosaves run during play, including when the tab becomes hidden.

Profiles use browser IndexedDB (`greyline.profiles`, schema version 4) for large independent worlds. Pre-v4 localStorage profiles are not imported or shown in the new selector; their original data is not deleted. Creating a profile, saving, loading, deleting and logging out await database transaction completion. Autosaves are coalesced; deletion waits for pending writes and prevents recreation by autosave. Profiles remain browser-local, not cloud-synced; browser quotas and data eviction vary. Clearing site data removes local saves. The terminal command `newgame confirm` deletes only the current profile; use logout to keep an existing world and create another. Abrupt tab closure may interrupt asynchronous saves; use Save or Log out for a confirmed final write. Concurrent play of the same profile in multiple tabs is not supported.

For coding agents, see [AGENTS.md](AGENTS.md) for the project direction and implementation conventions.

## The web (`js/web.js`)

A simulated internet you explore in the **Browser** app (or `browse [address]` from a terminal). It has an address bar, back/forward history, bookmarks, internal links, and a home search engine. Every page is derived from authoritative simulation data at request time — nothing is duplicated — so sites appear when a business is founded and go dark when it goes bankrupt.

Sites are a **modular registry**: each is a handler `{ id, match, render, submit?, index? }` registered with `registerSite()`. Adding banking, online stores, job boards or forums later is just another handler; the router and browser need no changes. The included handlers:

- **Greple** (`greple.net`) — a search engine that indexes every site's `index()` entries (businesses, directory, webmail, news).
- **GreyPages** (`greypages.net`) — a public directory of residents and businesses (public info only: names, occupation, a public email, business listings).
- **Business sites** — generated from each organization's data (home / team / contact), resolved live by domain or IP, with a customer rating. Firms that sell to the public have a **Shop** page showing real products, prices and quality; a tech firm's shop sells hardware upgrades and tools you can actually buy (the money goes to that business). See Commerce & competition, below.
- **Online banking** (each bank's domain) — authenticated banking over the ledger (see below). Residents sign in with an account number and their banking password; you sign in to your own bank with your handle. Shows checking and savings balances, per-account statements, transfers, and loans with repayment. Everything is read live from the ledger, so it can never contradict the economy.
- **NullX** (`nullx.market`) — the NullCoin (NUL) exchange: live price, a price chart, and buy/sell/move with a fee preview and confirmation. See Cryptocurrency, below.
- **Webmail** (the mail providers, e.g. `mailbox.net`) — a full inbox/sent/compose client that authenticates against **real** credentials: your own webmail account, or any resident's. Reading someone's mail needs their password (crack it in-game); once in, you can read their correspondence, write as yourself, or **send as them**. Messages are timestamped, unread-marked, and bounded. See Living NPCs, below.
- **The Dispatch** (`<town>.news`) — a web edition of the existing newspaper.

Public sites expose only public information; anything private sits behind simulated authentication that checks credentials the player must obtain in-game. All of it is fictional in-memory routing — no real network is touched. Adding a site type later: write a handler and `registerSite()` it.

## Money & banking (`js/finance.js`)

The economy runs on a real financial subsystem rather than loose balance numbers. Every person, organization and the player has **uniquely identified accounts** (checking, plus savings for people and the player), and all money moves through one **central transaction primitive**, `tx(src, dst, amount, desc)`, which records an identifiable transaction (source, destination, amount, timestamp, description) on each side.

- **Single source of truth.** An account doesn't store a second copy of a balance — it points at the one authoritative field that already holds it (a person's `balance`, an org's `cash`, the player's `money`), so the ledger, the bank website, a hacked bank server's `accounts.db`, and a resident's `bank.txt` can never disagree.
- **Everything is wired in.** Salaries flow from an employer's account to each employee (so payroll *is* the sum of wages), the unemployed draw a safety net, living expenses, business revenue, overhead and owner draws, contract payouts, purchases and sabotage losses all route through `tx`. Money that enters or leaves the town flows through an explicit **external account**, so the ledger is always balanced and there are real sources and sinks.
- **Bounded history.** Each account keeps a small ring buffer of its most recent transactions (the player's is larger), so saves never grow without limit, while the bank website still shows a meaningful recent statement.
- **Loans.** Banks issue persistent loans with a principal, interest rate, amortized payment schedule and outstanding balance. Strained residents borrow; payments are serviced automatically from checking; missed payments accrue interest and late fees and, after enough misses, **default** — both make the news. Debt contracts are generated from **actual** outstanding loans, and completing one erases that loan from the bank's books.
- **You participate.** You have your own legitimate account (your handle plus a banking password mailed to you at the start). You can view balances, read statements, and move money between your accounts. And banking is a new way in: crack a target's banking password, sign in to their bank, and you can drain their account — a large transfer out of someone else's account is flagged as fraud (heat, and a reported incident).
- **Contract escrow.** When a contract is posted, the client escrows the reward from a **real** account (the hiring firm's for corporate espionage, otherwise the client's own); you're paid from that escrow on completion, and it's refunded if the job falls through. So contract money is drawn from the town's accounts, not conjured.
- **Lending limits.** Borrowers have income-based debt limits and at most two outstanding loans; banks preserve an operating liquidity target when issuing loans.
- **Banking system.** World generation allocates one bank per 300 residents or fraction thereof at ordinary world sizes, rather than rolling extra banks at random. Older worlds consolidate excess banks while retaining customer balances and loans. A fictional central bank reviews its benchmark rate every 90 game days; banks earn investment and regional service income, pay savings and funding interest, and can borrow against collateral. Bank dividends respect liquidity and central bank debt. Tuning is centralized in BANKING in finance.js.
- **Resident wealth.** Opening checking and savings split the initial balance rather than duplicating it. Progressive fictional wage taxes, regular living costs and occasional major purchases keep wealth from compounding indefinitely. The newspaper reports median and mean liquid wealth and the top decile's share.

## Living NPCs (`js/npc.js`)

Residents are individuals, not static rows. Each has a **persistent personality** — ambition, sociability, frugality, risk tolerance, honesty and loyalty — seeded from their base trait and jittered per person, plus **dynamic circumstances** that move with the simulation: financial stress (computed from their accounts, income and loan burden), job satisfaction (drifts with how their pay compares to the going rate), and a personal goal.

Each day a rotating slice of residents makes **one decision** by lightweight **utility scoring** — no external AI, no scripted storylines. Every candidate action is scored from the NPC's own state and personality, and the best one runs:

- **Financial behaviour**, all through the real ledger: save a surplus into savings when comfortable and frugal, draw from savings under strain, cut back spending during hardship (and loosen up when it passes), or apply for a **loan** when strained and willing to risk it (subject to the lending limits above).
- **Career**: an ambitious, dissatisfied employee looks for a better job and moves (through the same hire/leave machinery the labour market uses); an ambitious unemployed resident goes looking for work.
- **Personal goals**: set from circumstances (pay off a loan, hit a savings target, earn a promotion) and celebrated by email when met.

Decisions produce **discoverable, systemic** consequences rather than random events: balances and savings shift (visible by hacking), loans appear, people change jobs, and correspondence lands in inboxes you can crack.

### Email

A persistent email system underpins the correspondence. Messages are delivered to the recipient's inbox and the sender's sent box, timestamped, with bounded histories. NPCs write to each other out of their actual lives — a new job, a tight month, a goal reached — and banks send real **dunning notices** to borrowers who miss payments. All of it is private mail you can read by cracking a mailbox.

You have your own **webmail account** (address and password mailed to you at the start). From the Browser you can sign in, read your mail, and **compose** to any resident; sociable NPCs write back after a short delay. Sign in to someone else's mailbox with their cracked password and you can send **as them** — a direct hook for social engineering.

## Commerce & competition (`js/commerce.js`)

Businesses earn by selling to **identifiable customers**, not by abstract revenue alone. Each firm has procedurally-generated **products and services** appropriate to its kind (a retailer sells groceries, household goods and apparel; a clinic sells visits and prescriptions; a tech firm sells repairs and licences), each with a persistent id, category, base price and quality.

- **Individual purchasing.** A rotating slice of residents each day buy specific goods from specific firms, choosing by price, quality and reputation (frugal people weight price harder), and paying the business directly through the ledger. This progressively replaces the old aggregated consumer spending — a resident's local spend is counted once, either as itemized purchases or in the aggregate pool, never both.
- **Competition.** Firms track customers, revenue, units and **market share**; the aggregate consumer pool is split by reputation as well as headcount, so well-regarded firms win more. Each firm carries a **reputation** and **customer satisfaction** (satisfaction rises with quality and falls with price premiums; reputation drifts toward it). Firms **adjust prices** in response: losing share trims prices, strong share with healthy cash raises them.
- **B2B.** Firms buy services from other firms (utilities, shipping, software, repair), forming supplier relationships and moving money between businesses — competition that doesn't touch the town's external balance.
- **Contracts from competition.** Corporate-espionage contracts now prefer a struggling firm as the client and the sector **leader** as the target, with a motive drawn from the real market ("losing customers to X, now ~N% of our market").
- **You can shop.** Visit a firm's **Shop** page to see its catalogue and prices (authoritative, live). A tech firm's shop sells hardware upgrades and tools you can buy — the payment funds that business (and makes you one of its customers), tying your own progression into the economy.

The commerce system is **owner-agnostic**: nothing assumes a firm is NPC-run, so player-owned businesses can later trade under the same rules.

## Cryptocurrency (`js/crypto.js`)

A single fictional coin, **NullCoin (NUL)**, runs alongside traditional banking as an operational resource for underground work — not a speculation engine. All balancing parameters live in one `CRYPTO` table (initial price $10; 10% fiat↔crypto exchange fees; 2.5% wallet-to-wallet fee; ~±2% ordinary daily volatility, occasional 5–15% swings and rare 25–60% crashes). Balances are held as **integer base-units** (8 decimals of precision) so no amount can drift or be duplicated, and the fiat side of every exchange trade routes through the existing ledger — crypto and cash stay consistent.

- **Market.** A persistent price with bounded daily history, moved by a random walk with slow adoption drift and mean-reversion (so there's no guaranteed appreciation and no easy-to-exploit pattern), independent of your wealth. Notable swings and crashes make the newspaper. Two 10% fees mean day-trading loses to fees; patient buying into a crash can pay off.
- **Wallets.** You manage multiple wallets — **software** (convenient), **cold** (offline, safer), and your **exchange-held** balance — each with a persistent address and a recovery phrase. Transfers between wallets pay the 2.5% network fee. Suitable NPCs (risk-taking, better-off, tech-leaning) hold wallets too, laying groundwork for future wallet-compromise gameplay.
- **Exchange (NullX).** Sign in with your handle and the password mailed at the start to buy NUL with bank funds, sell back to cash, move coins between your wallets, and view history and the live chart. Large orders get **slippage** against the exchange's bounded reserves; every order previews its fee and final amount before you confirm.
- **Contracts.** Some underground contracts pay in **NUL** (the coin amount is fixed when the contract is posted, so its cash value then floats with the market). Rewards show in their native currency with an approximate fiat value, flow through a crypto **escrow** that mirrors the fiat one, and land in your exchange wallet on completion.
- **Provenance.** Funds carry a lightweight tag — legitimate, unverified, suspicious or restricted — foundation for future investigations and underground services. Exchange buys are legitimate; contract payouts arrive **unverified**.
- **Wallet app.** A desktop Wallet shows total holdings and their approximate cash value, per-wallet balances, creation/management, send/receive, history, recovery phrases, and a link to NullX.

Currencies serve distinct purposes: cash stays the way to buy hardware, mainstream services and ordinary banking; crypto is the rail for future underground markets, rare software and private-information trading. A small currency flag on prices/contracts lets future systems specify which they accept.

## Timing

One set of rules governs time, so world evolution and live threats stay predictable:

- `game.tick(dt)` is called once per animation frame with **real seconds** elapsed.
- The **world clock** advances by `dt * timeScale` in-game minutes. `timeScale` is **1** in normal play (one in-game minute per real second, so a day is 24 real minutes) and **90** in developer mode. Everything the world does on its own keys off the clock: the economy, society and business lifecycle (daily), the newspaper (5am), administrator responses, and log-review detection and heat decay.
- The **trace meter** runs on **real time** (raw `dt`, never scaled), so an active connection is always a live, real-time threat no matter the time scale.
- **Developer mode** (`.../#dev`): accelerates in-game time ~90×, and starts you with cash. It does not change trace or autosave, which stay real-time.

## Testing

A pure-Node regression suite (no browser or network) covers the stabilization issues and world self-consistency over long, multi-seed simulations:

```
node tests/regression.mjs      # or: tests/run.sh
```

It asserts, across five seeds over 120 in-game days each (~80k checks): every workstation's occupant is a current employee with matching work IP, account and `/etc/passwd`; every home PC's occupant maps to its household; every contract on the board is actually completable (correct permission level) after administrator lockdowns and bankruptcies; no negative personal balances; domains resolve only to live networks; organization IDs are unique and never reused; owner draws are reflected in average wealth; and the town stays alive (firms, banking, contracts) throughout. Run it before committing.

Open the game at `.../#dev` to start with cash and fast-forward time for manual testing.


## The Underground (initial release)

Relay (198.51.100.73) is an invitation-only fictional forum and software marketplace. Complete a contract to receive an invitation; choose a persistent alias. Six existing adult residents become specialist hackers with different capability, software, personality and reputation. They research, upgrade through their own bank accounts, trade research notes, post, perform regional commissions and occasionally compete for aged unaccepted personal contracts. No accepted player job is taken. The market sells existing software licences and dated intelligence reports from actual NPC reconnaissance for fixed NUL amounts, paid to actual NPC wallets without an additional merchant fee. Higher skill tiers require progressively more research and expensive upgrades, paid from available resident funds after living reserves.

Rivals occasionally conduct abstract simulated operations against other NPC networks, subject to relative capability, target value, security, and individual cooldowns. Player targeting is now enabled through the defensive subsystem described below; the seven-day grace period, global cooldown and single-operation cap are enforced. No real network is contacted. Existing saves gain the new community without changing save version. Forum and operation histories are bounded. Reports expire after 30 game days and purchased reports are retained in a bounded private collection. Deeper relationship mechanics, exclusive new software and player defensive gameplay remain future work.


## Player Network & Defense (foundation)

Open Network & Security on the GreyOS desktop. Every profile gets a free default-deny firewall and monitoring controls, including old saves. Start/stop fictional local services, add explicit public forwarding rules, isolate all incoming traffic, update local libraries manually or automatically each game day, rotate fictional device credentials, and run a harmless local security exercise. The firewall's effective rules are the actual simulated home network's port forwards, not a separate display-only score. Disabling the firewall exposes active services; isolation closes all forwards. Monitoring displays both security exercises and live rival intrusion alerts.

Additional home and compute servers cost $1,200 and $3,800 respectively and use real ledger purchases, distinct LAN addresses, credentials, and virtual filesystems. They can be accessed from the local terminal. Four additional devices maximum. Compute workloads and passive income are available through Compute Manager; no player business is created. A bounded private backup of the primary workstation's home folder can restore missing files without rolling back existing data, balances or progression.

Player-directed rival operations are enabled with a seven-game-day grace period (including existing profiles migrating to the new release), one active operation at a time, 3–7 game-day global cooldown after resolution, and 7–21 game-day attacker cooldown. A player is only eligible when a public service has an identifiable simulated weakness (default SSH credentials or an older vulnerable library). Target selection favors comparable or somewhat stronger opponents, and player weight is low relative to NPC targets. Reconnaissance and intrusion each allow 120 real active-play seconds, independent of accelerated game time; operations persist across saves and do not advance while logged out. Monitoring reports threats, and optional free automatic containment closes the affected service. Closing exposure, rotating the relevant credentials or patching the relevant library blocks the attempt. A successful compromise currently disrupts the affected service; it never arbitrarily steals cash or crypto. The affected service is quarantined until credentials are rotated or libraries patched, depending on the weakness; it can then be restarted privately. A modest exposure weight makes neglected public devices more salient without removing the preference against punching down. More varied consequences require future simulated asset-access mechanics.


## Advanced Computing & Mining

Compute Manager assigns an optional workload to each personal workstation or server. Six-game-hour cycles prepay electricity and connectivity, then earn fictional NUL (mining), fiat from regional computing demand (distributed work), or points toward new fictional Exploit DB library references (research). Mining credits the existing NullX wallet and debits the explicit external crypto pool. Electricity is paid to a local utility where available; maintenance to a local technology firm; all fiat uses the existing ledger. There is no real mining or network activity.

The desktop's GPU tier determines capacity (0.5/1/2/4 units); home and compute servers provide 1/3 units. Network tiers permit 4/8/12/16 active units. Desktop mining reduces GPU performance by 25%; research and distributed work reduce CPU performance by 25%. Additional servers avoid that desktop penalty. Mining difficulty varies with regional competition and active capacity; actual profitability varies with price, fees and hardware condition. Work wears devices slowly; maintenance costs scale with wear, and work pauses below 20% condition or if checking funds cannot cover the next cycle. Stop after a paid cycle, or cancel immediately without refund. Security compromise interrupts only that device's current cycle and blocks new work until remediation. No public port is required for any workload. Existing profiles migrate without retroactive rewards; only in-game time advances work, and catch-up is bounded. No businesses are owned by the player.

Optional automatic maintenance services dedicated servers below 75% condition and the primary workstation below 40% before renewing a cycle, subject to funds. The mining profitability guard stops repeating work when expected sale proceeds (using the existing exchange quote) no longer cover power and connectivity. It does not predict future prices or guarantee a return, and does not restart paused work automatically. Both settings default off. Only active mining capacity affects pool difficulty; other workloads consume network capacity without contributing to mining competition.


## Reputation & Factions

Relay / Factions tracks independent standing with three resident-backed collectives: Cipher Guild (research), Switchboard (contract brokers), and Wardens (defense). Two existing rivals belong to each, without increasing hacker population. Standing ranges from -100 to 100; Known starts at 15, Trusted at 35 and Inner circle at 65. No compulsory allegiance or passive time decay. Contributing a distinct verified fictional library reference earns Cipher standing; references received from Cipher cannot be contributed back. At Known standing, Cipher provides an undiscovered reference at most every 14 days. Switchboard rewards completed contracts and offers one extra ordinary client-backed referral every seven days at Known standing, outside the four public slots and subject to the usual three-active-contract limit. Accepted referral abandonment reduces standing; world-invalidated jobs do not. Referrals cannot be taken by NPC competitors. Wardens awards one-time security milestone standing for hardened private devices, a backup and containment, plus genuine detected operations stopped. At Known standing, the protective preset enables free automatic defenses and rotates defaults without removing explicit public rules unless automatic containment is triggered. Every individual defense remains free regardless of standing.

Trust reduces but never eliminates a member's likelihood of targeting the player; negative standing cannot increase attack frequency above the existing baseline. NPCs prefer not to attack their own collective and noticed cross-collective disputes affect relationships. No public real identities are exposed. Existing profiles retain their NPCs and gain modest Switchboard standing based solely on verified completed-contract count. Advanced contract types, faction exclusivity and larger faction story arcs are future work.


## Advanced Contracts

After four completed contracts, an additional advanced public slot unlocks (at most one open or accepted public operation). The board retains four ordinary public slots; private Switchboard referrals prioritize advanced assignments and have their own cap. A new public advanced operation is offered at most once per game day when feasible. Advanced offers expire after seven game days; the work deadline starts on acceptance (three days for investigations, two days for audits). Time is simulated in-game time, including developer acceleration, not offline time. Accepted work cannot be stolen by NPCs. Rivals may claim suitable public investigations that have remained unaccepted for at least five days, subject to the existing competition cooldown.

- Evidence investigations: verify the observed public service version in the fictional terminal; retrieve the first virtual record, then a second record released after verification. Both must be in the primary workstation home folder before payment. Native fiat/NullCoin escrow is retained.
- Authorized security reviews: a real simulated organization commissions a review of an exposed outdated service. Verify its version, then use Complete remediation (or the in-game jobs remediation action) to apply the approved update. This modifies the actual simulated service/library, does not generate breach losses and earns Wardens standing. No intrusion is needed. Networks reserved for an audit are excluded from other generated contracts.
- A single optional +15% counteroffer on unaccepted fiat advanced contracts is accepted only when the existing funding account can cover the extra escrow while retaining a reserve; otherwise the original offer remains. Crypto payouts remain fixed at posting.
- The Contracts app shows stages, deadlines, updated instructions and recent outcomes. Terminal jobs details and submit also support operations. Expired or invalidated work returns unused escrow and cleans up generated remote evidence. Only abandoned or timed-out accepted private referrals reduce trust; client/world cancellations do not.

This is an initial advanced-contract set, not a full branching narrative system. All operations are local fictional simulation.


## Crime & Consequences

The fictional Case Desk separates temporary heat from persistent evidence. Completed traces, actual administrator log detections, and flagged bank transactions create evidence; trace and log reports from the same simulated network within two game hours count as a single incident, with stronger evidence upgrading the record. One point for a log detection, two for a completed trace or flagged transaction. Three unresolved points opens a preliminary inquiry; six opens a formal review, as does reaching ten heat with at least three points. Inquiry closes without an assessment after two game days if it has not escalated. Existing simulated log review detection gets a modest 10 percentage-point scrutiny bonus during an inquiry or formal review (capped at 98%). Formal decisions occur after one game day; they do not require player intervention.

During formal review and the subsequent one-to-three-game-day restriction, outgoing third-party transfers from player bank accounts and new NullX purchases are unavailable. Internal banking, ordinary purchases, existing wallet assets, exchange sales, contracts, computing and defense remain usable. Assessments use the actual financial ledger, capped at $3,000 and 20% of liquid fiat. Restitution is tied to recorded victim-to-player transactions, capped at 15% of liquid fiat; collections together preserve up to $250 in liquid cash and never create debt. Hardware, files, existing NUL and completed progression are not confiscated. Decisions close the evidence; further documented incidents can open new cases after restrictions expire. Repeat assessments can lengthen restrictions within the three-day cap. Case history and resolved evidence are bounded, and evidence does not vanish merely because heat decreases. Case Desk and mail explain state and timing. Ten heat still disconnects sessions, but no longer ends a new profile. Previously ended saves remain archived. This is fictional gameplay, not a model of real law; expanded court narratives and asset-specific confiscation are not implemented.

Relay's canonical in-game browser address is `198.51.100.73` (a documentation-only IP address; no external connection). Legacy `relay.hidden` links still resolve so existing invitations and bookmarks remain usable.

## Milestone 16 direction — City Expansion & Personal Progression (planned)

One larger city, not three towns. Retain the existing society, economic and network systems and six persistent rival hackers. Neighborhoods give the city distinct locations and later provide nearby fictional Wi-Fi access. Check browser save capacity before increasing the default population; preserve existing profiles rather than regenerate them. New characters will begin homeless with a worn laptop and no internet access. A short offline tutorial covers only the game's invented wireless interaction; after the first connection an anonymous message from the initial elite NPC supplies the private site's numeric address and introduces jobs/tools. Rent a studio with shared Wi-Fi before acquiring personal wired internet and assembling a desktop. Housing and connectivity have recurring costs; avoid unrecoverable setbacks. Existing profiles retain their earned equipment and access.

Component rules: CPU socket compatibility is universal for now. Motherboard memory generation must match installed RAM (a small set of fictional RAM types). Installed PSU wattage must cover total component demand; motherboard, CPU, RAM, GPU and storage contribute to the budget. Keep the rules understandable and display required vs supplied watts before assembly. Used parts cost less and have visible individual condition; new parts begin at full condition. Proposed ReByte used marketplace and CircuitDirect new retailer are entirely local simulations; no actual listings or purchases. Parts, purchases, assembly, housing, connectivity and onboarding are planned, not implemented by this address change. Comprehensive tutorial and the owner's playtest polish notes remain milestone 17.

### Milestone 16 first implementation
New profiles begin offline, homeless, with a 55%-condition fallback laptop. Living & Network shows six neighborhoods and nearby low-security fictional access points; the invented reverse-letter puzzle establishes a simulated link. First access records the elite mentor's identity privately and delivers the anonymous numeric Relay invitation. Join Relay before accepting work. Studio/apartment/house rentals prepay 30 game days; rent failure grants three days before eviction, with all equipment retained. Shared Wi-Fi is included; paid wired subscriptions unlock private exposure, assembly and compute, with fallback to shared Wi-Fi on nonpayment. Existing profiles migrate to established rent-free homes with their current hardware tiers and wired connection. Hardware uses separate board, CPU, RAM, GPU, PSU, storage and case instances; universal CPU compatibility, motherboard RAM-generation match and rated power budget. ReByte (rebyte.market) provides resident-backed discounted listings, CircuitDirect (circuitdirect.shop) sells new parts, and loose parts can be sold to an external refurbisher at a discounted rate. Conditions are per component and never below 20%; speed and terminal capacity use condition, minimum one terminal. Primary compute wear affects installed components; server wear also floors at 20%. No real network or purchases. The larger city now generates 400–600 residents and 72–108 organizations; NPC decisions, shopping, business founding limits and B2B sampling scale with population. There is still one city, six neighborhoods and six rival hackers. IndexedDB v4 removes the previous small localStorage quota bottleneck. Native browser save behavior and long-term economic balancing remain to be verified.

### City and progression balancing
The network tray shows offline/connected Wi-Fi signal or Ethernet, nearby fictional networks, and housing/internet settings. Population-scaled firm founding uses a bounded daily probability. Component servicing costs 30% of new price times lost condition, versus 75% previously; 20% condition floor remains. Distributed work pays 4.2 base fiat per unit per six-hour cycle before efficiency and random yield, versus 3.6 previously. Operating costs remain prepaid; a low-capacity worn PC may still operate at a loss. Recurring housing and internet obligations are shown in the network tray. These are provisional progression parameters; no automatic guaranteed profits.

Long-term city balance: residents outside the employment age range (20–67) who have no job receive daily assistance equal to their simulated living costs rounded up plus $2. Working-age unemployed residents retain the existing $26/day benefit. This avoids systematic savings depletion in residents who cannot join the labor market. Two-year A/B tests on seed wealth-2 reduced nonworking-age residents under $500 from 49/55 to 0/55, with no negative personal balances, emergency bank capital or contract escrow discrepancies in either run. These were core-economy simulations with later gameplay hooks stubbed, not full browser playthroughs.

Progression viability checks: across three seeded starts, direct settlement of generated beginner contracts funded studio rent plus DSL after two completions, a compatible used desktop after three, and another month's rent and DSL after five. Budget new desktop parts total $465; sampled used sets cost $262–$275 (66–70% minimum component condition). These are affordability fixtures, not timed terminal playthroughs. A 360-day distributed-work fixture with two compute servers in an apartment on cable produced a $344 loss after recurring housing, internet, cycle costs and maintenance at the old 40% automatic servicing threshold; servicing at 75% instead yielded $4,506 surplus. Four compute servers in a house on fiber improved from $3,101 to $12,704 surplus. Upfront purchases excluded from surplus, test capital explicitly supplied, no other income, NPC economy held fixed. Automatic servicing remains opt-in; only dedicated servers use the new threshold. No changes to the 20% condition floor or rewards.

### Network map organization
Network Map defaults to Neighborhoods, using the exact same fictional district assignment as nearby Wi-Fi. Household members cluster around their household; businesses are placed in their assigned neighborhood. Workplaces groups organizations by industry and employees around their actual employer, with non-employed residents grouped by household. Entities without a network address have a separate group. Overview defaults to intra-cluster relationships; turn on Cross-cluster links and the desired relationship filters to see the wider web. Selecting an entity always shows all its direct links, including banking. Search by name and Refresh rebuild from current society; opening also refreshes the graph. Layout is deterministic and presentation-only; no contacts, employers, household memberships or Wi-Fi locations change.

### Beginner contract recovery
Before three completed jobs, generated ordinary offers require a direct available route on the actual target machine, without temporary active-user conditions or router pivots. Low-security homes are preferred. Starter opportunities are marked separately from network security stars. Existing unsuitable unaccepted offers are refunded and replaced when using the terminal contract board or contextual tutorial; accepted work is preserved. The tutorial accepts an optional contract number and distinguishes wrong-machine/file-only sessions, explains recovery, and reflects recoverable case reviews. Ordinary contract abandonment has no faction penalty. At the terminal window limit, the launcher returns to the existing window rather than suggesting that an extra window is required. No actual networking is involved.

### Anonymous mentor
The initial tier-3 hacker (one of the six resident-backed actors) is pinned at Underground creation. This is the same persistent NPC who sends the first anonymous invitation, regardless of later rival upgrades. After three contracts the mentor sends advice. An optional private communications exercise unlocks after six completions, an assembled desktop, wired connectivity and one computing research discovery. The player correlates invented relay receipts and reconstructs a toy identity seal to learn the actual alias and existing resident identity. The reveal is private, offers no automatic wealth or standing, and does not block other progression. No real network tracing is involved. Unlock thresholds and puzzle complexity are provisional.

### LinkLab wireless progression
Nearby low-security simulated networks support an offline LinkLab analysis, a text diagnostic report with a fictional link revision and recommended analyzer, then timed local processing of a saved link pass. Automatic analyzer selection is available; there are no shape or letter matching puzzles. Signal strength and network security affect survey duration; CPU performance/condition affects processing duration. Both tray and `linklab` terminal command operate the same persisted session; cancellation and movement stop current work, solved passes (max 32) allow reconnection. First successful connection triggers the original elite mentor's anonymous invitation once. High-security networks remain unavailable from the starter roaming state. All data is synthetic, with no real wireless capture, authentication or password cracking. Timing and puzzle complexity are provisional.

## M17 — Advanced computer simulation (in progress)
Roadmap revision: M17 advanced computing environment, M18 fictional software development and scripting, M19 emergent investigations, M20 comprehensive tutorial/polish, M21 persistent relationships, M22 property/infrastructure, M23 advanced defense, M24 final integration/beta. M17 groups hardware/resource accounting and Resource Monitor first, then independent NPC computer environments and remote filesystem access, software packages, lightweight filesystem metadata, shared network activity and purchasable GlassWire-inspired NetScope, and integration/balance. No player-owned businesses; no detailed disk administration or full Task Manager.

First foundation: js/resources.js derives per-device CPU/GPU speed, cores, nominal RAM, coarse virtual storage capacity, and shared Internet throughput from the existing rig, servers, housing and connection. Open and minimized windows reserve RAM; terminal progress operations register transient CPU/GPU/network tasks and release them on completion or interruption. Foreground operations dynamically share capacity, with background computing and LinkLab reservations; additional terminals, resource-heavy tasks and new compute cycles require available RAM. Existing terminal-count limits remain an additional guard. Lightweight desktop apps remain openable to permit recovery. The free read-only Resource Monitor shows actual simulated allocations and bottlenecks for each owned active device, not host hardware telemetry. Storage usage currently counts virtual file data only, is informational, and is not enforced. Network numbers are modeled reservations, not measured traffic; interactive bursts retain a small bandwidth share without recalculating paid computing income. Resource tasks/windows are runtime-only; paid workloads and LinkLab state remain persisted. Laptop and assembled desktop intentionally share the same primary environment per owner direction. No save schema change. All hardware capacities and allocation constants are provisional. No native browser playthrough yet.

### M17 — NPC device environments and remote Explorer
Owner correction: the player retains one primary environment. An assembled desktop replaces the worn laptop and preserves its files/software; dedicated servers remain infrastructure. NPC computers already have independent files, users and services; they now also persist deterministic hardware and installed-package profiles (seeded by network + LAN identity without changing generation randomness), including newly founded organizations and v4 save migration. These profiles are a foundation, not yet a live NPC resource or update simulation. No existing filesystem is regenerated.
Local Files stays local; type `explorer` inside an active simulated shell or file-access session, or choose Open remote in Files while a remote terminal is active. Remote windows pin to the exact session and cannot silently switch to another host. They use the same underlying virtual filesystem as terminal commands. Download uses the shared timed transfer path, logs the virtual transfer, and rechecks the original session and file after completion. Notepad validates exact session and file identity, shell mode and write permission at save time. File-only Explorer sessions are read-only; existing terminal command rules are otherwise unchanged. Closed sessions invalidate the corresponding GUI. No upload, rename, delete menus, filesystem timestamps, live NPC process scheduling or NetScope in this pass.

### M17 — Shared filesystem permissions
Explorer requires a live shell or file session on a non-router machine, independent of the simulated entry service. File-only sessions (including root) can read and download permitted files, never modify them. Shell users can edit/delete owned files and create in owned directories; root shells have full filesystem privileges. Terminal, Explorer and Notepad share the checks in js/file-access.js, including ancestor directory access, stale sessions, protected destinations and recursive copy permissions. Explorer now offers New folder and Delete when permitted; more GUI actions remain future work. Purchased LogWipe now requires shell write permission on the log (normally root). Contracts distinguish root read access from root shell access when judging deletion feasibility; existing normal refund/revalidation rules apply. No save version change.

### M17 — Fictional security evidence and populated NPC logs
NPC machines and gateways now maintain bounded simulated activity histories (up to 120 entries per file): routine desktop/server activity, actual generated home/work profile references, and NPC-to-NPC mail events. Anonymous rival incidents can leave records, without exposing civilian identity. Daily activity uses a separate seed and does not change the economic RNG. Player evidence is generated separately: level 1 records filesystem changes, level 2 also records transfers, levels 3–5 record unusual sessions/attempts as well. Level 3 monitoring is probabilistic, levels 4–5 actively monitor sessions and retain independent incident evidence. Reviews are persisted when evidence occurs (not only at disconnect); they can happen while a long session is open or after it closes, with provisional intervals and detection probabilities by security tier. Existing admin responses and Case Desk handling remain in place, and completed traces suppress duplicate pending review penalties on that network. Local text log interactions follow shared filesystem permissions; ordinary NPC records never count as player evidence. No save-version change; older queued reviews retain legacy matching. All activity is fictional and in-memory. No live NPC process/resource scheduling, dedicated security-server topology or detailed log metadata yet.

### M17 — NPC processes and correlated activity
NPC device schedules are deterministic and based on the game clock, machine role, current occupant/employment, weekday and installed packages. A 15-game-minute activity step records application/session transitions; snapshots derive running software and simplified CPU/RAM/GPU utilization from the same schedule. The previous real-wall-clock active-user check is replaced for workstations; router/server service availability and beginner contract guarantees remain unchanged. The shell-only `processes` command provides a read-only NPC snapshot. Staff software can generate correlated internal service activity when an actual compatible server exists. Actual NPC-to-NPC email delivery produces matching endpoint and gateway records where devices exist, with shared fictional correlation IDs; anonymous rival incident records also correlate without disclosing identities. Legacy logs remain intact; new records are bounded by existing log caps. Existing home/work profile references are sampled during application activity. No new files containing private NPC content, no actual network activity, no changes to player computer architecture or world economy. Activity is sampled, not OS emulation. Catch-up is capped at one game day; new processes do not alter exploit versions, service reachability or contract economics.

### M17 — Lightweight file metadata and Explorer actions
Virtual files and folders now record creation and modification in game minutes. New worlds use world start for initial files; legacy files without recorded dates display Unknown rather than fabricated dates. Text edits, directory entry changes, copies, downloads, contract records, logs, new organizations and selected system maintenance update metadata. Moves/renames preserve content timestamps; copies and downloads create new local timestamps. `stat` and `ls -l` expose permitted metadata, and Explorer adds Properties, creation/modification sorting, New file, Copy and Rename alongside existing actions. GUI copies refuse existing destinations; terminal copy semantics remain unchanged. NPC application activity may save a bounded Activity journal.txt on the resident's existing Desktop, once per day, with matching fictional log ID and timestamp. No recreation of missing owner folders, no modification of contract documents, no disk quota, host filesystem or timestamp editing tool. Backup restoration preserves existing known dates. Upload and more detailed UI remain future work. No save version change.

### M17 — Document content is not an activity log
NPC application saves now create/update purpose-specific Work notes, Accounts checklist, Project notes or Personal plans, with fictional tasks and actual existing resident/organization references. Documents are ordinary content, not event histories; the system log records the save operation only, and the modification timestamp correlates it with that event. Identical content is not rewritten; existing user-edited or unrelated files are not overwritten. The previous Activity journal generator is discontinued; already-created legacy journals are left untouched to avoid losing save data. One changed document per device per game day remains the cap.
