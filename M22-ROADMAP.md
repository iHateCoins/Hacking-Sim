# M22 — Independent Software Ecosystem

Development on main. Owner decision: immediate software failure is intentional; loaded-memory simulation is out of scope. All services and releases are fictional, inert virtual data; no host networking, native code or external downloads.

| Package | Scope | Status |
|---|---|---|
| 22.01 | Functional software/library formats | Passed foundation regression 47683252752 |
| 22.02 | Dependency resolution | Passed foundation regression 47683252752 |
| 22.03 | Process lifecycle | Implemented: immediate dependency failures, start/stop, stopped packages; regression pending |
| 22.04 | Local and remote service administration | Partial: owned device maintenance; remote administration pending |
| 22.05 | Official online repositories | Implemented: hosted searchable GreyOS catalogue; regression pending |
| 22.06 | Historical version archives | Implemented: version selection and inert virtual archive downloads; regression pending |
| 22.07 | Package installation, removal and version management | Implemented for owned service packages; regression pending; broader apps pending |
| 22.08 | Functional configuration | Pending |
| 22.09 | Software failures/degraded operation | Partial: service availability and hosting response; broader effects pending |
| 22.10 | NPC diagnosis and repair | Pending |
| 22.11 | Recovery mechanisms | Pending |
| 22.12 | Business/living-world consequences | Pending |
| 22.13 | Distribution and publishing | Pending |
| 22.14 | Integration and regression | Pending |

Foundation regression 47683252752 and publishing 47683252814 passed. Package descriptors and required virtual library contents determine immediate service availability. Loading a save does not restore missing components.

Second block: packages.greyos.net uses the existing simulated hosting and search system. All six existing service types and eleven versions are available as canonical, non-executable .gpk archives in the player virtual Downloads folder. Software Center supports Versions, Downloads and Services. Downloads validate the selected release and refuse conflicting files. Install only on owned devices, while stopped; explicit start is separate, with existing security quarantine and forwarding rules preserved. Stopping leaves the package installed; stopped packages appear in inventory and may be removed explicitly or updated by existing owned maintenance. No automatic public exposure on installation. Archive transfer is synchronous with traffic accounting; timed transfers, wider application packages, configuration and NPC recovery remain pending. Save schema unchanged. Regression coverage includes archive validation, connectivity, persistence, lifecycle and update behavior.
