import {Bloom,bloomFront} from './Bloom'
import { Component, Suspense, lazy, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import {CityLoader} from './cityAssets'
import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Plane, Vector3, type Object3D } from 'three'
import { Painter } from './geometry'
import { buildWorld } from './plaza'
import { useVisit } from './session'
import { upgradeCityMaterial } from './PetShelterRealism'
import { applyGltfFloorMesh } from './floors'
import { upgradeGrassMaterial } from './GrassField'
import type { Point,Scene } from '../shared/scene'
import {plazaTrunks} from './plazaCamera'
import {isDesktopApp,readStreetQuality} from './desktop'

const UltraTrees=lazy(()=>import('./UltraTrees').then(m=>({default:m.UltraTrees})))
const HeroPottedLeaves=lazy(()=>import('./HeroLeaves').then(m=>({default:m.HeroPottedLeaves})))
const PlazaSurroundings=lazy(()=>import('./PlazaSurroundings').then(m=>({default:m.PlazaSurroundings})))
const PlazaNeighbors=lazy(()=>import('./PlazaNeighbors').then(m=>({default:m.PlazaNeighbors})))
const UltraBloom=lazy(()=>import('./UltraBloom').then(m=>({default:m.UltraBloom})))
const UltraPlazaSurroundings=lazy(()=>import('./UltraPlazaSurroundings').then(m=>({default:m.UltraPlazaSurroundings})))
const UltraPlazaNeighbors=lazy(()=>import('./UltraPlazaNeighbors').then(m=>({default:m.UltraPlazaNeighbors})))
const UltraEffects=lazy(()=>import('./UltraEffects').then(m=>({default:m.UltraEffects})))

type PlazaView={trees:Point[];foliage:Plane}

export const centralUrl='/models/districts/d01_central.glb'
export const cafeUrl='/models/interiors/bloom_cafe_flagship.glb'

export class ModelFallback extends Component<{children: ReactNode; fallback:ReactNode; onFailure?:()=>void}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onFailure?.()}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}

// GLTFLoader caches source materials. Each stage needs its own clipping and lighting.
export function stageModel(source:Object3D, shadows:boolean, worldHint?:string) {
  const root=source.clone(true)
  const materials=new Map<MeshStandardMaterial,MeshStandardMaterial>()
  root.traverse(obj=>{
    if(!(obj instanceof Mesh))return
    obj.visible=!obj.name.startsWith('COL_')
    obj.castShadow=shadows && obj.visible
    obj.receiveShadow=obj.visible
    if(obj.material instanceof MeshStandardMaterial){
      const original=obj.material
      if(!materials.has(original)){
        const cloned=original.clone()
        // Blender KHR_materials_transmission triggers a second full-scene render
        // pass every frame and compiles every shader twice (with/without tone mapping).
        if(cloned instanceof MeshPhysicalMaterial && cloned.transmission>0){
          cloned.transmission=0
          if(!cloned.name.toLowerCase().includes('glass_warm_glow')){
            cloned.transparent=true
            cloned.opacity=Math.min(cloned.opacity,0.42)
            cloned.depthWrite=false
            cloned.envMapIntensity=Math.max(cloned.envMapIntensity??1,1.35)
          }
        }
        if(shadows)upgradeCityMaterial(cloned)
        applyGltfFloorMesh(obj,cloned,worldHint)
        upgradeGrassMaterial(cloned)
        materials.set(original,cloned)
      }else{
        applyGltfFloorMesh(obj,materials.get(original)!,worldHint)
      }
      obj.material=materials.get(original)!
    }
  })
  return {root,materials:[...materials.values()]}
}

export function bloomCutaway(model:ReturnType<typeof stageModel>,remodel=false,enableCut=false){
  // Other districts already have four boundary planes. Leave those in place.
  if(!model.root.getObjectByName('BC_UpperRoof'))return ()=>{}
  model.root.traverse(o=>{
    if(/^BC_UBox_\d+_(F|Bl)/.test(o.name))o.visible=!remodel
  })
  if(!enableCut)return ()=>{}
  const upper=model.root.getObjectByName('BC_UpperRoof')
  // Keep one persistent clipping plane attached and move its constant only in legacy
  // standalone interior date scenes so walkable entrances keep walls solid everywhere.
  const wall=new Plane(new Vector3(0,0,-1),9999)
  for(const m of model.materials){
    m.clippingPlanes=[wall]
    m.clipShadows=true
  }
  let last:boolean|undefined
  return (inside:boolean)=>{
    if(last===inside)return
    last=inside
    if(upper)upper.visible=!inside
    wall.constant=inside?-4.32:9999
  }
}

export function bloomSign(){
  const p=new Painter()
  p.box('#254644',2,4.32,-3.29,4.62,.69,.05)
  p.sign('Bloom Café','#fff1c9',2,4.32,-3.25,4.35,.66)
  return p.finish()
}

function Exported({scene,cafe,bloom,view}:{scene:Scene;cafe:boolean;bloom:boolean;view?:PlazaView}){
  const gl=useThree(s=>s.gl)
  const ultra=useMemo(()=>!cafe&&isDesktopApp()&&readStreetQuality()==='ultra',[cafe])
  const file=useLoader(CityLoader,cafe&&!bloom?cafeUrl:centralUrl)
  const model=useMemo(()=>stageModel(file.scene,true,cafe?'cafe':'d01_central'),[file,cafe])
  const trees=useMemo(()=>view?plazaTrunks(model.root,scene.entrance.x-2):[],[model,scene.entrance.x,view])
  useLayoutEffect(()=>{if(view)view.trees=trees},[view,trees])
  const cut=useMemo(()=>!ultra?bloomCutaway(model,bloom,cafe&&!bloom):null,[model,bloom,ultra,cafe])
  useLayoutEffect(()=>{
    if(!view)return
    for(const m of model.materials){
      if(!/^DE_(sakura|foliage|bark)_/.test(m.name))continue
      m.clippingPlanes=[view.foliage]
      m.clipShadows=false
    }
  },[model,view])
  const sign=useMemo(()=>bloom?bloomFront():bloomSign(),[bloom])
  useEffect(()=>{
    gl.localClippingEnabled=true
    gl.domElement.dataset.bloomFinish=bloom?'brasserie':'standard'
    gl.domElement.dataset.model=cafe?'bloom_cafe':'d01_central'
    return ()=>{
      delete gl.domElement.dataset.bloomFinish
      delete gl.domElement.dataset.model
      model.materials.forEach(m=>m.dispose())
    }
  },[gl,cafe,model,bloom])
  useFrame(()=>{
    if(ultra)return
    const hide=cafe&&!bloom
    cut?.(hide)
    sign.visible=!hide
  })
  // Public scene origins vary by seed. Keep both window seats on their server anchors.
  return <group position={[scene.entrance.x-2,0,0]}>
    <primitive object={model.root}/>
    {!cafe&&(ultra
      ?<ModelFallback fallback={null}><Suspense fallback={null}>
        <UltraBloom time="Dusk" baseRoot={model.root} getPlayerPos={()=>useVisit.getState().position}/>
        <UltraTrees time="Dusk" baseRoot={model.root} clearance={view?.foliage}/>
        <HeroPottedLeaves time="Dusk" extraUrns clearance={view?.foliage}/>
        <UltraPlazaSurroundings time="Dusk" baseRoot={model.root}/>
        <UltraPlazaNeighbors time="Dusk" baseRoot={model.root} getPlayerPos={()=>useVisit.getState().position}/>
        <UltraEffects/>
      </Suspense></ModelFallback>
      :<ModelFallback fallback={null}><Suspense fallback={null}>
        <UltraTrees time="Dusk" baseRoot={model.root} clearance={view?.foliage}/>
        <HeroPottedLeaves time="Dusk" clearance={view?.foliage}/>
        <PlazaSurroundings time="Dusk" baseRoot={model.root}/>
        <PlazaNeighbors tier="full" time="Dusk" baseRoot={model.root} getPlayerPos={()=>useVisit.getState().position}/>
      </Suspense></ModelFallback>)}
    {!ultra&&(bloom?<Bloom front={sign} lit={false} seated={cafe}/>:<primitive object={sign}/>)}
    {!ultra&&<>
      <pointLight position={[-.7,3,-6]} color="#ffce96" intensity={7} distance={10}/>
      <pointLight position={[4.8,3,-8.8]} color="#ffdfa8" intensity={8} distance={10}/>
    </>}
  </group>
}

function Simple({scene,cafe,view}:{scene:Scene;cafe:boolean;view?:PlazaView}){
  const world=useMemo(()=>buildWorld(scene),[scene])
  useLayoutEffect(()=>{if(view)view.trees=world.trees},[view,world])
  useFrame(()=>{
    world.front.visible=world.top.visible=!cafe
  })
  return <><primitive object={world.ground}/><primitive object={world.front}/><primitive object={world.top}/></>
}

export function BlenderPlaza({scene,cafe=false,bloom=!cafe,view,onFailure}:{scene:Scene;cafe?:boolean;bloom?:boolean;view?:PlazaView;onFailure?:()=>void}){
  const fallback=<Simple scene={scene} cafe={cafe} view={view}/>
  return <ModelFallback fallback={fallback} onFailure={onFailure}>
    <Suspense fallback={fallback}><Exported scene={scene} cafe={cafe} bloom={bloom} view={view}/></Suspense>
  </ModelFallback>
}

export function clearPlazaLoad(){
  useLoader.clear(CityLoader,centralUrl)
}
