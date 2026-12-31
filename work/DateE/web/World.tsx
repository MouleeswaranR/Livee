import { Canvas,useFrame,useThree,invalidate } from '@react-three/fiber'
import { useEffect,useMemo,useRef,useState } from 'react'
import { PCFSoftShadowMap, SRGBColorSpace, NoToneMapping, ACESFilmicToneMapping, Plane } from 'three'
import { bounds, move, radius } from '../shared/scene'
import { BlenderPlaza,clearPlazaLoad } from './BlenderPlaza'
import { CityBlocks } from './Blocks'
import { CityPlayers, CityPresenceBadge, NearbyPlayerCard } from './CityPlayers'
import {clearPlazaDistance,followDistance} from './plazaCamera'
import {bloomVisitor} from './bloomVisitor'
import { useVisit } from './session'

import { controls } from './controls'
import { readAvatar } from './draft'
import {streetMove,districts} from '../shared/streets'
import { frameBloom,createHeading, angleDiff, placeBehindCamera, stepAngle } from './camera'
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
  const edgeRef=useRef(false)
  const leavingRef=useRef(false)
  const view=useMemo(()=>({trees:[],foliage:new Plane()}),[])
  const heading=useMemo(createHeading,[])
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
  useFrame(({camera,size},delta)=>{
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
      const local=streetMove(districts[0],{x:position.x-shift,z:position.z},-Math.sin(yaw)*step,-Math.cos(yaw)*step,[])
      point=move(scene,position,local.x+shift-position.x,local.z-position.z)
      useVisit.setState({position:point})
      invalidate()
      // Walking straight through the south arch continues seamlessly into Walk city.
      if(!leavingRef.current&&point.z>=bounds.front-radius-.06&&Math.abs(point.x-shift)<4.5&&-Math.cos(yaw)>.35){
        leavingRef.current=true
        try{sessionStorage.setItem('datee.walkEntry',JSON.stringify({x:point.x-shift,z:point.z,yaw}))}catch{/* storage optional */}
        location.hash='walk/d01_central'
      }
    }
    const atEdge=point.z>=bounds.front-radius-1.1||Math.abs(point.x)>=bounds.right-radius-1.1
    if(atEdge!==edgeRef.current){edgeRef.current=atEdge;onEdge(atEdge)}
    const distanceWalked=Math.hypot(point.x-position.x,point.z-position.z)
    walkingRef.current=distanceWalked>.0001
    stride.current+=distanceWalked*2.25
    const lift=player.animate(stride.current,distanceWalked>.0001&&!reduced,true)
    player.body.position.set(point.x,.03+lift,point.z)
    const indoors=point.z< -3.83&&Math.abs(point.x-scene.entrance.x)<5
    if(indoors)player.body.position.y+=.14
    const targetYaw=player.body.rotation.y
    camYaw.current=stepAngle(camYaw.current,targetYaw,dt,9,reduced)
    if(Math.abs(angleDiff(targetYaw,camYaw.current))>.002)invalidate()
    canvas.dataset.yaw=targetYaw.toFixed(3)
    canvas.dataset.camYaw=camYaw.current.toFixed(3)
    const preferred=indoors?4.4:mobile?7.4:5.8
    const eyeH=indoors?3.0:mobile?4.1:3.3
    const lookH=indoors?1.05:mobile?1.75:1.55
    const clear=indoors?preferred:clearPlazaDistance(scene,view.trees,point,camYaw.current,preferred,eyeH)
    const distance=boom.current=followDistance(boom.current,clear,dt,reduced)
    if(distance<clear)invalidate()
    const fraction=distance/preferred
    // Trim foreground branches up to the avatar, including leaves extending
    // past their planter. Keep the same plane attached through camera turns.
    const plane=view.foliage
    plane.normal.set(-Math.sin(camYaw.current),0,-Math.cos(camYaw.current))
    plane.constant=distance*.1-.18-plane.normal.x*point.x-plane.normal.z*point.z
    // Raise the view and widen the field of view as the camera moves in.
    // At the normal follow distance the original composition is unchanged.
    const close=indoors?0:Math.max(0,1-distance/3.8)
    const zoom=1-.46*close
    if(camera.zoom!==zoom){
      camera.zoom=zoom
      camera.updateProjectionMatrix()
    }
    canvas.dataset.cameraDistance=distance.toFixed(2)
    placeBehindCamera(camera,point.x,indoors?.14:0,point.z,camYaw.current,distance,
      2.48+(eyeH-2.48)*fraction,3.6*fraction*fraction+.24*close,1.16+(lookH-1.16)*fraction)
    frameBloom(camera,point.x,point.z,scene.entrance.x)
  })
  return <>
    <fog attach="fog" args={['#ffd6bc',46,185]}/>
    <hemisphereLight intensity={1.78} color="#ffefe5" groundColor="#ffc0ab"/>
    <directionalLight position={[-11,14,6]} intensity={2.12} color="#ffebca" castShadow
      shadow-mapSize={[2048,2048]} shadow-normalBias={.025} shadow-bias={-.00025}
      shadow-camera-left={-17} shadow-camera-right={17} shadow-camera-top={17} shadow-camera-bottom={-17}/>
    <group position={[scene.entrance.x-2,0,0]}><CityBlocks mini exclude={0}/></group>
    <BlenderPlaza key={attempt} scene={scene} view={view} onFailure={onFailure}/>
    <CityPlayers shiftX={scene.entrance.x-2} reduced={useVisit.getState().reduced} getPose={()=>{
      const {position}=useVisit.getState()
      const shift=scene.entrance.x-2
      const indoors=position.z< -3.83&&Math.abs(position.x-scene.entrance.x)<5
      return {x:position.x-shift,y:indoors?.14:0,z:position.z,yaw:player.body.rotation.y,walking:walkingRef.current}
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
  return <><div className="world" aria-label="Walkable 3D plaza"
    onPointerDown={e=>{drag.current=e.clientX;dragBase.current=Number(e.currentTarget.querySelector('canvas')?.dataset.yaw)||0;e.currentTarget.setPointerCapture(e.pointerId)}}
    onLostPointerCapture={()=>drag.current=null}
    onPointerMove={e=>{
      if(drag.current===null)return
      controls.yaw=dragBase.current-(e.clientX-drag.current)*.006
      invalidate()
    }}>
    <Canvas frameloop={ultra?'always':'demand'} camera={{fov:49,near:.08,far:240}} dpr={ultra?[1,2]:[1,1.5]}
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
