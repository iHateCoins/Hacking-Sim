# AGENTS.md — Bad Connection development guide

## Active handoff — M25 C underway

M24.6 closed; tested release `9e8ec68`, regression 47952177831 and production 47952177736 passed, owner live save/reload passed. Owner approved M25 on December 7, 2026. [M25-ROADMAP.md](M25-ROADMAP.md) is canonical: 32 packages in A–H; full regression after D and H. A.01–.04 initial foundations implemented; focused source fixture passed 17 assertions at 8cee365 (isolated execution of retrieved source, not native/browser CI). B coffee shop, garage, benefactor reserve and repayment implemented; fresh-profile fixture added, native execution pending; 34 isolated B/C assertions and 18 A assertions passed. C initial seeded property market and leases implemented; continue C constraints/checks then D; D recovery must handle zero-money/arrears cases and permanent loss. Income curve and full lifecycle integration remain open through G/H. Continue coherent blocks without intermediate approval. Verify head, record exact test status and next package. No legacy migration priority, no whole-world rewrite, all actions virtual. Preserve hidden philanthropy mechanic in developer documentation only. Historical instructions below do not supersede active scope.

## Current handoff — December 7, 2026 (historical)

M24.5 is underway. A verified by focused run 47906194159; B compact incremental persistence at 57ad8ed; C ownership/scheduling at 341499a; D shared evaluator and additional real-world simulation case varieties at e48ea49; E interface polish in this commit. B–E runtime verification pending. F integration adds fresh-profile LinkLab and full-world snapshot fixture, repeated IndexedDB save and backup import coverage. Final regression requested; verify exact release SHA and results before independent comparative review. Formal performance/economy benchmarking is delegated to the consulting team. No M25 until acceptance and scope review. See M24.5-ROADMAP.md for canonical packages and constraints.
- A reliability: isolate dev mode, pause hidden/suspended clock and trace, guard duplicate mixin names, seed authoritative decisions.
- B persistence: baseline measurements, stock templates/deltas and bounded logs, incremental atomic storage/index and nonblocking saves. Fresh profiles and current-schema backups/recovery are required; legacy migrations are not. Desktop day-365 target: no autosave-related long task >50 ms, including transfer.
- C narrow jobs/finance state APIs and reusable due-time scheduling; no god-object rewrite.
- D investigation depth: real alternative explanations, contextual evidence and independent discovery, shared Mail/board outcomes; no fabricated crimes or hidden-answer leakage. Mail primary, Notebook optional, 60–120 game minute responses/next business opening, fully client-funded M24 settlements.
- E thin onboarding, cheap polish and docs cleanup; F end-to-end fresh-profile playthroughs, three 365-day seeds, measurable economy/storage/tick checks, full regression/publication.
- Full regression at F.19 only; inexpensive focused checks as useful. Stop for material scope change, unresolved regression or actual execution boundary. No M25 development until M24.5 acceptance and M25 scope review. Measure economy now; decide income/cost curve at M25 start. Broader tutorial/LLM consolidation deferred.
- Permanent design principles: intuitiveness before cleverness, depth before breadth, function before fluff, satire without sacrificing immersion. Organizational tools optional. All actions remain virtual; local model voice only.

**Owner direction — independent comparative review:** Defer formal performance/economy benchmarks and long-run measurement campaigns to the consulting team's repeat review using its original methodology. Retain diagnostic instrumentation and performance objectives. No mandatory B.08 midpoint full regression; continue C–E and functional end-to-end integration in F, using inexpensive focused checks where useful. Run full regression at F.19 before submitting M24.5 for independent review. Review comparative findings before additional remediation or M25 acceptance. This supersedes conflicting earlier checkpoint instructions.

**Standing owner policy — early alpha (December 7, 2026):** Do not prioritize backward save compatibility, build legacy migrations, or maintain parallel persistence formats for old profiles. Fresh profiles must work, current-schema saves must round-trip correctly, and existing records should not be intentionally erased. A local clone is not required; work directly on main with coherent commits, source checks and GitHub Actions. Do not stop solely for an unverified intermediate package, old-save incompatibility or lack of local checkout. This policy supersedes conflicting historical instructions until the owner explicitly revises it.

Historical handoffs preserve prior decisions and evidence; the active M25 approved handoff supersedes stale milestone status and conflicting historical next steps. Existing applicable architecture, invariants and workflow constraints still apply. Documentation consolidation itself is package E.16.


## Historical decisions

See [AGENTS-HISTORY.md](AGENTS-HISTORY.md) for the preserved historical handoffs. Current milestone and standing owner policy take precedence.
