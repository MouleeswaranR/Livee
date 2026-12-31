# Sunbeam City · desktop asset register

Selection for Desktop 01, 31 December 2026. The working target is physically plausible outdoor lighting, scale and surface detail on the existing character and building silhouettes. The result remains a stylized city. No packs were purchased.

## Desktop Ultra sources

The four editable models are in assets/blender. These are project-generated Blender assets. Keep the source files, scripts and runtime files together in the desktop checkout.

| Source | Generator in scripts/blender | Runtime files |
| --- | --- | --- |
| interiors/bloom_cafe_ultra.blend | build_bloom_ultra.py | desktop-assets/models/interiors/bloom_cafe_ultra.glb |
| districts/plaza_surroundings_ultra.blend | build_plaza_surroundings_ultra.py | desktop-assets/models/districts/plaza_surroundings_ultra.glb |
| vegetation/hero_oak_ultra.blend | build_bloom_ultra.py | web/public/models/vegetation/hero_oak_ultra.glb and hero_oak_sprigs.json |
| vegetation/hero_sakura_ultra.blend | build_bloom_ultra.py | web/public/models/vegetation/hero_sakura_ultra.glb and hero_sakura_sprigs.json |

From work/DateE run **node desktop/scripts/inventory.mjs** to check the combined model inventory. Use **node desktop/scripts/ultra.mjs** after packaging with **--graphics** to compare the runtime files byte for byte and capture the rendered result. The test uses the local asset files and an isolated Electron profile.

## Selected assets

Every item below is [CC0 under Poly Haven's asset licence](https://polyhaven.com/license). The individual asset pages link to that licence. Files live under web/public/heritage. All 18 downloads matched the byte lengths and checksums in the provider's file manifests. The local build uses no runtime calls to the provider.

| ID | Source and creator | Use and changes |
| --- | --- | --- |
| CEN-patio-01 | [Outdoor Table Chair Set 01](https://polyhaven.com/a/outdoor_table_chair_set_01) by James Ray Cock | R1. Renamed glTF entry to patio.gltf. Original BIN and six 1K maps. Three meshes, 9,828 triangles per set. Two shared-resource copies at the café, scaled 1.07 and turned −0.22 rad. Low uses simple geometry. Furniture is scenery with solid bounds, separate from the authorized multiplayer table. |
| CITY-wall-01 | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) by Amal Kumar | R2. Painted plaster for imported stucco. Planar projection per dominant normal, nominal 3.2 m repeat. |
| CITY-roof-01 | [Roof Tiles](https://polyhaven.com/a/roof_tiles) by Stephan Seeliger | R2. Terracotta roof batches with warm tint and 2.8 m repeat. |
| CITY-edge-01 | [Cobblestone Pavement](https://polyhaven.com/a/cobblestone_pavement) by Charlotte Baglioni | R2. Contrast border around the existing sandstone plaza with 2.4 m repeat. |
| CITY-dusk-01 | [Modern Evening Street](https://polyhaven.com/a/modern_evening_street) by Grzegorz Wronkowski | R3. Renamed 1K HDR to evening.hdr. Filtered as an environment map in Full at dusk. Keep the original sky and fall back to the procedural environment on a failed load. |

The three scans use renamed 1K JPG colour, OpenGL normal and roughness files. Only the colour maps use sRGB. Geometry projection is a runtime edit. These materials apply to matching names in the streamed walk. They do not replace every procedural façade or change saved addresses.

## Alternatives reviewed

- [Mediterranean Town & Plaza](https://www.fab.com/listings/402d42e6-8852-4ea8-999c-6c13c85eef5a) has modular architecture and glTF but no confirmed free entitlement in this project. Keep as visual reference.
- [Ultimate Stylized Nature](https://quaternius.com/packs/ultimatestylizednature.html) is a stylistic alternative for background trees. Keep the existing close-up foliage until a realistic tree passes silhouette, animation and distance tests.
- Existing local sandstone was retained in the walking area so the darker scanned pavement reads as an edging material. Scan resolution is limited to 1K for the Intel UHD test device. Higher resolution requires another measured close-up test.

## Recheck

Run the commands in GRAPHICS.md. Inspect the Full dusk view for woven furniture, dark stone edging and reflection highlights. Look for missing texture warnings, incorrect UV scale on sloped roof faces and the cost of two extra furniture instances. On Low verify the fallback furniture blocks the same footprints. Use Map to preview routes without entering a private session.
