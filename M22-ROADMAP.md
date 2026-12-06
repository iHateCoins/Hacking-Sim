# M22 — Independent Software Ecosystem

Development on main, after M21 final regression and publishing succeeded. The entire model is fictional and sandboxed; no real hosts, native code, or external networking. Preserve existing save data and gameplay progression.

| Package | Scope | Status |
|---|---|---|
| 22.01 | Functional software/library formats | Service descriptors and existing virtual library contents connected; regression pending |
| 22.02 | Dependency resolution | Service health and read-only checks integrated; regression pending |
| 22.03 | Process loading and lifecycle | Partial: runtime availability and NPC process rows; loaded-memory state and restart semantics pending |
| 22.04 | Local and remote service administration | Partial: owned service UI, start/stop/repair, authorized patch consistency; remote administration pending |
| 22.05 | Official online repositories | Pending |
| 22.06 | Historical version archives | Partial: read-only release catalogue in Software Center; actual packages/archive downloads pending |
| 22.07 | Package installation, removal and version management | Partial: owned service installation and authorized repair/update; general package manager pending |
| 22.08 | Functional configuration | Pending |
| 22.09 | Software failures/degraded operation | Partial: service availability and hosting response; broader effects pending |
| 22.10 | NPC diagnosis and repair | Pending |
| 22.11 | Recovery mechanisms | Pending |
| 22.12 | Business/living-world consequences | Pending |
| 22.13 | Distribution and publishing | Pending |
| 22.14 | Integration and regression | Pending |

First foundation: declarative GreyOS service package files link the installed-service registry to its existing versioned virtual component. Service checks are bounded, read-only and use the virtual filesystem, not host resources. Existing files and original missing libraries are preserved during one-time migration; loading again does not heal a damaged package. New service installation and explicit authorized repair synchronize components and descriptors. Power, routing and public forwarding remain independently enforced. Software Center displays owned services and a historical version catalogue. No arbitrary code execution, new privileges, real-world instructions or external network operations. Service failure is presently immediate in the simulation; process memory/lifecycle fidelity, remote maintenance, general application packages and NPC recovery need later blocks. Save version unchanged. Native test and offline cache entry added.
