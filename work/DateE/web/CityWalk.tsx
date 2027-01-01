import {createContext,useContext,useLayoutEffect} from 'react'
import {WalkControls,clearMovement,editing,lens,walkDirection} from './WalkControls'
import {areaOf,areas,collisionFile,readSafe,safeKey,type SafeSpot} from './desktopWalk'
import {plazaTrunks,followDistance} from './plazaCamera'
import {Bloom,bloomFront} from './Bloom'
import {daylight,readDaylight,type Daylight} from './daylight'
import {LightOptions,LightControls,LocalLights,CloseSkin,PatioLights} from './UltraLighting'
import {lighting,readEffects,resolveEffects,shadowAnchor} from './ultraLight'
import {Sun} from 'lucide-react'
import {Suspense,lazy,useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Canvas,useFrame,useLoader,useThree} from '@react-three/fiber'
import {CityLoader} from './cityAssets'
import {usePreparedDistrict} from './prepareDistrict'
import {frameBudget,nearbyDistricts} from './walkQuality'
import {applyRearTurnYaw,planCityChunks,planDistrictLods,STREAM_PROFILES,type ChunkLod} from '../shared/cityStreaming'
import {ChunkLodTiles,ChunkRadarHud,type StreamDebugSnapshot} from './DetailOverlay'
import {CityChunkStreamer} from './CityChunkStreamer'
import {Plane,Vector3,DirectionalLight,ACESFilmicToneMapping,PCFSoftShadowMap,Mesh} from 'three'
import {MapPin,ArrowLeft,Compass} from 'lucide-react'
import {districtAt,districts,floorAt,getStaticWorld,type District} from '../shared/streets'
import {findBuildingAt,resolveWorldCamera,resolveWorldMove} from '../shared/worldCollision'
import {clearDoorOverrides,findNearbyDoorBuilding,getDynamicDoorBlocks,toggleDoorsForBuilding} from './shopDoors'
import {updateCameraOccluders} from './cameraFade'
import type {Point} from '../shared/scene'
import {buildings} from '../shared/city'
import {venues} from '../shared/promenade'
import {guidedWalk} from '../shared/corridors'
import {WalkMap,type Survey,type WalkGoal} from './WalkMap'
import {scanSurface} from './heritage'
import {Patio} from './Patio'
import {Pad} from './main'
import {CityBlocks} from './Blocks'
import {CityPlayers,CityPresenceBadge,NearbyPlayerCard} from './CityPlayers'
import {bloomVisitor} from './bloomVisitor'
import {controls} from './controls'
import {readAvatar,webGL} from './draft'
import {useVisit,memberKey} from './session'
import {useCentralBlocks,useCentralUpperBlocks} from './obstacles'
import {bloomSign,stageModel,ModelFallback} from './BlenderPlaza'
import {StreetLife} from './StreetLife'
import {createHeading,stepAngle} from './camera'
import {ProceduralEnv,StreetAtmosphere,getContactShadowTexture} from './Atmosphere'
import {CanopyLayer,RealisticSunsetSky,clearFoliageFocus,setFoliageFocus} from './PetShelterRealism'
import {CityWaterFx} from './CityWaterFx'
import {isDesktopApp,readStreetQuality,writeStreetQuality,type StreetQuality} from './desktop'

import {shops} from './arcadeKit'
const UltraArcade=lazy(()=>import('./UltraArcade'))
const UltraTrees=lazy(()=>import('./UltraTrees').then(m=>({default:m.UltraTrees})))
const HeroPottedLeaves=lazy(()=>import('./HeroLeaves').then(m=>({default:m.HeroPottedLeaves})))
const PlazaSurroundings=lazy(()=>import('./PlazaSurroundings').then(m=>({default:m.PlazaSurroundings})))
const PlazaNeighbors=lazy(()=>import('./PlazaNeighbors').then(m=>({default:m.PlazaNeighbors})))
const UltraBloom=lazy(()=>import('./UltraBloom').then(m=>({default:m.UltraBloom})))
const UltraPlazaSurroundings=lazy(()=>import('./UltraPlazaSurroundings').then(m=>({default:m.UltraPlazaSurroundings})))
const UltraPlazaNeighbors=lazy(()=>import('./UltraPlazaNeighbors').then(m=>({default:m.UltraPlazaNeighbors})))
const UltraEffects=lazy(()=>import('./UltraEffects').then(m=>({default:m.UltraEffects})))

type Stream={
  foliage:Plane
  trees:Map<District,Point[]>
  restore?:()=>void
  safe?:SafeSpot
  failed:(d:District|null)=>void
}
const DesktopStream=createContext<Stream|null>(null)

const names=['Central Plaza','Residential','Entertainment','Nature','Coastal','Educational','Business','Creative','Wedding Island','Adventure','Community','Fantasy']
const title=(d:District)=>names[districts.indexOf(d)]
const dirs:Record<string,string>={w:'up',s:'down',a:'left',d:'right',arrowup:'up',arrowdown:'down',arrowleft:'left',arrowright:'right'}

// Match the mini-map silhouettes only while the district is loading.
function DistrictPreview({d}:{d:District}){
  return <group position={[d[1],0,d[2]]}><CityBlocks index={districts.indexOf(d)} mini preview/></group>
}

function Neighborhood({d,position,low,ultra,active,lod,time}:{time:Daylight;d:District;position:Point;low:boolean;ultra:boolean;active:boolean;lod:ChunkLod}){
  if(d[0]==='d12_fantasy')return <group position={[d[1],0,d[2]]}>
    <Fantasy active={active} lod={lod} low={low}/>
    <CityBlocks index={11} mini={lod===2} detailed={lod===0&&!low} lod={lod}/>
    {lod===0&&<StreetLife id={d[0]} low={low} fixedLights/>}
  </group>
  return <LocalModel time={time} d={d} position={position} low={low} ultra={ultra} active={active} lod={lod}/>
}

function Fantasy({active,lod,low}:{active:boolean;lod:ChunkLod;low:boolean}){
  const files=useLoader(CityLoader,areas[11].scenery)
  const gl=useThree(s=>s.gl)
  const models=useMemo(()=>files.map(f=>stageModel(f.scene,!low)),[files,low])
  useEffect(()=>()=>{
    for(const m of models)m.materials.forEach(mat=>mat.dispose())
  },[models])
  useEffect(()=>{
    if(!active)return
    gl.domElement.dataset.model='d12_fantasy'
    return ()=>{if(gl.domElement.dataset.model===areas[11].id)delete gl.domElement.dataset.model}
  },[active,gl])
  return <>
    <primitive object={models[0].root}/>
    {lod===0&&!low&&<><CanopyLayer root={models[0].root}/><group position={[-36,0,0]}><CanopyLayer root={models[1].root}/></group></>}
    <primitive object={models[1].root} position={[-36,0,0]}/>
    <primitive object={models[2].root} position={[36,9,0]}/>
  </>
}

function LocalModel({d,position,low,ultra,active,lod,time}:{time:Daylight;d:District;position:Point;low:boolean;ultra:boolean;active:boolean;lod:ChunkLod}){
  const [id,x,z]=d
  const near=lod===0
  const useUltra=ultra&&id==='d01_central'&&near&&!low
  const glow=daylight[time].glow, light=daylight[time].ambient/1.25
  const file=useLoader(CityLoader,areaOf(d).scenery[0])
  const model=useMemo(()=>{
    const stage=stageModel(file.scene,!low,id)
    if(!low)stage.root.traverse(o=>{
      if(o instanceof Mesh&&!Array.isArray(o.material))scanSurface(o,o.material)
    })
    return stage
  },[file,low,id])
  const gl=useThree(s=>s.gl)
  // The original Blender pads extend beyond a compact block. Trim the
  // instance's materials here so sand, water and roads cannot overlap a neighbour.
  useMemo(()=>{
    if(id==='d01_central')return
    const bounds=[new Plane(new Vector3(1,0,0),55.6-x),new Plane(new Vector3(-1,0,0),55.6+x),
      new Plane(new Vector3(0,0,1),55.6-z),new Plane(new Vector3(0,0,-1),55.6+z)]
    for(const m of model.materials){
      m.clippingPlanes=bounds
      m.clipShadows=true
    }
  },[model,id,x,z])
  const stream=useContext(DesktopStream)
  useLayoutEffect(()=>{
    if(!stream)return
    // The staged root may already be mounted. Read the immutable source
    // in district coordinates, and translate its trunk bases exactly once.
    // Do NOT attach a directional camYaw clipping plane to trees — keep a full 360° radius rendered around the player.
    const trees=plazaTrunks(file.scene,x).map(p=>({x:p.x,z:p.z+z}))
    stream.trees.set(d,trees)
    return ()=>{stream.trees.delete(d)}
  },[d,stream,file,model,x,z])
  const ready=usePreparedDistrict(model)
  const sign=useMemo(()=>id==='d01_central'&&!useUltra?(low||!near?bloomSign():bloomFront()):null,[id,low,near,useUltra])
  const wheel=useMemo(()=>model.root.getObjectByName('FW_WHEEL_PIVOT'),[model])
  const reduced=useVisit(s=>s.reduced)
  useEffect(()=>{
    if(!active||!ready)return
    const canvas=gl.domElement
    canvas.dataset.model=id
    return ()=>{if(canvas.dataset.model===id)delete canvas.dataset.model}
  },[active,gl,id,ready])
  useFrame((_state,dt)=>{
    if(wheel&&!reduced)wheel.rotation.z+=Math.min(.08,dt)*.14
    if(sign)sign.visible=true
  })
  if(!ready)return <DistrictPreview d={d}/>
  const blocksView=<CityBlocks light={light} index={districts.indexOf(d)} mini={lod===2} detailed={near&&!low} lod={lod}/>
  return <group position={[x,0,z]}>
    <primitive object={model.root}/>
    <CityWaterFx districtId={id} gltfRoot={model.root} low={low||!near} clipLocal/>
    {sign&&<Bloom front={sign} low={low||!near} lit={false}/>}
    {useUltra?<ModelFallback fallback={blocksView}><Suspense fallback={blocksView}>
      <UltraArcade position={position} light={light} glow={glow}/>
    </Suspense></ModelFallback>:blocksView}
    {lod===0&&<StreetLife light={light} glow={glow} id={id} low={low} fixedLights/>}
    {active&&<StreetAtmosphere glow={glow} id={id} low={low}/>}
    {near&&id==='d01_central'&&(low
      ?<ModelFallback fallback={null}><Suspense fallback={null}>
        <PlazaNeighbors tier="low" time={time} baseRoot={model.root} getPlayerPos={()=>position}/>
      </Suspense></ModelFallback>
      :useUltra
        ?<ModelFallback fallback={null}><Suspense fallback={null}>
          <UltraPlazaNeighbors time={time} baseRoot={model.root} getPlayerPos={()=>position}/>
        </Suspense></ModelFallback>
        :<ModelFallback fallback={null}><Suspense fallback={null}>
          <PlazaNeighbors tier="full" time={time} baseRoot={model.root} getPlayerPos={()=>position}/>
        </Suspense></ModelFallback>)}
    {near&&!low&&(id==='d01_central'
      ?(useUltra
        ?<ModelFallback fallback={null}><Suspense fallback={null}>
          <UltraBloom time={time} baseRoot={model.root} playerPos={position}/>
          <UltraTrees time={time} baseRoot={model.root}/>
          <HeroPottedLeaves time={time} extraUrns/>
          <UltraPlazaSurroundings time={time} baseRoot={model.root}/>
        </Suspense></ModelFallback>
        :<ModelFallback fallback={null}><Suspense fallback={null}>
          <UltraTrees time={time} baseRoot={model.root}/>
          <HeroPottedLeaves time={time}/>
          <PlazaSurroundings time={time} baseRoot={model.root}/>
        </Suspense></ModelFallback>)
      :<CanopyLayer light={light} root={model.root}/>)}
  </group>
}

function Resolution({economy,low,ultra}:{economy:boolean;low:boolean;ultra:boolean}){
  const setDpr=useThree(s=>s.setDpr)
  const gl=useThree(s=>s.gl)
  useEffect(()=>{
    setDpr(economy?.8:low?1:ultra?1:[1,1.5])
    gl.domElement.dataset.adaptive=String(economy)
    gl.domElement.dataset.quality=low?'low':ultra?'ultra':'full'
  },[economy,low,ultra,setDpr,gl])
  return null
}

function readWalkEntry(start:District):{x:number;z:number;yaw:number}|null{
  if(start[0]!=='d01_central')return null
  try{
    const raw=sessionStorage.getItem('datee.walkEntry')
    if(!raw)return null
    const p=JSON.parse(raw) as Partial<{x:number;z:number;yaw:number}>
    if(typeof p.x!=='number'||typeof p.z!=='number'||typeof p.yaw!=='number')return null
    if(!Number.isFinite(p.x)||!Number.isFinite(p.z)||!Number.isFinite(p.yaw))return null
    if(Math.abs(p.x)>48||Math.abs(p.z)>48)return null
    return {x:p.x,z:p.z,yaw:p.yaw}
  }catch{return null}
}

const ULTRA_PLAZA_BLOCKS: readonly [number, number, number, number, number?][] = [
  [7.9, -0.5, 1.5, 0.55, 0.52], // vintage teal café bicycle
  [-4.5, 13.5, 0.86, 0.86], [4.5, 13.5, 0.86, 0.86], [-2.6, -2.6, 0.86, 0.86],
  [7.6, -3.8, 0.86, 0.86], [-8.8, -1.2, 0.86, 0.86], [9.8, 3.5, 0.86, 0.86], // 6 stone urn planters
]

function Journey({portrait,exitPortrait,retries,start,entry,low,ultra,onChange,goal,finish,time,survey,detailTint,onDebug}:{portrait:boolean;exitPortrait:()=>void;retries:Record<string,number>;survey:{current:Survey|null};time:Daylight;start:District;entry:string;goal?:WalkGoal;finish:(message:string)=>void;low:boolean;ultra:boolean;onChange:(d:District,link:string)=>void;detailTint:boolean;onDebug:(snap:StreamDebugSnapshot|null)=>void}){
  const blocks=useCentralBlocks()
  const upperBlocks=useCentralUpperBlocks()
  const activeBlocks=useMemo(()=>ultra?[...blocks,...ULTRA_PLAZA_BLOCKS]:blocks,[blocks,ultra])
  const handoff=useMemo(()=>{
    const entry=readWalkEntry(start)
    if(!entry||!isDesktopApp())return entry
    return readSafe(JSON.stringify({...entry,id:start[0]}),blocks)
  },[start,blocks])
  useEffect(()=>{
    if(start===districts[0])try{sessionStorage.removeItem('datee.walkEntry')}catch{/* storage optional */}
  },[start])
  const avatar=useMemo(readAvatar,[])
  const player=useMemo(()=>bloomVisitor(avatar),[avatar])
  const options=useContext(LightOptions)
  const offset=start[0]==='d12_fantasy'?(entry==='f_space'?36:entry==='f_forest'?-36:0):entry==='meadow'?26:start[3]
  const pos=useRef({x:handoff?handoff.x:start[1]+offset,z:handoff?handoff.z:start[2]+start[4]})
  const route=useRef<Point[]>([])
  const [visible,show]=useState<readonly District[]>([start])
  const checked=useRef({x:Infinity,z:Infinity,low})
  const districtLods=useRef<Map<string,ChunkLod>>(new Map())
  const [districtLodMap,setDistrictLodMap]=useState<ReadonlyMap<string,ChunkLod>>(()=>new Map([[start[0],0]]))
  const prevDistrictLodSig=useRef(`${start[0]}:0`)
  const chunkLods=useRef<Map<string,ChunkLod>>(new Map())
  const lastPlanAt=useRef(-1)
  const velRef=useRef({x:0,z:0})
  const [debugSnap,setDebugSnap]=useState<StreamDebugSnapshot|null>(null)
  useEffect(()=>{lastPlanAt.current=-1;if(!detailTint){setDebugSnap(null);onDebug(null)}},[detailTint,onDebug])
  const [district,setDistrict]=useState(start)
  useEffect(()=>{
    survey.current={position:pos.current,blocks:activeBlocks}
    return ()=>{survey.current=null}
  },[activeBlocks,survey])
  const reduced=useVisit(s=>s.reduced)
  const sun=useMemo(()=>new DirectionalLight(),[])
  const snap=useMemo(()=>shadowAnchor(time),[time])
  useLayoutEffect(()=>{
    sun.shadow.needsUpdate=true
    const map=sun.shadow.map
    if(map&&map.width!==(ultra?2048:1024)){
      map.dispose()
      sun.shadow.map=null
    }
  },[sun,ultra,time])
  const sky=ultra?lighting[time]:daylight[time]
  useEffect(()=>{
    route.current=goal?guidedWalk(pos.current,goal.point,activeBlocks,goal.via):[]
    if(goal&&!route.current.length)finish('No clear route here. Step back and retry.')
  },[goal,activeBlocks,finish])
  const previous=useRef('')
  const nearDoorRef=useRef('')
  const gait=useRef(0)
  const posY=useRef(0)
  const walkingRef=useRef(false)
  const camYaw=useRef(handoff?handoff.yaw:0)
  const heading=useMemo(createHeading,[])
  const zoom=useRef(0)
  const fadeHead=useMemo(()=>new Vector3(),[])
  const fadeLook=useMemo(()=>new Vector3(),[])
  const camShift=useRef({x:0,z:0})
  const stream=useContext(DesktopStream)
  const savedAt=useRef(-Infinity)
  useEffect(()=>{
    if(!stream)return
    stream.safe=readSafe(localStorage.getItem(safeKey),activeBlocks)
    stream.restore=()=>{
      const spot=stream.safe
      if(!spot)return
      clearMovement()
      route.current=[]
      finish('')
      Object.assign(pos.current,{x:spot.x,z:spot.z})
      controls.yaw=camYaw.current=spot.yaw
      heading(0,0,spot.yaw)
      checked.current.x=Infinity
      zoom.current=0
    }
    return ()=>{delete stream.restore}
  },[stream,activeBlocks,finish,heading])
  const shadowFrame=useRef(0)
  const sampling=useRef(frameBudget())
  const [economy,adapt]=useState(false)
  useEffect(()=>{adapt(false);sampling.current=frameBudget()},[low])
  useEffect(()=>()=>clearFoliageFocus(),[])
  const avatarAoTex=useMemo(getContactShadowTexture,[])
  const avatarAoRef=useRef<Mesh>(null)
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.type==='keydown'&&editing(e))return
      // Desktop's configurable Interact action owns its key. Handling E here
      // as well can toggle a door twice when the controls mounted first.
      if(!stream&&e.type==='keydown'&&e.key.toLowerCase()==='e'){
        const door=findNearbyDoorBuilding(pos.current)
        if(door){
          e.preventDefault()
          if(!e.repeat){
            const open=toggleDoorsForBuilding(door.id,pos.current)
            finish((open?'Open · ':'Closed · ')+door.name)
          }
          return
        }
      }
      const k=walkDirection(e.key,dirs)
      if(!k)return
      e.preventDefault()
      if(e.type==='keydown'&&k==='down'&&!e.repeat&&!controls.keys.has('down')){
        // Instant 180° turn around; trailing camera swings behind while nearby LOD 0 is already loaded.
        controls.yaw=applyRearTurnYaw(controls.yaw,Math.PI)
        player.body.rotation.y=heading(0,0,controls.yaw)
      }
      if(e.type==='keydown')controls.keys.add(k)
      else controls.keys.delete(k)
      const r=Number(controls.keys.has('right'))-Number(controls.keys.has('left'))
      const f=controls.keys.has('up')||controls.keys.has('down')?1:0
      const rr=controls.keys.has('down')?0:r
      if(!route.current.length)player.body.rotation.y=heading(rr,f,controls.yaw)
    }
    const stop=()=>controls.keys.clear()
    const redraw=controls.redraw
    controls.redraw=()=>{}
    controls.yaw=handoff?handoff.yaw:0
    if(handoff){player.body.rotation.y=handoff.yaw;heading(0,0,handoff.yaw)}
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    window.addEventListener('blur',stop)
    return ()=>{stop();controls.redraw=redraw;controls.yaw=0;window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',stop)}
  },[])
  useFrame(({camera,gl,scene:threeScene},dt)=>{
    // Keep shadow programs linked when switching resolution. Refresh the
    // map less often during sustained load without changing the light count.
    sun.shadow.autoUpdate=!economy
    if(economy&&shadowFrame.current++%3===0)sun.shadow.needsUpdate=true
    const nextBudget=sampling.current(dt,economy)
    if(economy!==nextBudget)adapt(nextBudget)
    const p=pos.current
    const k=(name:string)=>Number(controls.keys.has(name))
    const downHeld=k('down')>0
    const f=k('up')||downHeld?1:0,r=downHeld?0:k('right')-k('left'),len=Math.hypot(f,r)
    const beforeX=p.x,beforeZ=p.z
    const yaw=heading(r,f,controls.yaw)
    const d=districtAt(p)
    const profile=STREAM_PROFILES[low?'low':ultra?'ultra':'full']
    const nowSec=performance.now()*0.001
    if(d!==district||checked.current.low!==low||Math.hypot(checked.current.x-p.x,checked.current.z-p.z)>4||nowSec-lastPlanAt.current>0.2){
      checked.current={...p,low}
      lastPlanAt.current=nowSec
      const vh=gl.domElement.clientHeight||720
      const aspect=(gl.domElement.clientWidth||1280)/Math.max(1,vh)
      const dPlan=planDistrictLods(districts,d,p,vh,50,districtLods.current,profile)
      districtLods.current=dPlan.lods
      const lodSig=[...dPlan.lods.entries()].filter(([,l])=>l<2).map(([k,l])=>`${k}:${l}`).join(',')
      if(lodSig!==prevDistrictLodSig.current){
        prevDistrictLodSig.current=lodSig
        setDistrictLodMap(new Map(dPlan.lods))
      }
      gl.domElement.dataset.districtLods=lodSig
      const baseNearby=nearbyDistricts(districts,d,p,low,visible)
      const merged=districts.filter(entry=>baseNearby.includes(entry)||dPlan.staged.includes(entry))
      if(merged.length!==visible.length||merged.some((v,i)=>visible[i]!==v))show(merged)
      const cPlan=planCityChunks(
        {pos:p,vel:velRef.current,yaw:player.body.rotation.y,viewportHeight:vh,fovDeg:50,aspect},
        chunkLods.current,profile
      )
      for(const drop of cPlan.dropKeys)chunkLods.current.delete(drop)
      // Simulate immediate budgeted build completion for the Phase 1 40m LOD index
      let built=0
      for(const job of cPlan.queue){
        chunkLods.current.set(job.key,job.lod)
        if(++built>=10)break
      }
      const meta=gl.domElement.dataset
      meta.lodCounts=cPlan.counts.join(',')
      meta.detailTint=String(detailTint)
      if(detailTint){
        const snap:StreamDebugSnapshot={
          pos:{x:p.x,z:p.z},vel:{...velRef.current},yaw:player.body.rotation.y,
          aspect,fovDeg:50,chunkSize:profile.chunkSize,
          chunks:[...cPlan.chunks.values()],counts:cPlan.counts,queueLen:cPlan.queue.length
        }
        setDebugSnap(snap);onDebug(snap)
      }
    }
    if(d!==district){
      setDistrict(d)
      // Preserve the live coordinates when a new neighborhood streams in.
      history.replaceState(null,'','#walk/'+d[0])
    }
    const [id,cx,cz]=d
    if(!goal)player.body.rotation.y=yaw
    const target=route.current[0]
    if(len){
      if(goal){route.current=[];finish('')}
      const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
      const step=Math.min(dt,.085)*4.6*player.speed
      const curY=Math.max(.024,floorAt(id,p.x-cx,p.z-cz,posY.current))
      const nextPos=resolveWorldMove(getStaticWorld(),p.x,p.z,dx*step,dz*step,{
        y:curY,
        extraBlocks:curY>=2.0?upperBlocks:id==='d01_central'?[...activeBlocks,...getDynamicDoorBlocks(curY)]:activeBlocks,
      })
      Object.assign(p,nextPos)
      player.body.rotation.y=Math.atan2(-dx,-dz)
    }
    if(!len&&target&&goal&&(!stream||!document.querySelector('dialog[open]'))){
      const dx=target.x-p.x,dz=target.z-p.z,dist=Math.hypot(dx,dz)
      const step=Math.min(dist,Math.min(.24,dt)*5.2)
      if(dist>0){
        const curY=Math.max(.024,floorAt(id,p.x-cx,p.z-cz,posY.current))
        const next=resolveWorldMove(getStaticWorld(),p.x,p.z,dx*step/dist,dz*step/dist,{
          y:curY,
          extraBlocks:curY>=2.0?upperBlocks:id==='d01_central'?[...activeBlocks,...getDynamicDoorBlocks(curY)]:activeBlocks,
        })
        if(Math.hypot(next.x-p.x,next.z-p.z)<step*.95){
          route.current=[]
          finish('Path blocked. Step back and retry.')
        }else{
          Object.assign(p,next)
          player.body.rotation.y=controls.yaw=Math.atan2(-dx,-dz)
          heading(0,0,controls.yaw)
        }
      }
      // Only finish after collision-checked movement reaches the waypoint.
      if(route.current.length && Math.hypot(target.x-p.x,target.z-p.z)<1e-8){
        p.x=target.x
        p.z=target.z
        route.current.shift()
        if(!route.current.length){
          player.body.rotation.y=controls.yaw=goal.yaw
          heading(0,0,controls.yaw)
          finish(goal.name)
        }
      }
    }
    const x=p.x-cx,z=p.z-cz,y=Math.max(.024,floorAt(id,x,z,posY.current))
    posY.current=y
    setFoliageFocus(p.x,y,p.z)
    const inside=id==='d01_central'&&y>.1
    const travel=Math.hypot(p.x-beforeX,p.z-beforeZ)
    const safeDt=Math.max(0.008,Math.min(dt,0.085))
    velRef.current.x=(p.x-beforeX)/safeDt
    velRef.current.z=(p.z-beforeZ)/safeDt
    walkingRef.current=travel>.0001
    gait.current+=Math.min(.65,travel*2.25)
    const lift=player.animate(gait.current,travel>.0001&&!reduced,!low)
    player.body.position.set(p.x,y+.035+lift,p.z)
    if(avatarAoRef.current)avatarAoRef.current.position.set(p.x,y+.016,p.z)
    const targetYaw=player.body.rotation.y
    camYaw.current=stepAngle(camYaw.current,targetYaw,Math.min(dt,.085),9,reduced)
    let dist=inside?4.2:gl.domElement.clientWidth<550?8.8:6.6
    // Single unified camera wall-avoidance, lateral shift, and ceiling clamp across the entire world!
    const sx=Math.sin(camYaw.current),sz=Math.cos(camYaw.current)
    if(portrait&&len)exitPortrait()
    const posing=portrait&&!len&&!goal
    const wanted=posing?1.55:dist*(stream?lens.scale:1)
    const desiredEyeH=posing?1.64:inside?3.1:3.9
    const cam=resolveWorldCamera(getStaticWorld(),p,y,camYaw.current,wanted,desiredEyeH,{
      extraBlocks:activeBlocks,
      trees:stream?.trees.get(d)||[],
      lookHeight:1.16+(inside?0:.49)*Math.min(1,wanted/4),
    })
    dist=zoom.current=followDistance(zoom.current,cam.distance,dt,reduced)
    const frac=cam.distance>0?dist/cam.distance:0
    const rawShiftX=cam.eyeX-(p.x+sx*cam.distance)
    const rawShiftZ=cam.eyeZ-(p.z+sz*cam.distance)
    const blend=reduced?1:1-Math.exp(-8*dt)
    camShift.current.x+=(rawShiftX*frac-camShift.current.x)*blend
    camShift.current.z+=(rawShiftZ*frac-camShift.current.z)*blend
    const cameraZoom=posing&&!cam.firstPerson?1.29:cam.zoom
    if(camera.zoom!==cameraZoom){camera.zoom=cameraZoom;camera.updateProjectionMatrix()}
    // When the boom cannot fit behind the shoulders, look forward from eye level instead of clipping into a wall.
    player.body.visible=!cam.firstPerson
    if(player.body.visible){
      camera.position.set(p.x+sx*dist+camShift.current.x,cam.eyeY,p.z+sz*dist+camShift.current.z)
      if(posing){
        player.body.rotation.y=camYaw.current+Math.PI
        camera.lookAt(p.x,y+1.63*[1,.88,1.11][avatar.Height],p.z)
      }else camera.lookAt(cam.lookX,cam.lookY,cam.lookZ)
    }else{
      camera.position.set(p.x,cam.eyeY,p.z)
      camera.lookAt(cam.lookX,cam.lookY,cam.lookZ)
    }
    if(stream){
      const plane=stream.foliage
      plane.normal.set(-sx,0,-sz)
      plane.constant=dist*.1-.18-plane.normal.x*p.x-plane.normal.z*p.z
      const meta=gl.domElement.dataset
      meta.cameraDistance=dist.toFixed(2)
      if(posing)meta.portrait=cam.firstPerson?'blocked':'visible'
      else if(meta.portrait)delete meta.portrait
      meta.districts=visible.map(v=>v[0]).join(',')
      // Never replace the recovery point while a district is still loading.
      if(!inside&&meta.model===id&&districtAt(p)===d&&Math.max(Math.abs(x),Math.abs(z))<49&&performance.now()-savedAt.current>1000){
        savedAt.current=performance.now()
        const raw=JSON.stringify({id,x:p.x,z:p.z,yaw:targetYaw})
        if(readSafe(raw,activeBlocks)&&raw!==localStorage.getItem(safeKey)){
          stream.safe={id,x:p.x,z:p.z,yaw:targetYaw}
          localStorage.setItem(safeKey,raw)
        }
      }
    }
    fadeHead.set(p.x,y+1.55,p.z)
    fadeLook.set(cam.lookX,cam.lookY,cam.lookZ)
    updateCameraOccluders([threeScene],camera.position,fadeHead,fadeLook,dt)
    const [lx,ly,lz]=sky.direction
    sun.target.position.set(p.x,0,p.z)
    if(ultra)snap(sun.target.position)
    sun.position.set(lx,ly,lz).add(sun.target.position)
    const meta=gl.domElement.dataset
    meta.yaw=String(targetYaw);meta.camYaw=String(camYaw.current)
    if(stream||len||target||!meta.x){meta.x=String(p.x);meta.z=String(p.z)}
    const bldg=id==='d01_central'?findBuildingAt(getStaticWorld(),p.x,p.z):null
    const link=id==='d02_residential'&&Math.hypot(Math.abs(x)-26,z+3.85)<6?(x<0?'terrace':'meadow'):bldg?(bldg.id==='bloom'?'cafe':'shop:'+bldg.name):''
    const nearDoor=id==='d01_central'?findNearbyDoorBuilding(p):null
    const doorKey=nearDoor?`${nearDoor.id}:${nearDoor.name}`:''
    if(previous.current!==id+link||nearDoorRef.current!==doorKey){
      previous.current=id+link;nearDoorRef.current=doorKey
      onChange(d,doorKey?`${link}|door:${doorKey}`:link)
    }
  })
  const shelter=areaOf(district).lights.includes('shelter')
  return <>
    <primitive object={sun} color={sky.key} intensity={sky.power} castShadow={!low} shadow-mapSize={[ultra?2048:1024,ultra?2048:1024]} shadow-radius={ultra?3.2:2.8} shadow-normalBias={.03} shadow-bias={-.0002}
      shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={26} shadow-camera-bottom={-26}/>
    <primitive object={sun.target}/>
    {/* Keep the same number of lights when crossing a district boundary.
        Changing it recompiles every lit shader, even on distant objects. */}
    {!low&&<>
      {ultra&&<LocalLights body={player.body} time={time}/>}
      <pointLight position={shelter?[-28,2.6,-111.8]:[2,3.48,-.85]}
        color={shelter?'#ffc87d':'#ffca8e'}
        intensity={shelter?6:district===districts[0]&&!ultra?sky.glow*21:0}
        distance={shelter?9.5:7.3} decay={shelter?1.6:2}/>
      {!ultra&&<pointLight position={[2.65,2.97,-8.21]} intensity={district===districts[0]?17:0} distance={7} color="#ffd39a"/>}
    </>}
    <Resolution economy={economy} low={low} ultra={ultra}/>
    {detailTint&&<ChunkLodTiles snapshot={debugSnap}/>}
    <CityChunkStreamer tier={low?'low':ultra?'ultra':'full'} getPlayerPos={()=>pos.current} getYaw={()=>player.body.rotation.y} loadedDistricts={visible}/>
    <CityBlocks/>
    <CityPlayers reduced={reduced} getPose={()=>{
      const p=pos.current
      const d=districtAt(p)
      return {x:p.x,y:Math.max(0,floorAt(d[0],p.x-d[1],p.z-d[2],posY.current)),z:p.z,yaw:player.body.rotation.y,walking:walkingRef.current}
    }}/>
    <primitive object={player.body}/>
    {options?.enabled&&options.skin&&<CloseSkin body={player.body} tone={avatar.Complexion}/>}
    {district===districts[0]&&!low&&<ModelFallback fallback={null}><Suspense fallback={null}><Patio/>{ultra&&<PatioLights time={time}/>}</Suspense></ModelFallback>}
    <mesh ref={avatarAoRef} position={[pos.current.x,0.016,pos.current.z]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[1.35,1.35]}/>
      <meshBasicMaterial map={avatarAoTex} transparent depthWrite={false} opacity={0.95}/>
    </mesh>
    {visible.map(v=><ModelFallback key={v[0]+(retries[v[0]]||0)} onFailure={()=>stream?.failed(v)} fallback={<DistrictPreview d={v}/>}>
      <Suspense fallback={<DistrictPreview d={v}/>}><Neighborhood key={v[0]==='d01_central'?`${v[0]}-${ultra?'u':low?'l':'f'}`:v[0]} time={time} d={v} active={v===district} lod={v===district?0:(districtLodMap.get(v[0])??1)} position={pos.current} low={low} ultra={ultra}/></Suspense>
    </ModelFallback>)}
    {ultra&&district[0]==='d01_central'&&<ModelFallback fallback={null}><Suspense fallback={null}><UltraEffects time={time}/></Suspense></ModelFallback>}
  </>
}

export default function CityWalk({route}:{route:string}){
  const [,id,entry]=route.split('/')
  const start=districts.find(d=>d[0]===id)||districts[0]
  const [current,setCurrent]=useState(start)
  const [goal,setGoal]=useState<WalkGoal>()
  const survey=useRef<Survey|null>(null)
  const [notice,tell]=useState('')
  const finish=useCallback((message:string)=>{setGoal(undefined);tell(message)},[])
  const [trip,newTrip]=useState(0)
  const [link,setLink]=useState('')
  const [available]=useState(webGL)
  const desktop=useMemo(isDesktopApp,[])
  const [failures,fail]=useState<(District|null)[]>([])
  const [retries,retry]=useState<Record<string,number>>({})
  const stream=useMemo<Stream|null>(()=>desktop?{
    foliage:new Plane(),trees:new Map(),
    failed:d=>fail(list=>list.includes(d)?list:[...list,d])
  }:null,[desktop])
  function reload(d:District|null){
    const key=d?.[0]||'collision'
    const files=d?areaOf(d).scenery:[collisionFile]
    useLoader.clear(CityLoader,files.length===1?files[0]:files)
    retry(old=>({...old,[key]:(old[key]||0)+1}))
    fail(old=>old.filter(entry=>entry!==d))
  }
  const [quality,setQuality]=useState<StreetQuality>(readStreetQuality)
  const low=quality==='low'
  const ultra=desktop&&quality==='ultra'
  const destinations=ultra?[...venues,...shops]:venues
  const [time,setTime]=useState(()=>readDaylight(localStorage.streetLight))
  const sky=ultra?lighting[time]:daylight[time]
  const [prefs,change]=useState(()=>readEffects(localStorage.getItem('centralLighting')))
  const central=ultra&&current[0]==='d01_central'
  const [portrait,preview]=useState(false)
  const [detailTint,setDetailTint]=useState(false)
  const [debugSnap,setDebugSnap]=useState<StreamDebugSnapshot|null>(null)
  useEffect(()=>{if(!central||goal)preview(false)},[central,goal])
  const haze=resolveEffects(prefs,true).fog?lighting[time].fog:[245,260]
  const drag=useRef<number|null>(null)
  const dragBase=useRef(0)
  const signedIn=useVisit(s=>s.signedIn)
  const [rawLink,doorInfo]=link.split('|door:')
  const home=rawLink==='terrace'||rawLink==='meadow'?buildings[rawLink]:null
  const shopName=rawLink.startsWith('shop:')?rawLink.slice(5):''
  const nearDoor=doorInfo?{id:doorInfo.split(':')[0],name:doorInfo.split(':')[1]||''}:null
  useEffect(()=>()=>clearDoorOverrides(),[])
  const homeUrl=localStorage.getItem(memberKey)?'#home':home?.id==='meadow'?'#apartment/meadow':'#apartment'
  if(!available)return <main className="fallback"><h2>Sunbeam City</h2><a href="#city">Visit buildings in text view</a></main>
  return <main className="streets">
    <div className="world" onPointerDown={e=>{drag.current=e.clientX;dragBase.current=Number(e.currentTarget.querySelector('canvas')?.dataset.yaw)||0;e.currentTarget.setPointerCapture(e.pointerId)}}
      onLostPointerCapture={()=>drag.current=null}
      onPointerMove={e=>{if(drag.current!==null){controls.yaw=dragBase.current-(e.clientX-drag.current)*.006}}}>
      <Canvas dpr={low?1:ultra?1:[1,1.5]} shadows={{type:PCFSoftShadowMap}} camera={{near:.08,far:240,fov:50}}
        gl={{localClippingEnabled:true,toneMapping:ACESFilmicToneMapping,toneMappingExposure:0.95,antialias:!low,powerPreference:'high-performance'}}
        onCreated={({gl})=>{if(import.meta.env.PROD&&!desktop)gl.debug.checkShaderErrors=false}}>
        <color attach="background" args={[sky.horizon]}/>
        <fog attach="fog" args={central?[sky.horizon,haze[0],haze[1]]:[sky.horizon,46,185]}/>
        <hemisphereLight intensity={sky.ambient} color={sky.fill} groundColor={sky.ground}/>
        {!low&&<><RealisticSunsetSky time={time}/><ProceduralEnv time={time} photographic aligned={ultra}/></>}

        <LightOptions.Provider value={ultra?prefs:null}><DesktopStream.Provider value={stream}>
          <ModelFallback key={retries.collision||0} fallback={null} onFailure={()=>stream?.failed(null)}>
            <Suspense fallback={null}><Journey portrait={central&&portrait&&!goal} exitPortrait={()=>preview(false)} retries={retries} survey={survey} time={time} key={trip} start={start} entry={entry} goal={goal} finish={finish} low={low} ultra={ultra} detailTint={detailTint} onDebug={setDebugSnap} onChange={(d,l)=>{setCurrent(d);setLink(l)}}/></Suspense>
          </ModelFallback>
        </DesktopStream.Provider></LightOptions.Provider>
      </Canvas>
    </div>
    <div className="street-bar">
      <WalkMap survey={survey} walk={v=>{tell('');setGoal(v)}}/>
      <a className="walk-link" href="#city"><ArrowLeft size={16}/>City hub</a>
      <label className="street-select"><MapPin size={17}/><select aria-label="Travel to district" value={current[0]} onChange={e=>{
        const next='#walk/'+e.target.value
        e.target.blur()
        finish('')
        if(next==='#'+route){setCurrent(start);newTrip(t=>t+1)}
        location.hash=next
      }}>
        {districts.map(d=><option value={d[0]} key={d[0]}>{title(d)}</option>)}
      </select></label>
      <label className="street-select"><Compass size={17}/>
        <select aria-label="Walk to a place" value={goal?.name||''} onChange={e=>{
          tell('')
          setGoal(destinations.find(v=>v.name===e.target.value))
          e.target.blur()
        }}>
          <option value="">Walk to&hellip;</option>
          {districts.map(d=><optgroup key={d[0]} label={title(d)}>
            {destinations.filter(v=>v.district===d).map(v=><option key={v.name}>{v.name}</option>)}
          </optgroup>)}
        </select>
      </label>
      {goal&&<button onClick={()=>finish('')}>Stop walking</button>}
      {notice&&<span role="status" className="street-select">{notice}</span>}
      <label className="street-select"><Sun size={16}/>
        <select aria-label="Street lighting" value={time} onChange={e=>{
          const next=readDaylight(e.target.value)
          localStorage.streetLight=next
          setTime(next)
          e.target.blur()
        }}>
          {Object.keys(daylight).map(m=><option key={m} value={m}>{ultra&&m==='Dusk'?'Golden hour':m}</option>)}
        </select>
      </label>
      <button onClick={()=>{const next=writeStreetQuality(low?'full':'low');setQuality(next)}} aria-pressed={low}>Low graphics</button>
      <button onClick={()=>setDetailTint(v=>!v)} aria-pressed={detailTint}>Colour by detail</button>
      {desktop&&<>
        <button onClick={()=>setQuality(writeStreetQuality('full'))} aria-pressed={quality==='full'}>Full</button>
        <button onClick={()=>setQuality(writeStreetQuality('ultra'))} aria-pressed={ultra}>Ultra</button>
      </>}
      {stream&&failures.map(d=><div className="street-select" role="alert" key={d?.[0]||'collision'}>
        {d?title(d)+' scenery unavailable':'Collision data unavailable'}
        <button onClick={()=>reload(d)}>Retry</button>
        {d&&stream.safe&&<button onClick={()=>{stream.restore?.();reload(d)}}>Return to safe spot</button>}
      </div>)}
      <CityPresenceBadge/>
    </div>
    <Pad onRearTurn={delta=>{controls.yaw=applyRearTurnYaw(controls.yaw,delta)}}/>
    {detailTint&&<ChunkRadarHud snapshot={debugSnap}/>}
    <div className="street-actions">
      {central&&portrait&&<button className="walk-link" onClick={()=>preview(false)}>Back to walk</button>}
      {central&&<LightControls prefs={prefs} change={change} preview={()=>preview(true)}/>}
      {stream&&<WalkControls action={cmd=>{
        if(cmd!=='interact'){tell('Seating is available during a café date.');return}
        if(nearDoor){tell((toggleDoorsForBuilding(nearDoor.id,survey.current?.position)?'Open · ':'Closed · ')+nearDoor.name);return}
        if(home||rawLink==='cafe'){location.hash=home?homeUrl:'#matches';return}
        const p=survey.current?.position
        if(!p)return
        const distance=(v:typeof venues[number])=>Math.hypot(p.x-v.point.x,p.z-v.point.z)
        const nearest=destinations.filter(v=>v.district[0]===current[0]).sort((a,b)=>distance(a)-distance(b))[0]
        if(nearest&&distance(nearest)>1){tell('');setGoal(nearest)}
        else tell(nearest?.name||title(current))
      }}/>}
      {nearDoor&&<button className="walk-link" onClick={()=>{tell((toggleDoorsForBuilding(nearDoor.id,survey.current?.position)?'Open · ':'Closed · ')+nearDoor.name)}}>{nearDoor.name} door (E)</button>}
      {home&&<a className="walk-link" href={homeUrl}>{home.name} · {home.capacity} homes</a>}
      {shopName&&<span className="walk-link">Inside {shopName}</span>}
      {rawLink==='cafe'&&<a className="walk-link" href={signedIn?'#matches':'#join'}>{signedIn?'Meet at Bloom Café':'Sign in for dates'}</a>}
      <button aria-label="Reset camera" onClick={()=>{controls.yaw=controls.yaw===0?2*Math.PI:0}}><Compass/></button>
    </div>
    <NearbyPlayerCard className="street-nearby"/>
    <div className="street-help">{desktop?'Arrows to walk':'WASD to walk'} · Drag to look around</div>
  </main>
}
