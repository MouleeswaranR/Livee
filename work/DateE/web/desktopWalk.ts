import {districts,districtAt,floorAt,streetMove,type District,type Block} from '../shared/streets.ts'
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
    const p=streetMove(d,{x,z},.01,.01,blocks)
    if(Math.abs(p.x-x-.01)<1e-6&&Math.abs(p.z-z-.01)<1e-6)return {id,x,z,yaw}
  }catch{/* Missing or stale public bookmark. */}
}

// Conservative sphere sweep against street bounds, trees and the two halves
// of Bloom's canopy. The exterior cutaway stays open when entering the café.
export function cameraLimit(d:District,p:Point,yaw:number,desired:number,blocks:readonly Block[],trees:readonly Point[],inside:boolean){
  const sx=Math.sin(yaw),sz=Math.cos(yaw)
  const planted=areaOf(d).trees
  let probe=p
  for(let i=1;i<=Math.ceil(desired/.16);i++){
    const dist=Math.min(i*.16,desired)
    const x=p.x+sx*dist,z=p.z+sz*dist
    const next=streetMove(districtAt(probe),probe,x-probe.x,z-probe.z,blocks,0,true)
    const height=1.35+Math.min(2.55,dist*.48)
    const radius=.72+Math.max(0,height-2)*1.08
    const near=(tree:Point)=>Math.abs(tree.x-x)<radius&&(tree.x-x)**2+(tree.z-z)**2<radius**2
    const awning=d===districts[0]&&!inside&&Math.abs(x-2)<5.65&&z> -4.45&&z< -2.13&&height>2.68
    const glass=d===districts[0]&&!inside&&Math.abs(x-2)<5.55&&Math.abs(x-2)>.83&&z< -3.18&&z> -4.15
    if(glass||awning||Math.hypot(next.x-x,next.z-z)>.005||trees.some(near)||planted.some(near))return Math.max(.12,dist-.24)
    probe=next
  }
  return desired
}

