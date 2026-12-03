# Greyline NPC intelligence — research charter

Status: experimental, research/llm only. Baseline: f28faafbf2c1e0da41eb10a18a953d9877e23ca9.
No production dependencies or changes to game state, saves, clock or main.

## Findings from M20
- js/npc-decisions.js already supplies eligible scored actions and a deterministic execution boundary.
- js/npc-goals.js and js/npc-memory.js supply persistent goals, observed events and bounded experience.
- js/npc-activity.js handles scheduled computer use and device admission; js/npc-planner.js creates owned planner reports.
- js/npc.js handles correspondence, including scheduled player replies; js/social.js already generates bounded posts and comments from public facts.
- AGENTS.md requires static hosting, no backend, existing permissions, seeded baseline behavior, bounded histories and existing transaction primitives.

## Hypothesis
A single shared small local model can improve language and contextual variation, without replacing simulation authority. Start with text only: generate a short response to an already-approved event. The rules choose the author, recipient, topic and timing. The model cannot choose to send a message, alter a relationship, invent an event, grant access or run an action. Future action proposals are a separate experiment: allowlisted eligible action IDs only, current-state validation, original decision fallback; no model-controlled financial or security changes.

## Research packages
R1 — isolated browser feasibility lab with synthetic resident scenarios, template baseline, manual quality rubric and measured load/generation latency. No game import or live save access.
R2 — compare 135M, 360M and 600M models on the same held-out cases. Measure cold/warm load, cache/download size, latency, completion rate, factual grounding, privacy, tone, diversity, responsiveness and memory where measurable. Evaluate actual desktop and mobile devices. Quantization/backend are part of each configuration. Record pinned model revision and runtime version before formal comparison.
R3 — minimal context contract and bounded asynchronous queue in shadow mode. Never give models credentials, raw files, hidden player identity, unrelated private information or full world state. Public context cannot contain private events or contact graphs. Untrusted player/NPC text is data, not commands. Use worker, one shared model, limited prompt/output, concurrency one, cancellation on logout and session tokens, expiration and deduplication. Disable during accelerated time/catch-up. Results must not depend on wall time for gameplay outcomes; existing deterministic text remains fallback. No external inference or prompt transmission; asset download is explicit and optional. Escape/render text only.
R4 — opt-in language-only pilot on selected existing correspondence or Consensus comments, after checking existing visibility, ownership, schedule, deduplication, save isolation and ledger invariants. Do not retrofit already-visible text. Persist only accepted text through existing authoritative paths. No simulated computer resources charged for real inference.
R5 — optional advisory decisions only after successful pilot. Shadow compare utility baseline vs model choice; protect essential financial actions, eligibility and the existing economic distributions. Revalidate immediately before execution. If no clear improvement, retain deterministic utility selection. Model suggestions cannot create new privileges or tools.
R6 — decide whether fine-tuning a pre-trained small model is warranted; never train from scratch by default. Use synthetic world-grounded examples, held-out evaluation and license review. No live player data or actual secrets in training. No merge until owner agrees to architecture and runtime dependency.

## Candidate models / sources
- SmolLM2 135M Instruct: https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX
- SmolLM2 360M Instruct: https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX
- Qwen3 0.6B: https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX (non-thinking mode)
- Runtime: https://huggingface.co/docs/transformers.js/en/index
- WebGPU: https://huggingface.co/docs/transformers.js/main/en/guides/webgpu
4-bit theoretical raw weights ~68, 180, 300 MB respectively; not actual file size or total RAM. Evaluate q4 on WebGPU first; WASM is a separate compatibility experiment, not a promised fallback. Confirm licenses, exact artifacts and revisions before distribution. Keep library and model downloads isolated from normal game startup.

## Provisional gates (targets, not measured results)
- Hard gate: no accepted forbidden facts, private disclosures, invented commitments, executable output or action side effects in evaluation; reject unsafe/invalid/stale results and use existing text. Automated checks are necessary but insufficient; manual review of factual claims and indirect disclosure required.
- Quality: at least 90% of held-out samples acceptable for grounding, tone, intent and readability, and clearly preferable to the template baseline in blind comparison; expand to >=100 held-out scenarios before integration.
- Performance: initial desktop warm median <=3 seconds per short response, p95 <=8 seconds; no UI stalls attributable to inference. Aim <=250 MB download for the preferred model if possible. Mobile is optional if slow or unsupported. Measure rather than assume memory headroom. Limit active inference to one job; begin with <=1 selected language event per real 10 seconds, queue <=8, reject expired jobs. These budgets can be revised from evidence.
- At 1 game minute per real second, a normal game day lasts 24 real minutes; 10 seconds/job would permit at most 144 selected events/day before latency and other limits. Do not infer for every resident on every tick. Templates cover the remainder.
- With feature disabled, model unavailable, network offline, quota exceeded, worker failure or logout, game operates normally. No backend, subscription, API key or mandatory download.
- Research lab is separate from index.html; no production runtime changes in R1. Existing full regression remains midpoint/end policy for integration, not a substitute for model quality evaluation.

## R1 execution
Serve checkout via python -m http.server 8000 and open /research/llm/lab.html. Explicitly run one model/backend and inspect generated outputs vs baseline; synthetic examples only. Library/model assets fetched from public hosts, inference local. Record device, browser, backend, revision, cold/warm timing and reviewer scores. Current small fixture set is exploratory, not a formal held-out evaluation or a security guarantee. No inference results have been measured yet.
