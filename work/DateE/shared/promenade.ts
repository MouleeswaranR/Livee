import {districtAt,districts,streetMove,type Block} from './streets.ts'
import type {Point} from './scene.ts'

import {sites} from './sites.ts'
export const venues=sites.flatMap((list,i)=>list.map(([name,x,z,width,yaw=0,levels=1,accent='#246663'])=>{
  const district=districts[i]
  // Stop outside the café's cross-street string lights so the camera sees the door.
  const setback=name==='Lake Bridge'?0:name==='Library'||name==='Science Museum'?2:name==='Pet Shelter'?11.5:name==='Sunset Rooftop'?1.9:name==='Bloom Café'?9:width?5:1
  return {district,name,x,z,width,yaw,levels,accent,
    point:{x:name==='Sunset Rooftop'?-20:Math.round(district[1]+x+Math.sin(yaw)*setback),z:Math.round(district[2]+z+Math.cos(yaw)*setback)}}
}))
export type Venue=typeof venues[number]

// Cache only exact grid edges. Fractional player positions always use a fresh
// sweep, as does each new Blender collision set.
const networks=new WeakMap<readonly Block[],Map<number,boolean>>()
export function clearStep(a:Point,b:Point,blocks:readonly Block[]){
  const dx=b.x-a.x,dz=b.z-a.z
  if(Number.isInteger(a.x)&&Number.isInteger(a.z)&&Number.isInteger(dx)&&Number.isInteger(dz)&&Math.abs(dx)<=1&&Math.abs(dz)<=1){
    let edges=networks.get(blocks)
    if(!edges){edges=new Map();networks.set(blocks,edges)}
    const key=(a.x*1024+a.z)*9+dx*3+dz
    const hit=edges.get(key)
    if(hit!==undefined)return hit
    const ok=sweep(a,b,blocks)
    edges.set(key,ok)
    return ok
  }
  return sweep(a,b,blocks)
}

function sweep(a:Point,b:Point,blocks:readonly Block[]){
  const p=streetMove(districtAt(a),a,b.x-a.x,b.z-a.z,blocks,.18)
  return Math.abs(p.x-b.x)+Math.abs(p.z-b.z)<1e-6
}

// Greedy best-first search on the same sliding collision grid as manual walking.
// Use longer strides on open ground, then merge straight runs for smooth motion.
export function footpath(start:Point,end:Point,blocks:readonly Block[]):Point[]{
  // Reach the island via its southern causeway. Avoid searching the entire shoreline.
  const island=districts[8]
  const pier={x:island[1],z:island[2]+51}
  const onIsland=(p:Point)=>Math.abs(p.x-island[1])<25&&p.z-island[2]<49&&p.z-island[2]>-39
  if(onIsland(start)!==onIsland(end)&&start!==pier&&end!==pier&&
    Math.hypot(start.x-pier.x,start.z-pier.z)>1&&Math.hypot(end.x-pier.x,end.z-pier.z)>1){
    const a=footpath(start,pier,blocks),b=footpath(pier,end,blocks)
    return a.length&&b.length?[...a,...b]:[]
  }
  type Node=Point & {prev?:Node;score:number}
  const queue:Node[]=[]
  const seen=new Set<number>()
  function offer(x:number,z:number,prev?:Node){
    const key=(x+1000)*2001+z+1000
    if(seen.has(key))return
    if(prev&&!clearStep(prev,{x,z},blocks)){
      // Back away from a prop even when manual movement used the narrower clearance.
      if(prev.prev)return
      const escape=streetMove(districtAt(prev),prev,x-prev.x,z-prev.z,blocks)
      if(Math.abs(escape.x-x)+Math.abs(escape.z-z)>1e-6)return
    }
    seen.add(key)
    const node={x,z,prev,score:Math.hypot(end.x-x,end.z-z)}
    let lo=0,hi=queue.length
    while(lo<hi){
      const m=(lo+hi)>>1
      if(queue[m].score>node.score)lo=m+1
      else hi=m
    }
    queue.splice(lo,0,node)
  }
  offer(start.x,start.z)
  while(queue.length&&seen.size<60000){
    const p=queue.pop()!
    if(p.score<1.5&&clearStep(p,end,blocks)){
      const path=[end]
      let n:Node=p
      while(n.prev){
        const b=path[path.length-1]
        if((n.x-n.prev.x)*(b.z-n.z)!==(n.z-n.prev.z)*(b.x-n.x))path.push({x:n.x,z:n.z})
        n=n.prev
      }
      return path.reverse()
    }
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(i||j)offer(Math.round(p.x)+i,Math.round(p.z)+j,p)
    }
  }
  return []
}
