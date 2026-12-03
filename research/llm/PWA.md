# Offline PWA research — P1
Experimental branch research/llm only. Game shell is separate from the optional AI lab.
 
## Current implementation
- Scope-relative manifest, icons, standalone display and versioned service-worker cache.
- All existing JS/CSS/assets plus the entry and build metadata are precached as one release. Google Fonts removed; existing system monospace fallback used. No remote inference, model weights or runtime included in P1.
- Initial online launch must finish caching, then close/reopen or reload from login. "Offline game ready" means the controlling worker found every required entry, not that the browser will retain it forever.
- No skipWaiting/clients.claim: update activates only after all clients using previous release close. A failed install keeps the old release. Only own scope-specific shell caches are removed. Save database untouched.
- Storage persistence is a user-initiated request, not a guarantee. Existing saves remain origin-specific; use a separate HTTPS origin for branch testing, never replace the main game deployment. Browser and installed iOS app storage may be distinct. Save export/import is P2; do not migrate valuable worlds yet.
 
## Try it
Checkout research/llm, run python -m http.server 8000, open http://localhost:8000/ on that computer. For an iPhone use a separate HTTPS deployment; HTTP over LAN IP is not a secure context. In Safari use Share > Add to Home Screen (open as web app if offered). Open installed icon online, wait for caching, close/reopen, check ready, request persistent storage. Create disposable profile, save/log out, disable Wi-Fi and cellular (airplane mode), close/reopen, load profile, advance clock, save/log out, close/reopen again. Verify terminal, virtual browser, desktop, NPC activity and saved state. No external connection should be necessary. Re-enable network and test update with second release; confirm old open client continues, next relaunch uses new release.
 
## Release discipline
Every shell change requires a unique RELEASE value in sw.js, and FILES must include every new runtime asset; run node tests/pwa.mjs. Never reuse a release ID, even after a failed deployment. Publish complete release atomically. Existing active cache must remain until replacement installs and activates. If cache is partially evicted, known resource requests fail closed rather than mixing revisions; recovery requires a fresh complete release or reinstall (backup saves first). Do not clear site data to update.
 
## Next packages
P2: safe export/import, separate-origin HTTPS test deployment, offline browser and iPhone verification.
P3: pin and vendor licensed model/runtime artifacts, explicit optional model pack install with integrity checks and quota/error handling, local-only loader. No CDN or Hugging Face at runtime.
P4: measure inference, memory, thermal/battery impact on actual iPhone; compare model quality. P5: shared NPC context/queue and text-only pilot, deterministic fallback. Desktop packaging later if justified.
 
P1 is an implementation experiment, not a claim that offline use on iOS or AI is verified. Model lab continues to use external asset hosts; it is intentionally not in the offline shell cache.
