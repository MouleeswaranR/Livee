import { useEffect, useMemo, useRef } from 'react'
import { Canvas, invalidate, useFrame, useThree } from '@react-three/fiber'
import {StageBubbles,useBubbles,type Labels} from './StageBubbles'
import { NoToneMapping, PCFSoftShadowMap, SRGBColorSpace } from 'three'
import { type Pose } from '../shared/cafe'
import { move, type Scene } from '../shared/scene'
import type { Avatar } from '../shared/city'
import { BlenderPlaza } from './BlenderPlaza'
import {portrait} from './bloomVisitor'
import { visitor } from './geometry'
import { editing, walkDirection } from './WalkControls'
import { isDesktopApp } from './desktop'
import { controls } from './controls'
import { useVisit } from './session'
import { angleDiff, faceForward, placeBehindCamera, stepAngle } from './camera'

export type CafeStageProps = {
  bloom: boolean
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
  live: boolean
  onMove: (pose: Pose) => void
}

function StageInner({
  scene, myId, myAvatar, partnerAvatar, myPose, partnerPose,
  labels, live, onMove, bloom
}: CafeStageProps & Labels) {
  const localBody = useMemo(() => bloom&&!myAvatar['Mobility aid']?portrait(myAvatar):visitor(myAvatar), [myAvatar,bloom])
  const otherBody = useMemo(() => bloom&&!partnerAvatar['Mobility aid']?portrait(partnerAvatar):visitor(partnerAvatar), [partnerAvatar,bloom])
  const canvas = useThree(s => s.gl.domElement)
  const localRef = useRef(myPose)
  const partnerRef = useRef(partnerPose)
  const lastSent = useRef(0)
  const stride = useRef(0)
  const camYaw = useRef(myPose.seat === 0 ? -Math.PI / 2 : myPose.seat === 1 ? Math.PI / 2 : myPose.yaw)
  const reduced = useVisit(s => s.reduced)
  useEffect(() => { localRef.current = myPose; invalidate() }, [myPose])
  useEffect(() => { partnerRef.current = partnerPose; invalidate() }, [partnerPose])
  useEffect(() => {
    const dirs: Record<string, string> = { w: 'up', a: 'left', s: 'down', d: 'right', arrowup: 'up', arrowleft: 'left', arrowdown: 'down', arrowright: 'right' }
    const key = (e: KeyboardEvent) => {
      if (e.type === 'keydown' && (!live || editing(e))) return
      const d = walkDirection(e.key, dirs)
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
    window.addEventListener('focusin', stop)
    canvas.dataset.ready = 'true'
    invalidate()
    return () => {
      delete canvas.dataset.ready
      controls.keys.clear()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', stop)
      window.removeEventListener('focusin', stop)
    }
  }, [canvas, myId, live])

  useFrame(({ camera, clock }, dt) => {
    const delta = Math.min(dt, 0.09)
    const held = (k: string) => Number(live && controls.keys.has(k))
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
    const lift = localBody.animate(stride.current, !!len && current.seat === null && !reduced,current.seat!==null)
    const seatY = current.seat !== null ? (bloom&&!myAvatar['Mobility aid'] ? .68-.76*localBody.body.scale.y : .4) : .17 + lift
    localBody.body.position.set(current.x, seatY, current.z)
    // Avatar faces -z, so turn seated avatars inward toward each other across the table.
    localBody.body.rotation.y = current.seat === 0 ? -Math.PI / 2 : current.seat === 1 ? Math.PI / 2 : current.yaw
    if (waving) localBody.body.position.y += reduced ? 0 : Math.sin(clock.elapsedTime * 5) * 0.02
    labels.mine.position.set(current.x, seatY + 2.35, current.z)
    canvas.dataset.x = current.x.toFixed(2)
    canvas.dataset.z = current.z.toFixed(2)
    canvas.dataset.seat = current.seat === null ? '' : String(current.seat)

    const p = partnerRef.current
    if (p) {
      if(bloom)otherBody.animate(0,false,p.seat!==null)
      const pSeatY = p.seat !== null ? (bloom&&!partnerAvatar['Mobility aid'] ? .68-.76*otherBody.body.scale.y : .4) : .17
      otherBody.body.position.set(p.x, pSeatY, p.z)
      otherBody.body.rotation.y = p.seat === 0 ? -Math.PI / 2 : p.seat === 1 ? Math.PI / 2 : p.yaw
      labels.other.position.set(p.x, pSeatY + 2.35, p.z)
    }
    const targetYaw = localBody.body.rotation.y
    camYaw.current = stepAngle(camYaw.current, targetYaw, delta, 8, reduced)
    if (Math.abs(angleDiff(targetYaw, camYaw.current)) > 0.002) invalidate()
    const seated = current.seat !== null
    // The classic avatar's head is wider than the Bloom visitor's. Allow
    // headroom across a small table, then restore the walking projection.
    const desktopSeat = seated && isDesktopApp()
    const classicSeat = desktopSeat && (!bloom || !!partnerAvatar['Mobility aid'])
    const zoom = classicSeat ? .62 / Math.max(1, otherBody.body.scale.y) : desktopSeat ? .92 : 1
    if (camera.zoom !== zoom) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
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
      camera.position.set(current.x + fx * 0.25, seatY + (bloom&&seated&&!myAvatar['Mobility aid']?1.62*localBody.body.scale.y:1.48), current.z + fz * 0.25)
      const focusHeight = classicSeat ? 1.48 * otherBody.body.scale.y : 1.2
      camera.lookAt(current.x + fx * 3.2, seatY + focusHeight, current.z + fz * 3.2)
    } else {
      localBody.body.visible = true
    }
    camera.updateMatrixWorld()
    labels.mine.project(camera)
    if(partnerPose)labels.other.project(camera)
  })

  return <>
    <fog attach="fog" args={['#ffd6bc', 12, 38]} />
    <hemisphereLight intensity={1.9} color="#ffefe5" groundColor="#ffc0ab" />
    <directionalLight position={[-6, 10, 6]} intensity={2.0} color="#ffebca" castShadow shadow-normalBias={0.02} />
    <BlenderPlaza scene={scene} cafe bloom={bloom} />
    <primitive object={localBody.body} />
    {partnerPose && <primitive object={otherBody.body} />}
  </>
}

export default function CafeStage(props: CafeStageProps) {
  const labels=useBubbles()
  return <><Canvas frameloop="demand" camera={{ fov: 49, near: 0.08, far: 100 }} dpr={[1, 1.5]}
    shadows={{ type: PCFSoftShadowMap }} gl={{ toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace, antialias: true }}
    onCreated={({ gl }) => { if (import.meta.env.PROD) gl.debug.checkShaderErrors = false }}>
    <StageInner {...props} labels={labels} />
  </Canvas><StageBubbles {...props} labels={labels}/></>
}
