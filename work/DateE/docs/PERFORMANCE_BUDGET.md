# DateE — Performance Budgets & Targets

## Engineering Targets
- Desktop (RTX 3050 4 GB VRAM reference; Intel UHD Graphics measured locally): **60 FPS** target (report real measured hardware/browser numbers only!).
- Mobile: **30 FPS** target, 10–20 visible avatars initially.
- Initial interactive 3D download target of **< 10 MB**. Stream nearby districts, including the three Fantasy assets when approaching the hill.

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
Run `node scripts/asset-pipeline/validate_assets.mjs` from `work/DateE` to verify GLB headers, normals, UVs, byte sizes, triangle counts, and anchor uniqueness against `docs/asset_validation_report.json`.
