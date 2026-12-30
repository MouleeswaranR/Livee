import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Briefcase, Check, Home, Lock, Sparkles } from 'lucide-react'
import {
  computeActivityOutput, expansionProfessions, getStarterProfession, showroomCategories, starterProfessions,
  type ProfessionMode, type PublicShowroom, type ShowroomCategory, type ShowroomConfig, type ShowroomItem, type StarterProfessionId
} from '../shared/life'
import { roomOptions, type Room } from '../shared/city'
import { readRoom, webGL } from './draft'
import { lifeRpc } from './session'
import './life.css'

const Apartment = lazy(() => import('./Apartment'))

type SelfLife = {
  home: { city: string; buildingId: string; unit: number; address: string } | null
  hall: Room | null
  professionMode: ProfessionMode
  professionId: StarterProfessionId | null
  employer: string
  showEmployer: boolean
  showOccupation: boolean
  belongings: { id: string; kind: StarterProfessionId; title: string; detail: string; createdAt: number }[]
  milestones: string[]
  coins: number
  showroom: ShowroomConfig
  suggestions: StarterProfessionId[]
}

export function HomeView() {
  const [data, setData] = useState<SelfLife | null>(null)
  const [hall, setHall] = useState<Room>(readRoom)
  const [walk, setWalk] = useState(false)
  const [render] = useState(webGL)
  const [choices, setChoices] = useState<[number, number, number]>([0, 0, 0])
  const [employer, setEmployer] = useState('')
  const [showEmployer, setShowEmployer] = useState(false)
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try {
      const s = await lifeRpc<SelfLife>({ action: 'self' })
      setData(s)
      if (s.hall) setHall(s.hall)
      setEmployer(s.employer || '')
      setShowEmployer(!!s.showEmployer)
    } catch {
      setStatus('Sign in to enter your private apartment.')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function claim(buildingId: 'terrace' | 'meadow') {
    try {
      await lifeRpc({ action: 'claimHome', buildingId })
      await load()
      setStatus('Free starter home assigned.')
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Could not claim home.')
    }
  }

  async function saveHall(next: Room) {
    setHall(next)
    localStorage.setItem('datee.room.v1', JSON.stringify(next))
    try {
      await lifeRpc({ action: 'saveHome', hall: next })
      setStatus('Hall decorations saved to your unit.')
    } catch { setStatus('Saved locally; reconnect to sync.') }
  }

  async function setProfession(mode: ProfessionMode, professionId: StarterProfessionId | null) {
    try {
      const updated = await lifeRpc<SelfLife>({ action: 'setProfession', mode, professionId, employer, showEmployer })
      setData(updated)
      setChoices([0, 0, 0])
      setStatus(professionId ? `Active career updated. All ${updated.belongings.length} belongings and milestones preserved.` : 'Switched to the career-free path. All belongings preserved.')
    } catch { setStatus('Could not update profession.') }
  }

  async function runActivity() {
    if (!data?.professionId) return
    try {
      const res = await lifeRpc<{ item?: { title: string }; rewarded?: number; duplicate?: boolean }>({
        action: 'doActivity',
        professionId: data.professionId,
        choices,
        idempotencyKey: `${data.professionId}-${choices.join('-')}-${Date.now()}`
      })
      await load()
      setStatus(res.duplicate ? 'Already logged.' : `Saved "${res.item?.title}" to your belongings${res.rewarded ? ` (+${res.rewarded} coins)` : ''}.`)
    } catch { setStatus('Could not complete activity.') }
  }

  if (!data) return <section className="life-wrap"><div className="panel"><p role="status">{status || 'Opening your home…'}</p><a className="textLink" href="#city">Go to Sunbeam City</a></div></section>
  const activeProf = data.professionId ? getStarterProfession(data.professionId) : null

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta">
        <a className="textLink" href="#city"><ArrowLeft size={15}/>Building lobby &amp; city</a>
        <span className="pill free">Equal free starter home</span>
        <span className="pill">{data.coins} coins</span>
      </div>
      <h1><Home size={24} style={{ verticalAlign: '-4px', marginRight: 8 }}/>My apartment</h1>
      {!data.home ? <>
        <p>Claim your equally sized 4-room starter home (hall, bedroom, kitchen, and restroom) inside Sunbeam City.</p>
        <div className="tools">
          <button className="cta" type="button" onClick={() => claim('terrace')}>Claim in Sunset Terrace</button>
          <button className="cta secondary" type="button" onClick={() => claim('meadow')}>Claim in Meadow Court</button>
        </div>
      </> : <>
        <p>Address: <strong>{data.home.address}</strong> · All four rooms (hall, bedroom, kitchen, restroom) share this single unit address and private owner-only permissions.</p>
        <div className="life-room-frame" data-unit={data.home.address}>
          {render ? <Suspense fallback={<p style={{ padding: 18 }}>Opening your apartment…</p>}>
            <Apartment room={hall} active={walk} address={data.home.address} onExit={() => { location.hash = '#city' }}/>
          </Suspense> : <div className="plain" style={{ padding: 20 }}>
            <h2>{data.home.address}</h2>
            <p>Four connected rooms: Hall · Bedroom · Kitchen · Restroom (low-data mode).</p>
          </div>}
        </div>
        <div className="tools" style={{ marginTop: 12 }}>
          {render && <button className="cta" type="button" onClick={() => setWalk(w => !w)}>{walk ? 'Finish walking' : 'Walk inside 4 rooms'}</button>}
          <a className="cta secondary" href="#showrooms"><Sparkles size={16}/>Edit opt-in showroom</a>
        </div>
        <details style={{ marginTop: 14 }}>
          <summary>Decorate hall (preserves saved guest design)</summary>
          <div className="fields" style={{ marginTop: 10 }}>
            {Object.entries(roomOptions).map(([key, opts]) => <label key={key}>{key}
              <select value={hall[key as keyof Room]} onChange={e => saveHall({ ...hall, [key]: Number(e.target.value) })}>
                {opts.map((name, i) => <option key={name} value={i}>{name}</option>)}
              </select>
            </label>)}
          </div>
        </details>
      </>}
      <p role="status">{status}</p>
    </div>

    <div className="panel">
      <div className="kicker"><Briefcase size={18}/>Career &amp; lifestyle</div>
      <h2>Starter professions</h2>
      <p>Represent your real profession, try a dream career, choose from three suggestions, or skip completely. Switching careers keeps every belonging and milestone.</p>
      <div className="life-meta">
        <span className="pill">Current: {activeProf ? `${activeProf.name} (${data.professionMode})` : 'Career-free path'}</span>
        <span>Occupation sharing: {data.showOccupation ? 'On' : 'Off (edit in My profile)'}</span>
      </div>
      <div className="life-form" style={{ marginTop: 12 }}>
        <label>Optional private employer (hidden unless both occupation and employer toggles are on)
          <input maxLength={80} value={employer} onChange={e => setEmployer(e.target.value)} placeholder="Optional"/>
        </label>
        <label className="check"><input type="checkbox" checked={showEmployer} onChange={e => setShowEmployer(e.target.checked)}/>Share employer in my showroom (off by default)</label>
      </div>
      <h3 style={{ marginTop: 16 }}>3 suggestions tailored to your interests</h3>
      <div className="tools">
        {data.suggestions.map(id => {
          const p = getStarterProfession(id)!
          return <button key={id} type="button" onClick={() => setProfession('suggested', id)}>{p.name}</button>
        })}
        <button type="button" className="cta secondary" onClick={() => setProfession('skip', null)}>Skip (career-free)</button>
      </div>
      <div className="life-grid" style={{ marginTop: 14 }}>
        {starterProfessions.map(p => <article className="life-card" key={p.id}>
          <div className="life-meta"><span className="pill free">{p.roomTheme}</span>{data.professionId === p.id && <span className="pill"><Check size={12}/>Active</span>}</div>
          <h3>{p.name}</h3>
          <p>Activity: {p.activity.title}</p>
          <div className="tools">
            <button type="button" onClick={() => setProfession('real', p.id)}>Real</button>
            <button type="button" onClick={() => setProfession('dream', p.id)}>Dream</button>
          </div>
        </article>)}
      </div>
      <details style={{ marginTop: 14 }}>
        <summary>Expansion professions (shared schema, unlocking in Iteration 11)</summary>
        <div className="life-meta" style={{ marginTop: 8 }}>
          {expansionProfessions.map(p => <span className="pill locked" key={p.id}>{p.name}</span>)}
        </div>
      </details>
    </div>

    {activeProf && <div className="panel">
      <h2>{activeProf.activity.title}</h2>
      <p>{activeProf.activity.prompt}</p>
      <div className="fields">
        {activeProf.activity.slots.map((opts, i) => <label key={i}>Choice {i + 1}
          <select value={choices[i]} onChange={e => setChoices(prev => prev.map((v, idx) => idx === i ? Number(e.target.value) : v) as [number, number, number])}>
            {opts.map((label, j) => <option key={label} value={j}>{label}</option>)}
          </select>
        </label>)}
      </div>
      <button className="cta" type="button" style={{ marginTop: 12 }} onClick={runActivity}>Complete activity <ArrowRight size={16}/></button>
    </div>}

    <div className="panel">
      <h2>Preserved belongings &amp; milestones</h2>
      <p>Switching professions never deletes items or milestones.</p>
      <div className="life-grid">
        <div>
          <h3>Belongings ({data.belongings.length})</h3>
          <ul className="life-list">
            {!data.belongings.length && <li>Complete a profession activity to craft your first keepsake.</li>}
            {data.belongings.map(b => <li key={b.id}><strong>{b.title}</strong> ({b.kind}) — {b.detail}</li>)}
          </ul>
        </div>
        <div>
          <h3>Milestones ({data.milestones.length})</h3>
          <div className="life-meta">
            {!data.milestones.length && <span>None yet.</span>}
            {data.milestones.map(m => <span className="pill free" key={m}>{m}</span>)}
          </div>
        </div>
      </div>
    </div>
  </section>
}

export function ShowroomsView() {
  const [mine, setMine] = useState<ShowroomConfig>({ enabled: false, experienceEnabled: false, inviteText: '', items: [] })
  const [others, setOthers] = useState<PublicShowroom[]>([])
  const [status, setStatus] = useState('')
  const [draftCat, setDraftCat] = useState<ShowroomCategory>('books')
  const [draftTitle, setDraftTitle] = useState('')
  const [draftNote, setDraftNote] = useState('')

  const load = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([
        lifeRpc<SelfLife>({ action: 'self' }),
        lifeRpc<{ items: PublicShowroom[] }>({ action: 'listShowrooms' })
      ])
      setMine(s.showroom)
      setOthers(l.items)
    } catch { setStatus('Sign in to browse or manage showrooms.') }
  }, [])

  useEffect(() => { void load() }, [load])

  function addItem(e: FormEvent) {
    e.preventDefault()
    if (!draftTitle.trim()) return
    const next: ShowroomItem = { id: 'it-' + Date.now(), category: draftCat, title: draftTitle.trim(), note: draftNote.trim() }
    setMine(prev => ({ ...prev, items: [...prev.items, next] }))
    setDraftTitle(''); setDraftNote('')
  }

  async function save() {
    try {
      const res = await lifeRpc<{ showroom: ShowroomConfig }>({ action: 'saveShowroom', ...mine })
      setMine(res.showroom)
      setStatus(res.showroom.enabled ? 'Showroom published. Your private 4-room home stays locked.' : 'Showroom hidden.')
    } catch { setStatus('Could not save showroom.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="kicker"><Sparkles size={18}/>Visitable showrooms</div>
      <h1>My public showroom</h1>
      <p>Share selected books, artwork, hobbies, achievements, or objects. Visitors can never enter your private residence or see your unit address.</p>
      <div className="toggles">
        <label className="check"><input type="checkbox" checked={mine.enabled} onChange={e => setMine({ ...mine, enabled: e.target.checked })}/>Allow residents to visit my showroom (off by default)</label>
        <label className="check"><input type="checkbox" checked={mine.experienceEnabled} onChange={e => setMine({ ...mine, experienceEnabled: e.target.checked })}/>Offer “Experience my life” mini-activity</label>
      </div>
      <div className="life-form" style={{ marginTop: 10 }}>
        <label>Short welcome note<input maxLength={180} value={mine.inviteText} onChange={e => setMine({ ...mine, inviteText: e.target.value })} placeholder="Come try a quick blueprint sketch!"/></label>
      </div>
      <form className="life-form" style={{ marginTop: 12 }} onSubmit={addItem}>
        <div className="fields">
          <label>Category<select value={draftCat} onChange={e => setDraftCat(e.target.value as ShowroomCategory)}>
            {showroomCategories.map(c => <option key={c} value={c}>{c}</option>)}
          </select></label>
          <label>Title<input maxLength={60} value={draftTitle} onChange={e => setDraftTitle(e.target.value)} placeholder="Sketchbook vol. 2"/></label>
          <label>Note<input maxLength={160} value={draftNote} onChange={e => setDraftNote(e.target.value)} placeholder="Rooftop studies from sunset"/></label>
        </div>
        <div className="tools">
          <button type="submit">Add item</button>
          <button type="button" className="cta" onClick={save}>Save showroom</button>
        </div>
      </form>
      <ul className="life-list" style={{ marginTop: 12 }}>
        {!mine.items.length && <li>No showroom items added yet.</li>}
        {mine.items.map(it => <li key={it.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
          <span><span className="pill">{it.category}</span> <strong>{it.title}</strong> {it.note && `— ${it.note}`}</span>
          <button type="button" onClick={() => setMine(prev => ({ ...prev, items: prev.items.filter(x => x.id !== it.id) }))}>Remove</button>
        </li>)}
      </ul>
      <p role="status">{status}</p>
    </div>

    <div className="panel">
      <h2>Visit open showrooms</h2>
      <div className="life-grid">
        {!others.length && <p>No residents have opened their showroom yet.</p>}
        {others.map(s => <article className="life-card" key={s.id}>
          <div className="life-meta"><span className="pill"><Lock size={12}/>Private home sealed</span>{s.profession && <span className="pill free">{s.profession.name}</span>}</div>
          <h3>{s.name}</h3>
          <p>{s.inviteText || `${s.items.length} curated item(s) shared.`}</p>
          <a className="cta secondary" href={'#showroom/' + s.id}>Visit showroom <ArrowRight size={15}/></a>
        </article>)}
      </div>
    </div>
  </section>
}

export function ShowroomDetail({ id }: { id: string }) {
  const [room, setRoom] = useState<PublicShowroom | null>(null)
  const [error, setError] = useState('')
  const [tryChoices, setTryChoices] = useState<[number, number, number]>([0, 0, 0])
  const [previewOut, setPreviewOut] = useState('')

  useEffect(() => {
    let active = true
    lifeRpc<{ showroom: PublicShowroom }>({ action: 'viewShowroom', target: id })
      .then(res => { if (active) setRoom(res.showroom) })
      .catch(() => { if (active) setError('This showroom is private or unavailable.') })
    return () => { active = false }
  }, [id])

  if (error) return <section className="life-wrap"><div className="panel"><h1>Showroom unavailable</h1><p>{error}</p><a className="textLink" href="#showrooms">Back to showrooms</a></div></section>
  if (!room) return <section className="life-wrap"><div className="panel">Loading showroom…</div></section>
  const prof = room.experienceEnabled && room.profession ? getStarterProfession(room.profession.id) : null

  return <section className="life-wrap">
    <div className="showroom-hero">
      <div className="life-meta" style={{ color: '#ffecd6' }}><Lock size={14}/>Separate public showroom — private home and address stay hidden</div>
      <h1>{room.name}’s showroom</h1>
      {room.inviteText && <p>{room.inviteText}</p>}
      {room.profession && <p>{room.profession.name}{room.employer ? ` · ${room.employer}` : ''}</p>}
    </div>
    <div className="panel">
      <h2>Curated items</h2>
      <div className="life-grid">
        {!room.items.length && <p>No items displayed yet.</p>}
        {room.items.map(it => <article className="life-card" key={it.id}>
          <div className="life-meta"><span className="pill">{it.category}</span></div>
          <h3>{it.title}</h3>
          <p>{it.note}</p>
        </article>)}
      </div>
    </div>
    {prof && <div className="panel">
      <h2>Experience my life · {prof.activity.title}</h2>
      <p>{prof.activity.prompt}</p>
      <div className="fields">
        {prof.activity.slots.map((opts, i) => <label key={i}>Choice {i + 1}
          <select value={tryChoices[i]} onChange={e => setTryChoices(prev => prev.map((v, idx) => idx === i ? Number(e.target.value) : v) as [number, number, number])}>
            {opts.map((label, j) => <option key={label} value={j}>{label}</option>)}
          </select>
        </label>)}
      </div>
      <div className="tools" style={{ marginTop: 12 }}>
        <button className="cta" type="button" onClick={() => setPreviewOut(computeActivityOutput(prof.id, tryChoices).detail)}>Try it together</button>
        <a className="textLink" href="#showrooms">Back to showrooms</a>
      </div>
      {previewOut && <p role="status">Created preview: <strong>{previewOut}</strong></p>}
    </div>}
  </section>
}
