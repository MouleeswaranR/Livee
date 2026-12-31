# DateE — Local Operator Guide (Windows)

This guide covers installing, packaging, backing up, restoring, upgrading, operating, and optionally sharing **DateE — Sunbeam City** on a trusted private local network. Loopback (`127.0.0.1`) is the default; never expose PostgreSQL, Nakama's admin console, or local pilot scripts to the public internet.

## 1. Prerequisites

- **Windows 10/11** with **Windows PowerShell 5.1+**
- **Node.js `24.12.0`** and **npm `11.6.2` or `11.7.0`** (pinned in `.node-version`)
- **Docker Desktop** (Linux containers) for PostgreSQL `16.11-alpine` and Nakama `3.34.0`
- **Google Chrome** for Playwright verification
- **Blender `5.2.0` LTS** *(optional)* — only needed to rebuild `.blend` source assets

## 2. Fresh Installation (Offline-Capable After First Pull)

Once `node_modules` and Docker images (`postgres:16.11-alpine`, `registry.heroiclabs.com/heroiclabs/nakama:3.34.0`) are present, DateE runs fully offline with **zero external runtime requests**.

From PowerShell in `work\DateE`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
```

`Start.ps1` verifies Node/npm versions, installs dependencies if missing, generates random local secrets under ignored `.local\dev\`, bundles `server/` → `.local\modules\index.js`, starts PostgreSQL and Nakama (`datee-dev`, `127.0.0.1:7350`), runs database migrations, waits for `/healthcheck`, and launches Vite at `http://127.0.0.1:5173/`.

## 3. Packaging & Upgrading

Build a self-contained local release bundle (no `.local/dev` secrets or database data included):

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\package.ps1
```

Output lands in `.local\release\` with `dist/` (built web app + PWA manifest + versioned `/sw.js`), `modules/index.js`, `infra/`, `Start.ps1`, docs, and `release-manifest.json` (SHA-256 hashes, `containsSecrets: false`).

**To upgrade an existing local installation safely:**

1. Take a verified backup first (`node infra/backup.mjs dev`).
2. Pull/update repository code and run `npm.cmd ci` if `package-lock.json` changed.
3. Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev` — rebuilds `.local/modules/index.js` and runs `nakama migrate up` idempotently while keeping `.local/dev/data` intact.
4. Rebuild the browser bundle with `npm.cmd run build` (clients upgrade cleanly via the service worker **Update now** prompt without losing drafts).

## 4. Backup & Restore

Backups export PostgreSQL via `pg_dump` with a SHA-256 checksum and per-collection row counts (`manifest.json`), written to gitignored `.local\backups\<mode>-<timestamp>\`:

```powershell
# Create a verified backup of the dev stack (no secrets stored in manifest.json)
node infra/backup.mjs dev

# Verify restoring into an isolated disposable stack (datee-restore on 127.0.0.1:27350)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode restore
node infra/restore.mjs .local\backups\<backup-folder> restore
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode restore -Action stop
```

Safety guards in `infra/restore.mjs` (`shared/release.ts`):
- Restoring directly onto `dev` is **refused** to protect live local saves.
- Restoring onto `test` requires the explicit `--confirm-target` flag.
- SHA-256 mismatch aborts **before** running `psql`.
- Post-restore checks confirm `users` and every `storage` collection count match `manifest.json`.
- Never commit `.local/backups/` or `.sql` dumps to Git.

## 5. Optional Trusted Private LAN Testing

DateE binds to `127.0.0.1` by default. To test from a trusted phone on the same private Wi-Fi/LAN (**only when you explicitly want LAN access**):

```powershell
# Replace with your host PC's private RFC1918 IPv4 address (wildcard 0.0.0.0 and public IPs are rejected)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev -Bind 192.168.1.42
npm.cmd run preview -- --host 192.168.1.42 --port 5173 --strictPort
```

Allow **only** TCP `5173` and `7350` on your **Private** Windows Defender Firewall profile for that session, and remove the rule when finished. Keep PostgreSQL (`5432`) and Nakama Console (`7351`) unpublished. Note that `web/session.ts` defaults to `127.0.0.1` on loopback; update the host or run behind a local private reverse proxy only when intentionally enabling LAN clients.

## 6. Inviting Adult Testers & Moderation

From `work\DateE` with `datee-dev` running:

```powershell
# Issue a single-use 24h adult pilot pass -> .local\dev\adult-pass.txt (delete after redemption)
node infra/pass.mjs

# Read a local verification/recovery inbox ticket -> .local\dev\delivery.txt (no real email/SMS sent)
node infra/operator.mjs inbox <TICKET>

# Grant or revoke local moderator access
node infra/operator.mjs moderator <USER_ID>
node infra/operator.mjs revoke <USER_ID>
```

- New and upgraded accounts default to private (`discover: false`, `online: false`).
- Moderators review reports, decisions (`Dismiss`, `Warn`, `Suspend`), appeals (`Uphold`, `Reverse`), creator market listings (`/#economy` Review queue), community landmarks (`/#world`), and restricted consent audit history (`/#moderation`, `/#pilot`).
- Moderators cannot decide their own report or a report filed against them.
- All currency, India-price catalog SKUs (`₹249/mo` City Pass, `₹99` premium dates, etc.), checkout callbacks, and refunds under `/#economy` are **local simulations** with zero real money. Core matching, text, safety, consent, basic transport, 4-room starter home, relationships, basic wedding, and family features remain free.

## 7. Recovery, Capacity & Troubleshooting

| Situation | Action |
| --- | --- |
| Nakama healthcheck fails | Run `docker compose -p datee-dev -f infra/compose.yml logs nakama`; keep `.local/dev/nakama.yml` and `.local/dev/data` matched. |
| Browser shows `Offline` / `Reconnect` | Restart the stack with `infra/stack.ps1 -Mode dev` and click **Reconnect**. Guest pages (`/`, `/#avatar`, `/#apartment`, `/#date`) remain available offline via `/sw.js`. |
| Café room capacity | Start with **2 participants per room/table** (as designed). Set larger group event caps only after measuring CPU, memory, and frame times on your target hardware. |
| Stale service worker after rebuild | Reload once and click **Update now**. Never unregister caches manually unless resetting a corrupted browser profile. |
| Test stack cleanup | `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action stop` (never run destructive commands against `dev`). |

## 8. Known Limits (Local Release)

- **Physical phone hardware & private LAN**: automated checks use Chrome desktop + `390×844` touch emulation and loopback (`127.0.0.1`). Real mobile GPU FPS, thermal behavior, OS push permissions, and physical LAN discovery remain unverified.
- **Software WebGL (`SwiftShader`)**: automated measurements run under SwiftShader rather than a discrete desktop GPU; see `docs/PERFORMANCE_BUDGET.md` for actual recorded numbers and `d11_community` load timing (`~24.7 s` on SwiftShader with zero console errors following the foliage/canopy pass).
- **Simulated services**: email/SMS delivery, Razorpay-candidate checkout/refunds, adult eligibility passes, and AI/translation helpers use deterministic local fakes. Public hosting, HTTPS, live payments, and store distribution belong to optional Iterations 14–15.
