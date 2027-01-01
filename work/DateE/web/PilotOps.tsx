import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bell, CalendarCheck, Gift, Link2, Lock, Share2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { pilot14Rpc, memberKey } from './session'
import './life.css'

type PlanRow = {
  id: string; ownerId: string; partnerId: string | null; title: string; broadLocation: string
  windowLabel: string; venueLabel: string; reservationNote: string; sharedWithPartner: boolean
  trustedContactLabel: string; checkInToken: string | null; checkInDueAt: number | null
  checkInStatus: string; safeAt: number | null; shareText: string
}
type PhotoRow = { id: string; ownerId: string; partnerId: string; caption: string; assetRef: string; approvals: string[]; revoked: boolean }
type GiftRow = { id: string; senderId: string; recipientId: string; itemLabel: string; note: string; status: string; recipientDeliveryPref?: string | null; addressProtected: boolean }
type PreviewRow = { token: string; title: string; venueLabel: string; allowGuestPreview: boolean; hideSenderContact: boolean; revoked: boolean; expiresAt: number }
type DeliveryRow = { id: string; channel: string; maskedTo: string; title: string; body: string; status: string }
type DisputeRow = { id: string; orderRef: string; reason: string; status: string; resolution: string }
type PayoutRow = { id: string; amountInr: number; note: string; status: string }
type SponsoredRow = { id: string; title: string; sponsorName: string; disclosure: string; status: string }
type PrivacyRow = { id: string; type: string; note: string; status: string; exportSummary?: string }

type Pilot14Snap = {
  isModerator: boolean
  mode: string
  admission: { cap: number; paused: boolean; activeCount: number; allowed: boolean; reason: string }
  capacityEstimate: { rooms: number; participants: number; updatesPerSec: number; withinInitialTarget: boolean }
  broadLocationBands: string[]
  myPush: { endpoint: string; discreet: boolean; permission: string } | null
  myProfileOpt: { idVerifiedStub: boolean; photoLabel: string; photoVisible: boolean }
  myDeliveries: DeliveryRow[]
  myPreviews: PreviewRow[]
  disputes: DisputeRow[]
  payouts: PayoutRow[]
  sponsoredEvents: SponsoredRow[]
  privacyRequests: PrivacyRow[]
  plans: PlanRow[]
  photos: PhotoRow[]
  gifts: GiftRow[]
}

type Tab = 'plans' | 'gifts' | 'invites' | 'notify' | 'payments' | 'ops'

export function PilotOpsView() {
  const signedIn = !!localStorage.getItem(memberKey)
  const [tab, setTab] = useState<Tab>('plans')
  const [snap, setSnap] = useState<Pilot14Snap | null>(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    if (!signedIn) return
    try {
      setSnap(await pilot14Rpc<Pilot14Snap>({ action: 'snapshot' }))
      setErr('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load pilot operations.')
    }
  }, [signedIn])

  useEffect(() => {
    const t = setTimeout(() => { void load() }, 0)
    return () => clearTimeout(t)
  }, [load])

  async function run(body: Record<string, unknown>, okText: string) {
    try {
      setErr(''); setMsg('')
      await pilot14Rpc(body)
      setMsg(okText)
      await load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Action failed.')
    }
  }

  async function shareText(text: string) {
    if (navigator.share) {
      try { await navigator.share({ title: 'DateE Plan', text }); setMsg('Opened share sheet.'); return } catch { /* fallback below */ }
    }
    try { await navigator.clipboard.writeText(text); setMsg('Copied safe share text.') }
    catch { setMsg('Copy manually from the preview box.') }
  }

  if (!signedIn) {
    return (
      <section className="life-wrap">
        <h1>Real-world plans & pilot controls</h1>
        <p className="life-muted">Sign in with your local adult pilot account to manage private offline date plans, shareable invite previews, gift vouchers, and local payment/privacy adapters.</p>
        <a className="cta" href="#join">Join or sign in</a>
      </section>
    )
  }

  if (!snap) return <section className="life-wrap"><p>{err || 'Loading pilot tools…'}</p></section>

  const submitPlan = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    void run({
      action: 'createPlan',
      title: String(fd.get('title') || ''),
      broadLocation: String(fd.get('broadLocation') || ''),
      windowLabel: String(fd.get('windowLabel') || ''),
      venueLabel: String(fd.get('venueLabel') || ''),
      reservationNote: String(fd.get('reservationNote') || '')
    }, 'Private offline plan created (not shared yet).')
    e.currentTarget.reset()
  }

  const submitPreview = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    void run({
      action: 'createInvitePreview',
      title: String(fd.get('title') || ''),
      venueLabel: String(fd.get('venueLabel') || ''),
      expiresInHours: Number(fd.get('hours') || 24),
      allowGuestPreview: true,
      hideSenderContact: true
    }, 'Shareable invite preview created.')
    e.currentTarget.reset()
  }

  const submitGift = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    void run({
      action: 'createGiftVoucher',
      recipientId: String(fd.get('recipientId') || ''),
      itemLabel: String(fd.get('itemLabel') || ''),
      note: String(fd.get('note') || '')
    }, 'Privacy-preserving voucher issued.')
    e.currentTarget.reset()
  }

  const submitDispute = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    void run({
      action: 'openDispute',
      orderRef: String(fd.get('orderRef') || ''),
      reason: String(fd.get('reason') || '')
    }, 'Dispute opened for local moderator review.')
    e.currentTarget.reset()
  }

  const submitPrivacy = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    void run({
      action: 'submitPrivacyRequest',
      type: String(fd.get('type') || 'export'),
      note: String(fd.get('note') || 'Resident request')
    }, 'Privacy request recorded.')
    e.currentTarget.reset()
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'plans', label: 'Offline date plan' },
    { id: 'gifts', label: 'Gift vouchers' },
    { id: 'invites', label: 'Invite previews' },
    { id: 'notify', label: 'Notifications & profile' },
    { id: 'payments', label: 'Payments & privacy' },
    ...(snap.isModerator ? [{ id: 'ops' as const, label: 'Pilot ops' }] : [])
  ]

  return (
    <section className="life-wrap">
      <div className="panel">
        <div className="life-meta">
          <span className="pill free">Local Adapters Only · Zero Live Charges</span>
          <span className="pill">{snap.admission.paused ? 'Signups Paused' : `Pilot Open (${snap.admission.activeCount}/${snap.admission.cap})`}</span>
        </div>
        <h1><ShieldCheck size={24} />Real-world plans, links &amp; pilot ops</h1>
        <p>
          Offline date details, mutual photos, trusted-contact check-ins, and gift delivery addresses stay private until you choose to share. External email, SMS, push, Razorpay, and booking services run as local adapters until separately approved.
        </p>
        {msg && <p role="status">{msg}</p>}
        {err && <p role="alert">{err}</p>}
      </div>

      <div className="life-tabs" role="tablist" aria-label="Pilot operations sections">
        {tabs.map(t => (
          <button type="button" key={t.id} role="tab" aria-selected={tab === t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'plans' && (
        <div className="life-grid">
          <article className="life-card">
            <h2><CalendarCheck size={20} /> Create manual offline plan</h2>
            <form className="life-form" onSubmit={submitPlan}>
              <label>Plan title<input name="title" required placeholder="Afternoon coffee stroll" maxLength={80} /></label>
              <label>Broad area (no GPS required)
                <select name="broadLocation">{snap.broadLocationBands.map(b => <option key={b}>{b}</option>)}</select>
              </label>
              <label>Time window<input name="windowLabel" placeholder="Sat 4–6 PM" maxLength={60} /></label>
              <label>Venue / spot note
                <input name="venueLabel" required placeholder="Harbor Botanical Garden or your own spot" maxLength={80} />
              </label>
              <label>Manual reservation note<input name="reservationNote" placeholder="Optional booking note" maxLength={160} /></label>
              <button className="cta">Save private plan</button>
            </form>
            <div className="life-subcard" style={{ marginTop: 14 }}>
              <strong>In-game Global Destinations</strong>
              <p className="life-muted">Real-world priced couple venues have been replaced by shared multiplayer destinations inside DateE (Santorini Cliffside Terrace, Lapland Aurora Glass Igloos, and Kyoto Sakura Tea Pavilion).</p>
              <div className="life-row">
                <a className="textLink" href="#place/santorini_terrace">Explore Santorini</a>
                <a className="textLink" href="#place/aurora_igloos">Lapland Igloos</a>
                <a className="textLink" href="#place/kyoto_pavilion">Kyoto Pavilion</a>
                <a className="textLink" href="#economy">Unlock passes</a>
              </div>
            </div>
          </article>

          <article className="life-card" style={{ alignContent: 'start' }}>
            <h2>Your plans &amp; trusted check-ins</h2>
            {!snap.plans.length && <p className="life-muted">No offline plans yet. Plans stay private until shared.</p>}
            {snap.plans.map(p => (
              <div key={p.id} className="life-subcard">
                <strong>{p.title}</strong> · <span className="pill">{p.broadLocation}</span>
                <p className="life-muted">{p.venueLabel} · {p.windowLabel}</p>
                <p className="life-muted">Check-in: {p.checkInStatus}{p.trustedContactLabel ? ` (${p.trustedContactLabel})` : ''}</p>
                <div className="life-row">
                  <button type="button" className="textLink" onClick={() => void shareText(p.shareText)}><Share2 size={14} /> Share safe text</button>
                  <button type="button" className="textLink" onClick={() => void run({ action: 'markCheckIn', planId: p.id, status: 'safe' }, 'Marked safe.')}>I&apos;m safe</button>
                </div>
              </div>
            ))}
          </article>
        </div>
      )}

      {tab === 'gifts' && (
        <div className="life-grid">
          <article className="life-card">
            <h2><Gift size={20} /> Issue privacy-preserving voucher</h2>
            <p className="life-muted">Senders never see a recipient&apos;s delivery address or phone number.</p>
            <form className="life-form" onSubmit={submitGift}>
              <label>Recipient user ID<input name="recipientId" required placeholder="UUID" /></label>
              <label>Gift item<input name="itemLabel" required placeholder="Bookshop voucher" maxLength={80} /></label>
              <label>Note<input name="note" placeholder="Hope you enjoy this!" maxLength={160} /></label>
              <button className="cta">Issue voucher</button>
            </form>
          </article>
          <article className="life-card">
            <h2>Issued &amp; received vouchers</h2>
            {!snap.gifts.length && <p className="life-muted">No vouchers yet.</p>}
            {snap.gifts.map(g => (
              <div key={g.id} className="life-subcard">
                <strong>{g.itemLabel}</strong> · <span className="pill">{g.status}</span>
                <p className="life-muted">{g.note} · Address protected: {g.addressProtected ? 'Yes' : 'No'}</p>
              </div>
            ))}
          </article>
        </div>
      )}

      {tab === 'invites' && (
        <div className="life-grid">
          <article className="life-card">
            <h2><Link2 size={20} /> Create shareable invite preview</h2>
            <form className="life-form" onSubmit={submitPreview}>
              <label>Preview title<input name="title" required placeholder="Sunset tea preview" maxLength={80} /></label>
              <label>Venue label<input name="venueLabel" required placeholder="Bloom Café" maxLength={80} /></label>
              <label>Expiry (hours)<input name="hours" type="number" min={1} max={168} defaultValue={24} /></label>
              <button className="cta">Create preview</button>
            </form>
          </article>
          <article className="life-card">
            <h2>Active &amp; revoked previews</h2>
            {!snap.myPreviews.length && <p className="life-muted">No shareable previews yet.</p>}
            {snap.myPreviews.map(pv => (
              <div key={pv.token} className="life-subcard">
                <strong>{pv.title}</strong> · <span className="pill">{pv.revoked ? 'revoked' : 'active'}</span>
                <p className="life-muted">{pv.venueLabel} · Token: {pv.token}</p>
                {!pv.revoked && (
                  <div className="life-row">
                    <button type="button" className="textLink" onClick={() => void shareText(`DateE invite preview: ${pv.title} (${pv.venueLabel}) · token ${pv.token}`)}><Share2 size={14} /> Share</button>
                    <button type="button" className="textLink" onClick={() => void run({ action: 'revokeInvitePreview', token: pv.token }, 'Preview revoked immediately.')}>Revoke</button>
                  </div>
                )}
              </div>
            ))}
          </article>
        </div>
      )}

      {tab === 'notify' && (
        <div className="life-grid">
          <article className="life-card">
            <h2><Bell size={20} /> Opt-in push &amp; optional profile</h2>
            <p className="life-muted">Permission: {snap.myPush?.permission || 'not set'} · Discreet preview: {snap.myPush?.discreet !== false ? 'On' : 'Off'}</p>
            <div className="life-row">
              <button className="cta" onClick={() => void run({ action: 'registerPush', endpoint: 'local-push-sub', permission: 'granted', discreet: true }, 'Discreet local push enabled.')}>Enable discreet push</button>
              <button className="textLink" onClick={() => void run({ action: 'registerPush', endpoint: 'local-push-sub', permission: 'denied', discreet: true }, 'Stored push refusal; using in-app alerts.')}>Simulate permission denied</button>
            </div>
            <div className="life-row" style={{ marginTop: 12 }}>
              <button className="textLink" onClick={() => void run({ action: 'updateProfileOpt', photoLabel: 'Sunset portrait (local stub)', photoVisible: !snap.myProfileOpt.photoVisible, verifyLocalStub: true }, 'Updated optional profile settings.')}>
                {snap.myProfileOpt.photoVisible ? 'Hide profile photo stub' : 'Opt-in profile photo + local ID badge'}
              </button>
            </div>
          </article>
          <article className="life-card">
            <h2>Local delivery outbox</h2>
            {!snap.myDeliveries.length && <p className="life-muted">No queued test deliveries.</p>}
            <ul className="life-list">
              {snap.myDeliveries.map(d => (
                <li key={d.id}><strong>{d.channel}</strong> → {d.maskedTo} · {d.status} · &ldquo;{d.body}&rdquo;</li>
              ))}
            </ul>
          </article>
        </div>
      )}

      {tab === 'payments' && (
        <div className="life-grid">
          <article className="life-card">
            <h2><Lock size={20} /> Razorpay-candidate adapter &amp; disputes</h2>
            <p className="life-muted">Local HMAC-SHA256 webhook verification active. Zero live charges or external merchant accounts configured.</p>
            <form className="life-form" onSubmit={submitDispute}>
              <label>Order ref<input name="orderRef" required placeholder="ord-local-01" /></label>
              <label>Reason<input name="reason" required placeholder="Test dispute review" maxLength={240} /></label>
              <button className="cta">Open dispute</button>
            </form>
            <ul className="life-list">
              {snap.disputes.map(d => <li key={d.id}>{d.orderRef} · <strong>{d.status}</strong> · {d.reason}</li>)}
            </ul>
          </article>
          <article className="life-card">
            <h2>Privacy requests</h2>
            <form className="life-form" onSubmit={submitPrivacy}>
              <label>Request type
                <select name="type"><option value="export">export</option><option value="rectify">rectify</option><option value="withdraw_consent">withdraw_consent</option><option value="delete">delete</option></select>
              </label>
              <label>Details<input name="note" defaultValue="Resident privacy request" maxLength={240} /></label>
              <button className="cta">Submit privacy request</button>
            </form>
            <ul className="life-list">
              {snap.privacyRequests.map(r => <li key={r.id}><strong>{r.type}</strong> · {r.status} · {r.note}</li>)}
            </ul>
          </article>
        </div>
      )}

      {tab === 'ops' && snap.isModerator && (
        <div className="life-grid">
          <article className="life-card">
            <h2><ShieldAlert size={20} /> Pilot admission &amp; capacity</h2>
            <p className="life-muted">Active residents: {snap.admission.activeCount} / Cap: {snap.admission.cap} · Sample 10 rooms (2/room, 5 Hz): {snap.capacityEstimate.updatesPerSec} updates/s</p>
            <div className="life-row">
              <button className="cta" onClick={() => void run({ action: 'setAdmission', cap: snap.admission.cap, paused: !snap.admission.paused }, snap.admission.paused ? 'Signups resumed.' : 'Signups paused.')}>
                {snap.admission.paused ? 'Resume signups' : 'Pause signups'}
              </button>
            </div>
          </article>
          <article className="life-card">
            <h2>Sponsored events &amp; payouts</h2>
            <p className="life-muted">Sponsored events: {snap.sponsoredEvents.length} · Payout requests: {snap.payouts.length}</p>
            <ul className="life-list">
              {snap.sponsoredEvents.map(e => <li key={e.id}>{e.disclosure} — {e.title} ({e.status})</li>)}
              {snap.payouts.map(p => <li key={p.id}>₹{p.amountInr} · {p.status} · {p.note}</li>)}
            </ul>
          </article>
        </div>
      )}
    </section>
  )
}
