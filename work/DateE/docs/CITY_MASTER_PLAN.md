# DateE — Sunbeam City Master Plan

## Geographic & Chunk Architecture
- **Walkable city** — Twelve adjacent blocks in a 448 m × 336 m rectangle. Centers are 112 m apart. The player stays two metres inside the edge. Street X ranges from −166 to 278 and Z from −166 to 166. Each block has a 100 m central area and a six-metre edge for the shared sidewalk and road. The old 2 km terrain model is a regional study in the inspector.
- **Regional terrain** — 2,000 m × 2,000 m. Convert Blender XYZ to Three.js (x, z, −y).
- **Streamable Grid**: `16 × 16 = 256` chunks at `128 m × 128 m` each (`web/public/world/chunks/chunks_128m.json`).
- **Deterministic Seed**: `418` (`scripts/blender/datee_city_plan.py`).
- **Coordinate Continuity**: Central District `d01_central` aligns with `shared/scene.ts` (`bloom.door`, `bloom.window.0`, `bloom.window.1`, fountain at `(-5.8, 0, -1)` in Three.js Y-up).
- **Housing Rule**: Standard apartment blocks (`Sunset Terrace`, `Meadow Court`) contain exactly `200` independently addressable units (`001–200`); every complete starter apartment includes `hall`, `bedroom`, `kitchen`, and `restroom`.
- **Avatar Rule**: Reference adult avatar height `1.75 m`; zero AI human NPC residents masquerading as real users.

## Districts (01–12)
| ID | Name | Center (Blender X, Y) | Radius | Access | Load Mode |
| --- | --- | --- | --- | --- | --- |
| `d01_central` | Central District | `(0, 0)` | 56 m | public (private café tables) | always_near |
| `d02_residential` | Residential District | `(-112, 0)` | 56 m | mixed_public_private | chunk |
| `d03_entertainment` | Entertainment District | `(112, 0)` | 56 m | public | chunk |
| `d04_nature` | Nature District | `(112, 112)` | 56 m | public | chunk |
| `d05_coastal` | Coastal District | `(-112, -112)` | 56 m | public | chunk |
| `d06_educational` | Educational District | `(224, 0)` | 56 m | public | chunk |
| `d07_business` | Business District | `(112, -112)` | 56 m | public | chunk |
| `d08_creative` | Creative District | `(0, -112)` | 56 m | public | chunk |
| `d09_romantic` | Romantic District & Wedding Island | `(224, -112)` | 56 m | public_with_private_instances | chunk |
| `d10_adventure` | Adventure District | `(-112, 112)` | 56 m | public | chunk |
| `d11_community` | Community District | `(0, 112)` | 56 m | public | chunk |
| `d12_fantasy` | Fantasy District | `(224, 112)` | 56 m | public | chunk |

## Connectivity Network

**Public walking map.** The 52 stops in `shared/sites.ts` use district-local coordinates and stable world offsets. The landing map and street selector use the same district centers. District changes retain player position. The Fantasy hill has a forest on its west side, the castle in the center and a station to the east. The island footbridge approaches from the south. The Lake Bridge connects to both banks by ramps.

The route finder uses the playable collision checks with extra clearance around buildings and water. Its route tests cover every ordered pair of public stops. A stop identifies a street approach or viewpoint. A visit to an apartment, a private table or a dream session still uses the relevant entry and access rules.

The larger transport network belongs to the regional study. For the playable town, use the centers above and the shared street grid in `web/Blocks.tsx`. The north row goes from the ski village through Community and Nature to Fantasy. The central row goes from Residential through the plaza and entertainment to the university. The south row links the coast, art street, business quarter and Wedding Island.
