# DateE — Autonomous 3D City Build Progress

**Updated:** 2026-12-30  
**Blender Version:** Blender 5.2.0 LTS (`fbe6228777e7`)  
**Workspace Root:** `C:\Users\ffmou\Desktop\plans\DateE\work\DateE`

## Playable city integration

The plaza and multiplayer café load the local district and flagship exports. The server supplies movement, seat and save coordinates. The plaza has a procedural fallback and the indoor camera cuts away the façade. Open **Walk all districts** on the landing page to explore all 12 neighborhoods. Choose **Walk to…** to follow a path to any of 52 stops. WASD, arrows, the touch pad and Stop walking interrupt guidance. The district selector provides optional quick travel. Nearby districts load at fixed map coordinates and share one terrain. The 3D City Explorer still offers individual model previews.

The central collision export supplies oriented building boxes. The public walk combines these with static building and prop footprints in shared/scenery.ts and shared/streets.ts. Four-metre lookup cells keep collision queries local. Terraced houses and forest trunks share their placements with the renderer. The guide checks the same barriers with additional clearance. Vehicles park alongside the streets. Boats stay on inaccessible water. The camera checks architectural footprints separately so flowers and low furniture do not force sudden zooms. The street walk remains solo and multiplayer dates retain server access checks.

Sunset Terrace and Meadow Court use ten-floor exteriors. The server assigns 200 distinct addresses per building. Only one four-room model is loaded when needed. A separate preview layer lets the game use the resident's own hall. The two doorways at the sides of the hall lead to the bedroom and kitchen. The restroom opens directly from the hall.

Run the following from `work/DateE` after backing up the corresponding editable scenes, exports, previews and manifests. These scripts regenerate just the apartment and the three revised districts. Use Blender 5.2 LTS on this Windows workspace.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python scripts/blender/build_home.py
& $blender --background --factory-startup --python-exit-code 1 --python-expr "import sys,os;sys.path.insert(0,os.path.abspath('scripts/blender'));import build_phase4_districts as d; d.build_d02_residential();d.build_d08_creative();d.build_d11_community()"
node scripts/asset-pipeline/validate_assets.mjs
```

See [the regenerated asset inventory](ASSET_CATALOG.md) for current sizes and [the local verification log](../../../docs/iteration-status.md) for the latest tests. The phase figures below describe the original export pass.

## Connection & Workflow Note
- Live Blender MCP port (`localhost:9876`) was verified at session start (`up_to_date: true`, `protocol_version: 23`, `addon_version: [2, 12]`, `lighthouse.blend` backed up to `assets/blender/master/backup_lighthouse.blend`). After the session server restart, MCP returned `Could not connect to Blender at localhost:9876`, so all generation, rendering, and glTF 2.0 export ran deterministically via `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe --background --python ...` using the exact same Blender Python API (`bpy`/`bmesh`/`mathutils`). No external paid APIs or third-party asset downloads were used.

## Phase Status
| Phase | Status | Artifacts & Evidence |
| --- | --- | --- |
| Phase 1 — Foundation (Master Plan, Terrain, Coast, Mountains, Roads, Generators, Materials) | **Complete** | `assets/blender/master/datee_master_city.blend`, `assets/blender/generators/*.py` (6 modules), `scripts/blender/datee_city_plan.py`, `master_city_overview.glb` (6.69 MB, 92 nodes, 85.4% reduced from 48.08 MB), `chunks_128m.json` (256 chunks = 16×16 × 128 m), 4 mood renders (`master_aerial_day/sunset/night.png`, `master_bay_golden.png`) |
| Phase 2 — First Playable (Central Plaza, Flagship Bloom Café, Browser Viewer) | **Complete** | `assets/blender/districts/d01_central.blend`, `assets/blender/interiors/bloom_cafe_flagship.blend`, `d01_central.glb` (5.57 MB), `bloom_cafe_flagship.glb` (0.95 MB), `d01_central_collisions.glb` (16.6 KB), 33 anchors (`bloom_cafe_anchors.json`), 6 renders (`d01_aerial_golden`, `d01_street_day`, `d01_eyelevel_sunset`, `d01_street_night`, `d01_interior_cafe`, `d01_interior_window_pair`), live `#city3d` React Three Fiber viewer (`web/CityExplorer.tsx`) |
| Phase 3 — Modular Asset Libraries (Cafés, Housing, 16 Professions, Props, Vegetation, Vehicles, Pets) | **Complete (base modular library)** | `cafe_variants_8.blend` (8 café styles), `residential_archetypes.blend` (13 housing archetypes incl. 200-unit `Sunset Terrace` & `Meadow Court`), `profession_modules_16.blend` (all 16 professions), `starter_apartment_4room.blend` (4 rooms), `vegetation_library.blend` (8 species × LOD0/LOD1 + rocks/planters), `furniture_and_memory_library.blend` (18 items incl. 4-stage relationship tree), `transportation_fleet.blend` (13 vehicle types with wheel/rotor pivots), `pets_library.blend` (dog/cat/rabbit base rigs) |
| Phases 4–5 — Districts 02–11 | **Complete (editable district scenes & GLBs; minor polish noted below)** | `d02_residential.blend`..`d11_community.blend`, matching GLBs (0.51 MB–9.73 MB each), manifests, and preview PNGs |
| Phase 6 — District 12 Fantasy | **Complete (3 public landmarks)** | The castle, forest and station GLBs from `web/public/models/experiences/` share one walkable hill district at Blender XY (224, 112). Private dream sessions keep their existing permissions. |
| Phase 7 — Optimization, Validation & Browser QA | **Complete for current scope** | `merge_by_material` O(N) `bmesh` export pass, `validate_assets.mjs` (**105/105 GLBs, 55.53 MB combined, 762,393 tris, 16 manifests, 0 errors**), `docs/ASSET_CATALOG.md`, `tests/city3d.spec.ts` passing in Chromium with **0 console errors** |

## Original explorer performance (`#city3d`)
- **Hardware / Browser:** Windows 11, Intel(R) UHD Graphics (driver `31.0.101.4255`), Chromium via Playwright (`tests/city3d.spec.ts`).
- **Measured telemetry** (reported directly from Three.js `gl.info.render` and frame counter — not estimates):
  - Central Plaza (`d01_central.glb`): **45 FPS**, 183,074 tris (shadow+color pass), 384 draw calls, 5,700.4 KB.
  - Flagship Bloom Café (`bloom_cafe_flagship.glb`): **55 FPS**, 47,426 tris, 106 draw calls, 973 KB.
  - Fantasy Floating Islands (`fantasy_floating_islands.glb`): **60 FPS**, 21,844 tris, 34 draw calls, 814.2 KB.
- Note: RTX 3050 desktop and physical mobile device benchmarks were not available in this session.

## Checks & Known Polish Items (Recorded Honestly)
- **ESLint:** Passed (`npm.cmd run lint`, exit 0).
- **TypeScript (`tsc`):** Pre-existing unrelated error in `server/world.ts(300,70)` (`Property 'result' does not exist on type 'never'`); not touched per non-interference policy. Zero errors reported in `web/CityExplorer.tsx`, `web/main.tsx`, `web/City.tsx`, or `tests/city3d.spec.ts`.
- **Visual defects resolved during QA:**
  - Inland flooding in `d02_residential` / East pocket → fixed via inland floor clamp (`>= 4.6 m`) in `datee_city_plan.py`.
  - Unsubdivided roads clipping terrain → fixed via `_subdivide_polyline` draping over `terrain_height()`.
  - Solid teal backing blocking Bloom Café storefront windows → replaced with hollow 4-bar frame and clear glass.
  - Box-projected UV tiling on sign/menu/art → replaced with planar `[0..1]` UV mapping (`fit_front_uv=True`) + programmatic chalk menu & herringbone cobble textures.
  - Inverted Welcome Arch voussoirs, missing roof pergola girder beams, backwards window chairs, and outward-facing café wall artwork → all fixed and visually re-verified.
  - Cable car tower spacing fixed in `build_phase1_master.py` (`idx % 5 == 0`) and Japanese gable ridge rotated 90° in `datee_arch_gen.py` (for next full district rebuild).
  - Stale `Near: bloom.exit` badge and flat night sign washout fixed in `web/CityExplorer.tsx` + warm interior café point lights added.
- **Open polish items for future expansion passes:**
  1. The amphitheater steps now narrow toward the top. The creative district sculpture stands on a stone plinth. Both scenes and the residential district were rebuilt.
  2. The residential rebuild includes the Japanese ridge rotation. The separate café library and master overview still need regeneration for the ridge and cable-car spacing changes.
  3. Additional accessibility and performance testing on physical mobile hardware remains open.
  4. Expand secondary districts (e.g., full interior dressing for additional cafés, roller coaster track spline, underwater restaurant, festival decoration packs, moon/prehistoric/dream-world fantasy realms) and add higher-detail pet eyes/sculpting and Rapier physics collider binding for the GLB collision proxy (`d01_central_collisions.glb`).
  5. Optional compression pass (Meshopt/Draco + KTX2) for mobile target optimization once `DRACOLoader` local WASM assets are wired into Vite.
