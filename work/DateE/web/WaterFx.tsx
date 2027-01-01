import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, NormalBlending,
  Points, PointsMaterial, ShaderMaterial, type Object3D
} from 'three'
import type { PremiumPlaceSpec } from '../shared/premiumPlaces'

export type WaterTier = 'low' | 'full' | 'ultra'

const WATER_NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}
`

function makeMistTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  g.addColorStop(0, 'rgba(244,251,255,0.75)')
  g.addColorStop(0.45, 'rgba(220,242,250,0.34)')
  g.addColorStop(1, 'rgba(210,238,248,0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const tex = new CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function makeDropletTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15)
  g.addColorStop(0, 'rgba(255,255,255,1.0)')
  g.addColorStop(0.55, 'rgba(220,248,255,0.85)')
  g.addColorStop(1, 'rgba(200,238,255,0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  const tex = new CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function makeKyotoPondMaterial(ultra: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new Color('#218b82') },
      uDeep: { value: new Color('#0c434a') },
      uSkyHor: { value: new Color('#e8b29b') },
      uSkyTop: { value: new Color('#473f69') },
      uSunDir: { value: new Color('#ffd9a0') },
      uUltra: { value: ultra ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        float d1 = length(wp.xz - vec2(-10.16, -1.58));
        float d2 = length(wp.xz - vec2(-8.76, -1.64));
        float ripple = sin(d1 * 8.0 - uTime * 4.4) * exp(-d1 * 0.48) * 0.028
                     + sin(d2 * 9.5 - uTime * 4.9) * exp(-d2 * 0.56) * 0.018;
        float swell = sin(wp.x * 0.85 + uTime * 0.9) * cos(wp.z * 1.1 - uTime * 0.7) * 0.012;
        pos.z += ripple + swell; // local Z is world Y after -PI/2 X rotation
        vec4 worldFinal = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldFinal.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldFinal;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow, uDeep, uSkyHor, uSkyTop, uSunDir;
      uniform float uUltra;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      ${WATER_NOISE_GLSL}

      float waveHeight(vec2 p) {
        float w = fbm2(p * 0.72 + vec2(uTime * 0.14, -uTime * 0.11));
        w += 0.45 * fbm2(p * 1.65 + vec2(-uTime * 0.22, uTime * 0.18));
        float d1 = length(p - vec2(-10.16, -1.58));
        float d2 = length(p - vec2(-8.76, -1.64));
        w += 0.34 * sin(d1 * 8.8 - uTime * 4.8) * exp(-d1 * 0.42);
        w += 0.22 * sin(d2 * 10.2 - uTime * 5.2) * exp(-d2 * 0.52);
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.09;
        float hC = waveHeight(p);
        float hX = waveHeight(p + vec2(eps, 0.0));
        float hZ = waveHeight(p + vec2(0.0, eps));
        vec3 N = normalize(vec3((hC - hX) * 2.4, 1.0, (hC - hZ) * 2.4));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(N, V), 0.02);
        float fresnel = clamp(0.08 + 0.92 * pow(1.0 - ndotv, 3.6), 0.0, 1.0);

        // Edge proximity for shallow emerald rim revealing riverbed stones
        float edgeX = min(vUv.x, 1.0 - vUv.x) * 27.4;
        float edgeZ = min(vUv.y, 1.0 - vUv.y) * 8.2;
        float shoreDist = min(edgeX, edgeZ);
        float depth = smoothstep(0.0, 1.75, shoreDist);

        // Underwater caustic shimmer
        float caust = pow(max(0.0, fbm2(p * 1.55 + N.xz * 0.8 + uTime * 0.24)), 2.2) * (0.45 + 0.35 * uUltra);
        vec3 waterCol = mix(uShallow, uDeep, depth) + vec3(0.28, 0.58, 0.52) * caust * (1.0 - depth * 0.45);

        // Dusk sky Fresnel reflection + warm lantern sheen near the bridge & tea pavilion
        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHor, uSkyTop, clamp(R.y * 1.8, 0.0, 1.0));
        float sunSpec = pow(max(dot(R, normalize(vec3(-0.35, 0.48, -0.80))), 0.0), 42.0);
        float lanternDist = length(p - vec2(0.0, 1.8));
        float lanternRefl = exp(-lanternDist * 0.20) * (0.28 + 0.22 * sin(p.x * 3.1 + uTime * 2.4) * cos(p.y * 2.7 - uTime * 1.9));
        vec3 col = mix(waterCol, skyRefl, fresnel * 0.44);
        col += uSunDir * (sunSpec * 0.85 + lanternRefl * 0.28);

        // Expanding aerated white foam rings under twin waterfall chutes + bank meniscus
        float d1 = length(p - vec2(-10.16, -1.58));
        float d2 = length(p - vec2(-8.76, -1.64));
        float dPlunge = min(d1, d2);
        float fn = fbm2(p * 2.9 - vec2(0.0, uTime * 0.72));
        float plungeFoam = smoothstep(1.65, 0.30, dPlunge + (fn - 0.5) * 0.55);
        float rippleRing = smoothstep(0.68, 0.96, sin(dPlunge * 7.8 - uTime * 4.4)) * exp(-dPlunge * 0.55) * 0.48;
        float bankFoam = smoothstep(0.45, 0.02, shoreDist + (fn - 0.5) * 0.22) * 0.38;
        float foam = clamp(plungeFoam * 0.88 + rippleRing + bankFoam, 0.0, 1.0);
        col = mix(col, vec3(0.92, 0.97, 0.99), foam);

        // Translucent shallow window so riverbed pebbles & undulating koi shine clearly!
        float alpha = clamp(mix(0.44, 0.72, depth) + fresnel * 0.14 + foam * 0.24, 0.42, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `
  })
}

function makeWaterfallChuteMaterial(ultra: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new Color('#5bc8db') },
      uFoam: { value: new Color('#f1fbff') },
      uUltra: { value: ultra ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCore, uFoam;
      uniform float uUltra;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      ${WATER_NOISE_GLSL}

      void main() {
        // World-space drop height ensures streaks ALWAYS fall DOWN regardless of glTF UV flip!
        float hNorm = clamp((3.24 - vWorldPos.y) / 3.38, 0.0, 1.0);
        bool isUpperPool = vWorldNormal.y > 0.72 && vWorldPos.y > 2.98;
        float xCoord = isUpperPool ? vWorldPos.x * 0.65 : vUv.x;

        // Multi-speed vertical turbulent foam streaks
        float t1 = uTime * 2.55;
        float t2 = uTime * 4.10;
        float warp = (fbm2(vec2(xCoord * 6.0, hNorm * 3.5 - t1 * 0.45)) - 0.5) * 0.28;
        float s1 = fbm2(vec2((xCoord + warp) * 14.0, hNorm * 4.2 - t1));
        float s2 = fbm2(vec2((xCoord - warp * 0.6) * 26.0, hNorm * 7.0 - t2));
        float streaks = smoothstep(0.32, 0.80, s1 * 0.62 + s2 * 0.48);

        // Aerated white foam crests over top lip, middle basalt shelf, and plunge base!
        float topCrest = smoothstep(0.16, 0.0, hNorm) * 0.72;
        float midBreak = exp(-pow((hNorm - 0.50) / 0.11, 2.0)) * 0.62;
        float baseSplash = smoothstep(0.80, 1.0, hNorm) * 0.90;
        float foam = clamp(streaks * 0.78 + topCrest + midBreak + baseSplash, 0.0, 1.0);

        // Cool translucent aqua core showing wet dark rock right behind
        float shimmer = 0.08 * sin(xCoord * 36.0 + hNorm * 22.0 - t2 * 1.6);
        vec3 col = mix(uCore, uFoam, foam) + vec3(0.08, 0.14, 0.16) * (shimmer + uUltra * 0.10);

        // Soft feathery lateral sheet edges (keep upper feeder pool solid)
        float sideFade = isUpperPool ? 1.0 : smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float alpha = sideFade * clamp(mix(0.46, 0.90, foam), 0.0, 0.94);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  })
}

function makePlungeFoamMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      ${WATER_NOISE_GLSL}
      void main() {
        vec2 p = vWorldPos.xz;
        float d1 = length(p - vec2(-10.16, -1.58));
        float d2 = length(p - vec2(-8.76, -1.64));
        float d = min(d1, d2);
        vec2 dir = normalize(p - vec2(-9.55, -1.62) + vec2(0.001));
        float churn = fbm2(p * 3.8 - dir * uTime * 1.15);
        float cell = fbm2(p * 7.2 + vec2(uTime * 0.55, -uTime * 0.85));
        float boil = smoothstep(0.28, 0.78, churn * 0.6 + cell * 0.5);
        float falloff = smoothstep(1.42, 0.25, d + (churn - 0.5) * 0.45);
        float alpha = clamp(boil * falloff * 0.92, 0.0, 0.92);
        if (alpha < 0.04) discard;
        vec3 col = mix(vec3(0.76, 0.93, 0.97), vec3(0.97, 0.99, 1.0), boil);
        gl_FragColor = vec4(col, alpha);
      }
    `
  })
}

function makeInfinityPoolMaterial(ultra: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uUltra: { value: ultra ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        pos.z += sin(wp.x * 1.9 + uTime * 1.8) * cos(wp.z * 2.3 - uTime * 1.4) * 0.014;
        vec4 worldFinal = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldFinal.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldFinal;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uUltra;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      ${WATER_NOISE_GLSL}
      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.07;
        float hC = fbm2(p * 1.35 + vec2(uTime * 0.28, -uTime * 0.20));
        float hX = fbm2((p + vec2(eps, 0.0)) * 1.35 + vec2(uTime * 0.28, -uTime * 0.20));
        float hZ = fbm2((p + vec2(0.0, eps)) * 1.35 + vec2(uTime * 0.28, -uTime * 0.20));
        vec3 N = normalize(vec3((hC - hX) * 2.1, 1.0, (hC - hZ) * 2.1));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float fresnel = pow(1.0 - max(dot(N, V), 0.02), 3.2);
        // Sparkling turquoise caustics over cream Cycladic deck below
        float c1 = fbm2(p * 2.2 + vec2(uTime * 0.35, uTime * 0.22));
        float c2 = fbm2(p * 3.1 - vec2(uTime * 0.24, -uTime * 0.31));
        float caust = pow(clamp(1.0 - abs(c1 - c2) * 3.0, 0.0, 1.0), 3.0);
        vec3 base = mix(vec3(0.05, 0.68, 0.80), vec3(0.08, 0.48, 0.68), smoothstep(0.0, 1.0, vUv.y));
        base += vec3(0.32, 0.88, 0.94) * caust * (0.42 + 0.24 * uUltra);
        vec3 sky = mix(vec3(1.0, 0.72, 0.56), vec3(0.38, 0.48, 0.80), clamp(R.y * 1.9, 0.0, 1.0));
        float sunSpec = pow(max(dot(R, normalize(vec3(-0.30, 0.22, -0.92))), 0.0), 48.0);
        float edgeGlow = smoothstep(0.92, 1.0, vUv.y) * 0.45;
        vec3 col = mix(base, sky, fresnel * 0.58) + vec3(1.0, 0.86, 0.64) * sunSpec * 0.95 + vec3(0.92, 0.99, 1.0) * edgeGlow;
        gl_FragColor = vec4(col, clamp(0.76 + fresnel * 0.16, 0.74, 0.94));
      }
    `
  })
}

function makeAegeanSeaMaterial(ultra: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new Color('#e89c78') },
      uUltra: { value: ultra ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        pos.z += sin(wp.x * 0.11 + uTime * 0.65) * 0.34
               + cos(wp.z * 0.14 - uTime * 0.52) * 0.28;
        vec4 worldFinal = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldFinal.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldFinal;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uUltra;
      varying vec3 vWorldPos;
      ${WATER_NOISE_GLSL}
      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.65;
        float hC = fbm2(p * 0.08 + vec2(uTime * 0.08, -uTime * 0.06)) + 0.35 * fbm2(p * 0.24 - uTime * 0.12);
        float hX = fbm2((p + vec2(eps, 0.0)) * 0.08 + vec2(uTime * 0.08, -uTime * 0.06)) + 0.35 * fbm2((p + vec2(eps, 0.0)) * 0.24 - uTime * 0.12);
        float hZ = fbm2((p + vec2(0.0, eps)) * 0.08 + vec2(uTime * 0.08, -uTime * 0.06)) + 0.35 * fbm2((p + vec2(0.0, eps)) * 0.24 - uTime * 0.12);
        vec3 N = normalize(vec3((hC - hX) * 2.2, 1.0, (hC - hZ) * 2.2));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float fresnel = pow(1.0 - max(dot(N, V), 0.02), 3.0);
        vec3 deep = mix(vec3(0.04, 0.20, 0.44), vec3(0.08, 0.38, 0.62), clamp(hC, 0.0, 1.0));
        vec3 sky = mix(vec3(0.96, 0.64, 0.48), vec3(0.26, 0.36, 0.68), clamp(R.y * 2.1, 0.0, 1.0));
        vec3 sunDir = normalize(vec3(-28.0, 14.0, -88.0));
        float glitter = pow(max(dot(R, sunDir), 0.0), 34.0) * (1.2 + 0.4 * uUltra)
                      + pow(max(dot(R, sunDir), 0.0), 8.0) * 0.35;
        vec3 col = mix(deep, sky, fresnel * 0.66) + vec3(1.0, 0.80, 0.48) * glitter;
        float dist = length(cameraPosition - vWorldPos);
        float fog = smoothstep(55.0, 155.0, dist);
        col = mix(col, uFogColor, fog);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

type SprayParticle = {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  age: number; life: number; src: 0 | 1
}

function WaterfallSprayAndMist({ ultra, reduced }: { ultra: boolean; reduced: boolean }) {
  const mistTex = useMemo(() => makeMistTexture(), [])
  const dropTex = useMemo(() => makeDropletTexture(), [])
  const sprayCount = ultra ? 120 : 72
  const mistCount = ultra ? 28 : 18

  const { sprayGeo, sprayMat, sprayData, mistGeo, mistMat, mistData } = useMemo(() => {
    const sPos = new Float32Array(sprayCount * 3)
    const sData: SprayParticle[] = []
    for (let i = 0; i < sprayCount; i++) {
      const src = (i % 3 === 0 ? 1 : 0) as 0 | 1
      const ox = src === 0 ? -10.16 : -8.76
      const oz = src === 0 ? -1.58 : -1.64
      const life = 0.55 + Math.random() * 0.65
      const age = Math.random() * life
      const p: SprayParticle = {
        x: ox + (Math.random() - 0.5) * 0.85,
        y: -0.08,
        z: oz + (Math.random() - 0.5) * 0.45,
        vx: (Math.random() - 0.5) * 1.15,
        vy: 0.95 + Math.random() * 1.45,
        vz: 0.55 + Math.random() * 1.35,
        age, life, src
      }
      sData.push(p)
      sPos[i * 3] = p.x; sPos[i * 3 + 1] = p.y; sPos[i * 3 + 2] = p.z
    }
    const sGeo = new BufferGeometry()
    sGeo.setAttribute('position', new Float32BufferAttribute(sPos, 3))
    const sMat = new PointsMaterial({
      map: dropTex, color: '#eaf9ff', size: ultra ? 0.16 : 0.13, transparent: true,
      opacity: ultra ? 0.84 : 0.70, depthWrite: false, blending: AdditiveBlending
    })

    const mPos = new Float32Array(mistCount * 3)
    const mData: { age: number; life: number; ox: number; oz: number; drift: number }[] = []
    for (let i = 0; i < mistCount; i++) {
      const ox = -9.50 + (Math.random() - 0.5) * 2.4
      const oz = -1.45 + (Math.random() - 0.5) * 0.9
      const life = 2.6 + Math.random() * 1.8
      const age = Math.random() * life
      mData.push({ age, life, ox, oz, drift: 0.25 + Math.random() * 0.45 })
      mPos[i * 3] = ox; mPos[i * 3 + 1] = 0.2 + age * 0.55; mPos[i * 3 + 2] = oz
    }
    const mGeo = new BufferGeometry()
    mGeo.setAttribute('position', new Float32BufferAttribute(mPos, 3))
    const mMat = new PointsMaterial({
      map: mistTex, color: '#e8f7ff', size: ultra ? 2.4 : 1.9, transparent: true,
      opacity: ultra ? 0.28 : 0.20, depthWrite: false, blending: NormalBlending
    })
    return { sprayGeo: sGeo, sprayMat: sMat, sprayData: sData, mistGeo: mGeo, mistMat: mMat, mistData: mData }
  }, [mistTex, dropTex, sprayCount, mistCount, ultra])

  const sprayRef = useRef<Points>(null)
  const mistRef = useRef<Points>(null)

  useEffect(() => () => {
    mistTex.dispose()
    dropTex.dispose()
    sprayGeo.dispose(); sprayMat.dispose()
    mistGeo.dispose(); mistMat.dispose()
  }, [mistTex, dropTex, sprayGeo, sprayMat, mistGeo, mistMat])

  useFrame((_, rawDt) => {
    if (reduced) return
    const dt = Math.min(rawDt, 0.06)
    if (sprayRef.current) {
      const attr = sprayRef.current.geometry.attributes.position as Float32BufferAttribute
      for (let i = 0; i < sprayData.length; i++) {
        const p = sprayData[i]
        p.age += dt
        if (p.age >= p.life) {
          const ox = p.src === 0 ? -10.16 : -8.76
          const oz = p.src === 0 ? -1.58 : -1.64
          p.age = 0
          p.x = ox + (Math.random() - 0.5) * 0.90
          p.y = -0.06
          p.z = oz + (Math.random() - 0.5) * 0.35
          p.vx = (Math.random() - 0.5) * 1.15
          p.vy = 0.95 + Math.random() * 1.45
          p.vz = 0.55 + Math.random() * 1.35
        } else {
          p.vy -= 4.8 * dt
          p.x += p.vx * dt
          p.y = Math.max(-0.10, p.y + p.vy * dt)
          p.z += p.vz * dt
        }
        attr.setXYZ(i, p.x, p.y, p.z)
      }
      attr.needsUpdate = true
    }
    if (mistRef.current) {
      const attr = mistRef.current.geometry.attributes.position as Float32BufferAttribute
      for (let i = 0; i < mistData.length; i++) {
        const m = mistData[i]
        m.age = (m.age + dt) % m.life
        const t = m.age / m.life
        attr.setXYZ(i, m.ox + t * m.drift * 1.4, -0.05 + t * 1.85, m.oz + t * 1.65)
      }
      attr.needsUpdate = true
    }
  })

  return (
    <>
      <points ref={sprayRef} geometry={sprayGeo} material={sprayMat} renderOrder={3} />
      <points ref={mistRef} geometry={mistGeo} material={mistMat} renderOrder={3} />
    </>
  )
}

type KoiSpec = {
  side: -1 | 1
  cx: number; cz: number; rx: number; rz: number
  speed: number; phase: number; scale: number
  bodyColor: string; spotColor: string
}

const KOI_SPECS: KoiSpec[] = [
  { side: -1, cx: -6.0, cz: 1.9, rx: 2.3, rz: 1.7, speed: 0.42, phase: 0.0, scale: 1.0, bodyColor: '#f7f3eb', spotColor: '#eb5731' },
  { side: -1, cx: -7.2, cz: 3.1, rx: 2.6, rz: 1.4, speed: 0.36, phase: 1.9, scale: 0.92, bodyColor: '#f27038', spotColor: '#fff5e6' },
  { side: -1, cx: -5.2, cz: 0.6, rx: 1.9, rz: 1.4, speed: 0.48, phase: 3.4, scale: 0.85, bodyColor: '#f5be41', spotColor: '#fff2cc' },
  { side: -1, cx: -8.6, cz: 3.6, rx: 2.2, rz: 1.2, speed: 0.34, phase: 4.8, scale: 1.05, bodyColor: '#f5f0e6', spotColor: '#d93829' },
  { side: -1, cx: -5.4, cz: 3.4, rx: 1.7, rz: 1.1, speed: 0.44, phase: 2.7, scale: 0.8, bodyColor: '#f48942', spotColor: '#262022' },
  { side: 1, cx: 6.4, cz: 1.8, rx: 2.9, rz: 1.9, speed: 0.39, phase: 0.7, scale: 1.06, bodyColor: '#f7f3eb', spotColor: '#eb5731' },
  { side: 1, cx: 8.2, cz: 2.7, rx: 2.4, rz: 1.6, speed: 0.33, phase: 2.3, scale: 0.94, bodyColor: '#f4a93b', spotColor: '#fff2d6' },
  { side: 1, cx: 5.2, cz: 0.5, rx: 2.1, rz: 1.4, speed: 0.46, phase: 4.1, scale: 0.88, bodyColor: '#e85b35', spotColor: '#f9f5ee' },
  { side: 1, cx: 9.0, cz: 0.8, rx: 2.0, rz: 1.7, speed: 0.37, phase: 5.4, scale: 0.96, bodyColor: '#f7f3eb', spotColor: '#f49030' },
  { side: 1, cx: 6.8, cz: 3.8, rx: 2.7, rz: 1.1, speed: 0.41, phase: 1.2, scale: 0.82, bodyColor: '#ef6a3d', spotColor: '#262224' }
]

function ArticulatedKoiSchool({ count, low, reduced }: { count: number; low: boolean; reduced: boolean }) {
  const koiY = low ? -0.095 : -0.195
  const roots = useRef<(Group | null)[]>([])
  const tails = useRef<(Group | null)[]>([])
  const fins = useRef<(Group | null)[]>([])
  const list = useMemo(() => KOI_SPECS.slice(0, count), [count])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < list.length; i++) {
      const k = list[i]
      const g = roots.current[i]
      if (!g) continue
      const ang = (reduced ? 0 : t * k.speed) + k.phase
      let x = k.cx + Math.cos(ang) * k.rx
      let z = k.cz + Math.sin(ang * 1.18) * k.rz
      let dx = -Math.sin(ang) * k.rx
      let dz = Math.cos(ang * 1.18) * k.rz * 1.18
      // Stay clear of vermilion bridge piers (|x| > 2.35) and plunge foam (-9.2, -1.6)
      if (k.side < 0) x = Math.min(x, -2.55)
      else x = Math.max(x, 2.55)
      const dp = Math.hypot(x + 9.5, z + 1.6)
      if (dp < 2.65) {
        const push = (2.65 - dp) / Math.max(dp, 0.01)
        x += (x + 9.5) * push
        z += (z + 1.6) * push
        dx += 0.25
        dz += 0.45
      }
      g.position.set(x, koiY, z)
      g.rotation.y = Math.atan2(dx, dz)
      const sway = reduced ? 0 : Math.sin(t * 7.6 + k.phase * 2.1)
      const tail = tails.current[i]
      const rear = fins.current[i]
      if (rear) rear.rotation.y = sway * 0.24
      if (tail) tail.rotation.y = sway * 0.46
    }
  })

  return (
    <>
      {list.map((k, i) => (
        <group key={i} ref={el => { roots.current[i] = el }} scale={k.scale * 1.18} position={[k.cx, koiY, k.cz]}>
          {/* Plump head + tapered torso */}
          <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 1.0, 0.72]}>
            <capsuleGeometry args={[0.095, 0.22, 5, 10]} />
            <meshStandardMaterial color={k.bodyColor} roughness={0.22} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.042, 0.04]} scale={[1.0, 0.45, 1.25]}>
            <sphereGeometry args={[0.075, 8, 6]} />
            <meshStandardMaterial color={k.spotColor} roughness={0.24} />
          </mesh>
          {/* Side pectoral fins */}
          <mesh position={[0.10, -0.02, 0.06]} rotation={[0, -0.65, -0.2]}>
            <boxGeometry args={[0.14, 0.012, 0.07]} />
            <meshStandardMaterial color={k.bodyColor} transparent opacity={0.78} roughness={0.3} />
          </mesh>
          <mesh position={[-0.10, -0.02, 0.06]} rotation={[0, 0.65, 0.2]}>
            <boxGeometry args={[0.14, 0.012, 0.07]} />
            <meshStandardMaterial color={k.bodyColor} transparent opacity={0.78} roughness={0.3} />
          </mesh>
          {/* Articulated rear segment + wagging forked caudal fin */}
          <group ref={el => { fins.current[i] = el }} position={[0, 0, -0.17]}>
            <mesh position={[0, 0, -0.09]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.85, 1.0, 0.72]}>
              <coneGeometry args={[0.088, 0.22, 8]} />
              <meshStandardMaterial color={k.spotColor} roughness={0.24} />
            </mesh>
            <group ref={el => { tails.current[i] = el }} position={[0, 0, -0.19]}>
              <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]} scale={[0.16, 1.0, 1.1]}>
                <coneGeometry args={[0.10, 0.20, 4]} />
                <meshStandardMaterial color={k.bodyColor} transparent opacity={0.86} roughness={0.28} />
              </mesh>
            </group>
          </group>
        </group>
      ))}
    </>
  )
}

function TsukubaiTrickle({ reduced }: { reduced: boolean }) {
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){
        float d = length(vUv - 0.5) * 2.0;
        float ring = smoothstep(0.4, 1.0, sin(d * 18.0 - uTime * 5.0)) * (1.0 - d) * 0.45;
        vec3 col = mix(vec3(0.16, 0.56, 0.62), vec3(0.88, 0.98, 1.0), ring);
        gl_FragColor = vec4(col, 0.78 * step(d, 0.98));
      }`
  }), [])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(({ clock }) => {
    if (!reduced) mat.uniforms.uTime.value = clock.elapsedTime
  })
  return (
    <>
      <mesh position={[-3.8, 0.59, 10.6]} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
        <circleGeometry args={[0.35, 18]} />
      </mesh>
      <mesh position={[-3.76, 0.635, 10.6]}>
        <cylinderGeometry args={[0.012, 0.018, 0.11, 6]} />
        <meshStandardMaterial color="#b4ecf7" transparent opacity={0.68} roughness={0.08} />
      </mesh>
    </>
  )
}

export function WaterFx({
  place,
  tier,
  gltfRoot,
  reduced
}: {
  place: PremiumPlaceSpec
  tier: WaterTier
  gltfRoot: Object3D
  reduced: boolean
}) {
  const low = tier === 'low'
  const ultra = tier === 'ultra'

  const kyotoPondMat = useMemo(
    () => (place.palette.theme === 'kyoto_dusk' && !low ? makeKyotoPondMaterial(ultra) : null),
    [place.palette.theme, low, ultra]
  )
  const waterfallMat = useMemo(
    () => (place.palette.theme === 'kyoto_dusk' && !low ? makeWaterfallChuteMaterial(ultra) : null),
    [place.palette.theme, low, ultra]
  )
  const plungeFoamMat = useMemo(
    () => (place.palette.theme === 'kyoto_dusk' && !low ? makePlungeFoamMaterial() : null),
    [place.palette.theme, low]
  )
  const poolMat = useMemo(
    () => (place.palette.theme === 'sunset_aegean' && !low ? makeInfinityPoolMaterial(ultra) : null),
    [place.palette.theme, low, ultra]
  )
  const seaMat = useMemo(
    () => (place.palette.theme === 'sunset_aegean' && !low ? makeAegeanSeaMaterial(ultra) : null),
    [place.palette.theme, low, ultra]
  )

  useEffect(() => {
    const saved = new Map<Mesh, { visible: boolean; material: Mesh['material']; castShadow: boolean; renderOrder: number }>()
    gltfRoot.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const n = obj.name.toLowerCase()
      const matName = (obj.material instanceof MeshStandardMaterial ? obj.material.name : '').toLowerCase()
      const key = `${n} ${matName}`
      if (!low && place.palette.theme === 'kyoto_dusk') {
        if (key.includes('koipond')) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.visible = false
        } else if (key.includes('waterfallfoam') && plungeFoamMat) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.material = plungeFoamMat
          obj.castShadow = false
          obj.renderOrder = 2
        } else if (key.includes('waterfall') && waterfallMat) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.material = waterfallMat
          obj.castShadow = false
          obj.renderOrder = 2
        }
      } else if (!low && place.palette.theme === 'sunset_aegean') {
        if (key.includes('infinitypool') || key.includes('aegeansea')) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.visible = false
        }
      }
    })
    return () => {
      for (const [mesh, prev] of saved.entries()) {
        mesh.visible = prev.visible
        mesh.material = prev.material
        mesh.castShadow = prev.castShadow
        mesh.renderOrder = prev.renderOrder
      }
      kyotoPondMat?.dispose()
      waterfallMat?.dispose()
      plungeFoamMat?.dispose()
      poolMat?.dispose()
      seaMat?.dispose()
    }
  }, [gltfRoot, place.palette.theme, low, kyotoPondMat, waterfallMat, plungeFoamMat, poolMat, seaMat])

  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    if (kyotoPondMat) kyotoPondMat.uniforms.uTime.value = t
    if (waterfallMat) waterfallMat.uniforms.uTime.value = t
    if (plungeFoamMat) plungeFoamMat.uniforms.uTime.value = t
    if (poolMat) poolMat.uniforms.uTime.value = t
    if (seaMat) seaMat.uniforms.uTime.value = t
  })

  return (
    <>
      {place.palette.theme === 'kyoto_dusk' && (
        <>
          {kyotoPondMat && (
            <mesh position={[0, -0.14, 1.8]} rotation={[-Math.PI / 2, 0, 0]} material={kyotoPondMat} renderOrder={1}>
              <planeGeometry args={[27.4, 8.2, ultra ? 72 : 48, ultra ? 28 : 18]} />
            </mesh>
          )}
          {!low && <WaterfallSprayAndMist ultra={ultra} reduced={reduced} />}
          {!low && <TsukubaiTrickle reduced={reduced} />}
          <ArticulatedKoiSchool count={low ? 5 : ultra ? 10 : 8} low={low} reduced={reduced} />
        </>
      )}
      {place.palette.theme === 'sunset_aegean' && !low && (
        <>
          {poolMat && (
            <mesh position={[0, 0.76, -8.2]} rotation={[-Math.PI / 2, 0, 0]} material={poolMat} renderOrder={1}>
              <planeGeometry args={[8.75, 4.05, ultra ? 36 : 24, ultra ? 18 : 12]} />
            </mesh>
          )}
          {seaMat && (
            <mesh position={[0, -18.0, -32.0]} rotation={[-Math.PI / 2, 0, 0]} material={seaMat}>
              <planeGeometry args={[240, 190, ultra ? 80 : 48, ultra ? 64 : 40]} />
            </mesh>
          )}
        </>
      )}
    </>
  )
}
