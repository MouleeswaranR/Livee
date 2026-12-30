import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, Heart, Lock, ShieldAlert, Sparkles, X } from 'lucide-react'
import {
  ceremonyThemes, ceremonyVenues, gestureKinds, gestureTitles, labelTitles, relationshipLabels, visibilityScopes,
  type AssetKind, type AssetResolution, type Ceremony, type GestureKind, type RelationshipLabel,
  type SharedAsset, type VisibilityScope
} from '../shared/relationship'
import { readAccount, relRpc } from './session'
import './life.css'

type Gesture = { id: string; from: string; to: string; kind: GestureKind; status: string; note?: string }
type Agreement = {
  id: string
  proposer: string
  members: string[]
  affectedIds: string[]
  memberNames: Record<string, string>
  approvals: Record<string, string>
  labels: RelationshipLabel[]
  customLabel: string
  visibility: VisibilityScope
  status: 'pending' | 'active' | 'declined' | 'ended'
  ceremony: Ceremony
  sharedKeyActive: boolean
  memoryAccessRevoked: boolean
  photoAccessRevoked: boolean
  assets: SharedAsset[]
  gestures: Gesture[]
  settlementStatus: 'none' | 'pending' | 'proposed' | 'settled'
  settlementProposal: { by: string; acceptedBy: string[] } | null
  resolution: AssetResolution[] | null
}

const assetLabels: Record<AssetKind, string> = {
  individual_purchase: 'Individual purchase',
  gift: 'Gift',
  date_ticket: 'Unused date ticket',
  joint_property: 'Joint property',
  joint_business: 'Joint business',
  free_shared_design: 'Free shared design',
  pet: 'Pet',
  family_storyline: 'Family storyline'
}

export function RelationshipsView() {
  const [meId, setMeId] = useState('')
  const [items, setItems] = useState<Agreement[]>([])
  const [status, setStatus] = useState('')
  const [partner, setPartner] = useState('')
  const [affected, setAffected] = useState('')
  const [labels, setLabels] = useState<RelationshipLabel[]>(['serious_dating'])
  const [customLabel, setCustomLabel] = useState('')
  const [visibility, setVisibility] = useState<VisibilityScope>('private')
  const [assetKind, setAssetKind] = useState<AssetKind>('individual_purchase')
  const [assetTitle, setAssetTitle] = useState('')
  const [sharePct, setSharePct] = useState(50)

  const load = useCallback(async () => {
    try {
      const [me, list] = await Promise.all([
        readAccount(),
        relRpc<{ items: Agreement[] }>({ action: 'self' })
      ])
      setMeId(me.id)
      setItems(list.items)
    } catch { setStatus('Sign in to manage relationships and consent.') }
  }, [])

  useEffect(() => { void load() }, [load])

  function toggleLabel(l: RelationshipLabel) {
    setLabels(prev => prev.includes(l) ? prev.filter(x => x !== l) : [...prev, l])
  }

  async function propose(e: FormEvent) {
    e.preventDefault()
    if (!labels.length) { setStatus('Select at least one relationship label.'); return }
    try {
      const existingAffected = affected.split(',').map(s => s.trim()).filter(Boolean)
      await relRpc({ action: 'propose', target: partner.trim(), existingAffected, labels, customLabel, visibility })
      setPartner(''); setAffected(''); setCustomLabel('')
      setStatus('Proposal sent. It activates only once everyone affected agrees.')
      await load()
    } catch { setStatus('Check the partner ID (must be eligible and unblocked).') }
  }

  async function act(payload: Record<string, unknown>, msg: string) {
    try {
      await relRpc(payload)
      setStatus(msg)
      await load()
    } catch (e) { setStatus((e as { message?: string })?.message || 'Action unavailable.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta">
        <a className="textLink" href="#account"><ArrowLeft size={15}/>My profile</a>
        <span className="pill free">Basic ceremony &amp; wedding: Free</span>
      </div>
      <h1><Heart size={24} style={{ verticalAlign: '-4px', marginRight: 8 }}/>Relationships &amp; consent</h1>
      <p>Keep labels, intentions, membership, and visibility separate so several can apply together. Every affection gesture needs fresh agreement, and kissing never triggers family events. Anyone can leave immediately.</p>
      <p role="status">{status}</p>
    </div>

    <form className="panel life-form" onSubmit={propose}>
      <h2>Send a proposal</h2>
      <label>Partner invitation ID<input required value={partner} onChange={e => setPartner(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label>
      <label>Additional affected partner IDs for consensual non-monogamy (optional, comma-separated)
        <input value={affected} onChange={e => setAffected(e.target.value)} placeholder="Optional existing partner ID"/></label>
      <fieldset>
        <legend>Labels (select any combination)</legend>
        <div className="toggles">
          {relationshipLabels.map(l => <label className="check" key={l}>
            <input type="checkbox" checked={labels.includes(l)} onChange={() => toggleLabel(l)}/>{labelTitles[l]}
          </label>)}
        </div>
      </fieldset>
      <div className="fields">
        <label>Custom label (optional)<input maxLength={40} value={customLabel} onChange={e => setCustomLabel(e.target.value)} placeholder="e.g. Stargazing partners"/></label>
        <label>Visibility<select value={visibility} onChange={e => setVisibility(e.target.value as VisibilityScope)}>
          {visibilityScopes.map(v => <option key={v} value={v}>{v}</option>)}
        </select></label>
      </div>
      <button className="cta" type="submit">Send proposal</button>
    </form>

    {items.map(ag => {
      const myApproval = ag.approvals[meId]
      const isMember = ag.members.includes(meId)
      const otherId = ag.members.find(id => id !== meId) || meId
      return <article className="panel" key={ag.id} data-agreement-status={ag.status}>
        <div className="life-meta">
          <span className="pill">{ag.status}</span>
          <span className="pill">{ag.visibility}</span>
          {ag.sharedKeyActive ? <span className="pill free">Shared keys active</span> : <span className="pill locked"><Lock size={12}/>Keys revoked</span>}
          {ag.memoryAccessRevoked && <span className="pill locked"><ShieldAlert size={12}/>Photos &amp; memories revoked</span>}
        </div>
        <h2>{ag.affectedIds.map(id => ag.memberNames[id] || id.slice(-6)).join(' & ')}</h2>
        <div className="life-meta">
          {ag.labels.map(l => <span className="pill free" key={l}>{labelTitles[l]}</span>)}
          {ag.customLabel && <span className="pill">{ag.customLabel}</span>}
        </div>

        {ag.status === 'pending' && myApproval === 'pending' && <div className="tools" style={{ marginTop: 12 }}>
          <button className="cta" type="button" onClick={() => act({ action: 'respondProposal', id: ag.id, decision: 'approve' }, 'Approval recorded.')}><Check size={16}/>Approve proposal</button>
          <button className="cta secondary" type="button" onClick={() => act({ action: 'respondProposal', id: ag.id, decision: 'decline' }, 'Proposal declined.')}><X size={16}/>Decline</button>
        </div>}

        {ag.status === 'active' && isMember && <>
          <div className="fields" style={{ marginTop: 12 }}>
            <label>Visibility<select value={ag.visibility} onChange={e => act({ action: 'updateVisibility', id: ag.id, visibility: e.target.value }, 'Visibility updated.')}>
              {visibilityScopes.map(v => <option key={v} value={v}>{v}</option>)}
            </select></label>
            <label>Free ceremony venue<select value={ag.ceremony.venue} onChange={e => act({ action: 'ceremony', id: ag.id, ceremony: { ...ag.ceremony, venue: e.target.value } }, 'Free ceremony updated.')}>
              {ceremonyVenues.map(v => <option key={v} value={v}>{v}</option>)}
            </select></label>
            <label>Ceremony theme<select value={ag.ceremony.theme} onChange={e => act({ action: 'ceremony', id: ag.id, ceremony: { ...ag.ceremony, theme: e.target.value } }, 'Free ceremony updated.')}>
              {ceremonyThemes.map(t => <option key={t} value={t}>{t}</option>)}
            </select></label>
          </div>

          <h3 style={{ marginTop: 14 }}><Sparkles size={16} style={{ verticalAlign: '-2px', marginRight: 5 }}/>Per-interaction affection consent</h3>
          <div className="tools">
            {gestureKinds.map(kind => <button key={kind} type="button" onClick={() => act({ action: 'requestGesture', id: ag.id, to: otherId, kind }, `Requested: ${gestureTitles[kind]}`)}>
              {gestureTitles[kind]}
            </button>)}
          </div>
          {!!ag.gestures.length && <ul className="life-list" style={{ marginTop: 10 }}>
            {ag.gestures.slice(0, 6).map(g => <li key={g.id}>
              <strong>{gestureTitles[g.kind]}</strong> — {g.status} {g.status === 'accepted' && g.kind === 'kiss_hearts' ? '♥♥♥' : ''}
              {g.note && <small> ({g.note})</small>}
              {g.status === 'pending' && g.to === meId && <>
                {' '}<button type="button" onClick={() => act({ action: 'respondGesture', id: ag.id, gestureId: g.id, decision: 'accept' }, 'Gesture accepted.')}>Accept</button>
                {' '}<button type="button" onClick={() => act({ action: 'respondGesture', id: ag.id, gestureId: g.id, decision: 'decline' }, 'Gesture declined.')}>Decline</button>
              </>}
              {g.status === 'pending' && (g.from === meId || g.to === meId) && <>
                {' '}<button type="button" onClick={() => act({ action: 'respondGesture', id: ag.id, gestureId: g.id, decision: 'revoke' }, 'Gesture revoked.')}>Revoke</button>
              </>}
            </li>)}
          </ul>}

          <h3 style={{ marginTop: 14 }}>Recorded ownership ledger</h3>
          <div className="life-form">
            <div className="fields">
              <label>Asset type<select value={assetKind} onChange={e => setAssetKind(e.target.value as AssetKind)}>
                {(Object.keys(assetLabels) as AssetKind[]).map(k => <option key={k} value={k}>{assetLabels[k]}</option>)}
              </select></label>
              <label>Item name<input maxLength={60} value={assetTitle} onChange={e => setAssetTitle(e.target.value)} placeholder="Balcony lantern"/></label>
              {(assetKind === 'joint_property' || assetKind === 'joint_business') && <label>Your share (%)
                <input type="number" min={0} max={100} value={sharePct} onChange={e => setSharePct(Number(e.target.value))}/></label>}
            </div>
            <button type="button" onClick={() => {
              const shares = assetKind === 'joint_property' || assetKind === 'joint_business'
                ? { [meId]: sharePct, [otherId]: 100 - sharePct } : undefined
              void act({ action: 'addAsset', id: ag.id, kind: assetKind, title: assetTitle, recordedBuyerId: meId, recipientId: otherId, shares }, 'Ownership record saved.')
              setAssetTitle('')
            }}>Record item</button>
          </div>
          <ul className="life-list" style={{ marginTop: 8 }}>
            {!ag.assets.length && <li>No items recorded yet.</li>}
            {ag.assets.map(a => <li key={a.id}><span className="pill">{assetLabels[a.kind]}</span> <strong>{a.title}</strong></li>)}
          </ul>

          <div className="tools" style={{ marginTop: 14 }}>
            <button className="cta secondary" type="button" onClick={() => act({ action: 'leave', id: ag.id }, 'Left agreement. Shared keys, pending gestures, and memory/photo access closed immediately.')}>
              Leave &amp; revoke access immediately
            </button>
          </div>
        </>}

        {ag.status === 'ended' && isMember && <div style={{ marginTop: 12 }}>
          <p><strong>Separation settlement:</strong> {ag.settlementStatus}. Shared keys and photo/memory permissions ended immediately when leaving.</p>
          {ag.settlementStatus !== 'settled' && <div className="tools">
            <button className="cta" type="button" onClick={() => act({ action: 'settleDefault', id: ag.id }, 'Applied recorded buyer, recipient, share, and copy rules.')}>
              Apply default ownership rules
            </button>
          </div>}
          {ag.resolution && !!ag.resolution.length && <ul className="life-list" style={{ marginTop: 10 }}>
            {ag.resolution.map(r => <li key={r.assetId}>
              <strong>{r.title}</strong> ({r.rule}): {r.ownerId ? (ag.memberNames[r.ownerId] || r.ownerId.slice(-6)) :
                r.shares ? Object.entries(r.shares).map(([id, pct]) => `${ag.memberNames[id] || id.slice(-6)} ${pct}%`).join(', ') :
                r.separateStorylines ? 'Separate private storylines for both' : 'Separate copy for each partner'}
            </li>)}
          </ul>}
        </div>}
      </article>
    })}
  </section>
}
