import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, NormalBlending,
  Points, PointsMaterial, ShaderMaterial, type Object3D
} from 'three'

const NOISE_GLSL = /* glsl */ `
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

function makeSoftTex(inner: string, mid: string, outer: string, size = 32): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const r = size * 0.5
  const g = ctx.createRadialGradient(r, r, 1, r, r, r - 1)
  g.addColorStop(0, inner)
  g.addColorStop(0.5, mid)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function makeD04LakeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new Color('#29b3a6') },
      uDeep: { value: new Color('#136f78') },
      uSkyHor: { value: new Color('#f5d8be') },
      uSkyTop: { value: new Color('#7eb0e2') }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        // PlaneGeometry rotated -PI/2 X sits at (0, 0.11, 0), so local (x, -y) = district (x, z)
        vec2 lp = vec2(pos.x, -pos.y);
        float d1 = length(lp - vec2(-1.75, -14.8));
        float d2 = length(lp - vec2(2.05, -14.9));
        float rip = sin(d1 * 5.2 - uTime * 4.4) * exp(-d1 * 0.19) * 0.045
                  + sin(d2 * 5.8 - uTime * 4.8) * exp(-d2 * 0.22) * 0.032;
        float swell = sin(lp.x * 0.55 + uTime * 0.85) * cos(lp.y * 0.65 - uTime * 0.7) * 0.02;
        pos.z += rip + swell;
        vLocalPos = vec3(lp.x, pos.z, lp.y);
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow, uDeep, uSkyHor, uSkyTop;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}

      float lakeSdf(vec2 p) {
        float dMain = length(p - vec2(0.0, 4.0)) - 18.4;
        vec2 q = (p - vec2(0.0, -14.0)) / vec2(8.5, 6.6);
        float dCove = (length(q) - 1.0) * 6.6;
        return min(dMain, dCove);
      }
      float waveH(vec2 p) {
        float w = fbm2(p * 0.42 + vec2(uTime * 0.12, -uTime * 0.09));
        w += 0.42 * fbm2(p * 1.15 - vec2(uTime * 0.18, -uTime * 0.14));
        float d1 = length(p - vec2(-1.75, -14.8));
        float d2 = length(p - vec2(2.05, -14.9));
        w += 0.38 * sin(d1 * 5.5 - uTime * 4.6) * exp(-d1 * 0.16);
        w += 0.26 * sin(d2 * 6.2 - uTime * 5.0) * exp(-d2 * 0.18);
        return w;
      }
      void main() {
        vec2 p = vLocalPos.xz;
        float sd = lakeSdf(p);
        if (sd > 0.2) discard;

        float eps = 0.16;
        float hC = waveH(p);
        float hX = waveH(p + vec2(eps, 0.0));
        float hZ = waveH(p + vec2(0.0, eps));
        vec3 N = normalize(vec3((hC - hX) * 2.2, 1.0, (hC - hZ) * 2.2));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float fresnel = clamp(0.08 + 0.92 * pow(1.0 - max(dot(N, V), 0.02), 3.4), 0.0, 1.0);

        float shoreDist = -sd;
        float depth = smoothstep(0.0, 3.8, shoreDist);
        float caust = pow(max(0.0, fbm2(p * 0.95 + N.xz * 0.7 + uTime * 0.2)), 2.2) * 0.55;
        vec3 waterCol = mix(uShallow, uDeep, depth) + vec3(0.28, 0.68, 0.60) * caust * (1.0 - depth * 0.4);
        vec3 skyRefl = mix(uSkyHor, uSkyTop, clamp(R.y * 1.9, 0.0, 1.0));
        float sunSpec = pow(max(dot(R, normalize(vec3(-0.38, 0.52, -0.76))), 0.0), 42.0);
        vec3 col = mix(waterCol, skyRefl, fresnel * 0.44) + vec3(1.0, 0.92, 0.78) * sunSpec * 0.95;

        float d1 = length(p - vec2(-1.75, -14.8));
        float d2 = length(p - vec2(2.05, -14.9));
        float dp = min(d1, d2);
        float fn = fbm2(p * 1.8 - vec2(0.0, uTime * 0.65));
        float plungeFoam = smoothstep(3.4, 0.6, dp + (fn - 0.5) * 1.1);
        float ring = smoothstep(0.66, 0.96, sin(dp * 4.8 - uTime * 4.2)) * exp(-dp * 0.20) * 0.45;
        float bankFoam = smoothstep(1.05, 0.05, shoreDist + (fn - 0.5) * 0.48) * 0.40;
        float foam = clamp(plungeFoam * 0.9 + ring + bankFoam, 0.0, 1.0);
        col = mix(col, vec3(0.94, 0.98, 1.0), foam);

        float edgeFade = smoothstep(0.2, -0.25, sd);
        float alpha = edgeFade * clamp(mix(0.54, 0.80, depth) + fresnel * 0.14 + foam * 0.24, 0.50, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `
  })
}

function makeD04WaterfallMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new Color('#5bc8db') },
      uFoam: { value: new Color('#f2fbff') }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vLocalY;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vLocalY = position.y;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCore, uFoam;
      varying vec2 vUv;
      varying float vLocalY;
      varying vec3 vWorldNormal;
      ${NOISE_GLSL}
      void main() {
        // World/district Y spans top crest 9.6 -> bottom plunge 0.08
        float hNorm = clamp((9.60 - vLocalY) / 9.52, 0.0, 1.0);
        bool isPool = vWorldNormal.y > 0.72 && vLocalY > 9.10;
        float xCoord = isPool ? vUv.x * 2.2 : vUv.x;

        float t1 = uTime * 2.25;
        float t2 = uTime * 3.85;
        float warp = (fbm2(vec2(xCoord * 5.0, hNorm * 3.2 - t1 * 0.42)) - 0.5) * 0.26;
        float s1 = fbm2(vec2((xCoord + warp) * 14.0, hNorm * 4.5 - t1));
        float s2 = fbm2(vec2((xCoord - warp * 0.6) * 26.0, hNorm * 7.8 - t2));
        float streaks = smoothstep(0.30, 0.78, s1 * 0.62 + s2 * 0.48);

        float topCrest = smoothstep(0.14, 0.0, hNorm) * 0.74;
        float midBreak = exp(-pow((hNorm - 0.49) / 0.09, 2.0)) * 0.66;
        float baseSplash = smoothstep(0.84, 1.0, hNorm) * 0.90;
        float foam = clamp(streaks * 0.76 + topCrest + midBreak + baseSplash, 0.0, 1.0);

        vec3 col = mix(uCore, uFoam, foam) + vec3(0.06, 0.12, 0.14) * sin(xCoord * 34.0 + hNorm * 24.0 - t2 * 1.4);
        float sideFade = isPool ? 1.0 : smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float alpha = sideFade * clamp(mix(0.48, 0.92, foam), 0.0, 0.95);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  })
}

function makeD04FoamMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vLocalXZ;
      void main() {
        vLocalXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vLocalXZ;
      ${NOISE_GLSL}
      void main() {
        float d1 = length(vLocalXZ - vec2(-1.75, -14.8));
        float d2 = length(vLocalXZ - vec2(2.05, -14.9));
        float d = min(d1, d2);
        vec2 dir = normalize(vLocalXZ - vec2(0.0, -15.2) + vec2(0.001));
        float churn = fbm2(vLocalXZ * 2.1 - dir * uTime * 1.1);
        float cell = fbm2(vLocalXZ * 4.4 + vec2(uTime * 0.45, -uTime * 0.78));
        float boil = smoothstep(0.28, 0.78, churn * 0.6 + cell * 0.5);
        float falloff = smoothstep(3.2, 0.5, d + (churn - 0.5) * 0.95);
        float alpha = clamp(boil * falloff * 0.92, 0.0, 0.92);
        if (alpha < 0.04) discard;
        gl_FragColor = vec4(mix(vec3(0.76, 0.93, 0.98), vec3(0.98, 0.99, 1.0), boil), alpha);
      }
    `
  })
}

function makeCoastalOceanMaterial(clipLocal: boolean, shoreZ: number, zOffset: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uClip: { value: clipLocal ? 1.0 : 0.0 },
      uShoreZ: { value: shoreZ },
      uZOffset: { value: zOffset }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uZOffset;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        vec2 lp = vec2(pos.x, -pos.y + uZOffset);
        pos.z += sin(lp.x * 0.18 + uTime * 0.95) * 0.16
               + cos(lp.y * 0.24 - uTime * 0.75) * 0.12;
        vLocalXZ = lp;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uClip;
      uniform float uShoreZ;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        // Respect CityWalk 50m district trim boundary so water never spills into neighboring blocks!
        if (uClip > 0.5 && (abs(vLocalXZ.x) > 50.0 || abs(vLocalXZ.y) > 50.0)) discard;
        vec2 p = vWorldPos.xz;
        float eps = 0.45;
        float hC = fbm2(p * 0.16 + vec2(uTime * 0.12, -uTime * 0.09)) + 0.35 * fbm2(p * 0.42 - uTime * 0.14);
        float hX = fbm2((p + vec2(eps, 0.0)) * 0.16 + vec2(uTime * 0.12, -uTime * 0.09)) + 0.35 * fbm2((p + vec2(eps, 0.0)) * 0.42 - uTime * 0.14);
        float hZ = fbm2((p + vec2(0.0, eps)) * 0.16 + vec2(uTime * 0.12, -uTime * 0.09)) + 0.35 * fbm2((p + vec2(0.0, eps)) * 0.42 - uTime * 0.14);
        vec3 N = normalize(vec3((hC - hX) * 2.2, 1.0, (hC - hZ) * 2.2));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float fresnel = pow(1.0 - max(dot(N, V), 0.02), 3.0);
        float shoreDist = abs(vLocalXZ.y - uShoreZ);
        vec3 shallow = vec3(0.14, 0.72, 0.78);
        vec3 deep = mix(vec3(0.04, 0.25, 0.48), vec3(0.10, 0.46, 0.68), clamp(hC, 0.0, 1.0));
        vec3 waterCol = mix(shallow, deep, smoothstep(0.0, 14.0, shoreDist));
        vec3 sky = mix(vec3(0.98, 0.70, 0.52), vec3(0.32, 0.48, 0.76), clamp(R.y * 2.0, 0.0, 1.0));
        float glitter = pow(max(dot(R, normalize(vec3(-0.35, 0.25, -0.90))), 0.0), 32.0);
        float surf = smoothstep(2.6, 0.2, shoreDist + sin(vLocalXZ.x * 0.3 + uTime * 1.4) * 0.7) * (0.45 + 0.4 * sin(shoreDist * 2.8 - uTime * 2.6));
        vec3 col = mix(waterCol, sky, fresnel * 0.58) + vec3(1.0, 0.84, 0.58) * glitter * 0.95;
        col = mix(col, vec3(0.95, 0.99, 1.0), clamp(surf, 0.0, 0.88));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

function makeRomanticLakeMaterial(clipLocal: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uClip: { value: clipLocal ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        vec2 lp = vec2(pos.x, -pos.y);
        pos.z += sin(lp.x * 0.32 + uTime * 0.7) * cos(lp.y * 0.36 - uTime * 0.6) * 0.04;
        vLocalXZ = lp;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uClip;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        if (uClip > 0.5 && (abs(vLocalXZ.x) > 50.0 || abs(vLocalXZ.y) > 50.0)) discard;
        vec2 p = vWorldPos.xz;
        float eps = 0.28;
        float hC = fbm2(p * 0.28 + vec2(uTime * 0.10, -uTime * 0.07));
        float hX = fbm2((p + vec2(eps, 0.0)) * 0.28 + vec2(uTime * 0.10, -uTime * 0.07));
        float hZ = fbm2((p + vec2(0.0, eps)) * 0.28 + vec2(uTime * 0.10, -uTime * 0.07));
        vec3 N = normalize(vec3((hC - hX) * 2.0, 1.0, (hC - hZ) * 2.0));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float fresnel = pow(1.0 - max(dot(N, V), 0.02), 3.1);
        // Wedding Island sits at Blender (0, 12) -> district (0, -12), r=24
        float shore = abs(length(vLocalXZ - vec2(0.0, -12.0)) - 24.0);
        vec3 deep = mix(vec3(0.08, 0.28, 0.42), vec3(0.18, 0.46, 0.56), hC);
        vec3 sky = mix(vec3(0.98, 0.68, 0.66), vec3(0.42, 0.36, 0.62), clamp(R.y * 2.1, 0.0, 1.0));
        float glint = pow(max(dot(R, normalize(vec3(-0.3, 0.35, -0.88))), 0.0), 36.0);
        float bankFoam = smoothstep(1.4, 0.1, shore + (fbm2(vLocalXZ * 1.1) - 0.5) * 0.6) * 0.36;
        vec3 col = mix(deep, sky, fresnel * 0.62) + vec3(1.0, 0.80, 0.56) * glint * 0.72;
        col = mix(col, vec3(0.96, 0.96, 0.99), bankFoam);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

function makeFountainShimmerMaterial(isFoam: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBase: { value: new Color(isFoam ? '#e6f7ff' : '#3ec7d6') }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBase;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float flow = fbm2(vec2(vWorldPos.x * 2.8 + vWorldPos.z * 2.8, vWorldPos.y * 4.5 + uTime * ${isFoam ? '3.4' : '1.4'}));
        float sparkle = smoothstep(0.60, 0.92, flow) * ${isFoam ? '0.6' : '0.45'};
        vec3 col = mix(uBase, vec3(0.97, 1.0, 1.0), sparkle);
        gl_FragColor = vec4(col, ${isFoam ? '0.82' : '0.72'});
      }
    `
  })
}

type Spray = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; src: 0 | 1 }

function D04WaterfallSpray() {
  const dropTex = useMemo(() => makeSoftTex('rgba(255,255,255,1)', 'rgba(220,248,255,0.85)', 'rgba(200,238,255,0)', 32), [])
  const mistTex = useMemo(() => makeSoftTex('rgba(244,251,255,0.72)', 'rgba(220,242,250,0.32)', 'rgba(210,238,248,0)', 64), [])
  const sCount = 110
  const mCount = 26

  const { sGeo, sMat, sData, mGeo, mMat, mData } = useMemo(() => {
    const sPos = new Float32Array(sCount * 3)
    const sd: Spray[] = []
    for (let i = 0; i < sCount; i++) {
      const src = (i % 3 === 0 ? 1 : 0) as 0 | 1
      const ox = src === 0 ? -1.75 : 2.05
      const oz = src === 0 ? -14.8 : -14.9
      const life = 0.7 + Math.random() * 0.85
      const p: Spray = {
        x: ox + (Math.random() - 0.5) * 2.2,
        y: 0.2,
        z: oz + (Math.random() - 0.5) * 1.1,
        vx: (Math.random() - 0.5) * 2.1,
        vy: 1.6 + Math.random() * 2.6,
        vz: 0.9 + Math.random() * 2.2,
        age: Math.random() * life,
        life, src
      }
      sd.push(p)
      sPos[i * 3] = p.x; sPos[i * 3 + 1] = p.y; sPos[i * 3 + 2] = p.z
    }
    const sg = new BufferGeometry()
    sg.setAttribute('position', new Float32BufferAttribute(sPos, 3))
    const sm = new PointsMaterial({ map: dropTex, color: '#eaf9ff', size: 0.34, transparent: true, opacity: 0.82, depthWrite: false, blending: AdditiveBlending })

    const mPos = new Float32Array(mCount * 3)
    const md: { age: number; life: number; ox: number; oz: number; drift: number }[] = []
    for (let i = 0; i < mCount; i++) {
      const ox = 0.1 + (Math.random() - 0.5) * 5.2
      const oz = -14.6 + (Math.random() - 0.5) * 1.8
      const life = 3.0 + Math.random() * 2.2
      md.push({ age: Math.random() * life, life, ox, oz, drift: 0.4 + Math.random() * 0.9 })
      mPos[i * 3] = ox; mPos[i * 3 + 1] = 0.8; mPos[i * 3 + 2] = oz
    }
    const mg = new BufferGeometry()
    mg.setAttribute('position', new Float32BufferAttribute(mPos, 3))
    const mm = new PointsMaterial({ map: mistTex, color: '#eaf8ff', size: 4.8, transparent: true, opacity: 0.28, depthWrite: false, blending: NormalBlending })
    return { sGeo: sg, sMat: sm, sData: sd, mGeo: mg, mMat: mm, mData: md }
  }, [dropTex, mistTex])

  const sRef = useRef<Points>(null)
  const mRef = useRef<Points>(null)
  useEffect(() => () => {
    dropTex.dispose(); mistTex.dispose()
    sGeo.dispose(); sMat.dispose()
    mGeo.dispose(); mMat.dispose()
  }, [dropTex, mistTex, sGeo, sMat, mGeo, mMat])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.06)
    if (sRef.current) {
      const attr = sRef.current.geometry.attributes.position as Float32BufferAttribute
      for (let i = 0; i < sData.length; i++) {
        const p = sData[i]
        p.age += dt
        if (p.age >= p.life) {
          const ox = p.src === 0 ? -1.75 : 2.05
          const oz = p.src === 0 ? -14.8 : -14.9
          p.age = 0
          p.x = ox + (Math.random() - 0.5) * 2.2
          p.y = 0.16
          p.z = oz + (Math.random() - 0.5) * 1.1
          p.vx = (Math.random() - 0.5) * 2.1
          p.vy = 1.6 + Math.random() * 2.6
          p.vz = 0.9 + Math.random() * 2.2
        } else {
          p.vy -= 5.8 * dt
          p.x += p.vx * dt
          p.y = Math.max(0.10, p.y + p.vy * dt)
          p.z += p.vz * dt
        }
        attr.setXYZ(i, p.x, p.y, p.z)
      }
      attr.needsUpdate = true
    }
    if (mRef.current) {
      const attr = mRef.current.geometry.attributes.position as Float32BufferAttribute
      for (let i = 0; i < mData.length; i++) {
        const m = mData[i]
        m.age = (m.age + dt) % m.life
        const t = m.age / m.life
        attr.setXYZ(i, m.ox + (t - 0.5) * m.drift * 1.6, 0.35 + t * 3.4, m.oz + t * 3.2)
      }
      attr.needsUpdate = true
    }
  })

  return (
    <>
      <points ref={sRef} geometry={sGeo} material={sMat} renderOrder={3} />
      <points ref={mRef} geometry={mGeo} material={mMat} renderOrder={3} />
    </>
  )
}

const D04_KOI = [
  { cx: -6.5, cz: 3.0, rx: 4.5, rz: 3.8, speed: 0.28, phase: 0.0, scale: 1.35, body: '#f7f3eb', spot: '#eb5731' },
  { cx: 5.8, cz: 4.2, rx: 5.2, rz: 3.6, speed: 0.24, phase: 1.3, scale: 1.45, body: '#f26e38', spot: '#fff5e6' },
  { cx: -2.0, cz: 8.2, rx: 5.8, rz: 2.8, speed: 0.26, phase: 2.4, scale: 1.25, body: '#f5be41', spot: '#fff2cc' },
  { cx: 7.4, cz: -1.5, rx: 4.2, rz: 3.4, speed: 0.30, phase: 3.6, scale: 1.3, body: '#f5f0e6', spot: '#d93829' },
  { cx: -8.2, cz: -2.0, rx: 3.8, rz: 3.2, speed: 0.27, phase: 4.9, scale: 1.2, body: '#f48942', spot: '#262022' },
  { cx: 0.5, cz: 0.5, rx: 6.4, rz: 4.2, speed: 0.22, phase: 0.8, scale: 1.4, body: '#f7f3eb', spot: '#f27835' },
  { cx: -4.2, cz: 10.6, rx: 4.2, rz: 2.2, speed: 0.31, phase: 5.2, scale: 1.15, body: '#ef6a3d', spot: '#262224' },
  { cx: 4.6, cz: 9.8, rx: 4.0, rz: 2.6, speed: 0.25, phase: 2.9, scale: 1.28, body: '#f4a93b', spot: '#fff2d6' },
  { cx: -1.5, cz: -4.2, rx: 4.8, rz: 2.6, speed: 0.29, phase: 1.7, scale: 1.22, body: '#f7f3eb', spot: '#d93829' },
  { cx: 2.8, cz: -6.4, rx: 3.6, rz: 2.4, speed: 0.26, phase: 4.1, scale: 1.32, body: '#f26e38', spot: '#f9f5ee' },
]

function D04KoiSchool({ low }: { low: boolean }) {
  const koiY = low ? 0.14 : -0.02
  const roots = useRef<(Group | null)[]>([])
  const rears = useRef<(Group | null)[]>([])
  const tails = useRef<(Group | null)[]>([])
  const list = useMemo(() => (low ? D04_KOI.slice(0, 6) : D04_KOI), [low])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < list.length; i++) {
      const k = list[i]
      const g = roots.current[i]
      if (!g) continue
      const ang = t * k.speed + k.phase
      let x = k.cx + Math.cos(ang) * k.rx
      let z = k.cz + Math.sin(ang * 1.15) * k.rz
      const dx = -Math.sin(ang) * k.rx
      const dz = Math.cos(ang * 1.15) * k.rz * 1.15
      // Stay cleanly inside main pond circle & clear of plunge foam
      const dist = Math.hypot(x, z - 4.0)
      if (dist > 14.5) {
        x *= 14.5 / dist
        z = 4.0 + (z - 4.0) * (14.5 / dist)
      }
      g.position.set(x, koiY, z)
      g.rotation.y = Math.atan2(dx, dz)
      const sway = Math.sin(t * 7.2 + k.phase * 2.0)
      if (rears.current[i]) rears.current[i]!.rotation.y = sway * 0.24
      if (tails.current[i]) tails.current[i]!.rotation.y = sway * 0.48
    }
  })

  return (
    <>
      {list.map((k, i) => (
        <group key={i} ref={el => { roots.current[i] = el }} scale={k.scale} position={[k.cx, koiY, k.cz]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 1.0, 0.72]}>
            <capsuleGeometry args={[0.095, 0.22, 5, 10]} />
            <meshStandardMaterial color={k.body} roughness={0.22} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.042, 0.04]} scale={[1.0, 0.45, 1.25]}>
            <sphereGeometry args={[0.075, 8, 6]} />
            <meshStandardMaterial color={k.spot} roughness={0.24} />
          </mesh>
          <mesh position={[0.10, -0.02, 0.06]} rotation={[0, -0.65, -0.2]}>
            <boxGeometry args={[0.14, 0.012, 0.07]} />
            <meshStandardMaterial color={k.body} transparent opacity={0.78} roughness={0.3} />
          </mesh>
          <mesh position={[-0.10, -0.02, 0.06]} rotation={[0, 0.65, 0.2]}>
            <boxGeometry args={[0.14, 0.012, 0.07]} />
            <meshStandardMaterial color={k.body} transparent opacity={0.78} roughness={0.3} />
          </mesh>
          <group ref={el => { rears.current[i] = el }} position={[0, 0, -0.17]}>
            <mesh position={[0, 0, -0.09]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.85, 1.0, 0.72]}>
              <coneGeometry args={[0.088, 0.22, 8]} />
              <meshStandardMaterial color={k.spot} roughness={0.24} />
            </mesh>
            <group ref={el => { tails.current[i] = el }} position={[0, 0, -0.19]}>
              <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]} scale={[0.16, 1.0, 1.1]}>
                <coneGeometry args={[0.10, 0.20, 4]} />
                <meshStandardMaterial color={k.body} transparent opacity={0.86} roughness={0.28} />
              </mesh>
            </group>
          </group>
        </group>
      ))}
    </>
  )
}

/** Drop-in GLSL sunset ocean plane for BeachStage. */
export function BeachOceanFx() {
  const mat = useMemo(() => makeCoastalOceanMaterial(false, -8.5, -16.0), [])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(({ clock }) => { mat.uniforms.uTime.value = clock.elapsedTime })
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, -16]} material={mat}>
      <planeGeometry args={[80, 26, 48, 20]} />
    </mesh>
  )
}

export function CityWaterFx({
  districtId,
  gltfRoot,
  low,
  clipLocal = false
}: {
  districtId: string
  gltfRoot: Object3D
  low: boolean
  clipLocal?: boolean
}) {
  const lakeMat = useMemo(() => (districtId === 'd04_nature' && !low ? makeD04LakeMaterial() : null), [districtId, low])
  const fallMat = useMemo(() => (districtId === 'd04_nature' && !low ? makeD04WaterfallMaterial() : null), [districtId, low])
  const foamMat = useMemo(() => (districtId === 'd04_nature' && !low ? makeD04FoamMaterial() : null), [districtId, low])
  const oceanMat = useMemo(() => (districtId === 'd05_coastal' && !low ? makeCoastalOceanMaterial(clipLocal, 17.5, 45.0) : null), [districtId, low, clipLocal])
  const romMat = useMemo(() => (districtId === 'd09_romantic' && !low ? makeRomanticLakeMaterial(clipLocal) : null), [districtId, low, clipLocal])
  const fountWaterMat = useMemo(
    () => ((districtId === 'd01_central' || districtId === 'd06_educational') && !low ? makeFountainShimmerMaterial(false) : null),
    [districtId, low]
  )
  const fountFoamMat = useMemo(
    () => ((districtId === 'd01_central' || districtId === 'd06_educational') && !low ? makeFountainShimmerMaterial(true) : null),
    [districtId, low]
  )

  useEffect(() => {
    if (low) return
    const saved = new Map<Mesh, { visible: boolean; material: Mesh['material']; castShadow: boolean; renderOrder: number }>()
    const clonedWet: MeshStandardMaterial[] = []
    gltfRoot.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const n = obj.name.toLowerCase()
      const mn = (obj.material instanceof MeshStandardMaterial ? obj.material.name : '').toLowerCase()
      const key = `${n} ${mn}`
      if (districtId === 'd04_nature') {
        if (key.includes('water_river')) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.visible = false
        } else if (key.includes('water_fountain') && fallMat) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.material = fallMat; obj.castShadow = false; obj.renderOrder = 2
        } else if (key.includes('water_foam') && foamMat) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.material = foamMat; obj.castShadow = false; obj.renderOrder = 2
        } else if (key.includes('rock_wet') && obj.material instanceof MeshStandardMaterial) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          const wet = obj.material.clone()
          wet.color.set('#3f4644'); wet.roughness = 0.24; wet.metalness = 0.08; wet.envMapIntensity = 1.45
          obj.material = wet
          clonedWet.push(wet)
        }
      } else if (districtId === 'd05_coastal' && key.includes('water_ocean')) {
        saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
        obj.visible = false
      } else if (districtId === 'd09_romantic' && key.includes('water_river')) {
        saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
        obj.visible = false
      } else if ((districtId === 'd01_central' || districtId === 'd06_educational')) {
        if (key.includes('water_fountain') && fountWaterMat) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.material = fountWaterMat; obj.castShadow = false
        } else if (key.includes('water_foam') && fountFoamMat) {
          saved.set(obj, { visible: obj.visible, material: obj.material, castShadow: obj.castShadow, renderOrder: obj.renderOrder })
          obj.material = fountFoamMat; obj.castShadow = false
        }
      }
    })
    return () => {
      for (const [m, prev] of saved.entries()) {
        m.visible = prev.visible; m.material = prev.material; m.castShadow = prev.castShadow; m.renderOrder = prev.renderOrder
      }
      clonedWet.forEach(w => w.dispose())
      lakeMat?.dispose(); fallMat?.dispose(); foamMat?.dispose()
      oceanMat?.dispose(); romMat?.dispose()
      fountWaterMat?.dispose(); fountFoamMat?.dispose()
    }
  }, [gltfRoot, districtId, low, lakeMat, fallMat, foamMat, oceanMat, romMat, fountWaterMat, fountFoamMat])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (lakeMat) lakeMat.uniforms.uTime.value = t
    if (fallMat) fallMat.uniforms.uTime.value = t
    if (foamMat) foamMat.uniforms.uTime.value = t
    if (oceanMat) oceanMat.uniforms.uTime.value = t
    if (romMat) romMat.uniforms.uTime.value = t
    if (fountWaterMat) fountWaterMat.uniforms.uTime.value = t
    if (fountFoamMat) fountFoamMat.uniforms.uTime.value = t
  })

  return (
    <>
      {districtId === 'd04_nature' && (
        <>
          {lakeMat && (
            <mesh position={[0, 0.11, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lakeMat} renderOrder={1}>
              <planeGeometry args={[40, 48, 60, 68]} />
            </mesh>
          )}
          {!low && <D04WaterfallSpray />}
          <D04KoiSchool low={low} />
        </>
      )}
      {districtId === 'd05_coastal' && oceanMat && (
        <mesh position={[0, -0.10, 45]} rotation={[-Math.PI / 2, 0, 0]} material={oceanMat}>
          <planeGeometry args={[200, 140, 60, 44]} />
        </mesh>
      )}
      {districtId === 'd09_romantic' && romMat && (
        <mesh position={[0, -0.10, 0]} rotation={[-Math.PI / 2, 0, 0]} material={romMat}>
          <planeGeometry args={[180, 160, 54, 48]} />
        </mesh>
      )}
    </>
  )
}
