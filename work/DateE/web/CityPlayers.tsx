import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Eye, EyeOff, Users } from 'lucide-react'
import { Mesh, MeshStandardMaterial } from 'three'
import { create } from 'zustand'
import {
  avatarKey, CITY_HEARTBEAT_MS, CITY_SEND_INTERVAL_MS, cityOpcodes,
  type CityPlayer, type CityPose
} from '../shared/city_presence'
import { bloomVisitor } from './bloomVisitor'
import { stepAngle } from './camera'
import { readAvatar } from './draft'
import { cityRpc, getLiveSocket, memberKey } from './session'

type PresenceUi = {
  online: number
  hidden: boolean
  live: boolean
  setHidden: (hidden: boolean) => void
}

let toggleHandler: ((hidden: boolean) => void) | undefined
let activeOwner = 0

export const useCityPresence = create<PresenceUi>(() => ({
  online: 0,
  hidden: false,
  live: false,
  setHidden: (hidden: boolean) => {
    useCityPresence.setState({ hidden })
    toggleHandler?.(hidden)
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

  useEffect(() => {
    const isMember = !!localStorage.getItem(memberKey)
    if (!isMember) {
      useCityPresence.setState({ online: 0, live: false })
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
        useCityPresence.setState({ hidden: Boolean(joinedRpc.hidden), live: true, online: remotes.size + 1 })
        sendCurrentPose(true)
      } catch {
        if (alive) useCityPresence.setState({ live: false })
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
      if (activeOwner === myOwner) useCityPresence.setState({ online: 0, live: false })
    }
  }, [scene, invalidate])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.09)
    const alpha = reduced ? 1 : 1 - Math.exp(-10 * dt)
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
    }
    if (moving) invalidate()
  })

  return null
}

export function CityPresenceBadge({ className = '' }: { className?: string }) {
  const { online, hidden, live, setHidden } = useCityPresence()
  if (!live) return null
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
