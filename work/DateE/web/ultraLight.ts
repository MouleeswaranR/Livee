import { Euler, Quaternion, Vector3 } from 'three'
import { daylight, type Daylight } from './daylight.ts'

export const lighting = {
  Dawn:  {...daylight.Dawn, ambient:1.09, exposure:1.02, fog:[30,145], warmth:.90},
  Noon:  {...daylight.Noon, ambient:1.29, exposure:.94, fog:[68,215], warmth:.50},
  Dusk:  {...daylight.Dusk, ambient:1.12, exposure:1.02, fog:[44,172], warmth:1},
  Night: {...daylight.Night, ambient:1.03, fill:'#b4caff', ground:'#ac869f',
    power:1.15, exposure:1.18, fog:[35,148], warmth:1.38},
} as const

export const defaults = {enabled:true, fog:true, shafts:true, bloom:true, wet:false, ssr:false, skin:false}
export type Effects = typeof defaults
export function readEffects(raw:string|null):Effects {
  const settings = {...defaults}
  try {
    const saved=JSON.parse(raw||'{}')
    for(const k of Object.keys(defaults) as (keyof Effects)[]){
      if(typeof saved?.[k]==='boolean')settings[k]=saved[k]
    }
  } catch { /* A corrupt preference must not prevent entry. */ }
  return settings
}
export function resolveEffects(p:Effects, hdr:boolean) {
  const wet=p.enabled&&hdr&&p.wet
  return {fog:p.enabled&&p.fog, shafts:p.enabled&&p.shafts,
    bloom:p.enabled&&hdr&&p.bloom, wet, ssr:wet&&p.ssr, skin:p.enabled&&p.skin}
}

// Brightest texel in the local evening HDR measured in Blender, bottom-up.
const azimuth=(.76904296875-.5)*Math.PI*2, altitude=(.6513671875-.5)*Math.PI
export const probe=new Vector3(Math.cos(altitude)*Math.cos(azimuth),Math.sin(altitude),Math.cos(altitude)*Math.sin(azimuth))
export function environmentRotation(time:Daylight) {
  // WebGLMaterials negates XYZ angles before sampling a PMREM.
  const target=new Vector3(...lighting[time].direction).normalize()
  const e=new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(target,probe))
  return new Euler(-e.x,-e.y,-e.z)
}

export function shadowAnchor(time:Daylight) {
  const n=new Vector3(...lighting[time].direction).normalize()
  const u=new Vector3(n.z,0,-n.x).normalize(), v=new Vector3().crossVectors(n,u)
  const unit=52/2048
  const offset=(x:number)=>Math.round(x/unit)*unit-x
  return (point:Vector3)=>point.addScaledVector(u,offset(point.dot(u))).addScaledVector(v,offset(point.dot(v)))
}

// World-space fixture list, shared by the indirect bake and direct light pool.
// x, y, z, luminous intensity, falloff radius, colour
export const lamps:readonly (readonly [number,number,number,number,number,string])[]=[
  [4.85,3.05,-15.64,13,8.5,'#ffd5a0'],[-1.2,2.95,-15.4,9.5,7.5,'#ffcf92'],
  [-.7,2.95,-6,9.5,7.2,'#ffcf92'],[4.6,2.95,-6,9,7.2,'#ffcf92'],
  [1.1,2.95,-9.6,10,8,'#ffd096'],[5.9,2.65,-13.8,8,6,'#ffd29a'],
  [1.5,6.75,-6.4,11,9.5,'#ffd29a'],[0,6.75,-12.6,11,9.5,'#ffcf92'],
  [2,2.85,-2.5,10,8,'#ffcf96'],[-15.5,2.85,-10.8,10,8.5,'#ffcf96'],
  [-15.1,2.85,-13.8,12,8.2,'#ffd5a4'],[-15.6,1.55,-19.5,8,5.8,'#ff7a28'],
  [-15.2,6.2,-16.8,10,9.5,'#ffd29e'],[17.3,2.85,-10,10,8.5,'#ffcf96'],
  [17,2.85,-13,12,8.2,'#ffd5a4'],[14.2,1.35,-19.3,8,5.6,'#ff7a28'],
  [17.2,6.2,-16.5,10,9.5,'#ffd29e'],
  [-3.2,4.04,-3.6,11,7,'#ffc789'],[8.2,4.04,-2.2,11,7,'#ffc789'],
  [-3.8,4.04,6.8,17,8,'#ffce99'],[4.6,4.04,6.8,17,8,'#ffce99'],
  [-11,4.04,-4.5,13,8,'#ffc789'],[14.5,4.04,1.5,13,8,'#ffc789'],
  [-1.95,1.04,1.15,.48,2.1,'#ffb361'],[5.1,1.04,1.2,.48,2.1,'#ffb361']
]
export const poolSize=4
// The broad street lanterns have nearby flower baskets. Approximate a
// diffuse fixture with gentler falloff, calibrated at five metres.
export function lampDecay(i:number){return lamps[i][1]===4.04 ? .8 : 1.8}
export function lampPower(i:number,time:Daylight){
  const [,,z,power]=lamps[i]
  // Street lanterns and patio candles run on daylight. Indoor fixtures
  // continue to warm rooms even at noon.
  const calibrated=power*5**(lampDecay(i)-1.8)
  return calibrated*(z>-5?lighting[time].glow*1.9:lighting[time].warmth)
}
export function localWeight(i:number,p:{x:number;y:number;z:number}) {
  const [x,y,z,,r]=lamps[i]
  const d2=(x-p.x)**2+(y-p.y-1.3)**2+(z-p.z)**2
  return Math.max(0,1-d2/((r+2)**2))**2
}

