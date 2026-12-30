import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BookOpen, Download, Lock, MapPin, RotateCcw, Sparkles, TreePine } from 'lucide-react'
import { categoryTitles, scrapbookCategories, type ReplaySnapshot, type ScrapbookCategory, type TreeStage } from '../shared/memories'
import { memRpc, readAccount } from './session'
import './life.css'

type BookRow = {
  id: string
  title: string
  members: string[]
  memberNames: Record<string, string>
  tree: TreeStage
  milestoneCount: number
  entries: { id: string; category: ScrapbookCategory; title: string; note: string; approvedBy: string[]; fullyApproved: boolean }[]
  capsules: { id: string; title: string; writtenBy: string; unlockAt: number; unlocked: boolean; body: string | null }[]
  landmarks: { id: string; baseName: string; customName: string }[]
  anniversaries: { id: string; title: string; dateIso: string; surpriseNote: string }[]
  photos: { id: string; caption: string; sceneRef: string }[]
  replays: (ReplaySnapshot & { fullyApproved: boolean })[]
  now: number
}

export function MemoriesView() {
  const [meId, setMeId] = useState('')
  const [books, setBooks] = useState<BookRow[]>([])
  const [partnerId, setPartnerId] = useState('')
  const [bookTitle, setBookTitle] = useState('Our Story')
  const [entryCat, setEntryCat] = useState<ScrapbookCategory>('first_meeting')
  const [entryTitle, setEntryTitle] = useState('')
  const [entryNote, setEntryNote] = useState('')
  const [capTitle, setCapTitle] = useState('')
  const [capBody, setCapBody] = useState('')
  const [capDate, setCapDate] = useState('2027-06-01')
  const [landmarkName, setLandmarkName] = useState('')
  const [activeReplay, setActiveReplay] = useState<ReplaySnapshot | null>(null)
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try {
      const [me, res] = await Promise.all([readAccount(), memRpc<{ items: BookRow[] }>({ action: 'listBooks' })])
      setMeId(me.id); setBooks(res.items)
    } catch { setStatus('Sign in to access your private relationship memories.') }
  }, [])
  useEffect(() => { void load() }, [load])

  async function create(e: FormEvent) {
    e.preventDefault()
    try {
      await memRpc({ action: 'createBook', partnerId: partnerId.trim(), title: bookTitle })
      setPartnerId(''); setStatus('Shared scrapbook created.')
      await load()
    } catch { setStatus('Check partner ID and permissions.') }
  }

  async function act(payload: Record<string, unknown>, msg: string) {
    try { await memRpc(payload); setStatus(msg); await load() }
    catch (e) { setStatus((e as { message?: string })?.message || 'Action unavailable or revoked.') }
  }

  async function downloadBook(bookId: string, title: string) {
    try {
      const res = await memRpc<{ exportBook: unknown }>({ action: 'exportBook', bookId })
      const blob = new Blob([JSON.stringify(res.exportBook, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'our-story') + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 500)
      setStatus('Exported approved scrapbook locally (locked capsules & removed entries excluded).')
    } catch { setStatus('Export unavailable.') }
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta"><span className="pill locked"><Lock size={12}/>Mutual consent · instant revocation</span></div>
      <h1><BookOpen size={24}/>Our Story &amp; memories</h1>
      <p>Keep approved memories, growing relationship trees, calendar-date time capsules, named discoveries, private photos, and replayable café dates. Revoking access closes map, timeline, replay, photo, and export routes immediately while preserving restricted consent history.</p>
      <p role="status">{status}</p>
    </div>

    <form className="panel life-form" onSubmit={create}>
      <h2>Start a shared scrapbook</h2>
      <div className="fields">
        <label>Partner ID<input required value={partnerId} onChange={e => setPartnerId(e.target.value)} placeholder="Partner invitation ID"/></label>
        <label>Scrapbook title<input required maxLength={60} value={bookTitle} onChange={e => setBookTitle(e.target.value)}/></label>
      </div>
      <button className="cta" type="submit">Create scrapbook</button>
    </form>

    {books.map(b => <article className="panel" key={b.id} data-book-id={b.id}>
      <div className="life-meta">
        <span className="pill free"><TreePine size={13}/>{b.tree.label} ({b.milestoneCount} milestones)</span>
        <button type="button" onClick={() => downloadBook(b.id, b.title)}><Download size={14}/> Export digital book</button>
      </div>
      <h2>{b.title} · {Object.values(b.memberNames).join(' & ')}</h2>

      <div className="life-grid" style={{ marginTop: 12 }}>
        <div className="life-card">
          <h3><Sparkles size={15}/> Add scrapbook memory</h3>
          <div className="life-form">
            <label>Category<select value={entryCat} onChange={e => setEntryCat(e.target.value as ScrapbookCategory)}>
              {scrapbookCategories.map(c => <option key={c} value={c}>{categoryTitles[c]}</option>)}
            </select></label>
            <label>Title<input maxLength={60} value={entryTitle} onChange={e => setEntryTitle(e.target.value)} placeholder="Window seat at dusk"/></label>
            <label>Note<input maxLength={200} value={entryNote} onChange={e => setEntryNote(e.target.value)} placeholder="Drew our first constellation"/></label>
            <button type="button" onClick={() => { void act({ action: 'addEntry', bookId: b.id, category: entryCat, title: entryTitle, note: entryNote }, 'Memory added (needs partner approval).'); setEntryTitle(''); setEntryNote('') }}>Add entry</button>
          </div>
          <ul className="life-list">
            {b.entries.map(e => <li key={e.id}>
              <span className="pill">{categoryTitles[e.category]}</span> <strong>{e.title}</strong> {e.fullyApproved ? '✓' : '(pending approval)'}
              <br/>{e.note}
              <div className="tools" style={{ marginTop: 6 }}>
                {!e.approvedBy.includes(meId) && <button type="button" onClick={() => act({ action: 'approveEntry', bookId: b.id, entryId: e.id }, 'Entry approved.')}>Approve</button>}
                <button type="button" onClick={() => act({ action: 'removeEntry', bookId: b.id, entryId: e.id }, 'Entry removed from future views and exports.')}>Remove</button>
              </div>
            </li>)}
          </ul>
        </div>

        <div className="life-card">
          <h3><Lock size={15}/> Time capsules</h3>
          <div className="life-form">
            <label>Title<input maxLength={60} value={capTitle} onChange={e => setCapTitle(e.target.value)} placeholder="For next winter"/></label>
            <label>Letter<textarea maxLength={400} value={capBody} onChange={e => setCapBody(e.target.value)} placeholder="Remember our first coffee..."/></label>
            <label>Unlock date<input type="date" value={capDate} onChange={e => setCapDate(e.target.value)}/></label>
            <button type="button" onClick={() => { void act({ action: 'addCapsule', bookId: b.id, title: capTitle, body: capBody, unlockAt: Date.parse(capDate + 'T00:00:00Z') }, 'Time capsule sealed.'); setCapTitle(''); setCapBody('') }}>Seal capsule</button>
          </div>
          <ul className="life-list">
            {b.capsules.map(c => <li key={c.id}>
              <span className={c.unlocked ? 'pill free' : 'pill locked'}>{c.unlocked ? 'Unlocked' : 'Sealed'}</span> <strong>{c.title}</strong>
              {c.body ? <p>{c.body}</p> : <p>Opens {new Date(c.unlockAt).toISOString().slice(0, 10)}.</p>}
            </li>)}
          </ul>
        </div>

        <div className="life-card">
          <h3><MapPin size={15}/> Landmarks &amp; <RotateCcw size={14}/> First-date replay</h3>
          <div className="tools">
            <input aria-label="Custom landmark name" value={landmarkName} onChange={e => setLandmarkName(e.target.value)} placeholder="Lantern Cove"/>
            <button type="button" onClick={() => { void act({ action: 'nameLandmark', bookId: b.id, baseName: 'Hidden Waterfall', customName: landmarkName }, 'Landmark named!'); setLandmarkName('') }}>Name landmark</button>
          </div>
          <ul className="life-list">{b.landmarks.map(l => <li key={l.id}><strong>{l.customName}</strong> ({l.baseName})</li>)}</ul>
          <button type="button" onClick={() => act({
            action: 'saveReplay', bookId: b.id,
            replay: { title: 'Bloom Café anniversary replay', sceneVersion: 'sunbeam.v1.418', venueId: 'bloom', venueName: 'Bloom Café', weather: 'Sunset clear', decor: 'Window candles', seats: ['bloom.window.0', 'bloom.window.1'], outfits: { first: 'Coral everyday', second: 'Ocean evening' } }
          }, 'Saved café-date replay (waiting for both approvals).')}>Save café-date replay</button>
          <ul className="life-list">
            {b.replays.map(r => <li key={r.id}>
              <strong>{r.title}</strong> ({r.sceneVersion}) {r.fullyApproved ? '✓' : '(needs both)'}
              <div className="tools" style={{ marginTop: 6 }}>
                {!r.approvedBy.includes(meId) && <button type="button" onClick={() => act({ action: 'approveReplay', bookId: b.id, replayId: r.id }, 'Replay approved.')}>Approve replay</button>}
                {r.fullyApproved && <button type="button" onClick={async () => {
                  try { setActiveReplay((await memRpc<{ replay: ReplaySnapshot }>({ action: 'openReplay', bookId: b.id, replayId: r.id })).replay) }
                  catch { setStatus('Replay unavailable.') }
                }}>Open replay</button>}
                <button type="button" onClick={() => act({ action: 'withdrawReplay', bookId: b.id, replayId: r.id }, 'Replay withdrawn.')}>Withdraw</button>
              </div>
            </li>)}
          </ul>
          {activeReplay && <div className="reminder-box">
            <strong>Replaying: {activeReplay.title}</strong>
            <p>{activeReplay.venueName} · {activeReplay.weather} · {activeReplay.decor} · Seats: {activeReplay.seats.join(', ')}</p>
          </div>}
        </div>
      </div>

      <div className="tools" style={{ marginTop: 14 }}>
        <button className="cta secondary" type="button" onClick={() => act({ action: 'revokeBook', bookId: b.id }, 'Revoked all memory, map, photo, replay, and export permissions.')}>Revoke memory access</button>
      </div>
    </article>)}
  </section>
}
