import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { disposeOrganicCity3D, buildOrganicCity3D } from './organicCity3D'
import { NoToneMapping, SRGBColorSpace, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { ModelFallback } from './BlenderPlaza'
import { controls } from './controls'
import { ORGANIC_QUARTERS } from '../shared/organicCity'

const DISTRICT_LABELS: Record<string, string> = {
  d01_central: 'Central Plaza',
  d02_residential: 'Residential',
  d03_entertainment: 'Entertainment',
  d04_nature: 'Nature Park',
  d05_coastal: 'Sunset Beach',
  d06_educational: 'University',
  d07_business: 'Business',
  d08_creative: 'Creative',
  d09_romantic: 'Wedding Island',
  d10_adventure: 'Alpine Peaks',
  d11_community: 'Pet Shelter',
  d12_fantasy: 'Fantasy'
}

type ViewMode = 'aerial' | 'top'

const VIEWS: Record<ViewMode, { pos: [number, number, number]; target: [number, number, number] }> = {
  aerial: { pos: [-78, 325, 316], target: [-48, 0, -4] },
  top: { pos: [-68, 455, 10], target: [-68, 0, -6] }
}

function CityOverview({
  view, pinRefs
}: {
  view: ViewMode
  pinRefs: RefObject<(HTMLAnchorElement | null)[]>
}) {
  const { gl, camera, size, invalidate } = useThree()
  const orbitRef = useRef<OrbitControlsImpl>(null)
  const model = useMemo(() => buildOrganicCity3D(true), [])
  useEffect(() => () => disposeOrganicCity3D(model), [model])
  const proj = useMemo(() => new Vector3(), [])

  const projectPins = () => {
    const nodes = pinRefs.current
    if (!nodes) return
    for (let i = 0; i < ORGANIC_QUARTERS.length; i++) {
      const el = nodes[i]
      if (!el) continue
      const q = ORGANIC_QUARTERS[i]
      proj.set(q.label[0], Math.max(8, q.elevation * 0.2 + 9), q.label[1]).project(camera)
      const visible = proj.z >= -1 && proj.z <= 1
      el.style.left = `${(proj.x * 0.5 + 0.5) * size.width}px`
      el.style.top = `${(-proj.y * 0.5 + 0.5) * size.height}px`
      el.style.visibility = visible ? 'visible' : 'hidden'
    }
  }

  useEffect(() => {
    const prev = controls.redraw
    controls.redraw = () => { prev(); invalidate() }
    gl.domElement.dataset.citymap = 'ready'
    invalidate()
    return () => {
      controls.redraw = prev
      delete gl.domElement.dataset.citymap
    }
  }, [gl, invalidate])

  useEffect(() => {
    const v = VIEWS[view]
    camera.position.set(...v.pos)
    camera.lookAt(...v.target)
    if (orbitRef.current) {
      orbitRef.current.target.set(...v.target)
      orbitRef.current.update()
    }
    invalidate()
  }, [view, camera, invalidate])

  useFrame(projectPins)

  return <>
    <color attach="background" args={['#2f7e8e']} />
    <fog attach="fog" args={['#2f7e8e', 4200, 9000]} />
    <hemisphereLight intensity={1.75} color="#fff2e4" groundColor="#c58f79" />
    <directionalLight position={[-480, 920, 520]} intensity={2.15} color="#ffdfad" />
    <directionalLight position={[540, 420, -480]} intensity={0.65} color="#bfd9ff" />
    {/* Water outside the compact city edge */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.5, 0]}>
      <planeGeometry args={[12000, 12000]} />
      <meshStandardMaterial color="#357d8d" roughness={0.82} />
    </mesh>
    <primitive object={model} />
    <OrbitControls
      ref={orbitRef}
      makeDefault
      enableDamping
      enablePan={false}
      enableZoom={false}
      minPolarAngle={0.02}
      maxPolarAngle={Math.PI * 0.43}
      target={VIEWS[view].target}
      onChange={() => invalidate()}
    />
  </>
}

export default function CityMapStage({ view, showPins }: { view: ViewMode; showPins: boolean }) {
  const pinRefs = useRef<(HTMLAnchorElement | null)[]>([])
  return <div className="citymap-wrap" aria-label="Interactive top-down 3D map of Sunbeam City">
    <ModelFallback fallback={null}>
      <Canvas
        frameloop="demand"
        dpr={1}
        camera={{ fov: 48, near: 10, far: 7500, position: VIEWS[view].pos }}
        gl={{ toneMapping: NoToneMapping, outputColorSpace: SRGBColorSpace, antialias: true }}
        onCreated={({ gl }) => { if (import.meta.env.PROD) gl.debug.checkShaderErrors = false }}
      >
        <CityOverview view={view} pinRefs={pinRefs} />
      </Canvas>
    </ModelFallback>
    {showPins && <div className="citymap-pin-layer">
      {ORGANIC_QUARTERS.map((q, i) => (
        <a
          key={q.id}
          ref={el => { pinRefs.current[i] = el }}
          className={'citymap-pin' + (q.id === 'd01_central' ? ' core' : '')}
          style={{ position: 'absolute', transform: 'translate(-50%, -50%)', pointerEvents: 'auto' }}
          href={'#walk/' + q.id}
        >
          <i /><span>{DISTRICT_LABELS[q.id] || q.name}</span>
        </a>
      ))}
    </div>}
  </div>
}
