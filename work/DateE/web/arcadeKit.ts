import type {Point} from '../shared/scene.ts'
import {districts} from '../shared/streets.ts'
import {terraces} from '../shared/scenery.ts'
import {Vector3,type Object3D} from 'three'

// Keep the public street colliders, pathfinding and save coordinates identical in all presets.
export const shops=[
  {id:'Posy',name:'Posy Florist',x:14,paint:'#225743',stripe:'#e58585',plaster:'#f2c9a8',tile:'#a64831'},
  {id:'Hearth',name:'Hearth Bakery',x:24,paint:'#732d2a',stripe:'#e6a235',plaster:'#e7a577',tile:'#753d35'},
  {id:'Folio',name:'Folio Books',x:34,paint:'#153f57',stripe:'#4b9c9a',plaster:'#acccc2',tile:'#424757'},
].map(shop=>{
  const lot=terraces.find(t=>t.district===0&&t.x===shop.x&&t.z===-42)
  if(!lot)throw Error('Missing Central terrace for '+shop.id)
  return {...shop,z:lot.z,district:districts[0],point:{x:lot.x,z:lot.z+6.1},yaw:0,width:9.8,
    levels:shop.id==='Hearth'?3:2,accent:shop.paint}
})
export type Tier='close'|'middle'|'distant'
export function detailAt(p:Point,previous?:Tier):Tier{
  const distance=Math.min(...shops.map(s=>Math.hypot(s.x-p.x,s.z+3.2-p.z)))
  if(distance<(previous==='close'?19:16))return 'close'
  if(distance<(previous==='distant'?33:37))return 'middle'
  return 'distant'
}

export function socket(part:Object3D,name:string){
  const node=part.children.find(n=>n.userData.socket===name)
  if(!node)throw Error('Missing '+name+' on '+part.name)
  return node
}

// Mount at a named socket, independent of the replacement mesh's origin.
export function attachSeat(chair:Object3D,sitter:Object3D){
  const seat=socket(chair,'seat')
  seat.add(sitter)
  sitter.position.copy(socket(sitter,'hip').position).negate()
  return seat
}

const hinge=new Vector3()
export function swing(door:Object3D,p:Point,dt:number,reduced:boolean){
  door.getWorldPosition(hinge)
  const open=Math.hypot(p.x-hinge.x-.61,p.z-hinge.z)<3.15
  const target=open?Math.PI*.46:0
  door.rotation.y+=(target-door.rotation.y)*(reduced?1:1-Math.exp(-7*dt))
  return open
}
