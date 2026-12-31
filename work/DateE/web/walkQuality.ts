import type {District} from '../shared/streets.ts'
import type {Point} from '../shared/scene.ts'

// District centres are 112 m apart. Keep a small margin for walking back
// across a loading boundary, but never stage the entire neighbouring grid.
export function nearbyDistricts(all:readonly District[],current:District,p:Point,low:boolean,previous:readonly District[]){
  const enter=low?68:78
  return all.filter(d=>d===current||Math.max(Math.abs(d[1]-p.x),Math.abs(d[2]-p.z))<enter+(previous.includes(d)?7:0))
}

export function frameBudget(){
  let elapsed=0,frames=0,slow=0,fast=0
  return (dt:number,economy:boolean)=>{
    // Ignore tab switches and compilation hitches. Count sustained GPU load.
    if(dt<=0||dt>=.5)return economy
    elapsed+=dt
    frames++
    if(elapsed<1)return economy
    const fps=frames/elapsed
    frames=elapsed=0
    slow=fps<24?slow+1:0
    fast=fps>48?fast+1:0
    if(!economy&&slow>=3){slow=0;return true}
    if(economy&&fast>=12){fast=0;return false}
    return economy
  }
}
