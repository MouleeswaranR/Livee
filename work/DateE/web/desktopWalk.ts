import {districts,districtAt,floorAt,getStaticWorld,type District,type Block} from '../shared/streets.ts'
import {isWorldClear,resolveWorldCamera} from '../shared/worldCollision.ts'
import {venues} from '../shared/promenade.ts'
import {streetTrees} from '../shared/scenery.ts'
import type {Point} from '../shared/scene.ts'

export const defaultKeys={up:'w',left:'a',down:'s',right:'d',interact:'e',sit:'q',stand:'r',closer:'=',farther:'-'}
export type Command=keyof typeof defaultKeys
export type Bindings=typeof defaultKeys
export const commands=Object.keys(defaultKeys) as Command[]
export function readBindings(raw:string|null):Bindings{
  try{
    const v=JSON.parse(raw||'{}')
    const keys=commands.map(k=>v[k])
    if(keys.every(k=>typeof k==='string'&&/^[a-z0-9=-]$/.test(k))&&new Set(keys).size===keys.length)
      return Object.fromEntries(commands.map(k=>[k,v[k]])) as Bindings
  }catch{/* Ignore obsolete settings. */}
  return {...defaultKeys}
}
export function rebind(current:Bindings,cmd:Command,key:string){
  if(!/^[a-z0-9=-]$/.test(key))return current
  const taken=commands.find(k=>current[k]===key)
  const next={...current}
  if(taken)next[taken]=current[cmd]
  next[cmd]=key
  return next
}
export function zoomLevel(v:number){return Number.isFinite(v)?Math.min(1.45,Math.max(.64,v)):1}

export const collisionFile='/models/districts/d01_central_collisions.glb'
export const areas=districts.map(([id,x,z],i)=>({
  id,
  scenery:id==='d12_fantasy'?['floating_islands','magical_forest','space_station'].map(n=>'/models/experiences/fantasy_'+n+'.glb'):['/models/districts/'+id+'.glb'],
  collisions:i===0?['street',collisionFile]:['street'],
  neighbours:districts.filter(d=>Math.abs(d[1]-x)+Math.abs(d[2]-z)===112),
  lights:i===0?['bloom','window']:id==='d11_community'?['shelter']:[],
  interactions:venues.filter(v=>v.district[0]===id).map(v=>v.name),
  trees:streetTrees.filter(t=>t.district===i).map(t=>({x:x+t.x,z:z+t.z}))
}))
export const areaOf=(d:District)=>areas[districts.indexOf(d)]
export type SafeSpot=Point & {id:string;yaw:number}
export const safeKey='datee.publicWalk.v1'
export function readSafe(raw:string|null,blocks:readonly Block[]):SafeSpot|undefined{
  try{
    const {x,z,yaw,id}=JSON.parse(raw||'null')
    if(![x,z,yaw].every(Number.isFinite)||x< -166||x>278||Math.abs(z)>166)return
    const d=districtAt({x,z})
    if(d[0]!==id||Math.abs(x-d[1])>56||Math.abs(z-d[2])>56)return
    if(d===districts[0]&&floorAt(id,x,z)>.1)return
    if(isWorldClear(getStaticWorld(),x,z,{y:floorAt(id,x-d[1],z-d[2]),extraBlocks:blocks}))return {id,x,z,yaw}
  }catch{/* Missing or stale public bookmark. */}
}

// Unified camera collision & wall-clearance sweep across the whole world (no per-district hacks).
export function cameraLimit(d:District,p:Point,yaw:number,desired:number,blocks:readonly Block[],trees:readonly Point[],inside:boolean){
  void d
  const eyeH=inside?3.1:3.9
  return resolveWorldCamera(getStaticWorld(),p,inside?.14:0,yaw,desired,eyeH,{
    extraBlocks:blocks,
    trees,
  }).distance
}

