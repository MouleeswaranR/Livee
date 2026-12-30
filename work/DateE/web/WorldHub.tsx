import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bus, Compass, Film, Heart, Newspaper, Sparkles, Sun, Users } from 'lucide-react'
import {
  cityDistricts, culturalFestivals, dreamWorldThemes, neighborhoods, skyEvents,
  transitModes, worldSeasons, worldWeathers, type DistrictId, type DreamWorldTheme, type TransitModeId
} from '../shared/world'
import { worldRpc } from './session'
import './life.css'
import { districts } from '../shared/streets'

type WorldSnap = {
  season: string
  weather: string
  skyEvent: string
  landmarks: { id: string; title: string; kind: string; district: string; proposerName: string }[]
  pendingProjects: { id: string; title: string; kind: string; district: string; proposerName: string }[]
  newspaper: { id: string; headline: string; authorName: string }[]
  events: { id: string; festivalId: string; count: number; joined: boolean }[]
  admirers: { id: string; hint: string; mutual: boolean; from: string | null; identityHidden: boolean }[]
  dreamWorlds: { id: string; theme: string; title: string }[]
  groups: { id: string; kind: string; title: string; messages: { id: string; name: string; text: string }[] }[]
  cinema: { reelId: string; playing: boolean; offsetSec: number }
  cinemaCatalog: { id: string; title: string; durationSec: number }[]
}

export function WorldHub() {
  const [snap, setSnap] = useState<WorldSnap | null>(null)
  const [rideMode, setRideMode] = useState<TransitModeId>('bus')
  const [rideDest, setRideDest] = useState<DistrictId>('coastal')
  const [sharedRide, setSharedRide] = useState(false)
  const [headline, setHeadline] = useState('')
  const [consent, setConsent] = useState(false)
  const [projTitle, setProjTitle] = useState('')
  const [projKind, setProjKind] = useState<'bridge' | 'library' | 'garden' | 'festival'>('bridge')
  const [dreamTheme, setDreamTheme] = useState<DreamWorldTheme>('floating_island')
  const [dreamTitle, setDreamTitle] = useState('')
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try { setSnap(await worldRpc<WorldSnap>({ action: 'snapshot' })) }
    catch { setStatus('Sign in to explore live city districts, events, and transit.') }
  }, [])
  useEffect(() => { void load() }, [load])

  async function act(payload: Record<string, unknown>, msg: string) {
    try {
      const res = await worldRpc<{ mode?: string; destination?: string; cost?: number }>(payload)
      setStatus(res?.mode ? `Riding ${res.mode} to ${res.destination} (${res.cost} coins).` : msg)
      await load()
    } catch (e) { setStatus((e as { message?: string })?.message || 'Action unavailable.') }
  }

  async function submitNews(e: FormEvent) {
    e.preventDefault()
    await act({ action: 'newspaperSubmit', headline, consent }, 'Published to the consent-based city newspaper!')
    setHeadline(''); setConsent(false)
  }

  return <section className="life-wrap">
    <div className="panel">
      <div className="life-meta"><span className="pill free">12 Districts · 16 Professions · Free Basic Transit</span></div>
      <h1><Compass size={24}/>Sunbeam City world &amp; communities</h1>
      <p>Travel across all 12 districts, join cultural festivals, publish consent-based community news, propose reviewed city landmarks, enter private dream worlds, and watch synchronized local reels.</p>
      <p role="status">{status}</p>
    </div>

    <div className="panel">
      <h2><Bus size={18}/> Transit &amp; quick travel</h2>
      <div className="life-form">
        <div className="fields">
          <label>Mode<select value={rideMode} onChange={e => setRideMode(e.target.value as TransitModeId)}>
            {transitModes.map(t => <option key={t.id} value={t.id}>{t.name} ({t.tier} · free)</option>)}
          </select></label>
          <label>Destination district<select value={rideDest} onChange={e => setRideDest(e.target.value as DistrictId)}>
            {cityDistricts.map(d => <option key={d.id} value={d.id}>{d.name} — {d.template}</option>)}
          </select></label>
        </div>
        <label className="check"><input type="checkbox" checked={sharedRide} onChange={e => setSharedRide(e.target.checked)}/>Open as shared ride</label>
        <button className="cta" type="button" onClick={() => act({ action: 'ride', modeId: rideMode, districtId: rideDest, shared: sharedRide }, 'Arrived!')}>Take route (0 coins)</button>
      </div>
    </div>

    <div className="life-grid">
      {cityDistricts.map(d => <article className="life-card" key={d.id}>
        <div className="life-meta"><span className="pill">{d.template}</span></div>
        <h3>{d.name}</h3>
        <a className="textLink" href={'#walk/'+districts.find(([id])=>id.endsWith('_'+d.id))?.[0]}>Walk this district</a>
        <p>{d.theme}{d.professions.length ? ` · Unlocks: ${d.professions.join(', ')}` : ''}</p>
      </article>)}
    </div>

    {snap && <>
      <div className="panel">
        <h2><Sun size={18}/> Sky, seasons &amp; festivals</h2>
        <div className="fields">
          <label>Season<select value={snap.season} onChange={e => act({ action: 'setAtmosphere', season: e.target.value, weather: snap.weather, skyEvent: snap.skyEvent }, 'Season updated.')}>
            {worldSeasons.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
          <label>Weather<select value={snap.weather} onChange={e => act({ action: 'setAtmosphere', season: snap.season, weather: e.target.value, skyEvent: snap.skyEvent }, 'Weather updated.')}>
            {worldWeathers.map(w => <option key={w} value={w}>{w}</option>)}
          </select></label>
          <label>Sky event<select value={snap.skyEvent} onChange={e => act({ action: 'setAtmosphere', season: snap.season, weather: snap.weather, skyEvent: e.target.value }, 'Sky event updated.')}>
            {skyEvents.map(ev => <option key={ev} value={ev}>{ev.replace('_', ' ')}</option>)}
          </select></label>
        </div>
        <div className="life-grid" style={{ marginTop: 12 }}>
          {culturalFestivals.map(f => {
            const ev = snap.events.find(x => x.festivalId === f.id)
            return <article className="life-card" key={f.id}>
              <div className="life-meta"><span className="pill free">{ev?.count || 0} attending</span></div>
              <h3>{f.name}</h3>
              <p>{f.summary}</p>
              <button type="button" disabled={ev?.joined} onClick={() => act({ action: 'joinEvent', festivalId: f.id }, `Joined ${f.name}!`)}>{ev?.joined ? 'Attending' : 'Join festival'}</button>
            </article>
          })}
        </div>
      </div>

      <div className="life-grid">
        <div className="panel">
          <h2><Newspaper size={18}/> City newspaper (consent-based)</h2>
          <form className="life-form" onSubmit={submitNews}>
            <input required maxLength={120} value={headline} onChange={e => setHeadline(e.target.value)} placeholder="Evening lantern walk at Community Square"/>
            <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>I consent to publish this publicly</label>
            <button type="submit" disabled={!consent}>Publish</button>
          </form>
          <ul className="life-list" style={{ marginTop: 10 }}>
            {snap.newspaper.map(n => <li key={n.id}><strong>{n.headline}</strong> · {n.authorName}</li>)}
          </ul>
        </div>

        <div className="panel">
          <h2><Sparkles size={18}/> Community landmarks</h2>
          <div className="life-form">
            <input maxLength={60} value={projTitle} onChange={e => setProjTitle(e.target.value)} placeholder="Friendship Footbridge"/>
            <select aria-label="Project kind" value={projKind} onChange={e => setProjKind(e.target.value as typeof projKind)}>
              <option value="bridge">Bridge</option><option value="library">Library</option><option value="garden">Garden</option><option value="festival">Festival</option>
            </select>
            <button type="button" onClick={() => { void act({ action: 'proposeProject', title: projTitle, kind: projKind, district: 'community' }, 'Submitted for moderator review.'); setProjTitle('') }}>Propose project</button>
          </div>
          <ul className="life-list" style={{ marginTop: 10 }}>
            {snap.landmarks.map(l => <li key={l.id}><span className="pill free">{l.kind}</span> <strong>{l.title}</strong> · by {l.proposerName}</li>)}
          </ul>
          {snap.pendingProjects.map(p => <div className="tools" key={p.id} style={{ marginTop: 8 }}>
            <span>Pending: {p.title}</span>
            <button type="button" onClick={() => act({ action: 'reviewProject', projectId: p.id, approve: true }, 'Landmark approved & live!')}>Approve</button>
          </div>)}
        </div>
      </div>

      <div className="life-grid">
        <div className="panel">
          <h2><Heart size={18}/> Private dream worlds</h2>
          <div className="life-form">
            <select aria-label="Dream world theme" value={dreamTheme} onChange={e => setDreamTheme(e.target.value as DreamWorldTheme)}>
              {dreamWorldThemes.map(t => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
            </select>
            <input value={dreamTitle} onChange={e => setDreamTitle(e.target.value)} placeholder="Cloud Terrace"/>
            <button type="button" onClick={() => { void act({ action: 'createDreamWorld', theme: dreamTheme, title: dreamTitle }, 'Private dream world created.'); setDreamTitle('') }}>Open dream world</button>
          </div>
          <ul className="life-list" style={{ marginTop: 10 }}>{snap.dreamWorlds.map(d => <li key={d.id}><strong>{d.title}</strong> ({d.theme.replace('_', ' ')})</li>)}</ul>
        </div>

        <div className="panel">
          <h2><Film size={18}/> Synchronized cinema</h2>
          <p>{snap.cinemaCatalog.find(c => c.id === snap.cinema.reelId)?.title} · {snap.cinema.playing ? 'Playing' : 'Paused'} ({snap.cinema.offsetSec}s)</p>
          <div className="tools">
            <button type="button" onClick={() => act({ action: 'cinemaSync', reelId: snap.cinema.reelId, playing: !snap.cinema.playing, offsetSec: snap.cinema.offsetSec }, 'Cinema synced.')}>{snap.cinema.playing ? 'Pause reel' : 'Play reel'}</button>
          </div>
          <h3 style={{ marginTop: 14 }}><Users size={15}/> Neighborhood styles</h3>
          <div className="life-meta">{neighborhoods.map(n => <span className="pill" key={n.id}>{n.name}</span>)}</div>
        </div>
      </div>
    </>}
  </section>
}
