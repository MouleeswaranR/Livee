import {CanopyLayer,finishStreetParts,streetFinish} from './PetShelterRealism'
import {useEffect,useMemo} from 'react'
import {InstancedMesh,Mesh,MeshStandardMaterial,PlaneGeometry} from 'three'
import {districts} from '../shared/streets'
import {streetTrees,terraces} from '../shared/scenery'
import {sites} from '../shared/sites'
import {Painter} from './geometry'
import {createFloorMaterial,disposeFloorMaterial,floorForDistrict} from './floors'
import {createBermudaTurfMaterial} from './GrassField'

const trim='#ffe2b4', wood='#824431', clay='#b74929',roof='#484351'
const walls=['#efa876','#96b4a5','#dc886f','#eabe83','#b59aa7','#efd0a2']
function house(p:Painter,x:number,z:number,front:number,i:number,mini:boolean){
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
  if(mini)return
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
        if(floor===1){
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

export function blockModel(i:number,mini=false,detailed=false){
  const p=new Painter(detailed?streetFinish:undefined)
  for(const item of terraces)if(item.district===i)
    house(p,item.x,item.z,item.front,Math.abs(item.x/10|0)+i+(item.front===1?1:0),mini)
  for(const {district,x,z,pine} of streetTrees)if(district===i){
    const h=5+Math.abs(x+z)%4
    if(!mini)p.crowns.push([pine?'pine':(x+z)%4?'oak':'sakura',x,pine?h*.68:h-1,z,pine?2.7:2.65,pine?h*.52:2.36])
    p.tube('#76503a',x,1.68,z,.59,3.36,.59)
    if(pine){
      for(let j=0;j<3;j++)p.part('cone',['#22564c','#32705c','#538050'][j],x,h*(.44+.24*j),z,4.8-.81*j,h*.57,4.8-.81*j)
    }else for(let j=0;j<4;j++)p.leaf((x+z)%4?['#54782b','#709539','#8fa841','#739734'][j]:['#d56776','#e98778','#ffaf9f','#ee9682'][j],x+Math.sin(j*2),h-j*.67,z+Math.cos(j*2),3.94,3.52,3.94,.3,j)
  }
  if(mini){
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

// A single joined street grid. The water and pier stay below the promenade.
export function streetsModel(mini=false){
  const p=new Painter()
  for(const [i,[,x,z]] of districts.entries()){
    const id=districts[i][0]
    p.box(i===8?'#4c9fa7':i===3||i===11?'#919e50':i===9?'#fff4df':'#dab18c',x,-.22,z,112,.45,112)
    // Apply appropriate Poly Haven floor PBR slab for walkable street pads, or Bermuda turf on grass parks.
    if(i!==8&&i!==3&&i!==9&&i!==11){
      const f=floorForDistrict(id)
      const slab=new Mesh(new PlaneGeometry(112,112),createFloorMaterial(f.id,112,112,{tint:f.tint,normalStrength:mini?.45:.8}))
      slab.rotation.x=-Math.PI/2
      slab.position.set(x,.008,z)
      slab.receiveShadow=true
      p.group.add(slab)
    }else if(i===3||i===11){
      const turf=new Mesh(new PlaneGeometry(112,112),createBermudaTurfMaterial(112,112,i===11?'#e9f6d4':'#f2fae2'))
      turf.rotation.x=-Math.PI/2
      turf.position.set(x,.008,z)
      turf.receiveShadow=true
      p.group.add(turf)
    }
    if(i===8){
      const island=new Mesh(new PlaneGeometry(46,46),createFloorMaterial('stone_tiles_02',46,46,{tint:'#f7eee2',normalStrength:mini?.4:.7}))
      island.rotation.x=-Math.PI/2
      island.position.set(x,.91,z-12)
      island.receiveShadow=true
      p.group.add(island)
      p.box('#e9bc90',x,.45,z+47,8,.9,6)
      for(const s of [-1,1]){
        p.box('#d6a678',x+50*s,.04,z,2,.08,100)
        p.box('#d6a678',x,.04,z+50*s,100,.08,2)
      }
    }
    // Residential uses the same textured pavement to the curb.
    if(i===4)p.box('#308c9b',x,.028,z+33.8,100,.04,32.6)
    if(i===11)p.box('#607e48',x-36,.013,z,32,.022,86)
    // Parallel sidewalks and marked crosswalks connect all four edges.
    for(const side of [-1,1]){
      for(const across of [true,false]){
        const strip=(pos:number,out:number,length:number,w:number,y:number,color:string)=>{
          p.box(color,x+(across?pos:out*side),y,z+(across?out*side:pos),across?length:w,.013,across?w:length)
        }
        strip(0,54,112,4,across?.055:.056,'#716575')
        strip(0,51,104,2,across?.061:.063,'#edc49f')
        strip(0,52,104,.22,across?.076:.077,trim)
        for(let k=-5;k<=5;k++){
          strip(9*k,55.82,4,.13,.084,'#f5d9a7')
          if(k%2)strip(0,54+k*.34,5,.31,across?.083:.085,trim)
        }
      }
    }
    if(mini){
      const blocks=blockModel(i,true)
      blocks.position.set(x,0,z)
      p.group.add(blocks)
    }
  }
  // A visible tree line bounds the town instead of a flat, empty green horizon.
  for(let i=-1;i<=1;i+=2)for(let j=0;j<90;j++){
    const h=6+j*11%7
    for(const [x,z] of [[-173+j*5,i*(172+j%4)],[56+i*(228+j%4),-172+j*4]]){
      p.part('cone',j%2?'#38664e':'#5d8343',x,h*.46,z,9,h,9)
      p.part('cone','#638a53',x,h*.89,z,7,h*.74,7)
    }
  }
  return p.finish()
}

export function CityBlocks({index,detailed=false}:{index?:number;detailed?:boolean}){
  const model=useMemo(()=>index===undefined?streetsModel():blockModel(index,false,detailed),[index,detailed])
  useEffect(()=>()=>model.traverse(o=>{
    if(o instanceof InstancedMesh)o.dispose()
    if(o instanceof Mesh){
      if(!(o instanceof InstancedMesh))o.geometry.dispose()
      if(o.material instanceof MeshStandardMaterial&&!o.material.userData.citySurface)disposeFloorMaterial(o.material)
      else o.material.dispose()
    }
  }),[model])
  return <><primitive object={model}/>{detailed&&<CanopyLayer crowns={model.userData.crowns}/>}</>
}
