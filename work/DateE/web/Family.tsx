import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Heart, Lock, Sparkles, Users } from 'lucide-react'
import { familyPaths, nurseryThemes, parentingActivities, type FamilyPath, type NurseryConfig, type NurseryTheme, type ParentingActivity } from '../shared/family'
import { familyRpc, readAccount } from './session'
import './life.css'

type FamilyRow = {
  id: string; members: string[]; memberNames: Record<string, string>; approvals: Record<string, string>
  status: 'pending' | 'active' | 'declined' | 'separated'; path: FamilyPath; nursery: NurseryConfig
  children: { id: string; name: string; origin: string; stage: string; isSimulatedCharacter: true; hasDatingAccount: false }[]
  milestones: { id: string; title: string }[]; album: { id: string; caption: string; by: string }[]
  activities: { id: string; kind: string; note: string }[]
  attempts: { attemptId: string; requestedBy: string; status: string; outcome: string | null; childName: string }[]
  pregnancy: { virtualMonths: number; complete: boolean; attemptId: string; childName: string } | null
  clockScale: number
  adultAging: { enabled: boolean; virtualYearsAdded: number }
  copiedFrom: string | null
}

const pathLabel: Record<FamilyPath, string> = {
  child_free: 'Child-free play',
  adoption: 'Inclusive adoption',
  pregnancy: 'Optional simulated pregnancy (3%)'
}

export function FamilyView() {
  const [meId, setMeId] = useState('')
  const [items, setItems] = useState<FamilyRow[]>([])
  const [partnerId, setPartnerId] = useState('')
  const [path, setPath] = useState<FamilyPath>('child_free')
  const [status, setStatus] = useState('')
  const [adoptName, setAdoptName] = useState('Kavi')
  const [pregName, setPregName] = useState('Aria')
  const [caption, setCaption] = useState('')
  const [actKind, setActKind] = useState<ParentingActivity>('bedtime_story')

  const load = useCallback(async () => {
    try {
      const [me, res] = await Promise.all([readAccount(), familyRpc<{ items: FamilyRow[] }>({ action: 'self' })])
      setMeId(me.id); setItems(res.items)
    } catch { setStatus('Sign in to access private family storylines.') }
  }, [])
  useEffect(() => { void load() }, [load])

  async function create(e: FormEvent) {
    e.preventDefault()
    try {
      await familyRpc({ action: 'proposeFamily', partnerId: partnerId.trim() || undefined, path })
      setPartnerId(''); setStatus('Family agreement created.')
      await load()
    } catch { setStatus('Check partner ID and eligibility.') }
  }

  async function act(payload: Record<string, unknown>, msg: string) {
    try { await familyRpc(payload); setStatus(msg); await load() }
    catch (e) { setStatus((e as { message?: string })?.message || 'Action unavailable.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta"><span className="pill locked"><Lock size={12}/>Private storyline · zero dating accounts</span></div>
      <h1><Users size={24}/>Private family &amp; slow aging</h1>
      <p>Choose child-free play, inclusive adoption, or the separate simulated pregnancy option (3% chance only after a mutually agreed attempt). Ordinary kissing never triggers family events. Real dating age, birthdays, and anniversaries stay separate from optional visual aging.</p>
      <p role="status">{status}</p>
    </div>

    <form className="panel life-form" onSubmit={create}>
      <h2>Start a private family agreement</h2>
      <div className="fields">
        <label>Partner ID (leave blank for solo storyline)<input value={partnerId} onChange={e => setPartnerId(e.target.value)} placeholder="Optional partner ID"/></label>
        <label>Path<select value={path} onChange={e => setPath(e.target.value as FamilyPath)}>
          {familyPaths.map(p => <option key={p} value={p}>{pathLabel[p]}</option>)}
        </select></label>
      </div>
      <button className="cta" type="submit">Create family agreement</button>
    </form>

    {items.map(f => <article className="panel" key={f.id} data-family-status={f.status}>
      <div className="life-meta">
        <span className="pill">{f.status}</span>
        <span className="pill free">{pathLabel[f.path]}</span>
        <span className="pill">Clock: {f.clockScale}×</span>
        {f.copiedFrom && <span className="pill">Private separated copy</span>}
      </div>
      <h2>{Object.values(f.memberNames).join(' & ')}</h2>
      {f.status === 'pending' && f.approvals[meId] === 'pending' && <div className="tools">
        <button className="cta" type="button" onClick={() => act({ action: 'respondFamily', id: f.id, accept: true }, 'Family agreement approved.')}>Approve</button>
        <button type="button" onClick={() => act({ action: 'respondFamily', id: f.id, accept: false }, 'Declined.')}>Decline</button>
      </div>}

      {f.status === 'active' && <>
        <div className="fields" style={{ marginTop: 10 }}>
          <label>Family path<select value={f.path} onChange={e => act({ action: 'choosePath', id: f.id, path: e.target.value }, 'Path updated.')}>
            {familyPaths.map(p => <option key={p} value={p}>{pathLabel[p]}</option>)}
          </select></label>
          <label>Nursery theme<select value={f.nursery.theme} onChange={e => act({ action: 'decorateNursery', id: f.id, nursery: { ...f.nursery, theme: e.target.value as NurseryTheme } }, 'Nursery updated.')}>
            {nurseryThemes.map(t => <option key={t} value={t}>{t}</option>)}
          </select></label>
          <label>Accelerated family clock<select value={f.clockScale} onChange={e => act({ action: 'setClockScale', id: f.id, scale: Number(e.target.value) }, 'Clock scale updated.')}>
            <option value={1}>1× (10 virtual mo ≈ 90 real days)</option>
            <option value={100}>100× (QA)</option>
            <option value={10000}>10,000× (QA)</option>
          </select></label>
        </div>

        <label className="check" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={f.adultAging.enabled} onChange={e => act({ action: 'setAdultAging', id: f.id, enabled: e.target.checked }, 'Optional visual aging updated.')}/>
          Optional adult visual aging (~1 virtual yr / real yr; +{f.adultAging.virtualYearsAdded} yr visual; real dating age untouched)
        </label>

        {f.path === 'adoption' && <div className="tools" style={{ marginTop: 12 }}>
          <input aria-label="Child name" value={adoptName} onChange={e => setAdoptName(e.target.value)} maxLength={30}/>
          <button className="cta" type="button" onClick={() => act({ action: 'adopt', id: f.id, name: adoptName }, 'Adopted into your private storyline!')}>Welcome child (adoption)</button>
        </div>}

        {f.path === 'pregnancy' && <div className="life-card" style={{ marginTop: 12 }}>
          <h3><Heart size={15}/> Separate simulated pregnancy (3% chance)</h3>
          <div className="tools">
            <input aria-label="Planned baby name" value={pregName} onChange={e => setPregName(e.target.value)} maxLength={30}/>
            <button type="button" onClick={() => act({ action: 'proposeAttempt', id: f.id, childName: pregName }, 'Attempt requested.')}>Request agreed attempt</button>
          </div>
          {f.attempts.filter(a => a.status === 'pending' && a.requestedBy !== meId).map(a => <button key={a.attemptId} className="cta" type="button" onClick={() => act({ action: 'confirmAttempt', id: f.id, attemptId: a.attemptId }, 'Attempt resolved once.')}>Confirm attempt for {a.childName}</button>)}
          {f.pregnancy && <p>Progress: <strong>{f.pregnancy.virtualMonths} / 10 virtual months</strong> {f.pregnancy.complete && <button className="cta" type="button" onClick={() => act({ action: 'completePregnancy', id: f.id, attemptId: f.pregnancy!.attemptId }, 'Baby welcomed!')}>Complete timeline</button>}</p>}
        </div>}

        <div className="life-grid" style={{ marginTop: 14 }}>
          <div className="life-card">
            <h3>Simulated family members ({f.children.length})</h3>
            <ul className="life-list">{!f.children.length && <li>None yet (child-free play is fully supported).</li>}
              {f.children.map(c => <li key={c.id}><strong>{c.name}</strong> ({c.origin} · {c.stage}) — Private fictional character, no dating account.</li>)}
            </ul>
          </div>
          <div className="life-card">
            <h3><Sparkles size={15}/> Album &amp; parenting</h3>
            <div className="tools">
              <input aria-label="Album caption" value={caption} onChange={e => setCaption(e.target.value)} placeholder="First story night"/>
              <button type="button" onClick={() => { void act({ action: 'addAlbumEntry', id: f.id, caption }, 'Saved to family album.'); setCaption('') }}>Add photo note</button>
            </div>
            <div className="tools">
              <select aria-label="Parenting activity" value={actKind} onChange={e => setActKind(e.target.value as ParentingActivity)}>
                {parentingActivities.map(k => <option key={k} value={k}>{k.replace('_', ' ')}</option>)}
              </select>
              <button type="button" onClick={() => act({ action: 'parentingActivity', id: f.id, kind: actKind, note: 'Shared family moment' }, 'Logged parenting activity.')}>Log activity</button>
            </div>
            <ul className="life-list">{f.album.slice(0, 4).map(a => <li key={a.id}>{a.caption} · {a.by}</li>)}</ul>
          </div>
        </div>

        <div className="tools" style={{ marginTop: 14 }}>
          <button className="cta secondary" type="button" onClick={() => act({ action: 'withdraw', id: f.id }, 'Separated into independent private storylines.')}>Withdraw &amp; separate storyline</button>
        </div>
      </>}
    </article>)}
  </section>
}
