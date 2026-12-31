# DateE — Pilot Deployment & Approval Checklist (NOT DEPLOYED)

> **Explicit approval required:** Nothing in `deploy/` has been provisioned, published, or connected to external services. Keep DateE local until the operator explicitly approves public hosting, external email/SMS/push delivery, Razorpay integration, or booking/gift partners.

## ₹0 Pilot Hosting Candidates (verify current quotas/terms before provisioning)

| Component | Candidate | Pre-Invite Verification |
| --- | --- | --- |
| Static site & PWA | Cloudflare Pages | Direct invite URLs, asset budget (`< 10 MB`), `/sw.js` no-cache & rollback |
| Live rooms | Oracle Cloud eligible VM + Docker Compose + Caddy | CPU architecture match, HTTPS/WSS reconnects, `5432` & `7351` kept unpublished |
| Durable state | PostgreSQL on VM + independent encrypted off-host backups | Fresh-target restore drill comparing users, wallets, inventory, homes & permissions |
| Optional media | Private object storage (signed short-TTL reads) | Test revoked access & deletion; keep public scenery in static build |
| Reminders | Web Push / Firebase (opt-in) | Test denied permission, discreet body text, and keep in-app calendar fallback |

Fallback candidates if the VM is unavailable: Render / Neon for scheduled demos after confirming sleep latency, connection caps, and storage limits.

## Pre-Launch Gate Checks
1. **Admission cap & pause control**: Configure `cap` and `paused` under `/#pilot-ops` (moderator-only). Start with **2 participants per room/table** and measure `5–10 Hz` movement updates (e.g., `10` rooms = `20` users = `100–200 updates/s`). Pause new signups before hitting memory/CPU/quota limits.
2. **Mid-date restart recovery**: Run `npm.cmd run restart-test` and `node scripts/release-drill.mjs` against a staging replica before inviting external adults.
3. **Adult eligibility & moderation staffing**: Replace local `issue_v1` passes with approved adult eligibility checks and confirm staffed moderators for reports, appeals, creator items, sponsored event disclosures, and disputes.
4. **Live payments (Razorpay candidate)**: Enable ONLY after explicit approval, merchant KYC, server-side **HMAC-SHA256 webhook verification** (`DATEE_WEBHOOK_SECRET` stored outside Git), replay dedupe, live refund/dispute/settlement reconciliation, fee/tax review, and published price transparency.
5. **Email / SMS / Push**: Connect configured providers ONLY after explicit approval; keep discreet previews enabled by default and honor refused browser notification permissions.
6. **Real-world date privacy**: Keep broad location bands only (no forced GPS), manual shareable plans private until opted in, mutual photo approvals revocable, trusted-contact tokens scoped to check-in status ONLY, and gift delivery addresses hidden from senders.
7. **Rollback plan**: Take `node infra/backup.mjs` snapshot before every release; keep previous `dist/` artifact & server module bundle ready for instant swap.
