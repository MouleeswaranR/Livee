import type {Point} from './scene.ts'
import {buildStaticWorld,resolveSurfaceY,resolveWorldMove,type StaticWorld} from './worldCollision.ts'

// Master manifest uses Blender XY. Convert north to Three's negative Z once.
export const districts=[
  ['d01_central',0,0,0,5.4],['d02_residential',-112,0,-26,1],
  ['d03_entertainment',112,0,0,11],['d04_nature',112,-112,-6,24],
  ['d05_coastal',-112,112,-12,4],['d06_educational',224,0,0,19],
  ['d07_business',112,112,0,7],['d08_creative',0,112,0,30],
  ['d09_romantic',224,112,0,32],['d10_adventure',-112,-112,0,25],
  ['d11_community',0,-112,-28,10],['d12_fantasy',224,-112,0,21]
] as const
export type District=typeof districts[number]
export type Block=readonly [number,number,number,number,number?] // center, full width and depth, optional yaw
export function districtAt({x,z}:Point){
  let nearest:District=districts[0], distance=Infinity
  for(const d of districts){
    const r=(d[1]-x)**2+(d[2]-z)**2
    if(r<distance){nearest=d;distance=r}
  }
  return nearest
}

export const districtBlocks:Record<string,Block[]>={
  d01_central:[[-1.2,-4,4.2,.38],[5.2,-4,4.2,.38]],
  d02_residential:[[-26,-12,22,14],[26,-12,22,14],[-2,-34,10,8],...[-38,-18,2,20,38].map(x=>[x,28,10,8] as const)],
  d03_entertainment:[[-28,-22,22,14],[28,-22,26,18],[-28,12,16,16],[-5,-14,2,20],[5,-14,2,20]],
  d04_nature:[[-28,-12,9,7],[0,-22,7,2]],
  d05_coastal:[[-12,-22,11,8],[36,12,6,6]],
  d06_educational:[[0,-26,30,18],[-34,-4,14,22],[34,-4,14,22],[28,28,21,21]],
  d07_business:[[-32,-24,18,15],[0,-28,18,15],[32,-24,18,15],[-28,16,18,15],[28,16,18,15],[0,24,18,15]],
  d08_creative:[[-24,-14,22,14],[24,-14,16,12],[0,-12,6,6],[0,9,18,.6]],
  d10_adventure:[[-24,8,10,8],[0,8,10,8],[24,8,10,8],[0,-36,69,53]],
  d12_fantasy:[[0,-2,16,14],[36,0,13,13]],
  d11_community:[[0,-26,26,16],[-28,-6,12,9],[28,-6,11,8]]
}

// Lazy singleton so worldCollision.ts stays free of module-init circular imports.
let _staticWorld:StaticWorld|null=null
export function getStaticWorld():StaticWorld{
  if(!_staticWorld)_staticWorld=buildStaticWorld(districts,districtBlocks)
  return _staticWorld
}

export function floorAt(id:string,x:number,z:number,y=0){
  const d=districts.find(entry=>entry[0]===id)
  if(!d)return 0
  return resolveSurfaceY(getStaticWorld(),d[1]+x,d[2]+z,y)
}

export function streetMove(d:District,p:Point,dx:number,dz:number,central:readonly Block[],margin=0,camera=false){
  void d
  return resolveWorldMove(getStaticWorld(),p.x,p.z,dx,dz,{
    margin,
    // A route probe must never relocate its origin to escape a blocked cell.
    allowEscape:false,
    extraBlocks:central,
    cameraMode:camera,
  })
}
