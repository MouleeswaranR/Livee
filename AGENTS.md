# DateE project instructions

These instructions apply to the desktop checkout at `C:\Users\ffmou\Desktop\plans\DateE-Desktop`. Read [the browser-first roadmap](PLAN.md) before changing code. It defines the iteration order, scope, dependencies, and completion checks. Start at Iteration 0 for an empty project. When resuming, inspect the code, local changes, and most recent verification record to identify the earliest unfinished iteration.

## Repository layout (web vs desktop)

- **Web version:** local path `C:\Users\ffmou\Desktop\plans\DateE`, GitHub branch `prepare-free-web-hosting` (`origin/prepare-free-web-hosting`). Keep this branch focused on the hosted web version (Full and Low graphics only; do not add Ultra graphics files or desktop-only helpers here — **exception: leaves/foliage in Full graphics always use the Ultra leaf sprig assets, textures, shader, and shadows via `web/HeroLeaves.tsx`, `web/PetShelterRealism.tsx`, and `web/public/models/vegetation/hero_*.{glb,json}` only**).
- **Desktop version:** local path `C:\Users\ffmou\Desktop\plans\DateE-Desktop`, GitHub branch `desktop-02` (`origin/desktop-02`). Keep the Electron desktop app, Ultra graphics modules, `desktop-assets/`, and desktop Blender sources there.

Verify which path and branch you are in before editing, staging, committing, or pushing. Run desktop application commands from `C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE`. Follow `DateE_Desktop_Map.md` for desktop graphics and keep desktop verification records in this checkout.

Before developing any Ultra graphics version here, check the web version's Full graphics implementation under `C:\Users\ffmou\Desktop\plans\DateE\work` first. If a Full graphics version already exists there,copy the full graphics into desktop, use that in desktop and  use it as the baseline in this desktop checkout and then build the Ultra graphics version on top of it separately (without adding Ultra files to the web checkout).

Whenever any Low or Full graphics feature, model, texture, layout, collision fix, or test is created or updated here in `DateE-Desktop`, also copy those non-Ultra changes into the web version at `C:\Users\ffmou\Desktop\plans\DateE\work\DateE` (branch `prepare-free-web-hosting`) in the same task — never copy Ultra graphics files, `desktop-assets/`, `desktop/`, or desktop-only imports/helpers (such as `desktopWalk.ts` or `Ultra*`) into the web checkout. Do not blindly overwrite files with web/desktop wrapper differences (e.g., `web/CityWalk.tsx`, `web/obstacles.ts`); port only the shared Low/Full logic, then rebuild and confirm `dist/` contains zero Ultra files:

```powershell
$src = 'C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE'
$dst = 'C:\Users\ffmou\Desktop\plans\DateE\work\DateE'
foreach ($rel in @('<relative-path-1>', '<relative-path-2>')) {
  Copy-Item -Force "$src\$rel" "$dst\$rel"
}
Set-Location $dst; npm.cmd run check; npm.cmd test; npm.cmd run build
Get-ChildItem -Recurse "$dst\dist" -Include *ultra*,*Ultra* -ErrorAction SilentlyContinue
```

Use Blender MCP or headless Blender Python (`bpy`)—or both together—by selecting whichever gives the better output for 3D models: use live Blender MCP (port 9876) for visual inspection, sculpted hero detailing, and iterative material/lighting refinement, and use `bpy` scripts for reproducible procedural builds, multi-tier LODs, optimization, and automated exports (if Blender MCP on port 9876 is unavailable, fall back to headless Blender CLI).

## Build one iteration at a time

1. Read the iteration’s checklist and its **Done when** statement. Translate every checklist item and completion criterion into observable behavior and a verification method. Record the intended checks in this checkout's `docs/iteration-status.md` when implementation starts.
2. Build the smallest working version that meets the entire iteration through the real browser, server, and database entry points where applicable. Reuse existing code and tests. Keep each change scoped to the current iteration, including any fixes needed to preserve features already shipped.
3. Run the tests that cover the changed behavior, then run the project’s lint, type checks, full available automated suite, and production build. Run the iteration’s browser, multiplayer, restart, device, and other manual checks where applicable. Exercise behavior through the packaged application when the iteration changes packaging or the PWA.
4. Fix failures and rerun the affected checks and the required suite. Compare the evidence against every checklist item and **Done when** statement. Update the status record with exact commands, outcomes, manual coverage, devices or browser profiles used, and any blockers.
5. Mark the iteration complete only after all acceptance criteria and required checks pass. Then continue to the next authorized iteration without waiting for routine approval. If a required check cannot run, record the exact reason, finish any independent work within the current iteration, and leave it open. Start a later iteration only once the current one passes or the user explicitly changes its scope.

For each iteration, keep a short checklist and one record of the result. Use **Pending**, **In progress**, **Blocked**, or **Complete**. Label checks as passed, failed, blocked, or not applicable. Explain why any check is not applicable. Treat a mocked, skipped, or unrun check according to what it actually verified. Reopen a previously completed iteration if a regression invalidates one of its acceptance criteria, and fix it before moving on.

## Choose tests by behavior

Add automated tests whenever new behavior needs durable coverage. Add a regression test for a bug when an existing test would have missed it. Reuse coverage that already proves the behavior. Use manual verification for visual quality, device-specific behavior, or interactions that automation cannot reliably assess.

| Area | Checks to use when the iteration touches it |
| --- | --- |
| Pure logic | Unit tests for matching rules and ties, determinism of scene seeds, time boundaries, lifecycle transitions, and other branches with meaningful outcomes |
| Server and storage | Integration tests against local Nakama and PostgreSQL for permissions, data validation, migrations, persistence across restart, retry and duplicate handling, and concurrent changes where applicable |
| Browser and multiplayer | End-to-end tests for the primary flow, cancellation and recovery. Use independent browser profiles for two participants and a third account to check private access. Check stale tabs and refresh or reconnect where state can change underneath them |
| Privacy and consent | Verify private fields, assets, and subscriptions stay inaccessible to unauthorized accounts. Cover decline, expired requests, blocks, exits, revocation, and separation where applicable. Check server enforcement through the same interfaces the app uses |
| 3D, PWA, and accessibility | Inspect keyboard and touch input, reduced motion, readable text and focus, low-data fallback, install and update behavior, offline caching, and reconnect on relevant devices. Record the hardware and browser when reporting performance or compatibility |
| Economy, timelines, and recovery | Use deterministic fixtures and a controllable clock. Verify one outcome per action, inventory and ownership consistency, refunds, backups and restore, and deadline or restart behavior where applicable |

Use isolated test accounts and disposable data. Run destructive tests only against verified test databases and paths. Keep fixtures deterministic and resettable so tests can run in any order. Use local fakes for providers that are unavailable to the local release. Verify real local service integration separately from those fakes. A convenient workaround in a test is acceptable only if the check still exercises the behavior it claims to prove.

## Preserve local operation and user safety

- Keep implementation, builds, test data, and backups in the connected workspace. Run the core app locally. Use loopback by default and enable private LAN testing explicitly when needed. Keep PostgreSQL and administrative access private. Document the Windows startup and test commands as they are added.
- Use synthetic accounts, messages, identities, and purchases in automated tests. Keep secrets, real private data, local database dumps, and generated credentials out of Git, fixtures, and logs. Use locally available assets with documented usage rights when needed.
- Make the server authoritative for account eligibility, discovery, room access, message delivery, consent, property, money, and family outcomes. Test permission changes against both new requests and active sessions. Keep matching virtual-location based and avatar conversations text-only.
- Check that dating and social modes remain inclusive and that messaging, matching, privacy, consent, and basic relationship experiences remain available to free accounts. The local economy uses virtual credits and simulated purchases.
- Treat Iterations 0–13 as the local release. Begin either optional expansion iteration only when the user authorizes it. Obtain explicit approval before public exposure, store publishing, external account connections, live payments, or other external actions that the user has not already authorized.

## Working agreement

- Inspect existing files and local changes before editing. Preserve the user’s work. Use migrations for persisted changes, and verify existing data and rollback or recovery when the change can affect them.
- Resolve routine implementation decisions within the roadmap and record meaningful assumptions. Clarify a scope change, a destructive operation, or an external action that requires authorization. Keep implementation moving whenever an authorized step can advance the current iteration.
- Report completed iterations, passed checks, and what remains unverified. State any significant deviations from the roadmap and the exact blocker when work cannot proceed. A feature counts as shipped only when it works through its normal entry point and meets its acceptance criteria.
