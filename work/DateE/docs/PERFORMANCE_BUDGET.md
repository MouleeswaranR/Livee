# DateE — Performance Budgets & Measured Results

## Engineering Targets (`PLAN.md`)
- **Landing load**: `< 3,000 ms`
- **Initial interactive 3D payload**: `< 10 MB` (stream nearby districts, including Fantasy assets on approach)
- **Frame rate targets**: `60 FPS` desktop (RTX 3050 4 GB VRAM reference), `~30 FPS` mobile with `10–20` visible nearby avatars (representative mobile hardware test still required before claiming mobile FPS)
- **Low-data mode**: `0 B` GLB and `0 B` heavy geometry downloads
- **Offline / privacy**: `0` external runtime requests; guest shell available offline via versioned `/sw.js`

## Measured Results (2026-12-31)
- **Environment**: Windows 11, Chrome (SwiftShader software WebGL), `1280×720`, `reducedMotion: reduce`, loopback `127.0.0.1:5181` (built `dist/`, service worker blocked for cold byte measurement; separate SW-enabled offline check confirmed guest shell).
- **Command**: `node scripts/perf-audit.mjs` (writes `.local/perf-report.json`).

| Route | Load Time | Total Transfer | GLB | Textures/Media | JS | External Requests | Target Check |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/` (landing top-down 3D) | `1,090 ms` | `3.91 MB` | `0 B` | `2.40 MB` | `1.47 MB` | `0` | Pass (`< 3s`, `< 10 MB`) |
| `/ (low-data)` | `216 ms` | `638.3 KB` | `0 B` | `70.1 KB` | `523.8 KB` | `0` | Pass (`0 B` GLB / geometry) |
| `/#plaza` | `1,857 ms` | `11.12 MB` | `5.57 MB` | `4.07 MB` | `1.45 MB` | `0` (2 loopback `:7350`) | Pass (`9.64 MB` 3D media `< 10 MB`) |
| `/#walk/d01_central` | `2,213 ms` | `13.15 MB` | `5.58 MB` | `6.02 MB` | `1.48 MB` | `0` | Noted (`11.60 MB` incl. 1k PBR floors + `sunset.png`) |
| `/#apartment` | `1,926 ms` | `4.06 MB` | `432.9 KB` | `2.14 MB` | `1.46 MB` | `0` | Pass (`2.57 MB` 3D media) |
| `/#city3d` (explorer) | `1,833 ms` | `16.95 MB` | `11.15 MB` | `4.25 MB` | `1.49 MB` | `0` | Optional studio view |

- **Note on `/` & `/#plaza` textures**: `dist/assets/sunset-CKOrV4qd.png` is `2.44 MB` (uncompressed PNG). Converting it to WebP/compressed JPEG in a follow-up optimization would trim ~2 MB across initial loads.
- **Note on SwiftShader frame rates**: Previous Playwright `city3d.spec.ts` measured `39–47 FPS` on Central Plaza (`386,854 tris`, `430 draws`) and `62 FPS` on Fantasy (`30,396 tris`, `48 draws`) under Chrome SwiftShader; `d11_community` loads in `~24.7 s` under SwiftShader with `0` console errors after the foliage/canopy pass. Hardware GPU and physical mobile device frame rates with 10–20 avatars remain **unverified**.

## Starting Triangle Budgets
| Category | Budget | Strategy |
| --- | --- | --- |
| Small props | 100–1,000 tris | Shared palette materials, instancing |
| Furniture | 300–3,000 tris | Reusable library GLBs |
| Trees & vegetation | 500–4,000 tris | LOD0 near camera + LOD1 distant / instanced |
| Ordinary building | 2,000–15,000 tris | Modular articulated facades, box-projected UVs |
| Landmark building | 10,000–40,000 tris | Dedicated hero assets (Ferris Wheel, University, Wedding Pavilion) |
| Detailed interior | 10,000–50,000 tris | On-demand room loading (Bloom Café, 4-room apt, 16 professions) |
| Vehicles | 2,000–12,000 tris | Wheel/rotor/door pivots, simplified collision proxies |

## Validation
From `work/DateE`:
- `node scripts/asset-pipeline/validate_assets.mjs` — `105 GLBs (59.2 MB, 824,327 tris) & 16 manifests | errors=0`
- `node scripts/perf-audit.mjs` — measures cold bytes, load time, external calls, Low data, and offline SW guest shell
