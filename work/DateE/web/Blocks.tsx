import {CanopyLayer,finishStreetParts,streetFinish} from './PetShelterRealism'
import type {ChunkLod} from '../shared/cityStreaming'
import {useEffect,useMemo} from 'react'
import {InstancedMesh,Mesh,MeshStandardMaterial} from 'three'
import {boards,docks,patio,ramps} from '../shared/fixtures'
import {hubs} from '../shared/corridors'
import {floorAt} from '../shared/streets'
import {districts} from '../shared/streets'
import {streetTrees,terraces} from '../shared/scenery'
import {sites} from '../shared/sites'
import {Painter} from './geometry'
import {disposeFloorMaterial} from './floors'
import {buildOrganicCity3D,disposeOrganicCity3D} from './organicCity3D'

const trim='#ffe2b4', wood='#824431', clay='#b74929',roof='#484351'
const walls=['#efa876','#96b4a5','#dc886f','#eabe83','#b59aa7','#efd0a2']
function house(p:Painter,x:number,z:number,front:number,i:number,mini:boolean,detailLod:ChunkLod=mini?2:0){
  const h=7.2+(i%3)*2.97
  const top=i%4?clay:roof
  p.box(walls[i%walls.length],x,h/2,z,9.72,h,8.4)
  for(const s of [-1,1]){
    p.box(top,x,h+.81,z+2.22*s,9.9,.26,4.89,s*.366)
    p.box(wood,x,h-.08,z+4.39*s,9.87,.31,.31)
  }
  p.box(top,x,h+1.73,z,9.95,.31,.42)
  p.box(wood,x-3,h+1.5,z-.81,.87,2.61,.72)
  p.box(trim,x-3,h+2.85,z-.81,1.02,.26,.88)
  if(mini||detailLod===2)return
  for(const side of [front,-front]){
    const at=(v:number)=>z+side*v
    p.box(trim,x,.36,at(4.24),9.72,.7,.21)
    p.box(wood,x,1.51,at(4.31),1.82,3.02,.22)
    p.box(i%2?'#17534c':'#6b3143',x,1.4,at(4.45),1.5,2.8,.12)
    p.box('#f4bd73',x,1.89,at(4.53),1.12,1.27,.08)
    p.box(wood,x,1.89,at(4.6),.08,1.3,.08)
    p.box('#fab546',x+.54,1.16,at(4.61),.1,.36,.1)
    for(let j=-4;j<=4;j++)p.box(j%2?trim:top,x+j*.29,3.06,at(4.76),.29,.115,1.32,.19*side)
    for(let floor=0;floor<2+i%3;floor++){
      const y=1.91+floor*2.98
      for(const dx of [-3.08,0,3.08]){
        if(!dx&&!floor)continue
        p.box(trim,x+dx,y,at(4.24),1.88,2.26,.24)
        p.box(wood,x+dx,y,at(4.4),1.64,2.07,.11)
        p.box((floor+i+dx)%3>1?'#ffcb7c':'#53716f',x+dx,y,at(4.48),1.41,1.82,.08)
        p.box(trim,x+dx,y,at(4.55),.081,1.95,.07)
        p.box(trim,x+dx,y+.19,at(4.55),1.49,.08,.07)
        p.box(trim,x+dx,y-1.08,at(4.49),2.08,.16,.61)
        if(floor===1&&detailLod===0){
          p.box(wood,x+dx,y-.92,at(4.73),1.78,.34,.36)
          for(let k=-2;k<=2;k++){
            p.leaf('#5e842e',x+dx+k*.34,y-.65,at(4.76),.54,.48,.49)
            p.leaf(k%2?trim:'#f57566',x+dx+k*.34,y-.5,at(4.84),.28,.28,.28)
          }
        }
      }
    }
  }
}

export function blockModel(i:number,mini=false,detailed=false,landmarks=mini,arcade=false,lod?:ChunkLod){
  const detailLod:ChunkLod=lod??(mini?2:detailed?0:1)
  const p=new Painter(detailed?streetFinish:undefined)
  for(const item of terraces)if(item.district===i&&!(arcade&&i===0&&item.z===-42&&item.x>0))
    house(p,item.x,item.z,item.front,Math.abs(item.x/10|0)+i+(item.front===1?1:0),detailLod===2,detailLod)
  for(const {district,x,z,pine} of streetTrees)if(district===i){
    const h=5+Math.abs(x+z)%4
    if(detailLod<2)p.crowns.push([pine?'pine':(x+z)%4?'oak':'sakura',x,pine?h*.68:h-1,z,pine?2.7:2.65,pine?h*.52:2.36])
    p.tube('#76503a',x,1.68,z,.59,3.36,.59)
    // Detailed street trees render 100% moving foliage via CanopyLayer (no static blob underneath).
    // Mid/Far/Low fallback trees use smooth rounded sphere clusters instead of sharp dodecahedron rocks.
    if(!detailed){
      if(pine){
        for(let j=0;j<3;j++)p.part('cone',['#22564c','#32705c','#538050'][j],x,h*(.44+.24*j),z,4.8-.81*j,h*.57,4.8-.81*j)
      }else for(let j=0;j<4;j++)p.ball((x+z)%4?['#54782b','#709539','#8fa841','#739734'][j]:['#d56776','#e98778','#ffaf9f','#ee9682'][j],x+Math.sin(j*2)*.95,h-j*.62,z+Math.cos(j*2)*.95,3.5,3.0,3.5,.18,j)
    }
  }
  if(!mini){
    for(const ramp of ramps)if(ramp.i===i){
      const {x,z,end,width,startY,endY}=ramp
      const slope=Math.atan2(startY-endY,end-z)
      const length=Math.hypot(end-z,endY-startY)
      p.box('#c48a5e',x,(startY+endY)/2-.045,(z+end)/2,width,.09,length,slope)
      for(const s of [-1,1])p.box('#f4cc93',x+s*(width/2-.1),(startY+endY)/2,(z+end)/2,.12,.018,length,slope)
    }
    const [x,z]=boards[i],y=floorAt(districts[i][0],x,z)
    for(const s of [-1,1])p.tube('#433834',x+s*1.25,y+1.18,z,.11,2.36,.11)
    p.box('#b28551',x,y+2,z,3,.78,.19)
    p.box('#205053',x,y+2,z+.1,2.9,.69,.06)
    p.sign(hubs[i][1],'#fff4cb',x,y+2,z+.14,2.66,.45)
    if(docks.some(d=>d.i===i)){
      for(const dx of [-1,0,1]){
        for(const dz of [.55,1.55])p.tube('#254947',x+dx,y+.46,z+dz,.076,.92,.076)
        p.box('#df9f54',x+dx,y+.92,z+1.05,.095,.1,1.1)
      }
      p.sign('CYCLE DOCK','#fff9d6',x,y+1.51,z+.15,1.76,.22)
    }
    if(i===0&&!detailed)for(const [px,pz] of patio){
      p.tube(wood,px,.8,pz,.8,.065,.8)
      p.tube('#263834',px,.4,pz,.1,.8,.1)
      for(const s of [-1,1]){
        p.box('#af7042',px,.45,pz+s*.64,.46,.06,.4)
        for(const a of [-1,1]){
          p.box('#243532',px+a*.18,.24,pz+s*.47,.04,.47,.04)
          p.box('#243532',px+a*.18,.48,pz+s*.81,.04,.92,.04)
        }
        for(const h of [.69,.84])p.box('#af7042',px,h,pz+s*.82,.45,.11,.05)
      }
    }
    if(i===6){
      p.box('#a45c40',8,7,6,2,14,2)
      for(const h of [1,12,14])p.box(trim,8,h,6,2.5,.32,2.5)
      p.part('cone','#23505b',8,15.7,6,3,3,3)
      p.sign('STATION',trim,8,10,7.03,1.86,.4)
      p.ball('!#ffdd98',8,13,7,.94,.94,.14)
    }
  }
  if(landmarks){
    for(const [name,x,z,width,angle=0,floors=1] of sites[i]){
      const w=width??8
      if(!width&&!['Pet Shelter','Bloom Café','Lighthouse','Planetarium'].includes(name))continue
      const h=name==='Pet Shelter'?5.5:floors*3.36
      const u=x-Math.sin(angle)*4,v=z-Math.cos(angle)*4
      p.box(walls[i%6],u,h/2,v,w,h,8,0,angle)
      p.box(i%2?clay:roof,u,h+.26,v,w+.35,.55,8.4,0,angle)
    }
    // At map scale, illustrate the walks and landmarks instead of showing
    // every viewpoint as another building.
    const trail=(x:number,z:number,w:number,d:number,angle=0)=>{
      p.box('#f1cca1',x,.115,z,w,.086,d,0,angle)
    }
    const grove=(x:number,z:number,n:number,spread:number)=>{
      for(let j=0;j<n;j++){
        const u=x+Math.sin(j*2.4)*spread*Math.sqrt(j/n)
        const v=z+Math.cos(j*2.4)*spread*Math.sqrt(j/n)
        if(Math.abs(u)>48||Math.abs(v)>48)continue
        p.part('cone',['#27594d','#457238','#87a646'][j%3],u,4,v,5+j%4,8+j%6,5+j%4)
      }
    }
    if(i!==8){
      trail(0,0,101,4.1)
      trail(0,0,4.1,101)
      for(const side of [-1,1]){
        trail(0,side*34,78,2.3)
        trail(side*38,0,2.3,70)
        for(let j=-3;j<=3;j++)for(const t of [-1,1]){
          const x=j*9+3,z=side*34+t*3.2
          p.leaf(j%3?'#7e963c':'#d68680',x,3,z,4.1,6.4,4.1,0,x)
        }
      }
    }
    if(i===3){
      p.tube('#4396a3',0,.22,4,36,.28,36)
      p.box(wood,0,.5,18,32,.4,3.2)
      grove(-24,25,42,18);grove(29,-19,65,23);grove(-27,-29,30,13)
      for(let j=-3;j<=3;j++)p.part('cone','#71635c',j*4,5,-24,10,14-Math.abs(j),8)
    }
    if(i===9){
      for(let j=-4;j<=4;j++){
        const h=24+Math.cos(j*4)*8
        p.part('cone','#86939c',j*10,h/2,-30,24,h,30)
        p.part('cone','#fffaf3',j*10,h*.84,-30,14,h*.44,17)
      }
      grove(-33,25,28,13);grove(32,25,28,13)
    }
    if(i===11){
      grove(-30,-6,85,22)
      for(const s of [-1,1]){
        grove(s*25,28,24,13)
        p.tube(trim,s*8,10,4,5,18,5)
        p.part('cone','#805485',s*8,22,4,6,8,6)
      }
      p.tube('#a6bbc8',36,7,0,15,14,15)
      p.box('#3c6287',36,9,0,40,1,5)
    }
    if(i===4){
      p.box(wood,-12,.52,23,7,.9,48)
      for(let j=-4;j<5;j++){
        p.tube(j%2?'#e45836':'#1b9794',3+j*6,3,9,4.8,.3,4.8)
        p.leaf('#6f8d40',j*10,4,-29,6,5,6)
      }
    }
    if(i===8){
      p.box(trim,0,1.2,27,8,.64,46)
      p.ball('#ec9c9b',0,5,-14,18,12,18)
      for(const s of [-1,1])for(let j=-3;j<=4;j++)p.leaf('#ee969b',s*7,4,j*7,6,7,6)
    }
    if(i===2){
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8
        p.box(j%2?'#c74f43':'#e99532',18*Math.sin(a),16,18*Math.cos(a)-9,7.4,1.9,1.9,0,a)
      }
      p.tube('#e85a44',-28,5,12,18,6,18)
    }
    if(i===0||i===5){
      p.tube(trim,i===0?-5.8:0,.71,i===0?-1:6,9,1.3,9)
      p.tube('#5caab6',i===0?-5.8:0,1.4,i===0?-1:6,7,.2,7)
    }
    if(i===10)for(let j=0;j<4;j++)p.tube(j%2?'#df9d77':trim,0,.3+j*.32,18,38-j*5,.5,38-j*5)
    if(i===8)p.tube('#789549',0,.59,-12,47,1.18,47)
  }
  return finishStreetParts(p.finish())
}

// Replace the legacy 4×3 square street grid with the organic polygon landmass,
// S-curving Sunbeam River, 3 arched bridges, radial avenues, headland & island.
export function streetsModel(mini=false,exclude?:number){
  // Never raise walkable scenes (those passing `exclude`) to the elevated map-overview scale.
  return buildOrganicCity3D(mini && exclude === undefined)
}

export function CityBlocks({index,detailed=false,light=1,mini=false,preview=false,exclude,arcade=false,lod}:{arcade?:boolean;exclude?:number;preview?:boolean;index?:number;detailed?:boolean;light?:number;mini?:boolean;lod?:ChunkLod}){
  const model=useMemo(()=>index===undefined?streetsModel(mini,exclude):blockModel(index,mini,detailed,preview,arcade,lod),[index,mini,detailed,preview,exclude,arcade,lod])
  useEffect(()=>()=>{
    if(index===undefined){disposeOrganicCity3D(model);return}
    model.traverse(o=>{
      if(o instanceof InstancedMesh)o.dispose()
      if(o instanceof Mesh){
        if(!(o instanceof InstancedMesh)){
          o.geometry.dispose()
          if(!(o.material instanceof MeshStandardMaterial))o.material.map?.dispose()
        }
        if(o.material instanceof MeshStandardMaterial&&!o.material.userData.citySurface)disposeFloorMaterial(o.material)
        else o.material.dispose()
      }
    })
  },[model,index])
  return <><primitive object={model}/>{detailed&&<CanopyLayer crowns={model.userData.crowns} light={light}/>}</>
}
