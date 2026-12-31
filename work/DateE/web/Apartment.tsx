import {finishStreetParts,streetFinish,upgradeCityMaterial} from './PetShelterRealism'
import {Canvas,useFrame,invalidate,useThree,useLoader} from '@react-three/fiber'
import {Suspense,useEffect,useMemo,useRef,useState} from 'react'
import {NoToneMapping,Mesh,MeshStandardMaterial,Color,PlaneGeometry} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {ModelFallback} from './BlenderPlaza'
import {angleDiff,faceForward,placeBehindCamera,stepAngle} from './camera'
import {applyGltfFloorMesh,createFloorMaterial} from './floors'
import {Painter,visitor} from './geometry'
import {readAvatar} from './draft'
import {controls} from './controls'
import {Pad} from './main'
import {apartmentObstacles,apartmentSpawn,apartmentZones,atCityExit,moveApartment,roomAt,type RoomId} from '../shared/apartment'
import {roomOptions,type Room} from '../shared/city'
import {useVisit} from './session'

function furnish(room:Room){
  const p=new Painter(streetFinish),{box,ball,leaf,tube}=p
  const walls=['#ea9985','#9cbea1','#665984'][room.Style]
  const cloth=['#b43c57','#306e6b','#593763'][room.Style]
  const paper='#fff0cf',wood='#914e39',ink='#3a3449'
  const obstacles=apartmentObstacles()

  // HALL + wing stone-tile floors (north window, rug, sofa, shelf, desk, decor, pet)
  for(const [x,z,w,d,tint] of [
    [0,0,8.9,8,'#f6e7d4'],
    [7.62,.4,6.35,7.2,'#f2ebe1'],
    [2.7,5.8,3.5,3.6,'#ddeae8']
  ] as const){
    const tileFloor=new Mesh(new PlaneGeometry(w,d),createFloorMaterial('stone_tiles_02',w,d,{tint,normalStrength:.58,roughness:.76}))
    tileFloor.rotation.x=-Math.PI/2
    tileFloor.position.set(x,.004,z)
    tileFloor.receiveShadow=true
    p.group.add(tileFloor)
  }
  box('#d9b694',0,-.09,0,8.9,.18,8)
  box(walls,0,2.25,-4,9,4.5,.17)
  // West wall with walkable bedroom doorway (z: 1.9..3.6)
  box(walls,-4.45,2.25,-1.05,.16,4.5,5.9)
  box(walls,-4.45,2.25,3.8,.16,4.5,.4)
  box(wood,-4.45,2.95,2.75,.24,.18,1.74)
  // East wall with walkable kitchen doorway (z: 1.9..3.6)
  box(walls,4.45,2.25,-1.05,.16,4.5,5.9)
  box(walls,4.45,2.25,3.8,.16,4.5,.4)
  box(wood,4.45,2.95,2.75,.24,.18,1.74)
  // South wall low rail with City Exit (x: -0.85..0.85) and Restroom doorway (x: 1.75..3.45)
  box(walls,-2.65,.55,4,.16+3.6,1.1,.16)
  box(walls,1.3,.55,4,.9,1.1,.16)
  box(walls,3.95,.55,4,1.0,1.1,.16)
  box('#d9a97c',0,-.05,3.95,1.7,.1,.32)
  box(ink,0,1.35,3.98,1.4,.36,.08)
  p.sign('City exit',paper,0,1.35,4.03,1.28,.28)
  box(ink,2.6,1.35,3.98,1.4,.36,.08)
  p.sign('Restroom',paper,2.6,1.35,4.03,1.28,.28)
  box(paper,0,4.52,-4,9.15,.1,.25)
  box(paper,-.3,2.56,-3.86,3.59,2.65,.17)
  box(['!#ffb87d','!#98adc1','!#acbadb'][room.Weather],-.3,2.56,-3.75,3.34,2.4,.07)
  ball('!#fff3b1',.52,3.23,-3.68,.55,.55,.06)
  for(let i=0;i<10;i++){
    const x=-1.8+i*.33,h=.43+Math.abs(Math.cos(i*5))*1.09
    if(room.View===1){
      box(i%2?'#857091':'#ba8295',x,1.45+h/2,-3.65,.32,h,.055)
      for(let j=0;j<3;j++)box('!#ffdd8a',x,1.53+h*.21*j,-3.61,.13,.087,.02)
    }else{
      const river=room.View===0
      leaf(river?'#a46089':'#6a9962',x,river?1.99:1.69+h*.31,-3.66,.56,river?.5:h,.09)
      box(river?'#5aafbb':'#87b957',x,1.62,-3.59,.35,.5,.03)
    }
  }
  if(room.Weather)for(let i=0;i<44;i++)ball('!#ffffff',-1.85+(i*17%43)/14,1.55+(i*11%41)/19,-3.48,.035,room.Weather===1?.17:.04,.04,0,0,-.3)
  box(paper,-.3,2.55,-3.45,.08,2.52,.09)
  box(paper,-.3,1.38,-3.54,3.66,.105,.43)
  if(room.Rug!==2){
    const color=room.Rug?'#308a91':'#db6252'
    for(const [w,y,c] of [[4.2,.015,color],[3.91,.027,paper],[3.75,.038,color]] as const)tube(c,.07,y,.2,w,.024,w*.82)
  }
  box(cloth,-3,.41,0,1.5,.81,3.4)
  box(cloth,-3.7,.96,0,.33,1.55,3.49)
  for(const s of [-1,1]){
    box(cloth,-3,.75,s*1.6,1.55,.72,.28)
    box(paper,-2.88,.87,s*.72,1.11,.21,1.39)
    box('#ffc466',-3.28,1.28,s*.92,.32,.72,.73,0,0,-.21)
  }
  box(wood,-3.13,1.3,-3.36,1.86,2.6,.64)
  for(let j=0;j<3;j++){
    box(ink,-3.13,.51+j*.81,-3,1.65,.69,.09)
    if(!room.Shelf)for(let i=0;i<9;i++){
      box([paper,'#ea784f','#6cabb5'][i%3],-3.81+i*.17,.43+j*.81,-2.87,.15,.43+i%3*.07,.33)
    }else{
      for(const x of [-3.54,-2.75]){
        tube(ink,x,.52+j*.81,-2.84,.64,.13,.64,Math.PI/2)
        tube(paper,x,.52+j*.81,-2.76,.23,.09,.23,Math.PI/2)
      }
    }
  }
  box(wood,2.58,1.04,-2.72,2.9,.19,1.14)
  for(const x of [1.32,3.84])box(wood,x,.5,-2.72,.17,1,1.04)
  const career=roomOptions.Profession[room.Profession]
  if(career!=='None'){
    box(ink,2.88,3.04,-3.8,2.43,.74,.14)
    p.sign(career,paper,2.88,3.03,-3.69,2.15,.41)
  }
  switch(career){
    case 'Artist':
      box(paper,2.51,1.78,-2.82,1.36,1.2,.09)
      ball('#e88068',2.74,1.93,-2.73,.49,.49,.08)
      leaf('#557b86',2.33,1.53,-2.73,.91,.53,.08)
      break
    case 'Engineer':
      box(ink,2.53,1.68,-2.76,1.56,.95,.16)
      box('#59adbb',2.53,1.68,-2.66,1.42,.8,.06)
      p.sign('</>',paper,2.53,1.68,-2.61,.87,.39)
      box(ink,2.53,1.16,-2.33,1.19,.05,.29)
      break
    case 'Chef':
      tube(cloth,2.52,1.36,-2.74,.84,.48,.84)
      tube(ink,2.52,1.62,-2.74,.91,.09,.91)
      ball(ink,2.52,1.72,-2.74,.19,.16,.19)
      break
    case 'Astronomer':
      for(const x of [2.12,2.94])p.rod(ink,[x,1.14,-2.78],[2.53,1.93,-2.78],.09)
      tube(paper,2.53,2,-2.78,.42,1.6,.42,0,0,1.02)
      break
    case 'Photographer':
      box(ink,2.53,1.47,-2.68,1.18,.63,.47)
      tube('#578c94',2.53,1.47,-2.33,.49,.36,.49,Math.PI/2)
      break
    case 'Architect':
      for(let i=0;i<4;i++)box(paper,1.89+i*.45,1.36+i*.09,-2.65,.41,.5+i*.18,.44)
  }
  tube(wood,3.21,.47,1.1,1,.95,1)
  if(room.Decor===0){
    tube(cloth,3.21,1.17,1.1,.44,.44,.44)
    for(let i=0;i<10;i++)leaf(i%2?'#589e6c':'#ffb162',3.21+.23*Math.cos(i),1.51,1.1+.23*Math.sin(i),.24,.58,.24,0,0,i)
  }else if(room.Decor===1){
    tube(ink,3.21,1.33,1.1,.108,.8,.108)
    p.part('cone','!#ffe8ac',3.21,1.77,1.1,.84,.59,.84)
  }
  for(const side of [-1,1]){
    for(const z of [1.9,3.6])box(wood,4.45*side,1.43,z,.23,2.86,.1)
    for(let i=0;i<5;i++)box(cloth,-.3+side*(1.8-.096*i),2.67,-3.39+i%2*.08,.15,3.04,.11)
  }
  return {model:finishStreetParts(p.finish()),obstacles}
}

function BasicPet({cat}:{cat:boolean}){
  const model=useMemo(()=>{
    const p=new Painter(),{ball}=p,ink='#3a3449'

    const c=cat?'#ef963f':'#a16a45'
    ball(c,-2.85,1.24,.16,.67,.57,.8)
    ball(c,-2.66,1.64,.45,.62,.61,.58)
    for(const s of [-1,1]){
      p.part(cat?'cone':'ball',cat?c:ink,-2.66+s*.21,cat?1.96:1.69,.48,.22,cat?.29:.5,.23)
      ball(ink,-2.66+s*.115,1.71,.72,.06,.075,.06)
    }
    ball(ink,-2.66,1.58,.75,.11,.08,.08)
    return p.finish()
  },[cat])
  return <primitive object={model}/>
}

function Companion({cat}:{cat:boolean}){
  const file=useLoader(GLTFLoader,'/models/shared/pet_'+(cat?'cat':'dog')+'.glb')
  const reduced=useVisit(s=>s.reduced)
  const pet=useMemo(()=>{
    const root=clone(file.scene)
    const p=new Painter()
    for(const s of [-1,1]){
      const x=s*(cat?.053:.07),y=cat?.411:.481,z=cat?.344:.455
      p.ball('#362332',x,y,z,.04,.048,.036)
      p.ball('!#fff7e3',x+.005,y+.008,z+.016,.013,.013,.012)
    }
    root.add(p.finish())
    return {root,tail:root.getObjectByName(cat?'Pet_cat_Tail':'Pet_dog_Tail')}
  },[file,cat])
  useFrame(({clock})=>{
    if(pet.tail)pet.tail.rotation.z=reduced?0:Math.sin(clock.elapsedTime*3)*.36
    if(!reduced)invalidate()
  })
  return <primitive object={pet.root} position={[-2.85,1,.16]} rotation={[0,.73,0]} scale={1.65}/>
}

function BasicRooms({room}:{room:Room}){
  const model=useMemo(()=>{
  const p=new Painter(),{box,tube}=p
  const walls=['#ea9985','#9cbea1','#665984'][room.Style]
  const cloth=['#b43c57','#306e6b','#593763'][room.Style]
  const paper='#fff0cf',wood='#914e39',ink='#3a3449',tile='#dfece8'
  // BEDROOM (west wing: x -10.8..-4.45, z -3.2..4.0)
  box('#e7c39d',-7.62,-.09,.4,6.35,.18,7.2)
  box(walls,-7.62,2.1,-3.2,6.4,4.2,.16)
  box(walls,-10.8,2.1,.4,.16,4.2,7.2)
  box(walls,-7.62,.55,4,6.4,1.1,.16)
  // Bed
  box(wood,-8.65,.32,-1.35,2.4,.5,2.8)
  box(paper,-8.65,.62,-1.35,2.2,.25,2.6)
  box(cloth,-8.65,.78,-.9,2.18,.22,1.65)
  box(paper,-9.15,.85,-2.25,.8,.22,.5)
  box(paper,-8.15,.85,-2.25,.8,.22,.5)
  box(wood,-8.65,1.15,-2.68,2.4,1.2,.14)
  // Nightstand & lamp
  box(wood,-6.55,.45,-2.2,.9,.8,.8)
  tube(ink,-6.55,1.02,-2.2,.12,.38,.12)
  p.part('cone','!#ffe8ac',-6.55,1.32,-2.2,.55,.38,.55)
  // Wardrobe
  box(wood,-9.9,1.25,2.25,1.0,2.5,2.2)
  box(paper,-9.38,1.25,2.25,.05,2.3,.05)
  box(ink,-7.6,2.8,-3.11,2.05,.48,.08)
  p.sign('Bedroom',paper,-7.6,2.8,-3.05,1.88,.36)

  // KITCHEN (east wing: x 4.45..10.8, z -3.2..4.0)
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
    box((i+j)%2?'#f4e6d2':'#d7cfc1',5.0+i*1.05,-.09,-2.6+j*1.2,1.04,.18,1.19)
  }
  box(walls,7.62,2.1,-3.2,6.4,4.2,.16)
  box(walls,10.8,2.1,.4,.16,4.2,7.2)
  box(walls,7.62,.55,4,6.4,1.1,.16)
  // Counter, stove, sink
  box('#f6ead8',7.45,.52,-2.55,4.8,1.04,1.0)
  box(ink,6.2,1.06,-2.55,1.1,.06,.75)
  for(const [bx,bz] of [[5.95,-2.72],[6.45,-2.72],[5.95,-2.38],[6.45,-2.38]])tube('#3a3449',bx,1.11,bz,.28,.04,.28)
  box('#88bcc2',8.3,1.05,-2.55,1.05,.05,.65)
  tube('#a9c3c8',8.3,1.28,-2.85,.08,.4,.08)
  // Fridge
  box('#f5f7f8',10.1,1.18,-.45,.98,2.36,1.08)
  box(ink,9.6,1.4,-.45,.04,.5,.06)
  // Dining table & stools
  box(wood,7.35,.78,.85,1.7,.12,1.1)
  for(const sx of [6.65,8.05])for(const sz of [.45,1.25])box(wood,sx,.38,sz,.12,.76,.12)
  box(ink,7.6,2.8,-3.11,1.95,.48,.08)
  p.sign('Kitchen',paper,7.6,2.8,-3.05,1.78,.36)

  // RESTROOM (south-east wing: x 0.95..4.45, z 4..7.6)
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    box((i+j)%2?tile:'#f6faf9',1.4+i*.85,-.09,4.45+j*.88,.84,.18,.87)
  }
  box('#cfe3e2',.95,1.65,5.8,.16,3.3,3.6)
  box('#cfe3e2',4.45,1.65,5.8,.16,3.3,3.6)
  box('#cfe3e2',2.7,.55,7.6,3.6,1.1,.16)
  // Vanity & mirror
  box('#f8f9fa',3.85,.5,5.4,.8,1.0,1.25)
  box('#99c7cc',3.85,1.02,5.4,.48,.05,.65)
  box('#b6dce0',4.34,1.85,5.4,.06,1.1,.95)
  // Shower stall
  box('#e4f2f2',1.65,.12,6.75,1.22,.24,1.26)
  box('#8bc3c9',2.25,1.2,6.75,.06,2.2,1.24)
  // Toilet
  box('#f8f9fa',3.85,.35,6.85,.6,.6,.75)
  box('#f8f9fa',4.12,.72,6.85,.22,.6,.52)
  box(ink,2.7,2.48,7.49,1.75,.42,.08)
  p.sign('Restroom',paper,2.7,2.48,7.55,1.58,.32)

  return p.finish()
  },[room])
  return <primitive object={model}/>
}

function FurnishedRooms({style}:{style:number}){
  const file=useLoader(GLTFLoader,'/models/interiors/starter_apartment_4room.glb')
  const gl=useThree(s=>s.gl)
  const {root,materials}=useMemo(()=>{
    const root=file.scene.clone(true)
    const cloned=new Map<MeshStandardMaterial,MeshStandardMaterial>()
    root.traverse(obj=>{
      if(obj.name==='HallPreview'||obj.name.startsWith('Static_HallPreview_'))obj.visible=false
      if(!(obj instanceof Mesh)||!(obj.material instanceof MeshStandardMaterial))return
      const orig=obj.material
      if(!cloned.has(orig)){
        const next=orig.clone()
        upgradeCityMaterial(next)
        applyGltfFloorMesh(obj,next,'apartment')
        cloned.set(orig,next)
      }else{
        applyGltfFloorMesh(obj,cloned.get(orig)!,'apartment')
      }
      obj.material=cloned.get(orig)!
    })
    return {root,materials:[...cloned.values()]}
  },[file])
  useEffect(()=>{
    const wallHex=['#e8b39a','#9cbea1','#6f628e'][style]
    const fabricHex=['#e8a8a8','#3c7e79','#654073'][style]
    for(const m of materials){
      m.userData.baseColor ??= m.color.getHex()
      if(m.name==='DE_stucco_peach')m.color.set(style===0?m.userData.baseColor:new Color(wallHex))
      if(m.name==='DE_fabric_pink_soft')m.color.set(style===0?m.userData.baseColor:new Color(fabricHex))
    }
  },[materials,style])
  useEffect(()=>{
    gl.domElement.dataset.model='apt_4room'
    return ()=>{materials.forEach(m=>m.dispose());delete gl.domElement.dataset.model}
  },[gl,materials])
  return <primitive object={root}/>
}

const roomFaceYaw:Record<RoomId,number>={hall:0,bedroom:.36,kitchen:-.2,restroom:Math.PI}

function Space({room,active,jumpTo,onRoom,onExit}:{room:Room;active:boolean;jumpTo:{id:RoomId;seq:number}|null;onRoom:(r:RoomId)=>void;onExit?:()=>void}){
  const {model,obstacles}=useMemo(()=>furnish(room),[room])
  const player=useMemo(()=>visitor(readAvatar()),[])
  const position=useRef({...apartmentSpawn})
  const camYaw=useRef(0)
  const lastRoom=useRef<RoomId>('hall')
  const exited=useRef(false)
  const canvas=useThree(s=>s.gl.domElement)
  useEffect(()=>{
    if(!jumpTo)return
    const zone=apartmentZones.find(z=>z.id===jumpTo.id)
    if(zone){
      position.current={...zone.center}
      const face=roomFaceYaw[zone.id]
      player.body.rotation.y=face
      camYaw.current=face
      lastRoom.current=zone.id
      onRoom(zone.id)
      invalidate()
    }
  },[jumpTo,onRoom,player])
  useEffect(()=>{
    if(!active)return
    exited.current=false
    const keys:Record<string,string>={w:'up',a:'left',s:'down',d:'right',arrowup:'up',arrowleft:'left',arrowdown:'down',arrowright:'right'}
    function key(e:KeyboardEvent){
      const d=keys[e.key.toLowerCase()]
      if(!d||e.ctrlKey||e.altKey||e.metaKey)return
      e.preventDefault()
      if(e.type==='keydown')controls.keys.add(d)
      else controls.keys.delete(d)
      invalidate()
    }
    const stop=()=>{controls.keys.clear();invalidate()}
    controls.redraw=invalidate
    window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',stop)
    canvas.dataset.ready='true'
    invalidate()
    return ()=>{stop();delete canvas.dataset.ready;window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',stop)}
  },[active,canvas])
  useFrame(({camera,size,clock},dt)=>{
    const held=(d:string)=>Number(active&&controls.keys.has(d))
    const dx=held('right')-held('left'),dz=held('down')-held('up'),l=Math.hypot(dx,dz)
    if(l){
      const step=Math.min(dt,.09)*3.4*player.speed/l
      position.current=moveApartment(obstacles,position.current,dx*step,dz*step)
      player.body.rotation.y=Math.atan2(-dx,-dz)
      const nowRoom=roomAt(position.current)
      if(nowRoom!==lastRoom.current){lastRoom.current=nowRoom;onRoom(nowRoom)}
      if(onExit&&!exited.current&&atCityExit(position.current)&&dz>0){
        exited.current=true
        onExit()
      }
      invalidate()
    }
    const {x,z}=position.current
    const reduced=useVisit.getState().reduced
    canvas.dataset.x=String(x);canvas.dataset.z=String(z);canvas.dataset.room=lastRoom.current
    player.animate(clock.elapsedTime*11,!!l&&!reduced)
    player.body.position.set(x,.07,z)
    if(active){
      const targetYaw=player.body.rotation.y
      camYaw.current=stepAngle(camYaw.current,targetYaw,Math.min(dt,.09),9,reduced)
      if(Math.abs(angleDiff(targetYaw,camYaw.current))>.002)invalidate()
      const hall=lastRoom.current==='hall'
      placeBehindCamera(camera,x,.07,z,camYaw.current,hall?3.8:2.85,hall?2.95:2.35,hall?3.2:2.6,1.2)
      const zone=apartmentZones.find(r=>r.id===lastRoom.current)
      if(zone){
        camera.position.x=Math.max(zone.left+.45,Math.min(zone.right-.45,camera.position.x))
        camera.position.z=Math.max(zone.back+.45,Math.min(zone.front-.35,camera.position.z))
      }
      // Inside tight rooms or close to a wall, switch smoothly to eye-level along the same facing vector.
      const camDist=Math.hypot(camera.position.x-x,camera.position.z-z)
      if(camDist<2.35){
        const {fx,fz}=faceForward(camYaw.current)
        player.body.visible=false
        camera.position.set(x+fx*.1,lastRoom.current==='restroom'?1.95:1.72,z+fz*.1)
        camera.lookAt(x+fx*3.4,lastRoom.current==='restroom'?.62:1.05,z+fz*3.4)
      }else{
        player.body.visible=true
      }
    }else{
      player.body.visible=true
      const distance=Math.max(10.5,10.8*size.height/size.width)
      camera.position.set(1.3,7.3,distance)
      camera.lookAt(0,1.3,0)
    }
  })
  return <>
    <hemisphereLight intensity={2} groundColor="#ffd0ba"/>
    <directionalLight position={[-4,10,6]} intensity={1.85} castShadow shadow-normalBias={.02}/>
    <ModelFallback fallback={<BasicRooms room={room}/>}>
      <Suspense fallback={<BasicRooms room={room}/>}><FurnishedRooms style={room.Style}/></Suspense>
    </ModelFallback>
    {!!room.Pet&&<ModelFallback fallback={<BasicPet cat={room.Pet===1}/>}>
      <Suspense fallback={null}><Companion cat={room.Pet===1}/></Suspense>
    </ModelFallback>}
    <primitive object={model}/>{active&&<primitive object={player.body}/>}
  </>
}

export default function Apartment({room,active,address,onExit}:{room:Room;active:boolean;address?:string;onExit?:()=>void}){
  const [cur,setCur]=useState<RoomId>('hall')
  const [jump,setJump]=useState<{id:RoomId;seq:number}|null>(null)
  return <div className="apt-shell" data-room={cur} data-address={address||''}>
    <Canvas shadows frameloop="demand" gl={{toneMapping:NoToneMapping}} camera={{fov:48}} dpr={[1,1.5]}
      onCreated={({gl})=>{if(import.meta.env.PROD)gl.debug.checkShaderErrors=false}}>
      <Space room={room} active={active} jumpTo={jump} onRoom={setCur} onExit={onExit}/>
    </Canvas>
    {active&&<>
      <div className="apt-hud" role="region" aria-label="Apartment rooms">
        <span className="apt-badge">Room: <strong>{cur[0].toUpperCase()+cur.slice(1)}</strong>{address?' · '+address:''}</span>
        <div className="apt-jumps">
          {apartmentZones.map(z=><button key={z.id} type="button" aria-pressed={cur===z.id} onClick={()=>setJump(j=>({id:z.id,seq:(j?.seq||0)+1}))}>{z.label}</button>)}
          {onExit&&<button type="button" onClick={onExit}>Exit to city</button>}
        </div>
      </div>
      <Pad/><span className="walkhint">Move with WASD or arrow keys through open doorways</span>
    </>}
  </div>
}
