import {districts,districtAt,floorAt,streetMove,type District,type Block} from '../shared/streets.ts'
import {streetTrees} from '../shared/scenery.ts'
import type {Point} from '../shared/scene.ts'

export const collisionFile='/models/districts/d01_central_collisions.glb'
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
  const probe=streetMove(d,value,.01,.01,blocks)
  return Math.abs(probe.x-x-.01)<1e-6&&Math.abs(probe.z-z-.01)<1e-6
}

export function readSafe(raw:string|null,blocks:readonly Block[]):SafeSpot|undefined{
  try{
    const spot=JSON.parse(raw||'null')
    if(spot&&validSpot(spot,blocks))return {id:spot.id,x:spot.x,z:spot.z,yaw:spot.yaw}
  }catch{/* No usable public position. */}
}

const planted=districts.map(([,x,z],i)=>streetTrees.filter(t=>t.district===i).map(t=>({x:x+t.x,z:z+t.z})))

// Check each short segment once. Only consider tree bases near the boom,
// widening the clearance as the eye rises into the canopy.
export function cameraLimit(d:District,p:Point,yaw:number,desired:number,blocks:readonly Block[],trees:readonly Point[],inside:boolean){
  const sx=Math.sin(yaw),sz=Math.cos(yaw)
  const grove=planted[districts.indexOf(d)]
  let limit=desired
  for(const group of [grove,trees]){
    for(const tree of group){
      const dx=tree.x-p.x,dz=tree.z-p.z
      if(Math.abs(dx)>limit+3||Math.abs(dz)>limit+3)continue
      const along=dx*sx+dz*sz,side=dx*sz-dz*sx
      if(along< -1||Math.abs(side)>2.8)continue
      const radius=.72+Math.max(0,Math.min(2.55,Math.min(limit,along)*.48)-.65)*1.08
      if(side*side>=radius*radius)continue
      const reach=Math.sqrt(radius*radius-side*side)
      if(along+reach>0)limit=Math.min(limit,Math.max(.12,along-reach-.14))
    }
  }
  let probe=p
  for(let i=1;i<=Math.ceil(limit/.2);i++){
    const distance=Math.min(i*.2,limit)
    const x=p.x+sx*distance,z=p.z+sz*distance
    const next=streetMove(districtAt(probe),probe,x-probe.x,z-probe.z,blocks,0,true)
    const facade=d===districts[0]&&!inside&&Math.abs(x-2)<5.65
    const awning=facade&&z> -4.45&&z< -2.13&&distance>2.77
    const glass=facade&&Math.abs(x-2)>.83&&z< -3.18&&z> -4.15
    if(glass||awning||Math.hypot(next.x-x,next.z-z)>.005)return Math.max(.12,distance-.24)
    probe=next
  }
  return limit
}
