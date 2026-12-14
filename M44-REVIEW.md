# Bad Connection | M44 alpha review

**Release decision pending.** Keep the alpha feature set frozen during hands-on review. Fix data loss, blocked progression, confusing interactions, balance and reliability issues. Keep the PC architecture decision separate from closed beta approval.

## Hands-on pass

Start a fresh profile on [the live build](https://ihatecoins.github.io/Hacking-Sim/). Leave optional writing off and use ordinary speed. Record the build, seed, device, browser, elapsed time, the first confusing screen and any workaround. Use only disposable profiles for loss or recovery tests.

| Session | Try | Record |
|---|---|---|
| First 15 minutes | Start with no walkthrough. Find a place to connect and complete paid work. Stop the timer when money arrives. | Time to first payment and the next interesting choice. Where did you look for work? |
| Second fresh start | Try the other opening, civilian or underground. Avoid coaching a new player through it. | Did both starts lead to meaningful paid work in 10–15 minutes? Could you decline a lead and keep going? |
| Desktop | Switch between Terminal, Files, Mail and the browser. Compare two employers, follow a record, return with Back, reopen a closed tab and resume after quitting. | Lost focus, unexpected shortcuts, stale records, broken history, immersion breaks or unexplained changes. |
| Touch and larger text | On a physical phone, use portrait and landscape, type with the software keyboard, resize text, switch apps and return. Compare Loans and edit a file. | Clipped controls, accidental submission, obscured input, scrolling and readability. |
| Longer session | Use the phone for at least 30 minutes. Repeat a comparable session with optional writing on if available. | Heat, battery drain, pauses, input delay and reloads. Record when changes begin. |
| Offline and update | Export a backup. Once offline-ready, reopen without network, change a file and save. Reconnect, install an available update and reopen. Import the backup separately. | Original and imported profiles stay distinct. Check balances, deadlines, known records, file changes and permissions. |
| Financial recovery | When practical, compare both loan terms and follow a bill through midnight. Use a separate copy before deliberately missing a payment. | Is the deadline clear? Can you recover or choose to sell without guessing what the bank will debit? |

For a defect, capture the shortest reproduction, expected and actual outcome, frequency and whether reloading helped. Keep personal credentials and private saves out of shared reports.

## Decision after M44

Review actual desktop and phone sessions first. Keep M45 closed until the owner decides. No desktop runtime has been selected. Compare these approaches on the same playable slice before a permanent fork or rewrite.

- Existing browser and installed PWA as the baseline. Include Electron, Tauri, NW.js, a minimal WebView2 host and other maintained web shells.
- Desktop UI frameworks with embedded or separate JavaScript simulation, including .NET and Qt. Assess hybrid options as well as native rewrites.
- Game engines including Godot, Unity, Unreal, GameMaker, Construct, Defold and other maintained candidates. Include code-first frameworks such as MonoGame, FNA, Bevy and SDL. Screen the broader field for OS-style interfaces, text editing, accessibility, engine licensing, packaging and supported platforms before selecting prototypes.

Compare Windows install size, cold launch, idle and active memory, input latency, keyboard and display scaling, simulation throughput, local AI options, offline operation, save portability, update and rollback, distribution costs, maintenance and the effort to preserve the browser edition. Use identical seeds, saves and scenarios. Keep the in-game filesystem, Method and Terminal isolated from host resources. Check current licensing and distribution terms at evaluation time.

## Automated evidence

- The standard runner exercises independent openings, terminal and GUI outcomes, dispatch continuity, reusable Method programs, employer contacts, staff, software distribution, the simulated contract board and mortgage recovery. The browser checks include actual IndexedDB export/import, narrow loan comparison and 21px statement text at 390px. Headless checks cannot establish comfort on a physical device.
- `node scripts/check-deskbrief.mjs` built and installed a docket utility and preserved its digest across reload. `node scripts/work-history.mjs` checked 21 economic days across five seeds, including a reload on day ten. The profiles showed 14–28 employer moves per seed. Optional model writing was off.
- `node scripts/civilian-pacing.mjs --contacts pi north trade` followed two alternative introductions per seed. All six paid at minute 66 in separate histories. Two ratings briefs paid $42 each and four team comparisons paid $34 each. Only the two ratings briefs led to monitoring invitations. These payments cannot be added together in one profile.
- For an upgrade check, extract `git archive 83f9289 js local-writing` into an empty temporary directory, then run `node scripts/check-alpha-upgrade.mjs /path/to/directory`. With pi, north and trade, prior-build backup data preserved the open filing, private document and permissions, credit registry version, original loan term, deadline and remaining $584 arrears. A separate browser test recovered a partially paid 600-day loan after importing it as another profile.
- The PWA suite checks cache replacement, scope, missing assets and failed installation. Real Chromium runs check offline startup, saving, editor, terminal, Studio and settings. A live installed-app update on a phone still needs observation.

## Rollback

The prior production game revision is `2cfe11f`, with additional pacing notes at `83f9289`. Keep exported backups before switching builds. If the candidate must be withdrawn, prepare a forward revert of the game changes on main, verify regression and deployment, and confirm the application reports the intended build before resuming testing. Reverse migration of newer profiles has not been certified.
