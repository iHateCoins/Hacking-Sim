# M25 — Property & Infrastructure: design review handoff

Status: **proposed; not yet authorized for implementation**. M24.6 closed December 7, 2026; tested production release `9e8ec6800b84cbb410def6fd7190cae26580faaa`. Native/browser regression [47952177831](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47952177831), production [47952177736](https://github.com/iHateCoins/Hacking-Sim/actions/runs/47952177736), and owner live save/reload check passed. Owner enjoyed approximately one hour of playtesting. No M24.7. Historical acceptance limitations are recorded in M24.6-ROADMAP.md.

## First discussion — before any coding

1. Verify current main and read existing implementation of housing, income/rewards, recurring costs, hardware, compute capacity, private networks, ledger and persistence. Distinguish implemented functionality from proposed scope.
2. Review income and expense progression first. Agree what resources should buy and how the player progresses from street/laptop to rented studio, larger property, multi-device and dedicated infrastructure. Avoid arbitrary upkeep or forced grind; costs should correspond to meaningful capabilities. No automatic beginner reward nerf or broad economy change without owner agreement.
3. Present a consolidated, coherent M25 package plan for owner approval. Reuse existing computing, hardware, defense and wired internet systems. Property ownership and expanded capacity need explicit design review. Player-owned businesses remain outside approved scope.

## Proposed work and inherited deferrals

- Housing market and property ownership, equipment capacity, multiple computers and racks, private networks, connection tiers, power/maintenance and infrastructure balancing (existing M25.01–.10, to be consolidated after review).
- M25.11 long-term economic progression: review early income versus meaningful costs at kickoff; address wider net external inflow and money-supply behavior here. Do not assume a predetermined target curve.
- Dirty-section tracking and cross-section storage efficiency: integrate with new property/finance ownership where practical; avoid whole-world architecture rewrite. Wider due-time scheduling and narrow state ownership where useful. Preserve current-schema durable and offline saves, fallback and reload checks.
- Add genuine fresh-profile contract and independent investigation playthroughs; retain existing suite. Multi-seed long-duration checks remain open; choose representative tests and agreed bands, not arbitrary targets. Include performance diagnostics and report actual comparable measurements where feasible. The M24.5 50 ms desktop save target remains aspirational for now, not a release blocker by itself. M24.6 hourly tick and natural shortfall supply were not rebenchmarked.
- M26: deeper competing explanations, alternate evidence routes, legacy escrow subsidy, defense and adversaries. M27: remaining branding, welcome-mail text, live Sent refresh, comprehensive UX/mentor/local-writing/manifest and documentation polish. M28: beta validation including physical mobile/thermal and long-duration integration.

## Execution expectations after approval

Work directly on main using coherent commits and verified current source. Do not ask the owner to approve each small package, stop for source inspection alone, or label a discretionary stop as a technical limit. Use inexpensive syntax/targeted checks as useful, and full regression at large agreed checkpoints/final integration, not every small edit. If a check exposes a blocker, diagnose and correct it before proceeding; pause for material design decisions, unresolved failures or actual execution limits. Record exact commit and observed workflow results. Preserve old records without prioritizing legacy migration, and prioritize fresh/current-schema correctness. Keep progress moving; do not let perfection impede development. All simulation actions remain fictional and virtual; local model is NPC voice, not decision-maker.
