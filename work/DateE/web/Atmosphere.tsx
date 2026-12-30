import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending, BackSide, CanvasTexture, Color, DoubleSide,
  EquirectangularReflectionMapping, Euler, InstancedMesh, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  PMREMGenerator, PlaneGeometry, RepeatWrapping,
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

/** Convert a grayscale heightfield canvas into a crisp Sobel tangent-space RGB normal map. */
function heightToNormal(srcCanvas: HTMLCanvasElement, strength = 2.4, repeatX = 1, repeatY = 1): CanvasTexture {
  const w = srcCanvas.width, h = srcCanvas.height
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!
  const src = sctx.getImageData(0, 0, w, h).data
  const dstCanvas = document.createElement('canvas')
  dstCanvas.width = w; dstCanvas.height = h
  const dctx = dstCanvas.getContext('2d')!
  const out = dctx.createImageData(w, h)
  const hAt = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = hAt(x - 1, y - 1), t = hAt(x, y - 1), tr = hAt(x + 1, y - 1)
      const l = hAt(x - 1, y), r = hAt(x + 1, y)
      const bl = hAt(x - 1, y + 1), b = hAt(x, y + 1), br = hAt(x + 1, y + 1)
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength
      const dz = 1.0
      const inv = 1 / Math.hypot(dx, dy, dz)
      const i = (y * w + x) * 4
      out.data[i] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255)
      out.data[i + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255)
      out.data[i + 2] = Math.round(((dz * inv) * 0.5 + 0.5) * 255)
      out.data[i + 3] = 255
    }
  }
  dctx.putImageData(out, 0, 0)
  const tex = new CanvasTexture(dstCanvas)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.anisotropy = 16
  return tex
}

/** High-resolution 1024x1024 painted European sandstone flagstone PBR set (albedo + Sobel normal + roughness). */
export function getPavingTextures(repeatX: number, repeatY: number) {
  const S = 1024
  const cColor = document.createElement('canvas')
  const cHeight = document.createElement('canvas')
  const cRough = document.createElement('canvas')
  cColor.width = cColor.height = cHeight.width = cHeight.height = cRough.width = cRough.height = S
  const ctxC = cColor.getContext('2d')!
  const ctxH = cHeight.getContext('2d')!
  const ctxR = cRough.getContext('2d')!

  // Delicate warm mortar bed (subtle recessed seam, never thick cartoon brown)
  ctxC.fillStyle = '#b48a6e'
  ctxC.fillRect(0, 0, S, S)
  ctxH.fillStyle = '#555555'
  ctxH.fillRect(0, 0, S, S)
  ctxR.fillStyle = '#f0f0f0'
  ctxR.fillRect(0, 0, S, S)

  const r = seeded(777)
  // Soft silky sandstone tones closely matching reference palette
  const tones = ['#ebd0b2', '#efd6ba', '#e5c6a5', '#f2dac1', '#e8cbb0', '#e0bfa0']
  const rows = 8, rh = S / rows
  const cols = 4, cw = S / cols

  for (let i = 0; i < rows; i++) {
    const shift = (i % 2) * (cw * 0.5)
    for (let j = -1; j <= cols; j++) {
      const u = j * cw + shift
      const v = i * rh
      const pad = 3 // tight razor-crisp hairline chamfer seam!
      const sw = cw - pad * 2
      const sh = rh - pad * 2
      const base = tones[Math.floor(r() * tones.length)]

      // Main stone with subtle vertical sunlit gradient
      const grad = ctxC.createLinearGradient(u, v + pad, u, v + sh)
      grad.addColorStop(0.0, '#f8e6ce')
      grad.addColorStop(0.18, base)
      grad.addColorStop(0.88, base)
      grad.addColorStop(1.0, '#d5ad8d')
      ctxC.fillStyle = grad
      ctxC.beginPath(); ctxC.roundRect(u + pad, v + pad, sw, sh, 10); ctxC.fill()

      // Fine painterly mineral speckles & subtle brushed stone streaks
      for (let k = 0; k < 28; k++) {
        ctxC.fillStyle = k % 2 ? 'rgba(255,248,228,0.12)' : 'rgba(130,86,62,0.08)'
        ctxC.beginPath()
        ctxC.ellipse(u + 14 + r() * (sw - 28), v + 12 + r() * (sh - 24), 4 + r() * 14, 2 + r() * 6, r() * 0.6, 0, Math.PI * 2)
        ctxC.fill()
      }
      // Subtle micro-chipped corner bevel highlight
      ctxC.strokeStyle = 'rgba(255,246,222,0.28)'
      ctxC.lineWidth = 2
      ctxC.beginPath(); ctxC.roundRect(u + pad + 1.5, v + pad + 1.5, sw - 3, sh - 3, 9); ctxC.stroke()

      // Smoothly beveled raised flagstone heightfield for crisp Sobel normal map
      const hv = 205 + Math.floor(r() * 34)
      ctxH.fillStyle = `rgb(${hv},${hv},${hv})`
      ctxH.beginPath(); ctxH.roundRect(u + pad + 2, v + pad + 2, sw - 4, sh - 4, 10); ctxH.fill()
      ctxH.strokeStyle = 'rgb(148,148,148)'
      ctxH.lineWidth = 4
      ctxH.beginPath(); ctxH.roundRect(u + pad + 1, v + pad + 1, sw - 2, sh - 2, 10); ctxH.stroke()

      // Soft roughness variation across stones so golden sun skims naturally
      const rv = 148 + Math.floor(r() * 58)
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`
      ctxR.beginPath(); ctxR.roundRect(u + pad, v + pad, sw, sh, 10); ctxR.fill()
    }
  }

  const map = new CanvasTexture(cColor)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(repeatX, repeatY)
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 16

  const normalMap = heightToNormal(cHeight, 1.55, repeatX, repeatY)
  const roughnessMap = new CanvasTexture(cRough)
  roughnessMap.wrapS = roughnessMap.wrapT = RepeatWrapping
  roughnessMap.repeat.set(repeatX, repeatY)
  roughnessMap.minFilter = LinearMipmapLinearFilter
  roughnessMap.anisotropy = 16

  return { map, normalMap, roughnessMap }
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
export function ProceduralEnv() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 256
    const ctx = c.getContext('2d')!
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0.0, '#7868a6')
    g.addColorStop(0.36, '#eda492')
    g.addColorStop(0.54, '#ffe1b6')
    g.addColorStop(0.76, '#b8856c')
    g.addColorStop(1.0, '#4a354a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 256)
    const sg = ctx.createRadialGradient(160, 112, 4, 160, 112, 56)
    sg.addColorStop(0, 'rgba(255,250,224,1)')
    sg.addColorStop(1, 'rgba(255,214,148,0)')
    ctx.fillStyle = sg
    ctx.fillRect(0, 0, 512, 256)

    const tex = new CanvasTexture(c)
    tex.colorSpace = SRGBColorSpace
    tex.mapping = EquirectangularReflectionMapping
    const pmrem = new PMREMGenerator(gl)
    const rt = pmrem.fromEquirectangular(tex)
    scene.environment = rt.texture
    tex.dispose()
    pmrem.dispose()
    return () => {
      if (scene.environment === rt.texture) scene.environment = null
      rt.dispose()
    }
  }, [gl, scene])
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
export function StreetAtmosphere({ id, low }: { id: string; low: boolean }) {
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
    map: glowTex, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.56
  }), [glowTex])
  const aoMat = useMemo(() => new MeshBasicMaterial({
    map: aoTex, transparent: true, depthWrite: false, side: DoubleSide
  }), [aoTex])
  useEffect(() => () => { spriteMat.dispose(); aoMat.dispose() }, [spriteMat, aoMat])

  if (low) return null
  return <>
    {halos.map(([x, y, z, s], i) => (
      <sprite key={i} position={[x, y, z]} scale={[s, s, 1]} material={spriteMat} />
    ))}
    {aos.map(([x, z, w, d], i) => (
      <mesh key={'ao' + i} position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, 0]} material={aoMat}>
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
