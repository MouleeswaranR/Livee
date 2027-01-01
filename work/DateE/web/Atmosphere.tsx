import {environmentRotation} from './ultraLight'
import {cityAsset} from './cityAssets.ts'
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js'
import {daylight,type Daylight} from './daylight'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending, BackSide, CanvasTexture, Color, DoubleSide,
  EquirectangularReflectionMapping, Euler, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial,
  PMREMGenerator, PlaneGeometry,
  SRGBColorSpace, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial,
  Vector3
} from 'three'
import { useVisit } from './session'

// --- Cached procedural local high-res PBR & botanical textures (zero remote requests) ---
const cache: Record<string, CanvasTexture> = {}

function seeded(n: number) {
  let s = n >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function getPetalTexture() {
  if (cache.petal) return cache.petal
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 34, 4, 32, 32, 28)
  g.addColorStop(0.0, 'rgba(255,255,255,0.96)')
  g.addColorStop(0.75, 'rgba(255,244,246,0.90)')
  g.addColorStop(1.0, 'rgba(255,220,228,0.0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(32, 56)
  ctx.bezierCurveTo(6, 46, 6, 12, 26, 10)
  ctx.quadraticCurveTo(32, 16, 38, 10)
  ctx.bezierCurveTo(58, 12, 58, 46, 32, 56)
  ctx.fill()
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  cache.petal = tex
  return tex
}

export function getGlowTexture() {
  if (cache.glow) return cache.glow
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
  g.addColorStop(0.0, 'rgba(255, 244, 198, 0.92)')
  g.addColorStop(0.24, 'rgba(255, 198, 108, 0.52)')
  g.addColorStop(0.55, 'rgba(255, 152, 68, 0.14)')
  g.addColorStop(1.0, 'rgba(255, 140, 60, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  cache.glow = tex
  return tex
}

export function getContactShadowTexture() {
  if (cache.ao) return cache.ao
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62)
  g.addColorStop(0.0, 'rgba(46, 28, 44, 0.46)')
  g.addColorStop(0.52, 'rgba(46, 28, 44, 0.20)')
  g.addColorStop(1.0, 'rgba(46, 28, 44, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new CanvasTexture(c)
  cache.ao = tex
  return tex
}

/** Local procedural equirectangular PMREM environment map for warm glossy brass/iron/tile reflections. */
export function ProceduralEnv({time='Dusk',photographic=false,aligned=false}:{time?:Daylight;photographic?:boolean;aligned?:boolean}) {
  const sky=daylight[time]
  const { gl, scene } = useThree()
  useEffect(() => {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 256
    const ctx = c.getContext('2d')!
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, sky.zenith)
    g.addColorStop(.36, sky.mid)
    g.addColorStop(.54, sky.horizon)
    g.addColorStop(.76, sky.ground)
    g.addColorStop(1.0, '#4a354a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 256)
    const [x,y,z]=sky.direction
    const u=256+Math.atan2(z,x)*256/Math.PI
    const v=128-Math.atan2(y,Math.hypot(x,z))*256/Math.PI
    const sg = ctx.createRadialGradient(u, v, 4, u, v, 56)
    sg.addColorStop(0, sky.key)
    sg.addColorStop(1, 'rgba(255,214,148,0)')
    ctx.fillStyle = sg
    ctx.fillRect(0, 0, 512, 256)

    const tex = new CanvasTexture(c)
    tex.colorSpace = SRGBColorSpace
    tex.mapping = EquirectangularReflectionMapping
    const pmrem = new PMREMGenerator(gl)
    let rt = pmrem.fromEquirectangular(tex)
    const previous=scene.environmentIntensity
    const rotation=scene.environmentRotation.clone()
    scene.environmentIntensity=sky.reflection
    scene.environment = rt.texture
    tex.dispose()
    pmrem.dispose()
    let active=true
    if(photographic&&time==='Dusk'){
      new HDRLoader().load(cityAsset('/heritage/evening.hdr'),hdr=>{
        if(!active){hdr.dispose();return}
        const generator=new PMREMGenerator(gl)
        const previousTarget=rt
        rt=generator.fromEquirectangular(hdr)
        scene.environment=rt.texture
        scene.environmentIntensity=.36
        if(aligned)scene.environmentRotation.copy(environmentRotation(time))
        hdr.dispose()
        generator.dispose()
        previousTarget.dispose()
      },undefined,()=>{/* Keep the local gradient when the HDR is unavailable. */})
    }
    return () => {
      active=false
      if (scene.environment === rt.texture) {scene.environment = null; scene.environmentIntensity = previous;scene.environmentRotation.copy(rotation)}
      rt.dispose()
    }
  }, [gl, scene, sky, time, photographic, aligned])
  return null
}

/** Painterly peach-apricot-lavender sunset sky dome with warm sun glow and soft horizon clouds. */
export function SunsetSkyDome() {
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new Vector3(-0.52, 0.22, -0.82).normalize() },
      uZenith: { value: new Color('#bda4cc') },
      uMid: { value: new Color('#f5baa0') },
      uHorizon: { value: new Color('#ffe6c8') },
      uSunCol: { value: new Color('#fff2c8') },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir, uZenith, uMid, uHorizon, uSunCol;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.78, h));
        float sunAmt = max(dot(normalize(vDir), uSunDir), 0.0);
        col += uSunCol * pow(sunAmt, 14.0) * 0.40;
        col += vec3(1.0, 0.96, 0.86) * smoothstep(0.996, 0.999, sunAmt) * 0.60;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }), [])

  const cloudRef = useRef<InstancedMesh>(null)
  const cloudGeo = useMemo(() => new SphereGeometry(1, 14, 10), [])
  const cloudMat = useMemo(() => new MeshBasicMaterial({ color: '#ffe3d2', fog: false }), [])
  const clouds = useMemo(() => {
    const r = seeded(909)
    const items: Matrix4[] = []
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + r() * 0.2
      const dist = 132 + r() * 26
      const baseX = Math.sin(a) * dist
      const baseZ = Math.cos(a) * dist
      const baseY = 26 + r() * 14
      for (let p = -2; p <= 2; p++) {
        const m = new Matrix4()
        const sx = 9 + r() * 6 - Math.abs(p) * 1.4
        const sy = 3.2 + r() * 2.2 - Math.abs(p) * 0.5
        const sz = 4.5 + r() * 3
        m.makeScale(sx, sy, sz)
        m.setPosition(
          baseX + Math.cos(a) * p * 7.2,
          baseY + (p === 0 ? 1.8 : -Math.abs(p) * 0.4),
          baseZ - Math.sin(a) * p * 7.2
        )
        items.push(m)
      }
    }
    return items
  }, [])

  useEffect(() => {
    if (!cloudRef.current) return
    clouds.forEach((m, i) => cloudRef.current!.setMatrixAt(i, m))
    cloudRef.current.instanceMatrix.needsUpdate = true
  }, [clouds])

  useEffect(() => () => { mat.dispose(); cloudGeo.dispose(); cloudMat.dispose() }, [mat, cloudGeo, cloudMat])

  const reduced = useVisit(s => s.reduced)
  useFrame(({ camera, clock }) => {
    if (cloudRef.current) {
      cloudRef.current.position.set(camera.position.x, 0, camera.position.z)
      if (!reduced) cloudRef.current.rotation.y = clock.elapsedTime * 0.004
    }
  })

  return <FollowCameraSky mat={mat} cloudRef={cloudRef} cloudGeo={cloudGeo} cloudMat={cloudMat} cloudsCount={clouds.length} />
}

function FollowCameraSky({ mat, cloudRef, cloudGeo, cloudMat, cloudsCount }: {
  mat: ShaderMaterial
  cloudRef: React.RefObject<InstancedMesh | null>
  cloudGeo: SphereGeometry
  cloudMat: MeshBasicMaterial
  cloudsCount: number
}) {
  const skyRef = useRef<Mesh>(null)
  useFrame(({ camera }) => {
    skyRef.current?.position.copy(camera.position)
  })
  return <>
    <mesh ref={skyRef} material={mat} renderOrder={-2} frustumCulled={false}>
      <sphereGeometry args={[210, 24, 16]} />
    </mesh>
    <instancedMesh ref={cloudRef} args={[cloudGeo, cloudMat, cloudsCount]} frustumCulled={false} />
  </>
}

/** Soft additive bloom halo sprites, scattered blossom petals, contact AO shadows, botanical cards & distant village. */
export function StreetAtmosphere({ id, low, glow=.56 }: { id: string; low: boolean; glow?:number }) {
  const glowTex = useMemo(getGlowTexture, [])
  const aoTex = useMemo(getContactShadowTexture, [])
  const petalTex = useMemo(getPetalTexture, [])

  const halos = useMemo(() => {
    const pts: [number, number, number, number][] = []
    if (id === 'd11_community') {
      pts.push([-29.78, 2.5, -0.78, 1.55], [-26.22, 2.5, -0.78, 1.55])
      for (const s of [-1, 1]) {
        pts.push([-28 + s * 6.9, 3.74, 3.7, 2.2])
        for (let i = 0; i < 6; i++) pts.push([s * 44, 3.6, i * 8 - 25, 2.0])
      }
      for (let i = 0; i <= 14; i += 2) {
        const y = 6.3 - 1.6 * Math.sin((Math.PI * i) / 14) - 0.2
        pts.push([-16 + i * 2.2, y, -6, 1.2])
      }
    } else if (id === 'd01_central') {
      for (const [x, y, z] of [[-3.2, 4.0, -3.6], [8.2, 4.0, -2.2], [-3.8, 4.0, 6.8], [4.6, 4.0, 6.8], [-11, 4.0, -4.5], [14.5, 4.0, 1.5]]) {
        pts.push([x, y, z, 2.8])
      }
    }
    return pts
  }, [id])

  const aos = useMemo(() => {
    if (id === 'd01_central') return [[-5.8,-1,5.2,5.2],[2,-3.9,14,2.6],[-8.8,4,4,3],[10,-.7,4,3],[7.6,2.9,4,1.6]] as [number,number,number,number][]
    if (id !== 'd11_community') return [] as [number, number, number, number][]
    return [
      [-23.35, 3.1, 3.2, 1.5], [-23.35, 7.3, 3.2, 1.5],
      [-30.9, 0.4, 1.8, 1.4], [-29.78, -0.88, 1.25, 1.25], [-26.22, -0.88, 1.25, 1.25],
      [-37, 1, 5.2, 5.2], [-19, 1, 5.2, 5.2], [-37.64, 6, 5.2, 5.2], [-18.36, 6, 5.2, 5.2],
    ]
  }, [id])

  const petalRef = useRef<InstancedMesh>(null)
  const petalCount = low ? 0 : (id === 'd11_community' || id === 'd01_central' || id === 'd09_romantic' ? 140 : 0)
  useEffect(() => {
    if (!petalRef.current || !petalCount) return
    const r = seeded(id === 'd11_community' ? 1111 : 2222)
    const cx = id === 'd11_community' ? -28 : 0
    const cz = id === 'd11_community' ? 7 : 2
    const m = new Matrix4()
    const col = new Color()
    for (let i = 0; i < petalCount; i++) {
      const px = cx + (r() - 0.5) * 32
      const pz = cz + (r() - 0.5) * 24
      m.makeRotationFromEuler(new Euler(-Math.PI / 2, 0, r() * Math.PI * 2))
      m.setPosition(px, 0.015 + (i % 3) * 0.002, pz)
      const s = 0.14 + r() * 0.14
      m.scale(new Vector3(s, s * 0.62, 1))
      petalRef.current.setMatrixAt(i, m)
      col.set(i % 3 === 0 ? '#ffbcc6' : i % 3 === 1 ? '#ffd8dc' : '#ff9bab')
      petalRef.current.setColorAt(i, col)
    }
    petalRef.current.instanceMatrix.needsUpdate = true
    if (petalRef.current.instanceColor) petalRef.current.instanceColor.needsUpdate = true
  }, [id, petalCount])

  const petalGeo = useMemo(() => new PlaneGeometry(1, 1), [])
  useEffect(() => () => { petalGeo.dispose() }, [petalGeo])
  const spriteMat = useMemo(() => new SpriteMaterial({
    map: glowTex, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: glow
  }), [glowTex,glow])
  const aoMat = useMemo(() => new MeshBasicMaterial({
    map: aoTex, transparent: true, depthWrite: false, side: DoubleSide
  }), [aoTex])
  useEffect(() => () => spriteMat.dispose(), [spriteMat])
  useEffect(() => () => aoMat.dispose(), [aoMat])

  if (low) return null
  return <>
    {halos.map(([x, y, z, s], i) => (
      <sprite key={i} position={[x, y, z]} scale={[s, s, 1]} material={spriteMat} />
    ))}
    {aos.map(([x, z, w, d], i) => (
      <mesh key={'ao' + i} position={[x, 0.032, z]} rotation={[-Math.PI / 2, 0, 0]} material={aoMat}>
        <planeGeometry args={[w, d]} />
      </mesh>
    ))}
    {petalCount > 0 && (
      <instancedMesh ref={petalRef} args={[petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshBasicMaterial map={petalTex} transparent alphaTest={0.08} opacity={0.94} depthWrite={false} />
      </instancedMesh>
    )}
    {id === 'd11_community' && <DistantHillsideVillage />}
  </>
}

/** Soft Mediterranean hillside village pushed cleanly to the horizon so sunset sky stays wide open above Pet Shelter. */
function DistantHillsideVillage() {
  const houses = useMemo(() => {
    const r = seeded(551)
    return Array.from({ length: 18 }, (_, i) => ({
      x: -74 + i * 7.8 + (r() - 0.5) * 3,
      y: 2.2 + Math.sin(i * 0.45) * 1.4 + (r() * 1.6),
      z: -108 - r() * 14,
      w: 3.6 + r() * 2.6,
      h: 3.2 + r() * 3.8,
      wall: ['#f1d4b8', '#eac0a6', '#e8ccb6', '#f2dfc8'][i % 4],
      roof: ['#c66b52', '#b95944', '#d17c5f'][i % 3],
    }))
  }, [])
  return <group>
    <mesh position={[-42, -1.8, -124]} scale={[2.2, 0.14, 0.45]}>
      <sphereGeometry args={[38, 22, 12]} />
      <meshStandardMaterial color="#8fa56c" roughness={0.95} />
    </mesh>
    <mesh position={[38, -2.2, -128]} scale={[2.0, 0.13, 0.45]}>
      <sphereGeometry args={[36, 20, 12]} />
      <meshStandardMaterial color="#9bb078" roughness={0.95} />
    </mesh>
    {houses.map((h, i) => (
      <group key={i} position={[h.x, h.y, h.z]}>
        <mesh position={[0, h.h / 2, 0]}>
          <boxGeometry args={[h.w, h.h, h.w * 0.85]} />
          <meshStandardMaterial color={h.wall} roughness={0.85} />
        </mesh>
        <mesh position={[0, h.h + 0.75, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[h.w * 0.76, 1.6, 4]} />
          <meshStandardMaterial color={h.roof} roughness={0.8} />
        </mesh>
      </group>
    ))}
    {Array.from({ length: 16 }, (_, i) => (
      <mesh key={'c' + i} position={[-68 + i * 9, 4.2 + Math.sin(i) * 1.1, -98 - (i % 3) * 7]}>
        <coneGeometry args={[1.15, 6.2, 7]} />
        <meshStandardMaterial color="#5c7946" roughness={0.92} />
      </mesh>
    ))}
  </group>
}

export { Sprite }
