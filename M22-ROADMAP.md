# M22 — Independent Software Ecosystem

Development on main. Owner decision: immediate software failure is intentional; loaded-memory simulation is out of scope. All services and releases are fictional, inert virtual data; no host networking, native code or external downloads.

| Package | Scope | Status |
|---|---|---|
| 22.01 | Functional software/library formats | Passed foundation regression 47683252752 |
| 22.02 | Dependency resolution | Passed foundation regression 47683252752 |
| 22.03 | Process lifecycle | Passed regression 47686461978 |
| 22.04 | Local and remote service administration | Partial: owned device maintenance; remote administration pending |
| 22.05 | Official online repositories | Passed regression 47686461978 |
| 22.06 | Historical version archives | Passed regression 47686461978 |
| 22.07 | Package installation, removal and version management | Passed regression for owned service packages; broader apps pending |
| 22.08 | Functional configuration | Implemented: ready/maintenance settings and owned-device configuration; regression pending |
| 22.09 | Software failures/degraded operation | Implemented for service packages: immediate dependency/settings failures and hosting response; regression pending; wider application dependencies pending |
| 22.10 | NPC diagnosis and repair | Implemented for organization servers: persistent diagnosis and later scheduled repair; regression pending |
| 22.11 | Recovery mechanisms | Partial: owned explicit repair and NPC local maintenance visit; remote and other devices pending |
| 22.12 | Business/living-world consequences | Initial bounded external revenue effect on non-bank managed website outages; regression pending |
| 22.13 | Distribution and publishing | Pending |
| 22.14 | Integration and regression | Pending |

Foundation regression 47683252752 and publishing 47683252814 passed. Package descriptors and required virtual library contents determine immediate service availability. Loading a save does not restore missing components.

Second block: packages.greyos.net uses the existing simulated hosting and search system. All six existing service types and eleven versions are available as canonical, non-executable .gpk archives in the player virtual Downloads folder. Software Center supports Versions, Downloads and Services. Downloads validate the selected release and refuse conflicting files. Install only on owned devices, while stopped; explicit start is separate, with existing security quarantine and forwarding rules preserved. Stopping leaves the package installed; stopped packages appear in inventory and may be removed explicitly or updated by existing owned maintenance. No automatic public exposure on installation. Archive transfer is synchronous with traffic accounting; timed transfers, wider application packages, configuration and NPC recovery remain pending. Save schema unchanged. Regression coverage includes archive validation, connectivity, persistence, lifecycle and update behavior.

Third block: repository regression 47686461978 and publication 47686462052 passed. Virtual settings files use a strict ready/maintenance model. Migration adds default settings once, not on every load. Explicit maintenance preserves valid settings during package updates. Existing administrator updates now synchronize the library and package descriptor atomically. Organization administrators diagnose damaged services during an actual work session, then perform at most one delayed local maintenance visit on a later workday, subject to existing incident and contract constraints. The visit is an abstract event, not a simulated physical movement path or remote session. It does not restore forwarding rules, power or intentionally stopped services. Non-bank organizations with unavailable managed websites earn 95% of normal external revenue while unavailable at daily settlement; consumer spending, payroll, and banking are unchanged. This is an initial balance assumption, not a full uptime model. General remote maintenance, application packages, platform/home recovery, software distribution and final regression remain open. No schema version increment.
