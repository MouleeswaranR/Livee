# DateE | Desktop city production plan

**Deliverable** · One connected, walkable 3D city with 12 districts, private interiors and two-person activities, packaged as a desktop application.

**Start here** · Capture the existing walk from the striped awnings to a café seat. Fix the camera, then use the same walk to judge every graphics change. Finish one 100 × 100 m block before applying its design to the rest of the city.

**Status** · See docs/iteration-status.md for verified desktop work. The street layout, IDs, budgets and test thresholds below are proposals. Keep working addresses and saved data from the existing project.

[City layout](#city-layout) · [Build sequence](#build-sequence) · [District production](#district-production) · [Desktop quality](#desktop-quality) · [Release checks](#release-checks) · [Resource directory](#resource-directory)

## Desktop scope

| Decision | Implementation |
| --- | --- |
| Primary target | Windows desktop, keyboard and mouse, windowed and fullscreen. Start at 1920 × 1080 on the RTX 3050 laptop with 4 GB VRAM. Record the actual device and settings for each test. |
| Application | Electron loads the packaged React, TypeScript and Vite build. Keep preferences, graphics presets and input bindings across restarts. Make local asset paths work from the installed build. |
| Renderer | Three.js, React Three Fiber and Drei. Use Rapier or the existing collision system. Keep styling, chat and accessibility controls independent of 3D resolution. |
| Art pipeline | Blender for editable originals, optional Blender MCP for repeatable tasks, GLB for runtime geometry, KTX2 for compressed textures and Meshopt for geometry where supported. |
| Shared world | Nakama and PostgreSQL for authoritative room membership, durable edits and ownership. Render on each desktop. Keep motion transient. Only real adult users control live resident avatars. |
| Scope boundary | Build the map, usable interiors, travel, encounters, visual effects and desktop release checks. Leave account billing, store publishing, mobile builds, PWA installation and a separate game-engine rewrite outside this plan. |

### Art direction

Aim for a welcoming coastal city at dusk. Keep the original peach sky, striped canopies and colourful foliage. Use warm terracotta, pale plaster, teal woodwork and dark iron to separate surfaces. Reserve the brightest warm light for the venue a visitor can actually enter. Make the street legible in daylight as well.

Study **inZOI** for apartment variation, **Genshin Impact** for landscape colour, **The Sims 4** for social staging and **Life is Strange** for intimate lighting. Study **Hogwarts Legacy** for street silhouettes, **Forza Horizon 5** for weather, **Cyberpunk 2077** for wet streets and **Red Dead Redemption 2** for small signs of everyday life. Create original architecture and characters. Use these titles only as visual references.

## City layout

The table is a proposed plan view. North is up. Each cell names a district, its main landmark and its build iteration. District boundaries can follow the terrain. The 100 m square is a sample block inside Central, not the size of every district.

| North to south | West | West centre | East centre | East |
| --- | --- | --- | --- | --- |
| Upland | **ADV** · Mountain camp · 12 | **NAT** · Botanical garden · 12 | **EDU** · Library · 10 | **FAN** · Sky terminal · 15 |
| City | **RES** · Courtyard homes · 08 | **CEN** · Café fountain · 06 | **COM** · Festival square · 09 | **BUS** · Market station · 09 |
| Waterfront | **ROM** · Wedding island gate · 14 | **COA** · Sunset pier · 13 | **CRT** · Art promenade · 10 | **ENT** · Ferris wheel · 11 |

### Connections and travel

Build every shared edge in the table as a two-way public walk. The 17 links below also define the initial routing test fixture. Use bridges or grade-separated paths where required. Walking to ROM or FAN reaches a public gate. Private sessions start beyond it.

| Corridor | Ordered stops | Physical connection |
| --- | --- | --- |
| Ridge | ADV → NAT → EDU → FAN | Switchback trail, garden bridge, university skywalk |
| Main street | RES → CEN → COM → BUS | Residential arcade, café lane, market avenue |
| Sea walk | ROM → COA → CRT → ENT | Causeway, boardwalk, performance pier |
| West slope | ADV → RES → ROM | Valley path, garden lane |
| Green route | NAT → CEN → COA | Tree avenue, fountain steps with ramp |
| Culture route | EDU → COM → CRT | Library walk, mural alley |
| East route | FAN → BUS → ENT | Observatory road, station underpass |

**Transit overlay.** Start with a bus on Main Street, a metro from EDU through COM to CRT, and a ferry between ROM, COA and ENT. Add cycle docks at CEN, RES and COA. Keep a free quick-travel route to every public hub. A transit ride never grants permission to a private apartment, ceremony or date.

**Address rules.** Keep the current city seed and version it. Use separate IDs for navigation nodes, venue entrances, interior instances and interactable objects. For example, `CEN/cafe-01/patio/table-02/seat-A` can keep its identity through a furniture redesign. Keep public coordinates independent of the private session ID. Save a migration table for renamed assets, seats and doors. Preserve old scene versions needed by saved memories.

**How to adapt this to the current project.** Inventory existing districts before moving buildings. If the current “Community” area already contains the café, preserve that venue and its saved IDs. Treat CEN and COM as logical areas and connect them with a short public route. Assign a district alias instead of creating a second copy of the same café.

## Build sequence

| Milestone | Iterations | Evidence for acceptance |
| --- | --- | --- |
| Walkable prototype | 00–02 | Packaged desktop baseline and all 17 public crossings in simple geometry |
| Finished reference block | 03–07 | Two adults can enter, sit, chat, save a drawing and return under different lighting |
| Urban neighbourhoods | 08–11 | Homes, shops, social square, arts, education and entertainment have distinct routes and activities |
| Natural and special destinations | 12–15 | Mountain, forest, coast, wedding and fantasy routes connect back to town |
| Complete desktop map | 16–19 | Travel, weather, permissions, asset rights and performance pass on the packaged build |

Work in order through 07. After that, all district builds reuse the same art kit. Complete their connecting paths before signing off their activities. For each iteration, save a build ID, screenshots, test results and remaining defects. A checkbox records a verified result.

### 00 · Inventory and baseline

- [ ] Launch the current desktop build or create a thin Electron shell around the existing Vite output. Use the existing repository layout. Record how to start development and how to run the packaged executable.
- [ ] Save a copy of the current scene and map version. List every existing district, door, seat, spawn, landmark, collision mesh and save reference. Identify which models are procedural and which are imported.
- [ ] Capture the screenshot viewpoint with Low and the highest existing preset. Record the same walk at midday and dusk if supported. Note frame time, render resolution, draw calls, triangles and dedicated GPU memory.

**Pass** · Another developer can reproduce the camera angle, preset and route. The original scene still loads.

### 01 · Build the street network in simple geometry

- [ ] Lay out all 12 hubs and 17 crossings with boxes, ramps, paths and named signs. Mark the shoreline, ridgeline and horizon. Place the fountain, Ferris wheel, observatory and station tower early so visitors can navigate by sight.
- [ ] Mark venue entrances, seating, bicycle docks, public exits and recovery spawns. Give every activity a step-free route. Add a desktop map with district names, a current position marker and a route to the selected entrance.
- [ ] Generate direct and reverse traversal tests from the corridor table. Include a route test from every hub to every other hub.

**Pass** · All 34 crossing directions work and all 132 ordered pairs of different hubs have a public route. A blocked shortcut can be removed without routing through a private room.

### 02 · Camera, controls and streaming

- [x] Support WASD, drag or mouse look, zoom, interact, sit, stand and Escape. Let players rebind keys. Suspend movement shortcuts while text input has focus.
- [x] Sweep a small collision shape from the avatar toward the desired camera position. Pull the camera forward before it hits the striped awnings, walls or trees. Smoothly restore distance after clearing them. Keep seated users and chat in frame.
- [x] Give each area a small manifest of visible scenery, collision meshes, neighbours, lighting and interaction IDs. Preload the next edge before crossing it. Retain shared resources until the last area releases them. Load private interiors only on authorized entry.
- [x] Save the last safe public position. If a load fails, keep collision active, offer retry and allow a return to the previous safe position.

**Pass** · Walk under both awnings, back into a wall, enter the café, type a message, stand and cross two district edges. No clipping through the floor, stuck controls, duplicated scenery or exposed private interior.

### 03 · Build the shared Blender kit

- [x] Establish metre units, consistent pivots, floor heights, door widths, snapping points, UV scale and material names. Export a test chair, doorway and avatar together before producing a whole street.
- [x] Make reusable wall bays, corner pieces, recessed windows, balcony rails, roof ridges, gutters, awnings, stairs, ramps and shop signs. Prepare straight and curved kerbs, drains, pavers, planters, benches, lamps and stall frames.
- [x] Preserve editable Blender files separately. Export close, middle and distant variants with simple colliders. Give interactive parts separate anchors. Check orientation, normals, scale and material appearance after importing a GLB into the desktop build.
- [x] Track source URL, creator, licence, proof, required credit, edits and final asset ID. Prefer existing assets or original geometry when a proposed pack is unavailable.

**Pass** · Build three visually distinct storefronts from the same parts. A door opens without moving its frame, and changing a chair model keeps the sitter aligned.

### 04 · Materials and surface detail

[Desktop verification](docs/iteration-status.md) · Implemented on Sunbeam Arcade. Motion and 1280 × 720 stability review remain open.

- [x] Start with the pavement, wall, roof and plaster links in R2. Use base colour in sRGB, non-colour normal and roughness data, and metallic values only where appropriate. Use a shared scale reference such as a doorway to size paving and roof tiles.
- [x] Bake small bevels and crevices into normal and ambient occlusion maps. Reserve geometry for visible silhouettes. Test height or parallax on close surfaces and displacement only where it earns its cost.
- [x] Use emissive maps for signs, cutout opacity for leaves and restrained glass transmission for close windows. Use simpler glass on distant façades. Vary curtains, shutters, flower boxes and lit windows with the world seed.

**Pass** · At walking height the roof has a visible lip, the paving has human-scale joints, and repeated apartment windows have distinct interiors. At a distance surfaces remain stable without distracting shimmer.

### 05 · Lighting, shading and weather foundation

- [x] Create dawn, noon, golden hour and night lighting states. Rotate the environment light to match the sun. Bake static indirect light separately from the moving sun so daytime shadows do not remain at midnight.
- [x] Add soft directional shadows, chair and foot contact shading, warm café lights, candlelight, lit windows and moonlight. Keep shadow-casting lamps to a measured local budget.
- [x] Establish colour management, tone mapping and anti-aliasing before adding bloom. Use subtle bloom on bright lamps. Test fog, light shafts, wet-road reflections and screen-space reflections separately. Keep a simpler environment reflection when reflected scenery leaves the screen.
- [x] Reserve depth of field for optional portraits. Keep motion blur off during normal movement by default. Experiment with skin scattering only on close avatars. Defer ray tracing unless a separate prototype demonstrates a benefit.

Verified in the desktop Ultra walk. See the [05 lighting guide](work/DateE/docs/central-lighting.md) and [verification record](docs/iteration-status.md).

**Pass** · Compare the same still camera at all four times. Faces, entrance signs and text remain readable. Night has no baked noon shadows. Switching off optional effects preserves navigation.

### 06 · CEN · Finish the 100 × 100 m reference block

| Position | Build | Detail that changes how a player uses it |
| --- | --- | --- |
| North | Two-storey café, bakery and shopfront | Projecting sign visible from spawn, lit pastry case, recessed door and clear walk-in path |
| Centre | Fountain with paved ring | Moving water, curved seating and a clear route around both sides |
| West | Shopping lane and market awnings | Bicycles, flower buckets, menu board and canopies high enough for the camera |
| East | Three apartment buildings | Distinct entries, staggered roofs, balcony plants, curtains and ground-floor shops |
| South | Beach approach and garden | Layered foliage, petal fall, lamps and a framed view of the pier |

- [ ] Replace temporary geometry with the approved kit. Keep shop clutter at the edges. Place two clear table seats, a standing exit point, a napkin and cup anchors. Make room for mobility aids.
- [ ] Capture the original screenshot angle, a street-level storefront, a seated conversation and a balcony view at midday and dusk. Compare against the original image and note remaining visual gaps.

**Pass** · From the original camera angle the player can see the full avatar and identify the café entrance. The fountain, three residential addresses, shop lane and beach route remain legible on Low.

### 07 · First date and repeat visit

- [ ] Use adult avatar rigs with varied faces, complexions, hair, clothes and mobility options. Test blinking, breathing, gaze, facial reactions, idle looking, walking, stair foot placement, sitting and holding a cup. Add secondary hair and cloth motion selectively.
- [ ] Match a mutually interested pair to a reachable café using combined virtual walking distance. Create a private two-seat session. Use text bubbles and an accessible chat panel, with no voice. Offer a napkin drawing or puzzle after a quiet interval.
- [ ] Make paired gestures cancellable. With two approvals save a drawing as a private mural for the return visit. Revoke access when either participant withdraws. Preserve the original seat IDs through reconnects.

**Pass** · Two independent desktop clients sit, chat, reconnect and return to the mural. A third account cannot join, read the messages or see the drawing. Either person can immediately exit or block.


## District production

Each district starts with a public arrival point, a visible landmark and a clear way home. Build the named venues, their entrances, interiors and at least one usable interaction per venue. Mark decorative façades clearly. Private sessions can share a building shell but never share room state without permission.

### 08 · RES · Courtyard homes and pet shelter

- [ ] Build apartments around a shaded courtyard with a pet shelter, workshop, rooftop garden and quiet paths. Carry balcony shapes from CEN into a calmer residential palette. Add cottages and villas along the west lane.
- [ ] Give every standard apartment building exactly **200 addressable homes**, numbered 001–200 per building. A possible arrangement is 20 floors × 10 units. Apply it to the three CEN blocks as well. Keep all 600 CEN addresses while loading occupied interiors on demand.
- [ ] Preserve each home’s hall, bedroom, kitchen and separate restroom. Make shared homes reversible. For a profession theme, swap furniture and activities within equal starter layouts. Begin with an engineer’s workbench, chef’s kitchen, architect’s desk, photography wall and astronomy balcony. Add a neutral version.
- [ ] Add pet adoption previews, a pet walk and a private fridge note. On separation revoke entry immediately, honour mutual transfers and otherwise restore recorded ownership. Keep gifts with the recipient.

**Pass** · Check every unit number for uniqueness within a building. Visit 001, 100 and 200, save a decoration, restart, then verify it appears only in the correct home. A revoked guest fails to re-enter.

### 09 · COM and BUS · Festival square and market station

- [ ] **COM** — Build a square with a bandstand, community board, clubs, postal kiosk, accessible stage and quiet seating. Add an inclusive gathering, book exchange and a festival decoration set. Keep through-routes open during crowds.
- [ ] **BUS** — Build the covered market, railway concourse, mall, office lobby and small studios. Use dark iron trusses, glass and a clock tower to distinguish the station. Add a storefront editor preview and activities for entrepreneurs, designers and chefs.
- [ ] Connect the two hubs by market avenue. Give a solo user a visible route from a hobby notice to a class. Place a reviewed community garden or public artwork that survives a reload.

**Pass** · A solo resident reaches an event, attends a class and catches a bus. A local announcement exposes no private date attendance. Festival decorations leave signs and emergency exits visible.

### 10 · EDU and CRT · Library hill and art promenade

- [ ] **EDU** — Create a library, university courtyard, museum, science room and observatory. Add a book recommendation, interactive exhibit and paired stargazing. Support writer, doctor, scientist and astronomer room themes.
- [ ] **CRT** — Build a waterside gallery, theatre, music room, art street, photo studio and screening room. Add a painting wall, pose markers, instrument interactions and a miniature film set for artists, photographers, musicians and filmmakers.
- [ ] Build the library walk and mural alley through COM. Keep approved public art separate from pair-only drawings. Add a way to return to a saved memory at its original scene version.

**Pass** · Two users can visit an exhibit and create a postcard. A third visitor sees the public wall only. Moving between the library and gallery does not reload an unrelated private room.

### 11 · ENT · Entertainment pier

- [ ] Build a cinema, arcade, amusement park, restaurant and Ferris wheel. Give the wheel a silhouette visible from COA. Use emissive signs, reflections and restrained animation to draw visitors to the entrances.
- [ ] Add a two-player puzzle, detective mystery, group table and synchronized screening using authorized media. Assign ride seats on the server. Provide an instant exit and a still-camera alternative.
- [ ] Stream the ride view separately from the interiors below. Test the highest camera angle for missing roofs and district seams.

**Pass** · A group can finish an activity, board the ride and exit safely mid-cycle. Someone who rejoins cannot displace another occupant. Cinema light changes do not obscure chat.

### 12 · NAT and ADV · Garden, waterfall and mountain camp

- [ ] **NAT** — Layer a botanical garden, small farm, forest, pond and hidden waterfall. Use foreground flowers, mid-distance shrubs and a distant canopy. Add a shared planting activity and a relationship tree with optional private memories.
- [ ] **ADV** — Shape mountain paths, a cave, lookout, cable-car station and campsite with a clear turn-back point. Place trail markers before forks. Add a photo challenge, campfire seating and a group trek.
- [ ] Add wind in leaves, moving grass, drifting petals, butterflies, birds, dust and night fireflies in measured clusters. Simplify distant foliage and preserve the outline of public paths. Provide a step-free route or accessible transfer to each viewpoint.

**Pass** · Travel from CEN to NAT, cross to ADV and return via RES. No ground gaps, floating trees or unusable slopes. The waterfall is discoverable and the camera stays clear of branches.

### 13 · COA · Sunset beach and harbour

- [ ] Build a boardwalk, sunset beach, fishing pier, lighthouse, ferry dock, yacht landing and underwater restaurant. Add a shore café as a second date venue. Use a consistent water level across all adjoining tiles.
- [ ] Add synchronized sandcastle building, a seated sunset view and a boat ride. Use animated water normals, edge foam and a reflection fallback. Keep a clear horizon through sunset and dusk.
- [ ] Stage a route from the café to the sand and back. Let a pair explore before commitment. Provide a dry dock recovery point for interrupted boat travel.

**Pass** · Two visitors can finish a sandcastle, catch the same ferry and return. Test the café selection algorithm with both venue entrances. Changing water quality never changes the walkable shoreline.

### 14 · ROM · Wedding island and rooftop gardens

- [ ] Connect the island by a public causeway and ferry. Add a garden, glass pavilion, private ceremony hall, lantern walk, honeymoon terrace and rooftop dinner venue. Mark a public lookout for solo visitors.
- [ ] Create lighting presets for an anniversary, proposal and wedding. Support flexible roles and accessible seating. Keep guest permissions independent of relationship labels. Use optional décor without gating the basic ceremony.
- [ ] Add a private photo spot and time capsule. Confirm each participant’s approval before showing shared memories. A public route remains open when the pavilion is booked.

**Pass** · Hold two simultaneous private ceremonies in separate instances. Invites, photos and messages remain isolated. A withdrawn invitation fails on re-entry. Both partners can leave independently.

### 15 · FAN · Sky terminal and private escapes

- [ ] Put the public departure hall on the east ridge. Link a floating island, glowing forest, underwater dome and orbital observation room to that address. Stream one selected destination per visit.
- [ ] Use an original silhouette and light palette for each destination. Reuse existing garden, water and observatory assets. Add one activity per escape, such as naming a star, finding a hidden flower, observing fish or decorating a sky terrace.
- [ ] Save the last public return point. Keep private instances out of public discovery. Recover at the terminal after disconnect or revoked access.

**Pass** · Visit and exit all four destinations. No dropped character, stranded player, duplicate interior or private participant list appears on the public map.

### 16 · Connect every route and vehicle

- [ ] Complete the four initial travel modes and quick travel. Add cars, taxis, motorcycles, yachts, cable cars, balloons, scenic aircraft and a rail excursion with fixed routes where appropriate. Give each an accessible boarding point, exit point and interruption behaviour.
- [ ] Pilot a paired journey from a RES home to a CEN table, a COA sunset and a ROM terrace. Test a group journey from the station to the arcade. Never carry a passenger into a private room without a fresh authorization check.
- [ ] Test missing area bundles, interrupted lifts, locked doors, a blocked route and a client reconnect. Route everyone to a valid public position when the previous destination can no longer be entered.

**Pass** · All public links pass in both directions with transit disabled. All enabled services allow boarding and exit. Compare the loaded crossing count with the 17-link register.

### 17 · Weather, events and persistent city changes

- [ ] Synchronize a shared clock and weather seed. Add rain, puddles, snow, seasonal blossoms, meteor showers and northern lights where suitable. Keep public collision boundaries unchanged.
- [ ] Schedule Diwali, Pongal and other community events through removable decoration layers. Offer reduced motion and a low-flash option. Test the event start, end and mid-event reconnect.
- [ ] Save reviewed resident projects as changes over the versioned city. Support letters, a consent-based newspaper and private scrapbooks. A saved memory needs a scene version, camera, time, weather and approvals.

**Pass** · Replay one saved café date after a season change, remove a festival without leaving props behind, and confirm an approved public project remains after restart.

## Desktop quality

The RTX 3050 with 4 GB of VRAM is the proposed test machine. Treat the following as starting presets. A desktop wrapper alone does not change artwork or guarantee a frame rate.

| Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Typical texture edge | 512 px | 1K | 1K–2K | 2K, selective 4K |
| Main shadow map | 512 | 1024 | 2048 | 4096 if affordable |
| Occlusion | Baked | Baked + foot contact | Screen-space near camera | Higher samples if measured |
| Reflections | Environment | Local environment | Selective screen-space | Higher resolution where useful |
| Foliage | Sparse | Layered | Dense near routes | Longer view distance |
| Fog and bloom | Distance fog | Light glow | Local shafts and bloom | Selective volumetric effects |
| Internal scale | 65% | 80% | 100% | 100% initially |
| First test | Stable 30 fps | Try 45–60 fps | Stable 30, then pursue 60 | Profile per GPU |

Keep the user interface at display resolution. A 4K RGBA8 map with a full mip chain is roughly 85 MiB before GPU texture compression. Three such maps take roughly 256 MiB. Reserve memory for geometry, the renderer, shadow maps, framebuffers, avatars and the desktop itself. Track actual GPU use rather than estimating it from download sizes.

### 18 · Optimize and test the entire map

- [ ] Package GLBs by district, deduplicate shared geometry and materials, instance repeated lamps and vegetation, and add levels of detail. Test the Meshopt decoder and KTX2 transcoder in the installed app. Compare normals, colour, readable signage and file sizes before accepting compression.
- [ ] Run the fixed route below once cold, then three warm laps for each target preset. Repeat with a second connected desktop, rain and a representative festival crowd. Record counts and hardware. Use controlled test fixtures only in development.
- [ ] Record median and 95th-percentile frame times, worst crossing stall, peak dedicated GPU memory, draw calls, visible triangles and time until movement is enabled. Log loading separately. At 60 fps the frame budget is 16.7 ms, at 30 fps it is 33.3 ms.
- [ ] If GPU-bound, reduce reflections, volumetrics, shadow distance and render scale individually. If CPU-bound, inspect scene updates, animation count, draw calls and physics. If memory grows each lap, check disposed textures, render targets, listeners and references to old areas.

**Fixed lap** · CEN → RES → ADV → NAT → EDU → FAN → BUS → ENT → CRT → COM → CEN → COA → ROM → RES → CEN. Stop for a café seat, an apartment entry, an escape and a ferry boarding in separate interaction tests.

**Proposed pass** · On the reference machine aim for High at 1080p with 95th-percentile steady walking frame time at or below 33.3 ms. Aim for no public crossing freeze above 100 ms. Check that memory settles after warm laps. If High misses the target, record the actual result and tune the default. Never mark an unmeasured preset as passed.

## Release checks

### 19 · Package and sign off the desktop city

- [ ] Install on a clean Windows profile. Launch with a non-default installation path. Check resizing, fullscreen, DPI scaling, focus loss, graphics changes, restart and recovery with the server unavailable. Disable live activities when disconnected.
- [ ] Load an older save and verify district, door, seat, home and memory IDs. Test recovery from an interrupted area update. Keep the previous compatible content manifest available for rollback.
- [ ] Verify all 12 district entries, 17 crossings, 132 ordered routes, all home address ranges and every activity exit. Check different adult body shapes and mobility aids. Test solo, pair, group and unauthorized observer cases.
- [ ] Run the asset audit. Include required credits and licence records. Remove unapproved placeholder art, unused original files, temporary actors and debug controls from the release build.
- [ ] Deliver the installer, versioned map manifest, test log, reference images, asset credits, known issues and rollback notes. Record every exception with a district, impact and retest step.

**Complete** · A new player can navigate the full city, use every named venue, return to their home and reconnect after a restart. Private content stays private and no route depends on an optional purchase. A visually finished screenshot alone does not close an iteration.

### Evidence template

Copy this table into the project log for each iteration.

| Field | Entry to supply |
| --- | --- |
| Iteration and build | Number, commit, map version, seed and package |
| Route | Spawn, destination, access state, time, weather and active user count |
| Machine | GPU, driver, screen size, preset and internal scale |
| Results | Frame times, peak VRAM, crossing stalls, defects and reproduction steps |
| Proof | Before/after captures, test output and asset register updates |
| Decision | Open, blocked or passed, with the next action |

## Resource directory

All distinct links from the supplied graphics brief appear below, grouped by production task. Repeated citations and tracking parameters are consolidated. Treat these as candidates and teaching material. A listing does not establish permission to ship a model, its source files, an avatar editor or a shader. Check the individual licence, format, availability and cost before adoption. Skip packs that require an unsupported engine unless they include usable source files.

**First six resources** · For the first block, try the outdoor furniture in R1, the three Poly Haven surfaces in R2, the evening light in R3 and Ultimate Stylized Nature in R5. Use the remaining links to solve specific gaps before buying a whole kit.

### R1 · Buildings, street props and furniture

**Use in 03, 06 and 08–11.** Inspect [Mediterranean Town & Plaza](https://www.fab.com/listings/402d42e6-8852-4ea8-999c-6c13c85eef5a) for balcony modules, a market, gazebo, street furniture and hanging lights. Compare its scale to the current avatar. Try only a window bay and bench before adopting the set.

- [Japanese Bakery Shop](https://sketchfab.com/3d-models/japanese-bakery-shop-87cb93f1b80c481d8f36c1c611a11488)
- [Café & Prosa](https://sketchfab.com/3d-models/super-optmized-low-poly-coffee-shop-cafeprosa-aca1535983364066a6f5f0926dbd1446)
- [Coffee Shoppe](https://sketchfab.com/3d-models/coffee-shoppe-2967ed11a48643c983788da7eb2439c4)
- [Outdoor café table and chairs](https://polyhaven.com/a/outdoor_table_chair_set_01)

| Library | What to look for |
| --- | --- |
| [Fab](https://www.fab.com/) | AAA environment packs, buildings, streets |
| [Poly Haven](https://polyhaven.com/models) | Photorealistic props and furniture |
| [BlenderKit](https://www.blenderkit.com/) | Blender-ready buildings, furniture and materials |
| [Sketchfab](https://sketchfab.com/) | Individual downloadable 3D models |
| [CGTrader](https://www.cgtrader.com/) | Detailed apartments, shops and architecture |
| [TurboSquid](https://www.turbosquid.com/) | Professional architectural models |
| [Quaternius](https://quaternius.com/) | Optimized stylized game assets |
| [KitBash3D](https://kitbash3d.com/) | Large urban environments and city architecture |
| [Superhive](https://superhivemarket.com/) | Blender assets and procedural generators |
| [3D Warehouse](https://3dwarehouse.sketchup.com/) | Architectural design references |

Use [Poly Haven](https://polyhaven.com/) as an initial source for CC0 assets. For the three Sketchfab café references, preserve author names and licence links with any imported file. Record the changes you make.

### R2 · Paving, roofs, wall finishes and shading

**Use in 04, 06, 08 and 13.** Test all four surfaces together at the same midday exposure. Adjust scale and roughness before increasing texture resolution.

- Empty beige ground — [Cobblestone pavement](https://polyhaven.com/a/cobblestone_pavement)
- Coffee shop walls — [Painted plaster wall](https://polyhaven.com/a/painted_plaster_wall)
- Plain triangular roof — [Terracotta roof tiles](https://polyhaven.com/a/roof_tiles)
- Apartment exterior — [Architectural plaster](https://ambientcg.com/view?id=Plaster001)

| Library | Material task |
| --- | --- |
| [Poly Haven Textures](https://polyhaven.com/textures) | Photorealistic scanned surfaces |
| [ambientCG](https://ambientcg.com/) | Free PBR materials |
| [ShareTextures](https://www.sharetextures.com/) | Architectural textures |
| [CGBookcase](https://www.cgbookcase.com/) | PBR texture collections |
| [3DTextures](https://3dtextures.me/) | Ground, walls and natural surfaces |
| [Textures.com](https://www.textures.com/) | Detailed commercial textures |
| [Adobe Substance 3D Assets](https://substance3d.adobe.com/assets/) | Professional procedural materials |

Read [Three.js MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) when wiring physically based materials. Keep a reference sphere and wall panel beside the actual model to diagnose lighting versus texture issues.

### R3 · Sky, atmosphere and lighting

**Use in 05, 13, 14 and 17.** Begin with [Modern Evening Street](https://polyhaven.com/a/modern_evening_street) for dusk. Keep the sky background separate from the reflection environment when a photographed skyline conflicts with the city.

- [Poly Haven HDRIs](https://polyhaven.com/hdris) — Realistic environment lighting
- [HDRMAPS](https://hdrmaps.com/) — HDR skies and outdoor lighting
- [ambientCG HDRIs](https://ambientcg.com/) — Environment maps
- [HDRI Skies](https://hdri-skies.com/) — Sunsets, clouds and natural skies
- [Three.js HDR Lighting Demo](https://threejs.org/examples/webgl_materials_envmaps_hdr) — Interactive lighting example

### R4 · Shaders and post-processing

**Use in 05, 11, 13, 15 and 18.** Test one effect at a time against a saved scene. Use the café for bloom, the harbour for water and the ridge for fog. Check examples for WebGL and WebGPU dependencies before integration.

- [ShaderToy](https://www.shadertoy.com/) — Water, clouds, fire, rain and procedural effects
- [Three.js Examples](https://threejs.org/examples/) — Interactive rendering demonstrations
- [The Book of Shaders](https://thebookofshaders.com/) — GLSL shader programming
- [Three.js Journey](https://threejs-journey.com/) — Advanced Three.js scenes and shaders
- [React Postprocessing](https://github.com/pmndrs/react-postprocessing) — Visual effects for React Three Fiber
- [PMNDRS Postprocessing](https://pmndrs.github.io/postprocessing/public/docs/) — WebGL post-processing effects
- [GLSL Sandbox](https://glslsandbox.com/) — Experimental shaders
- [NodeToy](https://nodetoy.co/) — Visual shader development

### R5 · Vegetation and terrain

**Use in 06, 12 and 14.** Start with one nearby tree, one background tree, a hedge, a flower cluster and a ground cover patch. Make distant variants before scattering a whole forest.

- [Quaternius Stylized Nature MegaKit](https://quaternius.com/packs/stylizednaturemegakit.html) — Stylized forests, parks and flowers
- [Ultimate Stylized Nature Pack](https://quaternius.com/packs/ultimatestylizednature.html) — Free optimized vegetation
- [SpeedTree](https://speedtree.com/) — Professional procedural vegetation
- [The Grove](https://www.thegrove3d.com/) — Procedural tree generation

### R6 · Adult avatar, clothing and motion

**Use in 07, 08, 11 and 14.** Choose one skeleton. Test a walk, stair, seated pose and cup grip before buying animation sets. Check licences separately for interactive character customization, motion data and clothing.

- [Character Creator](https://www.reallusion.com/character-creator/) — Detailed customizable humans
- [MakeHuman](http://www.makehumancommunity.org/) — Human character generation
- [VRoid Studio](https://vroid.com/en/studio) — Stylized customizable avatars
- [Mixamo](https://www.mixamo.com/) — Character rigging and animations
- [Rokoko](https://www.rokoko.com/) — Motion capture
- [ActorCore](https://actorcore.reallusion.com/) — Professional motion collections
- [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters) — Modular base characters
- [Marvelous Designer](https://www.marvelousdesigner.com/) — Detailed clothing creation

### R7 · Visual research and practical tutorials

**Use in 00–06 and during district reviews.** Collect one reference for silhouette, lighting and street detail per district. Label inspiration separately from files cleared for release.

- [ArtStation](https://www.artstation.com/) — Professional environment artwork
- [80 Level](https://80.lv/) — Game environment production breakdowns
- [Polycount](https://polycount.com/) — Technical environment art discussions
- [The Rookies](https://www.therookies.co/) — Detailed student and professional 3D projects
- [Behance](https://www.behance.net/) — Art direction and architectural concepts
- [Awwwards](https://www.awwwards.com/) — Interactive 3D website inspiration

- [Building Stylized Scenes with Lights and Colors](https://80.lv/articles/building-stylized-scenes-with-lights-colors-in-ue4)
- [Hand-Painted Café Environment](https://80.lv/articles/hand-painted-witch-cafe-texturing-a-stylized-scene)
- [Baking and Exporting Blender Scenes to Three.js](https://threejs-journey.com/lessons/baking-and-exporting-the-scene)
- [Three.js Shadows](https://threejs.org/manual/pages/shadows.html)
- [Blender glTF Export Guide](https://docs.blender.org/manual/en/4.3/addons/import_export/scene_gltf2.html)

### R8 · Measurement and optimization

**Use in 00, 03 and 18–19.** Read the [Three.js texture memory guide](https://threejs.org/manual/pages/textures.html) before choosing a texture budget. Compare original and optimized builds using the same camera path.

- [glTF Transform](https://gltf-transform.dev/) — Model optimization
- [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html) — GPU texture compression
- [Spector.js](https://spector.babylonjs.com/) — WebGL profiling
- [Meshoptimizer](https://github.com/zeux/meshoptimizer) — Geometry optimization

### Asset register format

| ID | Creator and source URL | Licence and proof | Edits and destination | Runtime check |
| --- | --- | --- | --- | --- |
| CEN-chair-01 | Enter author and listing | Record exact licence, date and credit | Scale, pivot, seat anchor, packaged GLB | Seated pose, collision, distance variants |

### Starter instruction for a coding assistant

> Read this desktop plan and inspect the existing DateE project. Begin with the earliest unverified iteration. Preserve working map IDs, saved homes, scene versions and privacy rules. Reuse approved assets and do not purchase anything. Work on one iteration at a time. Run its acceptance tests, capture evidence, update the checklist and record any remaining failures. If a resource cannot be used, build an original substitute and document it. Do not mark a task complete based on a screenshot when the test requires movement, two clients or a restart.
