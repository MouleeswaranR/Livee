# Central lighting on DateE Desktop

Use the desktop checkout on `desktop-02`. From `work/DateE`, run `npm.cmd --prefix desktop run start` after a build, or open `desktop/release/lighting05/DateE-win32-x64/DateE.exe`. In Walk city, choose Central Plaza and Ultra. The four times are Dawn, Noon, Golden hour and Night. Existing saves keep using `Dusk` for the golden hour.

## Looking around

- Use the sun and cloud button at the bottom right for **Light and weather**. Escape closes the dialog. Its preferences stay on this computer.
- **Preview portrait** turns the local avatar toward the lens. **Back to walk** or movement returns to the street. Preview in open space so that the camera has clearance. Selecting a new time keeps the current position.
- **After rain** darkens exposed paving and adds sky and lamp reflections. **Screen reflections** adds a depth trace for nearby visible scenery. It is optional and more expensive. Offscreen surfaces fall back to the sky and the main entrance light. Dry streets are the default. There is no weather simulation.
- **Close-up skin softness** is an experimental warm rim term on the local portrait rig. It fades out with distance. A full subsurface simulation, motion blur, depth of field and ray tracing are outside this walking pass.
- Switch **Optional effects** off to draw directly with the native antialiased canvas and keep the moving key light and baked indirect light. Full and Low remain available. The extra rendering pass requires floating-point colour attachments. If unavailable, the renderer keeps the direct view.

## Lighting and budgets

The procedural environment draws its highlight from the same direction as the sun or moon. For golden hour, the local evening HDR replaces the gradient when loaded. Blender measured the strongest texel at UV (0.769043, 0.651367), with the origin at bottom left. The engine rotates the prefiltered texture so that sampling the world-space key direction finds that bright spot. The visible sky is independent. The HDR is the project's existing local probe.

The directional shadow covers 52 metres at 2048 pixels. The target snaps in light space. There is one shadow-casting directional light and **zero shadow-casting local lamps**. Four point lights cover the nearest fixtures, including the café, neighbouring shops, lanterns and candles. A separate existing district light is inactive in Central. Static table and chair shading uses local radial masks. Feet use the walking controller's floor height.

The generated RGB map stores reflected lamp irradiance in two 384 × 192 storeys. The offline integrator uses the three measured shop envelopes, including the neighbours' rotations, and the shared fixture list. It approximates diffuse reflection from wall and ceiling patches at one receiver height per storey. It cannot capture fine furniture occlusion. It contains no direct sunlight, moonlight or outdoor shadows. Rebuild it after moving lights or walls.

The optional HDR pass samples scene depth and linear colour from one render. It resolves edges before adding a small quarter-resolution highlight blur and applies ACES and display colour conversion once. A direct draw bypasses the effect targets. No additional geometry pass or per-lamp shadow cubemaps are required. The native pixel ratio is capped at one in Ultra, with the existing lower adaptive setting.

## Local reproduction on Windows

Run these in PowerShell from the desktop application's `work/DateE` directory.

```powershell
node scripts/bake-lighting.mjs
node --test tests/ultra-lighting.test.ts
npm.cmd run check
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --prefix desktop run check
npm.cmd --prefix desktop run package -- --lighting --skip-build
node desktop/scripts/lighting.mjs
node desktop/scripts/lighting.mjs --cafe --compact
```

The packaging command refreshes only the named lighting build. Each check uses a new local Electron profile. Screenshots go to `.local/lighting05` and `.local/lighting05/compact`. The café check uses the existing walk handoff. Compare time of day at the same camera, signs and eye detail, shadow direction and the same dry surface with bloom off, then wet with each reflection mode. The final steps move with optional effects off and switch to Full and Low. Do not treat screenshot timing as a benchmark.

