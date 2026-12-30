# External CC0 Floor Textures

Downloaded locally to `web/public/textures/floors/` (zero remote requests at runtime; excluded from service worker runtime cache via `/textures/` in `vite.config.ts`).

| Texture ID | Source | Author | License | World Tile | Used In |
| --- | --- | --- | --- | --- | --- |
| `pavement_05` | https://polyhaven.com/a/pavement_05 | Jan Burghardt | CC0 1.0 | 3.45 m × 3.45 m | Civic/urban streets, sidewalks, plazas & roads (`d02_residential`, `d03_entertainment`, `d06_educational`, `d07_business`, `Blocks.tsx`, `StreetLife.tsx`) |
| `stone_tiles_02` | https://polyhaven.com/a/stone_tiles_02 | Charlotte Baglioni | CC0 1.0 | 2.00 m × 2.00 m | Interiors & terraces (`Apartment.tsx` hall & 4-room floors, `bloom_cafe_flagship` / `CafeStage.tsx`, `BeachStage.tsx` lighthouse patio, `d05_coastal`, `d09_romantic`, `d10_adventure`, `d12_fantasy`) |
| `cobblestone_floor_001` | https://polyhaven.com/a/cobblestone_floor_001 | Rob Tuytel | CC0 1.0 | 2.40 m × 2.40 m | Historic plazas & courtyards (`d01_central` / Sunbeam Plaza, `d04_nature`, `d08_creative`, `d11_community` Pet Shelter Square, `BeachStage.tsx` walkway, `plaza.ts` fallback) |
| `grass_bermuda_01` | https://polyhaven.com/a/grass_bermuda_01 | Rico Cilliers | CC0 1.0 | Instanced 3-card tufts (1k diffuse + alpha) | Used as botanical inspiration + real 1k diffuse/alpha atlas (`web/public/textures/grass/`) for GPU-swaying `BermudaGrassTufts` and matching turf mats in `web/GrassField.tsx` across `d01`, `d02`, `d03`, `d04`, `d06`, `d07`, `d08`, `d09`, `d11`, and `d12` (full 223k-poly source model intentionally omitted for browser performance) |
