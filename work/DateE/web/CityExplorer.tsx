import {Bloom,bloomFront} from './Bloom'
import {CanopyLayer} from './PetShelterRealism'
import {CityWaterFx} from './CityWaterFx'
import { Component, useCallback, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import {CityLoader} from './cityAssets'
import {
  Color, NoToneMapping, PCFSoftShadowMap, SRGBColorSpace,
  MeshStandardMaterial, Vector3
} from 'three'
import { ArrowLeft, Compass, Layers, MapPin, Sparkles, Sun } from 'lucide-react'
import {bloomVisitor} from './bloomVisitor'
import { readAvatar, webGL } from './draft'
import { controls } from './controls'
import { centralUrl, bloomSign, stageModel } from './BlenderPlaza'
import { useCentralBlocks } from './obstacles'
import { districts, getStaticWorld } from '../shared/streets'
import { findBuildingAt, resolveSurfaceY, resolveWorldCamera, resolveWorldMove } from '../shared/worldCollision'
import { updateCameraOccluders } from './cameraFade'
import { StreetLife } from './StreetLife'
import { Pad } from './main'
import { useVisit } from './session'
import { createHeading, stepAngle } from './camera'

type Mood = 'day' | 'golden_hour' | 'sunset' | 'night' | 'overcast_rain'
type Quality = 'high' | 'balanced' | 'low'

type ScenePreset = {
  id: string
  label: string
  group: string
  url: string
  camera: [number, number, number]
  target: [number, number, number]
  spawn?: [number, number, number]
  fantasy?: boolean
}

type AnchorItem = {
  id: string
  kind: string
  gltfPos: [number, number, number]
  yawDeg?: number
}

const SCENE_PRESETS: ScenePreset[] = [
  { id: 'd01_central', label: 'Central Plaza & Bloom Café', group: 'Core City', url: '/models/districts/d01_central.glb', camera: [-20, 17, 26], target: [1, 2.2, -3], spawn: [0, 0.03, 5.4] },
  { id: 'master', label: 'Regional terrain study (2 km)', group: 'Core City', url: '/models/districts/master_city_overview.glb', camera: [-580, 320, 740], target: [20, 10, -40] },
  { id: 'bloom_cafe', label: 'Bloom Café Hero Interior', group: 'Interiors', url: centralUrl, camera: [-1.5, 4.4, 2.8], target: [1.5, 1.5, -7.8], spawn: [2.0, 0.14, -4.5] },
  { id: 'apt_4room', label: 'Starter Apartment (4-Room)', group: 'Interiors', url: '/models/interiors/starter_apartment_4room.glb', camera: [0, 16, 19], target: [0, 0.8, 1.5] },
  { id: 'd02_residential', label: 'D02 · Residential (200-Unit)', group: 'Districts', url: '/models/districts/d02_residential.glb', camera: [-47, 35, 77], target: [0, 11, -2] },
  { id: 'd03_entertainment', label: 'D03 · Entertainment & Ferris Wheel', group: 'Districts', url: '/models/districts/d03_entertainment.glb', camera: [-44, 36, 82], target: [0, 18, -8] },
  { id: 'd04_nature', label: 'D04 · Nature & Waterfall', group: 'Districts', url: '/models/districts/d04_nature.glb', camera: [-36, 26, 62], target: [0, 4, -6] },
  { id: 'd05_coastal', label: 'D05 · Coastal & Marina', group: 'Districts', url: '/models/districts/d05_coastal.glb', camera: [-42, 24, 68], target: [2, 4, 4] },
  { id: 'd06_educational', label: 'D06 · Educational & Planetarium', group: 'Districts', url: '/models/districts/d06_educational.glb', camera: [-42, 28, 66], target: [0, 5, -6] },
  { id: 'd07_business', label: 'D07 · Business Skyline', group: 'Districts', url: '/models/districts/d07_business.glb', camera: [-59, 48, 98], target: [0, 23, -8] },
  { id: 'd08_creative', label: 'D08 · Creative Galleries', group: 'Districts', url: '/models/districts/d08_creative.glb', camera: [-34, 22, 56], target: [0, 4, -4] },
  { id: 'd09_romantic', label: 'D09 · Romantic Wedding Island', group: 'Districts', url: '/models/districts/d09_romantic.glb', camera: [-26, 18, 52], target: [0, 4, -6] },
  { id: 'd10_adventure', label: 'D10 · Adventure Peaks & Ski', group: 'Districts', url: '/models/districts/d10_adventure.glb', camera: [-40, 26, 64], target: [0, 8, -10] },
  { id: 'd11_community', label: 'D11 · Community Square', group: 'Districts', url: '/models/districts/d11_community.glb', camera: [-36, 24, 60], target: [0, 5, -6] },
  { id: 'f_floating', label: 'Fantasy · Floating Islands', group: 'Fantasy', url: '/models/experiences/fantasy_floating_islands.glb', camera: [-36, 20, 46], target: [0, 5, -2], fantasy: true },
  { id: 'f_forest', label: 'Fantasy · Magical Forest', group: 'Fantasy', url: '/models/experiences/fantasy_magical_forest.glb', camera: [-18, 12, 28], target: [0, 3, 0], fantasy: true },
  { id: 'f_space', label: 'Fantasy · Space Station', group: 'Fantasy', url: '/models/experiences/fantasy_space_station.glb', camera: [-24, 16, 28], target: [0, 0, 0], fantasy: true },
]

const MOODS: Record<Mood, { label: string; bg: string; fog: string; hemiSky: string; hemiGround: string; hemiInt: number; sunColor: string; sunInt: number; sunPos: [number, number, number]; emissiveMul: number }> = {
  day: { label: 'Day', bg: '#9ec8f5', fog: '#cfe4fb', hemiSky: '#e8f4ff', hemiGround: '#88aa77', hemiInt: 1.55, sunColor: '#fff6e0', sunInt: 2.4, sunPos: [40, 75, 45], emissiveMul: 0.25 },
  golden_hour: { label: 'Golden hour', bg: '#f8be97', fog: '#ffd6bc', hemiSky: '#ffefe5', hemiGround: '#e2a38a', hemiInt: 1.45, sunColor: '#ffcf91', sunInt: 2.3, sunPos: [-32, 30, 26], emissiveMul: 0.95 },
  sunset: { label: 'Sunset', bg: '#df7d7a', fog: '#f09e86', hemiSky: '#ffd3c4', hemiGround: '#755377', hemiInt: 1.05, sunColor: '#ff8f54', sunInt: 2.0, sunPos: [-48, 16, 22], emissiveMul: 1.45 },
  night: { label: 'Night', bg: '#101830', fog: '#182442', hemiSky: '#5872b2', hemiGround: '#242038', hemiInt: 0.65, sunColor: '#8baeff', sunInt: 0.72, sunPos: [25, 45, -20], emissiveMul: 2.45 },
  overcast_rain: { label: 'Rain & fog', bg: '#7f90a3', fog: '#94a4b4', hemiSky: '#cbd7e6', hemiGround: '#5d6b66', hemiInt: 1.25, sunColor: '#dfe8f5', sunInt: 0.95, sunPos: [20, 50, 30], emissiveMul: 1.25 },
}

class GlbErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

type PerfStats = { tris: number; calls: number; fps: number; loadMs: number; sizeKB: number }

function LoadedScene({
  preset, mood, quality, follow, onStats, onNearAnchor
}: {
  preset: ScenePreset
  mood: Mood
  quality: Quality
  follow: boolean
  onStats: (s: PerfStats) => void
  onNearAnchor: (label: string) => void
}) {
  const startRef = useRef(performance.now())
  const gltf = useLoader(CityLoader, preset.url)
  const { gl, scene, camera } = useThree()
  const [anchors, setAnchors] = useState<AnchorItem[]>([])
  const player = useMemo(() => bloomVisitor(readAvatar()), [])
  const posRef = useRef<[number, number, number]>(preset.spawn || [0, 0, 5.4])
  const heading=useMemo(createHeading,[])
  const camYaw = useRef(0)
  const framesRef = useRef({ count: 0, last: performance.now(), fps: 0 })

  const obstacles=useCentralBlocks()
  const reduced=useVisit(s=>s.reduced)
  const model=useMemo(()=>stageModel(gltf.scene,quality!=='low',preset.id==='bloom_cafe'?'cafe':preset.id),[gltf.scene,quality,preset.id])
  const root=model.root
  const sign=useMemo(()=>quality==='low'?bloomSign():bloomFront(),[quality])
  const wheel=useMemo(()=>root.getObjectByName('FW_WHEEL_PIVOT'),[root])
  useEffect(()=>{
    gl.localClippingEnabled=true
    gl.domElement.dataset.model=preset.id
    return ()=>{model.materials.forEach(m=>m.dispose());delete gl.domElement.dataset.model;delete gl.domElement.dataset.plazaVisible;delete gl.domElement.dataset.x;delete gl.domElement.dataset.z}
  },[gl,model,preset.id])

  // Apply dynamic time-of-day emissive scaling cleanly without rebuilding geometry
  useEffect(() => {
    const mul = MOODS[mood].emissiveMul
    for(const m of model.materials){
      if(m instanceof MeshStandardMaterial&&!m.name.includes('DE_sign_')){
        m.userData.baseEmissive ??= m.emissiveIntensity
        m.emissiveIntensity=m.userData.baseEmissive*mul
      }
    }
    scene.background = new Color(preset.id==='f_space'?'#0b1636':MOODS[mood].bg)
  }, [model, mood, scene, preset.id])

  // Reset camera & fetch manifest metadata + GLB byte size
  useEffect(() => {
    onNearAnchor('')
    camera.position.set(...preset.camera)
    camera.lookAt(...preset.target)
    posRef.current = preset.spawn || [0, 0, 5.4]
    const loadMs = Math.round(performance.now() - startRef.current)
    let cancelled = false
    fetch(preset.url, { method: 'HEAD' }).then(r => {
      const kb = Math.round((Number(r.headers.get('content-length') || 0)) / 102.4) / 10
      if (!cancelled) onStats({ tris: gl.info.render.triangles, calls: gl.info.render.calls, fps: framesRef.current.fps, loadMs, sizeKB: kb })
    }).catch(() => {})
    if (preset.id === 'd01_central' || preset.id === 'bloom_cafe') {
      fetch('/world/interactions/bloom_cafe_anchors.json')
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (!cancelled && d?.anchors) setAnchors(d.anchors) })
        .catch(() => {})
    } else {
      setAnchors([])
      onNearAnchor('')
    }
    return () => { cancelled = true }
  }, [preset, camera, gl, onStats, onNearAnchor])

  // Keyboard walking for street/café scenes + real FPS / draw-call telemetry
  useEffect(() => {
    const keys: Record<string, string> = { w: 'up', s: 'down', a: 'left', d: 'right', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right' }
    const onKey = (e: KeyboardEvent) => {
      if(e.type==='keydown'&&(e.target instanceof HTMLSelectElement||e.ctrlKey||e.altKey||e.metaKey))return
      const d = keys[e.key.toLowerCase()]
      if (!d) return
      if (e.type === 'keydown') controls.keys.add(d)
      else controls.keys.delete(d)
    }
    const stop=()=>controls.keys.clear()
    window.addEventListener('blur',stop)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      controls.keys.clear()
      window.removeEventListener('blur',stop)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [])

  const fadeHead=useMemo(()=>new Vector3(),[])
  const fadeLook=useMemo(()=>new Vector3(),[])

  useFrame(({ scene: threeScene }, delta) => {
    const dt = Math.min(delta, 0.08)
    // Optional gentle rotation for Ferris Wheel pivot when present
    if (wheel&&!reduced) wheel.rotation.z += dt * 0.14

    if (preset.spawn) {
      const world = getStaticWorld()
      const fwd = (controls.keys.has('up') ? 1 : 0) - (controls.keys.has('down') ? 1 : 0)
      const right = (controls.keys.has('right') ? 1 : 0) - (controls.keys.has('left') ? 1 : 0)
      const angle=heading(right,fwd,0)
      if (fwd || right) {
        const speed = 4.6 * dt
        const [px,py,pz]=posRef.current
        const next=resolveWorldMove(world,px,pz,-Math.sin(angle)*speed,-Math.cos(angle)*speed,{
          y:py,
          extraBlocks:obstacles,
          bounds:{minX:-28,maxX:28,minZ:-26,maxZ:26},
        })
        const ny=resolveSurfaceY(world,next.x,next.z,py)
        posRef.current=[next.x,.03+ny,next.z]
        player.body.rotation.y = angle
      }
      player.animate(performance.now()*.01,!!(fwd||right)&&!reduced,quality!=='low')
      if(fwd||right||gl.domElement.dataset.z===undefined){
        gl.domElement.dataset.x=String(posRef.current[0])
        gl.domElement.dataset.z=String(posRef.current[2])
      }
      player.body.position.set(...posRef.current)
      const inside=findBuildingAt(world,posRef.current[0],posRef.current[2])!==null
      if (follow) {
        camYaw.current = stepAngle(camYaw.current, player.body.rotation.y, dt, 9, reduced)
        const cam = resolveWorldCamera(world,{x:posRef.current[0],z:posRef.current[2]},posRef.current[1],camYaw.current,inside?4.2:6.8,inside?2.8:3.6,{
          extraBlocks:obstacles,
          lookAhead:4.0,
          lookHeight:inside?1.2:1.55,
        })
        camera.position.set(cam.eyeX,cam.eyeY,cam.eyeZ)
        camera.lookAt(cam.lookX,cam.lookY,cam.lookZ)
        fadeHead.set(posRef.current[0],posRef.current[1]+1.55,posRef.current[2])
        fadeLook.set(cam.lookX,cam.lookY,cam.lookZ)
        updateCameraOccluders([threeScene],camera.position,fadeHead,fadeLook,dt)
      }
      sign.visible=true
      if(gl.domElement.dataset.plazaVisible!=='true')gl.domElement.dataset.plazaVisible='true'
      // Anchor proximity discovery
      if (anchors.length) {
        let best: { id: string; kind: string; d: number } | null = null
        for (const a of anchors) {
          const d = Math.hypot(posRef.current[0] - a.gltfPos[0], posRef.current[2] - a.gltfPos[2])
          if (d < 2.4 && (!best || d < best.d)) best = { id: a.id, kind: a.kind, d }
        }
        onNearAnchor(best ? `${best.id} (${best.kind})` : '')
      }
    }

    if(!framesRef.current.count)framesRef.current.last=performance.now()
    framesRef.current.count += 1
    const now = performance.now()
    if (now - framesRef.current.last >= 800) {
      framesRef.current.fps = Math.round((framesRef.current.count * 1000) / (now - framesRef.current.last))
      framesRef.current.count = 0
      framesRef.current.last = now
      onStats({
        tris: gl.info.render.triangles,
        calls: gl.info.render.calls,
        fps: framesRef.current.fps,
        loadMs: Math.round(performance.now() - startRef.current),
        sizeKB: -1,
      })
    }
  })

  const m = MOODS[mood]
  return <>
    <fog attach="fog" args={[preset.id==='f_space'?'#111b40':m.fog, preset.id === 'master' ? 420 : 28, preset.id === 'master' ? 2200 : 180]} />
    <hemisphereLight intensity={m.hemiInt} color={m.hemiSky} groundColor={m.hemiGround} />
    <directionalLight
      position={m.sunPos} intensity={m.sunInt} color={m.sunColor}
      castShadow={quality !== 'low'}
      shadow-mapSize={quality === 'high' ? [2048, 2048] : [1024, 1024]}
      shadow-camera-left={-45} shadow-camera-right={45}
      shadow-camera-top={45} shadow-camera-bottom={-45}
    />
    <primitive object={root} />
    <CityWaterFx districtId={preset.id} gltfRoot={root} low={quality==='low'}/>
    {quality!=='low'&&<CanopyLayer root={root} light={m.hemiInt/1.45}/>}
    <StreetLife id={preset.id} low={quality==='low'} light={m.hemiInt/1.45}/>
    {preset.spawn&&<Bloom front={sign} low={quality==='low'} lit={false}/>}
    {(preset.id === 'bloom_cafe' || preset.id === 'd01_central') && <>
      <pointLight position={[-0.7, 2.7, -6.0]} color="#ffc87d" intensity={6.5} distance={10} decay={1.6} />
      <pointLight position={[4.8, 2.8, -8.8]} color="#ffd296" intensity={7.5} distance={10} decay={1.6} />
    </>}
    {preset.spawn && <primitive object={player.body} />}
    {(!preset.spawn || !follow) && <OrbitControls makeDefault target={preset.target} enableDamping maxPolarAngle={Math.PI * 0.495} />}
  </>
}

export default function CityExplorer() {
  const [available]=useState(webGL)
  const [presetId, setPresetId] = useState('d01_central')
  const [mood, setMood] = useState<Mood>('golden_hour')
  const [quality, setQuality] = useState<Quality>(()=>window.innerWidth<700?'low':'balanced')
  const [follow, setFollow] = useState(true)
  const [stats, setStats] = useState<PerfStats>({ tris: 0, calls: 0, fps: 0, loadMs: 0, sizeKB: 0 })
  const [nearAnchor, setNearAnchor] = useState('')
  const preset = SCENE_PRESETS.find(p => p.id === presetId) || SCENE_PRESETS[0]

  const updateStats = useCallback((next: PerfStats) => {
    setStats(prev => ({
      tris: next.tris,
      calls: next.calls,
      fps: next.fps || prev.fps,
      loadMs: next.sizeKB >= 0 ? next.loadMs : prev.loadMs,
      sizeKB: next.sizeKB >= 0 ? next.sizeKB : prev.sizeKB,
    }))
  },[])

  if(!available)return <main className="fallback"><h2>Sunbeam City</h2><a href="#city">Visit buildings in text view</a></main>
  return <main className="city3d-root" style={{ position: 'fixed', inset: 0, background: MOODS[mood].bg }}>
    <GlbErrorBoundary fallback={<div style={{padding:140}}>Unable to load this scene. <a href="#city">Return to city</a></div>}>
      <Canvas
        dpr={quality === 'high' ? [1, 2] : quality === 'balanced' ? [1, 1.5] : [0.75, 1]}
        camera={{ fov: 46, near: 0.1, far: 3500, position: preset.camera }}
        shadows={{ type: PCFSoftShadowMap }}
        gl={{ toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace, antialias: quality !== 'low' }}
        onCreated={({ gl }) => { if (import.meta.env.PROD) gl.debug.checkShaderErrors = false }}
      >
        <Suspense fallback={null}>
          <LoadedScene key={preset.id} preset={preset} mood={mood} quality={quality} follow={follow}
            onStats={updateStats} onNearAnchor={setNearAnchor} />
        </Suspense>
      </Canvas>
    </GlbErrorBoundary>

    <div style={{
      position: 'fixed', top: 14, left: 14, right: 14, display: 'flex', flexWrap: 'wrap',
      gap: 8, alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none'
    }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'auto', flexWrap: 'wrap' }}>
        <a href="#city" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 999,
          background: 'rgba(24,20,34,0.78)', color: '#fff5e4', textDecoration: 'none', fontSize: 13
        }}><ArrowLeft size={15}/>City Hub</a>

        <label style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 12,
          background: 'rgba(24,20,34,0.78)', color: '#fff5e4', fontSize: 13
        }}>
          <Compass size={15}/>
          <select aria-label="District or scene" value={presetId} onChange={e => {
            setStats({tris:0,calls:0,fps:0,loadMs:0,sizeKB:0})
            setNearAnchor('')
            setPresetId(e.target.value)
            e.target.blur()
          }}
            style={{ background: 'transparent', color: '#fff5e4', border: 'none', outline: 'none', fontSize: 13 }}>
            {SCENE_PRESETS.map(p => <option key={p.id} value={p.id} style={{ color: '#1b1824' }}>{p.label}</option>)}
          </select>
        </label>

        <label style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 12,
          background: 'rgba(24,20,34,0.78)', color: '#fff5e4', fontSize: 13
        }}>
          <Sun size={15}/>
          <select aria-label="Lighting mood" value={mood} onChange={e => setMood(e.target.value as Mood)}
            style={{ background: 'transparent', color: '#fff5e4', border: 'none', outline: 'none', fontSize: 13 }}>
            {Object.entries(MOODS).map(([k, v]) => <option key={k} value={k} style={{ color: '#1b1824' }}>{v.label}</option>)}
          </select>
        </label>

        <label style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 12,
          background: 'rgba(24,20,34,0.78)', color: '#fff5e4', fontSize: 13
        }}>
          <Layers size={15}/>
          <select aria-label="Graphics quality" value={quality} onChange={e => setQuality(e.target.value as Quality)}
            style={{ background: 'transparent', color: '#fff5e4', border: 'none', outline: 'none', fontSize: 13 }}>
            <option value="high" style={{ color: '#1b1824' }}>High</option>
            <option value="balanced" style={{ color: '#1b1824' }}>Balanced</option>
            <option value="low" style={{ color: '#1b1824' }}>Low</option>
          </select>
        </label>
        {preset.spawn && <button type="button" onClick={() => setFollow(f => !f)} aria-pressed={follow} style={{
          padding: '7px 12px', borderRadius: 12, border: 'none', cursor: 'pointer',
          background: follow ? '#ba3449' : 'rgba(24,20,34,0.78)', color: '#fff5e4', fontSize: 13, fontWeight: 700
        }}>{follow ? 'Follow face' : 'Free orbit'}</button>}
      </div>

      <div style={{
        pointerEvents: 'auto', padding: '7px 12px', borderRadius: 12,
        background: 'rgba(24,20,34,0.78)', color: '#ffebd2', fontSize: 12, fontFamily: 'monospace'
      }}>
        {stats.fps ? `${stats.fps} FPS · ` : ''}{stats.tris.toLocaleString()} tris · {stats.calls} draws · {stats.sizeKB > 0 ? `${stats.sizeKB} KB` : 'local GLB'}{preset.fantasy ? ' · FANTASY DISTRICT' : ''}
      </div>
    </div>

    {preset.spawn&&<Pad/>}
    <div className="explorer-footer" style={{
      position: 'fixed', bottom: 16, left: 16, display: 'flex', gap: 10, alignItems: 'center',
      padding: '8px 14px', borderRadius: 14, background: 'rgba(24,20,34,0.76)', color: '#fff5e4', fontSize: 13
    }}>
      <MapPin size={15}/>
      <strong>{preset.label}</strong>
      {preset.fantasy&&<a className="walk-link" href={'#walk/d12_fantasy/'+preset.id}>Walk city</a>}
      {districts.some(d=>d[0]===preset.id)&&<a className="walk-link" href={'#walk/'+preset.id}>Walk city</a>}
      {preset.id==='apt_4room'&&<a className="walk-link" href="#apartment">Furnish & walk</a>}
      {preset.spawn && <span className="walk-keys" style={{ opacity: 0.85 }}>· WASD to walk avatar · Drag to orbit</span>}
      {nearAnchor && <span className="anchor-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#ffda88' }}><Sparkles size={14}/>Near: {nearAnchor}</span>}
    </div>
  </main>
}
