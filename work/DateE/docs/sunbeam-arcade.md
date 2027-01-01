# Sunbeam Arcade · Desktop 03 and 04

On the Windows desktop client, open Central Plaza, choose **Ultra** and choose **Posy Florist**, **Hearth Bakery** or **Folio Books** from **Walk to a place**. These are display storefronts. The leaves swing inward on approach. The existing terrace collision stays active, including behind the door. No private interior or new business activity is unlocked.

## Blender source and scale

Open [sunbeam_arcade.blend](../assets/blender/buildings/sunbeam_arcade.blend). Search the Outliner for `close_Posy`, `close_Hearth` or `close_Folio` and frame the hierarchy. The three sets named close, middle and distant contain linked mesh instances. The file opens on the linked presentation scene with a ready-to-render camera. Switch scenes to **03 - Parts and scale references** for the kit. The separate Fit group of objects shows the scale mannequin, seated mannequin, chairs, frame and hinged leaf.

- One Blender unit is one metre. Z is up, negative Y faces the pavement. The glTF export maps these to positive Y and positive Z. A part starts at the centre of its base or mounting edge. The door origin sits on its left hinge. Kerb curves pivot around the centre of their arc.
- Bays snap every 3.2 m between left and right sockets. Floor pitch is 3.6 m, the door opening is 1.24 m wide with a 1.22 m leaf, and the seat plane is 0.45 m above ground. The 1.76 m avatar is a local scale reference only. A ramp rises 0.30 m over 3.60 m.
- The Metres UV layer projects each face onto its dominant plane with one repeat per metre along the projected axes. Arc_ materials use linear base colours, distinct metallic and roughness values and warm emission. Shop palette overrides and live lettering are applied in the Ultra renderer.
- Each part has a collider role and dimensions in metres. Gameplay uses the matching existing 9.8 × 8.6 m lot boxes at x = 14, 24 and 34, z = −42 in Central. Render detail changes with distance and keeps a buffer between switching thresholds to avoid flicker. The Full street remains available during loading and on failure.

## Asset register

| Final ID | Inputs and proof | Creator and rights | Changes and credit |
| --- | --- | --- | --- |
| sunbeam/arcade/fit | [Local Blender generator](../scripts/blender/build_arcade.py) and editable scene above | Original DateE project geometry, no external source URL | Scale mannequins and seat fixtures. No third-party credit required. |
| sunbeam/arcade/{close,middle,distant} | Same source, exported to desktop-assets/models/arcade | Original DateE geometry and materials. No downloaded pack or external licence | Linked modular parts, snap points, collider metadata, shop assemblies and distance variants. No third-party credit required. |
| CEN/arcade/{Posy,Hearth,Folio} | [Desktop assembly](../web/UltraArcade.tsx) | Original layouts using the same kit | Palette swaps and sign textures using the local system serif font. No font file redistributed. |

## Rebuild on Windows

From the desktop checkout's work/DateE folder, run the following in PowerShell. The generator replaces its own .blend and GLB exports. Preserve any hand edits in a separate file before regenerating.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/blender/build_arcade.py -- --render-preview
node --test tests/arcade-kit.test.ts
npm.cmd run build
npm.cmd --prefix desktop run package -- --arcade --skip-build
node desktop/scripts/arcade.mjs
```

The isolated test package runs from desktop/release/arcade04/DateE-win32-x64/DateE.exe. Test captures go to .local/arcade04. Selecting Full or Low restores the original terrace row.

## Desktop 04 · Materials

The Ultra arcade loads the twelve 512 px maps on approach. Full and Low use the web terrace row. Each tile set in `desktop-assets/models/arcade/` has three PNGs. The colour texture is sRGB. The normal texture is OpenGL with the renderer correcting for glTF V orientation. The packed texture has ambient occlusion in red, roughness in green and height in blue. The renderer never treats blue as metal. Brass and iron retain the original Blender metallic values.

| Asset prefix | Source and creator | Licence evidence |
| --- | --- | --- |
| paving | [Cobblestone Pavement](https://polyhaven.com/a/cobblestone_pavement) by Charlotte Baglioni | [Poly Haven CC0](https://polyhaven.com/license) |
| plaster | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) by Amal Kumar | [Poly Haven CC0](https://polyhaven.com/license) |
| tile | [Roof Tiles](https://polyhaven.com/a/roof_tiles) by Stephan Seeliger | [Poly Haven CC0](https://polyhaven.com/license) |
| stucco | [Plaster 001](https://ambientcg.com/view?id=Plaster001) from ambientCG | [ambientCG CC0](https://docs.ambientcg.com/license/) |

No attribution is required. DateE modifications include neutralising strong casts, downsampling, baking scanned height gradients and crevices into normals and AO, and packing the channels. The artist reference is a 1.22 m door. The paving has approximately 33 cm courses. Live Blender MCP inspection found 44 ridges and 12 courses in the roof scan. The client maps the scan to 6.4 by 4.32 metres across two bays, projects each slope downhill and preserves the original gutter and overhang. There is no tessellation or per-frame displacement. The opening lights, curtains, books, flowers, bakery shelves and apartment artwork are original canvas textures. Close panes use single-pass alpha and clearcoat over recessed displays. Distant panes omit this pass.

### Reproduce the material bake

From the desktop app folder, place the three Poly Haven 1K JPG sets under `.local/surface04/`, preserving filenames such as `roof_tiles_nor_gl_1k.jpg`. Each needs `diff`, `nor_gl`, `arm` and `disp`. Save ambientCG's `Plaster001_1K-JPG.zip` there as `plaster.zip`. Run the following in PowerShell. The bake writes only texture files and a local swatch strip. It does not rebuild the geometry.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/blender/bake_arcade.py
node --test tests/arcade-materials.test.ts tests/arcade-kit.test.ts
```
