# DateE Desktop (Electron)

Standalone Electron desktop wrapper located alongside [`../web`](../web) that reuses the existing DateE web app (`../dist` when built, or `http://127.0.0.1:5176` during live Vite development). No web source code is duplicated.

## Setup

Run from `work\DateE\desktop` inside the desktop checkout. This worktree has separate local installs for the app and Electron. On a fresh checkout, run `npm.cmd ci` in both the app and desktop folders and build with `npm.cmd run package -- --graphics` from the desktop folder.

```powershell
Set-Location C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\desktop
$env:DATEE_DESKTOP_ROUTE='#walk/d01_central'
.\release\graphics\DateE-win32-x64\DateE.exe
```

## Ultra graphics

Open Walk Sunbeam City with Ctrl+Shift+W, select Central Plaza and choose Ultra. The desktop client remembers this setting. Full and Low remain available. The detailed Bloom building and plaza assets are in desktop-assets/models. Oak and sakura geometry and leaf anchors are under web/public/models/vegetation in this checkout. The Blender sources are in assets/blender. The three plaza and Bloom export scripts use paths relative to their own checkout.

## Run Modes

In Walk city use WASD or arrows to walk, drag to turn, and scroll or use = and - to zoom. Press E to approach the closest venue or use the current entrance. A private date still requires an accepted invite. Use Q to sit, R to stand, or E to toggle at the table. Press Escape to open or close controls. Choose an action and press a letter, number, = or - to rebind it. Assigned keys swap. The keyboard icon opens the same dialog.

Retry reloads a failed area. Return to safe spot moves you back to the last validated public position if one is available. The bookmark and key preferences belong to the local browser profile and loopback origin.

```powershell
# Live development (starts Vite at http://127.0.0.1:5176 or the next free port, then opens Electron)
npm.cmd run dev

# Build ../dist from ../web and launch Electron against it
npm.cmd run start:built

# Launch Electron against an existing ../dist build (serves strictly on 127.0.0.1:5175)
npm.cmd start

# Package a standalone Windows folder at release/DateE-win32-x64/DateE.exe
npm.cmd run package

# Package and check the local Ultra build with the executable closed
npm.cmd run package -- --graphics
node scripts/ultra.mjs
node scripts/controls.mjs --graphics

# Syntax checks and headless smoke test (captures ../.local/desktop-smoke.png)
npm.cmd run check
npm.cmd run smoke
```

## Backend (Optional Full Stack)

The desktop window opens all guest and 3D city views (`/#plaza`, `/#walk/d01_central`, `/#walk/d11_community`, `/#city3d`, `/#avatar`, `/#apartment`, `/#date`) without Docker. To enable accounts, saves, matches, chat, homes, and family features, start the local Nakama + PostgreSQL stack first from `work\DateE`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev
```

## Flags & Security Notes

- Pass `--software-gl` (or set `DATEE_SOFTWARE_GL=1`) if hardware WebGL fails on a GPU driver.
- `server.cjs` binds only to `127.0.0.1` (`5175` by default so `localStorage` persists across restarts; falls back to an ephemeral loopback port if `5175` is occupied) and blocks path traversal.
- `BrowserWindow` runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, blocks external popups/navigation, and exposes only a minimal read-only/route-hash `window.dateeDesktop` helper via `preload.cjs`.
- `release/DateE-win32-x64/DateE.exe` is an unsigned local folder build with no secrets or database data included.
