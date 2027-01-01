import {Matrix4,Mesh,PlaneGeometry} from 'three'
import {venues,type Venue} from '../shared/promenade'
import {shopDetails} from './ShopDetails'
import {streetFinish} from './PetShelterRealism'
import {Painter} from './geometry'
import {createFloorMaterial,floorForDistrict,type FloorId} from './floors'

const cream='#fff0ce',wood='#99512d',ink='#422e2a',brass='#da9543',iron='#362c34'
function blossoms(p:Painter,x:number,y:number,z:number,n:number){
  for(let i=0;i<n;i++){
    const u=x+(i-(n-1)/2)*.19
    p.leaf(i%2?'#778c2b':'#44652b',u,y,z,.38,.32,.4,0,i,.35)
    p.leaf(['#ef6353',cream,'#ffaf82','#fff7db'][i%4],u,y+.12+.06*Math.sin(i),z+.1,.17,.18,.18)
    if(i%5===0)for(let j=1;j<=4;j++)p.leaf('#8ba333',u+.04*(-1)**j,y-.095*j,z+.17,.12,.18,.1,0,0,j)
  }
}

function lantern(p:Painter,x:number,z:number,h:number){
  p.tube(iron,x,h/2,z,.096,h,.096)
  p.tube(iron,x,.42,z,.24,.84,.24)
  for(const [y,r] of [[.1,.38],[.82,.27],[h,.36],[h+.53,.53]])p.tube(iron,x,y,z,r,.09,r)
  p.part('cone','!#ffe299',x,h+.26,z,.43,.52,.43,Math.PI)
  for(const dx of [-1,1])p.rod(iron,[x+.12*dx,h,z+.1],[x+.22*dx,h+.52,z+.1],.032)
  p.part('cone',iron,x,h+.69,z,.66,.29,.66)
  p.leaf(brass,x,h+.88,z,.125,.16,.125)
}

// Use local CC0 Poly Haven floor PBR textures (pavement_05, stone_tiles_02, cobblestone_floor_001).
function paving(p:Painter,x:number,y:number,z:number,w:number,d:number,id:FloorId='pavement_05',tint='#f6ede4'){
  const mat=createFloorMaterial(id,w,d,{tint,normalStrength:id==='cobblestone_floor_001'?.92:id==='stone_tiles_02'?.68:.85})
  const slab=new Mesh(new PlaneGeometry(w,d),mat)
  slab.rotation.x=-Math.PI/2
  slab.position.set(x,y,z)
  slab.receiveShadow=true
  p.group.add(slab)
}

function shelter(p:Painter,low:boolean){
  p.sign('Pet Shelter','#fff3c7',-28,4.01,-.735,3.26,.63)
  // Sleeping tabby on the upper step
  const fur='#dd762e'
  p.ball(fur,-27.28,.54,-.67,.67,.39,.4)
  p.ball(fur,-27.55,.57,-.53,.4,.34,.37)
  for(const s of [-1,1]){
    p.part('cone',fur,-27.55+s*.122,.73,-.52,.14,.17,.12,0,0,-s*.25)
    p.ball(cream,-27.55+s*.05,.52,-.365,.108,.082,.06)
    p.box(ink,-27.55+s*.083,.6,-.355,.067,.016,.024,0,0,.14*s)
    p.ball(cream,-27.51+s*.11,.409,-.4,.148,.094,.14)
  }
  for(let i=0;i<3;i++)p.ball('#ac4928',-27.32+i*.123,.678,-.6,.052,.12,.2)
  p.ball(fur,-27.14,.442,-.47,.48,.116,.12)
  p.box(wood,-30.9,.73,.4,1.27,1.4,.14,-.16)
  p.box(ink,-30.9,.73,.49,1.14,1.28,.06,-.16)
  p.ball(cream,-30.9,.64,.59,.42,.3,.06)
  for(const i of [-3,-1,1,3])p.ball(cream,-30.9+i*.104,1-Math.abs(i)*.046,.56,.126,.148,.06)
  for(const s of [-1,1]){
    p.rod(wood,[-30.9+s*.54,0,-.15],[-30.9+s*.54,1.38,.32],.095)
    lantern(p,-28+s*6.9,3.7,3.48)
    for(let i=0;i<4;i++){
      const z=1+i*5,x=-28+s*(9+i*.64)
      p.crowns.push([i+s===2?'sakura':'oak',x,4.92,z,2.35,1.54])
      p.tube('#c8916e',x,.18,z,3.91,.36,3.91)
      p.tube('#728030',x,.39,z,3.6,.23,3.6)
      p.tube('#76503a',x,2,z,.4,3.45,.42)
      for(const t of [-1,1])p.rod('#76503a',[x,1.69,z],[x+t*1.28,3.87,z],.235)
      if(low)for(let j=0;j<7;j++){
        const a=j*2.39996,t=j/35,r=1.85*Math.sqrt(t)
        const cherry=i+s===2
        const yOff=5.85-r*.88+.42*Math.sin(j*5)
        const c=cherry?(yOff>5.55?['#ffd2da','#ffb5c1','#ffa3b3'][j%3]:['#d6626c','#e8808b','#f59aa4'][j%3]):(yOff>5.55?['#b6c84a','#9bb53a','#c8d65a'][j%3]:['#4e6d21','#668728','#7c9c32'][j%3])
        p.ball(c,x+r*Math.sin(a),yOff,z+r*Math.cos(a),1.45+(j%3)*.30,1.22+(j%2)*.26,1.35,.22,a,.18)
      }
      if(!low)blossoms(p,x,.6,z+1.25,12)
    }
  }
  for(const z of [3.1,7.3]){
    const x=-23.35
    for(const s of [-1,1]){
      for(const t of [-1,1])p.box(iron,x+s*1.03,.29,z+t*.27,.09,.58,.09)
      p.box(iron,x+s*1.03,.8,z-.3,.092,.82,.091)
      p.box(iron,x+s*1.03,.77,z,.095,.081,.79)
    }
    for(let i=0;i<4;i++)p.box(wood,x,.56,z-.29+.19*i,2.43,.084,.163)
    for(let i=0;i<3;i++)p.box('#bb6736',x,.8+i*.17,z-.31,2.42,.143,.087)
  }
}

function facade(p:Painter,v:Venue,low:boolean){
  const {width:w,name,accent:a,levels}=v
  if(!w)return
  const apartment=levels===10&&w===22
  const civic=['University','Library','City Hall','Science Museum'].includes(name)
  const stage=v.district[0]==='d03_entertainment'
  const chalet=v.district[0]==='d10_adventure'
  const office=v.district[0]==='d07_business'
  // Glazed double doors, transom and brass pulls.
  p.box(ink,0,1.46,.22,2.07,2.84,.21)
  for(const s of [-1,1]){
    p.box(a,s*.46,1.45,.36,.89,2.62,.09)
    p.box(wood,s*.46,.54,.424,.67,.57,.07)
    p.box(office?'#749094':'#ffd68f',s*.46,1.76,.42,.69,1.54,.05)
    for(const h of [1.5,2.08])p.box(wood,s*.46,h,.46,.72,.04,.041)
    p.tube(brass,s*.146,1.34,.51,.056,.52,.056)
    p.box(cream,s*1.06,1.52,.35,.14,2.93,.31)
  }
  if(civic){
    for(const s of [-1,1]){
      for(const x of [2.47,3.29]){
        p.tube(cream,s*x,1.66,1.38,.38,3.33,.38)
        for(const h of [.32,3.05])p.tube('#e1b985',s*x,h,1.38,.58,.32,.58)
      }
      p.box(cream,s*1.9,4.52,.67,4.16,.24,1.93,0,0,-s*.35)
    }
    for(let j=0;j<11;j++)p.box('#d7aa74',0,3.91+j*.112,.69,7.1-j*.63,.12,1.6)
  }
  if(stage){
    p.box(ink,0,3.02,1.41,9.7,.44,2.81)
    p.box(a,0,3.65,2.61,9.4,1.21,.33)
    p.sign(name,cream,0,3.66,2.79,6.83,.87)
    for(const h of [3.09,4.21])for(let k=-14;k<=14;k++)p.leaf('!#ffdf83',k*.31,h,2.84,.14,.14,.14)
  }
  if(chalet){
    for(const s of [-1,1]){
      p.box('#fffbef',s*2.56,7.52,-3.81,5.93,.39,9.62,0,0,-s*.42)
      for(let k=0;k<10;k++)p.part('cone','#d6edfa',s*(.3+k*.53),8.25-k*.235,1,.11,.22+k%3*.21,.11,Math.PI)
      for(const k of [-1,1])p.box(k===1?a:wood,s*(2.54+k*.17),1.2,1.05,.19,2.35,.09,0,0,.13*k)
    }
  }
  if(!apartment&&!stage){
    const length=Math.min(w*.75,Math.max(3.6,name.length*.36))
    p.box(brass,0,3.58,.88,length+.15,.84,.27)
    p.box(a,0,3.58,1.01,length,.73,.11)
    p.sign(name,cream,0,3.59,1.075,length-.22,.62)
    for(const s of [-1,1])p.box(wood,s*(length*.42),3.62,.46,.094,.88,.12)
  }
  const n=Math.floor(w/2.7)
  for(let i=0;i<n;i++){
    const x=w*((i+.5)/n-.5)
    if(Math.abs(x)<1.8)continue
    if(office||civic){
      p.box(office?iron:cream,x,3.11,.31,2.33,.21,.72)
      p.box(a,x,3.23,.32,2.03,.06,.58)
    }else for(let j=-3;j<=3;j++){
      const shade=j%2?a:cream
      p.box(shade,x+j*.32,3.18,.56,.32,.09,1.12,.29)
      p.leaf(shade,x+j*.32,2.96,1.08,.376,.318,.17)
    }
    p.box(wood,x,1.18,.32,1.96,.52,.31)
    p.box(brass,x,1.29,.32,2.02,.56,.045)
    blossoms(p,x,1.42,.44,low?5:9)
    if(low)continue
    for(let j=1;j<levels;j++){
      const h=1.15+(v.name==='Meridian'||v.name==='Sunbeam Tower'?3.6:3.25)*j
      if((i+j)%3===1){
        p.box(cream,x,h,.21,1.85,.48,.13)
        if(j<4)blossoms(p,x,h+.17,.32,7)
      }else if(apartment||j<3){
        p.box(cream,x,h,.54,2.28,1.21,.16)
        for(const y of [.21,.92])p.box(iron,x,h+y,1.1,2.21,.053,.062)
        for(let k=-5;k<=5;k++)p.box(iron,x+.21*k,h+.52,1.1,.035,.82,.035)
        for(const s of [-1,1])p.box(iron,x+1.06*s,h+.92,.58,.058,.058,1.12)
        if(j%2)p.box(a,x,h+.64,1.12,1.54,.51,.07)
      }
    }
  }
  for(const s of [-1,1]){
    const x=s*(w/2-.41)
    p.box(cream,x,1.8,.14,.37,3.6,.42)
    p.box(cream,x,.39,.2,.68,.65,.78)
    p.box(cream,x,3.36,.2,.65,.61,.25)
    lantern(p,x,1.51,2.64)
    p.tube('#ad5335',s*1.76,.33,1,.74,.66,.74)
    p.leaf('#648432',s*1.76,.95,1,.86,1.03,.89)
  }
}

function promenade(p:Painter,id:string,low:boolean){
  for(const s of [-1,1]){
    if(id==='d03_entertainment'||id==='d07_business'||id==='d06_educational'){
      const boulevard=id==='d07_business'
      const x=s*(boulevard?10:6.4)
      for(const z of [-11,0,11]){
        p.box('#cf9464',x,.34,z,2.85,.65,6.3)
        p.box(cream,x,.65,z,3.06,.18,6.49)
        p.box('#698537',x,.88,z,2.63,.46,5.97)
        p.crowns.push([boulevard?'oak':'sakura',x,4.28,z,2.59,2.05])
        p.tube('#76503a',x,2.12,z,.38,3.21,.38)
        if(low)for(let j=0;j<4;j++){
          const a=j*2.4
          p.ball(boulevard?['#468454','#7e9c45','#7bad5b'][j%3]:['#d86f7a','#f39d97','#ffb6a7'][j%3],
            x+1.23*Math.sin(a),4.21+.74*Math.cos(j*4),z+1.18*Math.cos(a),2.5,2.54,2.58)
        }
        for(const t of [-1,1])blossoms(p,x,1.18,z+t*2.44,11)
        lantern(p,x-s*1.99,z+2.21,3.45)
      }
    }
    if(id==='d04_nature'){
      for(let i=-12;i<=12;i++){
        if(s===1&&Math.abs(i)>=7)p.box('#bf7e49',i,1.015,18,.958,.045,3.14)
        if(Math.abs(i)>=7){
          p.box(wood,i,1.76,18+s*1.43,1,.09,.1)
          if(i%2===0)p.tube(wood,i,1.41,18+s*1.43,.13,.91,.13)
        }
      }
    }
    if(id==='d05_coastal'){
      for(let j=0;j<3;j++){
        const x=-12+s*5,z=-3-j*5
        p.tube(wood,x,2,z,.09,3.12,.09)
        p.part('cone',j%2?'#e4513d':'#158e89',x,3.48,z,4.22,1.02,4.22)
        p.tube(cream,x,3,z,4.25,.12,4.25)
        p.tube(wood,x,1.43,z,1.72,.11,1.72)
        for(const t of [-1,1]){
          p.tube(wood,x+1.29*t,.86,z,.17,.71,.17)
          p.tube('#e48251',x+1.29*t,1.16,z,.76,.135,.76)
          p.tube('#ffbe4b',x+t*.51,1.66,z,.18,.34,.18)
        }
      }
      if(s===1)for(let i=0;i<31;i++)p.box(i%3?wood:'#b67343',-12,.52,-i*.55,3.21,.08,.529)
    }
    if(id==='d08_creative'){
      p.box(iron,s*7,2.84,15,1.77,3.29,1.28)
      for(const h of [2.11,3.56]){
        p.tube('#181323',s*7,h,15.68,1.27,.17,1.27,Math.PI/2)
        p.tube(brass,s*7,h,15.79,.43,.13,.43,Math.PI/2)
      }
      if(s===1)for(let j=0;j<5;j++)p.box('#cf8651',0,.11+j*.235,21.23-j*.49,6,.23,.5)
      for(let j=0;j<4;j++){
        p.tube(iron,s*(1.5+j),1.92,16,.089,1.39,.089)
        p.box('#8c4533',s*(1.5+j),2.71,16,.94,.62,.19,.31)
      }
    }
    if(id==='d09_romantic'){
      for(let i=0;i<6;i++){
        const z=i*6+6
        p.box(cream,s*3.74,1.61,z+2, .13,.1,6)
        for(let j=0;j<10;j++)p.tube(cream,s*3.74,1.28,z+j*.6-.87,.082,.75,.082)
        blossoms(p,s*3.3,1.62,z,6)
      }
      for(let j=0;j<12;j++){
        const a=j*Math.PI/24
        p.ball(j%2?'#fa9992':cream,s*3.54*Math.cos(a),4.45+3.54*Math.sin(a),2,.74,.71,.68)
      }
      p.tube(cream,s*3.54,2.63,2,.35,3.73,.35)
    }
  }
}

export function frontages(p:Painter,id:string,low:boolean){
  promenade(p,id,low)
  if(id==='d11_community')shelter(p,low)
  if(['d03_entertainment','d06_educational','d07_business','d08_creative','d11_community'].includes(id)){
    const f=floorForDistrict(id)
    paving(p,0,.023,0,99,99,f.id,f.tint)
  }
  if(id==='d05_coastal')paving(p,-12,.51,-7.5,24,18,'stone_tiles_02','#f7eee2')
  if(id==='d09_romantic')paving(p,0,.92,24,8,42,'stone_tiles_02','#f8efe6')
  if(id==='d12_fantasy'){
    for(let i=1;i<33;i++)p.tube('#8ba858',0,(3.76-i*.118)/2,0,41+i*.78,3.76-i*.118,41+i*.78)
    paving(p,0,3.82,11,5,13,'stone_tiles_02','#f4ecfa')
    for(const s of [-1,1]){
      for(const z of [-8,4]){
        const x=8*s
        p.tube('#e7c7a3',x,10,z,3.8,13,3.8)
        for(const h of [4.5,9,14,16.3])p.tube(cream,x,h,z,4.22,.36,4.22)
        for(let i=0;i<12;i++){
          const t=i*Math.PI/6
          p.box(cream,x+1.85*Math.sin(t),16.86,z+1.85*Math.cos(t),.58,.82,.45,0,t)
        }
        p.part('cone','#695494',x,19,z,4.18,5.42,4.18)
        p.tube(brass,x,22.3,z,.12,2.5,.12)
        p.box('#cd5673',x+.8,22.8,z,1.54,.8,.1)
        for(const h of [7,11,15]){
          p.box('#60486e',x,h,z+1.88,.76,1.8,.12)
          p.box('!#ffd690',x,h,z+1.98,.51,1.51,.09)
          p.box(brass,x,h,z+2.04,.056,1.6,.08)
        }
      }
      for(let j=0;j<6;j++){
        p.box('#986290',s*3.18,4.1,7+j*1.87,1,.64,1.82)
        blossoms(p,s*3.18,4.51,7+j*1.87,5)
      }
    }
    for(const s of [-1,1])for(let j=0;j<6;j++)lantern(p,s*(32+5*j),15,3)
  }
  for(const v of venues){
    if(v.district[0]!==id||!v.width)continue
    // Rose Bakery and Folio & Tea are replaced by full-detail 3-tier hero models (PlazaNeighbors / UltraPlazaNeighbors).
    if(id==='d01_central'&&(v.name==='Bakery'||v.name==='Bookstore Café'))continue
    const local=new Painter(low?undefined:streetFinish)
    facade(local,v,low)
    if(!low)shopDetails(local,v)
    const base=id==='d05_coastal'?.5:id==='d12_fantasy'?3.8:0
    const transform=new Matrix4().makeRotationY(v.yaw).setPosition(v.x,base,v.z)
    for(const s of [-1,1]){
      const x=s*1.76,c=Math.cos(v.yaw),sin=Math.sin(v.yaw)
      p.crowns.push(['oak',v.x+c*x+sin,base+1,v.z-sin*x+c,.42,.46])
    }
    for(const [key,list] of local.parts){
      if(!p.parts.has(key))p.parts.set(key,[])
      for(const part of list){
        part.matrix.premultiply(transform)
        p.parts.get(key)!.push(part)
      }
    }
    local.group.applyMatrix4(transform)
    p.group.add(local.group)
  }
}
