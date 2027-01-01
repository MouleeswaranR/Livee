import type {Block} from './streets.ts'
import {sites} from './sites.ts'
import {boards,docks,patio} from './fixtures.ts'
import {relocateClearOfOrganicInfra} from './organicCity.ts'

// Mirrors district world origins in shared/streets.ts (avoids circular module init).
const DISTRICT_ORIGINS:readonly (readonly [number,number])[]=[
  [0,0],[-112,0],[112,0],[112,-112],[-112,112],[224,0],
  [112,112],[0,112],[224,112],[-112,-112],[0,-112],[224,-112],
]

// Local coordinates shared with the street renderer and all path queries.
export const streetTrees:{district:number;x:number;z:number;pine:boolean}[]=[]
export const terraces:{district:number;x:number;z:number;front:number}[]=[]
export const props:Block[][]=Array.from({length:12},()=>[])
const signs=[-1,1]
function add(i:number,x:number,z:number,w=.56,d=w,yaw=0){
  props[i].push([x,z,w,d,yaw])
}

for(const [i,list] of sites.entries()){
  for(const [,x,z,w,yaw=0] of list){
    if(!w)continue
    function local(a:number,b:number,width:number,depth:number){
      add(i,x+a*Math.cos(yaw)+b*Math.sin(yaw),z-a*Math.sin(yaw)+b*Math.cos(yaw),width,depth,yaw)
    }
    for(const s of signs){
      local(s*1.76,1,.8,.8)
      local(s*(w/2-.41),1.51,.43,.43)
      if(i===1&&w===22)local(s*2.6,2.3,.3,.3)
      if(i===5||i===10)for(const u of [2.47,3.29])local(s*u,1.38,.55,.55)
      const span=w/2-1.55
      local(s*(1.55+span/2),.28,span,.66)
    }
  }
}

// Furniture, kiosks, hedge rows and trunks at the Blender anchors.
for(const [x,z] of patio)add(0,x,z,1.22,2.12)
// Bloom Café window boxes and exterior props come from bloomCafeManifest.json (single source of truth).
for(const [i,[x,z]] of boards.entries())add(i,x,z,3,.42)
for(const {i,x,z} of docks)add(i,x,z+1.15,3,1.7)
add(6,8,6,2,2)
props[0].push([7.6,2.9,2.65,.84,-.22],[-8.8,2.5,2.65,.84,.45],[-5.8,-5.2,2.65,.84],
  [-11.5,5.2,3.4,1.62,.45],[12.2,-1.8,3.4,1.62,-.65],[11.5,6.5,3,2.8],
  [15.5,-4.5,1,5],[-14.5,-1.5,1,6],[-1.8,8.8,2,.5,.25],[-5.8,-1,4.8,4.8])
for(const [x,z] of [[-4.0,-3.6],[8.2,-2.2],[-3.8,6.8],[4.6,6.8],[-11,-4.5],[14.5,1.5],
  [-10.2,-8.8],[-15.5,10],[11.2,-8.2],[10.5,-.7],[16.5,9.8],[-9.4,3.6],[-4,13.5],[4,13.5]])add(0,x,z)
for(let j=0;j<10;j++)add(1,-50+11*j,j%2?18:-28,.72)
for(const s of signs){
  for(const t of signs){
    add(1,26*s+3*t,-1,.4)
    add(1,26*s+5*t,-3,2.9,1.15)
    add(1,26*s+8*t,-1,5,1)
  }
  for(let j=0;j<4;j++)add(1,s*(7+12*j),-2,.68)
  add(1,s*12,15)
  for(const i of [2,5,6,7,10]){
    for(let j=0;j<10;j++){
      add(i,47*s,j*8-33,4,6.5)
      add(i,44*s,j*8-33,.4)
    }
    if(i===7||i===10){
      for(let j=0;j<5;j++){
        const z=6+j*6
        add(i,s*18,z,.72)
        add(i,s*21,z,.4)
        add(i,s*23,z,2.6,.86)
      }
    }else for(const z of [-11,0,11]){
      const x=s*(i===6?10:6.4)
      add(i,x,z,3.06,6.5)
      add(i,x-s*1.99,z+2.21,.45)
    }
  }
  for(let j=0;j<6;j++){
    add(5,s*10,7*j-13,.58)
    add(5,s*8.5,7*j-11,.38)
  }
  add(3,0,18+s*1.43,25,.13)
  for(let j=0;j<3;j++)add(4,-12+s*5,-3-j*5,3.38,1.75)
  for(let j=0;j<10;j++)add(4,-12+s*3.35,3+j*5,.32)
  add(7,s*7,15,1.8,1.45)
  for(let j=0;j<4;j++)add(7,s*(1.5+j),16,.44)
  add(8,s*3.56,20,.56,38)
  for(let j=0;j<4;j++){
    add(10,s*(25+j*5),21,3.7,1.95)
    add(10,-28+s*(9+j*.64),1+j*5,3.87)
  }
  add(10,-28+s*6.9,3.7,.43)
  add(10,-28+s*1.78,-.88,.86)
  add(10,s*5,0,.6)
  for(const z of [-8,4])add(11,s*8,z,4)
  add(11,s*3.18,11.65,1,11.2)
  for(let j=0;j<6;j++)add(11,s*(32+5*j),15,.38)
}
for(let j=0;j<5;j++){
  add(2,-16+j*8,-38,3.65,1.84)
  add(7,-32+j*6,25,3.65,1.84)
}
for(const [x,z] of [[30,-18],[35,-23],[-20,-15],[-19,33],[-29,46],[24,-30],[-26,-17],[-26,-41],[6,-23],[47,3],[-48,15],[10,-44],[-33,5],[-42,-24],[-28,-12],[-26,4],[54,-4],[-54,5],[-18,36],[-17,23],[10,-23],[36,4],[-46,-30],[-38,-24],[-28,-5],[23,-27],[14,51],[-25,-7]])add(3,x,z,1.14)
for(let j=0;j<58;j++){
  const a=j*2.4,r=31+(j*13%27)
  if(Math.abs(r*Math.sin(a))>10||Math.cos(a)<0)add(3,r*Math.sin(a),r*Math.cos(a),.53)
}
add(3,-10,24,2.6,.88)
add(3,0,-26,19,6)
for(let i=0;i<9;i++){
  add(4,3+i*6,8,.3)
  for(const s of signs)add(4,3+i*6+s,10,1.1,2.9)
}
for(let i=0;i<8;i++){
  add(4,-44+i*12,-10-i%2*8,.7)
  add(8,7.6*Math.cos(i*Math.PI/4),-14+7.6*Math.sin(i*Math.PI/4),.72)
  add(11,-36+6.5*Math.cos(i*Math.PI/4),6.5*Math.sin(i*Math.PI/4),1.6)
}
add(5,0,6,4.8)
// Park road vehicles in fixed bays. Moving boats stay on inaccessible water.
add(1,29,10,10,3)
add(6,-26,41,5,2.5)
add(6,-6,38,9,2.8)
add(6,12,38,4.8,2.2)
for(let j=-6;j<=6;j++)add(6,j*8,31,.38)
add(8,11,-10,1.5)
add(8,-7,-4,1.3)
for(let i=0;i<12;i++)add(9,-44+i*8,i%2?14:28,.62)
for(const x of [-32,-16,-8,8,16,32])add(9,x,17,.42)
add(10,-30.9,.32,1.3,.94)
for(const z of [3.1,7.3])add(10,-23.35,z,2.5,.84)
for(let j=0;j<16;j++)add(11,-36+(12+j%3*9)*Math.cos(j*Math.PI/8),(12+j%3*9)*Math.sin(j*Math.PI/8),.9)

// Continuous rows of homes and planted pocket forests flank the cross streets.
for(const i of [0,1,2,5,6,7,10]){
  for(const side of signs){
    if(i===6&&side===1||i===2&&side===-1)continue
    for(const x of [-34,-24,-14,14,24,34]){
      const z=side*42
      if(i===5&&side===1&&x>0)continue
      const [ox,oz]=DISTRICT_ORIGINS[i]
      const placed=relocateClearOfOrganicInfra(ox,oz,x,z,4.8,44,false)
      if(!placed)continue
      terraces.push({district:i,x:placed.x,z:placed.z,front:-side})
      add(i,placed.x,placed.z,9.8,8.6)
    }
  }
}
for(const i of [0,1,2,3,4,5,6,7,9,10,11]){
  const [ox,oz]=DISTRICT_ORIGINS[i]
  for(const s of signs)for(const t of signs){
    if(i===4&&t>0||i===9&&t<0)continue
    for(let j=0;j<(i===3||i===9||i===11?16:5);j++){
      const x=s*(40+(j*7%10)),z=t*(32+(j*11%18))
      if(Math.abs(z-38)<4&&i===6)continue
      const placed=relocateClearOfOrganicInfra(ox,oz,x,z,2.4,45,true)
      if(!placed)continue
      streetTrees.push({district:i,x:placed.x,z:placed.z,pine:i===9||i===3})
      add(i,placed.x,placed.z,.72)
    }
  }
}
