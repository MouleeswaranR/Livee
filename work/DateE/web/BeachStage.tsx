import {stageModel} from './BlenderPlaza'
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Canvas, invalidate, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CanvasTexture, NoToneMapping, PCFSoftShadowMap, SRGBColorSpace, type Object3D } from 'three'
import { reactionGlyphs, type Pose } from '../shared/cafe'
import { beachBounds, napkinCols, napkinPalette, napkinRows, type SandcastleState } from '../shared/date'
import type { Avatar } from '../shared/city'
import { visitor } from './geometry'
import { controls } from './controls'
import { useVisit } from './session'
import { angleDiff, placeBehindCamera, stepAngle } from './camera'
import { createFloorMaterial, disposeFloorMaterial } from './floors'
import lighthouseUrl from './assets/lighthouse.glb?url'

class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function LighthouseModel() {
  const gltf = useLoader(GLTFLoader, lighthouseUrl)
  const {root:scene,materials} = useMemo(() => stageModel(gltf.scene,true), [gltf.scene])
  useEffect(()=>()=>materials.forEach(mat=>mat.dispose()),[materials])
  return <primitive object={scene} position={[5.5, 0, -4.2]} rotation={[0, -0.55, 0]} scale={0.72} />
}

function FallbackLighthouse() {
  return <group position={[5.5, 0, -4.2]}>
    <mesh position={[0, 2, 0]} castShadow><cylinderGeometry args={[0.7, 1.0, 4, 14]} /><meshStandardMaterial color="#ffeac2" /></mesh>
    <mesh position={[0, 4.4, 0]}><coneGeometry args={[0.9, 0.8, 14]} /><meshStandardMaterial color="#24595b" /></mesh>
  </group>
}

function MuralBoard({ drawing }: { drawing: number[] }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 240; canvas.height = 160
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff5e4'; ctx.fillRect(0, 0, 240, 160)
    const cw = 240 / napkinCols, ch = 160 / napkinRows
    drawing.forEach((c, idx) => {
      const r = Math.floor(idx / napkinCols), col = idx % napkinCols
      ctx.fillStyle = napkinPalette[c] || napkinPalette[0]
      ctx.fillRect(col * cw + 1, r * ch + 1, cw - 2, ch - 2)
    })
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    return tex
  }, [drawing])
  useEffect(() => () => texture.dispose(), [texture])
  return <group position={[-4.2, 0, -2.0]} rotation={[0, 0.35, 0]}>
    <mesh position={[-1.05, 1.0, 0]} castShadow><boxGeometry args={[0.14, 2.0, 0.14]} /><meshStandardMaterial color="#7a4635" /></mesh>
    <mesh position={[1.05, 1.0, 0]} castShadow><boxGeometry args={[0.14, 2.0, 0.14]} /><meshStandardMaterial color="#7a4635" /></mesh>
    <mesh position={[0, 1.65, 0]} castShadow><boxGeometry args={[2.55, 1.75, 0.12]} /><meshStandardMaterial color="#4a283f" /></mesh>
    <mesh position={[0, 1.65, 0.075]}><planeGeometry args={[2.3, 1.5]} /><meshBasicMaterial map={texture} /></mesh>
  </group>
}

function Sandcastle({ parts }: { parts: Record<string, number> }) {
  const b = beachBounds().sandcastle
  const f = parts.foundation || 0, w = parts.westTower || 0, e = parts.eastTower || 0
  const g = parts.gate || 0, m = parts.moat || 0, s = parts.shells || 0, fl = parts.flag || 0
  return <group position={[b.x, 0, b.z]}>
    {m > 0 && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}><ringGeometry args={[1.2, 1.55, 24]} /><meshStandardMaterial color="#58b9c4" /></mesh>}
    {f > 0 && <mesh position={[0, 0.22 * f, 0]} castShadow receiveShadow><boxGeometry args={[1.8, 0.44 * f, 1.5]} /><meshStandardMaterial color="#f0c892" /></mesh>}
    {w > 0 && <mesh position={[-0.72, 0.45 * w, -0.45]} castShadow><cylinderGeometry args={[0.3, 0.36, 0.9 * w, 12]} /><meshStandardMaterial color="#e8b87d" /></mesh>}
    {e > 0 && <mesh position={[0.72, 0.45 * e, -0.45]} castShadow><cylinderGeometry args={[0.3, 0.36, 0.9 * e, 12]} /><meshStandardMaterial color="#e8b87d" /></mesh>}
    {g > 0 && <mesh position={[0, 0.32 * g, 0.72]}><boxGeometry args={[0.55, 0.64 * g, 0.16]} /><meshStandardMaterial color="#7d4a36" /></mesh>}
    {s > 0 && [-0.6, 0, 0.6].slice(0, s + 1).map((dx, i) =>
      <mesh key={i} position={[dx, 0.12, 1.05]}><sphereGeometry args={[0.14, 10, 8]} /><meshStandardMaterial color="#ffd7c7" /></mesh>)}
    {fl > 0 && <group position={[0, 0.44 * Math.max(1, f) + 0.55, 0]}>
      <mesh><cylinderGeometry args={[0.03, 0.03, 1.1, 6]} /><meshStandardMaterial color="#7a4635" /></mesh>
      <mesh position={[0.25, 0.35, 0]}><boxGeometry args={[0.5, 0.28, 0.04]} /><meshStandardMaterial color={fl === 2 ? '#ff6c63' : '#ffcf70'} /></mesh>
    </group>}
  </group>
}

export type BeachStageProps = {
  myId: string
  myAvatar: Avatar
  partnerName: string
  partnerAvatar: Avatar
  myPose: Pose
  partnerPose?: Pose
  myBubble?: string
  partnerBubble?: string
  partnerOnline: boolean
  sandcastle: SandcastleState
  muralDrawing: number[] | null
  onMove: (pose: Pose) => void
}

function BeachInner({
  myId, myAvatar, partnerName, partnerAvatar, myPose, partnerPose,
  myBubble, partnerBubble, partnerOnline, sandcastle, muralDrawing, onMove
}: BeachStageProps) {
  const localBody = useMemo(() => visitor(myAvatar), [myAvatar])
  const otherBody = useMemo(() => visitor(partnerAvatar), [partnerAvatar])
  const canvas = useThree(s => s.gl.domElement)
  const localRef = useRef(myPose)
  const partnerRef = useRef(partnerPose)
  const myAnchor = useRef<Object3D>(null)
  const otherAnchor = useRef<Object3D>(null)
  const lastSent = useRef(0)
  const stride = useRef(0)
  const camYaw = useRef(myPose.yaw)
  const reduced = useVisit(s => s.reduced)
  const bounds = beachBounds()
  const patioMat = useMemo(() => createFloorMaterial('stone_tiles_02', 6.4, 5.2, { tint: '#f7ece0', normalStrength: 0.72 }), [])
  const walkMat = useMemo(() => createFloorMaterial('cobblestone_floor_001', 10.5, 2.6, { tint: '#f3e1cf', normalStrength: 0.78 }), [])
  useEffect(() => () => { disposeFloorMaterial(patioMat); disposeFloorMaterial(walkMat) }, [patioMat, walkMat])

  useEffect(() => { localRef.current = myPose; invalidate() }, [myPose])
  useEffect(() => { partnerRef.current = partnerPose; invalidate() }, [partnerPose])
  useEffect(() => {
    const dirs: Record<string, string> = { w: 'up', a: 'left', s: 'down', d: 'right', arrowup: 'up', arrowleft: 'left', arrowdown: 'down', arrowright: 'right' }
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return
      const d = dirs[e.key.toLowerCase()]
      if (!d) return
      e.preventDefault()
      if (e.type === 'keydown') controls.keys.add(d)
      else controls.keys.delete(d)
      invalidate()
    }
    const stop = () => { controls.keys.clear(); invalidate() }
    controls.redraw = invalidate
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', stop)
    canvas.dataset.ready = 'true'
    invalidate()
    return () => {
      delete canvas.dataset.ready
      controls.keys.clear()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', stop)
    }
  }, [canvas, myId])

  useFrame(({ camera, clock }, dt) => {
    const delta = Math.min(dt, 0.09)
    const held = (k: string) => Number(controls.keys.has(k))
    const dx = held('right') - held('left'), dz = held('down') - held('up'), len = Math.hypot(dx, dz)
    let cur = localRef.current
    if (len) {
      const nx = Math.max(bounds.left, Math.min(bounds.right, cur.x + (dx / len) * delta * 4 * localBody.speed))
      const nz = Math.max(bounds.back, Math.min(bounds.front, cur.z + (dz / len) * delta * 4 * localBody.speed))
      cur = { ...cur, x: nx, z: nz, yaw: Math.atan2(-dx, -dz), seat: null, updatedAt: Date.now() }
      localRef.current = cur
      stride.current += delta * 10
      const nowMs = performance.now()
      if (nowMs - lastSent.current > 120) {
        lastSent.current = nowMs
        onMove(cur)
      }
      invalidate()
    }
    const lift = localBody.animate(stride.current, !!len && !reduced)
    localBody.body.position.set(cur.x, 0.03 + lift, cur.z)
    localBody.body.rotation.y = cur.yaw
    if (cur.gesture === 'Wave' && !reduced) localBody.body.position.y += Math.sin(clock.elapsedTime * 5) * 0.02
    myAnchor.current?.position.set(cur.x, 2.35, cur.z)
    canvas.dataset.x = cur.x.toFixed(2)
    canvas.dataset.z = cur.z.toFixed(2)

    const p = partnerRef.current
    if (p) {
      otherBody.body.position.set(p.x, 0.03, p.z)
      otherBody.body.rotation.y = p.yaw
      otherAnchor.current?.position.set(p.x, 2.35, p.z)
    }
    camYaw.current = stepAngle(camYaw.current, cur.yaw, delta, 8, reduced)
    if (Math.abs(angleDiff(cur.yaw, camYaw.current)) > 0.002) invalidate()
    placeBehindCamera(camera, cur.x, 0.03, cur.z, camYaw.current, 6.2, 3.2, 4.4, 1.45)
  })

  return <>
    <color attach="background" args={['#ffbd93']} />
    <fog attach="fog" args={['#ffc5a1', 16, 48]} />
    <hemisphereLight intensity={1.7} color="#ffe7d1" groundColor="#f0a681" />
    <directionalLight position={[-10, 8, -12]} intensity={2.2} color="#ffd09b" castShadow />
    {/* Sunset disk */}
    <mesh position={[0, 4.8, -22]}><sphereGeometry args={[3.4, 24, 18]} /><meshBasicMaterial color="#fff1b8" /></mesh>
    {/* Ocean & shoreline */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, -16]}><planeGeometry args={[80, 26]} /><meshStandardMaterial color="#3c9aa8" roughness={0.25} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.5]} receiveShadow><planeGeometry args={[60, 20]} /><meshStandardMaterial color="#f5d1a3" roughness={0.95} /></mesh>
    {/* Stone terrace under the lighthouse and cobblestone walkway connecting mural to shore */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[5.5, 0.014, -4.0]} receiveShadow material={patioMat}><planeGeometry args={[6.4, 5.2]} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.2, 0.012, -2.0]} receiveShadow material={walkMat}><planeGeometry args={[10.5, 2.6]} /></mesh>
    {/* Blender-authored Sunset Beach lighthouse */}
    <ModelBoundary fallback={<FallbackLighthouse />}>
      <Suspense fallback={<FallbackLighthouse />}>
        <LighthouseModel />
      </Suspense>
    </ModelBoundary>
    <Sandcastle parts={sandcastle.parts} />
    {muralDrawing && <MuralBoard drawing={muralDrawing} />}
    <primitive object={localBody.body} />
    <group ref={myAnchor}>
      {(myBubble || myPose.gesture !== 'None' || myPose.reaction !== 'None') && <Html center>
        <div className="cafe-bubble">
          <small>You{myPose.reaction !== 'None' ? ' ' + (reactionGlyphs[myPose.reaction] || '') : ''}{myPose.gesture !== 'None' ? ' · ' + myPose.gesture : ''}</small>
          {myBubble || ''}
        </div>
      </Html>}
    </group>
    {partnerPose && <primitive object={otherBody.body} />}
    <group ref={otherAnchor}>
      {partnerPose && (partnerBubble || partnerPose.gesture !== 'None' || partnerPose.reaction !== 'None' || partnerOnline) && <Html center>
        <div className="cafe-bubble partner">
          <small>{partnerName}{partnerPose.reaction !== 'None' ? ' ' + (reactionGlyphs[partnerPose.reaction] || '') : ''}{partnerPose.gesture !== 'None' ? ' · ' + partnerPose.gesture : ''}</small>
          {partnerBubble || (partnerOnline ? 'Here with you' : 'Stepped away')}
        </div>
      </Html>}
    </group>
  </>
}

export default function BeachStage(props: BeachStageProps) {
  return <Canvas frameloop="demand" camera={{ fov: 49, near: 0.1, far: 120 }} dpr={[1, 1.5]}
    shadows={{ type: PCFSoftShadowMap }} gl={{ toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace, antialias: true }}>
    <BeachInner {...props} />
  </Canvas>
}
