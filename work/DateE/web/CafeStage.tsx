import { useEffect, useMemo, useRef } from 'react'
import { Canvas, invalidate, useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { NoToneMapping, PCFSoftShadowMap, SRGBColorSpace, type Object3D } from 'three'
import { reactionGlyphs, type Pose } from '../shared/cafe'
import { move, type Scene } from '../shared/scene'
import type { Avatar } from '../shared/city'
import { BlenderPlaza } from './BlenderPlaza'
import { visitor } from './geometry'
import { controls } from './controls'
import { useVisit } from './session'
import { angleDiff, faceForward, placeBehindCamera, stepAngle } from './camera'

export type CafeStageProps = {
  scene: Scene
  myId: string
  myAvatar: Avatar
  partnerName: string
  partnerAvatar: Avatar
  myPose: Pose
  partnerPose?: Pose
  myBubble?: string
  partnerBubble?: string
  partnerOnline: boolean
  onMove: (pose: Pose) => void
}

function StageInner({
  scene, myId, myAvatar, partnerName, partnerAvatar, myPose, partnerPose,
  myBubble, partnerBubble, partnerOnline, onMove
}: CafeStageProps) {
  const localBody = useMemo(() => visitor(myAvatar), [myAvatar])
  const otherBody = useMemo(() => visitor(partnerAvatar), [partnerAvatar])
  const canvas = useThree(s => s.gl.domElement)
  const localRef = useRef(myPose)
  const partnerRef = useRef(partnerPose)
  const myAnchor = useRef<Object3D>(null)
  const otherAnchor = useRef<Object3D>(null)
  const lastSent = useRef(0)
  const stride = useRef(0)
  const camYaw = useRef(myPose.seat === 0 ? -Math.PI / 2 : myPose.seat === 1 ? Math.PI / 2 : myPose.yaw)
  const reduced = useVisit(s => s.reduced)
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
    let current = localRef.current
    if (len && current.seat === null) {
      const next = move(scene, { x: current.x, z: current.z }, (dx / len) * delta * 3.8 * localBody.speed, (dz / len) * delta * 3.8 * localBody.speed)
      current = { ...current, x: next.x, z: next.z, yaw: Math.atan2(-dx, -dz), updatedAt: Date.now() }
      localRef.current = current
      stride.current += delta * 10
      const nowMs = performance.now()
      if (nowMs - lastSent.current > 120) {
        lastSent.current = nowMs
        onMove(current)
      }
      invalidate()
    }
    const waving = current.gesture === 'Wave' || current.gesture === 'Cheers'
    const lift = localBody.animate(stride.current, !!len && current.seat === null && !reduced)
    const seatY = current.seat !== null ? 0.4 : 0.17 + lift
    localBody.body.position.set(current.x, seatY, current.z)
    // Avatar faces -z, so turn seated avatars inward toward each other across the table.
    localBody.body.rotation.y = current.seat === 0 ? -Math.PI / 2 : current.seat === 1 ? Math.PI / 2 : current.yaw
    if (waving) localBody.body.position.y += reduced ? 0 : Math.sin(clock.elapsedTime * 5) * 0.02
    myAnchor.current?.position.set(current.x, seatY + 2.35, current.z)
    canvas.dataset.x = current.x.toFixed(2)
    canvas.dataset.z = current.z.toFixed(2)
    canvas.dataset.seat = current.seat === null ? '' : String(current.seat)

    const p = partnerRef.current
    if (p) {
      const pSeatY = p.seat !== null ? 0.4 : 0.17
      otherBody.body.position.set(p.x, pSeatY, p.z)
      otherBody.body.rotation.y = p.seat === 0 ? -Math.PI / 2 : p.seat === 1 ? Math.PI / 2 : p.yaw
      otherAnchor.current?.position.set(p.x, pSeatY + 2.35, p.z)
    }
    const targetYaw = localBody.body.rotation.y
    camYaw.current = stepAngle(camYaw.current, targetYaw, delta, 8, reduced)
    if (Math.abs(angleDiff(targetYaw, camYaw.current)) > 0.002) invalidate()
    const seated = current.seat !== null
    placeBehindCamera(camera, current.x, seatY, current.z, camYaw.current, seated ? 2.5 : 3.6, seated ? 2.05 : 2.85, 3.0, seated ? 1.2 : 1.3)
    // Keep camera inside Bloom Café interior walls; when tight (e.g. seated by a window),
    // step cleanly into eye-level view facing the same direction so the avatar head never blocks.
    const ox = scene.entrance.x - 2
    camera.position.x = Math.max(ox - 2.6, Math.min(ox + 6.6, camera.position.x))
    camera.position.z = Math.max(-10.6, Math.min(-4.45, camera.position.z))
    const camDist = Math.hypot(camera.position.x - current.x, camera.position.z - current.z)
    if (seated || camDist < 2.2) {
      const { fx, fz } = faceForward(camYaw.current)
      localBody.body.visible = false
      camera.position.set(current.x + fx * 0.25, seatY + 1.48, current.z + fz * 0.25)
      camera.lookAt(current.x + fx * 3.2, seatY + 1.2, current.z + fz * 3.2)
    } else {
      localBody.body.visible = true
    }
  })

  return <>
    <fog attach="fog" args={['#ffd6bc', 12, 38]} />
    <hemisphereLight intensity={1.9} color="#ffefe5" groundColor="#ffc0ab" />
    <directionalLight position={[-6, 10, 6]} intensity={2.0} color="#ffebca" castShadow shadow-normalBias={0.02} />
    <BlenderPlaza scene={scene} cafe />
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

export default function CafeStage(props: CafeStageProps) {
  return <Canvas frameloop="demand" camera={{ fov: 49, near: 0.08, far: 100 }} dpr={[1, 1.5]}
    shadows={{ type: PCFSoftShadowMap }} gl={{ toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace, antialias: true }}>
    <StageInner {...props} />
  </Canvas>
}
