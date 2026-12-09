# M28 — First playtest correction batch

Owner authorized implementation of PT-001–007 December 9, 2026 following M27 acceptance. Broader M28 roadmap remains in ROADMAP.md; this is a targeted remediation block, not authorization for unrelated new features.

| ID | Implementation | Acceptance |
|---|---|---|
| PT-001 | Remove terminal input/window focus ring; preserve other desktop keyboard focus cues. | Visual playtest |
| PT-002 | Prevent ordinary native context menu within login and simulated OS; existing Explorer menus still dispatch normally. | Browser fixture and manual check |
| PT-003 | Fictional root credential is text input with autocomplete disabled, CSS masking where supported and password-manager opt-out hints. Browser/extension heuristics not fully controllable. | Browser fixture and manual check |
| PT-004 | Independent seeded identity stream: 15 base names × 65,536 suffixes, 40-bit displayed virtual address; keep previous outcome RNG sequence. Old saved exploit notes may reference earlier identifiers; standing alpha compatibility policy applies. | Determinism/variety fixture and playtest |
| PT-005 | Explorer transfer progress callback from the actual terminal workload; completion only on successful transfer, error state otherwise. Remote copy/paste and upload use same progress. | Browser fixture |
| PT-006 | Local CSS site-family themes, headers, panels, typography, cards and responsive styling. No external assets or new rendering dependencies. First presentation pass, subjective visual polish remains. | Browser theme fixture and playtest |
| PT-007 | ScanLAN $350 licensed through Accomplice and Software Center; Start launch/pin, separate current-session graph, explicit scan, scope invalidation, existing observed journal and saved-login connection path. Remove terminal command and free map scan button; retain ordinary arp/nmap and router observations. No real-world network activity. | Purchase, scoped scan, history and snapshot fixtures |

Final source revision 55c9cfe8c6ce6712db82a4019aab908939b68114; production workflow 48339250349 pending. Combined standard regression (including tests/m28-playtest.mjs, updated M25.3 fixture, browser and offline checks) at 1be0ff5188c0017056d6d6e6eb0a055c82117c9d, run 48339357131 in progress; endurance intentionally skipped for this correction batch. All seven implemented, not yet accepted. Verify exact native/browser and production outcomes before marking verified. Owner manual retest: terminal selection/right-click, credential prompts, transfers, varied site presentation, and purchased ScanLAN. Fresh profile recommended for expanded fictional exploit identities. Keep further playtest findings in the running M28 backlog. Broader balance, extended playtest, independent review and final beta endurance remain pending.

### Initial verification and replacement checkpoint
Initial combined regression 48339357131 failed two pre-existing ScanLAN fixtures, because one called the now-licensed scanner without an entitlement and one clicked the removed free Network Map button. The new M28 native integration fixture passed; browser checks for site identity, transfer progress/completion, purchase gate, ledger purchase, live scan and stale-session clearing passed before the outdated fixture failed. Broad native regression reported 26,997 checks passed, zero failed; overall run failed due to the older fixture. Corrected both fixtures without removing prior segmented-network, observed services, history or permissions assertions. Replacement standard regression 48339859529 at 6e7b3f34ce14a68c4546a01351a5dac18f9a69f1 in progress; production source unchanged. No acceptance claim until replacement and production verified.

### Acceptance
Owner confirmed; replacement 48339859529 native and browser passed at 6e7b3f34; production 48339250349 build and deploy passed at 55c9cfe8. All seven accepted at automated checkpoint; manual visual retest remains. M28.1 scope approved; see M28.1-ROADMAP.md.
