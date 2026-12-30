import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, BookOpen, Camera, Compass, Coins, Home, MapPin, Sparkles, Users } from 'lucide-react'
import { cityVenues, exploreLandmarks, hobbyClubs, starterAllowance, type ClubId } from '../shared/life'
import { lifeRpc, memberKey } from './session'
import './life.css'

type BuildingRow = { id: 'terrace' | 'meadow'; city: string; name: string; capacity: number; occupied: number }
type LibraryItem = { id: string; authorName: string; title: string; note: string; at: number }
type ClubRow = { id: ClubId; name: string; summary: string; count: number; joined: boolean; posts: { id: string; authorName: string; text: string }[] }
type ContestRow = { id: string; authorName: string; venue: string; title: string; lens: string; light: string; voteCount: number; voted: boolean; mine: boolean }
type AssignedHome = { city: string; buildingId: string; unit: number; address: string }

export function CityHub() {
  const signedIn = !!localStorage.getItem(memberKey)
  const [tab, setTab] = useState<'venues' | 'library' | 'clubs' | 'contests'>('venues')
  const [buildings, setBuildings] = useState<BuildingRow[]>([])
  const [home, setHome] = useState<AssignedHome | null>(null)
  const [coins, setCoins] = useState(0)
  const [discovered, setDiscovered] = useState<string[]>([])
  const [books, setBooks] = useState<LibraryItem[]>([])
  const [clubs, setClubs] = useState<ClubRow[]>([])
  const [entries, setEntries] = useState<ContestRow[]>([])
  const [status, setStatus] = useState('')
  const [clubNote, setClubNote] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    if (!signedIn) return
    try {
      const [b, s, lib, cl, co] = await Promise.all([
        lifeRpc<{ buildings: BuildingRow[]; home: AssignedHome | null }>({ action: 'buildings' }),
        lifeRpc<{ coins: number; discovered: string[] }>({ action: 'self' }),
        lifeRpc<{ items: LibraryItem[] }>({ action: 'library' }),
        lifeRpc<{ clubs: ClubRow[] }>({ action: 'clubs' }),
        lifeRpc<{ entries: ContestRow[] }>({ action: 'contests' })
      ])
      setBuildings(b.buildings)
      setHome(b.home)
      setCoins(s.coins)
      setDiscovered(s.discovered)
      setBooks(lib.items)
      setClubs(cl.clubs)
      setEntries(co.entries)
    } catch {
      setStatus('Sign in to access live city rooms and community boards.')
    }
  }, [signedIn])

  useEffect(() => { void load() }, [load])

  async function claimHome(buildingId: 'terrace' | 'meadow') {
    try {
      const res = await lifeRpc<{ home: AssignedHome }>({ action: 'claimHome', buildingId })
      setHome(res.home)
      setStatus(`Home ready at ${res.home.address}.`)
      await load()
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Building is full or unavailable.')
    }
  }

  async function claimAllowance() {
    try {
      const res = await lifeRpc<{ claimed: boolean; coins: number; message?: string }>({ action: 'claimAllowance' })
      setCoins(res.coins)
      setStatus(res.claimed ? `Claimed +${starterAllowance} free starter coins.` : res.message || 'Already claimed this week.')
    } catch { setStatus('Could not claim allowance right now.') }
  }

  async function travel(venueId: string, hash: string) {
    if (signedIn) {
      await lifeRpc({ action: 'travel', venueId }).catch(() => {})
    }
    if (hash !== '#city') location.hash = hash
    else setTab(venueId === 'library' ? 'library' : venueId === 'square' ? 'clubs' : venueId === 'gallery' ? 'contests' : 'venues')
  }

  async function addBook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    try {
      const res = await lifeRpc<{ items: LibraryItem[] }>({ action: 'libraryPost', title: fd.get('title'), note: fd.get('note') })
      setBooks(res.items)
      e.currentTarget.reset()
      setStatus('Added your note to the City Library shelf.')
    } catch { setStatus('Enter both a title and a short note.') }
  }

  async function toggleClub(clubId: string) {
    try {
      await lifeRpc({ action: 'clubToggle', clubId })
      await load()
    } catch { setStatus('Could not update club membership.') }
  }

  async function postClub(clubId: string) {
    const text = (clubNote[clubId] || '').trim()
    if (!text) return
    try {
      await lifeRpc({ action: 'clubPost', clubId, text })
      setClubNote(prev => ({ ...prev, [clubId]: '' }))
      await load()
    } catch { setStatus('Join the club before posting.') }
  }

  async function submitContest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    try {
      await lifeRpc({ action: 'contestSubmit', venue: fd.get('venue'), title: fd.get('title'), lens: fd.get('lens'), light: fd.get('light') })
      e.currentTarget.reset()
      setStatus('Photo submitted to the community contest.')
      await load()
    } catch { setStatus('Give your photo entry a title.') }
  }

  async function voteContest(entryId: string) {
    try {
      const res = await lifeRpc<{ duplicate: boolean }>({ action: 'contestVote', entryId })
      setStatus(res.duplicate ? 'You already voted for this entry.' : 'Vote recorded.')
      await load()
    } catch { setStatus('You cannot vote for your own entry.') }
  }

  async function discover(landmarkId: string) {
    try {
      const res = await lifeRpc<{ duplicate: boolean; coins: number; discovered: string[] }>({ action: 'discover', landmarkId })
      setCoins(res.coins)
      setDiscovered(res.discovered)
      setStatus(res.duplicate ? 'Already in your exploration journal.' : 'Landmark discovered (+15 coins).')
    } catch { setStatus('Could not save discovery.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="kicker"><Compass size={18}/>Sunbeam City</div>
      <h1>City hub &amp; solo life</h1>
      <p>Every resident gets an equal free starter home, free basic transport, and solo or social spaces—zero matches, paid upgrades, or career required.</p>
      {signedIn && <div className="coin-bar">
        <span><Coins size={16} style={{ verticalAlign: '-3px', marginRight: 6 }}/><strong>{coins}</strong> virtual coins</span>
        <div className="tools">
          <button type="button" onClick={claimAllowance}>Claim weekly +{starterAllowance} allowance</button>
          <a className="cta secondary" href="#home"><Home size={16}/>{home ? 'Enter my home' : 'Home & career'}</a>
          <a className="cta secondary" href="#showrooms"><Sparkles size={16}/>Showrooms</a>

        </div>
      </div>}
      <div className="tools">
        <a className="cta" href="#walk/d01_central"><Compass size={16}/>Walk Sunbeam City</a>
        <a className="cta secondary" href="#city3d">3D City Explorer</a>
        <a className="cta secondary" href="#economy"><Coins size={16}/>Economy &amp; shops</a>
      </div>
      {!signedIn && <p><a className="cta" href="#join">Join DateE to claim your free home <ArrowRight size={16}/></a> <a className="textLink" href="#apartment">Preview Sunset Terrace 001</a></p>}
      <p role="status">{status}</p>
    </div>

    <div className="life-tabs" role="tablist" aria-label="City sections">
      <button type="button" role="tab" aria-pressed={tab === 'venues'} onClick={() => setTab('venues')}>Homes &amp; transport</button>
      <button type="button" role="tab" aria-pressed={tab === 'library'} onClick={() => setTab('library')}>City library</button>
      <button type="button" role="tab" aria-pressed={tab === 'clubs'} onClick={() => setTab('clubs')}>Hobby clubs</button>
      <button type="button" role="tab" aria-pressed={tab === 'contests'} onClick={() => setTab('contests')}>Photo contests</button>
    </div>

    {tab === 'venues' && <>
      <div className="life-grid">
        {buildings.map(b => <article className="life-card" key={b.id}>
          <div className="life-meta"><span className="pill free">Equal starter home</span><span>{b.occupied}/{b.capacity} occupied</span></div>
          <h2>{b.name}</h2>
          <p>Standard residential block inside Sunbeam City. Every unit has 4 walkable rooms: hall, bedroom, kitchen, and restroom.</p>
          <a className="textLink" href={'#walk/d02_residential/'+b.id}>Visit {b.name} entrance</a>
          {home?.buildingId === b.id ? <a className="cta" href="#home">Enter {home.address} <ArrowRight size={16}/></a> :
            home ? <span className="pill">Your home: {home.address}</span> :
            <button type="button" disabled={!signedIn || b.occupied >= b.capacity} onClick={() => claimHome(b.id)}>
              {b.occupied >= b.capacity ? 'Building full (200/200)' : `Claim free home in ${b.name}`}
            </button>}
        </article>)}
      </div>

      <div className="panel">
        <h2><MapPin size={18} style={{ verticalAlign: '-3px', marginRight: 6 }}/>Free city transport</h2>
        <div className="life-grid">
          {cityVenues.map(v => <article className="life-card" key={v.id}>
            <div className="life-meta"><span className="pill free">Free · 0 coins</span></div>
            <h3>{v.name}</h3>
            <p>{v.summary}</p>
            <button type="button" onClick={() => travel(v.id, v.hash)}>Go here</button>
          </article>)}
        </div>
      </div>

      <div className="panel">
        <h2>Solo exploration landmarks</h2>
        <div className="life-grid">
          {exploreLandmarks.map(l => {
            const done = discovered.includes(l.id)
            return <article className="life-card" key={l.id}>
              <div className="life-meta">{done ? <span className="pill free">Discovered</span> : <span className="pill">Unexplored</span>}</div>
              <h3>{l.name}</h3>
              <p>{l.hint}</p>
              {signedIn && <button type="button" disabled={done} onClick={() => discover(l.id)}>{done ? 'Logged' : 'Record discovery (+15)'}</button>}
            </article>
          })}
        </div>
      </div>
    </>}

    {tab === 'library' && <div className="panel">
      <h2><BookOpen size={18} style={{ verticalAlign: '-3px', marginRight: 6 }}/>City Library</h2>
      <p>Leave a favorite book note on the community shelf—open to solo and social residents alike.</p>
      {signedIn && <form className="life-form" onSubmit={addBook}>
        <label>Book title<input name="title" required maxLength={60} placeholder="The Starless Sea"/></label>
        <label>Why you recommend it<textarea name="note" required maxLength={200} placeholder="Cozy chapters for rainy evenings."/></label>
        <button className="cta" type="submit">Add to shelf</button>
      </form>}
      <ul className="life-list" style={{ marginTop: 14 }}>
        {!books.length && <li>No book notes yet. Be the first to add one.</li>}
        {books.map(b => <li key={b.id}><strong>{b.title}</strong> · {b.authorName}<br/>{b.note}</li>)}
      </ul>
    </div>}

    {tab === 'clubs' && <div className="panel">
      <h2><Users size={18} style={{ verticalAlign: '-3px', marginRight: 6 }}/>Community Square &amp; Hobby Clubs</h2>
      <div className="life-grid">
        {clubs.map(c => <article className="life-card" key={c.id}>
          <div className="life-meta"><span className="pill">{c.count} member{c.count === 1 ? '' : 's'}</span>{c.joined && <span className="pill free">Joined</span>}</div>
          <h3>{c.name}</h3>
          <p>{c.summary}</p>
          <button type="button" disabled={!signedIn} onClick={() => toggleClub(c.id)}>{c.joined ? 'Leave club' : 'Join club'}</button>
          {c.joined && <div className="life-form">
            <input aria-label={`Post to ${c.name}`} maxLength={200} value={clubNote[c.id] || ''} onChange={e => setClubNote(prev => ({ ...prev, [c.id]: e.target.value }))} placeholder="Share a note with members"/>
            <button type="button" onClick={() => postClub(c.id)}>Post note</button>
          </div>}
          <ul className="life-list">
            {c.posts.map(p => <li key={p.id}><strong>{p.authorName}:</strong> {p.text}</li>)}
          </ul>
        </article>)}
        {!clubs.length && hobbyClubs.map(c => <article className="life-card" key={c.id}><h3>{c.name}</h3><p>{c.summary}</p></article>)}
      </div>
    </div>}

    {tab === 'contests' && <div className="panel">
      <h2><Camera size={18} style={{ verticalAlign: '-3px', marginRight: 6 }}/>Photography Contests</h2>
      <p>Open to every resident—even on the career-free path.</p>
      {signedIn && <form className="life-form" onSubmit={submitContest}>
        <label>Photo title<input name="title" required maxLength={60} placeholder="Rainy café awning"/></label>
        <div className="fields">
          <label>Venue<select name="venue"><option>Bloom Café</option><option>Sunset Beach</option><option>City Library</option><option>Community Square</option></select></label>
          <label>Lens<select name="lens"><option>35mm prime</option><option>50mm portrait</option><option>Wide scenic</option></select></label>
          <label>Lighting<select name="light"><option>Golden hour</option><option>Blue dusk</option><option>Soft rain</option></select></label>
        </div>
        <button className="cta" type="submit">Submit entry</button>
      </form>}
      <div className="life-grid" style={{ marginTop: 14 }}>
        {!entries.length && <p>No contest photos submitted yet.</p>}
        {entries.map(e => <article className="life-card" key={e.id}>
          <div className="life-meta"><span className="pill">{e.venue}</span><span className="pill free">{e.voteCount} vote{e.voteCount === 1 ? '' : 's'}</span></div>
          <h3>{e.title}</h3>
          <p>{e.authorName} · {e.lens} · {e.light}</p>
          {signedIn && !e.mine && <button type="button" disabled={e.voted} onClick={() => voteContest(e.id)}>{e.voted ? 'Voted' : 'Vote'}</button>}
        </article>)}
      </div>
    </div>}
  </section>
}
