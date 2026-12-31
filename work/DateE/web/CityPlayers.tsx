import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Eye, EyeOff, Heart, LockKeyhole, UserRound, Users, X } from 'lucide-react'
import { Mesh, MeshStandardMaterial } from 'three'
import { create } from 'zustand'
import {
  avatarKey, CITY_HEARTBEAT_MS, CITY_NEARBY_RADIUS, CITY_SEND_INTERVAL_MS,
  cityMultiplayerMode, cityOpcodes, type CityPlayer, type CityPose, type NearbyPlayerDetails
} from '../shared/city_presence'
import { bloomVisitor } from './bloomVisitor'
import { stepAngle } from './camera'
import { readAvatar } from './draft'
import { Portrait } from './Portrait'
import { cityRpc, connect, getLiveSocket, hasAuthHint, useVisit } from './session'

type PresenceUi = {
  online: number
  hidden: boolean
  live: boolean
  matchId: string | null
  nearbySlot: string | null
  nearbySlots: string[]
  setHidden: (hidden: boolean) => void
  selectNearby: (slot: string) => void
}

let toggleHandler: ((hidden: boolean) => void) | undefined
let activeOwner = 0

export const useCityPresence = create<PresenceUi>(() => ({
  online: 0,
  hidden: false,
  live: false,
  matchId: null,
  nearbySlot: null,
  nearbySlots: [],
  setHidden: (hidden: boolean) => {
    useCityPresence.setState({ hidden })
    toggleHandler?.(hidden)
  },
  selectNearby: (slot: string) => {
    useCityPresence.setState({ nearbySlot: slot })
  }
}))

type RemoteAvatar = {
  slot: string
  lookKey: string
  visitor: ReturnType<typeof bloomVisitor>
  target: CityPose
  x: number
  y: number
  z: number
  yaw: number
  stride: number
}

function decode(data: Uint8Array | string | undefined): Record<string, unknown> | null {
  if (!data) return null
  try {
    const text = typeof data === 'string' ? data : new TextDecoder().decode(data)
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
}

function disposeVisitor(v: ReturnType<typeof bloomVisitor>) {
  v.body.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    obj.geometry.dispose()
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of mats) {
      if (m instanceof MeshStandardMaterial) {
        m.map?.dispose()
        m.dispose()
      } else {
        m.dispose()
      }
    }
  })
}

export function CityPlayers({
  getPose,
  shiftX = 0,
  reduced = false
}: {
  getPose: () => { x: number; y: number; z: number; yaw: number; walking: boolean }
  shiftX?: number
  reduced?: boolean
}) {
  const { scene, invalidate } = useThree()
  const remotesRef = useRef<Map<string, RemoteAvatar>>(new Map())
  const poseRef = useRef(getPose)
  poseRef.current = getPose
  const lastSendRef = useRef({ at: 0, x: Infinity, y: Infinity, z: Infinity, yaw: Infinity, walking: false })
  const socketRef = useRef<NonNullable<Awaited<ReturnType<typeof getLiveSocket>>>['socket'] | null>(null)
  const matchRef = useRef<string | null>(null)
  const shiftRef = useRef(shiftX)
  shiftRef.current = shiftX
  const nearbyKeyRef = useRef('')
  const signedIn = useVisit(s => s.signedIn)

  useEffect(() => {
    const mode = cityMultiplayerMode(signedIn, hasAuthHint())
    if (mode !== 'join') {
      useCityPresence.setState({ online: 0, live: false, matchId: null, nearbySlot: null, nearbySlots: [] })
      if (mode === 'verify') void connect()
      return
    }
    let alive = true
    const myOwner = ++activeOwner
    const remotes = remotesRef.current
    let myHandler: NonNullable<typeof socketRef.current>['onmatchdata'] | undefined

    const upsert = (p: CityPlayer) => {
      if (!p || typeof p.slot !== 'string') return
      const look = avatarKey(p.avatar)
      const existing = remotes.get(p.slot)
      if (existing) {
        existing.target = p
        if (existing.lookKey !== look) {
          scene.remove(existing.visitor.body)
          disposeVisitor(existing.visitor)
          const next = bloomVisitor(p.avatar)
          next.body.position.set(existing.x + shiftRef.current, existing.y + 0.035, existing.z)
          next.body.rotation.y = existing.yaw
          scene.add(next.body)
          existing.visitor = next
          existing.lookKey = look
        }
        return
      }
      const visitor = bloomVisitor(p.avatar)
      visitor.body.position.set(p.x + shiftRef.current, p.y + 0.035, p.z)
      visitor.body.rotation.y = p.yaw
      scene.add(visitor.body)
      remotes.set(p.slot, {
        slot: p.slot,
        lookKey: look,
        visitor,
        target: p,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        stride: 0
      })
    }

    const syncCount = () => {
      useCityPresence.setState({ online: remotes.size + 1 })
      invalidate()
    }

    const sendCurrentPose = (force = false) => {
      if (!useVisit.getState().signedIn) return
      const sock = socketRef.current
      const mid = matchRef.current
      if (!sock || !mid) return
      const now = Date.now()
      const cur = poseRef.current()
      const last = lastSendRef.current
      const moved =
        Math.abs(cur.x - last.x) > 0.02 ||
        Math.abs(cur.y - last.y) > 0.02 ||
        Math.abs(cur.z - last.z) > 0.02 ||
        Math.abs(cur.yaw - last.yaw) > 0.02 ||
        cur.walking !== last.walking
      if (!force && (!moved || now - last.at < CITY_SEND_INTERVAL_MS) && now - last.at < CITY_HEARTBEAT_MS) return
      lastSendRef.current = { at: now, ...cur }
      const payload: CityPose = {
        x: cur.x,
        y: cur.y,
        z: cur.z,
        yaw: cur.yaw,
        walking: cur.walking,
        avatar: readAvatar()
      }
      void sock.sendMatchState(mid, cityOpcodes.state, JSON.stringify(payload)).catch(() => {})
    }

    toggleHandler = (hidden: boolean) => {
      if (!useVisit.getState().signedIn) return
      void cityRpc({ action: 'visibility', hidden }).catch(() => {})
      if (socketRef.current && matchRef.current) {
        void socketRef.current.sendMatchState(matchRef.current, cityOpcodes.hidden, JSON.stringify({ hidden })).catch(() => {})
      }
    }

    const join = async () => {
      try {
        const joinedRpc = await cityRpc<{ matchId: string; hidden?: boolean }>({ action: 'join' })
        if (!alive || !joinedRpc?.matchId) return
        const live = await getLiveSocket()
        if (!alive || !live) return
        myHandler = msg => {
          if (msg.match_id !== matchRef.current) return
          const payload = decode(msg.data)
          if (!payload) return
          if (msg.op_code === cityOpcodes.presence && Array.isArray(payload.players)) {
            const incoming = payload.players as CityPlayer[]
            const keep = new Set(incoming.map(p => p.slot))
            for (const [slot, r] of remotes.entries()) {
              if (!keep.has(slot)) {
                scene.remove(r.visitor.body)
                disposeVisitor(r.visitor)
                remotes.delete(slot)
              }
            }
            for (const p of incoming) upsert(p)
            syncCount()
          } else if (msg.op_code === cityOpcodes.state && payload.player) {
            upsert(payload.player as CityPlayer)
            syncCount()
          } else if (msg.op_code === cityOpcodes.leave && typeof payload.slot === 'string') {
            const r = remotes.get(payload.slot)
            if (r) {
              scene.remove(r.visitor.body)
              disposeVisitor(r.visitor)
              remotes.delete(payload.slot)
              syncCount()
            }
          }
        }
        live.socket.onmatchdata = myHandler
        const joined = await live.socket.joinMatch(joinedRpc.matchId)
        if (!alive || activeOwner !== myOwner) {
          if (activeOwner !== myOwner) return
          void live.socket.leaveMatch(joined.match_id).catch(() => {})
          return
        }
        socketRef.current = live.socket
        matchRef.current = joined.match_id
        useCityPresence.setState({
          hidden: Boolean(joinedRpc.hidden),
          live: true,
          matchId: joined.match_id,
          online: remotes.size + 1
        })
        sendCurrentPose(true)
      } catch {
        if (alive) useCityPresence.setState({ live: false, matchId: null, nearbySlot: null, nearbySlots: [] })
      }
    }

    void join()
    const timer = window.setInterval(() => sendCurrentPose(false), CITY_SEND_INTERVAL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
      toggleHandler = undefined
      const sock = socketRef.current
      const mid = matchRef.current
      if (sock && mid) {
        if (sock.onmatchdata === myHandler) sock.onmatchdata = () => {}
        if (activeOwner === myOwner) void sock.leaveMatch(mid).catch(() => {})
      }
      socketRef.current = null
      matchRef.current = null
      for (const r of remotes.values()) {
        scene.remove(r.visitor.body)
        disposeVisitor(r.visitor)
      }
      remotes.clear()
      nearbyKeyRef.current = ''
      if (activeOwner === myOwner) {
        useCityPresence.setState({ online: 0, live: false, matchId: null, nearbySlot: null, nearbySlots: [] })
      }
    }
  }, [scene, invalidate, signedIn])

  useFrame((_, rawDt) => {
    if (!remotesRef.current.size) return
    const dt = Math.min(rawDt, 0.09)
    const alpha = reduced ? 1 : 1 - Math.exp(-10 * dt)
    const me = poseRef.current()
    const currentSelected = useCityPresence.getState().nearbySlot
    const nearby: { slot: string; dist: number }[] = []
    let moving = false
    for (const r of remotesRef.current.values()) {
      const dx = r.target.x - r.x
      const dy = r.target.y - r.y
      const dz = r.target.z - r.z
      const dist = Math.hypot(dx, dz)
      if (dist > 6) {
        r.x = r.target.x; r.y = r.target.y; r.z = r.target.z
      } else {
        r.x += dx * alpha; r.y += dy * alpha; r.z += dz * alpha
      }
      r.yaw = stepAngle(r.yaw, r.target.yaw, dt, 10, reduced)
      const isWalking = r.target.walking || dist > 0.08
      if (isWalking || dist > 0.01) moving = true
      if (isWalking && !reduced) r.stride += Math.min(0.65, dt * 7.5)
      const lift = r.visitor.animate(r.stride, isWalking && !reduced, true)
      r.visitor.body.position.set(r.x + shiftRef.current, r.y + 0.035 + lift, r.z)
      r.visitor.body.rotation.y = r.yaw

      const playerDist = Math.hypot(r.x - me.x, r.z - me.z)
      const limit = r.slot === currentSelected ? CITY_NEARBY_RADIUS + 0.7 : CITY_NEARBY_RADIUS
      if (playerDist <= limit) nearby.push({ slot: r.slot, dist: playerDist })
    }

    nearby.sort((a, b) => a.dist - b.dist)
    const slots = nearby.map(n => n.slot)
    const nextSlot = currentSelected && slots.includes(currentSelected) ? currentSelected : (slots[0] ?? null)
    const key = (nextSlot || '') + '|' + slots.join(',')
    if (key !== nearbyKeyRef.current) {
      nearbyKeyRef.current = key
      useCityPresence.setState({ nearbySlot: nextSlot, nearbySlots: slots })
    }
    if (moving) invalidate()
  })

  return null
}

export function CityPresenceBadge({ className = '' }: { className?: string }) {
  const signedIn = useVisit(s => s.signedIn)
  const { online, hidden, live, setHidden } = useCityPresence()
  if (!signedIn || !live) return null
  return <button
    type="button"
    className={'city-presence ' + className}
    aria-pressed={hidden}
    title={hidden ? 'You are hidden in the public city — click to appear' : 'Visible to other players — click to hide'}
    onClick={() => setHidden(!hidden)}
  >
    <Users size={15} />
    <span>{online} online</span>
    {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
  </button>
}

export function NearbyPlayerCard({ className = '' }: { className?: string }) {
  const signedIn = useVisit(s => s.signedIn)
  const { live, matchId, nearbySlot, nearbySlots, selectNearby } = useCityPresence()
  const [details, setDetails] = useState<NearbyPlayerDetails | null>(null)
  const [dismissedSlot, setDismissedSlot] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    if (!nearbySlot) {
      setDismissedSlot(null)
      setDetails(null)
      setStatus('')
      return
    }
    if (!signedIn || !live || !matchId) return
    let active = true
    setStatus('')
    const load = async () => {
      try {
        const res = await cityRpc<NearbyPlayerDetails>({ action: 'inspect', matchId, slot: nearbySlot })
        if (!active) return
        setDetails(res && !res.unavailable ? res : null)
      } catch {
        if (active) setDetails(null)
      }
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 3500)
    return () => { active = false; window.clearInterval(timer) }
  }, [signedIn, live, matchId, nearbySlot])

  if (!signedIn || !live || !nearbySlot || dismissedSlot === nearbySlot || !details) return null

  async function askOnDate() {
    if (!matchId || !nearbySlot || busy) return
    setBusy(true)
    setStatus('')
    try {
      const res = await cityRpc<{ inviteId?: string; duplicate?: boolean }>({ action: 'invite', matchId, slot: nearbySlot })
      setDetails(prev => prev ? { ...prev, canInvite: false, inviteState: 'pending_out', inviteId: res.inviteId, reason: 'Date invitation sent.' } : prev)
      setStatus(res.duplicate ? 'You already have an active invite.' : 'Date invitation sent!')
    } catch {
      setStatus('Could not send invite. Make sure both profiles allow this match.')
    } finally {
      setBusy(false)
    }
  }

  const idx = nearbySlots.indexOf(nearbySlot)
  const nextSlot = nearbySlots.length > 1 ? nearbySlots[(idx + 1) % nearbySlots.length] : null

  return <aside
    className={'nearby-card ' + className}
    aria-label="Nearby player"
    onPointerDown={e => e.stopPropagation()}
  >
    <div className="nearby-head">
      <div className="nearby-avatar">
        {details.avatar ? <Portrait avatar={details.avatar} trait="" /> : <UserRound size={26} />}
      </div>
      <div className="nearby-title">
        <b>{details.name || 'Nearby resident'}</b>
        {details.discoverable ? (
          <small>
            {details.online ? 'Online now' : 'Nearby'}
            {typeof details.compatibility === 'number' ? ` · ${Math.round(details.compatibility * 100)}% match` : ''}
          </small>
        ) : (
          <small><LockKeyhole size={12} /> Private profile</small>
        )}
      </div>
      <button type="button" className="nearby-close" aria-label="Hide nearby player card" onClick={() => setDismissedSlot(nearbySlot)}>
        <X size={16} />
      </button>
    </div>

    {details.discoverable ? (
      <div className="nearby-meta">
        {(details.pronouns || details.gender) && <span>{[details.pronouns, details.gender].filter(Boolean).join(' · ')}</span>}
        {details.occupation && <span>{details.occupation}</span>}
        {details.modes?.length ? <span>{details.modes.join(' · ')}</span> : null}
        {details.interests && <p>{details.interests}</p>}
      </div>
    ) : (
      <p className="nearby-note">{details.reason || 'This resident keeps their profile private.'}</p>
    )}

    <div className="nearby-actions">
      {details.inviteState === 'active' && details.dateId ? (
        <a className="nearby-cta" href={'#cafe/' + details.dateId}><Heart size={15} />Open date</a>
      ) : details.inviteState === 'pending_in' ? (
        <a className="nearby-cta" href="#matches"><Heart size={15} />Reply in Matches</a>
      ) : details.inviteState === 'pending_out' ? (
        <span className="nearby-sent"><Heart size={15} />Invite sent</span>
      ) : details.canInvite ? (
        <button type="button" className="nearby-cta" disabled={busy} onClick={askOnDate}>
          <Heart size={15} />{busy ? 'Sending…' : 'Ask on a date'}
        </button>
      ) : details.discoverable && details.reason ? (
        <span className="nearby-note">{details.reason}</span>
      ) : null}
      {nextSlot && <button type="button" className="nearby-next" onClick={() => selectNearby(nextSlot)}>Next ({nearbySlots.length})</button>}
    </div>
    {status && <p className="nearby-status" role="status">{status}</p>}
  </aside>
}
