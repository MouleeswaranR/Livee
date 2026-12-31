# DateE web deployment with Cloudflare Pages, Render and Neon

**Decision — start with an invite-only, scheduled ₹0 pilot.** Use one shared Nakama server for the whole city. Keep the website available between sessions. Expand access only after measuring database usage, server memory and reconnect behaviour. These free plans cannot guarantee continuous multiplayer.

This is a deployment plan. No accounts, resources or public endpoints have been created. [Project verification](iteration-status.md) covers the local release and local pilot adapters. It does not establish hosted readiness. Get explicit approval before connecting accounts or publishing. Use synthetic adults through the verification phase.

## 1. Where everything runs

| Component | Location | What goes there |
| --- | --- | --- |
| Browser or installed PWA | Player device | Three.js rendering, animation, camera, controls, local collision prediction, public asset cache |
| Cloudflare Pages Free | https://YOUR-SITE.pages.dev | Vite dist, public GLBs, textures, fonts, manifest and service worker |
| Render Free Web Service | https://YOUR-API.onrender.com and wss://YOUR-API.onrender.com | One Docker container running Nakama and DateE's compiled game module, authoritative RPCs, chat, presence and live matches |
| Neon Free | Private credentials held on Render | PostgreSQL users, permissions, durable game state, ledgers, moderation and recovery records |

The browser downloads public files from Pages and connects directly to Render over TLS on port 443. Only the server talks to Neon during gameplay. No purchased domain, separate chat service, desktop installer, always-on developer PC or Blender process is needed. Keep Blender source files local. Never serve private media from Pages.

### Free limits and stop conditions

| Check | Consequence |
| --- | --- |
| [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) and [static pricing](https://developers.cloudflare.com/pages/functions/pricing/) | Static requests are free. Free projects allow 20,000 files and 25 MiB per file. The inspected build had 168 files, about 70 MiB total and 9.5 MiB for its largest file. Recheck each build. Split or compress oversized models. |
| [Render Free](https://render.com/docs/free) | 750 instance hours per workspace per month. One service running for 31 days uses 744 hours. Avoid additional running services. After 15 minutes without inbound HTTP or WebSocket messages the service can sleep. Wake-up can take about a minute. Local filesystem changes disappear. Free Render Postgres expires after 30 days, so skip it. |
| [Neon Free](https://neon.com/pricing) | Budget 100 CU-hours per project per month. At 0.25 CU continuously active, 31 days would need 186 CU-hours. Even at that size, 100 hours of compute units covers only 400 active hours. Higher compute reduces that time. Check actual storage, transfer, restore history and compute allowances in the console before launch. |

Keep all three projects on Free. Decline paid upgrades, paid add-ons and automatic extra usage. Check workspace-wide bandwidth and build usage too. Set internal warnings at 70% and pause new admissions at 85% of any quota or sooner if projected usage exceeds the month. These are proposed operating thresholds. Alerts do not enforce a spending cap. If a provider requires a paid feature, stop and reduce scope.

## 2. Feature coverage and release tests

Use [the roadmap](../PLAN.md) and [walkthrough](WALKTHROUGH.md) alongside this table. Each row is a hosted acceptance test. Keep every durable change on the server and verify it again after restart.

| Area | Hosting and acceptance check |
| --- | --- |
| Guest visit, invitations and avatars | Open a shared URL in a clean browser. Verify guest exploration, avatar editing, returning visits and separation of public and private fields. Provide an offline or waiting screen while Render wakes. |
| One connected city | Load district models on demand. Walk between all 12 districts, including the shelter, shops, cafés, residences and woodland. Check transport, collision, turning, foliage, camera obstruction and low-data fallback. District changes must preserve identity and progress. |
| Accounts and moderation | Verify eligibility, sign-in, session refresh, account recovery, discovery preferences, dating and social modes, blocking, reporting, appeals, deletion and moderator-only access. Deny local pass issuance and test actions in hosted mode. |
| Multiplayer and first dates | Use two independent profiles for matching by virtual location, private café seating, movement, text chat, consent, leaving and return visits. A third profile must fail to join or read the private room. Check declined and expired invitations. |
| Housing and solo life | Check professions, earnings, activities, inventory and apartment ownership. Each normal building has 200 logical homes. Load the hall, bedroom, kitchen and restroom on entry. Test first and last units, duplicate claims and unauthorized entry. Capacity is independent of concurrent player count. |
| Relationships and shared homes | Verify mutual affection, consent changes, shared access, pets, care and separation. Revoke active subscriptions and entry immediately. Refresh stale tabs and verify access remains revoked. |
| Families, aging and memories | Verify opt-in private family state, slow aging, timelines, anniversaries, journals and calendar privacy. Resume after sleep without missing or duplicating elapsed outcomes. |
| Communities and events | Test membership, transport, invitations, group permissions, leaving and blocked users. Confirm public locations never reveal private chat or precise real-world location. |
| Economy | Keep virtual credits, rewards, purchases, creator items and refunds simulated. Retry a transaction after a dropped connection and confirm exactly one ledger entry and one inventory change. |
| PWA and accessibility | Verify install, update, offline shell, reduced motion, keyboard, touch, readable focus, reconnect and sign-out cache isolation. Never cache authenticated responses or private messages in the public service worker cache. |
| Optional pilot features | Exercise admission limits, pause controls, consent for real-world plans and local adapter simulations with test data. Keep live payments, SMS, email, external push, actual bookings, deliveries and private photo uploads disabled. Use in-app reminders while connected. |

This three-service plan covers the game and local simulations. It does not supply independent adult verification, message delivery outside the app, payment processing or a private media pipeline. Keep real dating registration closed until eligibility, recovery, moderation staffing, privacy and safety requirements are met. Native store distribution is outside this web plan.

## 3. Prepare the repository before publishing

Paths below are relative to [work/DateE](../work/DateE/). The repository root containing PLAN.md is two levels higher. Preserve the current localhost and isolated test configurations.

1. Update [web/session.ts](../work/DateE/web/session.ts). It currently uses 127.0.0.1, port 7350 and insecure sockets. Read the proposed public build variables below in production. Require a valid remote hostname, use port 443, enable TLS in the Nakama Client constructor and call client.createSocket(true, false). Fail the production build if configuration is missing. A visitor's localhost cannot reach the hosted game.
2. Replace the fixed five-second startup assumption with a visible waking state, cancellable bounded retry with backoff and a manual retry option. Reauthenticate or refresh, reconnect the socket, fetch authoritative state and rejoin only if still permitted. Never automatically replay purchases, consent or messages without deduplication.
3. Audit [the runtime build](../work/DateE/infra/build.mjs), direct Nakama APIs and operator RPCs. Disable local issuers, development shortcuts, fixtures and test clocks. Enforce roles, invite limits, ownership, message limits and rate limits server-side. Validate browser origins and preflight requests for the approved Pages URL. Origin checks alone cannot authorize a player.
4. Persist accepted changes before acknowledging them. Store UTC deadlines and reconcile elapsed events on authorized reads or actions, once per event. Render sleep stops timers and destroys in-memory rooms. Restore durable state and offer a safe new room if a live match was lost. Exact-time background delivery cannot be guaranteed.
5. Create a Render Dockerfile and a restrictive .dockerignore. These are preparation tasks. The [existing Compose example](../work/DateE/deploy/compose.pilot.yml.example) assumes a VM with local PostgreSQL and Caddy. Render supplies TLS and Neon supplies PostgreSQL.

### Proposed configuration

| Where | Setting | Value |
| --- | --- | --- |
| Pages build | VITE_NAKAMA_HOST | YOUR-API.onrender.com without scheme or path |
| Pages build | VITE_NAKAMA_SERVER_KEY | Matching Nakama client server key. Anything in VITE variables is public. Never use this key for operator authorization. |
| Render | PORT | 7350, matching Nakama's public socket port |
| Render | DATEE_MODE | pilot, explicitly mapped into Nakama runtime.env |
| Render secret file | nakama.yml | Database address, socket key, unique session and refresh signing keys, runtime HTTP key, console credentials and runtime settings |
| Render | Allowed web origin | Exact production Pages HTTPS origin, wired to the server's origin policy. Do not trust every preview deployment. |

New variable names require code or configuration wiring. Setting them in a dashboard alone changes nothing. Use separate random secrets for each purpose. Keep tokens, URLs with passwords, webhook secrets and dumps out of Git, browser bundles, logs and screenshots.

## 4. Create Neon first

1. Open [Neon](https://console.neon.tech/), choose Free and create a clean DateE pilot project. Select PostgreSQL 16 to match local development and a region close to the available Render region. Prefer matching regions. Measure round-trip latency before choosing distant regions.
2. Create a dedicated database and role with ownership needed for Nakama migrations. Do not upload the local development database. Leave scale-to-zero enabled and choose the smallest suitable compute size.
3. In Connect, select the direct endpoint with pooling off. Follow [Neon connection instructions](https://neon.com/docs/connect/connect-from-any-app). Use its host, role, encoded password and database in Nakama's database.address format, preserving TLS. Prefer sslmode=verify-full with trusted CA certificates. Verify driver support and hostname validation before inviting users. Never use the local sslmode=disable example.
4. Start with a small Nakama connection pool, for example five open and one idle, then measure. Check [Nakama configuration](https://heroiclabs.com/docs/nakama/getting-started/configuration/) for the pinned version. Test migrations, writes and reconnects against the direct endpoint before considering transaction pooling.
5. Save the resulting configuration only in Render's secret file facility and a secure operator backup. Record the baseline Neon usage. Verify an invalid credential cannot connect.

## 5. Deploy one Render Web Service

1. Prepare a multi-stage Docker build with context work/DateE. Use Node 24.12.0 and npm 11.6.2 in the builder, install with npm ci including build dependencies, then run node infra/build.mjs. Confirm .local/modules/index.js exists. Exclude local .local content from the incoming build context.
2. Pin the final image to registry.heroiclabs.com/heroiclabs/nakama:3.34.0 after checking availability and security updates. Copy only the compiled module into /nakama/data/modules/index.js and the reviewed startup script. Configure runtime.js_entrypoint as index.js. Confirm the image has the CA trust needed for Neon.
3. In [Render](https://dashboard.render.com/), create a Free Docker Web Service from the approved repository. Set Root Directory to work/DateE, Dockerfile path to ./Dockerfile and context to . if the new file is there. Select the region near Neon. Disable automatic production deploys until the first release drill passes.
4. Add the secret file as /etc/secrets/nakama.yml. Bind the game socket to 0.0.0.0 on PORT=7350. Bind console and internal interfaces privately. Expose only the HTTP and WebSocket game endpoint. Never publish the database, admin console or gRPC port. See [Render port binding](https://render.com/docs/web-services) and [WebSockets](https://render.com/docs/websocket).
5. For the initial empty database, run the following sequence inside the image. Fail closed if migration fails. For future schema changes, pause writes, back up and check compatibility with the previous running release before migration. Avoid concurrent migration runners.

~~~sh
set -eu
/nakama/nakama migrate up --config /etc/secrets/nakama.yml
exec /nakama/nakama --config /etc/secrets/nakama.yml --runtime.env DATEE_MODE=pilot
~~~

6. Verify logs show successful migrations and module registration with no secrets. Use a verified unauthenticated health endpoint returning 200 on the game port, or TCP readiness until verified. Separately test a real authenticated RPC and WSS connection. Confirm the public hostname never routes to the console.
7. Copy the assigned onrender.com hostname into the frontend configuration. Keep admission paused until the site origin and authorization checks are complete.

## 6. Build and publish Cloudflare Pages

Use [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) for a controlled first release. Build on the developer PC with the public variables set. If opting for Git builds instead, choose Git integration at project creation, root work/DateE, command npm run build and output dist. Ensure required generated public assets are actually tracked or built. Do not mix deployment modes unintentionally.

~~~powershell
# From the repository root, after implementing the production settings
Set-Location work/DateE
$env:VITE_NAKAMA_HOST = 'YOUR-API.onrender.com'
$env:VITE_NAKAMA_SERVER_KEY = 'YOUR-PUBLIC-CLIENT-KEY'
npm.cmd ci
if ($LASTEXITCODE) { throw 'Install failed' }
npm.cmd run check
if ($LASTEXITCODE) { throw 'Checks failed' }
npm.cmd run build
if ($LASTEXITCODE) { throw 'Build failed' }
Copy-Item deploy/cloudflare-pages.headers.example dist/_headers
$files = Get-ChildItem dist -File -Recurse
$files | Measure-Object Length -Sum
if ($files.Count -gt 20000 -or ($files | Where-Object Length -gt 25MB)) {
  throw 'Review Pages asset limits'
}
~~~

1. Review dist for secrets, dumps, development fixtures and source files. Apply immutable caching only to versioned assets. Ensure sw.js is revalidated, index.html stays fresh and the manifest resolves. For Git builds, automate the headers copy in the build.
2. In Cloudflare Workers & Pages create a Pages project and upload only dist. Use the assigned pages.dev HTTPS hostname. Configure the exact origin on Render and redeploy if needed.
3. Inspect browser Network on a fresh visit. Check GLBs, textures and scripts return their actual formats, API requests use HTTPS, WSS upgrades succeed and no production connection targets localhost. Test direct invitation URLs and PWA refresh.

## 7. Launch drill, ongoing costs and recovery

- **Before invites** — Run the full local release checks from [README](../README.md) on isolated test data. Keep local reset and restart scripts away from the hosted database. Review the [pilot checklist](../work/DateE/deploy/PILOT_DEPLOYMENT_CHECKLIST.md) for safety gates. Use three independent synthetic profiles on the hosted build for every applicable row above.
- **Sleep drill** — Close all clients for at least 20 minutes. Check Render logs and Neon's compute graph. Time the first visit and first successful RPC. Repeat with an idle connected client to measure heartbeat activity. Do not use keep-alive pings. Record active CU-hours over a representative day and multiply by days remaining, adding usage already consumed.
- **Restart drill** — With two testers on a date, restart Render under controlled conditions. Verify reconnect, private access, inventory, relationships and wallet totals. Repeat after blocking one participant. Verify stale sockets and tabs cannot regain access.
- **Capacity drill** — Start with two users per table and a small invite cap in /#pilot-ops. Increase to 5, then 10 simultaneous synthetic users only if healthy. Measure peak memory, CPU, disconnects, database connections, latency, egress and CU-hours. Stop on memory restarts, duplicate writes, permission failures or unsustainable usage. Housing capacity does not predict server capacity.
- **If usage is too high** — Reduce scheduled hours and new admissions. Background queries may keep Neon awake even when players leave. If necessary, manually suspend the Render service between announced sessions and verify Neon actually scales down. Show maintenance information on Pages. Never delete user records to reset a quota.
- **Backups** — Before releases and after each pilot day, use a compatible PostgreSQL pg_dump in custom format over the direct TLS endpoint. Supply credentials via a protected local PostgreSQL service and password file. Store encrypted copies off the service and outside Git with restricted access and retention limits. Local Compose backup scripts do not automatically target Neon.
- **Restore drill** — Restore with pg_restore into an empty, isolated local PostgreSQL 16 test database. Compare user counts, permissions, homes, balances, inventory and sample timelines. Test sign-in and denial with synthetic accounts. Record backup time and recovery duration. Never restore over the active database during a drill.
- **Rollback** — Pause admissions and writes, retain the last good Pages artifact, Docker revision and schema version. Roll back compatible server and frontend revisions together. Check old PWA clients. If the schema is incompatible, restore to a separate database, reconcile later writes and validate before switching credentials. Reopen only after access checks pass.

### Decision record for each release

Record commit, deployment IDs, browser/device, region pair, remaining quotas, backup and restore result, cold-start time, peak tested players and failed checks. Mark each feature passed, failed, blocked or untested. Keep real users out until all required safety and recovery checks pass. If measured usage exceeds the free plans, keep the scheduled demo or remain local. Do not promise 24/7 access.
