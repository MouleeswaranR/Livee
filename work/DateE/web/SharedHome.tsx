import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Home, Lightbulb, Lock, Mail, PawPrint, Sparkles, Sun, Users } from 'lucide-react'
import { starterProfessions, type StarterProfessionId } from '../shared/life'
import {
  furnitureKinds, generateDreamBlueprint, homeTemplates, lightingModes, lightingTitles,
  mailKinds, mailTitles, petAccessories, petHouses, petSpecies, petTricks, sundayTopics, templateTitles,
  type FurnitureKind, type HomeTemplate, type LightingMode, type MailKind, type PetSpecies,
  type PlacedFurniture, type SundayAnswers, type SundayPrompt
} from '../shared/shared_home'
import { home8Rpc, readAccount, relRpc } from './session'
import './life.css'

type SharedHomeDoc = {
  id: string
  agreementId: string
  members: string[]
  memberNames: Record<string, string>
  status: 'active' | 'revoked'
  combinedProfessions: StarterProfessionId[]
  templates: HomeTemplate[]
  lighting: LightingMode
  furniture: PlacedFurniture[]
  savedLayouts: { id: string; name: string; lighting: LightingMode }[]
  privateRoom: { label: string; note: string } | null
  cookedDishes: { id: string; by: string; dish: string }[]
  guests: string[]
  sunday: {
    myAnswers: SundayAnswers
    partnerSubmitted: boolean
    myRevealed: boolean
    bothRevealed: boolean
    prompts: SundayPrompt[]
  } | null
}

type PetRow = {
  id: string; name: string; species: PetSpecies; owners: string[]; pendingCoOwner: string | null
  pendingForMe: boolean; tricks: string[]; walks: number; accessory: string; house: string
  birthday: string; competitions: { id: string; ribbon: string }[]; greeting: string; copiedFrom: string | null
}

type MailRow = { id: string; fromName?: string; toName?: string; kind: MailKind; title: string; body: string; giftTag?: string; deliverAt: number; delivered?: boolean }

const lightBg: Record<LightingMode, string> = {
  warm_evening: 'linear-gradient(135deg,#fff0d6,#f5cfa8)',
  soft_day: 'linear-gradient(135deg,#fffaf3,#e6f3f2)',
  lantern_party: 'linear-gradient(135deg,#4f2544,#9a4559)',
  starlight_dim: 'linear-gradient(135deg,#2c2a4a,#4d4870)'
}

export function SharedHomeView() {
  const [meId, setMeId] = useState('')
  const [homes, setHomes] = useState<SharedHomeDoc[]>([])
  const [agreements, setAgreements] = useState<{ id: string; status: string; memberNames: Record<string, string> }[]>([])
  const [selAg, setSelAg] = useState('')
  const [pickedProfs, setPickedProfs] = useState<StarterProfessionId[]>(['engineer', 'chef'])
  const [status, setStatus] = useState('')
  const [furnKind, setFurnKind] = useState<FurnitureKind>('lamp')
  const [layoutName, setLayoutName] = useState('')
  const [dish, setDish] = useState('')
  const [guestId, setGuestId] = useState('')
  const [sundayDraft, setSundayDraft] = useState<SundayAnswers>({})

  const load = useCallback(async () => {
    try {
      const [me, h, r] = await Promise.all([
        readAccount(),
        home8Rpc<{ items: SharedHomeDoc[] }>({ action: 'listHomes' }),
        relRpc<{ items: { id: string; status: string; memberNames: Record<string, string> }[] }>({ action: 'self' })
      ])
      setMeId(me.id)
      setHomes(h.items)
      const active = r.items.filter(x => x.status === 'active')
      setAgreements(active)
      if (!selAg && active[0]) setSelAg(active[0].id)
    } catch { setStatus('Sign in to view or create shared homes.') }
  }, [selAg])

  useEffect(() => { void load() }, [load])

  async function create() {
    if (!selAg) { setStatus('Form an active relationship agreement first.'); return }
    try {
      await home8Rpc({ action: 'createHome', agreementId: selAg, combinedProfessions: pickedProfs, templates: ['garden'], lighting: 'warm_evening' })
      setStatus('Shared home opened. Both separate starter homes stay intact.')
      await load()
    } catch { setStatus('Could not create shared home.') }
  }

  async function act(payload: Record<string, unknown>, msg: string) {
    try { await home8Rpc(payload); setStatus(msg); await load() }
    catch { setStatus('Action unavailable or access denied.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta"><span className="pill free">Separate homes always kept</span><a className="textLink" href="#dream-home">Guest dream-home quiz</a></div>
      <h1><Home size={24}/>Shared homes</h1>
      <p>Combine selected profession rooms, decorate together, host approved guests, and enjoy Sunday Together while keeping your personal room and starter home private.</p>
      <p role="status">{status}</p>
    </div>

    {!!agreements.length && <div className="panel life-form">
      <h2>Open a shared home</h2>
      <label>Active agreement<select value={selAg} onChange={e => setSelAg(e.target.value)}>
        {agreements.map(a => <option key={a.id} value={a.id}>{Object.values(a.memberNames).join(' & ')}</option>)}
      </select></label>
      <div className="toggles">
        {starterProfessions.map(p => <label className="check" key={p.id}>
          <input type="checkbox" checked={pickedProfs.includes(p.id)} onChange={() => setPickedProfs(prev => prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev, p.id])}/>
          {p.name} ({p.roomTheme})
        </label>)}
      </div>
      <button className="cta" type="button" onClick={create}>Create shared home</button>
    </div>}

    {!homes.length && <div className="panel"><p>No shared homes yet.</p></div>}

    {homes.map(h => {
      const isMember = h.members.includes(meId)
      const darkLight = h.lighting === 'lantern_party' || h.lighting === 'starlight_dim'
      return <article className="panel" key={h.id} data-shared-status={h.status}>
        <div className="showroom-hero" style={{ background: lightBg[h.lighting], color: darkLight ? '#fff7ec' : '#3a2033' }}>
          <div className="life-meta" style={{ color: darkLight ? '#ffecd6' : '#5a263c' }}>
            <span className="pill">{h.status}</span>
            <span className="pill">{lightingTitles[h.lighting]}</span>
            {!isMember && <span className="pill locked"><Lock size={12}/>Guest view · private rooms sealed</span>}
          </div>
          <h2 style={{ color: 'inherit', margin: 0 }}>{Object.values(h.memberNames).join(' & ')}’s shared home</h2>
          <p style={{ color: 'inherit' }}>Combined rooms: {h.combinedProfessions.join(', ') || 'None yet'} · Spaces: {h.templates.map(t => templateTitles[t]).join(', ')}</p>
        </div>

        {isMember && h.status === 'active' && <>
          <div className="fields" style={{ marginTop: 14 }}>
            <label><Lightbulb size={14} style={{ verticalAlign: '-2px' }}/> Interactive lighting
              <select value={h.lighting} onChange={e => act({ action: 'updateHome', id: h.id, lighting: e.target.value }, 'Lighting updated.')}>
                {lightingModes.map(m => <option key={m} value={m}>{lightingTitles[m]}</option>)}
              </select>
            </label>
          </div>
          <div className="toggles" style={{ marginTop: 10 }}>
            {homeTemplates.map(t => <label className="check" key={t}>
              <input type="checkbox" checked={h.templates.includes(t)} onChange={() => {
                const next = h.templates.includes(t) ? h.templates.filter(x => x !== t) : [...h.templates, t]
                void act({ action: 'updateHome', id: h.id, templates: next }, 'Templates updated.')
              }}/>{templateTitles[t]}
            </label>)}
          </div>

          <div className="life-grid" style={{ marginTop: 14 }}>
            <div className="life-card">
              <h3>Furniture &amp; saved layouts</h3>
              <div className="tools">
                <select aria-label="Furniture piece" value={furnKind} onChange={e => setFurnKind(e.target.value as FurnitureKind)}>
                  {furnitureKinds.map(k => <option key={k} value={k}>{k}</option>)}
                </select>
                <button type="button" onClick={() => act({ action: 'updateHome', id: h.id, furniture: [...h.furniture, { id: 'f-' + Date.now(), kind: furnKind, room: 'hall', x: 0, z: 0 }] }, 'Placed furniture.')}>Place</button>
              </div>
              <div className="tools">
                <input aria-label="Layout name" value={layoutName} onChange={e => setLayoutName(e.target.value)} placeholder="Cozy rain layout"/>
                <button type="button" onClick={() => { void act({ action: 'saveLayout', id: h.id, name: layoutName }, 'Layout saved.'); setLayoutName('') }}>Save layout</button>
              </div>
              <p>{h.furniture.length} piece(s) · {h.savedLayouts.length} saved layout(s)</p>
            </div>

            <div className="life-card">
              <h3>Cooking &amp; parties</h3>
              <div className="tools">
                <input aria-label="Dish to cook" value={dish} onChange={e => setDish(e.target.value)} placeholder="Cardamom tea & pastries"/>
                <button type="button" onClick={() => { void act({ action: 'cook', id: h.id, dish }, 'Cooked together!'); setDish('') }}>Cook</button>
              </div>
              <ul className="life-list">{h.cookedDishes.slice(0, 4).map(d => <li key={d.id}>{d.dish} · {d.by}</li>)}</ul>
            </div>

            <div className="life-card">
              <h3><Users size={15}/> Approved guests</h3>
              <p>Guests can visit shared spaces only. Private rooms stay locked.</p>
              <div className="tools">
                <input aria-label="Guest invitation ID" value={guestId} onChange={e => setGuestId(e.target.value)} placeholder="Guest ID"/>
                <button type="button" onClick={() => { void act({ action: 'setGuests', id: h.id, guestId: guestId.trim(), allow: true }, 'Guest invited.'); setGuestId('') }}>Invite guest</button>
              </div>
              <p>{h.guests.length} invited guest(s)</p>
            </div>
          </div>

          {h.sunday && <div className="life-card" style={{ marginTop: 14 }}>
            <h3><Sun size={16}/> Sunday together</h3>
            <p>Both partners’ choices appear as conversation prompts once both click Reveal.</p>
            <div className="fields">
              {sundayTopics.map(t => <label key={t.id}>{t.label}
                <select value={sundayDraft[t.id] ?? h.sunday!.myAnswers[t.id] ?? 0} onChange={e => setSundayDraft(prev => ({ ...prev, [t.id]: Number(e.target.value) }))}>
                  {t.options.map((opt, idx) => <option key={opt} value={idx}>{opt}</option>)}
                </select>
              </label>)}
            </div>
            <div className="tools">
              <button type="button" onClick={() => act({ action: 'sundayAnswer', id: h.id, answers: sundayDraft, reveal: false }, 'Saved privately.')}>Save privately</button>
              <button className="cta" type="button" onClick={() => act({ action: 'sundayAnswer', id: h.id, answers: sundayDraft, reveal: true }, 'Marked ready to reveal!')}>Reveal together</button>
            </div>
            {h.sunday.bothRevealed && <ul className="life-list">
              {h.sunday.prompts.map(p => <li key={p.topicId}><strong>{p.label}:</strong> {p.prompt}</li>)}
            </ul>}
          </div>}
        </>}
      </article>
    })}
  </section>
}

export function PetsView() {
  const [pets, setPets] = useState<PetRow[]>([])
  const [name, setName] = useState('Biscuit')
  const [species, setSpecies] = useState<PetSpecies>('dog')
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try { setPets((await home8Rpc<{ items: PetRow[] }>({ action: 'listPets' })).items) }
    catch { setStatus('Sign in to visit the pet shelter.') }
  }, [])
  useEffect(() => { void load() }, [load])

  async function adopt(e: FormEvent) {
    e.preventDefault()
    try { await home8Rpc({ action: 'adoptPet', name, species }); setStatus(`Adopted ${name}!`); await load() }
    catch { setStatus('Could not adopt right now.') }
  }
  async function petAct(payload: Record<string, unknown>, msg: string) {
    try { await home8Rpc(payload); setStatus(msg); await load() }
    catch { setStatus('Could not update pet.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <h1><PawPrint size={24}/>Pet shelter</h1>
      <p>Adopt privately or co-adopt with a partner. Zero offline penalties — pets always greet you happily.</p>
      <form className="life-form" onSubmit={adopt}>
        <div className="fields">
          <label>Pet name<input required maxLength={30} value={name} onChange={e => setName(e.target.value)}/></label>
          <label>Species<select value={species} onChange={e => setSpecies(e.target.value as PetSpecies)}>
            {petSpecies.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
        </div>
        <button className="cta" type="submit">Adopt pet (free)</button>
      </form>
      <p role="status">{status}</p>
    </div>
    <div className="life-grid">
      {pets.map(p => <article className="life-card" key={p.id}>
        <div className="life-meta"><span className="pill free">{p.species}</span>{p.copiedFrom && <span className="pill">Private copy</span>}<span className="pill">{p.walks} walk(s)</span></div>
        <h3>{p.name}</h3>
        <p>{p.greeting}</p>
        <p>Tricks: {p.tricks.join(', ') || 'None yet'} · Accessory: {p.accessory} · House: {p.house}</p>
        {p.pendingForMe ? <div className="tools">
          <button className="cta" type="button" onClick={() => petAct({ action: 'respondPetAdoption', id: p.id, accept: true }, 'Co-adoption accepted!')}>Accept co-adoption</button>
          <button type="button" onClick={() => petAct({ action: 'respondPetAdoption', id: p.id, accept: false }, 'Declined co-adoption.')}>Decline</button>
        </div> : <div className="tools">
          <button type="button" onClick={() => petAct({ action: 'petAction', id: p.id, kind: 'walk' }, 'Went on a walk!')}>Walk</button>
          <button type="button" onClick={() => petAct({ action: 'petAction', id: p.id, kind: 'train', trick: petTricks[p.tricks.length % petTricks.length] }, 'Learned a trick!')}>Train trick</button>
          <button type="button" onClick={() => petAct({ action: 'petAction', id: p.id, kind: 'accessory', accessory: petAccessories[1] }, 'Equipped scarf!')}>Scarf</button>
          <button type="button" onClick={() => petAct({ action: 'petAction', id: p.id, kind: 'house', house: petHouses[1] }, 'Updated pet house!')}>Cottage</button>
          <button type="button" onClick={() => petAct({ action: 'petAction', id: p.id, kind: 'compete' }, 'Earned a friendly ribbon!')}>Friendly show</button>
        </div>}
      </article>)}
    </div>
  </section>
}

export function MailboxView() {
  const [inbox, setInbox] = useState<MailRow[]>([])
  const [sent, setSent] = useState<MailRow[]>([])
  const [to, setTo] = useState('')
  const [kind, setKind] = useState<MailKind>('letter')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await home8Rpc<{ inbox: MailRow[]; sent: MailRow[] }>({ action: 'inbox' })
      setInbox(res.inbox); setSent(res.sent)
    } catch { setStatus('Sign in to read or send messages.') }
  }, [])
  useEffect(() => { void load() }, [load])

  async function send(e: FormEvent) {
    e.preventDefault()
    try {
      await home8Rpc({ action: 'sendMail', to: to.trim(), kind, title, body })
      setTitle(''); setBody(''); setStatus('Sent!')
      await load()
    } catch { setStatus('Could not send message. Check recipient ID and permissions.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <h1><Mail size={24}/>Mailbox &amp; surprises</h1>
      <p>Leave letters, postcards, gifts, fridge notes, or scheduled birthday/anniversary surprises for an offline partner.</p>
      <form className="life-form" onSubmit={send}>
        <div className="fields">
          <label>Recipient ID<input required value={to} onChange={e => setTo(e.target.value)}/></label>
          <label>Type<select value={kind} onChange={e => setKind(e.target.value as MailKind)}>
            {mailKinds.map(k => <option key={k} value={k}>{mailTitles[k]}</option>)}
          </select></label>
        </div>
        <label>Title<input required maxLength={60} value={title} onChange={e => setTitle(e.target.value)} placeholder="Happy anniversary!"/></label>
        <label>Message<textarea maxLength={400} value={body} onChange={e => setBody(e.target.value)} placeholder="Left warm tea on the table."/></label>
        <button className="cta" type="submit">Send</button>
      </form>
      <p role="status">{status}</p>
    </div>
    <div className="life-grid">
      <div className="panel"><h2>Inbox ({inbox.length})</h2>
        <ul className="life-list">{!inbox.length && <li>No delivered messages yet.</li>}
          {inbox.map(m => <li key={m.id}><span className="pill">{mailTitles[m.kind]}</span> <strong>{m.title}</strong> · {m.fromName}<br/>{m.body}</li>)}
        </ul>
      </div>
      <div className="panel"><h2>Sent ({sent.length})</h2>
        <ul className="life-list">{!sent.length && <li>Nothing sent yet.</li>}
          {sent.map(m => <li key={m.id}><span className="pill">{m.delivered ? 'Delivered' : 'Scheduled'}</span> <strong>{m.title}</strong> → {m.toName}</li>)}
        </ul>
      </div>
    </div>
  </section>
}

export function DreamHomeQuiz() {
  const [ansA, setA] = useState<SundayAnswers>({})
  const [ansB, setB] = useState<SundayAnswers>({})
  const [revA, setRevA] = useState(false)
  const [revB, setRevB] = useState(false)
  const blueprint = revA && revB ? generateDreamBlueprint(ansA, ansB) : null

  return <section className="life-wrap">
    <div className="panel">
      <h1><Sparkles size={24}/>Guest dream-home questionnaire</h1>
      <p>Works without signing in. Both participants answer privately, then both choose Reveal to generate a shared dream home blueprint.</p>
    </div>
    <div className="life-grid">
      <div className="panel"><h2>Partner A</h2>
        <div className="life-form">
          {sundayTopics.map(t => <label key={t.id}>{t.label}
            <select value={ansA[t.id] ?? 0} onChange={e => setA(prev => ({ ...prev, [t.id]: Number(e.target.value) }))}>
              {t.options.map((opt, idx) => <option key={opt} value={idx}>{opt}</option>)}
            </select>
          </label>)}
          <button type="button" className={revA ? 'cta' : ''} onClick={() => setRevA(true)}>{revA ? 'Ready to reveal' : 'Partner A: Reveal answers'}</button>
        </div>
      </div>
      <div className="panel"><h2>Partner B</h2>
        <div className="life-form">
          {sundayTopics.map(t => <label key={t.id}>{t.label}
            <select value={ansB[t.id] ?? 0} onChange={e => setB(prev => ({ ...prev, [t.id]: Number(e.target.value) }))}>
              {t.options.map((opt, idx) => <option key={opt} value={idx}>{opt}</option>)}
            </select>
          </label>)}
          <button type="button" className={revB ? 'cta' : ''} onClick={() => setRevB(true)}>{revB ? 'Ready to reveal' : 'Partner B: Reveal answers'}</button>
        </div>
      </div>
    </div>
    {blueprint && <div className="panel">
      <h2>Your shared dream home: {templateTitles[blueprint.template]}</h2>
      <p>Lighting: {lightingTitles[blueprint.lighting]} · Rooms: {blueprint.rooms.join(', ')}</p>
      <ul className="life-list">{blueprint.prompts.map(p => <li key={p.topicId}><strong>{p.label}:</strong> {p.prompt}</li>)}</ul>
    </div>}
  </section>
}
