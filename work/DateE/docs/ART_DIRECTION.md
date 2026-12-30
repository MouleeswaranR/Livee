# DateE — Art Direction & Material System

## Visual Pillars

### Street-level design

Use the Pet Shelter as the street reference. Frame a visible door between two lit windows and keep the approach open. Use cream stone, dark wood, brass edges, amber glass, a saturated local accent and small groups of flowers. Repeat colors at three scales, from the roof and awnings to the shop trim and window boxes. Keep lettering legible from the walking camera. Separate decorative meshes from collision and preserve existing addresses.

| Neighborhood | Distinguishing details |
| --- | --- |
| Community | Paw seal, tiled hip roof, green panel door, yellow valances, sleeping tabby and market square |
| Central | Bloom's striped canopy, fountain, festoon lights and individually signed neighboring shops |
| Residential | Named entrance canopies, planted balconies, contrasting rail panels and glazed doors |
| Entertainment | Bulb-lined marquees and flowering trees flanking the Ferris wheel |
| Nature | Timber ramps, plank bridge, lily pads and a green cabin |
| Coastal | Turquoise café, boardwalk, parasols and outdoor tables |
| Educational | Pediments, paired columns and a planted quadrangle |
| Business | Metal window hoods, tinted lobby glass and geometric planting beds |
| Creative | Stage steps, speakers, music stands and painted panels |
| Romantic | Blush arch, balustrades, flowers and lanterns along the causeway |
| Adventure | Snow caps, icicles, skis and timber lodges |
| Fantasy | Castle turrets, amber lancets and a flower-lined walk between forest and observatory |

Blender supplies the base architecture. The custom shelter lives in `assets/blender/generators/datee_shelter.py`. Street signs, plants, the tabby and reusable façade details are added at runtime in `web/frontages.ts`. Check the result in the game. Run `node scripts/city-gallery.mjs` from `work/DateE` with the local game on port 5173 to capture all twelve district entrances in `.local/sunbeam/index.html`.
Original stylized semi-realistic coastal society blending warmth, human scale, bevelled architectural craftsmanship, and atmospheric storytelling — informed by the environmental craft (without copying IP) of cozy life-sims, painterly open-worlds, European terraces, Japanese machiya timber streets, Indian coastal courtyards, and soft modern glass architecture.

## Color Palette (`assets/blender/generators/datee_materials.py`)
- **Walls & Plasters**: Apricot, terracotta, warm cream, peach, sage, dusty rose, soft lavender, coastal ivory, seafoam, mustard, sky, charcoal, pearlescent futuristic white.
- **Accents & Trim**: Painted teal wood, walnut, honey oak, teak, dark cedar, pale hinoki, brushed brass, warm copper, wrought iron dark, copper patina.
- **Emissives (Dynamic Time-of-Day Scaled)**: Lantern amber, string bulbs, warm window glow, paper lanterns, beacon, neon cyan/pink, crystal, glowing mushrooms. Separate from geometry via `set_emissive_time_of_day()` so assets support sunrise, day, golden hour, sunset, night, rain, snow, and aurora without baked daytime shadows.
- **Water Shader Contract**: Water materials export `datee_shader_hint: "water_wave_foam"`, `datee_wave_speed`, `datee_wave_height`, and `datee_foam_edge` custom extras for runtime Three.js wave/reflection/foam shader upgrades.
- **Replaceable Dynamic Surfaces**: Artwork canvases and signage carry `datee_dynamic_surface` metadata (`"artwork"` or `"signage"`) so user murals, photos, and business brands swap at runtime without baking private memories into public GLBs.
