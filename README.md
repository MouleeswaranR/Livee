# DateE — Sunbeam City

DateE is a local-first, browser-based 3D social city built with React, TypeScript, Vite, Three.js / React Three Fiber, Nakama, and PostgreSQL. The application code and assets live under [`work/DateE`](work/DateE).

## Desktop checkout

This checkout uses branch `desktop-02`. Start in `C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE`. See [the desktop guide](work/DateE/desktop/README.md) for Windows setup, Ultra graphics, camera controls and verification. Use the sibling DateE checkout for web hosting.

## Test the app from the first page

Follow the [numbered walkthrough](docs/WALKTHROUGH.md) for guest exploration, two-person visits, homes, privacy, simulated purchases and offline checks. Each step lists the browser profile and expected result.

For an interactive copy with saved progress and CSV export, run these commands in PowerShell from the repository root. The checklist works offline and uses the local app on port 5173 for its links.

```powershell
Set-Location .\work\DateE
node scripts/walkthrough.mjs
Start-Process .\.local\walkthrough.html
```

## Prerequisites

- **Windows PowerShell 5.1+**
- **Node.js `24.12.0`** (pinned in [`work/DateE/.node-version`](work/DateE/.node-version)) and **npm `11.6.2` or `11.7.0`** — enforced by `Start.ps1`
- **Docker Desktop** (Linux containers) — required for the Nakama `3.34.0` + PostgreSQL `16.11` backend
- **Google Chrome** — used by the Playwright browser suite
- **Blender `5.2.0` LTS** *(optional)* — only needed to regenerate `.blend` source assets and re-export GLB files

## Quick Start (Full Local Stack)

Start **Docker Desktop** and wait for its engine to be ready. Open PowerShell in the folder containing this README. The first launch needs internet access for missing packages and Docker images.

```powershell
Set-Location .\work\DateE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
```

`Start.ps1` will:
1. Check the Node.js and npm versions.
2. Run `npm.cmd ci` if `node_modules/.package-lock.json` is missing.
3. Generate local dev credentials in ignored `.local/dev/` (`db.env` and `nakama.yml`).
4. Bundle the Nakama runtime (`infra/build.mjs` → `.local/modules/index.js`).
5. Start PostgreSQL and Nakama via Docker Compose (`datee-dev`), run migrations, and wait for health.
6. Launch the Vite dev server and open **http://127.0.0.1:5173/**.

Everything binds to loopback only (`127.0.0.1:5173` for the app, `127.0.0.1:7350` for the Nakama API). PostgreSQL and admin ports stay private to the Compose network.

Stop Vite with `Ctrl+C`. Manage the backend containers from `work\DateE`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Action status
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Action stop
```

### Check the installation

Open [Pet Shelter Square](http://127.0.0.1:5173/#walk/d11_community) and choose **Post Office** under **Walk to…**. To check the backend, run the following in another PowerShell window.

```powershell
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:7350/healthcheck).StatusCode
```

Expect `200`. If the check fails, confirm Docker Desktop is running and use the status command above. If Vite reports port 5173 is busy, close the previous DateE server with Ctrl+C in its terminal. The app uses a fixed port. After changing server code, stop Vite and rerun `Start.ps1`. After pulling a changed lockfile, run `npm.cmd ci` from `work\DateE` first.

Stopping the stack preserves local accounts and saves under `.local/dev/data`. Keep the whole `.local/dev` directory private and intact.

## Frontend-Only Preview (No Docker)

To explore the 3D city, plazas, apartment preview, and guest routes without starting Docker (server saves, accounts, matches, and chat will be unavailable):

```powershell
Set-Location .\work\DateE
npm.cmd ci
npm.cmd run dev
```

For a production build preview, stop the dev server first. From `work\DateE`, run the following and open the URL Vite prints.

```powershell
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 5173
```

## Hosted web build and walk performance

For Cloudflare, use `work/DateE` as the project root. Run `npm ci` with development and optional dependencies enabled, then `npm run build:hosted`. Publish the complete `dist` directory, including `_headers`. Keep the existing public client settings `VITE_NAKAMA_HOST` (bare Render hostname) and `VITE_NAKAMA_SERVER_KEY` in the build environment. Never put admin credentials or database secrets in Vite variables.

The hosted build produces content-versioned models and textures in `assets/city`. Keep the original models in the output for browsers that cannot unpack the compressed copies. The browser draws the map. The renderer can temporarily reduce resolution under sustained load. The **Low graphics** button is still available for slower devices.

To profile the hosted build on loopback without a live account, start a separate PowerShell session in `work\DateE` with Chrome installed. These placeholder settings are for testing only.

```powershell
$env:VITE_NAKAMA_HOST = 'datee.invalid'
$env:VITE_NAKAMA_SERVER_KEY = 'test-graphics-only'
npm.cmd run build:hosted -- --outDir ../.local/city-hosted
node scripts/measure-web-walk.mjs
```

The check opens Community, walks to the Post Office and crosses into Nature. It records fresh and repeat visits and Low graphics under `.local/city-measures`, then tests recovery from a damaged model. Compare frame gaps and bytes on the same device. Local timings exclude internet latency.

## Electron Desktop App

An Electron desktop wrapper lives alongside `web/` in [`work/DateE/desktop`](work/DateE/desktop) and reuses the existing web code without duplicating it:

```powershell
Set-Location .\work\DateE\desktop
npm.cmd install
npm.cmd run start:built   # builds ../dist and launches Electron on 127.0.0.1:5175
npm.cmd run dev           # starts Vite (if needed) and opens Electron in dev mode
npm.cmd run package       # writes unsigned local build to release/DateE-win32-x64/DateE.exe
```

See [`work/DateE/desktop/README.md`](work/DateE/desktop/README.md) for details, flags, and smoke-test instructions.

## Main Routes

Open these paths at `http://127.0.0.1:5173/`:

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/#plaza` | Sunbeam Plaza and Bloom Café |
| `/#walk/d01_central` | Walkable connected 3D city across the districts (WASD / arrows / touch pad, drag to look) |
| `/#walk/d11_community` | Pet Shelter Square (hero shader and PBR showcase) |
| `/#city3d` | Orbit 3D City Explorer with scene, mood, and quality toggles |
| `/#city` | Homes overview (Sunset Terrace and Meadow Court) |
| `/#avatar` | Character creator and local SVG export |
| `/#apartment` | Apartment studio preview (`/#apartment/meadow` for Meadow Court) |
| `/#date` | Dream date postcard generator and Secret Garden |
| `/#matches`, `/#relationships`, `/#home`, `/#shared-home`, `/#pets`, `/#mailbox`, `/#family`, `/#memories`, `/#world`, `/#economy` | Resident features (require local adult pilot account) |
| `/#settings`, `/#moderation`, `/#pilot` | Account controls, moderation, and pilot metrics |

## Local Pilot & Operator Commands

With the dev stack running, run from `work\DateE`:

```powershell
# Issue a single-use local adult pilot pass -> .local/dev/adult-pass.txt (keep private, delete after use)
node infra/pass.mjs

# Read a local test verification/recovery ticket -> .local/dev/delivery.txt (keep private, delete after use)
node infra/operator.mjs inbox TICKET

# Grant or revoke local moderation access
node infra/operator.mjs moderator USER_ID
node infra/operator.mjs revoke USER_ID
```

Do not use real identities or private data in the local pilot.

## Tests, Checks & Asset Validation

Run from `work\DateE`. Test mode uses an isolated Compose project (`datee-test`), database, port `17350`, and fixed UTC clock (`-Time`) so development data is untouched.

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run build
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action stop
```

- `npm.cmd run browser` runs Playwright with installed Chrome on `http://127.0.0.1:5174`.
- `npm.cmd run restart-test` serves a preview on port `5176`, restarts the test containers and advances the test clock. Run it separately from browser tests. Start test mode again with the default clock before repeating the suite.
- Asset validation: `node scripts/asset-pipeline/validate_assets.mjs`.
- Performance & offline audit: `node scripts/perf-audit.mjs` (writes `.local/perf-report.json`).
- Backup / restore / packaging: `node infra/backup.mjs dev`, `node infra/restore.mjs <backup-dir> restore`, `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\package.ps1`, and `node scripts/release-drill.mjs`.
- See the [verification record](docs/iteration-status.md) for results, retries and deferred checks. Release tooling under Iteration 13 is still being verified.

## Repository Layout

```text
DateE/
├── AGENTS.md                  # Workspace rules and verification workflow
├── PLAN.md                    # Browser-first roadmap
├── README.md                  # This quick-start guide
└── work/DateE/
    ├── Start.ps1              # Windows full-stack launcher
    ├── infra/                 # Compose config, stack.ps1, secret gen, bundler, operator scripts
    ├── server/                # Nakama runtime (TypeScript -> .local/modules/index.js)
    ├── shared/                # Shared world, street, collision, and domain logic
    ├── web/                   # React + R3F frontend and public/ 3D models & textures
    ├── tests/                 # Unit (*.test.ts), Playwright (*.spec.ts), and restart tests
    ├── assets/                # Editable Blender source files, generators, previews, licenses
    ├── scripts/               # Blender build scripts and asset validation pipeline
    └── docs/                  # Detailed user guide, city master plan, asset & perf docs
```

## Privacy & `.gitignore`

`.local/` is gitignored and holds local credentials (`db.env`, `nakama.yml`), PostgreSQL data directories, temporary pass/delivery files, the compiled server bundle, the npm cache (`.npmrc`), debug logs, and local screenshots. Blender backup files (`*.blend1`, `*.blend@`), Python bytecode (`__pycache__/`, `*.py[cod]`), stray env/credential files, dumps/backups, and OS clutter are also ignored. Never commit secrets, real user data, or database dumps.

## More Documentation

- Operator guide (install, upgrade, backup/restore, trusted LAN opt-in, moderation, limits): [`work/DateE/docs/OPERATOR_GUIDE.md`](work/DateE/docs/OPERATOR_GUIDE.md)
- Full feature walkthrough and iteration guide: [`work/DateE/docs/README.md`](work/DateE/docs/README.md)
- City master plan and art/performance docs: [`work/DateE/docs/CITY_MASTER_PLAN.md`](work/DateE/docs/CITY_MASTER_PLAN.md), [`work/DateE/docs/PERFORMANCE_BUDGET.md`](work/DateE/docs/PERFORMANCE_BUDGET.md)
- Local asset licenses: [`work/DateE/assets/licenses/ASSET_LICENSES.md`](work/DateE/assets/licenses/ASSET_LICENSES.md)
- Asset credits (bundled fonts, icons, artwork): [`work/DateE/assets/README.md`](work/DateE/assets/README.md)
