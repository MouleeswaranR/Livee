import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Coins, Globe, ShieldCheck, ShoppingBag, Store, Ticket, Wallet } from 'lucide-react'
import { categoryTitles, marketCategories, type CatalogSku, type MarketCategory, type PremiumVenueId } from '../shared/economy'
import { PREMIUM_PLACES } from '../shared/premiumPlaces'
import { RazorpayTestCheckout, type RazorpayOrderInit } from './RazorpayCheckoutModal'
import { economyRpc, memberKey } from './session'
import './life.css'
import './premium-place.css'

type LedgerRow = { id: string; actionId: string; kind: string; amount: number; reservedDelta: number; memo: string; reversed?: boolean; at: number }
type InvRow = { id: string; source: string; title: string; category: string; buyerId: string; ownerId: string; acquiredAt: number }
type TicketRow = { id: string; orderId: string; buyerId: string; source: string; status: 'available' | 'held' | 'used' | 'refunded'; heldInviteId: string | null }
type SubRow = { id: string; skuId: string; status: string; expiresAt: number }
type OrderRow = { id: string; skuId: string; itemName: string; amountInr: number; status: string; provider?: string; providerEventId: string; ticketIds: string[]; createdAt: number }
type PlacePassRow = { id: string; skuId: string; placeIds: string[]; status: string; expiresAt: number }
type InviteRow = { id: string; ticketId: string; buyerId: string; recipientId: string; buyerName: string; recipientName: string; venueId: PremiumVenueId; status: string; expiresAt: number; sessionId: string | null }
type ListingRow = { id: string; creatorId: string; creatorName: string; title: string; description: string; category: MarketCategory; priceCredits: number; rightsNote: string; status: string; reviewReason: string; salesCount: number }
type SaleRow = { id: string; title: string; priceCredits: number; creatorCredits: number; cityFeeCredits: number; buyerId: string; creatorId: string }
type ShopRow = {
  id: string; ownerId: string; ownerName: string; name: string; summary: string
  upgradedStorefront: boolean; revenueCredits: number
  partnerNames: { id: string; name: string; share: number }[]
  services: { id: string; title: string; priceCredits: number; bookings: number }[]
  upgrades: { id: string; title: string; costCredits: number; shares: Record<string, number> }[]
}

type EconSnap = {
  freeCoreGuarantee: string
  razorpayMode?: 'razorpay_test_api' | 'razorpay_local_sandbox'
  razorpayKeyId?: string
  unlockedPlaces?: string[]
  placePasses?: PlacePassRow[]
  wallet: { balance: number; reserved: number; dailyLimitCredits: number; dailyLimitInr: number; ledger: LedgerRow[]; inventory: InvRow[]; roomLayoutsUnlocked: boolean }
  tickets: TicketRow[]
  subscriptions: SubRow[]
  cityPassActive: boolean
  orders: OrderRow[]
  invites: InviteRow[]
  catalog: CatalogSku[]
  premiumVenues: { id: PremiumVenueId; name: string; summary: string }[]
  listings: ListingRow[]
  pendingListings: ListingRow[]
  sales: SaleRow[]
  shops: ShopRow[]
  isModerator: boolean
}

type Tab = 'places' | 'wallet' | 'market' | 'shops' | 'catalog' | 'tickets' | 'mod'

export function EconomyView() {
  const signedIn = !!localStorage.getItem(memberKey)
  const [tab, setTab] = useState<Tab>('places')
  const [snap, setSnap] = useState<EconSnap | null>(null)
  const [status, setStatus] = useState('')
  const [rzpOrder, setRzpOrder] = useState<RazorpayOrderInit | null>(null)
  const [outcome, setOutcome] = useState<'succeed' | 'cancel' | 'fail'>('succeed')
  const [limitCr, setLimitCr] = useState('1000')
  const [limitInr, setLimitInr] = useState('2000')
  const [inviteTo, setInviteTo] = useState('')
  const [inviteVenue, setInviteVenue] = useState<PremiumVenueId>('underwater_dinner')
  const [partnerId, setPartnerId] = useState<Record<string, string>>({})
  const [partnerShare, setPartnerShare] = useState<Record<string, string>>({})
  const [svcTitle, setSvcTitle] = useState<Record<string, string>>({})
  const [svcPrice, setSvcPrice] = useState<Record<string, string>>({})
  const [upgTitle, setUpgTitle] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    if (!signedIn) return
    try {
      const data = await economyRpc<EconSnap>({ action: 'snapshot' })
      setSnap(data)
      setLimitCr(String(data.wallet.dailyLimitCredits))
      setLimitInr(String(data.wallet.dailyLimitInr))
    } catch {
      setStatus('Sign in as an invited adult to access the simulated economy.')
    }
  }, [signedIn])

  useEffect(() => { void load() }, [load])

  async function act(payload: Record<string, unknown>, okMsg: string) {
    try {
      const res = await economyRpc<{ duplicate?: boolean; message?: string; ticketReturned?: boolean }>(payload)
      setStatus(res?.duplicate ? `${okMsg} (already processed once)` : res?.ticketReturned ? `${okMsg} — ticket returned to buyer.` : okMsg)
      await load()
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Action could not be completed.')
    }
  }

  async function submitListing(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    await act({
      action: 'submitListing',
      title: fd.get('title'),
      description: fd.get('description'),
      category: fd.get('category'),
      priceCredits: Number(fd.get('priceCredits')),
      rightsConfirmed: fd.get('rightsConfirmed') === 'on',
      rightsNote: fd.get('rightsNote')
    }, 'Submission sent for moderator review.')
    e.currentTarget.reset()
  }

  async function openShop(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    await act({
      action: 'openShop',
      name: fd.get('name'),
      summary: fd.get('summary'),
      upgradeStorefront: fd.get('upgradeStorefront') === 'on',
      clientActionId: 'shop-' + crypto.randomUUID().slice(0, 8)
    }, 'Resident shop opened!')
    e.currentTarget.reset()
  }

  async function startRazorpayTest(skuId: string) {
    try {
      const ord = await economyRpc<RazorpayOrderInit>({ action: 'createRazorpayTestOrder', skuId })
      setRzpOrder(ord)
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Could not create Razorpay test order.')
    }
  }

  const availableTickets = snap?.tickets.filter(t => t.status === 'available') || []
  const unlockedSet = new Set(snap?.unlockedPlaces || [])

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta">
        <span className="pill free">Simulated Economy · Zero Real Money</span>
        {snap?.cityPassActive && <span className="pill">City Pass Active</span>}
      </div>
      <h1><Coins size={24}/>Economy, shops &amp; creator market</h1>
      <p>{snap?.freeCoreGuarantee || 'Core matching, text, safety, consent, basic transport, starter homes, basic wedding, and family stay free. All credits and ₹ prices are local simulations.'}</p>
      {snap && <div className="coin-bar">
        <span><Wallet size={16} style={{ verticalAlign: '-3px', marginRight: 6 }}/><strong>{snap.wallet.balance}</strong> credits · <strong>{snap.wallet.reserved}</strong> reserved · <strong>{availableTickets.length}</strong> date ticket{availableTickets.length === 1 ? '' : 's'}</span>
        <div className="tools">
          <button type="button" onClick={() => act({ action: 'allowance', clientActionId: 'allow-' + crypto.randomUUID().slice(0, 8) }, 'Claimed +120 free weekly credits')}>Claim +120 allowance</button>
          <button type="button" onClick={() => act({ action: 'earn', credits: 60, memo: 'Career work shift', clientActionId: 'earn-' + crypto.randomUUID().slice(0, 8) }, 'Earned +60 credits from work')}>Work shift (+60)</button>
        </div>
      </div>}
      {!signedIn && <p><a className="cta" href="#join">Join DateE to test the local economy</a></p>}
      <p role="status">{status}</p>
    </div>

    {snap && <>
      <div className="life-tabs" role="tablist" aria-label="Economy sections">
        <button type="button" role="tab" aria-pressed={tab === 'places'} onClick={() => setTab('places')}>Global Destinations</button>
        <button type="button" role="tab" aria-pressed={tab === 'wallet'} onClick={() => setTab('wallet')}>Wallet &amp; ledger</button>
        <button type="button" role="tab" aria-pressed={tab === 'market'} onClick={() => setTab('market')}>Creator market</button>
        <button type="button" role="tab" aria-pressed={tab === 'shops'} onClick={() => setTab('shops')}>Shops &amp; partnerships</button>
        <button type="button" role="tab" aria-pressed={tab === 'catalog'} onClick={() => setTab('catalog')}>India-price catalog</button>
        <button type="button" role="tab" aria-pressed={tab === 'tickets'} onClick={() => setTab('tickets')}>Premium dates</button>
        {snap.isModerator && <button type="button" role="tab" aria-pressed={tab === 'mod'} onClick={() => setTab('mod')}>Review queue ({snap.pendingListings.length})</button>}
      </div>

      {tab === 'places' && <div className="panel">
        <div className="life-meta">
          <span className="pill free"><ShieldCheck size={13} style={{ verticalAlign: '-2px', marginRight: 4 }}/>{snap.razorpayMode === 'razorpay_test_api' ? 'Razorpay Test API (rzp_test_)' : 'Razorpay Test Mode · Local HMAC Sandbox'}</span>
          <span className="pill">Private rooms · 2 or 4 players</span>
        </div>
        <h2><Globe size={20}/> Private Global Destinations (Date / Double Date)</h2>
        <p>Inspired by iconic real-world places — host an invite-only private date for 2 or a double date for 4. Invited guests join free on your pass. Active City Pass also unlocks all three.</p>
        <div className="life-grid">
          {PREMIUM_PLACES.map(pl => {
            const unlocked = unlockedSet.has(pl.id)
            return <article className="life-card" key={pl.id}>
              <div className="life-meta">
                <span className={unlocked ? 'pill free' : 'pill'}>{unlocked ? 'Unlocked' : `₹${pl.priceInr} · 30 days`}</span>
                <span>{pl.region}</span>
              </div>
              <h3>{pl.name}</h3>
              <p>{pl.summary}</p>
              <div className="tools">
                {unlocked
                  ? <a className="cta" href={'#place/' + pl.id}>Host private (2 / 4)</a>
                  : <button type="button" className="cta" onClick={() => startRazorpayTest(pl.skuId)}>Unlock ₹{pl.priceInr} (Test)</button>}
                <a className="textLink" href={'#place/' + pl.id}>Preview</a>
              </div>
            </article>
          })}
          <article className="life-card">
            <div className="life-meta">
              <span className="pill">₹199 · 30 days</span>
              <span>Save ₹148</span>
            </div>
            <h3>All 3 Global Destinations Bundle</h3>
            <p>Unlocks hosting private 2/4-player dates at Santorini Cliffside Terrace, Lapland Aurora Glass Igloos, and Kyoto Sakura Tea Pavilion.</p>
            <div className="tools">
              <button type="button" className="cta" onClick={() => startRazorpayTest('places_bundle')}>Buy bundle ₹199 (Test)</button>
              <button type="button" onClick={() => startRazorpayTest('city_pass')}>City Pass ₹249/mo (Test)</button>
            </div>
          </article>
        </div>
        <h3 style={{ marginTop: 18 }}>Active destination passes</h3>
        <ul className="life-list">
          {!(snap.placePasses || []).length && <li>No standalone destination passes yet.</li>}
          {(snap.placePasses || []).map(pp => <li key={pp.id}><strong>{pp.placeIds.join(', ')}</strong> · <span className="pill">{pp.status}</span> · expires {new Date(pp.expiresAt).toLocaleDateString()}</li>)}
        </ul>
      </div>}

      {tab === 'wallet' && <div className="life-grid">
        <div className="panel">
          <h2>Spending limits &amp; holds</h2>
          <p>Virtual credit ledger is kept strictly separate from simulated ₹ cash orders.</p>
          <div className="life-form">
            <div className="fields">
              <label>Daily credit limit<input type="number" value={limitCr} onChange={e => setLimitCr(e.target.value)} min={50} max={50000}/></label>
              <label>Daily simulated ₹ limit<input type="number" value={limitInr} onChange={e => setLimitInr(e.target.value)} min={100} max={50000}/></label>
            </div>
            <div className="tools">
              <button type="button" onClick={() => act({ action: 'setLimit', dailyLimitCredits: Number(limitCr), dailyLimitInr: Number(limitInr) }, 'Spending limits updated')}>Save limits</button>
              <button type="button" onClick={() => act({ action: 'walletTx', kind: 'reserve', credits: 25, memo: 'Test credit hold', clientActionId: 'res-' + crypto.randomUUID().slice(0, 8) }, 'Reserved 25 credits')}>Hold 25</button>
              <button type="button" disabled={snap.wallet.reserved < 25} onClick={() => act({ action: 'walletTx', kind: 'release', credits: 25, memo: 'Released credit hold', clientActionId: 'rel-' + crypto.randomUUID().slice(0, 8) }, 'Released 25 credits')}>Release 25</button>
            </div>
          </div>
          <h3 style={{ marginTop: 18 }}>Inventory ({snap.wallet.inventory.length})</h3>
          <ul className="life-list">
            {!snap.wallet.inventory.length && <li>No purchased items yet.</li>}
            {snap.wallet.inventory.map(item => <li key={item.id}><strong>{item.title}</strong> · {item.category} ({item.source})</li>)}
          </ul>
        </div>
        <div className="panel">
          <h2>Auditable credit ledger</h2>
          <ul className="life-list">
            {!snap.wallet.ledger.length && <li>No ledger entries yet.</li>}
            {snap.wallet.ledger.map(e => <li key={e.id}>
              <strong>{e.kind.toUpperCase()}</strong> {e.amount >= 0 ? `+${e.amount}` : e.amount} cr{e.reservedDelta ? ` (hold ${e.reservedDelta > 0 ? `+${e.reservedDelta}` : e.reservedDelta})` : ''} · {e.memo}
              {e.kind === 'spend' && !e.reversed && <button type="button" style={{ marginLeft: 8 }} onClick={() => act({ action: 'reverseTx', entryId: e.id }, 'Transaction reversed')}>Reverse</button>}
              {e.reversed && <span className="pill" style={{ marginLeft: 8 }}>Reversed</span>}
            </li>)}
          </ul>
        </div>
      </div>}

      {tab === 'market' && <div className="life-grid">
        <div className="panel">
          <h2><ShoppingBag size={18}/> Creator marketplace</h2>
          <p>Creators receive an 80% test commission in virtual credits. Listings appear only after moderator review.</p>
          <div className="life-grid">
            {!snap.listings.length && <p>No approved listings yet. Submit one to enter review.</p>}
            {snap.listings.map(l => <article className="life-card" key={l.id}>
              <div className="life-meta">
                <span className="pill">{categoryTitles[l.category]}</span>
                <span className={l.status === 'approved' ? 'pill free' : 'pill'}>{l.status}</span>
              </div>
              <h3>{l.title}</h3>
              <p>{l.description || 'Original community creation.'} By {l.creatorName} · {l.priceCredits} cr · {l.salesCount} sold</p>
              <small>Rights: {l.rightsNote}</small>
              {l.reviewReason && <p><small>Review note: {l.reviewReason}</small></p>}
              {l.status === 'approved' && <button type="button" onClick={() => act({ action: 'buyListing', listingId: l.id, clientActionId: 'buy-' + crypto.randomUUID().slice(0, 8) }, `Bought ${l.title}`)}>Buy ({l.priceCredits} cr)</button>}
            </article>)}
          </div>
        </div>
        <div className="panel">
          <h2>Submit a creation</h2>
          <form className="life-form" onSubmit={submitListing}>
            <label>Title<input name="title" required maxLength={60} placeholder="Sunbeam ceramic teapot"/></label>
            <label>Description<textarea name="description" maxLength={200} placeholder="Cozy table decor inspired by Bloom Café."/></label>
            <div className="fields">
              <label>Category<select name="category">
                {marketCategories.map(c => <option key={c} value={c}>{categoryTitles[c]}</option>)}
              </select></label>
              <label>Price (credits)<input name="priceCredits" type="number" defaultValue={40} min={5} max={2000} required/></label>
            </div>
            <label>Rights &amp; source statement<input name="rightsNote" required maxLength={160} placeholder="Original local artwork created by me."/></label>
            <label className="check"><input name="rightsConfirmed" type="checkbox" required/>I confirm I hold rights to submit this asset.</label>
            <button className="cta" type="submit">Submit for review</button>
          </form>
          <h3 style={{ marginTop: 18 }}>Sales history ({snap.sales.length})</h3>
          <ul className="life-list">
            {!snap.sales.length && <li>No sales yet.</li>}
            {snap.sales.map(s => <li key={s.id}><strong>{s.title}</strong> · {s.priceCredits} cr (creator +{s.creatorCredits}, city fee {s.cityFeeCredits})</li>)}
          </ul>
        </div>
      </div>}

      {tab === 'shops' && <div className="life-grid">
        <div className="panel">
          <h2><Store size={18}/> Resident-operated shops</h2>
          {!snap.shops.length && <p>No shops opened yet. Open a free stall or optional storefront upgrade.</p>}
          {snap.shops.map(sh => <article className="life-card" key={sh.id}>
            <div className="life-meta">
              <span className="pill free">{sh.upgradedStorefront ? 'Upgraded storefront' : 'Free stall'}</span>
              <span>Revenue: {sh.revenueCredits} cr</span>
            </div>
            <h3>{sh.name}</h3>
            <p>{sh.summary || 'Resident business'} · Owner: {sh.ownerName}</p>
            <p><strong>Ownership:</strong> {sh.partnerNames.map(p => `${p.name} (${p.share}%)`).join(', ')}</p>
            <ul className="life-list">
              {sh.services.map(sv => <li key={sv.id}>
                {sv.title} · {sv.priceCredits} cr ({sv.bookings} booked)
                <button type="button" style={{ marginLeft: 8 }} onClick={() => act({ action: 'bookService', shopId: sh.id, serviceId: sv.id, clientActionId: 'svc-' + crypto.randomUUID().slice(0, 8) }, `Booked ${sv.title}`)}>Book</button>
              </li>)}
              {sh.upgrades.map(u => <li key={u.id}>Upgrade: {u.title} ({u.costCredits} cr)</li>)}
            </ul>
            <div className="life-form" style={{ marginTop: 10 }}>
              <div className="fields">
                <input aria-label={`Service for ${sh.name}`} placeholder="Service name" value={svcTitle[sh.id] || ''} onChange={e => setSvcTitle(p => ({ ...p, [sh.id]: e.target.value }))}/>
                <input aria-label={`Price for ${sh.name}`} type="number" placeholder="Price cr" value={svcPrice[sh.id] || '30'} onChange={e => setSvcPrice(p => ({ ...p, [sh.id]: e.target.value }))}/>
              </div>
              <button type="button" onClick={() => act({ action: 'addService', shopId: sh.id, title: svcTitle[sh.id], priceCredits: Number(svcPrice[sh.id] || 30) }, 'Service added')}>Add service</button>
              <div className="fields">
                <input aria-label={`Upgrade for ${sh.name}`} placeholder="Property upgrade" value={upgTitle[sh.id] || ''} onChange={e => setUpgTitle(p => ({ ...p, [sh.id]: e.target.value }))}/>
                <button type="button" onClick={() => act({ action: 'addPropertyUpgrade', shopId: sh.id, title: upgTitle[sh.id], costCredits: 40, clientActionId: 'upg-' + crypto.randomUUID().slice(0, 8) }, 'Property upgrade recorded')}>Add upgrade (40 cr)</button>
              </div>
              <div className="fields">
                <input aria-label={`Partner ID for ${sh.name}`} placeholder="Partner user ID" value={partnerId[sh.id] || ''} onChange={e => setPartnerId(p => ({ ...p, [sh.id]: e.target.value }))}/>
                <input aria-label={`Partner % for ${sh.name}`} type="number" min={1} max={99} placeholder="Partner %" value={partnerShare[sh.id] || '50'} onChange={e => setPartnerShare(p => ({ ...p, [sh.id]: e.target.value }))}/>
              </div>
              <button type="button" onClick={() => {
                const pct = Number(partnerShare[sh.id] || 50)
                const pid = (partnerId[sh.id] || '').trim()
                if (!pid || pct < 1 || pct > 99) return
                void act({ action: 'setPartnership', shopId: sh.id, shares: { [sh.ownerId]: 100 - pct, [pid]: pct } }, 'Partnership shares saved')
              }}>Save partnership split</button>
            </div>
          </article>)}
        </div>
        <div className="panel">
          <h2>Open a shop</h2>
          <form className="life-form" onSubmit={openShop}>
            <label>Shop name<input name="name" required maxLength={50} placeholder="Sunbeam Photo & Prints"/></label>
            <label>Summary<textarea name="summary" maxLength={160} placeholder="Portraits, postcards, and cozy commissions."/></label>
            <label className="check"><input name="upgradeStorefront" type="checkbox"/>Optional storefront upgrade (60 credits; basic stall is free)</label>
            <button className="cta" type="submit">Open shop</button>
          </form>
        </div>
      </div>}

      {tab === 'catalog' && <div className="panel">
        <h2>India-price simulated catalog</h2>
        <p>Seeded local checkout only — no real payment processor is connected and nothing is charged.</p>
        <div className="fields">
          <label>Simulated checkout outcome
            <select value={outcome} onChange={e => setOutcome(e.target.value as 'succeed' | 'cancel' | 'fail')}>
              <option value="succeed">Succeed (grant entitlement)</option>
              <option value="cancel">Cancel (no charge, no item)</option>
              <option value="fail">Fail (no charge, no item)</option>
            </select>
          </label>
        </div>
        <div className="life-grid">
          {snap.catalog.map(sku => <article className="life-card" key={sku.id}>
            <div className="life-meta">
              <span className="pill">₹{sku.priceInr}{sku.recurring ? '/mo' : ''}</span>
              {sku.includedTickets ? <span className="pill free">{sku.includedTickets} ticket{sku.includedTickets > 1 ? 's' : ''}</span> : null}
            </div>
            <h3>{sku.name}</h3>
            <p>{sku.summary}</p>
            <div className="tools">
              <button type="button" onClick={() => startRazorpayTest(sku.id)}>Razorpay Test ₹{sku.priceInr}</button>
              <button type="button" onClick={() => act({ action: 'checkout', skuId: sku.id, outcome, providerEventId: 'sim-' + crypto.randomUUID().slice(0, 10) }, `Simulated checkout (${outcome}): ${sku.name}`)}>Quick sim</button>
            </div>
          </article>)}
        </div>
        <h3 style={{ marginTop: 22 }}>Payment history ({snap.orders.length})</h3>
        <ul className="life-list">
          {!snap.orders.length && <li>No orders yet.</li>}
          {snap.orders.map(o => <li key={o.id}>
            <strong>{o.itemName}</strong> · ₹{o.amountInr} · <span className="pill">{o.status}</span> {o.provider && o.provider !== 'simulated' ? `· ${o.provider === 'razorpay_test_api' ? 'Razorpay Test API' : 'Razorpay Local Sandbox'}` : ''}
            {o.status === 'paid' && <button type="button" style={{ marginLeft: 8 }} onClick={() => act({ action: 'refundOrder', orderId: o.id }, 'Refund recorded — linked passes revoked')}>Refund</button>}
          </li>)}
        </ul>
      </div>}

      {tab === 'tickets' && <div className="life-grid">
        <div className="panel">
          <h2><Ticket size={18}/> Premium dates for two</h2>
          <p>One ticket admits two people. Declined, canceled, or expired invitations return the unused ticket to its recorded buyer.</p>
          <div className="life-form">
            <label>Recipient user ID<input value={inviteTo} onChange={e => setInviteTo(e.target.value)} placeholder="Paste partner invitation ID"/></label>
            <label>Premium venue<select value={inviteVenue} onChange={e => setInviteVenue(e.target.value as PremiumVenueId)}>
              {snap.premiumVenues.map(v => <option key={v.id} value={v.id}>{v.name} — {v.summary}</option>)}
            </select></label>
            <button className="cta" type="button" disabled={!availableTickets.length || !inviteTo.trim()} onClick={() => act({ action: 'sendPremiumInvite', to: inviteTo.trim(), venueId: inviteVenue }, 'Premium date invitation sent (ticket held)')}>Send ticketed invite</button>
          </div>
          <h3 style={{ marginTop: 18 }}>Your tickets ({snap.tickets.length})</h3>
          <ul className="life-list">
            {!snap.tickets.length && <li>No tickets yet. Buy City Pass (₹249) or a standalone ticket (₹99) in the catalog.</li>}
            {snap.tickets.map(t => <li key={t.id}><strong>{t.source === 'city_pass' ? 'City Pass ticket' : 'Standalone ticket'}</strong> · <span className="pill">{t.status}</span></li>)}
          </ul>
        </div>
        <div className="panel">
          <h2>Invitations ({snap.invites.length})</h2>
          <ul className="life-list">
            {!snap.invites.length && <li>No premium date invitations yet.</li>}
            {snap.invites.map(inv => <li key={inv.id}>
              <strong>{inv.venueId.replace('_', ' ')}</strong> · {inv.buyerName} → {inv.recipientName} · <span className="pill">{inv.status}</span>
              {inv.status === 'pending' && <span className="tools" style={{ marginTop: 6, display: 'inline-flex', gap: 6 }}>
                <button type="button" onClick={() => act({ action: 'respondPremiumInvite', inviteId: inv.id, decision: 'accept' }, 'Premium date accepted — both admitted!')}>Accept</button>
                <button type="button" onClick={() => act({ action: 'respondPremiumInvite', inviteId: inv.id, decision: 'decline' }, 'Invitation declined')}>Decline</button>
                <button type="button" onClick={() => act({ action: 'respondPremiumInvite', inviteId: inv.id, decision: 'cancel' }, 'Invitation canceled')}>Cancel</button>
              </span>}
            </li>)}
          </ul>
        </div>
      </div>}

      {tab === 'mod' && snap.isModerator && <div className="panel">
        <h2><ShieldCheck size={18}/> Creator submission review queue</h2>
        {!snap.pendingListings.length && <p>No pending creator submissions.</p>}
        <div className="life-grid">
          {snap.pendingListings.map(l => <article className="life-card" key={l.id}>
            <div className="life-meta"><span className="pill">{categoryTitles[l.category]}</span><span>{l.priceCredits} cr</span></div>
            <h3>{l.title}</h3>
            <p>{l.description} · By {l.creatorName}</p>
            <p><small>Rights: {l.rightsNote}</small></p>
            <div className="tools">
              <button type="button" onClick={() => act({ action: 'reviewListing', listingId: l.id, decision: 'approve', reason: 'Verified rights' }, 'Listing approved')}>Approve</button>
              <button type="button" onClick={() => act({ action: 'reviewListing', listingId: l.id, decision: 'decline', reason: 'Needs clearer rights note' }, 'Listing declined')}>Decline</button>
            </div>
          </article>)}
        </div>
      </div>}
    </>}
    {rzpOrder && (
      <RazorpayTestCheckout
        order={rzpOrder}
        onSuccess={(_unlocked, orderId) => {
          setRzpOrder(null)
          setStatus(`Razorpay test payment verified (${orderId}). Entitlement unlocked!`)
          void load()
        }}
        onClose={() => setRzpOrder(null)}
        onError={msg => setStatus(msg)}
      />
    )}
  </section>
}
