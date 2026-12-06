# M21 — Relationships & Digital Identity

Owner-approved principle: meaningful but optional relationship influence. No social progression requirements, mandatory allegiances, or player-owned businesses. Civilian identities and underground aliases stay separate unless connected by existing in-game evidence. Development directly on main.

| Package | Scope | Status |
|---|---|---|
| 21.01 | Persistent private relationship states | Passed regression 47672578306 |
| 21.02 | Formation, development and decay | Passed regression 47672578306 |
| 21.03 | Relationship-aware NPC communication | Implemented: relationship-weighted recipients, private SLM context, response tone; regression pending |
| 21.04 | Player-to-NPC relationships | Implemented: channel-specific impressions and real replies; regression pending |
| 21.05 | Individual reputation and trust | Implemented: bounded interaction history, familiarity, trust, reputation, modest reply preference; regression pending |
| 21.06 | Digital identities and pseudonyms | Implemented: separate mail, Consensus and Relay scopes, optional public display name; regression pending |
| 21.07 | Hacker alliances and rivalries | Implemented: bilateral alias cooperation/strain, trade preference, bounded protective affinity; regression pending |
| 21.08 | Relationship-driven decision-making | Implemented: neglected-contact utility, weighted recipients and alias trade; regression pending |
| 21.09 | Social consequences and optional opportunities | Pending |
| 21.10 | Integration, balance and regression | Pending |

First block: bounded directed resident records seeded from existing contact arrays; family ties protected; former workplace ties fade gradually; new workplace acquaintances form during daily social step. Contacts projected for compatibility. No public relationship scores or alias disclosure.

Second block: private impressions are indexed by resident and encountered identity channel (mail or Consensus); Relay continues to use alias-only state. Unsolicited contact increases familiarity only, successful reciprocal responses may increase trust and reputation. Rate limits prevent same-day repeated message/like/follow farming; player mail replies use deterministic daily selection, and public acknowledgements are limited to actual player comments and two per day. No model-generated relationship decisions or private facts in public prompts. Native writing chooses contacts based on existing ties and neglect, while private tone remains qualitative. Established alias cooperation affects trade and modestly reduces hostility; no negative relationship may increase hostility above baseline. Social needs modestly influence NPC contact decisions, never restrict other actions. No automatic account correlation, new faction gates, or mandatory interactions.

M21.7 final regression and publishing verified. First M21 block regression 47672578306 and publishing 47672578299 passed. M21.5 preserved; order M21 → M22 → M21.5 → M21.6 → M23–M28. Additive state; save version unchanged. Tuning and long-duration balance remain open.
