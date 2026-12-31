import {props} from './scenery.ts'
import {ramps} from './fixtures.ts'
import type {Point} from './scene.ts'
import {cafeFloorAt} from './cafeLayout.ts'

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

const blocks:Record<string,Block[]>={
  d01_central:[[-1.2,-4,4.2,.38],[5.2,-4,4.2,.38],[-.7,-6,2.5,1.1]],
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

export function floorAt(id:string,x:number,z:number,y=0){
  for(const r of ramps)if(districts[r.i][0]===id&&Math.abs(x-r.x)<=r.width/2&&z>=r.z&&z<=r.end)
    return r.startY+(r.endY-r.startY)*(z-r.z)/(r.end-r.z)
  if(id==='d01_central'){
    const cafeY=cafeFloorAt(x,z,y)
    if(cafeY!==null)return cafeY
  }
  if(id==='d02_residential'&&Math.abs(z-8)<9&&Math.abs(x)<75)return .14
  if(id==='d04_nature'&&Math.abs(x)<16&&Math.abs(z-18)<1.6)return Math.min(1,(16-Math.abs(x))/3)
  if(id==='d05_coastal'){
    if(Math.abs(x+12)<3.5&&z>2&&z<50)return 1.65
    if(Math.abs(x)<50&&z>=-47.5&&z<17.5)return .5
  }
  if(id==='d08_creative'&&Math.abs(x)<9&&z>9&&z<19)return 1.2
  if(id==='d09_romantic'){
    if(Math.hypot(x,z+14)<8.5)return 1.5
    if(Math.hypot(x,z+12)<24)return 1
    if(Math.abs(x)<4&&z>3&&z<=49)return .9
  }
  if(id==='d12_fantasy')return Math.max(0,Math.min(3.8,(33-Math.hypot(x,z))*.3))
  if(id==='d11_community'){
    const r=Math.hypot(x,z-18)
    if(r<=19.5)return .45+.42*Math.min(3,Math.floor((19.5-r)/2.5))
  }
  return 0
}

// Broad phase in four-metre cells. Neighbouring props are queried even when a GLB is streaming.
const cells=new Map<number,Block[]>()
const cell=(x:number,z:number)=>Math.floor(x/4)*1024+Math.floor(z/4)
for(const [i,d] of districts.entries()){
  for(const [x,z,w,h,yaw] of [...props[i],...blocks[d[0]]??[]]){
    const block:Block=[x+d[1],z+d[2],w,h,yaw]
    const radius=Math.hypot(w,h)/2+1
    for(let a=Math.floor((block[0]-radius)/4);a<=Math.floor((block[0]+radius)/4);a++)
      for(let b=Math.floor((block[1]-radius)/4);b<=Math.floor((block[1]+radius)/4);b++){
        const key=a*1024+b
        if(!cells.has(key))cells.set(key,[])
        cells.get(key)!.push(block)
      }
  }
}

export function streetMove(d:District,p:Point,dx:number,dz:number,central:readonly Block[],margin=0,camera=false){
  const [id,cx,cz]=d
  const valid=(a:number,b:number)=>{
    if(a< -166||a>278||b< -166||b>166)return false
    const x=a-cx,z=b-cz
    const hit=([bx,bz,w,h,yaw=0]:Block)=>{
      const c=Math.cos(yaw),s=Math.sin(yaw)
      return Math.abs((a-bx)*c-(b-bz)*s)<w/2+.32+margin&&Math.abs((a-bx)*s+(b-bz)*c)<h/2+.32+margin
    }
    if(camera){
      if(blocks[id]?.some(([u,v,w,h,r])=>hit([u+cx,v+cz,w,h,r])))return false
    }else if(cells.get(cell(a,b))?.some(hit))return false
    if(id==='d01_central'&&central.some(hit))return false
    if(camera)return true
    if(id==='d04_nature'&&Math.hypot(x,z-4)<18+margin&&!floorAt(id,x,z))return false
    if(id==='d05_coastal'&&Math.abs(x)<50+margin&&z>17.4-margin&&z<50+margin&&!floorAt(id,x,z))return false
    if(id==='d09_romantic'&&Math.abs(x)<49+margin&&Math.abs(z)<49+margin&&!floorAt(id,x,z)&&!(Math.abs(x)<4&&z>=45))return false
    return true
  }
  let {x,z}=p
  const n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.25)
  for(let i=0;i<n;i++){
    if(valid(x+dx/n,z))x+=dx/n
    if(valid(x,z+dz/n))z+=dz/n
  }
  return {x,z}
}
