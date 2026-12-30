# DateE browser-first build plan

DateE combines real-life partner discovery, virtual relationships, and everyday life in a persistent 3D city. Adults can use any combination of those modes. A visitor can try the city in a browser, create an avatar and a profession-themed apartment, then create an account to save their work. The first multiplayer milestone is two people meeting at a virtual café, talking by text, doing something together, and choosing whether to meet again. The full product adds neighborhoods, jobs, homes, families, memories, transport, and a creator economy.

This plan follows the browser-first direction at the end of the expanded brief. It uses the connected Windows folder for development and delivery. The first complete release runs on the host computer and on an explicitly enabled private LAN. Public hosting, web push, live payments, and store distribution have their own later iterations because they need external services or accounts.

## Start here

**First product question.** Will two adults choose to come back to the same table within a week? Build iterations 0–4 to answer this. Keep the rest of the city on the roadmap until the pilot shows what brought people back or made them leave.

| If you are working on… | Go to | Evidence to collect |
| --- | --- | --- |
| A browser demo | 0–1 | A guest opens a shared sunset scene and keeps their avatar draft after refresh |
| A private dating pilot | 2–4 | Two invited adults meet twice. A third account cannot see their conversation |
| Everyday life | 5–11 | Both partners can come and go independently, and a solo resident can enjoy the city |
| Purchases and release | 12–15 | Ticket reconciliation, restore drill, device results and a staffing plan |

**Example journey.** Mira chooses real-world dating and virtual dates. Jules chooses virtual dates only. Both opt into an introduction based on sketching and astronomy. DateE labels the meeting “Virtual date” and seats them at a window table. After a minute of silence, either can suggest drawing a constellation. If both save it, the drawing appears over the beach on their next visit. A real-world invitation stays unavailable unless both change their preferences and explicitly agree.

## Technical baseline

| Area | Plan |
| --- | --- |
| Website and app | React, TypeScript, Vite, Tailwind CSS, and Zustand. Use the same site for guest previews, the signed-in city, and the installable PWA |
| 3D and input | Three.js, React Three Fiber, Drei, and Rapier. Generate stylized scenes and starter avatars in TypeScript. Use keyboard, mouse, and touch controls. Add licensed local glTF assets only where useful |
| Multiplayer | Local Nakama, its JavaScript client, WebSockets, and TypeScript server logic. The server decides who may join a room, send a message, grant an item, or change a relationship |
| Storage | Local PostgreSQL behind Nakama, with versioned records and a local media folder. Store durable progress separately from transient movement and presence |
| Local operation | Docker Compose for Nakama and PostgreSQL, plus PowerShell for start, seed, build, backup, and restore. Keep secrets outside tracked source and the database and admin interfaces off the LAN |
| Offline app behavior | Bundle local assets. A cached PWA can open a preview or local draft when disconnected from the DateE host. Live chat, matches, multiplayer, and account updates require that host to be reachable |
| Repository | Use local Git. Create DateE/ under work/ when implementation starts. Keep web/, server/, shared/, assets/, infra/, tests/, and docs/ under that project root |

### Design decisions to carry through every iteration

- All buildings belong to **one continuous city**. Give every venue, apartment block and interior a stable address on that city's map. Different neighborhoods, views and private interiors remain parts of the same city.
- Each **standard apartment building has exactly 200 homes**. Count independently addressable housing units, regardless of household size. Number them 001–200 within the building. Guest designs preview a unit without claiming it. Render interiors on demand.
- Every complete apartment has a **hall (living room), bedroom, kitchen and separate restroom**. Preserve the current guest room as the hall. Connect the other three rooms to it when homes join the city in Iteration 6. Keep this layout in shared apartments in Iteration 8.

- Generate districts from a versioned seed. Define stable IDs for entrances, café seats, doors, map nodes, and points of interest so every client resolves the same world. Store resident changes separately from generated scenery and preserve old scene versions for saved memories.
- Separate adult eligibility, identity, public profile, private preferences, and avatar appearance. Make occupation, photos, orientation, and online status independently controllable. Use virtual map locations for café selection. Any later real-world location preference is broad and opt-in.
- Only real adults control resident accounts. Clearly label demo characters on the guest landing page. Pets and fictional family characters belong to private simulations. Offline avatars and assistants never speak romantically for users.
- Model invitations, relationship changes, gestures, property transfers, and purchases as explicit server actions. Validate permissions when reading, joining, writing, and receiving events. Retried actions involving money, inventory, or family timelines must resolve once.
- Keep core matching, text, safety, consent, basic transport, starter homes, relationships, basic marriage, and family experiences free. Cosmetic purchases and optional experiences never change consent, compatibility scoring, relationship progress, or family outcomes.

## Iterations at a glance

| Iteration | Playable outcome | Depends on |
| --- | --- | --- |
| 0 | One local project starts and opens a 3D scene | — |
| 1 | Visitors build an avatar, apartment, and shareable date preview | 0 |
| 2 | Adults can join, control visibility, and use safety tools | 1 |
| 3 | Two adults match, meet at a nearby café, and text privately | 2 |
| 4 | A complete first date leads to a second date | 3 |
| 5 | A returning user can install the PWA | 4 |
| 6 | Residents have professions, equal starter homes, and solo activities | 4–5 |
| 7 | Relationships, affection, commitment, and separation work | 6 |
| 8 | Shared homes, pets, and long-distance life work | 7 |
| 9 | Families and slow aging follow durable in-world timelines | 8 |
| 10 | The city remembers shared moments and can replay a date | 4, 8–9 |
| 11 | The full city supports social events, exploration, and travel | 6, 10 |
| 12 | Residents can earn, shop, operate businesses, and publish creations | 11 |
| 13 | The local browser and PWA release is installable and recoverable | 0–12 |
| 14 | Optional public web launch, partnerships, and live commerce | 13 and launch approval |
| 15 | Optional mobile distribution and expanded worlds | 13, plus 14 if publicly distributed |

## 0. Establish the local project and scene contract

- [ ] Set up the Vite app, local Compose services, PowerShell startup, local configuration, health checks, and a resettable development dataset. Pin the toolchain and document how to start it from a fresh Windows checkout.
- [ ] Prove the client can call a Nakama TypeScript server function, open a WebSocket, save a sample record, and read it after restart. Use versioned data shapes and separate real data from test fixtures.
- [ ] Generate a walkable plaza and one café shell with stable IDs, simple collisions, keyboard and touch input, lighting, and reduced-motion settings. Define the payload for a scene, a spawn point, a seat, and an interaction.
- [ ] Set up a two-browser test with synthetic adult profiles and a controllable test clock. Keep all assets and sample data local.

**Done when** one documented startup flow opens the plaza, two browser profiles see the same café layout, and saved test state survives a host restart.

## 1. Build a guest website people can explore and share

- [ ] Build a responsive city-at-sunset landing page with three paths from the brief. Let people explore the city, create a character, or enter the sign-up and matching flow. Clearly label any animated sample residents.
- [ ] Add guest avatar customization for face, complexion, height, body type, hair, clothing, and accessories. Save the draft locally. Add a dream-apartment quiz that generates a walkable room based on profession, scenery, style, books or films, pets, and weather, with basic decorating.
- [ ] Build a dream-date generator with venue, weather, time, activity, and mood. Add a shareable preview and a secret garden invitation with a sealed message. Preview links show only approved scene details. The private invitation and any interactive session require adult eligibility and permission checks.
- [ ] Add opt-in personality cards and avatar exports. Exclude sensitive preferences and private photos from shared previews and images. Verify a LAN link from a second device. Include a text or low-data preview for devices that cannot render the scene.

**Done when** a first-time visitor can create a date in about two minutes, share its preview with a second browser on the same network, and reopen their avatar and apartment drafts in the original browser without signing in.

## 2. Build inclusive accounts, privacy, and moderation

- [ ] Add local account creation, session recovery, sign-out, account deletion, and invite-only adult onboarding for the pilot. Offer to save a guest’s avatar and apartment when they register. Design email, mobile, optional verification, and recovery interfaces. Use local test delivery and test verification in development. Reserve production verification and delivery for Iteration 14.
- [ ] Collect language, interests, personality and lifestyle preferences, availability, and age ranges. Let people pick gender identity, pronouns, attraction preferences, and any combination of real-life dating, virtual relationships, and social living. Make discovery opt-in and visibility editable after sign-up.
- [ ] Expand avatar customization with facial hair, expressions, gestures, walking styles, outfit presets, jewelry, tattoos, and mobility aids. Keep dating age separate from appearance. Add keyboard navigation, legible text, and a low-data path through core screens.
- [ ] Ship mute, block, report, instant exit, and invisible presence. Give moderators a restricted review queue, decisions, appeals, impersonation and harassment categories, and audit history. Apply permissions to cached views, room joins, profile lookup, and live events.

**Done when** two invited adults can join with distinct identities and intentions, a guest draft is saved to its owner’s new account, and a block removes the affected profile from discovery, direct access, and any active presence view.

## 3. Deliver the two-person multiplayer café

- [ ] Build a weighted recommendation engine. Apply adult eligibility, mutually compatible preferences and intentions, visibility, age ranges, and blocks before scoring shared interests, hobbies, lifestyle, language, availability, preferred activities, and optional profession overlap. Explain recommendations using only shareable information.
- [ ] Add mutual interest, friend requests, and date invitations with accept, decline, cancel, and expiry. Pick the café minimizing the two avatars’ combined virtual travel distance. Use stable tie-breaking and test multiple virtual entrances. Allocate a private two-seat instance only after agreement.
- [ ] Synchronize presence, walking, sitting, gestures, and reactions. Put private text near the avatars and in an accessible chat panel. Offer conversation starters and text history. Handle refresh, reconnect, duplicates, and quiet or discreet notifications.
- [ ] Test two phones or separate browsers and a third unauthorized account. Verify access restrictions for room visits, chat history and live messages, including after a block or early exit.

**Done when** two eligible people can match, walk to their table, sit and exchange private text, then reconnect to the same date. A third account cannot enter or read it.

### Matching and routing examples

1. Build the eligible set on the server. Require an overlapping intention for this introduction. Check both people's age and attraction preferences for romance. For friendship, use friendship preferences. Never infer gender, intent or orientation from a body, outfit or profession.
2. Start with the following experimental weights. Score each available factor from 0 to 1 and divide the weighted sum by the sum of available weights. Omit missing answers. With no comparable answers, offer discovery by selected activity without a compatibility score.
   
   | Factor | Weight | How to compare |
   | --- | ---: | --- |
   | Interests | 30 | Shared tags divided by distinct tags across both profiles |
   | Intentions | 20 | Both rank the agreed mode first, one does, or neither does. Use 1, 0.5 or 0 |
   | Personality | 15 | Fraction of answered social preferences in agreement |
   | Lifestyle | 15 | Fraction of comparable weekend and routine choices in agreement |
   | Language | 10 | A mutually selected chat language |
   | Availability | 10 | Overlapping time slots divided by the smaller available set |

3. With two shared interests out of four, a shared top intention, a shared language and half the available slots in common, the score is (15 + 20 + 10 + 5) / 70 = 0.714. Use this internally for ranking. Show “You both like sketching” only when both allow that interest to be shown. Use activity choices and optional profession pairings to suggest dates. Never rank by spending.
4. For each reachable café, sum the shortest walkable route from each avatar. For equal sums choose the shorter longest trip, then the stable café ID. For routes of 2 + 8 and 4 + 6 minutes, choose the second café. If no common route exists, offer a free accessible meeting point. Show the venue without revealing either person's starting position.

### What the server must remember

| Record | Durable fields | Rule to test |
| --- | --- | --- |
| Account and profile | Eligibility status, profile version, disclosure settings, private preferences | A public profile response excludes private answers |
| Invitation | Sender, intended recipient or claim approval, mode, expiry, state | A shared preview link grants no room access. A forwarded link cannot replace an accepted guest |
| Date | Pair, invitation ID, venue, seat IDs, status, completion time | Accepting twice produces one session. Reconnecting restores the same seat |
| Chat and activity | Session, author, client action ID, server sequence, payload | Retry acknowledges the original action. Only authorized participants receive it |
| Consent and memory | Participants, purpose, scope, scene version, approvals, withdrawal | A private drawing appears on a return visit only while both approvals remain active |
| Safety | Block direction, effective time, restricted case reference | Either direction stops discovery and delivery. A report can still be reviewed after exit |
| Ownership and orders | Owner, shares, recipient, transaction reference, entitlement state | Replaying a grant or refund changes the balance once |

Keep movement and typing indicators transient. On each join or reconnect, check current eligibility, membership, blocks and session state before sending a snapshot. Close active subscriptions on revocation. Do not put private chat into public world updates, analytics or a service worker cache. Document retention and deletion periods before recruiting testers.

## 4. Validate the first date and return visit

- [ ] Add three activities with a reusable synchronization system. Start with a shared napkin drawing, a cooperative mystery puzzle, and a sandcastle. After a configurable quiet interval, offer an optional activity or conversation prompt to both people.
- [ ] Open one sunset beach and allow people to explore together before commitment. Add date scheduling, independent post-date choices to meet again, stay friends, or move on, and an invitation only when the relevant interest is mutual.
- [ ] Add a single, mutually approved memory. Carry the napkin drawing into a pair-only mural on a subsequent date.
- [ ] Add an opt-in pilot dashboard using events for preview opens, saved avatars, first-date completions, and actual second dates. Measure the share of unique pairs that finish a first date and complete a second one within seven days. Allow each first-date cohort a full seven-day observation window and keep message contents out of analytics.

**Done when** invited testers can complete an activity and visit together, privately select their next step, and return to see an approved mural. The pilot can measure repeat dates before city scope expands.

### Pilot acceptance script

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open two independent browser profiles A and B. Use C as an outsider | All have distinct sessions. A guest preview shows no live residents |
| 2 | Set incompatible intentions, then change both to virtual dating | Only the compatible case permits a date. A one-sided like opens no chat |
| 3 | Invite B, decline, then accept a fresh invitation twice | First invitation stays closed. The second yields one table with two distinct seats |
| 4 | Sit, type a private message and refresh B during delivery | Both clients display one copy. C receives no message or history. No microphone prompt appears |
| 5 | Wait 60 seconds without typing, dismiss the suggestion, then draw together | Silence causes no automatic message. Each can ignore the prompt or leave |
| 6 | Save with one approval, then two. Schedule and finish a second visit | The mural appears only after mutual approval. The return counts once |
| 7 | Block while connected, retry an old invite and reconnect | Delivery stops, the invite fails and the pair disappears from discovery |
| 8 | Repeat on touch and in 2D with keyboard navigation | Both paths support the same consent, activity, exit and reporting choices |

**Metric definition.** Count an unordered pair once, using its earliest completed date. Completion requires both attendees to confirm the end of the visit independently of their answer about meeting again. Count a return only for a different, mutually accepted session completed within 168 hours after that first completion. Exclude staff, demo accounts, refreshes and repeat events. Include mature opted-in pairs who never came back in the denominator. Report opt-in coverage and early exits separately.

**Example.** Of 30 first-date pairs, 24 have had the full week to return. Six of those 24 completed a second date. Report 25% (6/24), with six pairs pending. Track invitation-based couples separately from newly introduced strangers. Before adding districts, interview returners and non-returners. If users cannot load the scene, fix loading first. If they meet but run out of things to do, test another activity. Pause expansion for unresolved privacy failures.

## 5. Turn the website into an installable PWA

- [ ] Add a manifest, icons, and a versioned service worker. Cache the application shell and approved public assets. Keep private profile, chat, family, and photo responses out of the shared cache. Make upgrades recover gracefully and add a clear offline state.
- [ ] Offer installation after a first meaningful experience or scheduled date. Keep the same journey available in the browser. Add reminder and notification preferences, starting with in-app reminders and notification previews that hide private detail.
- [ ] Test localhost and a trusted HTTPS LAN URL. Check install and fallback behavior on the actual desktop and phone browsers available for testing. Verify that reconnect resynchronizes state without losing guest work.

**Done when** a user can install on a supported test device, return to a scheduled date with the same account, and open the cached guest experience when the local host is disconnected.

## 6. Build profession-based living and a reason to stay solo

- [ ] Connect each apartment to its building entrance. Preserve the existing hall and its saved decorations, then add a bedroom, kitchen and restroom behind walkable doorways. Test the route from the city to every room and back, including after reloading a guest design. All four spaces share one unit address and one set of home permissions.

- [ ] Assign homes on the server within the single city. Test 200 distinct homes per standard building, competing claims on the final vacancy, a full building rejecting a 201st assignment, and allocation in another building in the same city.

- [ ] Give every account an equally sized free starter home and basic furnishings. Let users represent a real profession, pick a dream career, get three suggested careers, or skip. Make occupation and employer disclosure optional. Career changes preserve belongings and completed milestones.
- [ ] Start with software engineer, chef, architect, photographer, and astronomer. Give each a themed room and playable activity such as building a gadget, cooking, designing a room, photographing a venue, or hosting a stargazing session. Use the same definitions to add doctor, scientist, artist, entrepreneur, farmer, fashion designer, writer, pilot, detective, filmmaker, and musician during city expansion.
- [ ] Add an opt-in visitable showroom distinct from a private residence. Let residents share selected books, artwork, hobbies, achievements, or objects and invite a guest to “Experience my life.” Add a library, community square, hobby clubs, photography contests, and solo exploration.
- [ ] Add a starter allowance or free activity rewards, free basic transport, and a career-free path. Include locations and pursuits a resident can enjoy without dates, a paid upgrade, or work inside the game.

**Done when** two residents can reach all four rooms in their own apartments, choose different professions with equal starter space, switch careers without losing inventory, and enjoy solo or social activities with zero matches. A showroom guest cannot access the private home.

## 7. Implement relationships, affection, and separation

- [ ] Support friendship, casual or serious dating, virtual-only and real-world dating, long distance, cohabitation, engagement, marriage, lifelong companionship, child-free preferences, custom labels, and consensual non-monogamy. Keep labels, intentions, membership, and visibility separate so several can apply together.
- [ ] Add relationship proposals and explicit agreement by everyone affected. Require per-interaction consent for holding hands, hugging, dancing, and a brief kiss with hearts. Give one person the ability to revoke an agreement or leave immediately. Add customizable ceremonies and a basic wedding for free.
- [ ] Build the separation workflow while relationship state is still simple. Revoke shared keys and access immediately. Offer a joint transfer. By default an individual purchase goes back to its recorded buyer, gifts stay with their recipient, and an unused date ticket stays with its buyer. Apply recorded shares to jointly purchased property and business assets. Duplicate free shared designs when supported.
- [ ] Define pet ownership by mutual agreement or separate private copies. Offer separate family storylines where appropriate. Honor photo removal and memory permissions, even when a user leaves before the property decision is settled.

**Done when** partners can form or end an agreement and resolve property according to the buyer and ownership records. Declined or revoked consent closes any pending gesture, shared session, or access grant.

## 8. Add shared homes, pets, and asynchronous life

- [ ] Let residents combine selected profession rooms in a shared home while retaining their separate homes. Add furniture placement, saved layouts, private rooms, gardens, cooking, guests, and spaces for parties. Expand templates to theatres, pools, rooftops, garages, and interactive lighting.
- [ ] Build a “Sunday together” activity covering breakfasts, weekend plans, fictional budgets, chores, decorating, vacations, and pet care. Present both people’s choices as conversation prompts. Extend this pattern to the separate guest questionnaire that generates a shared dream home after both participants choose to reveal answers.
- [ ] Add a pet shelter, private and shared adoption, training, walks, accessories, homes, birthdays, and optional competitions. Make return visits positive even after time away.
- [ ] Add private letters, postcards, scheduled messages, gifts, fridge notes, and birthday or anniversary surprises that can arrive while a partner is offline. Apply home, media, gift, and visitor permissions to every action.

**Done when** two partners can combine profession rooms, host an approved guest, co-adopt a pet, and leave a surprise for an offline partner. Separation restores personal access and applies the agreed ownership rules.

## 9. Add optional private families and slow aging

- [ ] Add a specific family agreement, child-free play, inclusive adoption, nursery decoration, naming, milestones, family albums, and parenting activities. Keep family characters private and outside the social and dating account systems.
- [ ] Add a separate simulated pregnancy option. Trigger a 3% chance only after a mutually agreed attempt. Ordinary affection has no family effect. Resolve an attempt once server-side and store its outcome.
- [ ] Model 10 virtual months in approximately three real months. Give adults optional visual aging at about one virtual year per real year. Run family characters on an adjustable accelerated clock. Keep real dating age and calendar birthdays and anniversaries independent.
- [ ] Test the full timeline with an accelerated clock, including restarts, offline progress, adoption, each possible attempt outcome, withdrawal, and private storyline separation.

**Done when** eligible residents can choose and complete each family path, retries return the same outcome, and unrelated accounts cannot view or interact with the private family.

## 10. Make DateE remember its relationships

- [ ] Turn the mural into an approved scrapbook containing first meetings, activities, photos, gifts, anniversaries, travel, and named discoveries. Add a local digital-book export and let participants remove entries from future views and exports according to their shared permissions.
- [ ] Add relationship trees that respond to shared milestones, time capsules that unlock by real calendar date, scheduled letters, private photo collections, personalized landmarks, anniversary celebrations, and other surprises.
- [ ] Store an approved replay record for a café date, including scene version, décor, weather, seating, and outfit references. Restore that scene on an anniversary if both people’s permissions still allow it.
- [ ] Apply revocation and deletion across the map, mural, home decorations, timelines, replay and export routes. Preserve consent history needed for moderation and ownership decisions under restricted access.

**Done when** a pair can replay their saved first date, open a capsule when its date arrives, and export a book. An account that loses permission can no longer open the corresponding memories or their media.

## 11. Finish city districts, transport, and communities

- [ ] Expand the procedural city across central, entertainment, residential, nature, coastal, educational, business, creative, romantic, adventure, community, and fantasy districts. Use reusable venue templates for cafés and restaurants, arcades and cinemas, museums and universities, theatres and art galleries, wedding venues, observation points, wilderness trails, and fantasy escapes. Add the remaining profession rooms and activities from Iteration 6 as their venues open.
- [ ] Add neighborhoods with distinct architectural themes, public transit and quick travel, and shared rides. Start with bicycle, bus, metro, and boat. Add cars, taxis, motorcycles, yachts, cable cars, aircraft, and balloons as scripted or controllable modes by venue. Keep basic travel free.
- [ ] Add day/night, weather, seasons, meteor showers, northern lights, cultural festivals such as Diwali and Pongal, resident events, and a consent-based city newspaper. Let residents propose shared projects such as a bridge, library, garden, or festival. Make a public contribution visible after review.
- [ ] Add discovery through clubs, classes, trips, and competitions. Include mystery dates, controlled-disclosure blind dates, double dates, group adventures, secret admirers, private dream worlds, and shared discoveries. An admirer’s identity is disclosed only after mutual approval. Add group text, optional local translation, and authorized local media for synchronized cinema.

**Done when** users can take a public route, join a themed event, try a group or double date, explore a private dream venue, and see a community-built landmark persist across sessions.

## 12. Add the economy and test paid product design locally

- [ ] Add an auditable virtual credit ledger with allowance, earning, spending, inventory, reservations, refunds, and reversible transactions. Add resident-operated shops, careers, professional services, partnerships, property improvements, and optional storefront upgrades. Track ownership whenever a purchase or partnership is recorded.
- [ ] Add moderated creator submissions, rights information, review, marketplace listing, test commissions, and sales history. Cover clothing, furniture, virtual architecture, event tickets, photography albums, and gifts.
- [ ] Implement a simulated India-price catalog, City Pass entitlements, seeded checkout outcomes, and payment history. Test premium dates such as an underwater dinner, mountain train, or private island. One ticket admits two people, and the buyer keeps an unused ticket when an invitation is declined or expires.
- [ ] Test duplicate callbacks, cancellation, refund, held tickets, simultaneous wallet requests, spending limits, and subscription expiration using fixtures. Keep the virtual credit ledger and simulated cash purchases distinct.

| Item | Proposed test price |
| --- | --- |
| City Pass | ₹249 per month, with two premium dates, an outfit, and room layouts |
| Standalone premium date for two | ₹99 |
| Hairstyles and accessories | ₹29–₹99 |
| Outfits | ₹49–₹149 |
| Furniture collections | ₹79–₹299 |
| Flowers and personalized gifts | ₹29–₹149, depending on item |
| Birthday and anniversary packages | ₹299 and ₹399 |
| Luxury wedding package | ₹799 |
| Premium club management | ₹499 per month |

**Done when** users can earn credits, purchase an item from a creator, open a business, invite someone on a premium date, and recover a test ticket when the invitation is declined. Core social and family features remain fully usable with a free account.

### Illustrative monthly billings at 1,00,000 active users

| Purchase | Units | Unit price | Gross |
| --- | ---: | ---: | ---: |
| City Pass | 5,000 | ₹249 | ₹12,45,000 |
| Extra date for two | 10,000 | ₹99 | ₹9,90,000 |
| Clothing | 8,000 | ₹79 | ₹6,32,000 |
| Furniture | 3,000 | ₹149 | ₹4,47,000 |
| Gifts | 10,000 | ₹49 | ₹4,90,000 |
| Celebrations | 500 | ₹499 blended | ₹2,49,500 |
| **Total** | | | **₹40,53,500** |

Twelve identical months yield ₹4,86,42,000 in gross billings. This scenario assumes 5% subscription uptake. Buyers may overlap across categories. Exclude included monthly dates from extra ticket sales. Replace assumptions with observed purchases, renewals and refunds. Deduct payment fees, taxes, creator shares, hosting, moderation, support and development before estimating profit.

## 13. Package and verify the complete local release

- [ ] Package the browser build, PWA, backend, database setup, local media, and PowerShell commands. Test a fresh installation, an upgrade, and a backup restore that preserves accounts, inventory, ownership, and media permissions.
- [ ] Put district chunk loading, distant geometry simplification, instancing, texture compression, asset caching, and quality scaling behind measurable budgets. Test a landing target under three seconds, initial interactive 3D payload under 10 MB, approximately 30 FPS on a representative mobile device and 60 FPS on desktop, and 10–20 visible nearby avatars on mobile. Document the test hardware, connection, and actual results.
- [ ] Exercise disconnected operation, reconnect, accessibility, backups, media privacy, reporting, and concurrent state changes. Test café rooms with two users first and set event capacities from measured performance. Run the same core user journeys in browser, PWA, and low-data mode.
- [ ] Publish a local operator guide for installation, trusted LAN access, inviting testers, moderation, recovery, and known device limits. Run an acceptance pass covering all scenarios below.

**Done when** a fresh Windows installation passes the acceptance scenarios, a backup restores the world, and the packaged local release operates on its private network with internet access disabled.

### Local release acceptance scenarios

| Scenario | Verify |
| --- | --- |
| Visitor to resident | A guest explores, creates and saves an avatar and apartment, shares a date preview, then signs up without losing the draft |
| First and second date | Two eligible adults match, reach the closest suitable virtual café, text privately, finish an activity, walk to the beach, and actually attend a second date |
| Solo and career path | Someone with zero matches can switch careers, furnish a home, attend a club, and earn credits while a career-free account still has access to social activities |
| Consent and exit | A block, decline, revocation, or breakup updates both active clients. The recorded buyer’s furniture and ticket return to the right account |
| Family, pets, and memories | Virtual timelines advance correctly across restarts and remain private. Users can revisit approved memories and remove future access |
| Community and economy | A ride, public event, private venue, paid experience fixture, and marketplace transaction work with consistent credits, stock, and permissions |
| PWA and recovery | A supported phone installs the PWA, keeps basic guest navigation offline, and resumes authenticated features once the local host returns |

## 14. Optional public website, live payments, and real-world features

- [ ] Choose a public host only if requested. Validate current service limits, cost, availability, backups, privacy, and operations at that point. Keep a ₹0 hosting target as a budget goal. Deploy the same browser client and backend first to a controlled pilot with HTTPS, an adult eligibility workflow, staffed moderation, and recovery checks.
- [ ] Add configured email or mobile delivery, optional identity verification and profile photos, opt-in web push, and real-device delivery checks. Publish invite previews with controls and a revoke action so invited recipients outside the LAN can open them. Share through the device’s existing share flow.
- [ ] Evaluate the brief’s Razorpay candidate for eligible web purchases if payment processing is approved. Validate events on the server before issuing tickets, entitlements, or items. Add live refunds, disputes, purchase history, privacy requests, and settlement checks. Verify actual cost and provider requirements before publishing prices. Enable sponsored events and creator payouts once those workflows are operationally ready.
- [ ] Add opt-in offline-date planning, mutual photo sharing, broad location preferences, user-controlled trusted-contact check-ins, local recommendations, potential reservations, and privacy-preserving gift delivery. Begin with a manual shareable plan. Integrate booking and brand partners only after those services are approved.

**Done when** an approved pilot can safely handle external sign-ups, real links, payments, reporting, and recovery. Real-world date details stay private until the user chooses to share them.

### Hosting candidates for a ₹0 pilot

Treat these as deployment options from the brief. Check current quotas, region availability and terms before provisioning. No capacity or price is guaranteed.

| Component | Candidate | Check before inviting users |
| --- | --- | --- |
| Static site and PWA | Cloudflare Pages | Test direct invitation URLs, asset size, caching and rollback |
| Live rooms | Oracle Cloud eligible VM with Docker Compose and Caddy | Verify image architecture, HTTPS and secure WebSocket reconnects. Keep admin and database ports private |
| Durable state | PostgreSQL on the VM with independent backups | Restore into a fresh environment and compare ownership and session records |
| Optional media | Private object storage with authorized reads | Test revoked access and deletion. Keep sample scenery in the static build |
| Reminders | Web Push or Firebase where supported | Verify permission refusal and quiet notification text. Retain an in-app calendar |

If the VM is unavailable, continue the local pilot or evaluate Render and Neon for scheduled demos after checking sleep, connection and storage limits. Simulate a restart mid-date. Start with two participants per table and test 5–10 movement updates per second with local interpolation. Stop empty rooms. Record memory, traffic, disconnects and delivery delays as room count rises. Set a pilot admission cap from the last stable run. Pause new signups before exceeding quotas. Budget separately for verification, moderation and payment processing.

## 15. Optional mobile distribution and longer-term expansion

- [ ] Evaluate a Capacitor Android and iOS package from the same web app after measuring PWA use. Test touch, deep links, notifications, accessibility, and any store-specific purchase and eligibility requirements. Keep the shared account, avatar, inventory, property, and relationship data.
- [ ] Expand within the same city with additional districts, larger venues, graphical polish, resident project voting, and more themed professions when actual activity justifies it. Keep any multigenerational family stories private simulations. Shared city values and governance stay optional.
- [ ] Pilot local or opt-in AI for date and activity suggestions, styling, translation, event recommendations, memory organization, and moderator triage. Use explainable rules and human review first. A model may suggest a prompt and may never conduct a romantic conversation for a resident.
- [ ] Review actual repeat-date, return, device-performance, and moderation data before committing to expansion. Choose an improvement the measured usage supports and prove it on the same test journeys before rollout.

**Done when** the mobile or expansion release uses the same core data, passes the applicable privacy and permission tests, and shows a measured benefit for the residents it serves.

## Decisions for the first build

| Decision | Working default |
| --- | --- |
| Main stack | Browser-first Three.js and React Three Fiber with local Nakama and PostgreSQL, based on the last direction in the brief |
| First target | Private local and LAN browser pilot. PWA follows the working café and return visit |
| Starter professions | Engineer, chef, architect, photographer, and astronomer, with optional skip and equal homes |
| Breakups | Mutually agreed transfer first. Otherwise recorded buyer, recipient or ownership share decides. Contact and access end immediately |
| Aging and family | Optional adult visual aging at real pace. Keep the proposed 3% virtual attempt and 10 virtual months over about three real months, with a fast QA clock |
| Pricing and distribution | Test catalog and virtual credits locally. Offer any live payment, public hosting, or store release only as a separately approved expansion |

The immediate sprint is Iteration 0. Build one seeded plaza and café with stable seat IDs, then verify persistence and connectivity in two browser profiles. The first release-worthy milestone is two adults completing a café date and returning for a second one.
