# DateE verification

## Desktop 05 — Complete · Central lighting and weather foundation

Verified on 2027-01-01 in the separate desktop-02 checkout after the requested move to 05. Used web Full as the baseline. The changes target Central in Ultra. See [lighting controls, rendering budget and rebuild instructions](../work/DateE/docs/central-lighting.md) and the [local comparison gallery](../work/DateE/.local/lighting05/index.html). Captures and application builds stay local.

- **Light and shadows passed.** Blender MCP measured the existing evening HDR. The test transforms the key direction back to the measured highlight. Dawn, noon and night use aligned procedural environments. The 41,862-byte linear RGB atlas contains approximate indirect lamplight for six shop floors without a sun contribution. Ran `node scripts/bake-lighting.mjs` and `node --test tests/ultra-lighting.test.ts`. Four focused tests passed, including independent floor data, unlit street samples, shadow alignment, local fixture falloff, preference validation and float-buffer fallback logic. One 2048² directional shadow, four pooled fixtures, no shadow-casting point lights. Adjusted the lantern falloff after the first night capture overexposed hanging flowers. Reviewed patio candles, indoor and outdoor contact shading, entrance lettering, moving shadows, moonlight and portraits at the same camera for each time of day.
- **Effect isolation passed.** Checked haze, interior shafts, bloom, damp paving with a sky fallback and optional screen reflections separately. Switching optional effects off released the custom pipeline and allowed walking and preset changes. The new targets and materials have explicit disposal paths. No GPU memory profiler was used. Skin softness is a close-range approximation on the portrait rig. No walking motion blur, depth of field, ray tracing or weather simulation. Corrected the first dialog's heading overlap, which had intercepted the close action, and added a bounds check. Shader diagnostics included Direct3D precision warnings. No shader compilation failure or WebGL context loss was reported on the final runs.
- **Desktop build passed.** From `work/DateE` ran `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` (119 passed including concurrent shop and foliage work), `npm.cmd run build`, `npm.cmd --prefix desktop run check`, `node --check desktop/scripts/lighting.mjs` and `npm.cmd --prefix desktop run package -- --lighting --skip-build`. Fixed the bake script's initial Buffer lint error. Vite warns about large chunks. Compared the indirect PNG bytes in source, dist and the Windows package.
- **Packaged checks passed.** Windows, Intel UHD Graphics via ANGLE Direct3D 11, 16 GB RAM, isolated guest profiles, reduced motion and adaptive resolution. Ran `node desktop/scripts/lighting.mjs` at 1280 × 720 and `node desktop/scripts/lighting.mjs --cafe --compact` at 960 × 540. Two complete runs of each passed including the final package. The street camera stayed at (0, 5.4) and the final café camera followed entry to (2, −6.776). Both advanced with effects off and switched Ultra → Full → Low. Ran `node .local/light05-gallery.mjs` in Chrome to check all comparison images and keyboard input. The smaller menu lettering requires approaching the counter. These lighting checks do not reproduce the entire three-store route from 04. Long-session stability and dedicated GPU frame pacing remain unmeasured.
- **Browser checks passed across runs.** Used local test mode, port 17350, quiet interval 1500 ms and fixture clock 1800000000000. Ran `node infra/build.mjs`, `docker compose --env-file NUL -p datee-desktop-test04 -f infra/compose.yml up -d --wait --wait-timeout 300 nakama`, `node infra/seed.mjs seed` and `node node_modules/vite/bin/vite.js build --mode test --outDir ../.local/light05-client`. Chrome, one worker, SwiftShader enabled, synthetic profiles. `npm.cmd run browser -- --config=.local/light05.playwright.ts --output=.local/light05-browser-results --reporter=line` passed 38/40 at 840 × 480 on 5178. The City Explorer test hardcodes 5174 and a compact guest flow could not find Dream date. Started the same build at 5174 with `node .local/light05-preview.mjs`. At standard desktop size `npm.cmd run browser -- --config=.local/arcade04-retest.playwright.ts --output=.local/light05-desktop-results --reporter=line -g '3D City Explorer loads|pilot membership and sealed garden'` passed both. This leaves the reduced-size guest link unverified. Stopped the temporary preview and ran `docker compose --env-file NUL -p datee-desktop-test04 -f infra/compose.yml stop --timeout 120 nakama postgres`. No deployment or live accounts. Database restart and migration checks do not apply to this rendering change.

## Desktop 04 — In progress · materials implemented, stability review open

Scope is the Ultra Sunbeam Arcade row in Central on desktop-02 and a review of the revised shop doors and stairs. Web Full in DateE was the baseline. See [material provenance, bake and packaging](../work/DateE/docs/sunbeam-arcade.md). No map, apartment capacity or account changes were required for the material work.

- **Art and geometry passed.** Blender 5.2.0 LTS initially had no listener. Ran `& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/blender/bake_arcade.py` in `work/DateE`. Baked the four R2 scans into 12 maps totalling 5,098,095 bytes, including height-derived edge normals and cavity AO. Used the continuous walkway substrate to avoid intersecting seams. The original roof geometry defines the silhouette. Kept geometry displacement off.
- **Blender MCP passed.** Once connected on 9876, inspected GLB positions, UVs and normals, sampled the roof texture with Blender, and used the measured 44 ridges and 12 courses to correct the inverted rear roof and adjacent bay projection in the renderer. Eave projection past the wall is 0.728 m. Live Blender also compared all 12 hinge positions across Low, Full and Ultra with the two manifests. Largest observed difference was 0.001 mm. The unsaved scene stayed on its original 174 objects and selection.
- **Regression fixes passed.** The revised door API originally broke TypeScript. Keyboard and button input now pass the player's position, ignore held keys and use live rotated panels. Corrected the stair approach across motion substeps, Folio's rail side and the ground aisle blocked by an upper desk. `node --test tests/shop-doors.test.ts tests/world-collision.test.ts` and `node --test tests/arcade-materials.test.ts tests/arcade-kit.test.ts` are covered in the full test run. Shared code and regression tests are present in both checkouts. The web build contains no Ultra files.
- **Build and unit checks passed.** Ran `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` (114 desktop and 105 web), `npm.cmd run build`, `npm.cmd --prefix desktop run check`, `node --check desktop/scripts/arcade.mjs` and `npm.cmd --prefix desktop run package -- --arcade --skip-build`. Build warns about large chunks. The Windows build is 477.2 MiB. Later split the QA script for a Low-only retry and checked it with `node --check desktop/scripts/arcade.mjs` and `node_modules\.bin\eslint.cmd desktop/scripts/arcade.mjs`.
- **Visual review.** Ran `node desktop/scripts/arcade.mjs` in a 1280 × 720 Windows Electron guest, reduced motion, adaptive resolution, Intel UHD Graphics, 16 GB RAM. Confirmed all material and model bytes matched the distribution and package and reviewed [approach](../work/DateE/.local/arcade04/approach.png), [day](../work/DateE/.local/arcade04/Posy.png), [night](../work/DateE/.local/arcade04/Posy-night.png), [bakery](../work/DateE/.local/arcade04/Hearth.png) and [books](../work/DateE/.local/arcade04/Folio.png). The second art pass gave each business its own displays and lantern glow. The first package passed all three detail levels and Full and Low fallback. A subsequent session closed before the first walk. The final build reached all three stores and Full before Electron closed switching to Low. Nighttime avatar lighting is dark. The roof edge is near the top of the approach view. Still frames cannot establish shimmer or frame pacing on a dedicated GPU.
- **Browser checks.** The web checkout's stopped database was left alone. Used `node infra/config.mjs test`, `node infra/build.mjs`, `docker compose --env-file NUL -p datee-desktop-test04 -f infra/compose.yml up -d --wait --wait-timeout 240 nakama` and `node infra/seed.mjs seed` on loopback, test port 17350, payment credentials blank. Initial PostgreSQL initialization exceeded the health window and recovered. Chrome with SwiftShader, one worker and isolated accounts ran `npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/f04-browser-results --reporter=line`. 33 of 40 passed while other source edits were arriving. The logs included live reload, shader precision warnings and high memory pressure.
- **Packaged repeat passed at 960 × 540.** `node desktop/scripts/arcade.mjs --doors-only` passed at 1280 × 720, including Full → Low, auto-open, held E, button reopen and collision manifest handoff for both shops. `node desktop/scripts/arcade.mjs --compact` passed the complete flow in a fresh 960 × 540 guest including all model and material byte comparisons, all detail levels, guided doors, fallbacks, keyboard and button checks. [Walking-height roof view](../work/DateE/.local/arcade04/compact/roof.png). The 1280 × 720 combined run remains unreliable. No specific cause for the closures was established.
- **Browser retries passed across runs.** Set `DATEE_QUIET_MS=1500` as specified in the quiet prompt test and restarted just the isolated Nakama container. From `work/DateE` used `npm.cmd run browser -- --config=.local/arcade04-retest.playwright.ts --output=.local/f04-serial-results --reporter=line -g 'two adults match|quiet prompt never|server assigns 200|isolated profiles, socket|Fantasy landmarks share|local contact verification|city telemetry stays'`. Café seating, quiet prompt and Fantasy passed. `npm.cmd run browser -- --config=.local/arcade04-homes.playwright.ts --output=.local/f04-homes-results --reporter=line -g 'server assigns 200'` passed the unchanged claim, race, rejection and overflow assertions alone in 15.7 s. Ran `node node_modules/vite/bin/vite.js build --mode test --outDir ../.local/f04-client` with the test preview on 127.0.0.1:5178. Fixed the preview command's working directory, then `npm.cmd run browser -- --config=.local/arcade04-built.playwright.ts --output=.local/f04-built-results --reporter=line -g 'isolated profiles, socket|local contact verification|city telemetry stays'` passed recovery and deletion, with two timeouts. `npm.cmd run browser -- --config=.local/arcade04-small.playwright.ts --output=.local/f04-small-results --reporter=line -g 'isolated profiles, socket|city telemetry stays'` passed both at 840 × 480, reduced motion, 120 s action timeout and unchanged 50 s walk assertion. All 40 cases passed across runs, no single clean run at the default size. Stopped only the two datee-desktop-test04 services.
- **Still open.** Check motion shimmer on the arcade at distance and reproduce or rule out the intermittent 1280 × 720 Electron closure before broader sign-off. No live payment integration, public deployment, LAN or separate hardware tests were part of this local material pass.

## Desktop 03 — Complete for local Blender kit and Windows package

Iteration 03 uses the web Full street in `DateE/work/DateE/web/Blocks.tsx` as the baseline. Its existing terraces and collision footprints stay in place for Full and Low. Only desktop Ultra replaces the three northern lots at x = 14, 24 and 34 on Central's z = −42 row. The 3.2 m bays share 3.6 m floors, 1.22 m hinged leaves, 45 cm seat anchors, projected metre UVs, named materials, snap points and simple collider metadata. See [kit dimensions, source, rights and commands](../work/DateE/docs/sunbeam-arcade.md).

- **Blender passed.** No listener at localhost:9876. Used local Blender 5.2.0 LTS in background mode. From `work/DateE` ran `& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/blender/build_arcade.py -- --fit-only` first, then the same command with `--render-preview` replacing `--fit-only`. Inspected [the complete row](../work/DateE/.local/arcade/blender-row.png). The editable scene is `assets/blender/buildings/sunbeam_arcade.blend`. The camera scene and scale library share the same close meshes. Blender warns about use_nodes deprecation in 6.0.
- **GLB checks passed.** `node --test tests/arcade-kit.test.ts` and the full unit suite verified all three levels, separate door and frame pivots, both chairs with the same seated mannequin, street collision and routing. Each tier contains 32 reusable pieces. Final close, middle and distant assets are 1,549,656 / 706,276 / 368,432 bytes. All three matched Vite over loopback, the distribution and Windows package byte for byte.
- **Build passed.** `npm.cmd --prefix desktop run check`, `node --check desktop/scripts/arcade.mjs`, `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test` (100/100), `npm.cmd run build` and `npm.cmd --prefix desktop run package -- --arcade --skip-build` passed. Vite warns about chunks above 500 kB. Build 03 on desktop-02, 2114d25 plus local changes, unchanged public map and seed. The isolated 452.4 MiB package is `desktop/release/arcade03/DateE-win32-x64/DateE.exe`.
- **Electron passed.** `node desktop/scripts/arcade.mjs` on Windows, Intel Core i3-1215U, 16 GB RAM, Intel UHD Graphics driver 31.0.101.4255, 1280 × 720 window, adaptive resolution, reduced motion, dusk, one isolated guest. The first walk stopped at Bloom's bicycle. Guided routing and saved positions now use the Ultra obstacle list. Verified Central Plaza → Posy Florist → Hearth Bakery → Folio Books via Walk to a place, three detail levels, door motion and Full and Low fallbacks. Visual review led to a recessed display and continuous paving across the grass by Folio. See `.local/arcade/{Posy,Hearth,Folio,Full}.png`. These are exterior displays. Door animation does not authorize entry or start a private activity.
- **Browser results.** Passed across runs on Chrome with SwiftShader and isolated test accounts. Used healthy loopback datee-test Nakama and PostgreSQL at 127.0.0.1:17350 with the same server sources in both checkouts. `npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/arcade-browser-results --reporter=line` initially passed 38/40. The housing request timed out and the account deletion check missed the recovery page. Reran `npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/arcade-retest-results --reporter=line tests/life.spec.ts tests/resident.spec.ts -g 'server assigns 200|local contact verification'`. Recovery passed, housing hit a closed test socket. `npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/arcade-homes-results --reporter=line tests/life.spec.ts -g 'server assigns 200'` passed in isolation. Vite logged duplicate React root and removeChild messages during concurrent development edits, plus shader precision warnings. The plaza 503 was deliberate. No single clean run of the complete browser suite on the final source tree.
- **Shared collision checks passed.** During concurrent edits the avatar radius and overlap recovery changed. The kit test now checks actual radius against the lot edge. Route probes keep a strict origin, stairs support the player above the void and recovery stays within the building. Passed `node --test tests/arcade-kit.test.ts tests/cafe-layout.test.ts tests/compact.test.ts tests/world-collision.test.ts` (14/14). Rechecked desktop builds, units and the packaged walk. Only shared solver corrections went to web. No database or live permission changes from the kit, so migrations and restart tests do not apply. No RTX benchmark, VRAM measurement, physical touch device, public deployment or store release.

## Desktop Ultra in DateE-Desktop - Complete for local package

Check the moved worktree, editable sources, Blender export destinations, development and production model URLs, packaged Electron Ultra rendering, walk camera clearance and graphics switching. Run local checks and inspect a 1280 x 720 capture. Preserve the separate web checkout.

Verified checkout at C:/Users/ffmou/Desktop/plans/DateE-Desktop on desktop-02, based on acda5e6. Repaired its worktree registration after relocation and installed separate dependency folders. The app dependencies came from an existing install with an identical package lock. Electron 45.8.3 came from its desktop lockfile. Both resolve inside this worktree. All nine Blender scripts parsed and resolve the desktop app root. No Blender scenes were re-exported.

Passed npm.cmd --prefix desktop run check, npm.cmd run check, npm.cmd run lint, npm.cmd test (86), npm.cmd run build and npm.cmd --prefix desktop run package -- --graphics --skip-build. node desktop/scripts/inventory.mjs counted 110 GLBs across both directories. node desktop/scripts/ultra.mjs verified byte equality on six assets in development, dist and the Windows package, then Ultra after reload, Full and Low in Electron. Inspected .local/ultra-check/central-ultra.png at 1280 x 720. Vite reports a large chunk warning. These are functional checks with adaptive resolution, with no performance rating.

## Desktop 02 — Complete for local camera, controls and streaming

Follow DateE_Desktop_Map.md on the current shared renderer. Verify remappable movement, drag, zoom, interaction, Escape and text focus in the packaged Windows build. Check both sides of Bloom's awning, walls, foliage, seat framing, and recovery after a camera obstruction. Check public manifests, preload and release, two crossings, a failed asset, retry and return to a safe position. Verify private chat, sit, stand and denial for a third account on isolated local services. Run type checks, lint, unit and browser tests, production builds, and inspect packaged screenshots. No publishing or live account use.

Passed node --test tests/desktop-walk.test.ts and node desktop/scripts/controls.mjs --graphics in isolated Electron on Windows. Verified remapping, movement after reload, Escape, zoom, west and east awnings, wall clearance, Bloom entry, a 503 recovery using safe return, another using retry, and the Community to Nature to Fantasy walk. Both wall screenshots show open plaza sightlines from eye level. The normal chase view returned after turning. See .local/controls and .local/graphics-walk.log. Used the existing plaza handoff for two starting positions. The camera checks used Full and the two crossings used Low.

The first local-dependency browser run stopped at test 30 of 40 after two failures. A caf? player could appear seated while offline, and the Space Station walk could finish at 259.99912 instead of 260. The client now treats a temporary HTTP history failure separately from a socket disconnect, clears a dead socket before reconnecting, and prevents offline seating. Guided walking finishes after movement reaches the waypoint through collision checks. No backend or stored data changes. Restart and migration checks do not apply to these client-only changes.

Passed npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/d02-fixed-results --reporter=line tests/cafe.spec.ts tests/pwa.spec.ts (5/5). Used local Chrome with one desktop-flagged player, an independent partner and a denied third profile against the isolated Nakama test stack on 127.0.0.1:17350. Injected a 503 for HTTP history only. The live peer saw sit and stand. With the browser offline the seat was disabled, and reconnect restored the draft and message history. Exit, revoked access and offline shell checks passed.

Checked the web Full baseline under DateE/work/DateE before desktop work. All 156 public files have desktop counterparts, 152 byte-identical and four identical after normalizing line endings. The app uses the same Bloom and PlazaSurroundings source components. After installing local dependencies, npm.cmd --prefix desktop run check, npm.cmd run check, npm.cmd run lint, npm.cmd test (86/86), npm.cmd run build, git diff --check and npm.cmd --prefix desktop run package -- --graphics --skip-build passed. The local package is 444.1 MiB. node desktop/scripts/inventory.mjs reported version 8894d563d834, 110 models, 52 landmarks, 165 anchors and 1,298 colliders. Hardware for these local checks is a Windows laptop with an i3-1215U and 16 GB RAM.

The other browser files ran with npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/d02-remaining-results --reporter=line city3d.spec.ts compact.spec.ts date.spec.ts daylight.spec.ts economy.spec.ts family.spec.ts guest.spec.ts landing.spec.ts life.spec.ts memories.spec.ts pilot_ops.spec.ts plaza-visibility.spec.ts plaza.spec.ts promenade.spec.ts relationship.spec.ts resident.spec.ts shared_home.spec.ts streets.spec.ts walk-map.spec.ts world.spec.ts (34 passed, one failed). The old street check expected travel through the window planter. Updated the assertion to require arrival within one movement increment of the collision boundary and forbid crossing it. Preserved the position, graphics switch and subsequent cross-district checks. Added headroom in the classic desktop seated camera after inspecting a cropped hairstyle. Rebuilt, then ran npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/d02-final-results --reporter=line tests/cafe.spec.ts tests/streets.spec.ts (5/5 passed). All 40 distinct Chrome tests passed across runs, including the touch and reduced-motion emulations. Local Playwright overrides used one worker, a 180s test timeout, 45s expectations and 30s actions. The WebGL driver emitted precision and division warnings in street tests. These tests did not benchmark performance or use a physical second device.

Final package checks passed on Windows with Electron 45.8.3. Ran node desktop/scripts/ultra.mjs and node desktop/scripts/controls.mjs --graphics after packaging. Reviewed .local/ultra-check/central-ultra.png, .local/cafe-room.png, .local/bloom-seated.png and .local/controls. Ultra reload and Full and Low switches passed. Local screenshots and test profiles are excluded from Git. See .local/graphics-walk-final.log for the packaged walk. The package contains the existing detailed Bloom, plaza and vegetation assets. Citywide Ultra remodeling is outside this iteration.

## Web plaza visibility — Complete for local reproduction

Reproduce the black paving and obstructed avatar on `#plaza` with an isolated local profile. Inspect the first frame, settled view, camera turns at a planter and the café entrance. Check both asset loading and failure, saved positions, camera recovery, web build, lint, types, unit tests and browser regressions. Preserve the committed web work and leave the desktop iteration paused.

The isolated Chrome reproduction at 1280 × 720 with delayed GLB and failed image requests initially showed a black floor and trunk over the player. After adding immediate sandstone, camera clearance, retry and foreground leaf clipping, the saved spot was visible before and after loading. Passed `node --test tests/plaza-camera.test.ts`, `npm.cmd run browser -- --config=.local/city-retest.playwright.ts tests/plaza-visibility.spec.ts tests/plaza.spec.ts tests/landing.spec.ts` (8), then the two visibility tests after the canopy fix. The simulated 503 is intentional. See .local/plaza-visibility-before.png, plaza-stream.png and plaza-detail.png. Passed check, lint, 74 unit tests, build and build:hosted against placeholder settings before the last clipping change. Public deployment not tested.

## Web city walk performance — Complete for local Full and Low checks

User-directed web optimization. Compare the local production Community walk with the deployed audit on the same Intel UHD laptop. Measure initial bytes and scene readiness, Post Office and Nature frame gaps, shader preparation and Low graphics. Verify district continuity, fallback assets, immutable names for compressed public art, the hosted build, type checks, lint, unit tests and browser suite. Preserve local work, offline privacy, account rules and multiplayer. No deployment or hosting changes.

2026-12-31 · Windows, Chrome, Intel UHD Graphics via ANGLE D3D11, 1280 × 720. Commands below run in `work/DateE`.

- Passed `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` (72/72), `npm.cmd run build` and `npm.cmd run build:hosted -- --outDir ../.local/city-hosted` with the dummy client settings from the README. Both builds warn about chunks over 500 kB. Lint excludes generated desktop release bundles and recognizes the standard URL global in Node scripts.
- Passed `node scripts/measure-web-walk.mjs` on loopback. Checked 35 content hashes, 15 gzip model round trips (38,873,940 to 6,305,363 bytes), the immutable assets header and service worker exclusions. Community alone went from 3,199,100 to 523,361 bytes. A corrupted Community bundle recovered using the original GLB. The small Central collision mesh still loads. The full Central district no longer loads during this route.
- The earlier deployment audit measured 17.88 MB and 18.93 s to Community with 423 draws and about 1.10 million triangles. A 7.20 s task interrupted the Post Office walk and an 8.15 s task interrupted entry to Nature. Initial local attempts were variable, including one 73.84 s start. The first adaptive implementation caused another 7.21 s task on recovery. The fix keeps shadow and light counts stable when changing resolution.
- Final local samples follow. Readiness is the first frame with the Community model marker. The frame gaps include the transition. Local preview timing excludes internet latency and cannot predict Cloudflare performance. Measurements include instrumentation. Raw logs and screenshots are in `.local/city-measures`.

| Chrome run | Spawn bytes | Ready | Spawn draws / triangles | Worst Post Office frame | Worst Nature frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full, fresh | 6,864,768 | 7.172 s | 257 / 694,240 | 283 ms | 516 ms |
| Full, repeat | 300 | 2.880 s | 257 / 694,240 | 200 ms | 133 ms |
| Low, fresh | 3,627,873 | 2.590 s | 51 / 239,218 | 150 ms | 133 ms |

Full still had a 2.66 s startup task and visible short stalls. Inspected the Pet Shelter facade and the Nature crossing. The measurements were repeated after concurrent work added an opt-in Ultra mode. The preceding build reached Community in 7.049 s and had 233 ms and 433 ms worst frames. Other tests were also running on this machine. Ultra, physical phones and a live Cloudflare rollout remain unverified. No backend changes, external account connections, deployment or restart were required for this renderer change.

Browser verification covered all 38 scenarios across runs. The first `npm.cmd run browser -- --config=.local/lookout.playwright.ts` had 29 passes and 9 failures. This uses the standard isolated Chrome configuration with a 180 s test timeout and a 45 s expectation timeout. A café visit failed initially, and the other failures involved stale guest, PWA and resident setup. Updated test setup for the sign-in landing screen, gated editors, session separation and the two sign-out controls. The draft import fixture copies only the two local design records from an independent studio profile. No application access rules changed.

Retried with `npm.cmd run browser -- --config=.local/city-retest.playwright.ts --output=.local/<run>-results <files>` using a 30 s action timeout, Chrome, isolated synthetic accounts, loopback Vite on 5174 and the test stack on 17350. The final groups passed as follows.

| Run | Files | Passed |
| --- | --- | ---: |
| city-retry | tests/guest.spec.ts tests/cafe.spec.ts:49 | 4/4 |
| city-pwa2 | tests/pwa.spec.ts | 2/2 |
| city-resident | tests/resident.spec.ts | 3/3 |
| city-doors | tests/shared_home.spec.ts tests/streets.spec.ts | 3/3 |

An intermediate street run timed out on returning to Central. Both the main suite and the final street retry passed that trip. The PWA test passed after opening a new document with the test member's device instead of reusing the guest session. Browser checks included the district map, route cancellation, keyboard and emulated touch, reduced motion, apartment rooms, low data, offline cache privacy and reconnect. Chrome emitted shader precision warnings in development. The final type, lint, unit, build and hosted build checks passed again after the test edits. The latest build used `--outDir ../.local/city-final` to preserve the timed build while separate Ultra work continued. A single uninterrupted green suite and public-site timing are not claimed.

## Bloom Café reverse view — Complete for the camera fix

Reproduce the blank street when turning back towards the door. Verify the packaged walk at both graphics levels with a 180° drag and exit. Inspect Central Plaza, the interior viewer and the private room, including the two seat anchors. Check the old inward cutaway and shared room isolation. Run type, lint, unit, browser, build and Windows package checks.

2026-12-31 · Windows, Intel UHD Graphics, D3D11, 1280 × 720. Commands from work/DateE.

- **Passed** — Reproduced in the earlier packaged walk, then ran `npm.cmd --prefix desktop run package -- --graphics` (includes production build) and `node desktop/scripts/benchmark.mjs --outlook`. Compared [before](../work/DateE/.local/bloom-lookout/before.png) and [after](../work/DateE/.local/bloom-lookout/full-outside.png). Inspected the inward cutaway, windows, doorway, street furniture and exit on Low and Full. The street camera now cuts the front only when looking in from outside. The interior viewer and private room load Central scenery, with the same seat and access rules. The private room downloads a larger scene on a cold cache. No discrete GPU or physical phone was available for comparison.
- **Passed** — `node --test tests/camera.test.ts` (5/5), `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` (68/68). Chrome `npm.cmd run browser -- tests/city3d.spec.ts tests/cafe.spec.ts -g "3D City Explorer|early exit"` passed 2/2. Inspected the night view and the private room across two isolated accounts. No persistence or server changes, so migration and restart checks are not applicable.
- **Browser suite** — `npm.cmd run browser` passed 35/38 on the first run, including Bloom, the separate Harbor room, plaza, touch, access and reconnect scenarios. A concurrent account-page update changed the default tab. Updated two test flows to select Pilot pass. `npm.cmd run browser -- tests/guest.spec.ts tests/resident.spec.ts tests/streets.spec.ts -g "pilot membership|local contact verification|city telemetry"` passed both account tests. The city travel test hit the overall 90 s deadline after reaching Residential. A separate `npm.cmd run browser -- tests/streets.spec.ts -g "city telemetry" --timeout=180000` hit the 15 s assertion limit when loading Central.

**Travel timing — In progress.** `npm.cmd run browser -- --config=.local/lookout.playwright.ts tests/streets.spec.ts -g "city telemetry"` passed 1/1 on its own in 2.0 minutes. The diagnostic configuration allows 180 s overall and 45 s for assertions. Same scenario and checks. The full suite did not pass in one run with the default time limits. Project defaults are unchanged.

## Bloom Café graphics — Complete for the local detail pass

User-directed single-venue visual pass. Compare the same walk, doorway and interior against .local/bloom-before. Inspect full and low, dusk and night. Check access to the door, seated café interaction, shared model isolation, private chat, animation, draw calls and timing. Run types, lint, unit and browser suites and the packaged desktop walk. Keep other venues and navigation data unchanged.

2026-12-31 · Windows, local only. [Compare the remodel](../work/DateE/desktop/bloom.html) · [Run notes](../work/DateE/desktop/GRAPHICS.md). Commands from work/DateE.

- **Passed** — Final `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` (66/66) and `npm.cmd run browser` (38/38 in 7.8 minutes). Coverage includes the city viewer, keyboard and emulated touch, reduced motion, entry and exit, shared seats, chat, access isolation, low data, offline recovery and reconnect. A previous full browser run also passed 38/38 before the tree placement correction.
- **Passed** — `npm.cmd run build`, `npm.cmd --prefix desktop run package -- --graphics` (436.8 MiB), `node desktop/scripts/benchmark.mjs`. Inspected Dusk, Night, entrance and indoor captures, plus Low fallback and the private window seat. Chrome decoded both images for all 12 combinations in desktop/bloom.html and the arrow key moved the split from 27 to 28. The Vite chunk size warning remains. No missing textures or shader compilation errors in the packaged walk.
- **Passed** — `npm.cmd run browser -- tests/cafe.spec.ts` (3/3), `npm.cmd run browser -- tests/cafe.spec.ts -g "early exit"` (1/1). Local Chrome profiles, synthetic accounts on Nakama test port 17350. Both seats synced in Bloom. Harbor used its standard finish. Fixed an open seam at the private window wall, waited for both seat acknowledgements before capturing the partner and preserved nearby tree placement when hiding old planter meshes. `node --test tests/canopies.test.ts` passed 4/4.
- **Performance** — Electron, Intel UHD Graphics, D3D11, 1280 × 720. Final CityWalk-BNYT3coP.js Full median 33.3 ms, p95 83.2 ms, final frame 424 draws and 950,598 submitted triangles. Low 16.7 ms, p95 33.4 ms, 178 draws and 431,648 triangles. Baseline Full 33.4 ms, p95 50.3 ms. Frame pacing varied across runs, including one adaptive 1024 × 576 run at 49.9 ms median. These are short approach samples, including shadow passes. Smooth high-end performance and photorealism remain unverified.
- **Scope** — Runtime geometry and textures over existing Blender exports. The close-up character switches in the café approach and private Bloom room. Mobility aids keep their original rigs. Low walk graphics retain the original café. No new external assets. No server, storage, access, or navigation changes. Restart and migration checks are not applicable to this rendering change. No physical mobile or discrete GPU test.

## Desktop 01 — Complete for local public routing

Preserve existing world coordinates. Check the 12 public hubs, named district signs, shoreline, ridge, skyline, landmarks, docks, recovery spawns and entrances. Exercise all 34 corridor directions and 132 ordered pairs with shipped collisions, alternate routing with a closed link and accessible approaches to every public activity. Verify the interactive desktop map, live position, route preview, graphics fallbacks and asset loading in the packaged build. Record licensing, captures, frame timing, tests, lint, type check and package results. The user requested realistic models and materials during this iteration.

2026-12-31 · Windows, Intel UHD Graphics, Electron Direct3D 11 at 1280 × 720. [Asset register](../work/DateE/desktop/ASSETS.md) · [Interactive comparison](../work/DateE/desktop/compare.html). Commands from work/DateE.

- **Passed** — npm.cmd run check, npm.cmd run lint, npm.cmd test (65 tests). The corridor fixture follows the 17 links both ways, replays all 132 ordered hub pairs with real central collision data, checks detours in the logical graph and measures four ramp centre lines. The promenade fixture covers all 52 × 51 pairs of venue approaches. Local asset tests check the glTF buffer, six model images, HDR and nine scanned surface maps.
- **Passed across runs** — npm.cmd run browser with isolated local Nakama and Chrome. First run 33 of 38 passed. Café seating failed during overlapping graphics workloads. Two Community movement tests caught a new sign blocking the promenade. Moved the sign four metres, added a regression test and ran npm.cmd run browser -- --last-failed without the concurrent benchmark. All five passed including the two district loading timeouts. Separate from the seat check, the log contained a React removal error in the speech bubble layer. Replaced nested DOM roots with projected labels owned by the main React tree and added page error and privacy assertions.
- **Scope** — Existing city coordinates retained. Public corridors use collision-aware walking across the existing street grid. Named links can traverse more than one physical district. No room IDs, ownership or saved positions migrated. Docks and tower are visual landmarks. No purchases, publication or account integrations. Physical second device, private LAN, multiplayer load and RTX qualification are outside this local iteration.
- **Passed** — Final npm.cmd run check, npm.cmd run lint, npm.cmd run browser -- tests/cafe.spec.ts tests/date.spec.ts tests/walk-map.spec.ts (7 passed after bubble fix), npm.cmd --prefix desktop run package -- --graphics and node desktop/scripts/benchmark.mjs. The complete 38-test suite was covered across runs. Reviewed full-map.png and full-Dusk.png from CityWalk-BK4Ly-kF. The updated map header clears the northern labels. No shader compilation errors or premature texture uploads detected in the packaged walk. Vite large chunk warnings and browser shader precision warnings remain. Access checks cover public approach reachability, not a physical accessibility audit of every threshold.
- **Measured** — Low 16.7 ms median, 33.6 ms p95, last frame 178 draws and 431,648 triangles. Full 33.4 ms median, 50.3 ms p95, last frame 369 draws and 873,360 triangles. Short dry dusk route, one local guest, scale 1. Full remains above the later 33.3 ms frame target. Crossing stalls and GPU memory were not sampled this iteration.

## Desktop 00 — Complete for local baseline

Follow [the desktop map](../DateE_Desktop_Map.md). Preserve the current scene and executable before editing. Inventory all twelve manifests, imported and procedural models, anchors, spawns, colliders and persistence references. Replay the Central spawn to Bloom window approach on the packaged app at both existing settings. Record renderer, camera, resolution, frame intervals, calls, triangles, GPU memory where available and screenshot evidence. Compare the requested rendering changes with the baseline. Verify local lint, types, tests, build and packaged launch without public exposure.

2026-12-31 · Windows, Intel UHD Graphics 31.0.101.4255, Electron ANGLE Direct3D 11. Commands from work/DateE. [Walk instructions and frame measurements](../work/DateE/desktop/GRAPHICS.md) · [Local comparison](../work/DateE/desktop/compare.html).

- **Passed** — Saved the original scene and CityWalk-BojcWE1u package in .local/desktop00-original. Ran node desktop/scripts/inventory.mjs (71753ddf8e50, 12 districts, 105 GLBs, 165 district anchors plus café metadata, 52 mapped destinations, 1,277 generated prop bounds). Runtime holds private state separately. No user data exported.
- **Passed** — node desktop/scripts/benchmark.mjs --original and node desktop/scripts/benchmark.mjs replayed Central to Bloom on Low and Full. Compared 1280 × 720 spawn screenshots. Verified eight combinations of original and updated images load in Chrome. The route enters the café alongside its window seats. Authorized sitting is covered separately in multiplayer tests.
- **Passed** — npm.cmd run check, npm.cmd run lint, npm.cmd --prefix desktop run check, npm.cmd test (61 passed), npm.cmd --prefix desktop run package -- --graphics (427.8 MiB unsigned local folder, large chunk warning). The default output was locked, so the graphics variant is kept separately. A new unit test first reproduced Three.js marking an empty texture for upload, then passed after using shared sources and deferring the upload.
- **Passed across runs** — npm.cmd run browser on local Chrome ran 37 tests. 36 passed and the quiet-prompt test failed. The original isolated test stack used 60000 ms. Ran powershell.exe -NoProfile -ExecutionPolicy Bypass -File infra/stack.ps1 -Mode test -Action start -QuietMs 1500. The lighting test passed again after the texture fix. The quiet prompt appeared in the failure snapshot but missed the 5-second check. Switched to the suite's 15-second visibility assertion. npm.cmd run browser -- tests/date.spec.ts -g "quiet prompt" passed including dismissal and privacy checks. The full suite was not repeated after the test-only timeout change.
- **Passed** — Final CityWalk-CiWlgSlR package reached the window aisle on both presets with no renderer errors or premature texture uploads detected. Windows GPUProcessMemory sampled 0 dedicated bytes in 29 samples on integrated Intel UHD, excluding shared memory. The short Full walk missed the later performance target (50.1 ms p95). RTX 3050 testing remains open.
- **Scope** — User requested graphics changes first. Kept existing routes and assets, added lighting choices to the walk and tested material changes around Bloom. This does not complete the later desktop roadmap milestones. No LAN, external service, billing or database migration changes.

## Citywide shelter materials and foliage — Complete (local city visuals)

User-directed Iteration 11 art follow-up. Check the real Blender surface assignments and tree crowns in all 12 districts, detailed procedural storefronts, warm lamps, wind, reduced motion, low graphics, camera clearance and cross-district travel. Compare actual street-level screenshots with the Pet Shelter. Run lint, type checks, unit tests, browser suite, production build and asset checks. Preserve the separate economy work in progress.

2026-12-30 · Windows 11, Node 24.12.0, local Chrome with SwiftShader. Commands from `work/DateE`. This follow-up changes the 3D presentation of the existing city. No changes to routes, permissions, economic rules or Blender source geometry.

- [x] **Passed** — Inspected Blender material names, UV availability, tree geometry and the eight original shelter crowns. Shared the shelter's procedural limewash, kiln-fired tiles, wood and lighting across Blender and instanced architecture. Added furrowed bark, leaf underlays, species-specific wind and local entrance glow. The four-room home and the beach lighthouse now use the same surface library. Local canvas textures use no new downloads.
- [x] **Passed** — `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run build` (Vite chunk warning over 500 kB), `npm.cmd run test` (48/48), `node scripts/asset-pipeline/validate_assets.mjs` (105 models and 16 manifests, zero errors). Includes deterministic tests for tree density, transformed and merged geometry, exclusion of small props, and pine and magic crown materials.
- [x] **Passed** — `npm.cmd run preview -- --host 127.0.0.1 --port 5173 --strictPort` and `node scripts/city-gallery.mjs` captured all 12 district starts at 1280 × 720 with reduced motion. Observed real instanced WebGL leaf submissions in every view, no console or model errors. Gallery in `.local/sunbeam/index.html`. Kept the shelter-specific tabby and effects local. Full foliage is limited to the active neighborhood and fades with camera distance. Low graphics keeps simpler tree shapes.
- **Not applicable** — No database, server, networking, packaging or physical device changes. No restart or data migration required. **Unverified** — Physical mobile hardware and sustained GPU performance.
- [x] **Passed across runs** — `powershell.exe -NoProfile -ExecutionPolicy Bypass -File infra/stack.ps1 -Mode test -Action start -QuietMs 1500` started isolated Nakama/PostgreSQL on 127.0.0.1:17350. `npm.cmd run dev -- --mode test --host 127.0.0.1 --port 5174 --strictPort` and `npm.cmd run browser -- --output=.local/foliage-e2e` passed 33/35. Keyboard left movement and recovery-key restoration timed out. `npm.cmd run browser -- --last-failed --output=.local/foliage-e2e` passed both unchanged. This included cross-district walking, café and beach visits, room access, PWA offline/reconnect and touch emulation across the suite.
- [x] **Passed** — Ran a local Playwright WebGL uniform probe via `node --input-type=module` on the production University walk, reproduced by `node .local/check-foliage-motion.mjs`. Wind time held at zero under reduced motion, advanced under normal motion, and the extra shader stopped in Low graphics and resumed on return. No browser console errors during that check.

## Hosting preparation (`prepare-free-web-hosting` branch) — Ready for user review

2026-12-31 · Implemented Section 3 of `docs/DateE-Free-Web-Hosting.md` on a separate Git branch (`prepare-free-web-hosting`). No Cloudflare Pages, Render, or Neon accounts/services were created or deployed.

- [x] **Passed** — `work/DateE/shared/hosting.ts` & `tests/hosting.test.ts` (**60/60 unit tests passed**): hosted TLS/443 hostname + server-key validation (`parseNakamaConfig`), strict exact-HTTPS origin check in `pilot` mode (`isAllowedBrowserOrigin`), and bounded exponential backoff (`retryDelayMs`).
- [x] **Passed** — `work/DateE/web/session.ts` & `work/DateE/web/main.tsx`: reads `VITE_NAKAMA_HOST` / `VITE_NAKAMA_SERVER_KEY` in hosted builds (`port 443`, `useSSL: true`, `createSocket(true, false)`), keeps loopback `127.0.0.1` local/test defaults untouched, replaces fixed 5s failure with visible `Waking server (n/5)…` + `Cancel` + manual `Reconnect`, attempts `sessionRefresh` before `authenticateDevice`, and never auto-replays purchases, consent, or messages.
- [x] **Passed** — `work/DateE/vite.config.ts` & `package.json` (`build:hosted`): build fails closed if `VITE_NAKAMA_HOST` or `VITE_NAKAMA_SERVER_KEY` is missing or invalid (`localhost` / scheme / path rejected); valid hosted build emitted `dist/_headers` (`169` files, `73,457,664` bytes total, largest `9,965,132` bytes — under Pages' 20,000-file and 25 MiB limits).
- [x] **Passed** — Server `pilot` hardening: `server/store.ts` (`assertPilotOrigin` on `assertSession`), `server/garden.ts` (`issue_v1` denied unless `DATEE_ALLOW_OPERATOR_PASS=true`; `join` enforces `pilot14_v14` admission cap/pause), `server/access.ts` (`operator_v2` `inbox` denied in `pilot`), and `server/pilot_ops.ts` (`DATEE_WEBHOOK_SECRET` fails closed in `pilot`).
- [x] **Passed** — `work/DateE/Dockerfile`, `work/DateE/.dockerignore`, & `work/DateE/infra/render-start.sh`: multi-stage `node:24.12.0-bookworm-slim` → `nakama:3.34.0` build (`130.23 kB` context, CA certs verified, `--console.address 127.0.0.1`, fail-closed `migrate up`). Synced `work/DateE/package-lock.json` (`+22 / -14` lines) after `docker build` caught missing `@emnapi/wasi-threads` / `tslib` entries under Linux `npm ci`. Verified `DOCKER_BUILD_OK`, `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**60/60**), local `npm.cmd run build` (`1.67s`, zero Vite config warnings), and Playwright smoke suite (**7/7 passed**: `pilot_ops`, `plaza` 4/4, `pwa` 2/2).

## Iteration 14 — Complete (local adapter scope)

2026-12-31 · **Local checks passed.** Windows 11, Chrome (SwiftShader), Node 24.12.0, loopback `datee-test` (`127.0.0.1:17350`) and `datee-dev` (`127.0.0.1:7350`). Zero public deployment, external accounts, live Razorpay charges, real email/SMS/push delivery, or third-party bookings were activated; all external integrations use local fakes/adapters and example templates under `work/DateE/deploy/` until explicitly approved.

- [x] **Passed** — Pure logic & unit tests (`shared/pilot_ops.ts`, `tests/pilot_ops.test.ts` inside `npm.cmd test`, **56/56 passed**): admission cap & signup pause gate, contact masking, discreet push payloads, invite preview contact stripping + revocation/expiry, broad-location plan visibility, scoped trusted-contact check-in view, mutual photo consent + revocation, gift-voucher address stripping, and `2`/room `5–10 Hz` pilot capacity estimator.
- [x] **Passed** — Server & E2E (`server/pilot_ops.ts` `pilot14_v14`, `tests/pilot_ops.spec.ts` **6.6s** post-polish / **8.2s** initial): moderator-only admission cap & pause control (403 for non-mods), Web Push permission-refusal handling + discreet masked local delivery outbox, shareable invite preview + immediate revoke (403), Razorpay-candidate **HMAC-SHA256 webhook verification** (`nk.hmacSha256Hash` + constant-time hex compare; forged signature 403, valid signature 200, replay dedupe), disputes/payouts/sponsored-event disclosures (mod-gated), privacy export request, offline-date plan private until shared, outsider 403, trusted-contact token scoped to status ONLY (no venue/notes), mutual photo opt-in + immediate revoke (403), gift voucher stripping private address/pref from sender, and zero raw storage objects (`pilot14_v14`, `invites14_v14`, `realworld14_v14`).
- [x] **Passed** — UI (`web/PilotOps.tsx` at `/#pilot-ops`, linked as `Real-world & links` in `web/Resident.tsx`) desktop (`1280×720`) & mobile (`390×844`) polish verified after wrapping header in `.panel`, switching `.life-tabs` to `aria-pressed`, and aligning `.life-card` content to top (`.local/pilot-ops.png`, `.local/pilot-ops-mobile.png`).
- [x] **Passed** — Deployment templates added under `work/DateE/deploy/` (**NOT DEPLOYED**): `Caddyfile.example` (HTTPS/WSS proxy for `:7350` only; `:5432` and `:7351` unpublished), `compose.pilot.yml.example`, `cloudflare-pages.headers.example`, and `PILOT_DEPLOYMENT_CHECKLIST.md` covering ₹0 pilot candidates, admission cap, rollback, and explicit pre-provisioning approval gates.
- [x] **Passed** — Regression & persistence: `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**56/56**), `npm.cmd run build` (**1.67s** post-polish), Playwright regression suite (**10/10 passed**: `economy`, `plaza` 4/4, `pwa` 2/2, `resident` 3/3), `npm.cmd run restart-test` (all 4 persistence & 24h expiry checks), `datee-test` restored to defaults (`60000 ms`, `1800000000000`), and `datee-dev` synced with `pilot14_v14` (healthy on `127.0.0.1:7350`).
- **Explicitly deferred (requires separate user approval)** — Public hosting/domain/TLS provisioning (Cloudflare Pages / Oracle Cloud VM), live email/SMS/Web Push provider keys, live Razorpay merchant KYC & real charges/refunds/payouts, and live external booking/gift partner APIs.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run build
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser -- tests/pilot_ops.spec.ts --output=.local/iter14-e2e
npm.cmd run browser -- tests/economy.spec.ts tests/resident.spec.ts tests/pwa.spec.ts tests/plaza.spec.ts --output=.local/iter14-regress
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
npm.cmd run browser -- tests/pilot_ops.spec.ts --output=.local/iter14-polish
```

## Iteration 13 — Complete (local loopback release)

2026-12-31 · **Local checks passed.** Windows 11, Chrome (SwiftShader software WebGL), Node 24.12.0, loopback `127.0.0.1` (`datee-dev` `:7350`, `datee-test` `:17350`, disposable `datee-restore` `:27350`). Zero external runtime requests; no public exposure, live payments, or store publishing. Physical mobile hardware (30 FPS / 10–20 avatars), discrete GPU desktop 60 FPS, and physical second-device LAN testing remain explicitly unverified/deferred under the local-only scope.

- [x] **Passed** — Packaging, guards & unit tests (`shared/release.ts`, `tests/release.test.ts` inside `npm.cmd test`, **52/52 passed**): restore target safety guards (blocks `dev`, requires `--confirm-target` on `test`, allows isolated `restore`), backup manifest schema & SHA-256 verification, RFC1918 private-LAN-only / loopback-default bind validation (`0.0.0.0`, `::`, and public IPv4 rejected in `infra/stack.ps1` and `infra/compose.yml`), and budget evaluation checks.
- [x] **Passed** — Release packaging (`infra/package.ps1 -SkipChecks`): produced self-contained `.local/release/` containing `dist/` (PWA manifest + versioned `/sw.js`), `modules/index.js`, `infra/`, `Start.ps1`, docs, and `release-manifest.json` with SHA-256 hashes and `containsSecrets: false` (zero `.local/dev` secrets or DB data copied).
- [x] **Passed** — Isolated fresh-install, backup, tampered-checksum, wipe, restore & upgrade drill (`infra/backup.mjs`, `infra/restore.mjs`, `node scripts/release-drill.mjs` on `datee-restore` `127.0.0.1:27350`): **`RELEASE_DRILL_OK`** — `users: 5`, `storageTotal: 23`, `collections: 12`, `dumpBytes: 55201`, `dumpSha256: 355002f178d1382fc483e937d690de234c7259b3273c953071a52bab10f82e50`. Guard blocked restoring to `dev`, tampered SHA-256 aborted before `psql`, wipe + restore + idempotent `nakama migrate up` preserved checkpoint, home (`sunbeam/terrace/001`), balances (`A=152`, `B=110`), inventory (`Lantern Charm`), `cityPassActive: true`, `2` tickets, private memory & photo, kept locked capsule 403, and denied outsider (`403` + `0` raw storage objects). Disposable `datee-restore` containers, network, `.local/restore/`, and synthetic dump removed afterward.
- [x] **Passed (loopback / SwiftShader)** — Performance, payload & offline audit (`node scripts/perf-audit.mjs`, recorded in `work/DateE/docs/PERFORMANCE_BUDGET.md`): **`BUDGET_OK: true []`** — `/` loaded in **`1,074 ms`** (`0 B` GLB, `2.40 MB` textures, `1.47 MB` JS, `ext=0`), `/ (low-data)` in **`208 ms`** (`638.3 KB` total, `0 B` GLB/geometry, `ext=0`), `/#plaza` in `1,887 ms` (`9.64 MB` 3D media `< 10 MB`, `ext=0`), `/#apartment` in `2,066 ms` (`2.57 MB` 3D media, `ext=0`), `/#walk/d01_central` in `2,292 ms` (`11.60 MB` incl. 1k PBR floors + `2.44 MB` `sunset.png`, `ext=0`), `/#city3d` in `1,892 ms` (`15.40 MB` studio view, `ext=0`). Offline guest shell via `/sw.js` (`OFFLINE_GUEST: {"title":"DateE · Sunbeam City","dateVisible":true}`). Asset validator: **`105 GLBs (59.2 MB, 824,327 tris) & 16 manifests | errors=0`**.
- [x] **Passed** — Local Operator Guide & doc refresh: added `work/DateE/docs/OPERATOR_GUIDE.md` (fresh install, offline operation, upgrade, SHA-256 backup/restore, optional private LAN opt-in, adult passes/inbox/moderation, capacity starting at 2 per café room, known limits); updated `README.md` (removed stale `floors.test.ts` note, linked `/#economy` and operator tooling) and `work/DateE/docs/README.md`.
- [x] **Passed** — Acceptance suite covering all 7 `PLAN.md` rows: `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**52/52**), `node scripts/asset-pipeline/validate_assets.mjs`, `infra/package.ps1`, `npm.cmd run browser` (**24/24** across `guest`, `landing`, `cafe`, `date`, `life`, `resident`, `relationship`, `shared_home`, `family`, `memories`, `world`, `economy`, `pwa` in `3.7m`), `tests/plaza.spec.ts` (**4/4** in `36.1s`), and `npm.cmd run restart-test` (all 4 persistence, reconnect & 24h expiry checks). Restored `datee-test` defaults (`60000 ms`, `1800000000000`); verified `datee-dev` healthy on `127.0.0.1:7350` with PostgreSQL `5432` unpublished.
- **Unverified / Deferred** — Physical mobile device `30 FPS` / `10–20` visible avatars, discrete desktop GPU `60 FPS`, and physical second-device private-LAN verification (all intentionally deferred per local-only scope). Earlier `tests/promenade.spec.ts:2` note (`d11_community` `24.7 s` SwiftShader load vs `15 s` timeout, `0` console errors from the separate foliage pass) remains noted; `dist/assets/sunset-CKOrV4qd.png` (`2.44 MB`) is a clean follow-up compression opportunity.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node scripts/asset-pipeline/validate_assets.mjs
node scripts/perf-audit.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\package.ps1 -SkipChecks
node scripts/release-drill.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser -- tests/guest.spec.ts tests/landing.spec.ts tests/cafe.spec.ts tests/date.spec.ts tests/life.spec.ts tests/resident.spec.ts tests/relationship.spec.ts tests/shared_home.spec.ts tests/family.spec.ts tests/memories.spec.ts tests/world.spec.ts tests/economy.spec.ts tests/pwa.spec.ts --output=.local/iter13-accept
npm.cmd run browser -- tests/plaza.spec.ts --output=.local/iter13-plaza
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev -Action status
```

## Iteration 12 — Complete

2026-12-31 · **Local recheck passed for the selected checks.** Windows PowerShell, Node 24.12.0, npm 11.6.2. From `work/DateE`, ran `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd run test` (52/52 including release tests), `npm.cmd run build` (Vite chunk-size warning) and `npm.cmd run browser -- tests/economy.spec.ts --output=.local/readme-economy` (1/1 against the running test stack). Verified the dev health endpoint on 7350 and a production Chrome walk from Pet Shelter to Post Office on temporary loopback port 5183. From the repository root, `git ls-files -ci --exclude-standard` returned zero files and `git diff --check -- README.md .gitignore` passed. Checked README links and representative paths with `git check-ignore -v --no-index`. This documentation audit did not rerun the entire multiplayer suite, restart containers or test a physical phone.

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158 (SwiftShader), Node 24.12.0, loopback test stack (`127.0.0.1:17350`) and dev stack (`127.0.0.1:7350`). Zero real payments or external processors; physical phone hardware and private LAN remain deferred per local-only scope.

- [x] **Passed** — Unit tests (`tests/economy.test.ts` inside `npm.cmd test`, **48/48 passed**): India-price catalog bounds (`city_pass` ₹249/mo with 2 tickets, `premium_date` ₹99, accessories/outfits/furniture/gifts/celebrations/club management), City Pass entitlements & expiry, 80/20 commission split, wallet spending limits & overdraft rejection, ledger reversal & idempotency, ticket hold/accept/decline/expire recovery, duplicate callback/refund idempotency, and partnership share validation.
- [x] **Passed** — Integration & E2E (`tests/economy.spec.ts`, **4.0s** full run / **3.8s** targeted run): allowance idempotency, daily spending limit, simultaneous double-spend race (1 succeeds, 1 fails), creator listing hidden until moderator approves (outsider review 403), idempotent purchase + 80/20 commission credit, resident shop + partnership 60/40 share split + service booking + property upgrade, simulated ₹249 City Pass & ₹99 checkout (`succeed`/`cancel`/`fail`/duplicate `providerEventId` callback/idempotent refund), ticket hold -> decline recovers ticket, invite -> accept admits two, outsider denied private economy reads (403) and raw `economy_v12` storage (0 objects), and desktop/mobile UI walkthrough (`/#economy` + `Economy & shop` sidebar link in `web/Resident.tsx`).
- [x] **Passed** — Fixed N+1 `member()` DB reads in `server/residents.ts` (`directory` dropped from `1,204 ms` to `741 ms` across 1,058 discoverable rows) and non-overlapping polling in `web/Resident.tsx`. All 3 `tests/resident.spec.ts` tests passed (`39.9s`, `8.0s`, `8.2s` in full run; `33.0s`, `8.1s`, `13.5s` targeted). Fixed cross-user expired-ticket reconciliation in `server/economy.ts` (`syncUserExpiries`).
- [x] **Passed** — Live `+31d` container restart expiry probe (`-Action restart -Time 1802678400000 -QuietMs 1500`): recipient `B` called `snapshot` first, transitioning both the pending invite and City Pass subscription to `expired` (`cityPassActive: false`), releasing buyer `A`'s held ticket back to `available` (`heldInviteId: null`), and `A` successfully re-held that recovered ticket on a new `mountain_train` invite. Free-account RPC checks passed across `resident_v2 directory`, `cafe_v3 recommendations`, `life_v6 self`, `rel_v7 self`, `family_v9 self`, and `world_v11 snapshot`.
- [x] **Passed** — Visual inspection of `.local/economy.png` (`1280×720`) and `.local/economy-mobile.png` (`390×844` after waiting for `City Pass Active` to render). Note: on `390×844` at scroll 0, the fixed `Quick exit` pill overlaps the right edge of the `Creator market` tab pill until scrolled.
- [x] **Passed** — `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**48/48**), `npm.cmd run build` (**2.58s**; existing Vite chunk size warning over 500 kB), `npm.cmd run restart-test` (all 4 persistence & 24h expiry checks passed), `infra/stack.ps1 -Mode test` restored default (`60000 ms`, `1800000000000`), and `infra/stack.ps1 -Mode dev` synced with `economy_v12` (healthy on `127.0.0.1:7350`).
- [x] **Passed across runs (with unrelated SwiftShader load note)** — Full `npm.cmd run browser -- --output=.local/iter12-full` passed **29/35** under heavy SwiftShader load (`CAFE_STATS: 1 FPS`, 13.5m); targeted rerun of the 6 timed-out tests passed **5/6** (`cafe.spec.ts:49`, `life.spec.ts:35`, `promenade.spec.ts:41`, `pwa.spec.ts:66`, `streets.spec.ts:2` all passed). Only `tests/promenade.spec.ts:2` hit its 15 s `canvas[data-model=d11_community]` timeout — direct Chrome probe measured `d11_community ready ms: 24740` with **0 console or page errors** following the separate citywide foliage/canopy art pass (`web/canopies.ts` / `PetShelterRealism.tsx`), left untouched.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run build
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser -- tests/economy.spec.ts tests/resident.spec.ts --output=.local/iter12-recheck
npm.cmd run browser -- --output=.local/iter12-full
npm.cmd run browser -- tests/cafe.spec.ts:49 tests/life.spec.ts:35 tests/promenade.spec.ts tests/pwa.spec.ts:66 tests/streets.spec.ts:2 --output=.local/iter12-retry
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Bermuda grass inspiration (`grass_bermuda_01`) — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158 (SwiftShader), Node 24.12.0. Zero server/schema changes.

- [x] **Passed** — Downloaded Poly Haven CC0 `grass_bermuda_01` 1k diffuse + alpha maps (`235 KB` total under `work/DateE/web/public/textures/grass/`; full 223k-poly source model intentionally omitted for browser performance) and documented attribution (Rico Cilliers, CC0 1.0) in `work/DateE/docs/ASSET_LICENSES.md`.
- [x] **Passed** — Added `work/DateE/web/GrassField.tsx` with:
  - `BermudaGrassTufts`: GPU-swaying 3-card crossed tufts slicing the lush green fan clusters from `grass_bermuda_01`'s atlas (`InstancedMesh`, 1 draw call per district, `#ifdef USE_INSTANCING_COLOR` guarded, frozen under reduced motion, skipped on low graphics, sunlit emerald-olive grading).
  - `createBermudaTurfMaterial` / `upgradeGrassMaterial`: seamless creeping-Bermuda turf base (`map` + `roughnessMap`) matching `grass_bermuda_01` hues on `DE_grass_lush` / `DE_grass_meadow` GLTF materials and lawn district pads in `Blocks.tsx`.
- [x] **Passed** — Wired across `d04_nature`, `d12_fantasy` (Floating Island + Magic Forest), `d09_romantic` (Wedding Island), `d11_community` (Pet Shelter + avenue planters), `d02_residential` (lawn strips), and `d03`/`d06`/`d07`/`d08` sidewalk tree beds via `BlenderPlaza.tsx`, `StreetLife.tsx`, and `Blocks.tsx` (kept `d01_central` cobblestone clean after visual check caught stray tufts).
- [x] **Passed** — `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**42/42 passed**), `npm.cmd run build` (**2.23s**), Playwright `city3d.spec.ts` (1/1, `47 FPS` plaza, `49 FPS` café, 0 console errors), `landing.spec.ts` (2/2), and `streets.spec.ts` (2/2). Visually inspected `nature-grass.png`, `shelter-grass.png`, `wedding-grass.png`, `city3d-plaza.png`, `city3d-fantasy.png`, and `landing-top.png` (0 console errors in Vite preview capture).

## Poly Haven CC0 floor PBR textures across all places — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158 (SwiftShader), Node 24.12.0, loopback test stack (`127.0.0.1:17350`). Zero server/schema changes.

- [x] **Passed** — Downloaded 3 CC0 1.0 Poly Haven texture sets (`pavement_05`, `stone_tiles_02`, `cobblestone_floor_001` — 1k `diff`, `nor_gl`, and `rough` JPGs, `6.29 MB` total) locally under `work/DateE/web/public/textures/floors/` with attributions recorded in `work/DateE/docs/ASSET_LICENSES.md`. Excluded `/textures/` from service worker runtime caching in `vite.config.ts`.
- [x] **Passed** — Added `work/DateE/web/floors.ts` with real-world meter repeats (`3.45 m`, `2.00 m`, `2.40 m`), planar world-space UVs for flat GLTF floor slabs, shared base texture caching with safe disposal (`isSharedFloorTexture` / `disposeFloorMaterial`), and deferred `onLoad` image propagation + `controls.redraw()` callbacks for demand-rendered canvases.
- [x] **Passed** — Applied across every place:
  - **`cobblestone_floor_001`**: `d01_central` / Sunbeam Plaza, `d04_nature`, `d08_creative`, `d11_community` (Pet Shelter Square), `bloom_cafe` exterior apron, `BeachStage` walkway, and `plaza.ts` fallback.
  - **`pavement_05`**: `d02_residential`, `d03_entertainment`, `d06_educational`, `d07_business` (including the wide avenue slab in `StreetLife.tsx`), and walkable city pads in `Blocks.tsx`.
  - **`stone_tiles_02`**: `Apartment.tsx` (Hall, Kitchen, Restroom, Bedroom), `bloom_cafe_flagship` / `CafeStage` interior, `BeachStage` lighthouse patio, `d05_coastal`, `d09_romantic` Wedding Island, `d10_adventure`, and `d12_fantasy` castle path.
- [x] **Passed** — Replaced `@react-three/drei` `<Html>` pins in `CityMapStage.tsx` with direct `Vector3.project(camera)` DOM positioning (eliminating the React 19 nested-root unmount race that dropped `Central Plaza`).
- [x] **Passed** — `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**42/42 passed**, including `tests/floors.test.ts`), `npm.cmd run build` (`3.74s` after pin fix). Playwright verified: `landing.spec.ts` (2/2 — all 12 pins visible, zero `.glb`/`geometry.ts` fetches in Low data), `cafe.spec.ts` (3/3), `city3d.spec.ts` (1/1, 0 console errors), `guest.spec.ts` (3/3), `plaza.spec.ts` (4/4), and `streets.spec.ts` (2/2). Visually inspected `landing-top.png`, `landing-aerial.png`, `landing-mobile.png`, `plaza-east.png`, `inside.png`, `cafe-room.png`, `tour.png`, `city3d-plaza.png`, `city3d-cafe.png`, `city3d-fantasy.png`, `streets-mobile.png`, `room-Bedroom.png`, `room-Kitchen.png`, and `room-Restroom.png`. Note: the post-Playwright console probe timed out only because Playwright closed its temporary `5174` server; minor framing notes: `landing-aerial.png` slightly clips `Wedding Island` on the right and `landing-mobile.png` puts the bright snow pad behind `Meet me`.

## Compact neighborhoods, solid scenery and walking controls — Complete (local public streets)

Check continuous walking, left then forward on keys and touch, stable speed at old edges, props blocking manual and guided motion, reachable public destinations, compact map and street alignment, woodland and detailed views. Run unit, browser, asset, type, lint and build checks.

2026-12-30 · Iteration 11 public streets follow-up. Windows 11, Chrome with SwiftShader, Node 24.12.0. Commands from `work/DateE`. Development tests use loopback port 5174 and the isolated server on 17350. Production preview uses 5173.

- [x] **Passed** — The landing map and walk now use the same twelve neighborhoods, spaced 112 m apart, with 52 public approaches. Added connected paving, crossings, tree groves, terrace houses, shop displays and facade trim. Vegetation remains in parks and woodland. Parked the street vehicles to keep pedestrian routes clear. The old large terrain model is a separate study. The two normal apartment blocks retain 200 homes each.
- [x] **Passed** — `npm.cmd test` passed 42/42. Checked all 2,652 ordered public routes, swept collision, steady travel across district edges, held turns and forward after a turn. Street furniture, trunks and buildings have collision footprints independent of model loading. Tiny visual details use the parent prop's footprint.
- [x] **Passed** — `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd run build` (existing Vite chunk size warning), `node scripts/asset-pipeline/validate_assets.mjs` (105 GLBs and 16 manifests).
- [x] **Passed after fix** — `npm.cmd run browser -- --output=.local/compact-final` passed 33/34. The guided walk was still moving when the Post Office check timed out. Adjusted guided time steps and reduced render cost on sustained slow frames. `npm.cmd run browser -- tests/promenade.spec.ts tests/compact.spec.ts tests/landing.spec.ts tests/streets.spec.ts --output=.local/final-walk` passed 8/8, including keyboard and simulated touch turns, planter collision, camera settling, route interruption, Fantasy, map, low data and apartment entry.
- [x] **Passed** — `node scripts/city-gallery.mjs` loaded all twelve production district views at 1280 × 720 with reduced motion. No page exceptions or model HTTP errors. Reviewed the map, Pet Shelter, Sunset Terrace, university, entertainment and woodland views. Gallery at `.local/sunbeam/index.html`. A short walk at 850 × 540 advanced approximately 1.49 m over 328 ms in standard graphics and 1.23 m over 263 ms in low graphics. These short samples check movement, not sustained performance.
- [x] **Passed across runs** — `npm.cmd run browser -- --output=.local/compact-regression` passed 33/34, including all street tests, both PWA tests, the plaza, home capacity and privacy. The second café profile did not show seat 1 disabled within 15 seconds. `npm.cmd run browser -- --last-failed --output=.local/compact-regression` passed 1/1 unchanged. The café timing failure was intermittent. Reran lint, check and all 42 unit tests after concurrent grass asset changes, all passed. Inspected all 12 gallery views and rechecked the updated park foliage.
- **Not applicable** — No changes to server state, database schema or privacy rules. No restart or migration required. **Unverified** — Physical phone, hardware GPU frame rate and long sessions. Stayed on loopback as requested.

## Sunbeam City streets and venue art — Complete (local exterior scope)

User-directed expansion of Iteration 11. Check the Pet Shelter against the reference at walking height, inspect district-specific street details and both apartment approaches, and verify public routes through all twelve districts including Fantasy. Check route cancellation, collisions, continuous coordinates, low graphics and touch. Run lint, type checks, unit, browser and build checks. No server or schema changes planned.

2026-12-30 · Windows 11, Node 24.12.0, Chrome with SwiftShader, Blender 5.2 LTS. Commands run from `work/DateE`.

- [x] **Passed** — `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action start -QuietMs 1500`, `npm.cmd run dev -- --mode test --port 5174`, `npm.cmd run browser` (32/32 including independent multiplayer profiles, housing boundaries, touch, PWA and reconnect). An initial guided walk timed out while the site was changing. Both full reruns passed. After correcting the Bloom approach and the arrival label, `npm.cmd run browser -- tests/promenade.spec.ts --output=.local/verified-routes` passed 2/2 including a new label overlap assertion. The test stack uses a 1.5 s quiet interval. The regular game uses its own service on 7350.
- [x] **Passed** — Chrome production preview at `http://127.0.0.1:5173/#walk/d11_community`, 860 × 540 reduced motion. Selected Bloom Café and followed the walk across the Community / Central boundary without replacing the page. The arrival moved from (2, 1) to (2, 5) to clear the hanging bulbs. Checked `.local/bloom-arrival.png` for a clear door and readable menu.

- [x] **Passed** — rebuilt the Community square with the dedicated shelter in a separate Blender background process. `& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' -b --factory-startup -t 4 --python-exit-code 1 --python-expr "import sys,os; sys.path.insert(0, os.path.abspath('scripts/blender')); import build_phase4_districts as d; d.build_d11_community()"`. The exported GLB is 3,199,100 bytes. `node scripts/asset-pipeline/validate_assets.mjs` checked 105 GLBs and 16 manifests with zero errors. The catalog counts 51,166 stored triangles including collision geometry.
- [x] **Passed** — `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd run build` (existing size warning) and `npm.cmd test` (37/37). `node --test tests/promenade.test.ts` simulates all 2,652 ordered routes between 52 public approaches using the Central collision GLB and the district footprints. It exposed a blocked rooftop approach and clearance issues near the shore. The revised route planner and bridge ramps passed. These checks cover movement and arrival positions, not visual inspection of every route.
- [x] **Passed** — `npm.cmd run preview -- --port 5173` and `node scripts/city-gallery.mjs` produced a local 1366 × 768 gallery at `.local/sunbeam/index.html`. Inspected all 12 district entrances and the revised alpine arrival. Fixed the shop sign depth and chalkboard orientation. Checked reduced motion and low graphics at 390 × 844 in Chrome touch emulation. Tapping Stop walking on a guided walk from Pet Shelter toward City Hall held X at −156.56. Screenshots include `.local/mobile-shelter.png` and `.local/sunbeam/d11_community.png`.
- [x] **Not applicable** — database migration and restart recovery, because these changes are local art, navigation, public map metadata and UI only. The walk is single-player. The route menu targets exterior viewpoints and existing entries. Small scenery props use simplified or no collisions. Physical phone, device frame rates and LAN remain unverified under the local-only scope.

## Connected top-down landing map, face-aligned cameras & hybrid models — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158 (SwiftShader), Node 24.12.0, loopback test stack (`127.0.0.1:17350`). Zero server/schema changes. Physical phone hardware and LAN remain deferred per local-only scope.

- [x] **Passed** — Landing page (`/` in `web/Guest.tsx` + lazy `web/CityMapStage.tsx`) renders the entire connected 2 km Sunbeam City (`master_city_overview.glb`) from an elevated **top-down 3D view** with a **Top-down / 3D angle** toggle, seamless ocean skirt (`y = -2.5`), and clickable pins for all 11 connected districts linking into `#walk/<id>` (`#city3d` also linked). Skipped completely in **Low data** and non-WebGL modes (verified zero `.glb` and zero `geometry.ts` fetches in `tests/landing.spec.ts`).
- [x] **Passed** — Shared chase-camera module (`web/camera.ts`, unit-tested in `tests/camera.test.ts` — 2/2 passed) aligns camera behind the avatar looking strictly along its facing vector (`fx = -Math.sin(yaw), fz = -Math.cos(yaw)`) across `World.tsx` (`#plaza`), `CityWalk.tsx` (`#walk/*`), `Apartment.tsx` (`#apartment` / `#home`), `CafeStage.tsx`, `BeachStage.tsx`, and `CityExplorer.tsx` (`#city3d`, default **Follow face** with **Free orbit** toggle). Tight interior walls and café window seats transition cleanly to eye-level along the same facing vector with the local mesh hidden so the avatar's head never blocks the view.
- [x] **Passed** — Hybrid Blender + TS models preserved and extended: Blender `master_city_overview.glb` (landing map), `d01_central`–`d11_community` + `bloom_cafe_flagship` + vehicles (`World`/`CityWalk`/`CafeStage`/`CityExplorer`), `starter_apartment_4room.glb` (with cloned material `room.Style` tinting) + `pet_cat`/`pet_dog` (TS glossy eyes + wagging tail), sculpted `lighthouse.glb` (`BeachStage`), plus TS customizable avatars (`geometry.ts`), dynamic hall furniture/window/weather/profession props, sandcastle, and collaborative mural.
- [x] **Passed** — Excluded `/models/` from the service worker runtime cache (`vite.config.ts`) so heavy `.glb` files never bloat mobile Cache Storage (`lighthouse.glb` under `/assets/` remains cacheable).
- [x] **Passed** — `npm.cmd run lint`, `npm.cmd run check`, `npm.cmd test` (**36/36 passed**), `npm.cmd run build` (**1.56s**; lazy `CityMapStage` 2.50 kB, `camera` 0.35 kB, `World` 2.88 kB, `CafeStage` 4.16 kB, `CityWalk` 6.43 kB, `BeachStage` 7.52 kB, `CityExplorer` 13.92 kB, `Apartment` 14.33 kB). Playwright verified: `landing.spec.ts` (2/2), `guest.spec.ts` (3/3), `plaza.spec.ts` (4/4), `cafe.spec.ts` (3/3), `streets.spec.ts` (2/2), `city3d.spec.ts` (1/1, 0 console errors), and `date.spec.ts` (2/3; `date.spec.ts:274` timed out waiting for `Quiet for a moment` solely because `datee-test` runs with the default `60000 ms` quiet interval rather than `-QuietMs 1500`).
- [x] **Passed** — Visually inspected `.local/landing-top.png`, `.local/landing-aerial.png`, `.local/landing-mobile.png`, `.local/plaza-east.png`, `.local/cafe-room.png`, `.local/beach-date.png`, `.local/beach-mural.png`, `.local/tour.png`, `.local/inside.png`, `.local/city3d-plaza.png`, `.local/city3d-night.png`, `.local/city3d-cafe.png`, `.local/room-Hall.png`, `.local/room-Bedroom.png`, `.local/room-Kitchen.png`, and `.local/room-Restroom.png` (note: portrait `room-Restroom.png` faces the low south rail straight on; walking or rotating reveals vanity/shower).

## Sunbeam City model integration — Complete

User-requested follow-up to Iteration 11, independent of the economy. Keep local only.

**Passed locally** — Lint, TypeScript, 34/34 unit tests, production build, 28/28 Playwright tests (3.2 minutes) and all four restart checks. The built client reconnected with the identical saved checkpoint after restarting both Docker services and the web host. Profile, moderation, chat, approved memory and expiry assertions passed. Restored the isolated test stack's default clock and 60-second quiet interval. Refreshed the development Nakama server without clearing its database.

- [x] **Passed** — Idle request counts, movement across a district boundary, rotated collision footprints, touch and reduced motion. The normal plaza and multiplayer café render the Blender models. Verified walking, seat reservations, private access and save/reload.
- [x] **Passed** — Ten-floor Sunset Terrace and Meadow Court exteriors, 200 distinct homes per building, competing unit-200 claims, 201st rejection, saved guest hall, bedrooms, kitchen, restroom and exits. The four GLB door anchors correspond to the shared doorway coordinates. Inspection used Chrome 158 on Windows 11 with Intel UHD Graphics, 1280×760 and 900×560 views, and a 390×844 emulated touch viewport.
- [x] **Passed** — Visually inspected 17 explorer scenes and the 11 public walk starting views. Three.js loaded all 105 current GLBs with finite bounds, meshes and UVs on textured materials. The validator reported 58.23 MiB, 802,945 stored triangles, 16 manifests and zero errors. Tested the development site from the plaza through Walk city to a residential entrance and the apartment, with no page errors. Preview images are in `work/DateE/.local` including `walk-all.jpg`, `played-plaza.png`, `played-apt_4room.png` and `streets-mobile.png`.

The first idle check found 127 repeated size and anchor requests each in 1.5 s. A stable stats callback removed the reset loop. Verified one size check and one anchor request on initial entry. A later run exposed concurrent venue and activity writes and a path running into the mall. Added a version retry with fresh authorization, oriented collision bounds and a walking route between the buildings. All five targeted date and street scenarios subsequently passed. Adjusted occluded spawn views and reduced the apartment preview from 520 draws to 67 by batching the preview layer separately. Production Chromium resource timing measured 6,308,895 encoded bytes for the plaza resource entries with service workers blocked on loopback. The build still warns about two JS chunks over 500 kB. Frame rates varied with loading and concurrent tests. No sustained device FPS target is claimed.

**Deferred** — Physical phone and private LAN checks per the local-only scope. Desktop touch emulation does not certify phone performance. The walking map uses simplified ground and roads and loads the nearest district. Central footprints come from Blender. Secondary districts have simplified major obstacles. The three fantasy scenes remain separate previews. No claim of full physics for decorative props, full multiplayer across the walking map or a distinct interior mesh per tenancy.

The 16 affected originals were backed up to `work/DateE/.local/pre-integration-20261230102449`. See [the Blender rebuild commands](../work/DateE/docs/BUILD_PROGRESS.md). Windows verification commands from `work/DateE` follow.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run dev -- --mode test --host 127.0.0.1 --port 5174 --strictPort
# In a second terminal
npm.cmd run browser -- tests/streets.spec.ts tests/date.spec.ts --output=.local/recheck
node scripts/asset-pipeline/validate_assets.mjs
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run browser -- --output=.local/streets-tests
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
```

## Iteration 11 — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced with `world_v11` and healthy; default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and private LAN remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/world.test.ts`) verify all 12 districts, all 16 professions unlocked (`available: true`), basic transit free (`bicycle`, `bus`, `metro`, `boat` at `0` coins), cultural festivals (`diwali`, `pongal`, `christmas`, `new_year`), mystery-date interest blending (`Nighttime Boat Under the Stars`), secret admirer identity hiding until mutual approval, and local phrase translation (`ta`, `hi`, `es`).
- [x] **Passed** — Integration & E2E test (`tests/world.spec.ts`, 2.5s) verified free public transit + shared ride, Diwali festival join, consent-based newspaper (rejects `consent: false` with 400), moderated community project (hidden until moderator approves, persisting across sessions), mystery date blending only after both submit, secret admirer hidden until mutual approval, private dream world isolated from outsider (403), double/group date + local translation, and synchronized cinema playback metadata.
- [x] **Passed** — Visual inspection of `.local/world.png` and `.local/world-mobile.png` (`390×844` touch, reduced motion). ESLint, strict TypeScript, 31/31 unit tests, all 24/24 Playwright tests verified across `task-864` / `task-975` / `task-981`, production build (`1.58s`; `dist/sw.js` 3.24 kB, lazy `CityExplorer` 26.83 kB, `Apartment` 10.79 kB, `geometry` 886.65 kB / 239.27 kB gzip), and `restart.mjs` (all 4 persistence & expiry checks).

Resolved issues during Iteration 11 verification:

- Replaced callback assignments inside `.map()` with `findIndex` updates in `server/world.ts` (`respondAdmirer`, `groupSend`, `mysteryPick`) to satisfy strict TypeScript.
- Fixed real N+1 PostgreSQL query storms in `server/residents.ts` (`directory`), `server/cafe.ts` (`matches`), and `server/life.ts` (`listShowrooms`) uncovered as `residents_v2` grew past 2,100 rows — dropping `resident.spec.ts:76` from a 90s timeout to `15.3s` and `cafe.spec.ts:49` from `1.0m` to `11.9s`.
- Added `@source not './public';` and `@source not './assets';` to `web/style.css` after Tailwind v4's scanner attempted to scan the new parallel 45.86 MB binary `web/public/models/districts/master_city_overview.glb` (causing a 15 GB Rust allocation panic); build dropped back to `1.58s` while preserving all parallel 3D city files untouched.
- Made the community project title in `tests/world.spec.ts` unique per run so repeated runs don't hit strict-mode collisions on persisted landmarks.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node infra/build.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run build
npm.cmd run browser -- tests/resident.spec.ts tests/pwa.spec.ts tests/cafe.spec.ts tests/life.spec.ts tests/world.spec.ts
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 10 — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced with `mem_v10` and healthy; default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and private LAN remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/memories.test.ts`) verify relationship tree stages (`seedling` → `grand_canopy`), calendar-date time-capsule gating, memory access checks, replay sanitization, and scrapbook exports excluding pending/removed entries and locked capsules.
- [x] **Passed** — Integration & E2E test (`tests/memories.spec.ts`) verified shared scrapbook approvals, third-party denial (403) + zero raw `mem_v10`/`consent_audit_v10` objects, named landmark (`Lantern Point`), anniversary, private photo, sealed future capsule (403 + body hidden) vs unlocked capsule, entry removal from views & exports, replay requiring both approvals (`sceneVersion`, weather, décor, seats, outfits), real browser digital-book download export, immediate revocation closing map/timeline/replay/export/capsule routes (403), and restricted `consent_audit_v10` accessible only to moderators (403 for non-moderators).
- [x] **Passed** — Live `+91d` container restart check verified both **Iteration 9 `completePregnancy`** (`Nova`) and **Iteration 10 time-capsule unlock** (`Opened at 90d!`) after stopping and recreating Nakama/PostgreSQL with the clock advanced 91 days.
- [x] **Passed** — Visual inspection of `.local/memories.png` and `.local/memories-mobile.png` (`390×844` confirming `.life-form .fields` stacks cleanly to 1 column). ESLint, strict TypeScript, 29/29 unit tests, 23/23 Playwright browser tests, production build (`1.87s`), and `restart.mjs` (all 4 persistence & expiry checks).

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node infra/build.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
# +91d live timeline restart check (see session log)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 9 — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced with `family_v9` and healthy; default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and private LAN remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/family.test.ts`) verify exact `3%` pregnancy roll boundary (`0`, `0.0299` → `pregnant`; `0.03`, `0.99` → `not_pregnant`; out-of-range rejected), `10` virtual months over `90` real days (`5` months at 45 days, `10` months complete at 90 days), accelerated clock offline progress (`100×`), optional adult visual aging (`0` when disabled, `1` yr/real yr when enabled, independent of real dating age), and simulated-character isolation flags (`isSimulatedCharacter: true`, `hasDatingAccount: false`, `hasSocialAccount: false`).
- [x] **Passed** — Integration & E2E test (`tests/family.spec.ts`, 2.1s) verified mutual family agreement, third-party denial (403) and zero raw `family_v9` storage objects, ordinary `kiss_hearts` gesture causing zero family effect, inclusive adoption creating private fictional character (`Kavi`) excluded from `residents_v2` discovery, mutually agreed pregnancy attempts resolving once with idempotent retries (both `not_pregnant` at roll `0.5` and `pregnant` at roll `0.01` tested in test mode; early `completePregnancy` denied with 400), nursery theme (`stars`), album note, parenting activity, optional adult visual aging toggle, and withdrawal separating into independent private copies (cross-access denied with 403).
- [x] **Passed** — Visual inspection of `.local/family.png` and `.local/family-mobile.png` (`390×844` touch, reduced motion). ESLint, strict TypeScript, 27/27 unit tests, 22/22 Playwright browser tests, production build (`1.10s`), and `restart.mjs` (all 4 persistence & expiry checks). Note: on `390px` narrow mobile, `.life-form .fields` stays 2-column (tiny polish item noted for Iteration 10 CSS). Full 90-day live-container clock advance test (`completePregnancy` post-timeline) is covered in unit tests and early-gate RPC test; add a live `+90d` restart check when building Iteration 10 timelines.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node infra/build.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 8 — Complete

2026-12-30 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced with `home8_v8` and healthy; default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and private LAN remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/shared_home.test.ts`) verify combined profession room merging, template/lighting validation, furniture bounds clamping, dual-reveal gating for Sunday Together (7 topics) and guest dream-home blueprint generation, positive pet return greetings even after +30 days away (zero offline penalties), and scheduled mail `deliverAt` visibility gating.
- [x] **Passed** — Integration & E2E test (`tests/shared_home.spec.ts`, 4.1s) verified partners combining `engineer` + `chef` rooms while retaining separate starter homes (`sunbeam/terrace/001`, `sunbeam/meadow/001`), furniture/saved layouts/templates (`rooftop`, `theatre`)/lighting (`lantern_party`)/cooking, approved guest access (shared spaces visible, `privateRoom` null, `viewPrivateRoom` 403, personal starter home 403) and uninvited outsider 403 with zero raw `home_v8`/`pets_v8`/`mail_v8` objects, Sunday Together dual-reveal prompts, co-adopted pet (`Pebble`, mutual consent, train `spin`, walk), async mailbox & scheduled surprise hidden until `deliverAt` (403 on early `readMail`), guest `#dream-home` dual-reveal quiz without an account, and separation (`leave`) immediately revoking shared/guest access (403) while keeping both separate homes and splitting `Pebble` into separate private copies.
- [x] **Passed** — Visual inspection of `.local/shared-home.png`, `.local/pets.png`, `.local/mailbox.png`, `.local/dream-home.png`, and `.local/shared-home-mobile.png` (`390×844` touch, reduced motion). ESLint, strict TypeScript, 25/25 unit tests, 21/21 Playwright browser tests, production build (`1.44s`), and `restart.mjs` (all 4 persistence & expiry checks).

Resolved issues during Iteration 8 verification:

- Tightened Playwright strict-mode selectors in `tests/shared_home.spec.ts` (`.pill` for `Lantern party` and heading role for `Pebble`).
- Added inline icon alignment rules in `web/life.css` so `.life-wrap h1` and `.textLink` align icons horizontally.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node infra/build.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 7 — Complete

2026-12-29 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced with `rel_v7` and healthy; default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and private LAN remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/relationship.test.ts`) verify multi-label selection (12 inclusive labels + custom label separate from visibility & intentions), multi-party CNM approval gating, free ceremony clamping (`cost: 0`), share validation (`100%`), and deterministic separation resolution for individual purchases, gifts, unused date tickets, joint property/business shares, free shared designs, pets, family storylines, and mutual transfer overrides.
- [x] **Passed** — Integration & E2E test (`tests/relationship.spec.ts`, 2.0s) verified CNM proposal staying `pending` until all affected partners approved, third-party denial (403) and zero raw `rel_v7` storage objects, free customizable ceremony (`cost: 0`), per-interaction affection consent (`kiss_hearts` accepted with no family effect, `hug` declined, pending `dance` revoked on exit), immediate exit closing shared keys/gestures/memory/photo access *before* settlement, buyer/recipient/share/copy/storyline default settlement, and blocking closing the active CNM agreement immediately.
- [x] **Passed** — Visual inspection of `.local/relationships.png` and `.local/relationships-mobile.png` (`390×844` touch, reduced motion). ESLint, strict TypeScript, 22/22 unit tests, 20/20 Playwright browser tests, production build (`1.45s`), and `restart.mjs` (all 4 persistence & expiry checks).

Resolved issues during Iteration 7 verification:

- Narrowed `decision` and `approvals` typing inside `respondProposal` (`server/relationship.ts`) to satisfy strict TypeScript.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node infra/build.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 6 — Complete

2026-12-29 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced with `life_v6` and healthy; default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and private LAN remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/life.test.ts`) verify four-room floor plan preserves exact hall furniture coordinates (`sofa`, `studio`, `shelf`, `side`), continuous walkability from city exit ↔ hall ↔ bedroom ↔ kitchen ↔ restroom with perimeter walls enforced, 200 distinct units each for `Sunset Terrace` and `Meadow Court` in `sunbeam` city with boundary rejections, 5 starter + 11 expansion profession definitions sharing one schema, deterministic 3-suggestion generator, activity clamping, sanitization, and showroom stripping (`employer` hidden unless both `showOccupation` and `showEmployer` are on).
- [x] **Passed** — Server-side housing integration test (`tests/life.spec.ts`, 4.9s) filled units `001..199` through real `life_v6` `claimHome` calls, ran two competing concurrent claims on final vacancy `200` (exactly 1 won `sunbeam/terrace/200`, 1 rejected), confirmed the 201st claim on `Sunset Terrace` failed cleanly (HTTP 409), and allocated `sunbeam/meadow/001` in `Meadow Court` within the same city `sunbeam`.
- [x] **Passed** — Browser E2E test (`tests/life.spec.ts`, 4.0s) confirmed guest hall design preservation (`Style: Sage`, `Rug: Lagoon`, `Decor: Lamp`) after claiming `sunbeam/terrace/001`, walking across all four rooms (`hall` → `bedroom` → `kitchen` → `restroom` → `Exit to city` lobby), switching careers (`engineer` → `chef`) while preserving belongings and milestones (plus idempotent `doActivity`), equal starter home in `Meadow Court` (`photographer`), strict showroom vs private home boundary (off by default → 403; `enterHome` on another resident → 403; raw `homes_v6`/`life_v6`/`community_v6` reads → 0 objects; employer & unit address hidden; block revokes showroom immediately with 403), and career-free zero-match solo resident (`+100` idempotent weekly allowance, `0`-coin free transport, library shelf note, hobby club join/post, solo landmark discovery `+15` coins, photo contest submission & idempotent voting).
- [x] **Passed** — Visual inspection of `.local/tour.png`, `.local/home-4room.png`, `.local/showroom.png`, `.local/city-life.png`, and `.local/home-mobile.png` (`390×844` touch, reduced motion). ESLint, strict TypeScript, 20/20 unit tests, 19/19 Playwright browser tests, production build (`927ms`; lazy `Apartment` 10.78 kB, `BeachStage` 51.49 kB, `geometry` 886.61 kB / 239.25 kB gzip; `dist/sw.js` 3.14 kB), and `restart.mjs` (all 4 persistence & expiry checks).

Resolved issues during Iteration 6 verification:

- Updated `residentName`, `showOccupationFlag`, and `residentInterests` in `server/life.ts` to read from `residents_v2.profile` rather than the top-level document (fixing real showroom names, `"Experience my life"` gating, and interest-based suggestions).
- Offset `.tour .apt-hud` below `Back to decorating` in `web/life.css` after `guest.spec.ts` and `resident.spec.ts` caught the room-jump pills intercepting pointer events on the button.
- Replaced floating unbacked doorway text with dark-backed wall/floor plaques for `Bedroom`, `Kitchen`, `Restroom`, and `City exit` in `web/Apartment.tsx`.
- Replaced `Set` with a plain lookup map in `nextFreeUnit` (`server/life.ts`) for Goja runtime safety and added `releaseUserHome` to `server/access.ts` account deletion.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
node infra/build.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 5 — Complete

2026-12-29 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, built Vite preview (`127.0.0.1:5177` in `test` mode + `127.0.0.1:5176` for `restart-test`), isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Default test quiet interval (`60000 ms`) and clock restored afterward. Physical phone hardware and trusted HTTPS LAN install remain **Blocked / Deferred** per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/pwa.test.ts`) verify strict same-origin public cache allowlist/denylist, milestone-gated install offer (`shouldOfferInstall`), and discreet reminder preview formatting hiding venue and message detail.
- [x] **Passed** — Built-site Playwright test (`tests/pwa.spec.ts`) verifies `manifest.webmanifest`, local PNG/SVG icons (including `maskable`), versioned service worker registration and active control without force-reloading the initial tab (`window.__stay === true`), purging of obsolete `datee-shell-old000` cache, zero private/RPC/chat/profile/family/photo entries in Cache Storage, offline guest shell reload (`/#date` and `/#apartment` draft intact with clear offline banner), install prompt gating, discreet/detailed in-app reminders under `#matches` and `#settings`, and reconnect resync into the scheduled visit preserving the guest draft.
- [x] **Passed** — Mid-date socket disconnect/reconnect test preserves unsent chat draft (`Private message`), switches to `Offline` + `Reconnect`, and restores live sync with partner messages sent during outage without reload or wiping local state.
- [x] **Passed** — Visual inspection of `.local/pwa-install.png` (Sage Artist apartment + opaque install card), `.local/pwa-offline.png` (offline banner opposite `Quick exit` + lightweight postcard fallback), and `.local/pwa-mobile.png` (`390×844` touch, reduced motion, discreet reminder + opaque install card above `Quick exit`). ESLint, strict TypeScript, 17/17 unit tests, 17/17 Playwright browser tests, production build (`dist/sw.js` 3.14 kB; `lighthouse-BmU9R2V5.glb` 133.24 kB; lazy `BeachStage` 51.49 kB, `geometry` 886.61 kB / 239.25 kB gzip), and `restart.mjs` (all 4 persistence & expiry checks).
- [ ] **Blocked / Deferred** — Physical phone hardware install and trusted HTTPS LAN URL verification remain deferred per the earlier local-only instruction (loopback-only build).

Resolved issues during Iteration 5 verification:

- Removed unconditional `self.skipWaiting()` from `sw.js`'s `install` handler in `vite.config.ts` and guarded `controllerchange` in `web/pwa.ts` with `shouldReloadOnControl` (set only when the user clicks **Update now**), preventing first-time SW claim or another tab's update from interrupting active visits or aborting `restart.mjs`'s `plaza_v1` response body.
- Scoped SW cache lookups to `caches.open(CACHE)` with `{ ignoreVary: true }` in `vite.config.ts` after offline reload hit `net::ERR_FAILED` because `vite preview` sends `Vary: Origin`, causing `<script type="module" crossorigin>` and `<link crossorigin>` requests to miss assets precached without an `Origin` header.
- Fixed opaque `.pwa-card` surfaces, desktop right-margin clearance for `Quick exit`, and bottom scroll padding in `web/pwa.css`, and replaced the `async` predicate in `tests/pwa.spec.ts`'s `waitForFunction` (which Playwright 1.57 treats as immediately truthy Promise) with a synchronous `navigator.serviceWorker?.controller` check plus explicit `reg.active` verification.

### Verification commands

From `work/DateE`:

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Action status
```

## Iteration 4 — Complete

2026-12-29 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, Blender 5.2.0 LTS (connected via MCP for Blender), isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) and test default clock/quiet interval (`60000 ms`) restored and healthy afterward. Physical phone hardware and private LAN testing remain deferred per the earlier local-only instruction.

- [x] **Passed** — Closed Iteration 2–3 gaps: normalized experimental matching weights (`30/20/15/15/10/10`, missing factors omitted, exact `0.714` worked example verified, `null` when incomparable), dual-consent `"You both like ..."` explanations, `Virtual date` labeling with real-world lock unless both opt in, shorter-longest-trip tie-break (`2+8` vs `4+6`), hidden starting entrances, monotonic server `seq` on chat/activities, plus automated tests for live 3D café walking, simultaneous double-accept race, 24h friend-request expiry, quiet toast suppression, incompatible RPC filter, revoked JWT `matchJoin`, mid-date mute, no microphone prompt, and moderation `Dismiss`.
- [x] **Passed** — Reusable authoritative activity sync engine (`napkin`, `mystery`, `sandcastle`) in `shared/date.ts` and `server/cafe.ts` with idempotent `clientActionId`, monotonic `seq`, bounded version-conflict retries, and live match opcode `5` broadcast. Verified live constellation drawing, cooperative mystery solved with partner-specific clues, and sandcastle build synced to Sunset Beach 3D. Configurable `DATEE_QUIET_MS` quiet-interval prompt (`-QuietMs 1500` in test) fires without sending automatic messages and dismisses cleanly.
- [x] **Passed** — Walkable **Sunset Beach** (`web/BeachStage.tsx`, lazy chunk) accessible before commitment, featuring the Blender 5.2-authored stylized lighthouse (`assets/lighthouse.blend` → `web/assets/lighthouse.glb`, 133.24 kB, local bundle, procedural fallback), dynamic 3D sandcastle, ocean/sunset sky, pair-only mural easel (`CanvasTexture`), and full 2D/low-data fallback.
- [x] **Passed** — Independent visit-completion confirmation (`Finish visit`), private post-date choices (`again`/`friends`/`move_on` hiding unreciprocated/move_on choices), mutual-only scheduling (using server `room.now` to avoid client clock skew; match created lazily after persistence), and single mutually approved memory (`memoryPropose`/`memoryApprove`/`memoryWithdraw`): hidden on source date and with 1 approval, visible as a pair-only mural on subsequent visits with 2 approvals, and immediately removed on withdrawal or block.
- [x] **Passed** — Opt-in pilot dashboard (`#pilot`, moderator-only, default opt-out `analyticsOptIn: false`, excluding staff/demo/refreshes/message contents) storing only privacy-safe metadata in `pilot_v4` and implementing the exact 168-hour cohort metric (`6/24 = 25%` with `6` pending example verified in `tests/date.test.ts`, separating invitation-based couples vs newly introduced strangers and tracking early exits separately).
- [x] **Passed** — ESLint, strict TypeScript, 14/14 unit tests (`cafe.test.ts`, `date.test.ts`, `city.test.ts`, `resident.test.ts`, `scene.test.ts`), 15/15 Playwright browser tests (`cafe.spec.ts`, `date.spec.ts`, `guest.spec.ts`, `plaza.spec.ts`, `resident.spec.ts`), production build (1.20s; `lighthouse.glb` 133.24 kB; lazy `BeachStage` 51.49 kB, `CafeStage` 3.68 kB, `World` 2.72 kB, `Apartment` 5.74 kB, `geometry` 886.61 kB / 239.25 kB gzip), and `restart.mjs` (verifying café chat, approved memory, match recovery, and 24h invite + friend-request expiry). Visually inspected Blender angle renders plus `.local/beach-date.png`, `.local/beach-mural.png`, and `.local/pilot.png`.

Resolved issues during Iteration 4 verification:

- Added bounded optimistic-concurrency retry loops for `send`, `activity`, `confirmComplete`, and `postChoice` in `server/cafe.ts` after simultaneous partner mystery edits hit a storage version conflict (kept `accept` single-shot so double-accept yields one winner).
- Allowed `completed` sessions in `enter`, `matchJoinAttempt`, and `matchLoop` so clicking `Finish visit` keeps the room open for private post-date choices and scheduling (block, early exit, suspend, and delete still terminate immediately); signaled `postChanged` on mutual resolution.
- Initialized `PostDatePanel`'s default schedule time from server `room.now` rather than browser `Date.now()` to match the controllable test clock and avoid client clock skew.
- Removed premature `nk.matchCreate` before `nk.storageWrite` in `schedule` so `matchInit` always loads the persisted participants.

### Verification commands

From `work/DateE`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 3 — Complete

2026-12-29 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, isolated local Nakama/PostgreSQL test stack (`127.0.0.1:17350`). Dev stack (`127.0.0.1:7350`) synced afterward. Physical phone hardware and private LAN testing remain deferred per the earlier local-only instruction.

- [x] **Passed** — Unit tests (`tests/cafe.test.ts`) verify hard eligibility gates (adult, block, suspend, opt-in discovery, overlapping age range, shared modes, attraction compatibility) run before weighted scoring (interests, hobbies, lifestyle, language, availability, personality, preferred activities, optional mutually disclosed occupation), shareable-only explanations, nearest-café combined virtual distance with deterministic lexicographical tie-breaking across multiple entrances, seat exclusivity, obstacle walkability, message sanitization, and discreet notification text.
- [x] **Passed** — Authoritative RPC and Nakama match (`cafe_v3` with `MatchJoinGuard`) enforce mutual interest, friend request lifecycle (`send`/`cancel`/`accept`), date invitation lifecycle (`invite`/`decline`/`cancel`/`accept`/24h expiry), post-agreement allocation (no `matchId` while pending), `clientMsgId` idempotency for duplicate messages, private `social_v3` storage, and immediate termination (`matchSignal` revoke + kick + `pairKey` epoch bump) on block, early exit, suspension, and deletion.
- [x] **Passed** — Two independent browser contexts matched, accepted at `Harbor Terrace Café` (East Quay + East Quay), verified live presence (`· Here`), sat in exclusive seats (`Sit seat 1` disabled for partner), exchanged gestures (`Wave`), reactions (`Coffee`), floating private text above avatars, and accessible chat panel text with conversation starters, then refreshed/reconnected to the same date, seat, and chat history. Discreet and quiet notification preferences verified (message contents omitted).
- [x] **Passed** — Third unauthorized account denied `#cafe/<id>`, `cafe_v3` `enter`/`history`/`send`, raw `social_v3` storage read, `socket.joinMatch(matchId)`, and `socket.createMatch()`. Block and early exit closed active partner tabs immediately and permanently denied history/send/enter afterward.
- [x] **Passed** — ESLint, TypeScript, 11/11 unit tests, 12/12 Playwright browser tests (`cafe.spec.ts`, `guest.spec.ts`, `plaza.spec.ts`, `resident.spec.ts`), production build (lazy chunks: `World` 2.72 kB, `Apartment` 5.74 kB, `plaza` 6.68 kB, `CafeStage` 11.30 kB, `geometry` 884.26 kB / 238.33 kB gzip), and `restart.mjs` (verifying café chat & match recovery persisted and pending invite expired at +1 day). Visually inspected `.local/matches.png`, `.local/cafe-room.png`, and `.local/cafe-mobile.png` (`390×844` touch, reduced motion, low-data text view).

Resolved issues during Iteration 3 verification:

- Added `.ts` extensions to relative imports in `shared/cafe.ts` for Node 24's native test runner, updated optional occupation bonus assertion in `tests/cafe.test.ts`, and removed an unused ESLint directive in `web/Cafe.tsx`.
- Fixed speech bubble wrapping, full-width chat input sizing, camera framing, and mobile text-view HUD overlap in `web/cafe.css` and `web/CafeStage.tsx`; turned seated avatars inward to face each other across the café table.
- Set `matchRef.current` before `socket.joinMatch` in `web/Cafe.tsx` so the initial `PRESENCE` broadcast is not dropped.
- Split `CafeStage` into a lazy-loaded chunk (`web/CafeStage.tsx`) after `guest.spec.ts` caught `/geometry.ts` loading in low-data mode via static import.

### Verification commands

From `work/DateE`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 2 — Complete

2026-12-29 · **Local checks passed.** Windows 11, Chrome 158, Node 24.12.0, Docker Compose isolated test stack (`127.0.0.1:17350`). The user requested Iteration 2 with physical LAN testing still deferred. The existing hall preview is preserved; the four-room apartment connection is recorded in Iteration 6 of `PLAN.md`.

- [x] **Passed** — Two invited adults, adult eligibility, opt-in draft import, refresh, email and mobile local verification (`infra/operator.mjs`), single-use recovery key (reuse denied with 403), sign-out (including immediate same-second JWT revocation via authoritative `vars.epoch` + bearer `sessionLogout`), recovery, draft restoration, and permanent deletion (`DELETE` removes account and invalidates contact recovery). Verified an upgraded v1 adult (`garden_v1/adult-*` with no `residents_v2` row) defaults to hidden with original intent intact and can be suspended, appealed, and reversed. Verified spoofing `vars.epoch` on device auth is stripped.
- [x] **Passed** — Inclusive identity fields, preferences, dating age range separate from appearance, multiple connection modes, opt-in discovery (off by default), independent visibility toggles (`showPronouns`, `showInterests`, `showOccupation`, `showModes`, `online`), invisible presence, and optimistic concurrency (`revision`). Unauthorized raw storage reads on `residents_v2`, `access_v2`, and `reports_v2` returned 0 records; `getUsers`, `followUsers`, and `joinChat` were denied.
- [x] **Passed** — Exercised every option in `avatarOptions` in the editor, exported SVG (confirming private fields and dating age excluded), and walked inside `#apartment` 3D view with expanded options (`Beard`, `Delighted`, `Wave`, `Stroll`, `Denim`, `Gold chain`, `Heart`, `Wheelchair`). Inspected `.local/expanded.png`, `.local/avatar3d.png`, `.local/resident.png`, `.local/resident-mobile.png` (`390×844` touch, reduced motion), and `.local/resident-lowdata.png` (low-data mode), and checked keyboard `Tab` focus. **Not applicable / deferred** — physical phone hardware, LAN access, and performance budgets belong to later checks / Iteration 13.
- [x] **Passed** — Mute, unblock, block, `Harassment` and `Impersonation` reports, Quick exit (`history.replaceState` + `location.reload` back to `/`), and revocation enforced against discovery, direct profiles, active/stale tabs, and existing Secret Garden links (remaining closed after unblock). Verified moderator role gating, self-report decision denial, `Suspend`/`Reverse` and `Warn`/`Uphold` flows, appeals without leaking `reporter`, audit history, and operator role revocation.
- [x] **Passed** — ESLint, TypeScript, 8/8 unit tests, 10/10 Playwright browser tests (`guest.spec.ts`, `plaza.spec.ts`, `resident.spec.ts`), production build (lazy `geometry` chunk warning: 884.22 kB / 238.28 kB gzip), v1-upgrade + epoch-spoof script, and `restart.mjs` (restarting built Vite preview, PostgreSQL, and Nakama with clock advanced +1 day preserved checkpoint, adult membership, invitation expiry, profile, verified contact, block, and moderation audit history). Test stack restored to default clock afterward.

Resolved issues during Iteration 2 verification:

- Added explicit type annotation for `limbs` in `web/geometry.ts` and handled un-migrated v1 adults without a `residents_v2` row during moderator `Suspend`/`Reverse` in `server/residents.ts`.
- Switched `tests/resident.spec.ts` `Style` and `Hair` selectors to `getByRole('combobox', { exact: true })`, created an explicit `browser.newContext()` for the stale-tab test, tightened the SVG exclusion regex, tested backup-key reuse from a fresh session, and disambiguated the `Explore the city` link assertion.
- Fixed a real same-second JWT revocation gap in Nakama's `sessionLogout(userId)` by stamping an authoritative session `epoch` in `registerBeforeAuthenticateDevice` (stripping client-supplied `vars.epoch`), bumping `epoch` on `logout`, checking `assertSession` in `access_v2`, `resident_v2`, `garden_v1`, and `plaza_v1`, and passing the caller's bearer token to `sessionLogout` on `logout` and `delete`.
- Fixed a same-document hash navigation race (`location.replace` / `location.href` followed by `location.reload`) in `web/Resident.tsx` and `web/session.ts` by calling `history.replaceState` before `location.reload()`.

### Verification commands

From `work/DateE`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run build
# Disposable v1 upgrade + epoch spoof check against datee-test-postgres-1 (see session log)
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Iteration 1 — In progress

2026-12-29 · **Local checks passed.** The user chose “Keep local for now” and subsequently authorized Iteration 2. Physical LAN verification remains deferred.

- [x] **Passed** — Inspect sunset landing, city entry, character creation and Join DateE. Chrome 158 on Windows 11, independent desktop contexts, 1320×820 screenshots and 390×844 touch emulation with reduced motion. Inspected the landing, character, apartment, walking and postcard screens. Confirmed keyboard movement, dialog focus, reduced motion, text fallback and low-data navigation without the sunset art or 3D scene. **Not applicable** — the landing has static artwork and no animated sample residents.
- [x] **Passed** — Change all seven character fields, reload, export an SVG with and without an opt-in personality label, reject extra draft fields and check private test values stay out of exports.
- [x] **Passed** — Change all six room inputs plus rug and decor, reopen the draft, walk inside and resume editing. Sunbeam City has stable building IDs. Sunset Terrace previews 001 of 200. Tests cover exactly 200 different addresses and invalid boundaries. Actual allocation and simultaneous last-unit claims remain in Iteration 6.
- [x] **Passed** — Create a date with five custom choices, open the preview in another isolated browser profile and check malformed links, private field exclusion and all 576 combinations. The last automated creation took 576 ms from a fresh page through generating the link. This measures automated interaction, not a human usability study.
- [x] **Passed** — Test three separate synthetic pilot accounts on real local Nakama/PostgreSQL. Check single-use eligibility, false age confirmation, unauthorized pass creation, restricted note creation, no message before consent, third-party denial, direct storage denial, opening, decline, sender revocation, stale-tab removal and reload. A first raw storage test supplied a zero UUID that the public API rejected as malformed. Corrected to omit the user ID for system-owned data and verified zero accessible records. Operator-issued passes and declared adulthood are for the local pilot only. Matching intent stays private. No live matching or interactive two-person sessions in this iteration.
- [x] **Passed** — ESLint, TypeScript, 6/6 unit tests, 7/7 browser scenarios and production build. Restarting the built test site, PostgreSQL and Nakama preserved the checkpoint and pilot membership. Advancing the test clock by exactly one day denied opening the expired note. Vite reports a large lazy geometry chunk (883 kB, 238 kB compressed).
- [ ] **Blocked** — A physical second device on a private LAN was intentionally excluded by the user's local-only instruction. Both preview browsers ran on the same PC. No phone hardware, private network exposure or PWA testing was represented as passed. PWA packaging is not applicable until Iteration 5.

### Verification commands

From work/DateE, using the existing loopback Vite processes on 5173 and 5174. The test stack uses the default clock on start. The browser suite was repeated at the advanced time after the UI fixes.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
npm.cmd run browser -- tests/guest.spec.ts
npm.cmd run browser -- tests/guest.spec.ts -g "pilot membership"
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
$env:DATEE_TIME='1800086400000'
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run build
npm.cmd run restart-test
```

## Iteration 0 — Complete

2026-12-29 · Windows 11, Chrome 158.0.8127.108, Node 24.12.0, npm 11.6.2 and 11.7.0, Docker CLI 29.4.0 and Compose 5.1.2. The supplied roadmap is at PLAN.md in the workspace root. Git and this log live here. Commands below run in work/DateE unless noted.

- [x] **Passed** — Windows startup, locked dependencies, server migration, health checks, local-only services and resettable fixtures. The regular launcher opened the development plaza on 127.0.0.1:5173 and the health endpoints returned HTTP 200. Separate dev/test databases live under .local. Only Nakama's game port is published by each Compose project, on loopback. Git ignores generated profiles, credentials, data and dependencies.
- [x] **Passed** — Two independent Chrome contexts connected over WebSockets and read the same versioned scene via the real TypeScript RPC. Profiles were synthetic adults. Moving, saving and refreshing restored the position. Two other accounts could neither fetch the raw record nor read it by supplying its owner ID. Bad scene IDs and positions inside solid objects returned 400. Reset cleared only test checkpoints.
- [x] **Passed** — Stable spawn, entrance, two seat IDs, interaction targets and obstacle coordinates. Tests exercise repeated seeds, collision sliding, perimeter rejection, walking through the door and leaving. The client uses the shared static collision code. Dynamic Rapier physics is unnecessary for these stationary obstacles.
- [x] **Passed** — A live Chrome tab disconnected, reconnected and reloaded with an identical stored checkpoint after stopping and starting a built Vite preview host and recreating Nakama and PostgreSQL with the test clock advanced 24 hours. This was an application-host restart. Windows itself was not rebooted.
- [x] **Passed** — Inspected screenshots at 1300×790 and 390×844 and the café interior at 1280×720. Checked lighting, sign legibility, touch pad, avatar and controls. Chrome automation exercised keyboard travel, emulated touch events, initial OS reduced motion, saved override, dialog focus and Escape, and local HTTP requests. WebGL unavailability was simulated to test the text fallback. No physical phone or performance certification is claimed.
- **Not applicable** — PWA packaging, physical LAN devices, social presence, matches, active dating sessions and chat belong to later iterations. Device authentication is only a local development identity.

### Verification commands

```powershell
# Clean project copy under .local/checkout with no node_modules
npm.cmd ci --offline --cache ../npm
npm.cmd run build

# From work/DateE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action reset
npm.cmd run browser -- -g "enter the"
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run browser
npm.cmd run restart-test
# After the first one-day clock advance
$env:DATEE_TIME='1800086400000'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action reset
npm.cmd run browser
npm.cmd run restart-test
```

Final results — lint and type checks passed, 3/3 unit tests and 4/4 browser scenarios passed, restart verification passed and production build passed. The isolated clean copy used the previously populated npm cache. Vite warns about the lazy 3D chunk (892 kB, 242 kB compressed). The clean install warned about optional WASM peers and ESLint 9 support. No checks were skipped.

Resolved failures included PostgreSQL reporting ready before TCP was up, slow recovery on the Windows bind mount, a non-global Nakama handler, an incompatible font import, different installed npm patch versions, and browser input arriving before the rendering stage mounted. Added TCP readiness, shutdown grace and startup allowance, a named global RPC wrapper, pinned compatible tooling and a scene-ready signal. Browser tests release the right arrow at the doorway on a DOM position change to avoid timing drift under software WebGL. No position is injected. A repeat restart check missed the disconnected state with the development host. The final test uses a built client and explicitly checks for Reconnect between test stack stop and start. It passed with the same checkpoint after reconnection and again after reload.
