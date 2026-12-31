# DateE on Windows

## Explore Sunbeam City

The landing page opens at http://127.0.0.1:5173/. The city, apartment studio and date generator are all part of one local city. No LAN listener is enabled. Start the app below, then try these paths.

| Path | What you can do |
| --- | --- |
| Explore the city · `/#plaza` | Walk to Bloom Café. Select Sunset Terrace to open the apartment studio. The DateE logo returns to the start. |
| Walk city · `/#walk/d01_central` | Walk across 11 public districts using the arrow keys, WASD or the touch pad. Drag to look around. The destination menu moves to another district immediately. Low graphics disables shadows and traffic. |
| 3D City Explorer · `/#city3d` | Orbit the models, choose a scene, lighting mood and quality. Use Walk city to visit the corresponding public district or Furnish & walk for the apartment. Fantasy previews stay separate. |
| Homes · `/#city` | Visit Sunset Terrace or Meadow Court. Signed-in residents can claim a free home and open it from `/#home`. Previewing a unit grants no access to a resident's home. |
| Create character · `/#avatar` | Choose appearance and clothing. The character appears in the plaza and apartment. Export a local SVG, optionally with a personality label. |
| Design an apartment · `/#apartment` | Customize a preview of unit 001 at Sunset Terrace. Use Walk inside, then WASD, arrows or touch. Every standard block has 200 unit addresses. Use `/#apartment/meadow` to preview Meadow Court instead. |
| Plan a dream date · `/#date` | Create a postcard and copy its link into a second browser on this host. The five numeric choices are public. A public preview cannot open a private message. |
| Low data | Skip the heavy artwork and 3D rendering. Text previews and character design remain available. Select Full view to restore graphics. |

Appearance, apartment and low-data settings save locally in this browser. Clearing site data removes drafts and the development device identity. Do not use real identities or private information for this local pilot.

### Local adult pilot and accounts

The guest paths need no account. Private Secret Garden notes and resident profiles require invited adult pilot members. The local operator issues a single-use pass only to a known adult. This is test onboarding with adult confirmation, without a production age verification service. Normal browsers cannot issue passes or assign moderators. The server keeps pilot membership tied to the local device login. New and upgraded accounts start private (`discover: false`, `online: false`). Discovery, recommendations and live café sessions expand in Iteration 3.

1. With the dev services running, run `node infra/pass.mjs` from work/DateE. Open the ignored file `.local/dev/adult-pass.txt` privately. Do not paste its contents into logs or chat.
2. In a separate browser profile for each adult, select Join DateE. Enter the pass, pick an intention, confirm adult eligibility, and optionally save your character and apartment designs to the account. Remove the used pass file before generating the next one. Each pass expires after 24 hours.
3. Under **My profile** (`/#account`), edit inclusive identity fields, dating age range (separate from appearance), multiple connection modes, discovery opt-in, and independent visibility switches. Under **Discover** (`/#people`), mute, block, or report (`Harassment`, `Impersonation`, `Unwanted contact`, `Other`). **Quick exit** hides your profile and online status immediately.
4. Under **Account** (`/#settings`), optionally save/restore designs, request a local test email or mobile verification ticket, create a single-use recovery key, sign out, or permanently delete your account. No email or SMS is sent. To inspect a local verification or recovery code on the dev stack, run `node infra/operator.mjs inbox TICKET`, read `.local/dev/delivery.txt` privately, and delete it after use.
5. To grant or revoke local moderation access on the dev stack, run `node infra/operator.mjs moderator USER_ID` or `node infra/operator.mjs revoke USER_ID`. Moderators review reports, decisions (`Dismiss`, `Warn`, `Suspend`), appeals (`Uphold`, `Reverse`), and audit history at `/#moderation`. They cannot decide their own report or a report against themselves.
6. The recipient shares their invitation ID with the sender. In Dream date choose Secret Garden, enter that ID and a short message, then seal it. Keep the private link for revocation. Open the link in the recipient browser and choose Open note or Decline invitation. Blocking removes profile access, presence, and existing garden links even after a later unblock. Open tabs recheck permissions and hide content when the page becomes hidden. Revocation cannot undo a copy a recipient already made.
7. Under **Matches** (`/#matches`), choose your virtual entrance and quiet/discreet notification preferences, view compatibility-scored recommendations (with shareable-only explanations), express mutual interest, send/accept/decline/cancel friend requests, and send café invitations. Once accepted, the server selects the café minimizing combined virtual travel distance (stable tie-breaking by café ID) and allocates a private two-person authoritative café room (`/#cafe/INVITE_ID`) with live presence, walking, exclusive window seats, gestures, reactions, floating text near avatars, an accessible chat panel with conversation starters, idempotent sends, reconnect recovery, and immediate close on block or early exit.
8. On **Sunset Beach** (`/#cafe/INVITE_ID` scheduled or beach venue), complete three synced activities (napkin drawing, cooperative mystery puzzle, sandcastle), optionally respond to the configurable quiet-interval prompt (`DATEE_QUIET_MS`, default `60000` ms), independently finish the visit (`Finish visit`), pick private post-date choices (`again`/`friends`/`move_on`), and save a mutually approved memory mural carried to subsequent visits. Opt-in pilot cohort metrics appear to moderators at `/#pilot` (message contents excluded).
9. The built site (`npm.cmd run build`) ships a web manifest, local PNG/SVG icons, and a versioned service worker (`/sw.js`) that precaches only the public app shell and hashed code/font assets (`ignoreVary: true` inside the active versioned cache, no private RPC/chat/profile/family/photo responses, no unconditional `skipWaiting()`). Upgrades wait until **Update now** is clicked, and first-time activation never reloads the tab. Discreet in-app reminders and install preferences live under **Account** (`/#settings`); the install offer appears only after a meaningful guest action or scheduled visit.
10. Under **City** (`/#city`), **My home** (`/#home`), and **Showrooms** (`/#showrooms`), residents claim an equal free 4-room starter home (hall, bedroom, kitchen, restroom behind walkable doorways sharing one unit address) in **Sunset Terrace** or **Meadow Court** (200 units each in `sunbeam`), preserving saved hall decorations. Choose one of 5 playable starter professions (`engineer`, `chef`, `architect`, `photographer`, `astronomer`) as real, dream, 3 suggested options, or skip (11 expansion definitions share the same schema). Switching careers preserves belongings and milestones; employer stays hidden unless both occupation and employer sharing are enabled. Opt-in showrooms remain strictly separate from private homes (403 on private entry, revoked on block). Zero-match and career-free residents can claim the free weekly `+100` coin allowance, use free city transport, post in the City Library, join hobby clubs, log solo landmarks, and enter/vote in photography contests.
11. Under **Relationships** (`/#relationships`), adults create multi-label proposals (friendship, casual/serious dating, virtual-only, real-world, long distance, living together, engagement, marriage, lifelong companionship, child-free, consensual non-monogamy, custom label) with separate visibility and explicit consent from every affected partner. Basic ceremonies and weddings are free (`0` coins). Affection gestures (`hold_hands`, `hug`, `dance`, `kiss_hearts`) require fresh per-interaction consent with no family side effects. Leaving, blocking, suspending, or deleting immediately revokes shared keys, pending gestures, and memory/photo access even before settlement; default separation restores individual purchases and unused tickets to the recorded buyer, gifts to the recipient, joint assets by recorded shares, and copies free designs, pets, and private family storylines.
12. Under **Shared home** (`/#shared-home`), **Pets** (`/#pets`), **Mailbox** (`/#mailbox`), and guest **Dream-home quiz** (`/#dream-home`), partners combine profession rooms while keeping separate starter homes and owner-only private rooms; place furniture and save layouts; toggle templates (`garden`, `party_deck`, `theatre`, `pool`, `rooftop`, `garage`) and interactive lighting; invite approved guests strictly to shared spaces; run dual-reveal **Sunday Together** prompts; adopt or co-adopt pets with zero offline penalties; and leave letters, postcards, gifts, fridge notes, or scheduled surprises (`deliverAt`). Separation immediately revokes shared home and guest access and splits co-adopted pets into private copies.
13. Under **Family** (`/#family`), residents create private family agreements supporting child-free play, inclusive adoption, and a separate simulated pregnancy option (`3%` chance strictly after a mutually agreed attempt, resolved once server-side with idempotent retries, zero effect from ordinary kissing). Simulated family characters stay isolated from dating and social accounts. Pregnancies run `10` virtual months over ~`90` real days (adjustable QA acceleration scale supported); optional adult visual aging (~1 virtual year/real year) stays separate from real dating age, birthdays, and anniversaries. Withdrawal creates independent private storyline copies for each partner.
14. Under **Our Story** (`/#memories`), pairs maintain mutually approved scrapbooks (first meetings, activities, photos, gifts, anniversaries, travel, named discoveries), growing relationship trees, calendar-date time capsules, private photo collections, and approved café-date replays (`sceneVersion`, décor, weather, seating, outfits). Export downloads a local JSON book excluding removed entries and locked capsules. Revocation, blocking, or deletion immediately closes map, timeline, replay, photo, and export routes while preserving restricted moderator-only consent audit history.
15. Under **Districts** (`/#world`), explore all 12 districts, 7 neighborhood themes, 16 unlocked profession definitions, free basic transit & shared rides, seasons/weather/sky events, cultural festivals (`Diwali`, `Pongal`, `Christmas`, `New Year`), consent-based city newspaper, moderated community landmarks persisting across sessions, mystery dates, controlled-disclosure blind/double/group dates, mutual-approval-only secret admirers, private dream worlds, local phrase translation, and synchronized cinema metadata.
16. Under **Economy & shop** (`/#economy`), manage the auditable virtual credit ledger (`+120` allowance, work shift `+60`, daily spending limits), submit/review/buy moderated creator items (80/20 test commission), run resident shops/services/partnerships/property upgrades, test the simulated India-price catalog (`₹249/mo` City Pass with 2 tickets, `₹99` extra premium dates, accessories/outfits/furniture/gifts/celebrations/club management, duplicate webhook callbacks, idempotent refunds), and send ticketed premium date invitations with hold/accept/decline/expire recovery. Core social, matching, home, relationship, basic wedding, and family features remain free.

See [OPERATOR_GUIDE.md](OPERATOR_GUIDE.md) for packaging, upgrades, SHA-256 backups, isolated restores, optional private LAN testing, and known local limits.

## Start the host

Use Windows PowerShell 5.1+, Node 24.12.0 (npm 11.6.2 or 11.7.0), Git, Chrome and Docker Desktop with Linux containers. Tested with Docker CLI 29.4.0 and Compose 5.1.2. Start Docker Desktop. The first install needs registry access for packages and images. Open PowerShell in the repository root.

```powershell
Set-Location .\work\DateE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
```

The launcher runs npm ci when dependencies are missing, generates local secrets, bundles the server, starts PostgreSQL 16.11 and Nakama 3.34.0, migrates, waits for health and opens http://127.0.0.1:5173/. After changing the lockfile run `npm.cmd ci` before starting. No LAN mode. Only the local game API (7350) and Vite are published on loopback. Database and admin ports stay on the Compose network. The client key is a public local identifier. Device sign-in is a development convenience, not adult verification.

Walk using WASD, arrows, or the touch pad. Drag to rotate, use the compass to reset the view and enter the café through its open doorway. Settings controls reduced motion and returns you to spawn. Save spot writes a versioned checkpoint on the server. The same browser profile and origin keep the local device ID. Reconnect or reload restores the last save. Without the host, the loaded scene remains walkable with saves disabled. Without WebGL 2 a text description is available.

Stop Vite with Ctrl+C. In the project directory use the following commands to inspect or stop services. Run Start.ps1 again to pick up server changes.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Action status
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Action stop
```

## Reproducible checks

Run in work/DateE. Test mode uses an independent Compose project, database, generated device IDs, storage collection, port 17350, and fixed UTC milliseconds. It never resets development saves. Seed is idempotent. Reset removes just the three test checkpoints. Use the default clock for the browser suite or set DATEE_TIME to the same value as -Time.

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

The browser suite uses installed Chrome on 5174. The restart test depends on its saved checkpoint and Docker access. It starts a separate Vite host on 5176, stops it, recreates the isolated service containers with the clock one day ahead, starts the web host again and checks reconnect and reload. Re-run the first test stack command to restore the default time before another suite. Use `-Action restart -Time 1800086400000` for a manual test clock change. A restart preserves data.

Keep .local private and out of Git. It contains the local package cache, builds, device IDs, credentials and Postgres data under separate dev and test paths. Do not delete it to reset fixtures. Never point the test stack at a real database. For recovery from failed startup keep the matching local configuration and database together and rerun the launcher after resolving the error. No destructive migration is required in this first version.

The scene version includes the seed. Changing generation for existing saves requires preserving the old version. The static plaza uses the same swept, axis-aligned collision checks in TypeScript on the client and position validation on Nakama. Rapier is installed for later dynamic physics. No live resident presence, seating session, chat or matching is implemented here.
