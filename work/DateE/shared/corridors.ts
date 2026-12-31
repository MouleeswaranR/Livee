import {venues,footpath} from './promenade.ts'
import {districts,districtAt,type Block} from './streets.ts'
import type {Point} from './scene.ts'

// Logical desktop links follow the roadmap. Geometry stays on the live Sunbeam grid.
export const hubs=[
  ['CEN','Central Plaza','Bloom Café'],['RES','Residential','Sunset Terrace'],
  ['ENT','Entertainment','Ferris Wheel'],['NAT','Nature','Lake Bridge'],
  ['COA','Coastal','Beach Café'],['EDU','Educational','Planetarium'],
  ['BUS','Business','Market Hall'],['CRT','Creative','Open Stage'],
  ['ROM','Wedding Island','Island Bridge'],['ADV','Adventure','Ski Chalet'],
  ['COM','Community','Festival Square'],['FAN','Fantasy','Cloud Castle']
] as const
export type Hub=typeof hubs[number][0]
export const corridors:Record<string,Hub[]>={
  Ridge:['ADV','NAT','EDU','FAN'],
  'Main street':['RES','CEN','COM','BUS'],
  'Sea walk':['ROM','COA','CRT','ENT'],
  'West slope':['ADV','RES','ROM'],
  'Green route':['NAT','CEN','COA'],
  'Culture route':['EDU','COM','CRT'],
  'East route':['FAN','BUS','ENT']
}
export const edges=Object.entries(corridors).flatMap(([name,stops])=>
  stops.slice(1).map((to,i)=>({name,from:stops[i],to})))
export const hubVenue=(id:Hub)=>venues.find(v=>v.name===hubs.find(h=>h[0]===id)![2])!
export function publicRoute(from:Hub,to:Hub,closed?:typeof edges[number]):Hub[]{
  const queue:Hub[][]=[[from]], seen=new Set<Hub>([from])
  for(const path of queue){
    const last=path.at(-1)!
    if(last===to)return path
    for(const edge of edges){
      if(closed && closed.from===edge.from&&closed.to===edge.to)continue
      const next=edge.from===last?edge.to:edge.to===last?edge.from:null
      if(next&&!seen.has(next)){seen.add(next);queue.push([...path,next])}
    }
  }
  return []
}
export const hubAt=(p:Point)=>hubs[districts.indexOf(districtAt(p))][0]
export function guidedWalk(start:Point,end:Point,blocks:readonly Block[],via:Hub[]=[]){
  const points:Point[]=[]
  let prev=start
  for(const next of [...via.map(id=>hubVenue(id).point),end]){
    if(Math.hypot(prev.x-next.x,prev.z-next.z)<.001)continue
    const leg=footpath(prev,next,blocks)
    if(!leg.length)return []
    points.push(...leg)
    prev=next
  }
  return points
}
