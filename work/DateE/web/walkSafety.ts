import {districts,districtAt,floorAt,getStaticWorld,type District,type Block} from '../shared/streets.ts'
import {isWorldClear,resolveWorldCamera} from '../shared/worldCollision.ts'
import type {Point} from '../shared/scene.ts'

export const collisionFile='/models/districts/d01_central_collisions.glb'
// A mounted scene can outlive the district array during a development reload.
export const districtIndex=(d:District)=>districts.findIndex(item=>item[0]===d[0])
export const sceneryFiles=(d:District)=>d[0]==='d12_fantasy'
  ? ['floating_islands','magical_forest','space_station'].map(n=>'/models/experiences/fantasy_'+n+'.glb')
  : ['/models/districts/'+d[0]+'.glb']

export type SafeSpot=Point & {id:string;yaw:number}
export const safeKey='datee.publicWalk.v1'

export function validSpot(value:SafeSpot,blocks:readonly Block[]){
  const {id,x,z,yaw}=value
  if(![x,z,yaw].every(Number.isFinite)||x< -166||x>278||Math.abs(z)>166)return false
  const d=districtAt(value)
  if(d[0]!==id||Math.abs(x-d[1])>56||Math.abs(z-d[2])>56)return false
  if(d===districts[0]&&floorAt(id,x,z)>.1)return false
  return isWorldClear(getStaticWorld(),x,z,{y:floorAt(id,x-d[1],z-d[2]),extraBlocks:blocks})
}

export function readSafe(raw:string|null,blocks:readonly Block[]):SafeSpot|undefined{
  try{
    const spot=JSON.parse(raw||'null')
    if(spot&&validSpot(spot,blocks))return {id:spot.id,x:spot.x,z:spot.z,yaw:spot.yaw}
  }catch{/* No usable public position. */}
}

// Unified camera collision & wall-clearance sweep across the whole world (no per-district hacks).
export function cameraLimit(d:District,p:Point,yaw:number,desired:number,blocks:readonly Block[],trees:readonly Point[],inside:boolean){
  void d
  const eyeH=inside?3.1:3.9
  const res=resolveWorldCamera(getStaticWorld(),p,inside?.14:0,yaw,desired,eyeH,{
    extraBlocks:blocks,
    trees,
  })
  return res.distance
}
