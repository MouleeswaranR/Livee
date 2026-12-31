# DateE Desktop (Electron)

Standalone Electron desktop wrapper located alongside [`../web`](../web) that reuses the existing DateE web app (`../dist` when built, or `http://127.0.0.1:5173` during live Vite development). No web source code is duplicated.

## Setup

Run from `work\DateE\desktop` inside the desktop checkout. This machine uses a separate Git worktree. Its app and Electron dependencies are linked to the existing local installs. Skip installation here. On a fresh independent checkout, run `npm.cmd ci` in both the app and desktop folders.

```powershell
Set-Location C:\Users\ffmou\Desktop\plans\DateE\work\DateE-Desktop\work\DateE\desktop
$env:DATEE_DESKTOP_ROUTE='#walk/d01_central'
.\release\controls\DateE-win32-x64\DateE.exe
```

## Run Modes

In Walk city use WASD or arrows to walk, drag to turn, and scroll or use = and - to zoom. Press E to approach the closest venue or use the current entrance. A private date still requires an accepted invite. Use Q to sit, R to stand, or E to toggle at the table. Press Escape to open or close controls. Choose an action and press a letter, number, = or - to rebind it. Assigned keys swap. The keyboard icon opens the same dialog.

Retry reloads a failed area. Return to safe spot moves you back to the last validated public position if one is available. The bookmark and key preferences belong to the local browser profile and loopback origin.

```powershell
# Live development (starts Vite at http://127.0.0.1:5173 if not already running, then opens Electron)
npm.cmd run dev

# Build ../dist from ../web and launch Electron against it
npm.cmd run start:built

# Launch Electron against an existing ../dist build (serves strictly on 127.0.0.1:5175)
npm.cmd start

# Package a standalone Windows folder at release/DateE-win32-x64/DateE.exe
npm.cmd run package

# Refresh the controls build after closing the test executable
npm.cmd run package -- --controls
node scripts/controls.mjs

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
