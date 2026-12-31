# DateE | First page to final safety check

Use this as a manual test run on one Windows PC. Start at step 01 with a fresh Chrome profile. Mark a step passed only after you see its expected result. For failures, record the step number, browser, what happened and whether a reload changed it. Leave anything you could not try unchecked. Never record pass codes, recovery keys, private links or real personal data.

## Before opening the first page

- Start Docker Desktop with Linux containers. Use Node 24.12.0 and npm 11.6.2 or 11.7.0. From the repository root run the commands below. Keep that window open. In a second PowerShell window run `Set-Location .\work\DateE` from the same root for all operator commands.
- Prepare four separate Chrome profiles on the same PC. A is River, B is Ash, C is Sky (an outside observer) and M is an independent moderator. Only A is needed at first. Two tabs in one profile share a login. Use synthetic adult accounts and local test data. Never use your personal account for deletion or separation tests.
- Keep the host at 127.0.0.1. Open each route in the indicated profile. When switching profiles, copy only the route into the correct browser. A+B means do the action in both profiles. Use My account to get back to resident navigation. After saving, allow a few seconds for sync. If an expected live change needs a reload, record it before refreshing.

```powershell
Set-Location .\work\DateE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
```

## 01 · First launch and guest creation
- [ ] **01 · A** [Home](http://127.0.0.1:5173/) · Open the home page. Check the DateE logo, Character, Apartment, Dream date, City and Join DateE. Switch the landing map between the overhead and angled views.  
  **Expect** — The map and controls render, labels stay readable and both views show the same city.
- [ ] **02 · A** [Home](http://127.0.0.1:5173/) · Turn on Low data and reload. Open Character and return home. Choose Full view.  
  **Expect** — The preference survives reload. Guest navigation works without heavy 3D rendering, then graphics return.
- [ ] **03 · A** [Home](http://127.0.0.1:5173/) · Use Tab and Enter to choose Explore the city. Open How to play, close with Escape and check keyboard focus.  
  **Expect** — Sunbeam Plaza opens. The dialog closes and focus returns to a usable control.
- [ ] **04 · A** [/#plaza](http://127.0.0.1:5173/#plaza) · Walk with WASD or arrows. Drag to look around, reset the camera, then enter Bloom Café through the opening below its sign.  
  **Expect** — The view follows the player, the cutaway reveals two seats and the player can walk back outside.
- [ ] **05 · A** [/#plaza](http://127.0.0.1:5173/#plaza) · Walk a few steps from the entrance. Choose Save spot, wait for confirmation and reload. Try Return to plaza entrance.  
  **Expect** — The saved location returns after reload. The entrance button moves the player back.
- [ ] **06 · A** [/#avatar](http://127.0.0.1:5173/#avatar) · Return home and choose Create character. Change each appearance control, export the avatar, then include a personality card and export again. Reload.  
  **Expect** — The design persists. Both SVG downloads open and only the opt-in card includes personality.
- [ ] **07 · A** [/#apartment](http://127.0.0.1:5173/#apartment) · Choose Design my apartment. Change the style, floor, furniture, rug and decorations. Choose Walk inside, visit the hall, bedroom, kitchen and restroom, then Back to decorating.  
  **Expect** — Doorways work in both directions. The saved choices survive a reload and the preview does not claim a home.
- [ ] **08 · A** [/#apartment/meadow](http://127.0.0.1:5173/#apartment/meadow) · Open the Meadow Court preview. Then go back to the plaza and check the character.  
  **Expect** — The building changes and the avatar matches the saved guest design.
- [ ] **09 · A** [/#dream-home](http://127.0.0.1:5173/#dream-home) · Answer the guest dream-home questions for both partners. Change one answer.  
  **Expect** — A combined home suggestion shows rooms, lighting and a template. This does not allocate a private property.
- [ ] **10 · A** [/#date](http://127.0.0.1:5173/#date) · From home select Plan a dream date. Choose five options, select Create preview and copy the public preview link. Time the flow from the landing page.  
  **Expect** — The postcard matches the choices. Aim for about two minutes and record the actual time.
- [ ] **11 · B** [Home](http://127.0.0.1:5173/) · Paste A’s copied preview link into B. Try Plan your own. In a second tab try /#preview/invalid.  
  **Expect** — The shared card opens without signing in or accepting an invitation. No private note appears. An invalid preview offers a way back.

## 02 · Walk the connected city
- [ ] **12 · A** [/#walk/d01_central](http://127.0.0.1:5173/#walk/d01_central) · From home select Walk all districts. Tap left, release, then hold forward. Repeat with the touch pad in Chrome device emulation. Drag to turn and reset the compass.  
  **Expect** — Forward keeps the new heading. The camera settles without turning back. Emulation only checks touch behavior.
- [ ] **13 · A** [/#walk/d11_community](http://127.0.0.1:5173/#walk/d11_community) · At the Pet Shelter, walk into a bench, planter and trunk. Hold forward briefly, then move around them. Check the roof, lamps, leaves and flower boxes.  
  **Expect** — Solid scenery stops the avatar. The feet stop stepping against obstacles and the player can move away.
- [ ] **14 · A** [/#walk/d11_community](http://127.0.0.1:5173/#walk/d11_community) · In Walk to… choose Post Office. After arrival choose Cloud Castle. Cross a district boundary, interrupt with a movement key, then choose another destination.  
  **Expect** — The guide follows a clear path. The active district changes without a new game session. Manual input cancels guidance and walking speed stays steady.
- [ ] **15 · A** [/#walk/d01_central](http://127.0.0.1:5173/#walk/d01_central) · Use Travel to district to inspect all 12 starts (Central Plaza, Residential, Entertainment, Nature, Coastal, Educational, Business, Creative, Wedding Island, Adventure, Community and Fantasy). At each, approach a landmark, circle it and try Walk to… for a second stop. Record any obstructed entrances or missing scenery.  
  **Expect** — All 12 load. The guide moves on foot while the district selector jumps directly. Ground joins stay stable, with no flickering or sudden speed boost.
- [ ] **16 · A** [/#walk/d06_educational](http://127.0.0.1:5173/#walk/d06_educational) · Compare normal and Low graphics, then restore normal. With reduced motion enabled in the browser or OS, reload a fresh profile and compare the blossoms.  
  **Expect** — Full quality has moving foliage. Low graphics simplifies it. Reduced motion keeps the leaves still and controls usable.
- [ ] **17 · A** [/#city3d](http://127.0.0.1:5173/#city3d) · Open the 3D explorer. Try free orbit and follow where offered. Change scene, lighting mood and graphics quality. Return to Walk city or the apartment using its available action.  
  **Expect** — The selected model and lighting change. Movement and camera controls remain responsive.

## 03 · Join the local pilot
- [ ] **18 · Host** In the second terminal run `node infra/pass.mjs`. Open `.local/dev/adult-pass.txt` privately. Issue one pass at a time.  
  **Expect** — One code is created. If the file already exists, resolve the previous pass privately before issuing another.
- [ ] **19 · A** [/#join](http://127.0.0.1:5173/#join) · Choose Join DateE. Enter the pass, select Both, leave adult confirmation unchecked and try submitting. Then confirm eligibility, select Save my character and apartment to my account and Join the pilot.  
  **Expect** — The unchecked form cannot join. Successful onboarding opens My profile and imports the designs.
- [ ] **20 · A** [/#account](http://127.0.0.1:5173/#account) · Use River as the display name. Enter synthetic adult profile details, English, sketching and tea, pronouns and a compatible age range. Keep discovery and online sharing off. Save and copy Your invitation ID privately.  
  **Expect** — The profile persists after reload. The invitation ID identifies the resident and differs from the single-use pilot pass.
- [ ] **21 · B** [/#join](http://127.0.0.1:5173/#join) · Try A’s redeemed pass with the required fields completed. Confirm rejection. The host can now remove only the redeemed adult-pass.txt and issue a new pass. Join as Ash with Both and matching interests and age preferences.  
  **Expect** — Pass reuse fails. Ash gets a different ID. Ash cannot see River in Discover while River is hidden.
- [ ] **22 · Host** Repeat the fresh-pass process separately for C and M. Use Sky and Morgan. Keep M hidden. Record each invitation ID privately. In PowerShell run `node infra/operator.mjs moderator USER_ID` with Morgan’s actual ID replacing USER_ID.  
  **Expect** — After reloading M has Review access. A, B and C have no moderator privileges.
- [ ] **23 · A+B** [/#account](http://127.0.0.1:5173/#account) · Choose compatible connection modes and age ranges. Enable Appear in discovery, Share pronouns and Share online status. Leave occupation and employer private. For aggregate metrics, optionally opt into pilot research before the first visit. Save both profiles.  
  **Expect** — Each can find the other under Discover. Only opted-in fields appear, including after opening the profile directly.
- [ ] **24 · A** [/#settings](http://127.0.0.1:5173/#settings) · Save current designs. Change one guest design, then choose Restore saved designs. Enable discreet reminders. Create a recovery key and keep it private for the recovery check.  
  **Expect** — The original designs return. The key is shown for private storage. Signing out is deferred until the end.

## 04 · Solo city and homes
- [ ] **25 · C** [/#city](http://127.0.0.1:5173/#city) · As Sky with zero matches, claim the weekly allowance, try free transport with Go here and log a landmark. Try the allowance again.  
  **Expect** — A free resident can explore and earn without matching. The same allowance cannot be credited twice in the same period.
- [ ] **26 · C** [/#city](http://127.0.0.1:5173/#city) · Add a book note in City library, join a hobby club, post a note and submit a photo contest entry. Have A look for the entry and vote if available.  
  **Expect** — The public activity survives refresh and a second profile can see the intended content.
- [ ] **27 · A+B** [/#home](http://127.0.0.1:5173/#home) · In My home have A claim Sunset Terrace and B claim Meadow Court. Walk through each room. Reload and return through the building entrance.  
  **Expect** — Each keeps one own address and four rooms. Check A’s saved décor. Both standard buildings advertise 200 homes. Full capacity requires the separate automated test.
- [ ] **28 · A+B** [/#home](http://127.0.0.1:5173/#home) · Choose different starter professions using Real or Dream. Complete an activity and switch careers. C can try Skip (career-free).  
  **Expect** — Keepsakes and milestones remain. Everyone retains equal starter space and private career fields stay hidden.
- [ ] **29 · A** [/#showrooms](http://127.0.0.1:5173/#showrooms) · Add one curated item, enable visits and Experience my life, then Save showroom. B opens A’s showroom and tries the activity. A turns visits off and B reopens the same link.  
  **Expect** — Only curated details appear. B cannot enter A’s private apartment. The closed showroom becomes unavailable.

## 05 · Invitations, matching and a two-person visit
- [ ] **30 · A** [/#date](http://127.0.0.1:5173/#date) · Choose Make a private Secret Garden invitation or select Secret Garden. Enter B’s invitation ID and a harmless test message. Seal invitation and copy the private link. Keep the management link.  
  **Expect** — A receives a private invitation link distinct from the earlier public preview.
- [ ] **31 · C** [Home](http://127.0.0.1:5173/) · Paste the private link into C. B then opens it in B’s profile and chooses Open note. A uses Manage invitation to revoke it. Repeat with a new invitation and let B decline.  
  **Expect** — C never sees the message. B sees it only after consent. Revocation or decline prevents subsequent access.
- [ ] **32 · A+B** [/#matches](http://127.0.0.1:5173/#matches) · Locate each other under Recommended for you. A selects Interested, then B does the same. Try Add friend, cancel it, then send again and accept in the other profile.  
  **Expect** — Mutual interest appears after both respond. The pending request clears on cancellation and acceptance produces Friends.
- [ ] **33 · A+B** [/#matches](http://127.0.0.1:5173/#matches) · Check the virtual meeting preferences. Send a café invitation, decline it, then send a new one and accept. Both open the active date from Matches.  
  **Expect** — Declining creates no active room. Acceptance leads both to the same virtual café and partner with Live status.
- [ ] **34 · C** [Home](http://127.0.0.1:5173/) · Paste the exact active café URL into C’s browser. Keep C outside the meeting.  
  **Expect** — The outsider cannot join, see chat or control a seat. A and B stay connected.
- [ ] **35 · A+B** In the live café let both participants stay quiet for about a minute. Dismiss the optional prompt or open an activity.  
  **Expect** — The prompt can be ignored. No chat message is sent automatically.
- [ ] **36 · A+B** Walk to the table. A chooses Sit seat 1. B checks that seat 1 is unavailable and sits in seat 2. Try Wave, a reaction, a conversation starter and a short text from each side.  
  **Expect** — Both see the correct occupants and each message once. The chat log is readable. No microphone permission is requested.
- [ ] **37 · B** While seated, reload B’s active date tab. If disconnected choose Reconnect. A sends another message after B returns.  
  **Expect** — B returns to the same private session and live text resumes without duplicate sends.
- [ ] **38 · A+B** Open Napkin. A selects Constellation and proposes a shared memory. B checks the drawing. Open Mystery in both profiles and use Star, Compass and Moon in that order across the three slots.  
  **Expect** — The drawing synchronizes. The puzzle reports success on both screens. The mural still needs approval.
- [ ] **39 · A+B** Choose Sandcastle. Add a base, west tower and flag from alternating profiles. Choose Sunset Beach. B returns to Napkin and approves the shared memory.  
  **Expect** — Both arrive at the beach with the same sandcastle. The mural becomes pair-only after approval.
- [ ] **40 · A+B** Both select Finish visit. A chooses Meet again while B waits, then B also chooses Meet again. Schedule next visit at Sunset Beach using a valid time.  
  **Expect** — Before B responds, A’s choice remains private. After agreement the next-visit controls appear and a second visit is scheduled.
- [ ] **41 · A+B** [/#matches](http://127.0.0.1:5173/#matches) · Attend the second visit in both profiles. Check the pair-only mural. Withdraw it and check both screens. Finish this visit with different choices, including Move on.  
  **Expect** — The mural returns and then disappears for both. Unmatched choices remain private and do not unlock another appointment.
- [ ] **42 · M** [/#pilot](http://127.0.0.1:5173/#pilot) · Open the pilot dashboard.  
  **Expect** — M sees aggregate measures without messages or artwork. Do not infer seven-day retention from this short run.

## 06 · Relationships and shared life
- [ ] **43 · A+B** [/#relationships](http://127.0.0.1:5173/#relationships) · A enters B’s invitation ID and sends a test proposal. B declines. A sends another with mutually agreed labels such as living together and marriage. B selects Approve proposal.  
  **Expect** — Declining grants no keys. The approved agreement appears active for both with the chosen labels and no compulsory payment for a basic ceremony.
- [ ] **44 · A+B** [/#relationships](http://127.0.0.1:5173/#relationships) · Request a hug and decline it. Send a new request and revoke it before the reply. Finally request a dance or kiss and let the other person accept.  
  **Expect** — Each response applies only to its own request. Revoked gestures cannot be accepted. Kissing cannot trigger the family simulation.
- [ ] **45 · A+B** [/#relationships](http://127.0.0.1:5173/#relationships) · Record a personal item, a gift and a joint property with a 60/40 split. Note the buyer and intended recipient. Leave the agreement active.  
  **Expect** — Both see the ownership ledger. These records will be checked after separation.
- [ ] **46 · A+B** [/#shared-home](http://127.0.0.1:5173/#shared-home) · A selects the active agreement and two professions, then Create shared home. Add a template, change lighting, place furniture, save a named layout and cook a dish. B reloads.  
  **Expect** — The shared record reflects the changes. Each person’s My home still opens their personal apartment.
- [ ] **47 · C** [/#shared-home](http://127.0.0.1:5173/#shared-home) · Check the shared home is absent. A now enters C’s invitation ID under Approved guests and selects Invite guest. C reloads.  
  **Expect** — C sees the guest view with private rooms sealed. C cannot manage the household.
- [ ] **48 · A+B** [/#shared-home](http://127.0.0.1:5173/#shared-home) · Under Sunday together, answer differently and choose Save privately. A chooses Reveal together first, then B.  
  **Expect** — A alone cannot reveal B’s private answers. Both sets appear after the second reveal.
- [ ] **49 · A+B** [/#pets](http://127.0.0.1:5173/#pets) · A enters a name, chooses a species and selects Adopt pet (free). Try Walk, Train trick, Scarf, Cottage and Friendly show.  
  **Expect** — A’s private pet keeps the changes on reload. B and C do not own it. Co-adoption initiation is covered separately below.
- [ ] **50 · A+B** [/#mailbox](http://127.0.0.1:5173/#mailbox) · Close B’s app. A sends B a letter and a postcard. Reopen B’s mailbox and compare it with A’s Sent list.  
  **Expect** — B receives both on return. C sees neither. Future delivery is covered separately below.

## 07 · Private family and memories
- [ ] **51 · A+B** [/#family](http://127.0.0.1:5173/#family) · Create a private agreement with B’s ID and choose the child-free path. Have B approve. Check the family screen as C.  
  **Expect** — The agreed path is available without creating children. No family details appear for C.
- [ ] **52 · A+B** [/#family](http://127.0.0.1:5173/#family) · Choose adoption, change the nursery, enter a fictional name and select Welcome child (adoption). Add a photo note and log an activity. Reload.  
  **Expect** — The storyline, album and activity persist. The simulated family member has no dating profile.
- [ ] **53 · A+B** [/#family](http://127.0.0.1:5173/#family) · Optional simulation only. Choose the separate pregnancy path. A requests one agreed attempt and B confirms it once. Reopen the page.  
  **Expect** — A single outcome is saved. The chance is 3%, so no pregnancy is a valid result. Only if successful, check the accelerated clock and ten-month completion gate. Do not change the PC clock.
- [ ] **54 · A+B** [/#memories](http://127.0.0.1:5173/#memories) · A uses B’s ID to create a scrapbook. Add a titled memory with a note. B approves. Inspect the relationship tree and name a landmark.  
  **Expect** — Pending and approved entries are distinct. The shared timeline and milestone count update. C cannot see the book.
- [ ] **55 · A+B** [/#memories](http://127.0.0.1:5173/#memories) · Seal a future capsule. Save a café-date replay. Before the partner approves, check replay access. B approves and both open the replay.  
  **Expect** — The capsule body stays sealed until its unlock date. The replay becomes available with the approved scene details. Revisit the capsule later or mark the future check pending.
- [ ] **56 · A+B** [/#memories](http://127.0.0.1:5173/#memories) · Export digital book and inspect the local JSON. Remove an entry and withdraw a replay. Export again and compare.  
  **Expect** — The new export omits removed material and locked contents. Old downloaded files stay local. Leave the book itself active for revocation tests.

## 08 · Public city and community
- [ ] **57 · A** [/#world](http://127.0.0.1:5173/#world) · Select a transit mode and destination. Enable Open as shared ride, take the free route and choose Walk this district. Return to Districts.  
  **Expect** — The selected trip registers without a charge and the walk opens at the intended district.
- [ ] **58 · A** [/#world](http://127.0.0.1:5173/#world) · Change season, weather and sky event one at a time. Join a festival and reload.  
  **Expect** — The selected settings persist in the hub. The festival shows Attending. Check actual scenery separately from saved settings.
- [ ] **59 · A+B** [/#world](http://127.0.0.1:5173/#world) · Write a harmless newspaper headline. Check that Publish is disabled before consent. Opt in and publish, then look in B’s newspaper.  
  **Expect** — Only the approved headline appears publicly in the local city.
- [ ] **60 · A+M** [/#world](http://127.0.0.1:5173/#world) · A proposes a garden called River Garden. B checks the public list before review. M approves it in Districts. B refreshes.  
  **Expect** — The proposal stays pending until review. The approved landmark appears after reopening the page.
- [ ] **61 · A** [/#world](http://127.0.0.1:5173/#world) · Open a named private dream world. C checks for it. Test Play reel and Pause reel in synchronized cinema.  
  **Expect** — The private world remains hidden from C. The cinema playback state changes. This checks the controls and shared state only.

## 09 · Credits, creator marketplace and simulated checkout
- [ ] **62 · A+B** [/#economy](http://127.0.0.1:5173/#economy) · Note the wallet balance. Claim +120 allowance and work one +60 shift where eligible. Set a spending limit. Hold 25 and Release 25. Set a sufficient limit for the remaining checks.  
  **Expect** — The ledger explains each change. A hold increases reserved credits and release restores availability. City coins, wallet credits and simulated rupees are separate.
- [ ] **63 · A+M** [/#economy](http://127.0.0.1:5173/#economy) · A opens Creator market and submits an original test item priced at 80 credits with an accurate rights statement. B looks before review. M checks Review queue and approves it.  
  **Expect** — The item is hidden from buyers until approval. Reload B’s creator market to see the listing.
- [ ] **64 · B** [/#economy](http://127.0.0.1:5173/#economy) · Set the daily credit limit to 50 and attempt the purchase. Raise the limit to 1,000, buy A’s item once, inspect inventory and ask A to check Sales history.  
  **Expect** — A rejected purchase costs nothing. The successful purchase costs B 80 credits, credits A 64 and records a 16-credit city fee.
- [ ] **65 · A+B** [/#economy](http://127.0.0.1:5173/#economy) · A opens a free stall under Shops & partnerships and adds a service. B books it. A checks bookings and revenue, adds an affordable upgrade and sets a partnership split using B’s ID.  
  **Expect** — The booking and upgrade are recorded once. Ownership shares total 100%. The separate relationship ledger is unaffected.
- [ ] **66 · A** [/#economy](http://127.0.0.1:5173/#economy) · In India-price catalog, use Cancel and Fail on test purchases before selecting Succeed for a ₹249 City Pass. Inspect payment history and inventory after each attempt.  
  **Expect** — No real payment details are needed. Failed or cancelled orders grant nothing. A successful pass grants two date tickets. Ordinary social features still work for free accounts.
- [ ] **67 · A+B** [/#economy](http://127.0.0.1:5173/#economy) · A sends B a ticketed premium date invitation. Check the ticket while pending. B declines. A sends again and B accepts. Check both accounts and C.  
  **Expect** — The first hold returns to A on decline. The accepted invite uses one ticket and identifies the pair’s session. C has no invitation or order access.
- [ ] **68 · A** [/#economy](http://127.0.0.1:5173/#economy) · Test buy a separate ₹99 premium date. Leave that ticket unused and refund that order from payment history. Refresh.  
  **Expect** — The order records the refund and the unused ticket is no longer available. A reload cannot duplicate the refund.

## 10 · Real-world & links in local simulation
- [ ] **69 · A** [/#pilot-ops](http://127.0.0.1:5173/#pilot-ops) · Open Real-world & links. Use a fictional plan title, broad area, time and venue. Save private plan. B checks their own list. A selects I’m safe where available.  
  **Expect** — Only A sees A’s private plan. The local check-in changes without sending an actual alert. Do not use this as a real safety service.
- [ ] **70 · A+B** [/#pilot-ops](http://127.0.0.1:5173/#pilot-ops) · A issues a fictional voucher to B’s user ID. Check both histories and C’s view.  
  **Expect** — Only the intended profiles see the voucher. Neither needs a delivery address or real payment.
- [ ] **71 · A** [/#pilot-ops](http://127.0.0.1:5173/#pilot-ops) · Create a synthetic invite preview with an expiry. Check the active list, revoke the preview and reload. Simulate permission denied for push.  
  **Expect** — The preview stays revoked. Denying notifications leaves the app usable. No external posting or real delivery is needed.
- [ ] **72 · A+M** [/#pilot-ops](http://127.0.0.1:5173/#pilot-ops) · Use a test export request under privacy requests. Inspect local dispute, capacity, sponsor and payout panels where offered to the current role. Do not change admission settings during the run.  
  **Expect** — A local request is recorded. Restricted operations remain role-gated. Record unavailable controls separately and never enter real financial details.

## 11 · Safe exit, privacy and recovery
- [ ] **73 · A+B** [/#memories](http://127.0.0.1:5173/#memories) · With B’s scrapbook open, A selects Revoke memory access. Check the existing tab and reopen Our Story.  
  **Expect** — The book, photos, replay and new exports are no longer available to the former participant. Record any stale exposure.
- [ ] **74 · A+B** [/#relationships](http://127.0.0.1:5173/#relationships) · Leave a gesture pending. A selects Leave & revoke access immediately. Check B’s pending request and C’s guest view. Apply default ownership rules.  
  **Expect** — Shared keys and pending actions close. Check the recorded buyer, gift recipient and joint shares. Personal homes remain and the shared family story separates. A’s private pet stays with A.
- [ ] **75 · A+B** [/#people](http://127.0.0.1:5173/#people) · Keep A’s profile open in B. A uses Quick exit, then returns to My profile. Re-enable discovery. B mutes and unmutes A using Discover and Safety.  
  **Expect** — Quick exit hides A and presence. Check both the stale view and a fresh profile lookup. Muting is reversible.
- [ ] **76 · A+B** [/#people](http://127.0.0.1:5173/#people) · Check a disposable report against a test profile. A chooses Report on B, selects a category, enters a test explanation and submits. B opens Review without moderator rights.  
  **Expect** — The report reaches the local queue. B cannot access the moderator queue.
- [ ] **77 · M** [/#moderation](http://127.0.0.1:5173/#moderation) · Find the matching report and choose Warn with a synthetic reason. B opens Safety and submits an appeal. M reviews the appeal, chooses Reverse and checks Audit history.  
  **Expect** — Both parties see the appropriate outcome. The audit preserves both decisions. M is independent of the case.
- [ ] **78 · A+B** [/#matches](http://127.0.0.1:5173/#matches) · Start a new café visit. First test Leave date and check both clients. Start another visit, keep a profile tab open and use Block. Recheck Discover, the profile link, room URL and showroom.  
  **Expect** — Leaving closes the visit. Blocking removes access on both clients, including existing tabs. Reopening an old link cannot recover the private session.
- [ ] **79 · C** [/#settings](http://127.0.0.1:5173/#settings) · Use a test address such as sky@example.test and Request test code. Host runs `node infra/operator.mjs inbox TICKET` with C’s local delivery ticket. Read `.local/dev/delivery.txt` privately. Confirm the code within ten minutes.  
  **Expect** — Verification succeeds without sending real mail. Remove the used delivery file privately before requesting another.
- [ ] **80 · A** [/#settings](http://127.0.0.1:5173/#settings) · Save designs. Confirm you have a current single-use key before Sign out. Use Recover my account at /#recover, enter the key and select Use recovery key. Compare the invitation ID and Restore saved designs.  
  **Expect** — The original account and saved designs return. The used key is invalid. Generate a replacement privately if keeping this account.
- [ ] **81 · Host** Revoke the test moderator role with `node infra/operator.mjs revoke USER_ID` using Morgan’s ID. Refresh M’s Review page.  
  **Expect** — Moderator-only controls disappear. Keep all other operator credentials private.
- [ ] **82 · C** [/#settings](http://127.0.0.1:5173/#settings) · Optional and permanent. Only if C is a disposable test account and no later checks need it, select Delete account, inspect the confirmation, cancel once, then type DELETE and choose Delete permanently.  
  **Expect** — Cancelling keeps the account. A confirmed deletion closes access. Restricted moderation audit records may remain.

## 12 · Production build, offline mode and shutdown
- [ ] **83 · Host** Stop the dev frontend with Ctrl+C in its own terminal. Keep Docker running. From work/DateE run `npm.cmd run build`, then `npm.cmd run preview -- --host 127.0.0.1 --port 5173`.  
  **Expect** — The production preview starts on the same origin. Use this build for the service worker and install checks.
- [ ] **84 · A** [Home](http://127.0.0.1:5173/) · Visit the home page online. Complete a guest milestone such as creating a preview. Reload once. Check the browser install menu or Account → Install DateE if supported.  
  **Expect** — A supported browser offers installation when eligible. Launch the installed app and check the same local account. Mark unavailable platform checks pending.
- [ ] **85 · A** [Home](http://127.0.0.1:5173/) · In Chrome DevTools → Network select Offline in this tab only and reload. Try guest navigation, then try an online action. Restore No throttling, reload and reconnect.  
  **Expect** — The cached guest shell opens. Missing 3D assets can require a connection. No server save should falsely succeed offline. Online access returns.
- [ ] **86 · Host** For the exact release and automated test commands see the notes below. When done, close the preview with Ctrl+C. Stop only the development stack you started with `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode dev -Action stop`.  
  **Expect** — The application stops without deleting the saved data. Keep .local/dev intact.


## Checks that need fixtures or another device

Run these in PowerShell from `work\DateE` with Docker Desktop and Chrome installed. Use the dedicated test stack and keep port 5174 free. Finish other test sessions before running the restart check, which changes the test clock. Stop if a command fails and record that failure before retrying.

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run build
node scripts/asset-pipeline/validate_assets.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -QuietMs 1500
npm.cmd run browser
npm.cmd run restart-test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\infra\stack.ps1 -Mode test -Action stop
```

- **200 homes and concurrency.** `life.spec.ts` fills the building, races for the last unit and checks overflow. The ordinary guest preview only shows the capacity.
- **Shared life.** `shared_home.spec.ts` passes a shared home ID for co-adoption and a future delivery time for surprises. The visible adoption and mailbox forms do not supply those fields. A server pass leaves those manual flows unverified.
- **Time, privacy and retries.** Inspect the family, memories, world, economy and pilot operations tests for accelerated timelines, capsule permissions, group and mystery dates, secret admirers, duplicate charges, ticket expiry and local adapter checks. Several tests use server calls for setup and assertions. Do not count them as proof of a complete clickable interface.
- **Offline and release.** Use `pwa.spec.ts` for the cache and update cycle. Follow the [operator guide](../work/DateE/docs/OPERATOR_GUIDE.md) for isolated backup, restore and packaging drills. A pass on one PC leaves physical phone installation, private LAN and mobile performance pending.
- **Results.** Record Passed, Failed, Blocked or Not run for each step. A second pass does not erase a first-run failure. For an issue include its step number, profile letter, route, expected result, observed result and a redacted screenshot. Do not attach the entire .local folder.
