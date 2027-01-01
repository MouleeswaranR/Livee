import {CanopyLayer,WarmEntrances,streetFinish,finishStreetParts} from './PetShelterRealism'
import {Suspense,useEffect,useMemo,useRef} from 'react'
import {useFrame,useLoader} from '@react-three/fiber'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Group,InstancedMesh,Mesh,MeshStandardMaterial,PlaneGeometry} from 'three'
import {frontages} from './frontages'
import {Painter} from './geometry'
import {ModelFallback} from './BlenderPlaza'
import {useVisit} from './session'
import {buildings} from '../shared/city'
import {createFloorMaterial,disposeFloorMaterial} from './floors'
import {BermudaGrassTufts} from './GrassField'
import {districts} from '../shared/streets'
import {isBlockedByOrganicInfra} from '../shared/organicCity'

function landscape(id:string,low:boolean){
  const p=new Painter(low?undefined:streetFinish), cream='#ffe6ba',ink='#37434a',wood='#a76044',teal='#24696a'
  frontages(p,id,low)
  function tree(x:number,z:number,i:number,y=0){
    const h=3.6+(i*7%5)*.54
    p.crowns.push([i%5===1?'sakura':i%5===4?'autumn':'oak',x,y+h-.42,z,2.16,h*.38])
    p.tube('#76503a',x,y+h*.38,z,.38,h*.76,.38)
    // In Full/Ultra, render 100% moving foliage via CanopyLayer with no static dodecahedron blob underneath.
    // In Low graphics, use smooth rounded sphere clusters instead of sharp faceted rocks.
    if(low)for(let j=-1;j<=1;j++)p.ball(['#63996c','#ffadad','#a7be71','#539389','#e89977'][(i+Math.abs(j))%5],
      x+j*.95,y+h-Math.abs(j)*.7,z+j*.48,2.8,h*.68,2.8,0,j,0)
  }
  function lantern(x:number,z:number,y=0){
    p.tube(ink,x,y+1.8,z,.12,3.6,.12)
    p.tube(ink,x,y+.36,z,.35,.72,.35)
    p.ball('!#ffe596',x,y+3.6,z,.57,.73,.57)
    p.part('cone',ink,x,y+4,z,.72,.26,.72)
  }
  function stall(x:number,z:number,i:number){
    const c=['#cd5262','#427e85','#f0ab55'][i%3]
    p.box(wood,x,.54,z,3.6,1.08,1.8)
    p.box(cream,x,1.1,z,3.8,.12,2)
    for(const s of [-1,1])p.box(wood,x+s*1.68,1.59,z,.14,3.18,.16)
    for(let k=-4;k<=4;k++){
      p.box(k%2?cream:c,x+k*.46,3.11,z,.46,.2,2.8,.15)
      p.box(k%2?cream:c,x+k*.46,2.77,z+1.34,.46,.37,.12)
      p.leaf(k%2?'#ffb144':'#ea6951',x+k*.35,1.34,z,.42,.41,.42)
    }
  }
  function lights(x:number,z:number,n:number){
    for(let i=0;i<=n;i++){
      const y=6.3-1.6*Math.sin(Math.PI*i/n)
      if(i===0||i===n)p.tube(ink,x+i*1.25,3.2,z,.16,6.4,.16)
      if(i)p.rod(ink,[x+(i-1)*1.25,6.3-1.6*Math.sin(Math.PI*(i-1)/n),z],[x+i*1.25,y,z],.055)
      p.ball(i%3?'!#fff0ae':'!#ff9279',x+i*1.25,y-.2,z,.34,.43,.34)
    }
  }
  if(['d03_entertainment','d06_educational','d07_business','d08_creative','d11_community'].includes(id)){
    const d=districts.find(e=>e[0]===id)
    const ox=d?d[1]:0, oz=d?d[2]:0
    for(const s of [-1,1])for(let i=0;i<10;i++){
      const z=i*8-33
      if(isBlockedByOrganicInfra(ox+s*47,oz+z,2.4,true))continue
      tree(s*47,z,i)
      lantern(s*44,z)
      p.box(cream,s*47,.31,z,4,.62,6.5)
      p.box('#709658',s*47,.71,z,3.5,.53,6)
    }
  }
  switch(id){
    case 'd02_residential':
      for(const [x,b] of [[-26,buildings.terrace],[26,buildings.meadow]] as const){
        p.box(teal,x,3.99,-2.59,5.6,.72,.18)
        p.sign(b.name,cream,x,3.99,-2.48,5.35,.63)
        p.box(wood,x,3.61,-3.75,6,.18,2.5)
        for(const s of [-1,1])p.tube(cream,x+s*2.6,1.8,-2.7,.21,3.6,.21)
      }
      break
    case 'd03_entertainment':
      lights(-20,-3,32)
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        p.tube('#b58139',-28+6*Math.cos(a),2.4,12+6*Math.sin(a),.15,4,.15)
        p.leaf(i%2?teal:'#e45354',-28+6*Math.cos(a),1.74,12+6*Math.sin(a),1.8,1.15,1)
      }
      for(let i=0;i<5;i++)stall(-16+i*8,-38,i)
      break
    case 'd04_nature':
      for(let i=0;i<58;i++){
        const a=i*2.4,r=31+(i*13%27)
        if(Math.abs(r*Math.sin(a))>10||Math.cos(a)<0)tree(r*Math.sin(a),r*Math.cos(a),i)
      }
      for(const side of [-1,1]){
        p.box(wood,side*10,.8,18,6,.4,3.2)
        p.box(wood,side*14.5,.32,18,3.16,.34,3.2,0,0,-side*.322)
      }
      break
    case 'd05_coastal':
      for(let i=0;i<9;i++){
        const x=3+i*6
        p.tube(wood,x,1.9,8,.13,2.8,.13)
        p.part('cone',i%2?'#ef7362':'#49acb3',x,3.2,8,4.6,1,4.6)
        for(const s of [-1,1])p.box(cream,x+s,.83,10,1.1,.19,2.9,.12)
      }
      for(let i=0;i<10;i++)for(const s of [-1,1])p.tube(wood,-12+s*3.35,.99,3+i*5,.32,2.68,.32)
      break
    case 'd06_educational':
      for(const x of [-10,10])for(let i=0;i<6;i++){
        tree(x,7*i-13,i)
        lantern(x*.85,7*i-11)
      }
      for(let i=0;i<6;i++)p.box(cream,0,.11+i*.13,-11-i,19,.22+i*.26,1)
      break
    case 'd07_business': {
      const road=new Mesh(new PlaneGeometry(160,11),createFloorMaterial('pavement_05',160,11,{tint:'#969099',normalStrength:.85}))
      road.rotation.x=-Math.PI/2
      road.position.set(0,.082,38)
      road.receiveShadow=true
      p.group.add(road)
      for(let i=-9;i<=9;i++){
        p.box(cream,i*8,.091,38,4,.02,.16)
        lantern(i*8,31)
      }
      for(const [x,z,h] of [[-32,-24,12],[0,-28,16],[32,-24,10]]){
        for(const side of [-1,1])p.box('#537378',x+side*8.9,h*1.5,z+7.65,.59,h*3,.66)
        p.tube(ink,x,h*3.4,z,.32,13,.32)
        p.ball('!#ff4740',x,h*3.4+6.5,z,.45,.45,.45)
      }
      break
    }
    case 'd08_creative':
      for(let i=0;i<10;i++){
        p.box(['#ed9d45','#e57759',cream,teal][i%4],(i-4.5)*1.58,3.77,9.36,1.3,2.5+2*Math.sin(i),.11,0,0,.21)
      }
      lights(-10,18,16)
      for(let i=0;i<5;i++)stall(-32+i*6,25,i)
      break
    case 'd09_romantic':
      for(let i=0;i<7;i++)for(const s of [-1,1]){
        lantern(s*3.65,5+i*6,.9)
        for(let j=0;j<5;j++)p.leaf(j%2?'#fa91a1':cream,s*3.54,1.28,5+i*6+j*.6,.6,.63,.79)
      }
      break
    case 'd10_adventure':
      for(let i=0;i<10;i++){
        const h=20+i*11%38,x=-52+i*11
        p.part('cone','#768295',x,h/2,-83,43,h,43)
        p.part('cone','#fff6ee',x,h*.87,-83,20,h*.37,20)
      }
      // Keep the doors and signs clear. The original pine line sits at z=14.
      for(const x of [-32,-16,-8,8,16,32])lantern(x,17)
      break
    case 'd11_community':
      for(const s of [-1,1])for(let i=0;i<4;i++)stall(s*(25+i*5),21,i)
      lights(-16,-6,26)
      break
    case 'f_space':
      for(const y of [-8,-5,5,8]){
        p.tube(ink,0,y,0,13.6,.48,13.6)
        for(let i=0;i<24;i++)p.box('!#b3faff',6.61*Math.sin(i*Math.PI/12),y+.43,6.61*Math.cos(i*Math.PI/12),.86,.34,.21,0,i*Math.PI/12)
      }
      for(let i=0;i<180;i++)p.box('!#ffefce',Math.sin(i*76)*60,Math.sin(i*23)*54,Math.cos(i*76)*60,.17,.17,.17)
      break
    case 'f_floating':
      for(let i=0;i<14;i++)tree(15*Math.sin(i),15*Math.cos(i),i,3.8)
      break
    case 'f_forest':
      for(let i=0;i<65;i++)p.leaf(i%2?'#b44587':'#6e66b6',Math.sin(i)*18,.55,Math.cos(i*7)*18,2,1.4,1.9)
  }
  return finishStreetParts(p.finish())
}

function Shuttle({id}:{id:string}){
  const boat=id==='d05_coastal'
  const file=useLoader(GLTFLoader,'/models/vehicles/vehicle_'+(boat?'sailboat':id==='d07_business'?'taxi':'bus')+'.glb')
  const vehicle=useMemo(()=>file.scene.clone(true),[file])
  const ref=useRef<Group>(null)
  const reduced=useVisit(s=>s.reduced)
  useFrame(({clock})=>{
    if(!ref.current)return
    const t=reduced?0:clock.elapsedTime
    ref.current.position.set(boat?23+Math.sin(t*.12)*14:id==='d07_business'?-26:29,boat?.13*Math.sin(t*2):.15,boat?36:id==='d07_business'?41:10)
    ref.current.rotation.y=boat?Math.cos(t*.12)*1.54:Math.PI/2
  })
  return <group ref={ref}><primitive object={vehicle}/></group>
}

export function StreetLife({id,low=false,light=1,glow,fixedLights=false}:{id:string;low?:boolean;light?:number;glow?:number;fixedLights?:boolean}){
  const detail=useMemo(()=>landscape(id,low),[id,low])
  useEffect(()=>()=>detail.traverse(obj=>{
    if(!(obj instanceof Mesh))return
    // Instanced primitives share the Painter's geometry. Signs and paving own theirs.
    if(obj instanceof InstancedMesh)obj.dispose()
    else obj.geometry.dispose()
    if(obj.material.userData.citySurface)obj.material.dispose()
    else if(obj.material instanceof MeshStandardMaterial)disposeFloorMaterial(obj.material)
    else {obj.material.map?.dispose();obj.material.dispose()}
  }),[detail])
  const shimmer=useRef<Group>(null)
  const fireflies=useRef<Group>(null)
  const glints=useMemo(()=>{
    const p=new Painter()
    for(let i=0;i<72;i++){
      const a=i*2.4,r=3+i%21
      p.box('!#fff8a3',Math.cos(a)*r,.8+(i%11)*.28,Math.sin(a)*r,.072,.072,.072)
    }
    return p.finish()
  },[])
  const reduced=useVisit(s=>s.reduced)
  const waves=useMemo(()=>{
    const p=new Painter()
    if(!low){
      const lake=id==='d04_nature',coast=id==='d05_coastal'
      if(coast||lake||id==='d09_romantic') return p.finish()
    }
    const lake=id==='d04_nature',coast=id==='d05_coastal'
    if(coast||lake||id==='d09_romantic')for(let i=0;i<65;i++){
      const a=i*2.4,r=lake?i%15:36+i%36
      p.box('!#bde7de',r*Math.sin(a),lake?.14:-.068,(lake?4:coast?68:0)+r*Math.cos(a)*(coast?.52:1),1+i%4,.025,.14)
    }
    return p.finish()
  },[id,low])
  useFrame(({clock})=>{
    if(fireflies.current&&!reduced){
      fireflies.current.rotation.y=clock.elapsedTime*.058
      fireflies.current.position.y=.35*Math.sin(clock.elapsedTime*1.3)
    }
    if(shimmer.current&&!reduced){
      shimmer.current.position.x=.8*Math.sin(clock.elapsedTime*.9)
      shimmer.current.position.y=.012*Math.cos(clock.elapsedTime*1.35)
    }
  })
  return <>
    <primitive object={detail}/>
    {!low&&<><CanopyLayer crowns={detail.userData.crowns} light={light}/><WarmEntrances id={id} glow={glow} fixedLights={fixedLights}/></>}
    <BermudaGrassTufts id={id} low={low}/>
    {!low&&['f_forest','d04_nature','d09_romantic'].includes(id)&&<group ref={fireflies}><primitive object={glints}/></group>}
    <group ref={shimmer}><primitive object={waves}/></group>
    {!low&&['d02_residential','d05_coastal','d07_business'].includes(id)&&<ModelFallback fallback={null}><Suspense fallback={null}><Shuttle id={id}/></Suspense></ModelFallback>}
  </>
}
