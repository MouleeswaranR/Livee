import { Canvas,useFrame,useThree,invalidate } from '@react-three/fiber'
import { useEffect,useMemo,useRef,useState } from 'react'
import { PCFSoftShadowMap, SRGBColorSpace, NoToneMapping, ACESFilmicToneMapping, Plane, Vector3 } from 'three'
import type {Point} from '../shared/scene'
import { bounds, radius } from '../shared/scene'
import { resolveSurfaceY, findBuildingAt, resolveWorldCamera, resolveWorldMove } from '../shared/worldCollision'
import { BlenderPlaza,clearPlazaLoad } from './BlenderPlaza'
import { CityBlocks } from './Blocks'
import { CityPlayers, CityPresenceBadge, NearbyPlayerCard } from './CityPlayers'
import {followDistance} from './plazaCamera'
import {updateCameraOccluders} from './cameraFade'
import {bloomVisitor} from './bloomVisitor'
import { useVisit } from './session'

import { controls } from './controls'
import { readAvatar } from './draft'
import {getStaticWorld} from '../shared/streets'
import {createHeading, angleDiff, stepAngle } from './camera'
import { isDesktopApp, readStreetQuality } from './desktop'
const dirs:Record<string,string>={w:'up',a:'left',s:'down',d:'right',arrowup:'up',arrowleft:'left',arrowdown:'down',arrowright:'right'}
function Stage({attempt,onFailure,onEdge}:{attempt:number;onFailure:()=>void;onEdge:(edge:boolean)=>void}){
  const canvas=useThree(state=>state.gl.domElement)
  const scene=useVisit(s=>s.scene)
  const player=useMemo(()=>bloomVisitor(readAvatar()),[])
  const stride=useRef(0)
  const camYaw=useRef(0)
  const boom=useRef(0)
  const walkingRef=useRef(false)
  const posY=useRef(0)
  const edgeRef=useRef(false)
  const leavingRef=useRef(false)
  const view=useMemo(()=>({trees:[] as Point[],foliage:new Plane()}),[])
  const heading=useMemo(createHeading,[])
  const fadeHead=useMemo(()=>new Vector3(),[])
  const fadeLook=useMemo(()=>new Vector3(),[])
  const lastFadeShift=useRef({x:0,z:0})
  useEffect(()=>{
    controls.redraw=invalidate
    const unsubscribe=useVisit.subscribe(()=>invalidate())
    const key=(e:KeyboardEvent)=>{
      if(controls.paused||e.ctrlKey||e.metaKey||e.altKey)return
      const d=dirs[e.key.toLowerCase()]
      if(!d)return
      e.preventDefault()
      if(e.type==='keydown')controls.keys.add(d)
      else controls.keys.delete(d)
      const r=Number(controls.keys.has('right'))-Number(controls.keys.has('left'))
      const f=Number(controls.keys.has('up'))-Number(controls.keys.has('down'))
      const yaw=heading(r,f,controls.yaw)
      player.body.rotation.y=yaw
      canvas.dataset.yaw=yaw.toFixed(3)
      invalidate()
    }
    function stop(){controls.keys.clear();invalidate()}
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    window.addEventListener('blur',stop)
    canvas.dataset.ready='true'
    return ()=>{
      delete canvas.dataset.ready
      controls.keys.clear()
      controls.yaw=0
      unsubscribe()
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',key)
      window.removeEventListener('blur',stop)
    }
  },[canvas])
  useFrame(({camera,scene:threeScene,size},delta)=>{
    const {position,reduced}=useVisit.getState()
    const dt=Math.min(delta,.09)
    const pressed=(k:string)=>Number(!controls.paused&&controls.keys.has(k))
    const right=pressed('right')-pressed('left'),forward=pressed('up')-pressed('down')
    const mobile=size.width<size.height
    const yaw=heading(right,forward,controls.yaw)
    player.body.rotation.y=yaw
    let point=position
    if(right||forward){
      const step=dt*4*player.speed
      const shift=scene.entrance.x-2
      const prevLocal={x:position.x-shift,z:position.z}
      const world=getStaticWorld()
      const curY=resolveSurfaceY(world,prevLocal.x,prevLocal.z,posY.current)
      const building=findBuildingAt(world,prevLocal.x,prevLocal.z)
      const moved=resolveWorldMove(world,prevLocal.x,prevLocal.z,-Math.sin(yaw)*step,-Math.cos(yaw)*step,{
        y:curY,
        bounds:{
          minX:bounds.left+radius-shift,
          maxX:bounds.right-radius-shift,
          minZ:building?building.minZ:bounds.back+radius,
          maxZ:bounds.front-radius,
        },
      })
      point={x:moved.x+shift,z:moved.z}
      useVisit.setState({position:point})
      invalidate()
      // Walking straight through the south arch continues seamlessly into Walk city.
      if(!leavingRef.current&&point.z>=bounds.front-radius-.06&&Math.abs(point.x-shift)<4.5&&-Math.cos(yaw)>.35){
        leavingRef.current=true
        try{sessionStorage.setItem('datee.walkEntry',JSON.stringify({x:point.x-shift,z:point.z,yaw}))}catch{/* storage optional */}
        location.hash='walk/d01_central'
      }
    }
    const shift=scene.entrance.x-2
    const y=resolveSurfaceY(getStaticWorld(),point.x-shift,point.z,posY.current)
    posY.current=y
    const atEdge=point.z>=bounds.front-radius-1.1||Math.abs(point.x)>=bounds.right-radius-1.1
    if(atEdge!==edgeRef.current){edgeRef.current=atEdge;onEdge(atEdge)}
    const distanceWalked=Math.hypot(point.x-position.x,point.z-position.z)
    walkingRef.current=distanceWalked>.0001
    stride.current+=distanceWalked*2.25
    const lift=player.animate(stride.current,distanceWalked>.0001&&!reduced,true)
    player.body.position.set(point.x,y+.03+lift,point.z)
    const indoors=y>.1
    const targetYaw=player.body.rotation.y
    camYaw.current=stepAngle(camYaw.current,targetYaw,dt,9,reduced)
    if(Math.abs(angleDiff(targetYaw,camYaw.current))>.002)invalidate()
    canvas.dataset.yaw=targetYaw.toFixed(3)
    canvas.dataset.camYaw=camYaw.current.toFixed(3)
    const preferred=indoors?4.4:mobile?7.4:5.8
    const eyeH=indoors?3.0:mobile?4.1:3.3
    const lookH=indoors?1.05:mobile?1.75:1.55
    const cam=resolveWorldCamera(getStaticWorld(),{x:point.x-shift,z:point.z},y,camYaw.current,preferred,eyeH,{
      trees:view.trees.map(t=>({x:t.x-shift,z:t.z})),
      lookHeight:lookH,
      lookAhead:3.6,
    })
    const distance=boom.current=followDistance(boom.current,cam.distance,dt,reduced)
    if(distance<cam.distance)invalidate()
    const frac=cam.distance>0?distance/cam.distance:0
    const sx=Math.sin(camYaw.current),sz=Math.cos(camYaw.current)
    const rawShiftX=cam.eyeX-(point.x-shift+sx*cam.distance)
    const rawShiftZ=cam.eyeZ-(point.z+sz*cam.distance)
    const blend=reduced?1:1-Math.exp(-8*dt)
    lastFadeShift.current.x+=(rawShiftX*frac-lastFadeShift.current.x)*blend
    lastFadeShift.current.z+=(rawShiftZ*frac-lastFadeShift.current.z)*blend
    // Trim foreground branches up to the avatar, including leaves extending
    // past their planter. Keep the same plane attached through camera turns.
    const plane=view.foliage
    plane.normal.set(-sx,0,-sz)
    plane.constant=distance*.1-.18-plane.normal.x*point.x-plane.normal.z*point.z
    if(camera.zoom!==cam.zoom){
      camera.zoom=cam.zoom
      camera.updateProjectionMatrix()
    }
    canvas.dataset.cameraDistance=distance.toFixed(2)
    player.body.visible=!cam.firstPerson
    if(cam.firstPerson){
      camera.position.set(point.x,cam.eyeY,point.z)
      camera.lookAt(cam.lookX+shift,cam.lookY,cam.lookZ)
    }else{
      const eyeY=y+1.64+(cam.eyeY-y-1.64)*(distance/Math.max(.01,cam.distance))
      camera.position.set(point.x+sx*distance+lastFadeShift.current.x,Math.min(cam.eyeY,eyeY),point.z+sz*distance+lastFadeShift.current.z)
      camera.lookAt(cam.lookX+shift,cam.lookY,cam.lookZ)
    }
    fadeHead.set(point.x,y+1.55,point.z)
    fadeLook.set(cam.lookX+shift,cam.lookY,cam.lookZ)
    updateCameraOccluders([threeScene],camera.position,fadeHead,fadeLook,dt)
  })
  return <>
    <fog attach="fog" args={['#ffd6bc',46,185]}/>
    <hemisphereLight intensity={1.78} color="#ffefe5" groundColor="#ffc0ab"/>
    <directionalLight position={[-11,14,6]} intensity={2.12} color="#ffebca" castShadow
      shadow-mapSize={[2048,2048]} shadow-normalBias={.03} shadow-bias={-.00025}
      shadow-camera-left={-28} shadow-camera-right={28} shadow-camera-top={28} shadow-camera-bottom={-28}/>
    <group position={[scene.entrance.x-2,0,0]}><CityBlocks exclude={0}/></group>
    <BlenderPlaza key={attempt} scene={scene} view={view} onFailure={onFailure}/>
    <CityPlayers shiftX={scene.entrance.x-2} reduced={useVisit.getState().reduced} getPose={()=>{
      const {position}=useVisit.getState()
      const shift=scene.entrance.x-2
      const indoors=posY.current>.1
      return {x:position.x-shift,y:indoors?posY.current:0,z:position.z,yaw:player.body.rotation.y,walking:walkingRef.current}
    }}/>
    <primitive object={player.body}/>
  </>
}
export default function World(){
  const [failed,setFailed]=useState(false)
  const [attempt,retry]=useState(0)
  const [edge,setEdge]=useState(false)
  const drag=useRef<number|null>(null)
  const dragBase=useRef(0)
  const ultra=useMemo(()=>isDesktopApp()&&readStreetQuality()==='ultra',[])
  const reduced=useVisit(s=>s.reduced)
  return <><div className="world" aria-label="Walkable 3D plaza"
    onPointerDown={e=>{drag.current=e.clientX;dragBase.current=Number(e.currentTarget.querySelector('canvas')?.dataset.yaw)||0;e.currentTarget.setPointerCapture(e.pointerId)}}
    onLostPointerCapture={()=>drag.current=null}
    onPointerMove={e=>{
      if(drag.current===null)return
      controls.yaw=dragBase.current-(e.clientX-drag.current)*.006
      invalidate()
    }}>
    <Canvas frameloop={reduced?'demand':'always'} camera={{fov:49,near:.08,far:240}} dpr={ultra?[1,2]:[1,1.5]}
      shadows={{type:PCFSoftShadowMap}} gl={{localClippingEnabled:true,toneMapping:ultra?ACESFilmicToneMapping:NoToneMapping,outputColorSpace:SRGBColorSpace,antialias:true}}
      onCreated={({gl})=>{if(import.meta.env.PROD)gl.debug.checkShaderErrors=false}}>
      <Stage attempt={attempt} onFailure={()=>setFailed(true)} onEdge={setEdge}/>
    </Canvas>
  </div>
  {edge&&<a className="plaza-continue" href="#walk/d01_central">Continue into Sunbeam City &rarr;</a>}
  <CityPresenceBadge className="plaza-presence"/>
  <NearbyPlayerCard className="plaza-nearby"/>
  {failed&&<button className="plaza-retry" onClick={()=>{
    clearPlazaLoad()
    setFailed(false)
    retry(n=>n+1)
  }}>Retry detailed plaza</button>}
  </>
}
