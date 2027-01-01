import {useShopLighting} from './UltraLighting'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  AdditiveBlending, Color, DoubleSide, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  type Object3D, ShaderMaterial, Sprite, SpriteMaterial
} from 'three'
import { getFloorMaps } from './floors'
import {
  getHonedLimestonePbr, getHonedMarblePbr, getInteriorPlasterPbr,
  getKilnBrickPbr, getLimewashStucco, getRichWoodPbr, getSubwayTilePbr
} from './PetShelterRealism'
import { getGlowTexture } from './Atmosphere'
import { daylight, type Daylight } from './daylight'
import { useVisit } from './session'
import {
  filterLegacyNeighborBuildings, makeNeighborArtTex, makeNeighborBladeTex,
  makeNeighborChalkTex, makeNeighborSignTex, makeWovenAwningTex
} from './PlazaNeighbors'
import { bindWorldDoors, stepWorldDoors, type DoorHandle } from './shopDoors'
import type { Point } from '../shared/scene'

function NeighborLanternHalos({ glow }: { glow: number }) {
  const reduced = useVisit(s => s.reduced)
  const tex = useMemo(getGlowTexture, [])
  const mat = useMemo(() => new SpriteMaterial({
    map: tex, blending: AdditiveBlending, transparent: true, depthWrite: false,
    color: new Color('#ffd08a'), opacity: Math.min(0.78, glow * 0.98)
  }), [tex, glow])
  const refs = useRef<(Sprite | null)[]>([])
  const spots: [number, number, number, number][] = [
    [-16.82, 2.48, -11.93, 1.45],
    [-14.13, 2.48, -11.33, 1.45],
    [15.87, 2.50, -10.55, 1.45],
    [18.66, 2.50, -11.06, 1.45],
  ]
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    refs.current.forEach((sp, i) => {
      if (!sp) return
      const s = spots[i][3] * (1 + Math.sin(t * 3.6 + i * 1.4) * 0.04)
      sp.scale.set(s, s, 1)
    })
  })
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <>
      {spots.map(([x, y, z, s], i) => (
        <sprite key={i} ref={el => { refs.current[i] = el }} position={[x, y, z]} scale={[s, s, 1]} material={mat} />
      ))}
    </>
  )
}

/** Soft volumetric warm dusk/night light shafts spilling out of both storefront bay windows. */
function NeighborWindowShafts({ time }: { time: Daylight }) {
  const show = time !== 'Noon'
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: new Color('#ffd290') },
      uOpacity: { value: time === 'Night' ? 0.16 : 0.10 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float fadeY = smoothstep(0.0, 0.25, vUv.y) * (1.0-smoothstep(0.12, 1.0, vUv.y));
        float fadeX = smoothstep(0.0, 0.22, vUv.x) * (1.0-smoothstep(0.22, 1.0, vUv.x));
        gl_FragColor = vec4(uColor, fadeY * fadeX * uOpacity);
      }
    `,
  }), [time])
  useEffect(() => () => mat.dispose(), [mat])
  if (!show) return null
  return (
    <>
      {/* Rose Bakery (oriented rz = -0.22 -> glTF ry = -0.22) */}
      <group position={[-14.5, 0, -16.0]} rotation={[0, -0.22, 0]}>
        {[-3.28, 3.28].map(x => (
          <mesh key={x} position={[x, 1.85, 5.25]} rotation={[-0.62, 0, 0]} material={mat} renderOrder={4}>
            <planeGeometry args={[2.1, 4.1]} />
          </mesh>
        ))}
      </group>
      {/* Folio & Tea (oriented rz = +0.18 -> glTF ry = +0.18) */}
      <group position={[16.5, 0, -15.0]} rotation={[0, 0.18, 0]}>
        {[-3.40, 3.40].map(x => (
          <mesh key={x} position={[x, 1.85, 5.05]} rotation={[-0.62, 0, 0]} material={mat} renderOrder={4}>
            <planeGeometry args={[2.2, 4.1]} />
          </mesh>
        ))}
      </group>
    </>
  )
}

export function UltraPlazaNeighbors({
  time, baseRoot, getPlayerPos
}: {
  time: Daylight
  baseRoot: Object3D
  getPlayerPos?: () => Point
}) {
  const gl = useThree(s => s.gl)
  const gltf = useLoader(GLTFLoader, '/models/districts/plaza_neighbors_ultra.glb')
  const reduced = useVisit(s => s.reduced)
  const glow = daylight[time].glow
  const warmBoost = time === 'Night' ? 1.35 : time === 'Noon' ? 0.5 : 1.0
  const doorsRef = useRef<DoorHandle[]>([])

  const assets = useMemo(() => ({
    awningRose: makeWovenAwningTex(['#762032', '#ad3d54', '#8f2c40'], ['#dfc9a8', '#fff2d8', '#eedbb8']),
    awningTeal: makeWovenAwningTex(['#103b37', '#26736a', '#195a52'], ['#dcd2bc', '#fff6e2', '#ede1c4']),
    bakerySign: makeNeighborSignTex('Rose Bakery', '· BOULANGERIE & PATISSERIE ·', '#3e121d', '#632132', '#ebc06b'),
    bookSign: makeNeighborSignTex('Folio & Tea', '· BOOKS · TEA · CLASSICS ·', '#0e2c2a', '#1b4a46', '#ebc06b'),
    bladeBakery: makeNeighborBladeTex('BAKERY', '#4a1824', '#ebc06b'),
    bladeBook: makeNeighborBladeTex('BOOKS', '#123936', '#ebc06b'),
    artBakery: makeNeighborArtTex(true),
    artBook: makeNeighborArtTex(false),
    chalkBakery: makeNeighborChalkTex('Rose Bakery', [['Sourdough', '€5'], ['Croissant', '€3'], ['Brioche', '€4'], ['Berry Tart', '€6']], 'Warm from the oven'),
    chalkBook: makeNeighborChalkTex('Folio & Tea', [['Classics', '€9'], ['Earl Grey', '€4'], ['Poems', '€7'], ['Matcha', '€5']], 'Browse & sip inside'),
    plaster: getInteriorPlasterPbr(),
    stucco: getLimewashStucco(),
    limestone: getHonedLimestonePbr(),
    brick: getKilnBrickPbr(),
    subway: getSubwayTilePbr(),
    marble: getHonedMarblePbr(),
    roof: getFloorMaps('cobblestone_floor_001', 2.2, 2.2),
    wood: getRichWoodPbr(),
  }), [])

  useEffect(() => filterLegacyNeighborBuildings(baseRoot), [baseRoot])

  useEffect(() => {
    gl.domElement.dataset.ultraNeighbors = 'ready'
    return () => { delete gl.domElement.dataset.ultraNeighbors }
  }, [gl])

  const model = useMemo(() => {
    const root = gltf.scene.clone(true)
    const mats: MeshStandardMaterial[] = []
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const orig = obj.material
      if (!(orig instanceof MeshStandardMaterial)) return
      const key = (orig.name || '').toLowerCase()
      let m: MeshStandardMaterial = orig.clone()
      obj.castShadow = !key.includes('emissive') && !key.includes('glass_') && !key.includes('window_warm')
      obj.receiveShadow = !key.includes('emissive') && !key.includes('window_warm')

      if (key.includes('nb_awning_rose')) {
        m.map = assets.awningRose; m.color.set('#ffffff'); m.side = DoubleSide; m.roughness = 0.88
      } else if (key.includes('nb_awning_teal')) {
        m.map = assets.awningTeal; m.color.set('#ffffff'); m.side = DoubleSide; m.roughness = 0.88
      } else if (key.includes('nb_sign_bakery')) {
        m.map = assets.bakerySign; m.emissiveMap = assets.bakerySign
        m.emissive.set('#fff1c8'); m.emissiveIntensity = 0.36
        m.color.set('#ffffff'); m.roughness = 0.36
      } else if (key.includes('nb_sign_bookshop')) {
        m.map = assets.bookSign; m.emissiveMap = assets.bookSign
        m.emissive.set('#fff1c8'); m.emissiveIntensity = 0.36
        m.color.set('#ffffff'); m.roughness = 0.36
      } else if (key.includes('nb_blade_bakery')) {
        m.map = assets.bladeBakery; m.emissiveMap = assets.bladeBakery; m.emissive.set('#ffeac0'); m.emissiveIntensity = 0.16; m.color.set('#ffffff'); m.roughness = 0.40
      } else if (key.includes('nb_blade_bookshop')) {
        m.map = assets.bladeBook; m.emissiveMap = assets.bladeBook; m.emissive.set('#ffeac0'); m.emissiveIntensity = 0.16; m.color.set('#ffffff'); m.roughness = 0.40
      } else if (key.includes('nb_art_bakery')) {
        m.map = assets.artBakery; m.color.set('#ffffff'); m.roughness = 0.44
      } else if (key.includes('nb_art_bookshop')) {
        m.map = assets.artBook; m.color.set('#ffffff'); m.roughness = 0.44
      } else if (key.includes('nb_chalk_bakery')) {
        m.map = assets.chalkBakery; m.color.set('#ffffff'); m.roughness = 0.86
      } else if (key.includes('nb_chalk_bookshop')) {
        m.map = assets.chalkBook; m.color.set('#ffffff'); m.roughness = 0.86
      } else if (key.includes('nb_glass_')) {
        m = new MeshPhysicalMaterial({
          color: new Color(key.includes('pastry') ? '#e8fbfd' : key.includes('upper') ? '#dceef4' : '#d2eff0'),
          roughness: 0.04, metalness: 0.06, transparent: true,
          opacity: key.includes('pastry') ? 0.13 : key.includes('upper') ? 0.14 : 0.17,
          depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.03,
          envMapIntensity: 1.85, side: DoubleSide,
        })
        obj.castShadow = false
      } else if (key.includes('nb_emissive_lamp')) {
        m.color.set('#fff3d6'); m.emissive.set('#ffc168')
        m.emissiveIntensity = 2.05; m.toneMapped = false
      } else if (key.includes('nb_emissive_cove')) {
        m.color.set('#f4dfc0'); m.emissive.set('#ffb864')
        m.emissiveIntensity = 0.65; m.toneMapped = false
      } else if (key.includes('nb_emissive_hearth')) {
        m.color.set('#ff6c1e'); m.emissive.set('#e84d12')
        m.emissiveIntensity = 2.15; m.toneMapped = false
      } else if (key.includes('nb_window_warm')) {
        m.color.set('#ffe0a8'); m.emissive.set('#ffa63c')
        m.emissiveIntensity = 1.45; m.toneMapped = false
      } else if (key.includes('nb_interior_wall_')) {
        // Plaster receives indirect lamplight.
        m.map = assets.plaster.map
        m.normalMap = assets.plaster.normalMap; m.roughnessMap = assets.plaster.roughnessMap
        m.normalScale.set(0.16, 0.16)
        m.emissive.set('#000000'); m.emissiveIntensity = 0
        m.roughness = 0.88
      } else if (key.includes('nb_leaf')) {
        m.side = DoubleSide
      } else if (key.includes('nb_brick_')) {
        m.map = assets.brick.map
        m.normalMap = assets.brick.normalMap; m.roughnessMap = assets.brick.roughnessMap
        m.color.set('#ebe0d8')
        m.normalScale.set(0.50, 0.50)
        m.roughness = 0.88
      } else if (key.includes('nb_tile_back')) {
        m.map = assets.subway.map
        m.normalMap = assets.subway.normalMap; m.roughnessMap = assets.subway.roughnessMap
        m.color.set('#f6f0e6')
        m.normalScale.set(0.30, 0.30)
        m.roughness = 0.24
      } else if (key.includes('nb_tile_floor_')) {
        m.map = assets.marble.map
        m.normalMap = assets.marble.normalMap; m.roughnessMap = assets.marble.roughnessMap
        m.normalScale.set(0.12, 0.12)
        m.roughness = 0.30
      } else if (key.includes('nb_stone_limestone')) {
        m.map = assets.limestone.map
        m.normalMap = assets.limestone.normalMap; m.roughnessMap = assets.limestone.roughnessMap
        m.normalScale.set(0.24, 0.24)
        m.roughness = 0.78
      } else if (key.includes('nb_stucco_') || key.includes('nb_stone_')) {
        m.map = assets.stucco.map
        m.normalMap = assets.stucco.normalMap; m.roughnessMap = assets.stucco.roughnessMap
        m.normalScale.set(0.22, 0.22)
        m.roughness = 0.84
      } else if (key.includes('nb_wood_')) {
        if (key.includes('floor')) {
          m.map = assets.wood.map
          m.normalMap = assets.wood.normalMap
          m.roughnessMap = assets.wood.roughnessMap
          m.color.set('#b89778')
          m.normalScale.set(0.28, 0.28)
          m.roughness = 0.42
        } else {
          // Restrained satin normal keeps wainscot & pilasters crisp with zero dusk aliasing ticks
          m.normalMap = assets.wood.normalMap
          m.normalScale.set(0.08, 0.08)
          m.roughness = key.includes('bordeaux') || key.includes('teal') ? 0.38 : 0.46
        }
      } else if (key.includes('nb_roof_slate')) {
        m.normalMap = assets.roof.normalMap
        m.normalScale.set(0.54, 0.54)
        m.roughness = 0.46
      } else if (key.includes('nb_metal_brass') || key.includes('nb_metal_chrome')) {
        m.roughness = key.includes('chrome') ? 0.14 : 0.22; m.metalness = 0.92; m.envMapIntensity = 1.75
      } else if (key.includes('nb_marble')) {
        m.map = assets.marble.map
        m.normalMap = assets.marble.normalMap; m.roughnessMap = assets.marble.roughnessMap
        m.normalScale.set(0.10, 0.10)
        m.roughness = 0.16; m.envMapIntensity = 1.55
      }
      obj.material = m
      mats.push(m)
    })
    return { root, mats, doors: bindWorldDoors(root) }
  }, [gltf, assets])
  const {pooled,shafts}=useShopLighting(model.mats,time)

  useEffect(() => {
    doorsRef.current = model.doors
    return () => { doorsRef.current = [] }
  }, [model])

  useFrame((_, dt) => {
    if (!doorsRef.current.length) return
    const open = stepWorldDoors(doorsRef.current, getPlayerPos ? getPlayerPos() : null, dt, reduced)
    const val = open.join(',')
    if (gl.domElement.dataset.openShopDoor !== val) gl.domElement.dataset.openShopDoor = val
  })

  useEffect(() => () => {
    model.mats.forEach(m => m.dispose())
    assets.awningRose.dispose(); assets.awningTeal.dispose()
    assets.bakerySign.dispose(); assets.bookSign.dispose()
    assets.bladeBakery.dispose(); assets.bladeBook.dispose()
    assets.artBakery.dispose(); assets.artBook.dispose()
    assets.chalkBakery.dispose(); assets.chalkBook.dispose()
  }, [model, assets])

  return (
    <>
      <primitive object={model.root} />
      <NeighborLanternHalos glow={glow} />
      {shafts&&<NeighborWindowShafts time={time} />}
      {!pooled&&<>
      {/* Sculpted warm 2700K interior pools + firelight locked cleanly to exact firebox mouths */}
      <pointLight position={[-15.5, 2.85, -10.8]} color="#ffcf96" intensity={10 * warmBoost} distance={8.5} decay={1.8} />
      <pointLight position={[-15.1, 2.85, -13.8]} color="#ffd5a4" intensity={12 * warmBoost} distance={8.2} decay={1.8} />
      <pointLight position={[-14.04, 1.52, -19.42]} color="#ff7a28" intensity={8.0 * warmBoost} distance={5.6} decay={2.0} />
      <pointLight position={[-15.2, 6.20, -16.8]} color="#ffd29e" intensity={10 * warmBoost} distance={9.5} decay={1.8} />
      <pointLight position={[17.3, 2.85, -10.0]} color="#ffcf96" intensity={10 * warmBoost} distance={8.5} decay={1.8} />
      <pointLight position={[17.0, 2.85, -13.0]} color="#ffd5a4" intensity={12 * warmBoost} distance={8.2} decay={1.8} />
      <pointLight position={[14.15, 0.56, -18.95]} color="#ff7a28" intensity={8.0 * warmBoost} distance={5.2} decay={2.0} />
      <pointLight position={[17.2, 6.20, -16.5]} color="#ffd29e" intensity={10 * warmBoost} distance={9.5} decay={1.8} />
      </>}
    </>
  )
}
