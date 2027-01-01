import { WalkControls } from './WalkControls'
import { isDesktopApp } from './desktop'
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, BellOff, Check, Coffee, Heart, LogOut, RefreshCw, Send, ShieldBan, Sparkles, Sunset, UserPlus } from 'lucide-react'
import {
  cafeOpcodes, entrances, gestures, reactionGlyphs, reactions, starters,
  type CafePrefs, type ChatMessage, type DateInviteView, type MeetingMode,
  type Pose, type Recommendation, type SocialSummary, type VenueKind, type VirtualCafe
} from '../shared/cafe'
import {
  emptyActivities, type ActivitiesState, type ActivityCommand, type ActivityKind,
  type PostChoice, type PostOutcome
} from '../shared/date'
import type { Scene } from '../shared/scene'
import type { Avatar } from '../shared/city'
import type { Account, Person } from '../shared/resident'
import { readAvatar, webGL } from './draft'
import { accountRpc, cafeRpc, getLiveSocket, resetSocket } from './session'
import { Portrait } from './Portrait'
import { Pad } from './main'
import { formatReminderPreview } from '../shared/pwa'
import { markMilestone, setHasScheduledDate, usePwa } from './pwa'
import { ActivityPanel, MuralPreview, PostDatePanel, type MemoryView } from './Activities'
import './cafe.css'

const CafeStage = lazy(() => import('./CafeStage'))
const BeachStage = lazy(() => import('./BeachStage'))

type Update = () => Promise<void>
type EnterPayload = {
  date: DateInviteView; cafe: VirtualCafe; scene: Scene; matchId: string
  partner: Person; messages: ChatMessage[]; poses: Record<string, Pose>
  myAvatar?: Avatar; prefs: CafePrefs; now: number
  venue: VenueKind; activities: ActivitiesState; memory: MemoryView | null
  muralVisible: boolean; muralDrawing: number[] | null; myClues: readonly string[]
  quietMs: number; lastActivityAt: number; completedBy: Record<string, number>
  myChoice: PostChoice | null; postOutcome: PostOutcome
}

function makeUuid() {
  return crypto.randomUUID()
}
function mergeMessages(prev: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map<string, ChatMessage>()
  for (const m of prev) byId.set(m.id, m)
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => (a.seq || 0) - (b.seq || 0) || a.at - b.at || a.id.localeCompare(b.id))
}
function safeDecode(raw: Uint8Array | ArrayBuffer | string) {
  const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw)
  return JSON.parse(text)
}
const defaultAvatar: Avatar = {
  Face: 0, Complexion: 0, Height: 0, Build: 0, Hair: 0, Outfit: 0, Accessory: 2,
  'Facial hair': 0, Expression: 0, Gesture: 0, Walk: 0, Preset: 0, Jewelry: 0, Tattoo: 0, 'Mobility aid': 0
}
function modeLabel(mode: MeetingMode) {
  return mode === 'Virtual date' ? 'Virtual date' : mode === 'Real-life dating' ? 'Real-life dating' : 'Friendship'
}

export function Matches({ me, refresh }: { me: Account; refresh: Update }) {
  const [data, setData] = useState<SocialSummary | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const reminders = usePwa(s => s.reminders)

  useEffect(() => {
    let alive = true
    async function load() {
      if (document.hidden) return
      try {
        const res = await cafeRpc<SocialSummary>({ action: 'list' })
        if (alive && !document.hidden) {
          setData(res)
          if (res.activeDates.some(d => !!d.scheduledFor)) setHasScheduledDate(true)
        }
      } catch {
        if (alive) setNotice('Matches are unavailable right now.')
      }
    }
    void load()
    const timer = setInterval(load, 2500)
    document.addEventListener('visibilitychange', load)
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', load) }
  }, [me.revision])

  async function run(payload: Record<string, unknown>, message?: string) {
    setBusy(true)
    try {
      await cafeRpc(payload)
      const res = await cafeRpc<SocialSummary>({ action: 'list' })
      setData(res)
      if (message) setNotice(message)
      await refresh()
    } catch {
      setNotice('That action is unavailable or already resolved.')
    } finally {
      setBusy(false)
    }
  }

  const prefs = data?.prefs || { entrance: entrances[0].id, quiet: false, discreet: false }
  const upcoming = reminders.enabled
    ? (data?.activeDates || []).filter(d => d.scheduledFor && d.scheduledFor > (data?.now || 0) - 3600000)
    : []

  return <div className="cafe-hub">
    {!!upcoming.length && <section className="reminder-box" role="status" aria-label="In-app visit reminder">
      <strong>In-app reminder</strong>
      {upcoming.map(d => {
        const preview = formatReminderPreview(d.venue, d.scheduledFor!, reminders.discreet)
        return <p key={d.id}>{preview.title} — {preview.body}</p>
      })}
    </section>}
    <section className="panel">
      <div className="kicker"><Heart size={18} /> Sunbeam City</div>
      <h1>Matches &amp; dates</h1>
      <p>Eligibility, overlapping intentions, age ranges, visibility, and blocks run before scoring. Your starting entrance stays private.</p>
      <div className="cafe-prefs">
        <label>Your virtual entrance
          <select value={prefs.entrance} disabled={busy} onChange={e => void run({ action: 'prefs', entrance: e.target.value }, 'Entrance updated.')}>
            {entrances.map(ent => <option key={ent.id} value={ent.id}>{ent.name}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={prefs.quiet} disabled={busy} onChange={e => void run({ action: 'prefs', quiet: e.target.checked }, 'Notification preference saved.')} />
          Quiet notifications
        </label>
        <label className="check">
          <input type="checkbox" checked={prefs.discreet} disabled={busy} onChange={e => void run({ action: 'prefs', discreet: e.target.checked }, 'Preview privacy saved.')} />
          Discreet previews
        </label>
      </div>
      <p role="status">{notice}</p>
    </section>

    {!!data?.activeDates.length && <section className="panel">
      <h2>Active dates</h2>
      {data.activeDates.map(d => <article className="rec-card" key={d.id}>
        <div className="rec-meta">
          <strong>{d.person?.name || 'Private partner'}</strong>
          <span className="pill good"><Coffee size={14} /> {d.venue === 'beach' ? 'Sunset Beach' : d.cafeName}</span>
          <span className="pill">{modeLabel(d.meetingMode)}</span>
        </div>
        <div className="tools">
          <a className="cta" href={'#cafe/' + d.id}><Coffee size={16} /> Enter {d.venue === 'beach' ? 'beach' : 'café'}</a>
          <button disabled={busy} onClick={() => void run({ action: 'leave', dateId: d.id }, 'Date ended.')}>End date</button>
        </div>
      </article>)}
    </section>}

    {!!data?.completedDates?.length && <section className="panel">
      <h2>Completed visits</h2>
      {data.completedDates.map(d => <article className="rec-card" key={d.id}>
        <div className="rec-meta">
          <strong>{d.person?.name || 'Private partner'}</strong>
          <span className="pill good">Completed</span>
          {d.outcome === 'meet_again' && <span className="pill good">Mutual: Meet again</span>}
          {d.outcome === 'stay_friends' && <span className="pill good">Mutual: Stay friends</span>}
        </div>
        <div className="tools">
          <a className="cta secondary" href={'#cafe/' + d.id}>Review choices &amp; schedule</a>
        </div>
      </article>)}
    </section>}

    {!!(data?.incomingInvites.length || data?.outgoingInvites.length) && <section className="panel">
      <h2>Date invitations</h2>
      {data?.incomingInvites.map(inv => <article className="rec-card" key={inv.id}>
        <div className="rec-meta">
          <strong>{inv.person?.name || 'Resident'}</strong>
          <span className="pill">{modeLabel(inv.meetingMode)}</span>
          <span className="pill">Incoming</span>
          <span>Expires {new Date(inv.expiresAt).toLocaleString()}</span>
        </div>
        <p>Accepting picks the nearest café with the shortest longest trip and opens your private two-seat room.</p>
        <div className="tools">
          <button className="cta" disabled={busy} onClick={() => void run({ action: 'accept', id: inv.id, entrance: prefs.entrance }, 'Invitation accepted. Your private room is ready.')}><Check size={16} /> Accept</button>
          <button disabled={busy} onClick={() => void run({ action: 'decline', id: inv.id }, 'Invitation declined.')}>Decline</button>
        </div>
      </article>)}
      {data?.outgoingInvites.map(inv => <article className="rec-card" key={inv.id}>
        <div className="rec-meta">
          <strong>{inv.person?.name || 'Resident'}</strong>
          <span className="pill">{modeLabel(inv.meetingMode)}</span>
          <span className="pill">Waiting for reply</span>
          <span>Expires {new Date(inv.expiresAt).toLocaleString()}</span>
        </div>
        <div className="tools">
          <button disabled={busy} onClick={() => void run({ action: 'cancel', id: inv.id }, 'Invitation cancelled.')}>Cancel</button>
        </div>
      </article>)}
    </section>}

    {!!(data?.incomingFriends.length || data?.outgoingFriends.length) && <section className="panel">
      <h2>Friend requests</h2>
      {data?.incomingFriends.map(fr => <article className="rec-card" key={fr.id}>
        <div className="rec-meta"><strong>{fr.person?.name || 'Resident'}</strong><span className="pill">Friend request</span></div>
        <div className="tools">
          <button className="cta" disabled={busy} onClick={() => void run({ action: 'friendAccept', id: fr.id }, 'Friend request accepted.')}>Accept</button>
          <button disabled={busy} onClick={() => void run({ action: 'friendDecline', id: fr.id }, 'Friend request declined.')}>Decline</button>
        </div>
      </article>)}
      {data?.outgoingFriends.map(fr => <article className="rec-card" key={fr.id}>
        <div className="rec-meta"><strong>{fr.person?.name || 'Resident'}</strong><span className="pill">Sent</span></div>
        <div className="tools">
          <button disabled={busy} onClick={() => void run({ action: 'friendCancel', id: fr.id }, 'Friend request cancelled.')}>Cancel</button>
        </div>
      </article>)}
    </section>}

    <section className="panel">
      <h2>Recommended for you</h2>
      {!data && <p>Checking compatible residents…</p>}
      {data && !data.items.length && <div className="empty">No compatible visible residents yet. Invite a friend or adjust your preferences.</div>}
      {data?.items.map((item: Recommendation) => <article className="rec-card" key={item.id}>
        <div className="person-head">
          {item.avatar ? <Portrait avatar={item.avatar} trait="" /> : <Heart size={28} />}
          <div>
            <h3>{item.name}</h3>
            <div className="rec-meta">
              <span className="pill score">{item.score === null ? 'Activity match' : `Match ${Math.round(item.score * 100)}%`}</span>
              <span className="pill">{modeLabel(item.meetingMode)}</span>
              {!item.realWorldAllowed && <span className="pill">Virtual only</span>}
              {item.online && <span className="pill good">Online</span>}
              {item.mutual && <span className="pill good"><Sparkles size={13} /> Mutual interest</span>}
              {item.friendState === 'friends' && <span className="pill good">Friends</span>}
            </div>
          </div>
        </div>
        {item.pronouns && <p>{item.pronouns}{item.gender ? ' · ' + item.gender : ''}</p>}
        <ul className="reasons">
          {item.reasons.map(r => <li key={r}>{r}</li>)}
          {item.suggestedActivity && <li>Idea: {item.suggestedActivity}</li>}
        </ul>
        <div className="tools">
          <button disabled={busy} onClick={() => void run({ action: item.interested ? 'unlike' : 'like', target: item.id }, item.interested ? 'Interest removed.' : 'Interest recorded.')}>
            <Heart size={15} /> {item.interested ? 'Remove interest' : 'Interested'}
          </button>
          {item.friendState === 'none' && <button disabled={busy} onClick={() => void run({ action: 'friendRequest', target: item.id }, 'Friend request sent.')}>
            <UserPlus size={15} /> Add friend
          </button>}
          {item.activeDateId ? <a className="cta" href={'#cafe/' + item.activeDateId}><Coffee size={15} /> Open date</a> :
            !item.inviteId && <button className="cta" disabled={busy} onClick={() => void run({ action: 'invite', target: item.id, entrance: prefs.entrance }, 'Café invitation sent.')}>
              <Coffee size={15} /> Invite to {item.meetingMode}
            </button>}
        </div>
      </article>)}
    </section>

    <section className="panel">
      <h2>{prefs.quiet ? <><BellOff size={18} /> Quiet notifications</> : 'Notifications'}</h2>
      {!data?.notifications.length ? <p>No updates yet.</p> :
        <ul className="cafe-notice">
          {data.notifications.map(n => <li key={n.id} className={n.quiet ? 'quiet' : ''}>
            <span>{n.text}</span>
            <time>{new Date(n.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          </li>)}
        </ul>}
    </section>
  </div>
}

export function Cafe({ id }: { id: string }) {
  const [canRender] = useState(webGL)
  const [room, setRoom] = useState<EnterPayload | null>(null)
  const [myId, setMyId] = useState('')
  const [venue, setVenue] = useState<VenueKind>('cafe')
  const [poses, setPoses] = useState<Record<string, Pose>>({})
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [activities, setActivities] = useState<ActivitiesState>(emptyActivities)
  const [memory, setMemory] = useState<MemoryView | null>(null)
  const [muralVisible, setMuralVisible] = useState(false)
  const [muralDrawing, setMuralDrawing] = useState<number[] | null>(null)
  const [completedBy, setCompletedBy] = useState<Record<string, number>>({})
  const [myChoice, setMyChoice] = useState<PostChoice | null>(null)
  const [postOutcome, setPostOutcome] = useState<PostOutcome>('pending')
  const [onlineIds, setOnlineIds] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<ActivityKind>('napkin')
  const [draft, setDraft] = useState('')
  const [draftId, setDraftId] = useState(makeUuid)
  const [status, setStatus] = useState('Opening your private room…')
  const [conn, setConn] = useState<'Connecting' | 'Live' | 'Offline'>('Connecting')
  const [historyDelayed, setHistoryDelayed] = useState(false)
  const [toast, setToast] = useState('')
  const [closed, setClosed] = useState(false)
  const [showQuiet, setShowQuiet] = useState(false)
  const [quietDismissed, setQuietDismissed] = useState(false)
  const closedRef = useRef(false)
  const entryVersion = useRef(0)
  const lastActivityRef = useRef(Date.now())
  const matchRef = useRef<string>('')
  const socketRef = useRef<NonNullable<Awaited<ReturnType<typeof getLiveSocket>>>['socket'] | null>(null)
  const logRef = useRef<HTMLDivElement>(null)

  function clearPrivate(message: string) {
    closedRef.current = true
    entryVersion.current++
    setRoom(null); setMessages([]); setPoses({}); setOnlineIds([])
    setMemory(null); setMuralVisible(false); setMuralDrawing(null)
    setClosed(true); setConn('Offline'); setStatus(message)
  }

  function applySessionSnapshot(snap: Partial<EnterPayload>) {
    if (snap.venue) setVenue(snap.venue)
    if (snap.activities) setActivities(snap.activities)
    if (snap.memory !== undefined) setMemory(snap.memory)
    if (snap.muralVisible !== undefined) setMuralVisible(snap.muralVisible)
    if (snap.muralDrawing !== undefined) setMuralDrawing(snap.muralDrawing)
    if (snap.completedBy) setCompletedBy(snap.completedBy)
    if (snap.myChoice !== undefined) setMyChoice(snap.myChoice)
    if (snap.postOutcome) setPostOutcome(snap.postOutcome)
    if (snap.lastActivityAt) { lastActivityRef.current = Date.now() }
  }

  function isAuthFailure(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    const { status, message } = err as { status?: number; message?: string }
    return status === 401 || status === 403 || status === 404 ||
      message === 'Access denied' || message === 'Session ended'
  }

  async function refreshHistory() {
    if (document.hidden || closedRef.current) return
    try {
      const res = await cafeRpc<Partial<EnterPayload> & { messages: ChatMessage[]; poses: Record<string, Pose>; state: string }>({ action: 'history', dateId: id })
      if (res.state !== 'active' && res.state !== 'completed') { clearPrivate('This date has ended.'); return }
      if (closedRef.current) return
      setHistoryDelayed(false)
      setMessages(prev => mergeMessages(prev, res.messages || []))
      applySessionSnapshot(res)
    } catch (err) {
      if (isAuthFailure(err)) clearPrivate('This date is unavailable or you do not have access.')
      // History retries over HTTP independently of the live match socket.
      else setHistoryDelayed(true)
    }
  }

  function disconnectRoom(socket: NonNullable<typeof socketRef.current>) {
    resetSocket(socket)
    if (socketRef.current !== socket) return
    socketRef.current = null
    matchRef.current = ''
    setOnlineIds([])
    setConn('Offline')
    setToast('Connection paused. Reconnect to resume live sync.')
  }

  function enterRoom() {
    if (document.hidden || closedRef.current) return
    return openRoom(++entryVersion.current, true)
  }

  async function openRoom(version: number, canRetry: boolean): Promise<void> {
    const stale = () => version !== entryVersion.current || closedRef.current || document.hidden
    setConn('Connecting')
    try {
      const me = await accountRpc<Account>({ action: 'self' })
      if (stale()) return
      const entered = await cafeRpc<EnterPayload>({ action: 'enter', dateId: id })
      if (stale()) return
      const live = await getLiveSocket()
      if (stale()) return
      if (!live) {
        setRoom(entered); setMyId(me.id); setPoses(entered.poses || {})
        setMessages(entered.messages || []); applySessionSnapshot(entered)
        setConn('Offline'); setStatus('Offline — reconnect to sync live updates.'); return
      }
      live.socket.onmatchdata = msg => {
        if (stale() || socketRef.current !== live.socket || msg.match_id !== matchRef.current) return
        const payload = safeDecode(msg.data)
        if (msg.op_code === cafeOpcodes.pose) {
          setPoses(prev => ({ ...prev, [payload.userId]: payload.pose }))
        } else if (msg.op_code === cafeOpcodes.chat && payload.message) {
          setMessages(prev => mergeMessages(prev, [payload.message]))
          lastActivityRef.current = Date.now(); setShowQuiet(false); setQuietDismissed(false)
          if (!entered.prefs.quiet && payload.message.from !== me.id) {
            setToast(entered.prefs.discreet ? 'New DateE activity' : `New note from ${entered.partner.name}`)
          }
        } else if (msg.op_code === cafeOpcodes.activity && payload.activities) {
          setActivities(payload.activities)
          lastActivityRef.current = Date.now(); setShowQuiet(false); setQuietDismissed(false)
        } else if (msg.op_code === cafeOpcodes.state) {
          if (payload.venue) setVenue(payload.venue)
          if (payload.poses) setPoses(payload.poses)
          if (payload.completedBy) setCompletedBy(payload.completedBy)
          if (payload.memoryChanged || payload.postChanged) void refreshHistory()
        } else if (msg.op_code === cafeOpcodes.presence) {
          setOnlineIds(payload.online || [])
          if (payload.poses) setPoses(payload.poses)
        } else if (msg.op_code === cafeOpcodes.closed) {
          clearPrivate('This date is no longer available.')
        }
      }
      socketRef.current = live.socket
      live.socket.ondisconnect = () => disconnectRoom(live.socket)
      matchRef.current = entered.matchId
      const joined = await live.socket.joinMatch(entered.matchId)
      if (stale() || socketRef.current !== live.socket) return
      matchRef.current = joined.match_id
      setMyId(me.id); setRoom(entered); setPoses(entered.poses || {})
      setMessages(prev => mergeMessages(prev, entered.messages || []))
      applySessionSnapshot(entered)
      lastActivityRef.current = Date.now()
      setClosed(false); closedRef.current = false
      setHistoryDelayed(false); setToast('')
      setConn('Live'); setStatus('')
    } catch (err) {
      if (stale()) return
      if (isAuthFailure(err)) {
        clearPrivate('This date is unavailable or you do not have access.')
        return
      }
      // Revalidate through enter before retrying a missed or expired match join.
      if (canRetry && navigator.onLine) {
        setStatus('Connection interrupted. Trying again…')
        await new Promise(resolve => window.setTimeout(resolve, 1000))
        if (!stale()) return openRoom(version, false)
        return
      }
      setConn('Offline'); setOnlineIds([])
      setStatus('Could not connect to the date. Reconnect to try again.')
      setToast('Host unavailable — reconnect to resume live sync.')
    }
  }

  useEffect(() => {
    void enterRoom()
    const check = setInterval(() => void refreshHistory(), 3000)
    const onHide = () => {
      if (document.hidden) { setMessages([]); setToast(''); setMuralDrawing(null) }
      else if (!closedRef.current) void enterRoom()
    }
    const onPageHide = () => { setRoom(null); setMessages([]); setMuralDrawing(null) }
    const onOffline = () => {
      entryVersion.current++
      setConn('Offline'); setOnlineIds([])
      setStatus('Offline. Reconnect to open your date.')
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', enterRoom)
    window.addEventListener('offline', onOffline)
    return () => {
      entryVersion.current++
      clearInterval(check)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', enterRoom)
      window.removeEventListener('offline', onOffline)
      if (socketRef.current && matchRef.current) {
        socketRef.current.leaveMatch(matchRef.current).catch(() => {})
      }
      socketRef.current = null
      matchRef.current = ''
    }
  }, [id])

  useEffect(() => {
    if (!room) return
    const tick = setInterval(() => {
      if (quietDismissed || document.hidden || closedRef.current) return
      if (Date.now() - lastActivityRef.current >= (room.quietMs || 60000)) setShowQuiet(true)
    }, 500)
    return () => clearInterval(tick)
  }, [room, quietDismissed])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [messages.length])

  function sendPose(next: Pose) {
    const socket = socketRef.current
    if (!socket || !matchRef.current || conn !== 'Live' || closedRef.current) return
    setPoses(prev => ({ ...prev, [myId]: next }))
    void socket.sendMatchState(matchRef.current, cafeOpcodes.pose, JSON.stringify(next)).catch(() => disconnectRoom(socket))
  }

  async function sendChat(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text || !room) return
    try {
      const res = await cafeRpc<{ message: ChatMessage }>({ action: 'send', dateId: id, text, clientMsgId: draftId })
      setMessages(prev => mergeMessages(prev, [res.message]))
      lastActivityRef.current = Date.now(); setShowQuiet(false); setQuietDismissed(false)
      setDraft(''); setDraftId(makeUuid())
    } catch {
      setToast('Message could not be delivered. Check access or reconnect.')
    }
  }

  async function sendActivity(cmd: ActivityCommand) {
    try {
      const res = await cafeRpc<{ activities: ActivitiesState }>({ action: 'activity', dateId: id, clientActionId: makeUuid(), cmd })
      setActivities(res.activities)
      lastActivityRef.current = Date.now(); setShowQuiet(false); setQuietDismissed(false)
    } catch { setToast('Activity update unavailable.') }
  }

  async function switchVenue(nextVenue: VenueKind) {
    try {
      const res = await cafeRpc<{ venue: VenueKind; poses: Record<string, Pose> }>({ action: 'venue', dateId: id, venue: nextVenue })
      setVenue(res.venue); setPoses(res.poses)
    } catch { setToast('Could not change location.') }
  }

  if (!room) {
    return <section className="panel narrow">
      <h1>{closed ? 'Date unavailable' : 'Private date'}</h1>
      <p role="status">{status}</p>
      <a className="cta" href="#matches"><ArrowLeft size={16} /> Back to matches</a>
    </section>
  }

  const otherId = room.date.from === myId ? room.date.to : room.date.from
  const myPose = poses[myId] || { x: venue === 'beach' ? -1.4 : room.scene.entrance.x - 0.9, z: venue === 'beach' ? 2.2 : -5, yaw: 0, seat: null, gesture: 'None', reaction: 'None', gestureAt: 0, updatedAt: 0 }
  const partnerPose = poses[otherId]
  const myLastMsg = [...messages].reverse().find(m => m.from === myId)?.text
  const partnerLastMsg = [...messages].reverse().find(m => m.from === otherId)?.text
  const partnerOnline = onlineIds.includes(otherId)
  const sit = (seat: number) => sendPose({
    ...myPose, seat, x: room.scene.seats[seat].x, z: room.scene.seats[seat].z,
    yaw: room.scene.seats[seat].yaw, updatedAt: Date.now()
  })
  const stand = () => sendPose({ ...myPose, seat: null, x: room.scene.entrance.x, z: -5, updatedAt: Date.now() })
  const seatTakenByPartner = (s: number) => partnerPose?.seat === s
  const venueTitle = venue === 'beach' ? 'Sunset Beach' : room.cafe.name

  return <div className="cafe-grid" data-desktop={isDesktopApp()||undefined} data-match-id={matchRef.current} data-cafe={room.cafe.id} data-venue={venue} data-conn={conn}>
    <div className="cafe-stage">
      {canRender ? <Suspense fallback={<p className="fallback-room">Opening {venueTitle}…</p>}>
        {venue === 'beach' ? <BeachStage
          myId={myId}
          myAvatar={room.myAvatar || readAvatar()}
          partnerName={room.partner.name || 'Partner'}
          partnerAvatar={room.partner.avatar || defaultAvatar}
          myPose={myPose}
          partnerPose={partnerPose}
          myBubble={myLastMsg}
          partnerBubble={partnerLastMsg}
          partnerOnline={partnerOnline}
          sandcastle={activities.sandcastle}
          muralDrawing={muralVisible ? muralDrawing : null}
          live={conn === 'Live'}
          onMove={sendPose}
        /> : <CafeStage
          bloom={room.cafe.id==='bloom'}
          scene={room.scene}
          myId={myId}
          myAvatar={room.myAvatar || readAvatar()}
          partnerName={room.partner.name || 'Partner'}
          partnerAvatar={room.partner.avatar || defaultAvatar}
          myPose={myPose}
          partnerPose={partnerPose}
          myBubble={myLastMsg}
          partnerBubble={partnerLastMsg}
          partnerOnline={partnerOnline}
          live={conn === 'Live'}
          onMove={sendPose}
        />}
      </Suspense> : <div className="fallback-room">
        <h2>{venueTitle} (text view)</h2>
        <p>You: {venue === 'beach' ? `(${myPose.x.toFixed(1)}, ${myPose.z.toFixed(1)})` : myPose.seat !== null ? `Seat ${myPose.seat + 1}` : `(${myPose.x.toFixed(1)}, ${myPose.z.toFixed(1)})`} · Gesture: {myPose.gesture} · Reaction: {myPose.reaction}</p>
        <p>{room.partner.name}: {partnerOnline ? 'Here' : 'Offline'} · {venue === 'cafe' && partnerPose?.seat !== null && partnerPose?.seat !== undefined ? `Seat ${partnerPose.seat + 1}` : 'Exploring'} · Gesture: {partnerPose?.gesture || 'None'} · Reaction: {partnerPose?.reaction || 'None'}</p>
        {muralVisible && muralDrawing && <MuralPreview drawing={muralDrawing} label="Pair-only mural" />}
      </div>}
      <div className="cafe-hud">
        <div>{venue === 'beach' ? <Sunset size={15} /> : <Coffee size={15} />} {venueTitle} · {conn}</div>
        <div>{room.partner.name}{partnerOnline ? ' · Here' : ' · Away'}</div>
      </div>
      {canRender && <Pad />}
    </div>

    <aside className="cafe-panel">
      <div>
        <a className="textLink" href="#matches"><ArrowLeft size={15} /> Back to matches</a>
        <h1>{venueTitle}</h1>
        <div className="rec-meta" style={{ marginTop: 6 }}>
          <span className="pill">{modeLabel(room.date.meetingMode)}</span>
          {!room.date.realWorldAllowed && <span className="pill">Virtual only</span>}
        </div>
        <small>Private space for you and {room.partner.name}</small>
      </div>

      <div className="venue-bar cafe-controls" aria-label="Venue switcher">
        <button type="button" aria-pressed={venue === 'cafe'} onClick={() => void switchVenue('cafe')}><Coffee size={14} /> {room.cafe.name}</button>
        <button type="button" aria-pressed={venue === 'beach'} onClick={() => void switchVenue('beach')}><Sunset size={14} /> Sunset Beach</button>
      </div>

      {conn !== 'Live' && <button className="cta secondary" onClick={() => void enterRoom()}><RefreshCw size={15} /> Reconnect</button>}
      {historyDelayed && conn === 'Live' && <div role="status">Chat history delayed. Retrying...</div>}
      {toast && <div className="cafe-toast" role="status">{toast}</div>}
      {showQuiet && !quietDismissed && <div className="quiet-prompt" role="status">
        <strong>Quiet for a moment — want an optional spark?</strong>
        <span>No message is sent automatically. You can sketch a constellation, try the mystery, or ignore this.</span>
        <div className="tools" style={{ margin: 0 }}>
          <button type="button" onClick={() => { setActiveTab('napkin'); setShowQuiet(false) }}>Open napkin</button>
          <button type="button" onClick={() => { setActiveTab('mystery'); setShowQuiet(false) }}>Open mystery</button>
          <button type="button" onClick={() => { setShowQuiet(false); setQuietDismissed(true) }}>Dismiss</button>
        </div>
      </div>}

      {venue === 'cafe' && <div className="cafe-controls" aria-label="Seating controls">
        {isDesktopApp() && <WalkControls room action={cmd => {
          if (myPose.seat !== null) {
            if (cmd !== 'sit') stand()
          } else if (cmd !== 'stand') {
            const seat = [0, 1].find(s => !seatTakenByPartner(s))
            if (seat !== undefined) sit(seat)
          }
        }}/>}
        {[0, 1].map(seat => <button key={seat}
          aria-pressed={myPose.seat === seat}
          disabled={conn !== 'Live' || seatTakenByPartner(seat)}
          onClick={() => sit(seat)}>
          Sit seat {seat + 1}
        </button>)}
        {myPose.seat !== null && <button disabled={conn !== 'Live'} onClick={stand}>Stand up</button>}
      </div>}

      <div className="cafe-controls" aria-label="Gestures">
        {gestures.filter(g => g !== 'None').map(g => <button key={g} disabled={conn !== 'Live'}
          aria-pressed={myPose.gesture === g}
          onClick={() => sendPose({ ...myPose, gesture: myPose.gesture === g ? 'None' : g, gestureAt: Date.now(), updatedAt: Date.now() })}>
          {g}
        </button>)}
      </div>

      <div className="cafe-controls" aria-label="Reactions">
        {reactions.filter(r => r !== 'None').map(r => <button key={r} disabled={conn !== 'Live'}
          aria-pressed={myPose.reaction === r}
          onClick={() => sendPose({ ...myPose, reaction: myPose.reaction === r ? 'None' : r, updatedAt: Date.now() })}>
          {reactionGlyphs[r]} {r}
        </button>)}
      </div>

      <div className="cafe-log" ref={logRef} role="log" aria-live="polite" aria-label="Private café chat">
        {!messages.length && <p>Say hello or pick a conversation starter below.</p>}
        {messages.map(m => <div key={m.id} className={'cafe-msg ' + (m.from === myId ? 'mine' : '')}>
          <span>{m.text}</span>
          <time>{m.from === myId ? 'You' : room.partner.name} · {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
        </div>)}
      </div>

      <div className="cafe-starters" aria-label="Conversation starters">
        {starters.slice(0, 3).map(s => <button type="button" key={s} onClick={() => { setDraft(s); setDraftId(makeUuid()) }}>{s}</button>)}
      </div>

      <form className="cafe-form" onSubmit={sendChat}>
        <input aria-label="Private message" maxLength={500} required value={draft}
          onChange={e => { setDraft(e.target.value); setDraftId(makeUuid()) }} placeholder="Write a private message…" />
        <button type="submit" aria-label="Send message"><Send size={16} /></button>
      </form>

      <ActivityPanel
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activities={activities}
        myClues={room.myClues}
        currentDateId={id}
        memory={memory}
        muralVisible={muralVisible}
        onAction={sendActivity}
        onPropose={async () => { await cafeRpc({ action: 'memoryPropose', dateId: id }); await refreshHistory() }}
        onApprove={async () => { await cafeRpc({ action: 'memoryApprove', dateId: id }); await refreshHistory() }}
        onWithdraw={async () => { await cafeRpc({ action: 'memoryWithdraw', dateId: id }); await refreshHistory() }}
      />

      <PostDatePanel
        myId={myId}
        serverNow={room.now}
        completedBy={completedBy}
        myChoice={myChoice}
        outcome={postOutcome}
        onConfirmComplete={async () => { await cafeRpc({ action: 'confirmComplete', dateId: id }); await refreshHistory() }}
        onPostChoice={async choice => { const res = await cafeRpc<{ myChoice: PostChoice; outcome: PostOutcome }>({ action: 'postChoice', dateId: id, choice }); setMyChoice(res.myChoice); setPostOutcome(res.outcome) }}
        onSchedule={async (nextVenue, whenMs) => {
          try {
            const res = await cafeRpc<{ date: DateInviteView }>({ action: 'schedule', dateId: id, venue: nextVenue, scheduledFor: whenMs })
            markMilestone(); setHasScheduledDate(true)
            location.hash = 'cafe/' + res.date.id
          } catch { setToast('Pick a future time to schedule your next visit.') }
        }}
      />

      <div className="tools">
        <button onClick={async () => { await cafeRpc({ action: 'leave', dateId: id }); clearPrivate('You left the date.') }}>
          <LogOut size={15} /> Leave date
        </button>
        <button onClick={async () => { await accountRpc({ action: 'block', target: otherId }); clearPrivate('Blocked. Access removed.') }}>
          <ShieldBan size={15} /> Block
        </button>
      </div>
    </aside>
  </div>
}
