import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import {
  ArrowLeft, Compass, Copy, Eye, EyeOff, KeyRound, LockKeyhole, MapPin,
  RefreshCw, ShieldCheck, Sparkles, UserPlus, Users, X
} from 'lucide-react'
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, Color,
  DirectionalLight, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial,
  PCFSoftShadowMap, Points, PointsMaterial, ShaderMaterial, Vector3
} from 'three'
import { create } from 'zustand'
import {
  avatarKey, CITY_HEARTBEAT_MS, CITY_SEND_INTERVAL_MS, cityOpcodes,
  type CityPlayer, type CityPose
} from '../shared/city_presence'
import {
  getPremiumPlace, moveInPremiumPlace, placeElevationAt, PREMIUM_PLACES,
  type PlacePartySize, type PremiumPlaceId, type PremiumPlaceSpec
} from '../shared/premiumPlaces'
import { CityLoader } from './cityAssets'
import { bloomVisitor } from './bloomVisitor'
import { createHeading, stepAngle } from './camera'
import { controls } from './controls'
import { applyDestinationPbr, createDestinationPbr } from './destinationPbr'
import { lowData, readAvatar, webGL } from './draft'
import { Pad } from './main'
import { RazorpayTestCheckout, type RazorpayOrderInit } from './RazorpayCheckoutModal'
import { economyRpc, getLiveSocket, memberKey, premiumPlaceRpc, useVisit } from './session'
import { WaterFx } from './WaterFx'
import './premium-place.css'

export type QualityTier = 'low' | 'full' | 'ultra'

export type RoomSummary = {
  id: string
  placeId: PremiumPlaceId
  hostId: string
  hostName: string
  partySize: PlacePartySize
  isHost: boolean
  matchId: string
  inviteCode?: string
  memberIds: string[]
  members: { id: string; name: string; isHost: boolean }[]
  closed: boolean
  createdAt: number
}

const dirs: Record<string, string> = {
  w: 'up', s: 'down', a: 'left', d: 'right',
  arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right'
}

type PlacePresenceState = {
  online: number
  hidden: boolean
  live: boolean
  kicked: boolean
  setHidden: (v: boolean) => void
}
let placeToggle: ((hidden: boolean) => void) | undefined
export const usePlacePresence = create<PlacePresenceState>(() => ({
  online: 0,
  hidden: false,
  live: false,
  kicked: false,
  setHidden: (hidden: boolean) => {
    usePlacePresence.setState({ hidden })
    placeToggle?.(hidden)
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

function disposeVisitor(v: ReturnType<typeof bloomVisitor>) {
  v.body.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    obj.geometry.dispose()
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of mats) {
      if (m instanceof MeshStandardMaterial) m.map?.dispose()
      m.dispose()
    }
  })
}

function parseInviteFromHash(): string {
  const idx = location.hash.indexOf('invite=')
  if (idx < 0) return ''
  return location.hash.slice(idx + 7).split('&')[0].replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
}

function LightShafts({ place, ultra }: { place: PremiumPlaceSpec; ultra: boolean }) {
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uCol: { value: new Color(place.palette.accentGlow) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uCol; varying vec2 vUv;
      void main(){
        float x = sin(vUv.x * 3.14159);
        float y = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
        gl_FragColor = vec4(uCol, x * y * ${ultra ? '0.075' : '0.04'});
      }`
  }), [place.palette.accentGlow, ultra])
  useEffect(() => () => mat.dispose(), [mat])

  const positions: [number, number, number, number, number, number][] =
    place.palette.theme === 'sunset_aegean'
      ? [[6.4, 2.2, 4.2, 0.4, -1.2, 0.25], [-5.8, 2.4, -3.8, 0.35, 1.3, -0.25]]
      : place.palette.theme === 'arctic_aurora'
        ? [[-2.4, 1.9, -7.8, 0.52, 0.1, 0.0], [2.4, 1.9, -7.8, 0.52, -0.1, 0.0], [0, 1.8, -8.2, 0.55, 0, 0]]
        : [[-2.7, 2.1, -4.6, 0.48, 0.18, 0], [0, 2.1, -4.6, 0.48, 0, 0], [2.7, 2.1, -4.6, 0.48, -0.18, 0]]

  return <>
    {positions.map(([x, y, z, rx, ry, rz], i) => (
      <mesh key={i} position={[x, y, z]} rotation={[rx, ry, rz]} material={mat} renderOrder={4}>
        <planeGeometry args={[1.9, 4.6]} />
      </mesh>
    ))}
  </>
}

function SkyAndAtmosphere({ place, tier, reduced }: { place: PremiumPlaceSpec; tier: QualityTier; reduced: boolean }) {
  const low = tier === 'low'
  const ultra = tier === 'ultra'
  const auroraRef = useRef<ShaderMaterial | null>(null)
  const ptsRef = useRef<Points>(null)
  const steamRef = useRef<Points>(null)

  const skyMat = useMemo(() => new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      cTop: { value: new Color(place.palette.skyTop) },
      cMid: { value: new Color(place.palette.skyMid) },
      cHor: { value: new Color(place.palette.skyHorizon) }
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 cTop, cMid, cHor; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.28, h));
        col = mix(col, cTop, smoothstep(0.24, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }`
  }), [place.palette.skyTop, place.palette.skyMid, place.palette.skyHorizon])

  const auroraMat = useMemo(() => {
    if (place.palette.theme !== 'arctic_aurora') return null
    return new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){
          float wave = sin(vUv.x * 16.0 + uTime * 0.45) * 0.5 + 0.5;
          float wave2 = sin(vUv.x * 29.0 - uTime * 0.28) * 0.5 + 0.5;
          float curtain = pow(wave * 0.65 + wave2 * 0.35, 1.5);
          float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.3, vUv.y);
          float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          vec3 green = vec3(0.14, 0.96, 0.64);
          vec3 violet = vec3(0.58, 0.34, 0.98);
          vec3 col = mix(green, violet, smoothstep(0.35, 0.9, vUv.y));
          gl_FragColor = vec4(col, curtain * vert * edge * ${ultra ? '0.82' : '0.68'});
        }`
    })
  }, [place.palette.theme, ultra])

  const softDot = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 32; c.height = 32
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15)
    g.addColorStop(0, 'rgba(255,255,255,1.0)')
    g.addColorStop(0.55, 'rgba(255,255,255,0.65)')
    g.addColorStop(1, 'rgba(255,255,255,0.0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 32, 32)
    const tex = new CanvasTexture(c)
    tex.needsUpdate = true
    return tex
  }, [])

  const particles = useMemo(() => {
    const count = low ? 50 : ultra ? 280 : 180
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 34
      arr[i * 3 + 1] = Math.random() * 14 + 0.5
      arr[i * 3 + 2] = (Math.random() - 0.5) * 30
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(arr, 3))
    const col = place.palette.theme === 'arctic_aurora' ? '#eaf6ff' : place.palette.theme === 'kyoto_dusk' ? '#ffb7cb' : '#ffe2a8'
    const mat = new PointsMaterial({ map: softDot, color: col, size: place.palette.theme === 'arctic_aurora' ? 0.16 : 0.20, transparent: true, opacity: 0.82, depthWrite: false })
    return { geo, mat }
  }, [place.palette.theme, low, ultra, softDot])

  // Rising steam/smoke wisps (Bloom Café coffee-steam pattern!)
  const steam = useMemo(() => {
    if (low) return null
    const count = ultra ? 48 : 26
    const origin: [number, number, number] =
      place.palette.theme === 'sunset_aegean' ? [11.4, 1.5, 3.4]
        : place.palette.theme === 'arctic_aurora' ? [0, 1.2, -1.5]
          : [-0.45, 1.3, -8.55]
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      arr[i * 3] = origin[0] + (Math.random() - 0.5) * 0.45
      arr[i * 3 + 1] = origin[1] + Math.random() * 2.2
      arr[i * 3 + 2] = origin[2] + (Math.random() - 0.5) * 0.45
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(arr, 3))
    const mat = new PointsMaterial({
      map: softDot,
      color: place.palette.theme === 'arctic_aurora' ? '#ffd9b0' : '#fff8f2',
      size: ultra ? 0.34 : 0.26,
      transparent: true,
      opacity: ultra ? 0.30 : 0.22,
      depthWrite: false
    })
    return { geo, mat, origin }
  }, [place.palette.theme, low, ultra, softDot])

  useEffect(() => {
    auroraRef.current = auroraMat
    return () => {
      skyMat.dispose()
      auroraMat?.dispose()
      softDot.dispose()
      particles.geo.dispose(); particles.mat.dispose()
      steam?.geo.dispose(); steam?.mat.dispose()
    }
  }, [skyMat, auroraMat, softDot, particles, steam])

  useFrame(({ clock }, rawDt) => {
    const t = clock.elapsedTime
    const dt = Math.min(rawDt, 0.08)
    if (auroraRef.current && !reduced) auroraRef.current.uniforms.uTime.value = t
    if (ptsRef.current && !reduced) {
      const attr = ptsRef.current.geometry.attributes.position as Float32BufferAttribute
      const fall = place.palette.theme === 'sunset_aegean' ? 0.25 : place.palette.theme === 'kyoto_dusk' ? 0.72 : 1.35
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fall * dt
        let x = attr.getX(i) + Math.sin(t * 0.7 + i) * 0.28 * dt
        if (y < 0.2) { y = 14.5; x = (Math.random() - 0.5) * 34 }
        attr.setXY(i, x, y)
      }
      attr.needsUpdate = true
    }
    if (steam && steamRef.current && !reduced) {
      const attr = steamRef.current.geometry.attributes.position as Float32BufferAttribute
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + 0.65 * dt
        let x = attr.getX(i) + Math.sin(t * 1.4 + i) * 0.14 * dt
        if (y > steam.origin[1] + 2.8) { y = steam.origin[1]; x = steam.origin[0] + (Math.random() - 0.5) * 0.45 }
        attr.setXY(i, x, y)
      }
      attr.needsUpdate = true
    }
  })

  return <>
    <mesh material={skyMat}><sphereGeometry args={[125, 24, 16]} /></mesh>
    {auroraMat && <>
      <mesh position={[0, 20, -34]} rotation={[0.14, 0.06, 0]} material={auroraMat}><planeGeometry args={[86, 20]} /></mesh>
      <mesh position={[-12, 24, -40]} rotation={[0.2, -0.25, 0.05]} material={auroraMat}><planeGeometry args={[72, 16]} /></mesh>
    </>}
    {place.palette.theme === 'sunset_aegean' && (
      <mesh position={[-28, 12, -88]}><sphereGeometry args={[6.4, 20, 20]} /><meshBasicMaterial color="#ffe4a4" /></mesh>
    )}
    <points ref={ptsRef} geometry={particles.geo} material={particles.mat} />
    {steam && <points ref={steamRef} geometry={steam.geo} material={steam.mat} />}
    {!low && <LightShafts place={place} ultra={ultra} />}
    {/* Dedicated dynamic warm point lights (Bloom Café multi-light pattern!) */}
    {place.palette.theme === 'sunset_aegean' && !low && <>
      <pointLight position={[9.0, 2.8, -4.5]} color="#ffbe73" intensity={ultra ? 11 : 7} distance={16} />
      <pointLight position={[-9.5, 2.9, -3.8]} color="#ffbe68" intensity={ultra ? 12 : 7} distance={14} />
      <pointLight position={[10.8, 2.6, 4.2]} color="#ffc47d" intensity={ultra ? 11 : 6} distance={15} />
      {ultra && <pointLight position={[-3.6, 2.0, 2.7]} color="#ffc876" intensity={6} distance={10} />}
      {ultra && <pointLight position={[3.6, 2.0, 2.7]} color="#ffc876" intensity={6} distance={10} />}
    </>}
    {place.palette.theme === 'arctic_aurora' && !low && <>
      <pointLight position={[0, 1.5, -1.5]} color="#ff9d4a" intensity={ultra ? 15 : 10} distance={18} />
      <pointLight position={[0, 2.5, -11.5]} color="#ffb86c" intensity={ultra ? 14 : 8} distance={16} />
      <pointLight position={[-7.8, 2.1, -5.8]} color="#ffbd6a" intensity={ultra ? 9 : 6} distance={11} />
      <pointLight position={[7.8, 2.1, -5.8]} color="#ffbd6a" intensity={ultra ? 9 : 6} distance={11} />
      {ultra && <pointLight position={[-11.0, 2.0, 4.2]} color="#ffbd6a" intensity={8} distance={10} />}
      {ultra && <pointLight position={[11.0, 2.0, 4.2]} color="#ffbd6a" intensity={8} distance={10} />}
    </>}
    {place.palette.theme === 'kyoto_dusk' && !low && <>
      <pointLight position={[0, 2.8, -6.8]} color="#ffbe6d" intensity={ultra ? 14 : 9} distance={17} />
      <pointLight position={[0, 2.2, -9.8]} color="#ffb45c" intensity={ultra ? 10 : 6} distance={13} />
      <pointLight position={[-3.2, 1.6, 6.8]} color="#ffc172" intensity={ultra ? 7 : 4} distance={10} />
      <pointLight position={[3.2, 1.6, 6.8]} color="#ffc172" intensity={ultra ? 7 : 4} distance={10} />
      {ultra && <pointLight position={[0, 2.4, 1.9]} color="#ffcca0" intensity={7} distance={11} />}
    </>}
  </>
}

function PlacePlayers({
  roomId,
  matchId,
  getPose,
  reduced
}: {
  roomId: string
  matchId: string
  getPose: () => { x: number; y: number; z: number; yaw: number; walking: boolean }
  reduced: boolean
}) {
  const { scene, invalidate } = useThree()
  const remotesRef = useRef<Map<string, RemoteAvatar>>(new Map())
  const poseRef = useRef(getPose)
  poseRef.current = getPose
  const lastSendRef = useRef({ at: 0, x: Infinity, y: Infinity, z: Infinity, yaw: Infinity, walking: false })
  const socketRef = useRef<NonNullable<Awaited<ReturnType<typeof getLiveSocket>>>['socket'] | null>(null)

  useEffect(() => {
    let alive = true
    const remotes = remotesRef.current
    let myHandler: NonNullable<typeof socketRef.current>['onmatchdata'] | undefined

    const upsert = (p: CityPlayer) => {
      if (!p || typeof p.slot !== 'string') return
      const look = avatarKey(p.avatar)
      const existing = remotes.get(p.slot)
      if (existing) {
        existing.target = p
        if (existing.lookKey !== look) {
          scene.remove(existing.visitor.body); disposeVisitor(existing.visitor)
          const next = bloomVisitor(p.avatar)
          next.body.position.set(existing.x, existing.y + 0.035, existing.z)
          next.body.rotation.y = existing.yaw
          scene.add(next.body); existing.visitor = next; existing.lookKey = look
        }
        return
      }
      const visitor = bloomVisitor(p.avatar)
      visitor.body.position.set(p.x, p.y + 0.035, p.z)
      visitor.body.rotation.y = p.yaw
      scene.add(visitor.body)
      remotes.set(p.slot, { slot: p.slot, lookKey: look, visitor, target: p, x: p.x, y: p.y, z: p.z, yaw: p.yaw, stride: 0 })
    }

    const sendPose = (force = false) => {
      const sock = socketRef.current
      if (!sock) return
      const now = Date.now()
      const cur = poseRef.current()
      const last = lastSendRef.current
      const moved = Math.hypot(cur.x - last.x, cur.z - last.z) > 0.02 || Math.abs(cur.yaw - last.yaw) > 0.02 || cur.walking !== last.walking
      if (!force && (!moved || now - last.at < CITY_SEND_INTERVAL_MS) && now - last.at < CITY_HEARTBEAT_MS) return
      lastSendRef.current = { at: now, ...cur }
      void sock.sendMatchState(matchId, cityOpcodes.state, JSON.stringify({ ...cur, avatar: readAvatar() } satisfies CityPose)).catch(() => {})
    }

    placeToggle = (hidden: boolean) => {
      void premiumPlaceRpc({ action: 'visibility', hidden }).catch(() => {})
      if (socketRef.current) {
        void socketRef.current.sendMatchState(matchId, cityOpcodes.hidden, JSON.stringify({ hidden })).catch(() => {})
      }
    }

    const join = async () => {
      try {
        const live = await getLiveSocket()
        if (!alive || !live) return
        myHandler = msg => {
          if (msg.match_id !== matchId) return
          let payload: Record<string, unknown> | null = null
          try {
            const text = typeof msg.data === 'string' ? msg.data : new TextDecoder().decode(msg.data)
            payload = JSON.parse(text) as Record<string, unknown>
          } catch { return }
          if (msg.op_code === cityOpcodes.presence && Array.isArray(payload.players)) {
            const list = payload.players as CityPlayer[]
            const keep = new Set(list.map(x => x.slot))
            for (const [slot, r] of remotes.entries()) {
              if (!keep.has(slot)) { scene.remove(r.visitor.body); disposeVisitor(r.visitor); remotes.delete(slot) }
            }
            list.forEach(upsert)
            usePlacePresence.setState({ online: remotes.size + 1 })
            invalidate()
          } else if (msg.op_code === cityOpcodes.state && payload.player) {
            upsert(payload.player as CityPlayer)
            usePlacePresence.setState({ online: remotes.size + 1 })
            invalidate()
          } else if (msg.op_code === cityOpcodes.leave && typeof payload.slot === 'string') {
            const r = remotes.get(payload.slot)
            if (r) { scene.remove(r.visitor.body); disposeVisitor(r.visitor); remotes.delete(payload.slot) }
            usePlacePresence.setState({ online: remotes.size + 1 })
            invalidate()
          }
        }
        live.socket.onmatchdata = myHandler
        await live.socket.joinMatch(matchId)
        if (!alive) { void live.socket.leaveMatch(matchId).catch(() => {}); return }
        socketRef.current = live.socket
        usePlacePresence.setState({ live: true, online: remotes.size + 1, kicked: false })
        sendPose(true)
      } catch {
        if (alive) usePlacePresence.setState({ live: false, kicked: true })
      }
    }

    void join()
    const timer = window.setInterval(() => sendPose(false), CITY_SEND_INTERVAL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
      placeToggle = undefined
      if (socketRef.current) {
        if (socketRef.current.onmatchdata === myHandler) socketRef.current.onmatchdata = () => {}
        void socketRef.current.leaveMatch(matchId).catch(() => {})
      }
      socketRef.current = null
      for (const r of remotes.values()) { scene.remove(r.visitor.body); disposeVisitor(r.visitor) }
      remotes.clear()
      usePlacePresence.setState({ online: 0, live: false })
    }
  }, [roomId, matchId, scene, invalidate])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.09)
    const alpha = reduced ? 1 : 1 - Math.exp(-10 * dt)
    for (const r of remotesRef.current.values()) {
      const dx = r.target.x - r.x, dy = r.target.y - r.y, dz = r.target.z - r.z
      const dist = Math.hypot(dx, dz)
      if (dist > 6) { r.x = r.target.x; r.y = r.target.y; r.z = r.target.z }
      else { r.x += dx * alpha; r.y += dy * alpha; r.z += dz * alpha }
      r.yaw = stepAngle(r.yaw, r.target.yaw, dt, 10, reduced)
      const walking = r.target.walking || dist > 0.08
      if (walking && !reduced) r.stride += Math.min(0.65, dt * 7.5)
      const lift = r.visitor.animate(r.stride, walking && !reduced, true)
      r.visitor.body.position.set(r.x, r.y + 0.035 + lift, r.z)
      r.visitor.body.rotation.y = r.yaw
    }
  })
  return null
}

export function PlaceScene({
  place,
  tier,
  modelUrl,
  room,
  reduced
}: {
  place: PremiumPlaceSpec
  tier: QualityTier
  modelUrl: string
  room: RoomSummary
  reduced: boolean
}) {
  const low = tier === 'low'
  const ultra = tier === 'ultra'
  const gltf = useLoader(CityLoader, modelUrl)
  const pbrBank = useMemo(() => (low ? null : createDestinationPbr(place.palette.theme, ultra ? 512 : 256)), [place.palette.theme, low, ultra])

  const staged = useMemo(() => {
    const root = gltf.scene.clone(true)
    const mats: MeshStandardMaterial[] = []
    root.traverse(o => {
      if (!(o instanceof Mesh)) return
      o.castShadow = !low
      o.receiveShadow = !low
      if (pbrBank && o.material instanceof MeshStandardMaterial) {
        const next = applyDestinationPbr(o, o.material, pbrBank, ultra)
        o.material = next
        mats.push(next)
      }
    })
    return { root, mats }
  }, [gltf, pbrBank, low, ultra])

  useEffect(() => () => {
    staged.mats.forEach(m => m.dispose())
    pbrBank?.dispose()
  }, [staged, pbrBank])

  const sunRef = useRef<DirectionalLight>(null)
  const player = useMemo(() => bloomVisitor(readAvatar()), [])
  const pos = useRef({ x: place.spawn.x, z: place.spawn.z })
  const posY = useRef(placeElevationAt(place.id, place.spawn.x, place.spawn.z))
  const walkingRef = useRef(false)
  const gait = useRef(0)
  const camYaw = useRef(place.spawn.yaw)
  const heading = useMemo(createHeading, [])
  const lookTarget = useMemo(() => new Vector3(), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.matches('input,textarea,select')) return
      const k = dirs[e.key.toLowerCase()]
      if (!k) return
      e.preventDefault()
      if (e.type === 'keydown') controls.keys.add(k)
      else controls.keys.delete(k)
    }
    const stop = () => controls.keys.clear()
    controls.yaw = place.spawn.yaw
    player.body.rotation.y = place.spawn.yaw
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', stop)
    return () => {
      stop()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', stop)
      disposeVisitor(player)
    }
  }, [place.spawn.yaw, player])

  const getPose = useCallback(() => ({
    x: pos.current.x, y: posY.current, z: pos.current.z, yaw: player.body.rotation.y, walking: walkingRef.current
  }), [player])

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.085)
    const k = (n: string) => Number(controls.keys.has(n))
    const f = k('up') - k('down'), r = k('right') - k('left')
    const len = Math.hypot(f, r)
    const yaw = heading(r, f, controls.yaw)
    const bx = pos.current.x, bz = pos.current.z
    if (len) {
      const dx = -Math.sin(yaw), dz = -Math.cos(yaw)
      const step = dt * 4.7 * player.speed
      pos.current = moveInPremiumPlace(place, pos.current.x, pos.current.z, dx * step, dz * step)
      player.body.rotation.y = Math.atan2(-dx, -dz)
    }
    const y = placeElevationAt(place.id, pos.current.x, pos.current.z)
    posY.current = y
    const travel = Math.hypot(pos.current.x - bx, pos.current.z - bz)
    walkingRef.current = travel > 0.0001
    gait.current += Math.min(0.65, travel * 2.25)
    const lift = player.animate(gait.current, travel > 0.0001 && !reduced, !low)
    player.body.position.set(pos.current.x, y + 0.035 + lift, pos.current.z)
    // Player-following crisp 2048x2048 shadow frustum (Bloom Café pattern!)
    if (sunRef.current) {
      sunRef.current.position.set(pos.current.x + place.palette.sunPos[0] * 0.65, place.palette.sunPos[1], pos.current.z + place.palette.sunPos[2] * 0.65)
      sunRef.current.target.position.set(pos.current.x, y, pos.current.z)
      sunRef.current.target.updateMatrixWorld()
    }
    camYaw.current = stepAngle(camYaw.current, player.body.rotation.y, dt, 8, reduced)
    const dist = 7.2
    camera.position.set(pos.current.x + Math.sin(camYaw.current) * dist, y + 3.4, pos.current.z + Math.cos(camYaw.current) * dist)
    lookTarget.set(pos.current.x, y + 1.45, pos.current.z)
    camera.lookAt(lookTarget)
  })

  return <>
    <color attach="background" args={[place.palette.fogColor]} />
    <fog attach="fog" args={[place.palette.fogColor, place.palette.fogNear, place.palette.fogFar]} />
    <hemisphereLight args={[place.palette.hemiSky, place.palette.hemiGround, place.palette.hemiIntensity]} />
    <ambientLight intensity={place.palette.ambient} />
    <directionalLight
      ref={sunRef}
      position={[...place.palette.sunPos]}
      color={place.palette.sunColor}
      intensity={place.palette.sunIntensity}
      castShadow={!low}
      shadow-mapSize={ultra ? [2048, 2048] : [2048, 2048]}
      shadow-camera-left={-18} shadow-camera-right={18}
      shadow-camera-top={18} shadow-camera-bottom={-18}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
    />
    <SkyAndAtmosphere place={place} tier={tier} reduced={reduced} />
    <primitive object={staged.root} />
    <WaterFx place={place} tier={tier} gltfRoot={staged.root} reduced={reduced} />
    <primitive object={player.body} />
    <PlacePlayers roomId={room.id} matchId={room.matchId} getPose={getPose} reduced={reduced} />
  </>
}

export function PremiumPlaceShell({
  placeId,
  initialTier,
  allowedTiers,
  resolveModelUrl
}: {
  placeId: string
  initialTier: QualityTier
  allowedTiers: QualityTier[]
  resolveModelUrl: (place: PremiumPlaceSpec, tier: QualityTier) => string
}) {
  const cleanPlaceId = placeId.split('?')[0]
  const place = getPremiumPlace(cleanPlaceId)
  const signedIn = !!localStorage.getItem(memberKey)
  const reduced = useVisit(s => s.reduced)
  const { online, hidden, live, kicked, setHidden } = usePlacePresence()
  const [tier, setTier] = useState<QualityTier>(() => (allowedTiers.includes(initialTier) ? initialTier : 'full'))
  const [canRender] = useState(webGL)
  const [checking, setChecking] = useState(true)
  const [unlocked, setUnlocked] = useState(false)
  const [rooms, setRooms] = useState<RoomSummary[]>([])
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteInput, setInviteInput] = useState('')
  const [joinCode, setJoinCode] = useState(() => parseInviteFromHash())
  const [order, setOrder] = useState<RazorpayOrderInit | null>(null)
  const [status, setStatus] = useState('')
  const dragRef = useRef<number | null>(null)

  const refreshCatalog = useCallback(async () => {
    if (!place || !signedIn) { setChecking(false); setUnlocked(false); return }
    setChecking(true)
    try {
      const cat = await premiumPlaceRpc<{ unlockedPlaces: string[]; rooms?: RoomSummary[] }>({ action: 'catalog' })
      setUnlocked(cat.unlockedPlaces.includes(place.id))
      setRooms((cat.rooms || []).filter(r => r.placeId === place.id))
    } catch {
      setUnlocked(false)
    } finally {
      setChecking(false)
    }
  }, [place, signedIn])

  useEffect(() => { void refreshCatalog() }, [refreshCatalog])
  useEffect(() => {
    if (kicked) {
      setActiveRoom(null)
      setStatus('This private room closed or the host pass ended.')
      void refreshCatalog()
    }
  }, [kicked, refreshCatalog])

  async function hostRoom(partySize: PlacePartySize) {
    if (!place) return
    setStatus('')
    try {
      const res = await premiumPlaceRpc<{ room: RoomSummary }>({ action: 'createRoom', placeId: place.id, partySize })
      setActiveRoom(res.room)
      setInviteOpen(false)
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Could not start private room.')
    }
  }

  async function joinExisting(opts: { roomId?: string; inviteCode?: string }) {
    setStatus('')
    try {
      const res = await premiumPlaceRpc<{ room: RoomSummary }>({ action: 'joinRoom', ...opts })
      setActiveRoom(res.room)
      setInviteOpen(false)
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Could not join private room.')
    }
  }

  async function inviteGuest() {
    if (!activeRoom || !inviteInput.trim()) return
    try {
      const res = await premiumPlaceRpc<{ room: RoomSummary }>({ action: 'inviteToRoom', roomId: activeRoom.id, targetId: inviteInput.trim() })
      setActiveRoom(res.room)
      setInviteInput('')
      setStatus('Guest added to private invite list.')
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Could not invite resident.')
    }
  }

  async function kick(targetId: string) {
    if (!activeRoom) return
    try {
      const res = await premiumPlaceRpc<{ room: RoomSummary }>({ action: 'kickGuest', roomId: activeRoom.id, targetId })
      setActiveRoom(res.room)
      setStatus('Guest removed.')
    } catch { setStatus('Could not remove guest.') }
  }

  async function rotateCode() {
    if (!activeRoom) return
    try {
      const res = await premiumPlaceRpc<{ room: RoomSummary }>({ action: 'rotateInviteCode', roomId: activeRoom.id })
      setActiveRoom(res.room)
      setStatus('New private invite code created (old code revoked).')
    } catch { setStatus('Could not rotate invite code.') }
  }

  async function closeActiveRoom() {
    if (!activeRoom) return
    try {
      await premiumPlaceRpc({ action: 'closeRoom', roomId: activeRoom.id })
      setActiveRoom(null)
      setInviteOpen(false)
      void refreshCatalog()
    } catch { setStatus('Could not close room.') }
  }

  async function startCheckout(skuId: string) {
    setStatus('')
    try {
      const ord = await economyRpc<RazorpayOrderInit>({ action: 'createRazorpayTestOrder', skuId })
      setOrder(ord)
    } catch (e) {
      setStatus((e as { message?: string })?.message || 'Could not start Razorpay test order.')
    }
  }

  if (!place) {
    return <div className="place-page"><div className="place-lock"><div className="place-lock-card">
      <h1>Destination not found</h1>
      <p>Choose Santorini, Lapland Igloos, or Kyoto Pavilion.</p>
      <div className="place-lock-foot"><a href="#walk/d01_central">Return to Sunbeam City</a></div>
    </div></div></div>
  }

  const shareUrl = activeRoom?.inviteCode
    ? `${location.origin}${location.pathname}#place/${place.id}?invite=${activeRoom.inviteCode}`
    : ''

  return (
    <main className="place-page" data-place={place.id} data-tier={tier} data-room={activeRoom?.id || ''} data-party={activeRoom?.partySize || 0}>
      <div className="place-top">
        <a className="place-back" href="#walk/d01_central"><ArrowLeft size={15} /> Sunbeam City</a>
        <nav className="place-switch" aria-label="Global Destinations">
          {PREMIUM_PLACES.map(p => (
            <a key={p.id} href={'#place/' + p.id} aria-current={p.id === place.id ? 'page' : undefined}>{p.shortName}</a>
          ))}
        </nav>
        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
          {activeRoom && (
            <>
              <div className="place-switch" aria-label="Graphics tier">
                {allowedTiers.map(t => (
                  <button key={t} type="button" className="place-pill" aria-pressed={tier === t} onClick={() => setTier(t)}
                    style={tier === t ? { background: '#16795f', borderColor: '#7be8ca', color: '#ffffff' } : { color: '#fff8ef' }}>
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
              <button type="button" className="place-pill" onClick={() => setInviteOpen(v => !v)}>
                <Users size={14} /> Private {live ? online : 1}/{activeRoom.partySize}
              </button>
              <button type="button" className="place-pill" aria-label="Toggle visibility" onClick={() => setHidden(!hidden)}>
                {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </>
          )}
        </div>
      </div>

      {activeRoom && canRender && (
        <>
          <div
            className="place-canvas"
            onPointerDown={e => { dragRef.current = e.clientX }}
            onPointerMove={e => {
              if (dragRef.current === null) return
              controls.yaw -= (e.clientX - dragRef.current) * 0.006
              dragRef.current = e.clientX
            }}
            onPointerUp={() => { dragRef.current = null }}
            onPointerCancel={() => { dragRef.current = null }}
          >
            <Canvas
              key={tier}
              shadows={tier !== 'low'}
              dpr={tier === 'low' ? 1 : tier === 'ultra' ? [1.25, 2] : [1, 1.5]}
              camera={{ fov: 50, near: 0.1, far: 260, position: [0, 3.6, 18.6] }}
              gl={{ antialias: tier !== 'low', toneMapping: ACESFilmicToneMapping, toneMappingExposure: tier === 'ultra' ? 1.08 : 1.04, shadowMapType: PCFSoftShadowMap } as never}
            >
              <Suspense fallback={null}>
                <PlaceScene place={place} tier={tier} modelUrl={resolveModelUrl(place, tier)} room={activeRoom} reduced={reduced} />
              </Suspense>
            </Canvas>
          </div>
          <section className="place-meta">
            <small><MapPin size={12} /> {place.region} · {tier.toUpperCase()}</small>
            <h1>{place.name}</h1>
            <p>Private {activeRoom.partySize === 4 ? 'double date (max 4)' : 'date for 2'} · invite-only.</p>
          </section>
          <div className="place-hint">WASD to walk · Drag to look · <Compass size={13} /> Private {activeRoom.partySize === 4 ? 'Double Date' : 'Date'}</div>
          <Pad />

          {inviteOpen && (
            <div className="rzp-backdrop" role="dialog" aria-label="Private room invite controls">
              <div className="rzp-sheet">
                <div className="rzp-head">
                  <div>
                    <span className="rzp-badge"><LockKeyhole size={12} /> Private Room · Max {activeRoom.partySize}</span>
                    <h3>{place.name}</h3>
                    <small>Host: {activeRoom.hostName}</small>
                  </div>
                  <button type="button" className="rzp-x" onClick={() => setInviteOpen(false)}><X size={18} /></button>
                </div>
                <div className="rzp-body">
                  {activeRoom.isHost && activeRoom.inviteCode && (
                    <>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <code style={{ flex: 1, padding: '7px 10px', borderRadius: 8, background: '#f2e8da', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {activeRoom.inviteCode}
                        </code>
                        <button type="button" className="place-pill" style={{ background: '#16795f', color: '#fff' }}
                          onClick={() => { void navigator.clipboard?.writeText(shareUrl); setStatus('Private invite link copied!') }}>
                          <Copy size={13} /> Copy link
                        </button>
                        <button type="button" className="place-pill" style={{ background: '#4a3345', color: '#fff' }} onClick={rotateCode}>
                          <RefreshCw size={13} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input value={inviteInput} onChange={e => setInviteInput(e.target.value)} placeholder="Invite resident user ID"
                          style={{ flex: 1, padding: '8px 10px', borderRadius: 10, border: '1px solid #d5c7b5', fontSize: 13 }} />
                        <button type="button" className="rzp-pay" style={{ padding: '8px 12px' }} onClick={inviteGuest}>
                          <UserPlus size={14} />
                        </button>
                      </div>
                    </>
                  )}
                  <div style={{ display: 'grid', gap: 6 }}>
                    <strong style={{ fontSize: 12 }}>Guests ({activeRoom.members.length}/{activeRoom.partySize})</strong>
                    {activeRoom.members.map(m => (
                      <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, padding: '5px 8px', borderRadius: 8, background: '#f7f1e8' }}>
                        <span>{m.name}{m.isHost ? ' (Host)' : ''}</span>
                        {activeRoom.isHost && !m.isHost && (
                          <button type="button" className="rzp-fail" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => kick(m.id)}>Remove</button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                    <button type="button" className="rzp-fail" onClick={() => { setActiveRoom(null); setInviteOpen(false) }}>Leave view</button>
                    {activeRoom.isHost && <button type="button" className="rzp-pay" onClick={closeActiveRoom}>Close private room</button>}
                  </div>
                  {status && <p className="place-status">{status}</p>}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {!checking && !activeRoom && (
        <div className="place-lock">
          <div className="place-lock-card">
            <span className="place-kicker"><LockKeyhole size={14} /> Private 2 / 4 Players · {place.region}</span>
            <h1>{place.name}</h1>
            <p>{place.summary}</p>
            <ul className="place-highlights">
              {place.highlights.map(h => <li key={h}><Sparkles size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />{h}</li>)}
            </ul>

            {!signedIn ? (
              <div className="place-lock-foot">
                <a className="rzp-pay" style={{ textDecoration: 'none', color: '#fff' }} href="#join">Sign in to enter</a>
                <a href="#walk/d01_central">Keep wandering free city</a>
              </div>
            ) : (
              <>
                {unlocked && (
                  <div className="place-offers">
                    <button type="button" className="place-offer" onClick={() => hostRoom(2)}>
                      <div><strong>Host private date (for 2)</strong><small>Invite 1 guest free using your pass · private instance</small></div>
                      <span className="price">2 max</span>
                    </button>
                    <button type="button" className="place-offer" onClick={() => hostRoom(4)}>
                      <div><strong>Host double date (for 4)</strong><small>Invite up to 3 guests free using your pass · private instance</small></div>
                      <span className="price">4 max</span>
                    </button>
                  </div>
                )}

                {rooms.length > 0 && (
                  <div className="place-offers">
                    <strong style={{ fontSize: 12, color: '#5a4052' }}>Your active private rooms</strong>
                    {rooms.map(r => (
                      <button key={r.id} type="button" className="place-offer" onClick={() => joinExisting({ roomId: r.id })}>
                        <div><strong>{r.isHost ? 'Your' : `${r.hostName}'s`} {r.partySize === 4 ? 'Double Date' : 'Date'}</strong><small>{r.members.length}/{r.partySize} inside</small></div>
                        <span className="price">Join</span>
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8 }}>
                  <input value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="Have an invite code? Paste it here"
                    style={{ flex: 1, padding: '10px 12px', borderRadius: 12, border: '1.5px solid #dfd2c0', fontSize: 13 }} />
                  <button type="button" className="rzp-pay" disabled={!joinCode.trim()} onClick={() => joinExisting({ inviteCode: joinCode })}>
                    <KeyRound size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} /> Join
                  </button>
                </div>

                {!unlocked && (
                  <div className="place-offers">
                    <strong style={{ fontSize: 12, color: '#5a4052' }}>Host your own private room (Razorpay Test Mode)</strong>
                    <button type="button" className="place-offer" onClick={() => startCheckout(place.skuId)}>
                      <div><strong>{place.shortName} 30-Day Host Pass</strong><small>Host private dates for 2 or double dates for 4</small></div>
                      <span className="price">₹{place.priceInr}</span>
                    </button>
                    <button type="button" className="place-offer" onClick={() => startCheckout('places_bundle')}>
                      <div><strong>All 3 Global Destinations Bundle</strong><small>Santorini + Lapland Igloos + Kyoto (30 days)</small></div>
                      <span className="price">₹199</span>
                    </button>
                    <button type="button" className="place-offer" onClick={() => startCheckout('city_pass')}>
                      <div><strong>City Pass (Monthly)</strong><small>All 3 destinations + 2 private date tickets + layouts</small></div>
                      <span className="price">₹249/mo</span>
                    </button>
                  </div>
                )}

                <div className="place-lock-foot">
                  <span><ShieldCheck size={14} style={{ verticalAlign: '-2px', color: '#126054' }} /> Razorpay Test Mode · Zero real money</span>
                  <a href="#economy">Manage passes</a>
                </div>
              </>
            )}
            {status && <p className="place-status" role="status">{status}</p>}
          </div>
        </div>
      )}

      {order && (
        <RazorpayTestCheckout
          order={order}
          onSuccess={unlockedList => {
            setOrder(null)
            setUnlocked(unlockedList.includes(place.id))
            void refreshCatalog()
            setStatus('Test payment verified — click Host private date (2 or 4)!')
          }}
          onClose={() => setOrder(null)}
          onError={msg => setStatus(msg)}
        />
      )}
    </main>
  )
}

export default function PremiumPlace({ placeId }: { placeId: string }) {
  const initialTier: QualityTier = lowData() ? 'low' : 'full'
  return (
    <PremiumPlaceShell
      placeId={placeId}
      initialTier={initialTier}
      allowedTiers={['low', 'full']}
      resolveModelUrl={(place, tier) => (tier === 'low' ? place.modelLow : place.modelFull)}
    />
  )
}
