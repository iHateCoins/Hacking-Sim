# Connected simulation extension guide (M25.4)

All identifiers, records, networks and operations in this document are fictional game state. The world is authoritative; local writing models supply voice, never facts.

## Ownership and boundaries

- Society owns residents, household membership, organizational staffing, wages and education attendance/assessment. Existing finance owns balances, accounts, loans and transactions. Do not create a second ledger.
- `world-events.js` resolves typed identities and allocates stable EV IDs. Public news and the bounded private fact history remain separate. Emit a fact after an actual domain transition, not from a read request or generated story.
- `organizations.js` provides department/role and device/collection definitions for existing organization kinds. Resolve live membership from actual employer and employee IDs. The device generator consumes the same definition. Existing flat networks are valid.
- `institution-records.js` owns the record versioning and schema validation boundary. An on-server file is the editable claim, metadata retains a stable record identity, source snapshot and 12 prior versions. Copy/download creates ordinary text, not a new authority. Authoritative edits use the shared virtual file boundary (terminal, Explorer, programs), not direct filesystem mutation. Root is the current record policy. Direct system publication requires a new domain event revision. Record claims never mutate underlying truth.
- Closure archives at most 256 records across closed organizations. Historical archives are internal and do not resurrect offline networks. The latest 1024 private facts and 400 narrative events are bounded independently; persisted source snapshots outlive event eviction.
- `network-segments.js` is the shared virtual reachability rule. Define `net.segments = [{id,members:[lan]}]` and `net.routes = [{from,to,user?}]`. Preserve stable device addresses, validate segment membership in new domain configuration, and only expose public forwards deliberately. The current pilot is the credit registry with an explicit directional intake-to-records route. Root router access sees connected segments; routes are direct gateway policies, not an arbitrary multi-hop router simulation. No public or map projection may enumerate hidden devices.
- The registry's existing protected server hosts the civic pilot and the legacy-compatible credit member record. Civic cases are generated from actual retained NPC incident observations, actual administrator responses, and delayed closure. Anonymous evidence cannot establish a civilian identity or a conviction. At most 128 cases, preferentially retire closed cases; no outstanding case is displaced. The internal explicit correction operation uses retained evidence and does not periodically overwrite edits. A separate police department, named NPC adjudication, and a player-facing dispute UI are not introduced in M25.4.
- Credit continues to read its original member file and finance ledger. Opening/adopting a valid member record, real payment/review changes and mortgage decisions have private provenance; approval/denial retains the score and record version used. Resident-score database remains a derived financial projection, not an independent ledger.

## Adding a new institution

1. Define the organization kind, weighted roles and departments in the existing definition tables. Reuse existing staff identity and account allocation, and register any record-server requirement in the template.
2. Define the collection ID/path, schema and source-to-claim conversion in the shared record module. Supply a narrowly scoped domain-owned fact with stable subject ID and monotonic revision; validate authority and scope. Do not bypass shared file access, invent prior history or attach private source data to public projections.
3. Add domain behavior that produces the actual event, plus a future consumer that reads the current record when appropriate. For example, school assessment truth remains unchanged when the academic record is edited; hiring records the version of the claim used.
4. Add a focused fixture for permissions, malformed/forged record denial, source provenance, duplicate prevention, save roundtrip, correction and future consequences. Add an explicit segment fixture if routing changes. Add any new module to the offline service-worker manifest.

## Regression levels

- Focused: run the relevant `node tests/<suite>.mjs` files while implementing a coherent block.
- Standard: `REGRESSION_MODE=standard bash tests/run.sh` plus the normal browser/PWA job. All focused native suites run; the legacy simulation sweep uses two seeds at ten days each, and skips three full-duration scenarios reserved for endurance. The spend stress scenario uses three days instead of ten.
- Endurance: `bash tests/run.sh` still defaults to the complete original local coverage. On GitHub, manual dispatch defaults to endurance, or include `[endurance]` in a milestone checkpoint commit message. Six independent jobs run the unchanged full-duration scenario suite and all five 120-day seeded worlds. Standard and browser jobs also run. No failed shard may be ignored; concurrency depends on runner availability. Require this at milestone completion and major release, not each routine checkpoint. Measure real elapsed time before revising targets.

No production publication is considered verified until the relevant workflow succeeds. Do not claim a current schema or offline runtime verified from source-only checks.

## M26 defensive extension boundaries

- Rival objectives and their bounded history are private actor state; observed incident projections omit identity and unobserved activity. Preserve cooldowns and active-play timers.
- Per-device response policies use existing monitoring and containment. Local backups contain player-owned home files only; snapshots are bounded, separate from cloud recovery, and clear on liquidation. No rollback of ledger, hardware, credentials or world truth. Scheduled backup creation uses the existing program permission boundary; restore requires explicit action.
- Incident-backed maintenance extends authorized audit contracts: retained incident and administrator evidence, eligible live service, organization-funded escrow, fresh post-acceptance observation and a real virtual package update. Pin the incident while assigned; reuse cancellation/refund and settlement paths. No fabricated attribution or duplicate payment.

M26 development complete, verified December 8, 2026 at `175793bf39bb16e8f18b34a70c068592cad5fd1c`. Final regression 48175889179: all eight jobs passed (39 native suites, browser, full-duration scenarios and five 120-day seeded worlds). A–D complete; E regression complete, production publication pending separate verification. Retain existing six rivals, cooldowns, bounded local backup and fully funded incident-follow-up contracts. Manual balance and physical-device usability remain future validation, not regression claims. M27 Tutorial, UX & Polish is next; await owner scope/direction before feature implementation.
