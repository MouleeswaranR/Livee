import {startTransition,useEffect,useMemo,useState} from 'react'
import {useFrame,useLoader,useThree} from '@react-three/fiber'
import {CanvasTexture,Group,InstancedMesh,Matrix4,Mesh,MeshPhysicalMaterial,MeshStandardMaterial,TextureLoader,type Texture,
  PlaneGeometry,SRGBColorSpace,type Object3D} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {Point} from '../shared/scene'
import {detailAt,shops,socket,swing} from './arcadeKit'
import {arcadeMaps,dressSurface,lampWash,roofPanel,roomMaterial,roomStyle} from './UltraArcadeMaterials'
import type {Tier} from './arcadeKit'
import {CityBlocks} from './Blocks'
import {useVisit} from './session'

function lettering(name:string,glow:number){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=224
  const ctx=canvas.getContext('2d')!
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillStyle='#fff0ca'
  ctx.font='bold 133px Georgia,serif'
  ctx.fillText(name,512,114,996)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return new Mesh(new PlaneGeometry(2.48,.54),new MeshStandardMaterial({
    map,emissiveMap:map,emissive:0xffefcf,emissiveIntensity:.48+glow,transparent:true,depthWrite:false
  }))
}

function assemble(source:Group,tier:Tier,textures:Texture[],seed:number,glow:number){
  const root=new Group()
  const doors:Group[]=[]
  const batches=new Map<string,{mesh:Mesh;material:MeshStandardMaterial;poses:Matrix4[]}>()
  const finishes=new Map<string,MeshStandardMaterial>()
  const release:(()=>void)[]=[]
  const detailed=tier!=='distant'
  const panes:Matrix4[]=[]
  const roofs=new Map<boolean,Mesh>()
  for(const shop of shops){
    const facade=source.children.find(n=>n.userData.store===shop.id)
    if(!facade)throw Error('Missing arcade bay '+shop.id)
    const at=new Matrix4().makeTranslation(shop.x,.025,shop.z)
    function finish(mesh:Mesh,part?:Object3D){
      const original=mesh.material as MeshStandardMaterial
      const key=original.name.slice(4)
      const role=part?.userData.part
      const floor=part?Math.round(part.position.y/3.6):0
      if(role==='Window'&&key==='glow'&&part){
        const style=roomStyle(seed,shop.x+part.position.x,floor)
        const display=floor===0?shop.id:'home'
        const id='room-'+[display,style.curtain,style.lit,style.lampLeft].join('-')
        if(!finishes.has(id)){
          const room=roomMaterial(style,glow,display)
          finishes.set(id,room)
          release.push(()=>{room.map?.dispose();room.dispose()})
        }
        return finishes.get(id)!
      }
      const swatch=key==='paint'||key==='plaster'||key==='stripe'||key==='tile'?shop[key]:null
      const surface=role==='Walkway'?'paving':key==='tile'?'tile':
        key==='plaster'?(floor>0?'stucco':'plaster'):null
      if(!swatch&&!surface)return original
      const wash=role==='Doorway'&&surface==='plaster'
      const id=(swatch||'')+key+surface+(wash?'-lamps':'')
      if(!finishes.has(id)){
        const copy=original.clone()
        if(swatch)copy.color.set(swatch)
        if(surface==='paving')copy.color.set('#edcfa9')
        if(detailed&&surface)dressSurface(copy,surface,textures)
        if(wash){
          copy.emissiveMap=lampWash()
          copy.emissive.set(0xffffff)
          copy.emissiveIntensity=glow*.85
          release.push(()=>copy.emissiveMap?.dispose())
        }
        finishes.set(id,copy)
        release.push(()=>copy.dispose())
      }
      return finishes.get(id)!
    }
    const piece=(name:string)=>facade.children.find(n=>n.userData.part===name)!
    const frame=piece('Doorway')
    const door=new Group()
    door.position.copy(socket(frame,'hinge').position).add(frame.position)
    door.position.applyMatrix4(at)
    const panel=piece('Door').clone()
    panel.position.setScalar(0)
    panel.traverse(n=>{if(n instanceof Mesh){n.material=finish(n);n.castShadow=true}})
    door.add(panel)
    door.name=shop.id+' hinge'
    root.add(door)
    doors.push(door)

    const sign=piece('Sign')
    const letters=lettering(shop.name,glow)
    letters.position.copy(socket(sign,'lettering').position).add(sign.position).applyMatrix4(at)
    root.add(letters)
    release.push(()=>{letters.geometry.dispose();letters.material.map?.dispose();letters.material.dispose()})

    // The Blender library, collider metadata and snap guides stay out of the draw list.
    // Batch linked static primitives, but keep the moving panel on its own hinge.
    function collect(node:Object3D,parent:Matrix4,part:Object3D){
      node.updateMatrix()
      const world=parent.clone().multiply(node.matrix)
      if(node instanceof Mesh){
        // Use the continuous stone substrate at all distances. Tiny slab
        // overlays would intersect the scan's joints and flicker at a distance.
        if(part.userData.part==='Walkway'&&node.material.name!=='Arc_stone')return
        const material=finish(node,part)
        let mesh=node
        if(detailed&&part.userData.part==='Roof'&&material.name==='Arc_tile'){
          const outer=Math.abs(part.position.x)>1
          if(!roofs.has(outer)){
            const panel=roofPanel(node.geometry,outer)
            roofs.set(outer,new Mesh(panel,material))
            release.push(()=>panel.dispose())
          }
          mesh=roofs.get(outer)!
        }
        const key=mesh.geometry.uuid+material.uuid
        let batch=batches.get(key)
        if(!batch){batch={mesh,material,poses:[]};batches.set(key,batch)}
        batch.poses.push(world)
      }
      for(const child of node.children)if(!child.userData.socket)collect(child,world,part)
    }
    for(const part of facade.children){
      const role=part.userData.part
      if(role==='Door')continue
      const {x,y,z}=part.position
      if(role==='Window'&&tier==='close'&&y===0){
        panes.push(new Matrix4().makeTranslation(shop.x+x,y+1.655,shop.z+z-.018))
      }
      if(y>=3.6){
        // Snap both shutters and the matching planter contents to their bay.
        const style=roomStyle(seed,shop.x+Math.round(x/3.2)*3.2,Math.floor(y/3.6))
        if(role==='Shutter'&&!style.shutters)continue
        if((role==='Planter'||role==='Flowers')&&!style.flowers)continue
      }
      collect(part,at,part)
    }
  }
  if(panes.length){
    // One pass of lightly tinted, reflective glass over six recessed displays.
    // Alpha transmits the room behind the pane without re-rendering the city.
    const glass=new MeshPhysicalMaterial({color:0xb9deeb,roughness:.15,metalness:0,
      clearcoat:.75,transparent:true,opacity:.14,depthWrite:false})
    const geometry=new PlaneGeometry(2.06,1.93)
    const windows=new InstancedMesh(geometry,glass,panes.length)
    panes.forEach((pose,i)=>windows.setMatrixAt(i,pose))
    root.add(windows)
    release.push(()=>{windows.dispose();geometry.dispose();glass.dispose()})
  }
  for(const {mesh,material,poses} of batches.values()){
    const inst=new InstancedMesh(mesh.geometry,material,poses.length)
    poses.forEach((pose,i)=>inst.setMatrixAt(i,pose))
    inst.castShadow=material.name!=='Arc_glow'
    inst.receiveShadow=true
    root.add(inst)
    release.push(()=>inst.dispose())
  }
  return {root,doors,dispose:()=>release.forEach(fn=>fn())}
}

export default function UltraArcade({position,light,glow}:{position:Point;light:number;glow:number}){
  const [tier,select]=useState(()=>detailAt(position))
  const {scene}=useLoader(GLTFLoader,'/models/arcade/'+tier+'.glb')
  const textures=useLoader(TextureLoader,tier==='distant'?[]:arcadeMaps)
  const seed=useVisit(s=>s.scene.seed)
  const model=useMemo(()=>assemble(scene,tier,textures,seed,glow),[scene,tier,textures,seed,glow])
  const reduced=useVisit(s=>s.reduced)
  const canvas=useThree(s=>s.gl.domElement)
  useEffect(()=>{
    canvas.dataset.arcade=tier
    return ()=>{delete canvas.dataset.arcade;delete canvas.dataset.openShop;model.dispose()}
  },[canvas,tier,model])
  useFrame((_,dt)=>{
    const next=detailAt(position,tier)
    if(tier!==next)startTransition(()=>select(next))
    let name=''
    model.doors.forEach((door,i)=>{
      swing(door,position,dt,reduced)
      if(door.rotation.y>1.25)name=shops[i].id
    })
    if(canvas.dataset.openShop!==name)canvas.dataset.openShop=name
  })
  return <><CityBlocks index={0} detailed light={light} arcade/>
    <primitive object={model.root} dispose={null}/></>
}
