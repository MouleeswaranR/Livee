# DateE — Sunbeam City

DateE is a local-first, browser-based 3D social city built with React, TypeScript, Vite, Three.js / React Three Fiber, Nakama, and PostgreSQL. The application code and assets live under [`work/DateE`](work/DateE).

## Prerequisites

- **Windows PowerShell 5.1+**
- **Node.js `24.12.0`** (pinned in [`work/DateE/.node-version`](work/DateE/.node-version)) and **npm `11.6.2` or `11.7.0`** — enforced by `Start.ps1`
- **Docker Desktop** (Linux containers) — required for the Nakama `3.34.0` + PostgreSQL `16.11` backend
- **Google Chrome** — used by the Playwright browser suite
- **Blender `5.2.0` LTS** *(optional)* — only needed to regenerate `.blend` source assets and re-export GLB files

## Quick Start (Full Local Stack)

Start **Docker Desktop** first, then open PowerShell in the repository root:

```powershell
Set-Location .\work\DateE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
```

`Start.ps1` will:
1. Check the Node.js and npm versions.
2. Run `npm.cmd ci` if `node_modules` is missing.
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

Re-run `Start.ps1` after changing server code so the Nakama bundle is rebuilt and reloaded.

## Frontend-Only Preview (No Docker)

To explore the 3D city, plazas, apartment preview, and guest routes without starting Docker (server saves, accounts, matches, and chat will be unavailable):

```powershell
Set-Location .\work\DateE
npm.cmd ci
npm.cmd run dev
```

For a production build preview:

```powershell
npm.cmd run build
npm.cmd run preview
```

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
| `/#matches`, `/#relationships`, `/#home`, `/#shared-home`, `/#pets`, `/#mailbox`, `/#family`, `/#memories`, `/#world` | Resident features (require local adult pilot account) |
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
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action reset
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run browser
npm.cmd run restart-test
npm.cmd run build
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action stop
```

- `npm.cmd run browser` runs Playwright with installed Chrome on `http://127.0.0.1:5174`.
- `npm.cmd run restart-test` checks persistence across a simulated container restart and clock advance on port `5176`.
- Asset validation: `node scripts/asset-pipeline/validate_assets.mjs`.
- Known current issue: `npm.cmd test` currently fails `tests/floors.test.ts` because `web/floors.ts` uses an extensionless `./controls` import under Node 24's ESM runner (38/39 tests pass; Vite build/lint/tsc pass).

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

- Full feature walkthrough and iteration guide: [`work/DateE/docs/README.md`](work/DateE/docs/README.md)
- City master plan and art/performance docs: [`work/DateE/docs/CITY_MASTER_PLAN.md`](work/DateE/docs/CITY_MASTER_PLAN.md), [`work/DateE/docs/PERFORMANCE_BUDGET.md`](work/DateE/docs/PERFORMANCE_BUDGET.md)
- Local asset licenses: [`work/DateE/assets/licenses/ASSET_LICENSES.md`](work/DateE/assets/licenses/ASSET_LICENSES.md)
- Asset credits (bundled fonts, icons, artwork): [`work/DateE/assets/README.md`](work/DateE/assets/README.md)
