import { Canvas,useFrame,useThree,invalidate } from '@react-three/fiber'
import { useEffect,useMemo,useRef } from 'react'
import { PCFSoftShadowMap, SRGBColorSpace, NoToneMapping } from 'three'
import { move } from '../shared/scene'
import { BlenderPlaza } from './BlenderPlaza'
import {atBloom,bloomVisitor} from './bloomVisitor'
import { useVisit } from './session'

import { controls } from './controls'
import { readAvatar } from './draft'
import {streetMove,districts} from '../shared/streets'
import { frameBloom,createHeading, angleDiff, placeBehindCamera, stepAngle } from './camera'
const dirs:Record<string,string>={w:'up',a:'left',s:'down',d:'right',arrowup:'up',arrowleft:'left',arrowdown:'down',arrowright:'right'}
function Stage(){
  const canvas=useThree(state=>state.gl.domElement)
  const scene=useVisit(s=>s.scene)
  const player=useMemo(()=>bloomVisitor(readAvatar()),[])
  const stride=useRef(0)
  const camYaw=useRef(0)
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
    }
    const distanceWalked=Math.hypot(point.x-position.x,point.z-position.z)
    stride.current+=distanceWalked*2.25
    const lift=player.animate(stride.current,distanceWalked>.0001&&!reduced,atBloom(point.x,point.z,scene.entrance.x))
    player.body.position.set(point.x,.03+lift,point.z)
    const indoors=point.z< -3.83&&Math.abs(point.x-scene.entrance.x)<5
    if(indoors)player.body.position.y+=.14
    const targetYaw=player.body.rotation.y
    camYaw.current=stepAngle(camYaw.current,targetYaw,dt,9,reduced)
    if(Math.abs(angleDiff(targetYaw,camYaw.current))>.002)invalidate()
    canvas.dataset.yaw=targetYaw.toFixed(3)
    canvas.dataset.camYaw=camYaw.current.toFixed(3)
    const distance=indoors?4.4:mobile?7.4:5.8
    const eyeH=indoors?3.0:mobile?4.1:3.3
    const lookH=indoors?1.05:mobile?1.75:1.55
    placeBehindCamera(camera,point.x,indoors?.14:0,point.z,camYaw.current,distance,eyeH,3.6,lookH)
    frameBloom(camera,point.x,point.z,scene.entrance.x)
  })
  return <>
    <fog attach="fog" args={['#ffd6bc',10,37]}/>
    <hemisphereLight intensity={1.78} color="#ffefe5" groundColor="#ffc0ab"/>
    <directionalLight position={[-11,14,6]} intensity={2.12} color="#ffebca" castShadow
      shadow-mapSize={[2048,2048]} shadow-normalBias={.025} shadow-bias={-.00025}
      shadow-camera-left={-17} shadow-camera-right={17} shadow-camera-top={17} shadow-camera-bottom={-17}/>
    <BlenderPlaza scene={scene}/>
    <primitive object={player.body}/>
  </>
}
export default function World(){
  const drag=useRef<number|null>(null)
  const dragBase=useRef(0)
  return <div className="world" aria-label="Walkable 3D plaza"
    onPointerDown={e=>{drag.current=e.clientX;dragBase.current=Number(e.currentTarget.querySelector('canvas')?.dataset.yaw)||0;e.currentTarget.setPointerCapture(e.pointerId)}}
    onLostPointerCapture={()=>drag.current=null}
    onPointerMove={e=>{
      if(drag.current===null)return
      controls.yaw=dragBase.current-(e.clientX-drag.current)*.006
      invalidate()
    }}>
    <Canvas frameloop="demand" camera={{fov:49,near:.08,far:100}} dpr={[1,1.5]}
      shadows={{type:PCFSoftShadowMap}} gl={{toneMapping:NoToneMapping,outputColorSpace:SRGBColorSpace,antialias:true}}
      onCreated={({gl})=>{if(import.meta.env.PROD)gl.debug.checkShaderErrors=false}}>
      <Stage/>
    </Canvas>
  </div>
}
