import {createContext,useContext,useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame,useLoader} from '@react-three/fiber'
import cafe from '../shared/bloomCafeManifest.json' with {type:'json'}
import {Color, Matrix4, Vector3, InstancedMesh, Mesh, MeshStandardMaterial, PointLight, TextureLoader, type Group} from 'three'
import {CloudSun,X} from 'lucide-react'
import {patio} from '../shared/fixtures'
import {getContactShadowTexture,getGlowTexture} from './Atmosphere'
import {defaults,lighting,lamps,lampDecay,lampPower,localWeight,poolSize,resolveEffects,type Effects} from './ultraLight'
import type {Daylight} from './daylight'
import {skinColors} from './draft'
import './ultraLight.css'

export const LightOptions=createContext<Effects|null>(null)
const labels:Record<keyof Effects,string>={
  enabled:'Optional effects', fog:'Distance haze', shafts:'Morning & evening sunbeams',
  bloom:'Lamp bloom',wet:'After rain',ssr:'Screen reflections',skin:'Close-up skin softness'
}
export function LightControls({prefs,change,preview}:{prefs:Effects;change:(p:Effects)=>void;preview:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  function save(next:Effects){
    change(next)
    try {localStorage.setItem('centralLighting',JSON.stringify(next))}catch{ /* Session only. */ }
  }
  return <>
    <button type="button" aria-label="Light and weather" title="Light and weather" onClick={()=>dialog.current?.showModal()}><CloudSun size={19}/></button>
    <dialog ref={dialog} className="central-light" aria-label="Central lighting">
      <div className="light-heading"><h2>Light &amp; weather</h2><button type="button" aria-label="Close lighting" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
      <p>Central · Ultra</p>
      {(Object.keys(labels) as (keyof Effects)[]).map(k=><label key={k}>{labels[k]}
        <input type="checkbox" checked={prefs[k]} disabled={(k!=='enabled'&&!prefs.enabled)||(k==='ssr'&&!prefs.wet)}
          onChange={e=>save({...prefs,[k]:e.target.checked})}/>
      </label>)}
      <p>After rain adds wet paving. Screen reflections use more GPU power and fade to sky reflections at the edges.</p>
      <div className="light-buttons">
        <button type="button" onClick={()=>save({...defaults})}>Restore defaults</button>
        <button type="button" onClick={()=>{dialog.current?.close();preview()}}>Preview portrait</button>
      </div>
    </dialog>
  </>
}

// The map contains reflected lamplight only. The moving sun never enters this texture.
export function useShopLighting(materials:MeshStandardMaterial[],time:Daylight){
  const prefs=useContext(LightOptions)
  const map=useLoader(TextureLoader,'/models/arcade/indirect.png')
  const gain=useMemo(()=>({value:1}),[])
  useLayoutEffect(()=>{
    gain.value=lighting[time].warmth
    for(const m of materials){
      if(m.userData.lampOutput===undefined)m.userData.lampOutput=m.emissiveIntensity
      if(m.emissiveMap)m.emissiveIntensity=.37+lighting[time].glow*.55
      else if(m.emissive.getHex())m.emissiveIntensity=m.userData.lampOutput*gain.value
    }
  },[materials,time,gain])
  useLayoutEffect(()=>{
    for(const m of materials){
      if(m.transparent||m.emissiveMap||m.emissive.getHex())continue
      m.customProgramCacheKey=()=>'central-indirect-v1'
      m.onBeforeCompile=shader=>{
        shader.uniforms.wallLight={value:map}
        shader.uniforms.warmth=gain
        shader.vertexShader='varying vec3 roomPosition;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
          #include <worldpos_vertex>
          roomPosition=(modelMatrix*vec4(transformed,1.)).xyz;
        `)
        shader.fragmentShader='varying vec3 roomPosition; uniform sampler2D wallLight; uniform float warmth;\n'+
          shader.fragmentShader.replace('#include <lights_fragment_maps>',`
          #include <lights_fragment_maps>
          vec2 uvRoom=vec2(roomPosition.x+24.,roomPosition.z+24.)/48.;
          uvRoom.y+=.5*step(4.1,roomPosition.y);
          irradiance+=PI*texture2D(wallLight,uvRoom).rgb*warmth;
        `)
      }
      m.needsUpdate=true
    }
  },[materials,map,gain])
  return {pooled:!!prefs,shafts:resolveEffects(prefs??defaults,true).shafts&&(time==='Dawn'||time==='Dusk')}
}

// Keep the number of lights constant. Cross-fade before reassigning a slot,
// with a small preference for a working light to avoid fighting at equal distances.
export function LocalLights({body,time}:{body:Group;time:Daylight}){
  const slots=useMemo(()=>Array.from({length:poolSize},()=>({light:new PointLight(0,0),index:-1})),[])
  const rank=useMemo(()=>lamps.map((_,i)=>({i,weight:0})),[])
  useFrame((_,dt)=>{
    for(const r of rank)r.weight=localWeight(r.i,body.position)*(slots.some(s=>s.index===r.i)?1.12:1)
    rank.sort((a,b)=>b.weight-a.weight||a.i-b.i)
    const top=rank.slice(0,poolSize)
    const blend=1-Math.exp(-Math.min(.1,dt)*12)
    for(const slot of slots){
      const light=slot.light
      if(!top.some(r=>r.i===slot.index)){
        light.intensity*=1-blend
        if(light.intensity>.04)continue
        const next=top.find(r=>!slots.some(s=>s.index===r.i))
        if(!next)continue
        slot.index=next.i
        const [x,y,z,,,color]=lamps[next.i]
        light.position.set(x,y,z)
        light.color.set(color)
      }
      const radius=lamps[slot.index][4]
      light.distance=radius
      light.decay=lampDecay(slot.index)
      const weight=Math.min(1,localWeight(slot.index,body.position)*3)
      light.intensity+=(lampPower(slot.index,time)*weight-light.intensity)*blend
    }
  })
  return <>{slots.map(s=><primitive key={s.light.uuid} object={s.light}/>)}</>
}

// Match the seat offsets in build_bloom_ultra.py. One instanced draw for
// both floors, with enough clearance for the loft's 18 mm carpet pile.
export function CafeContacts(){
  const placements=useMemo(()=>{
    const matrices:Matrix4[]=[]
    function add(x:number,y:number,z:number,w:number){
      matrices.push(new Matrix4().makeRotationX(-Math.PI/2).scale(new Vector3(w,w,1)).setPosition(x,y,z))
    }
    const {groundY,upperY}=cafe.dimensions
    for(const [tables,y] of [[cafe.groundSetups,groundY+.005],[cafe.upperSetups,upperY+.021]] as const){
      for(const {x,z,seats} of tables){
        add(x,y,z,1.32)
        for(const side of [-.58,.58]){
          add(x+side,y,z,.97)
          if(seats===4)add(x,y,z+side,.97)
        }
      }
    }
    return matrices
  },[])
  const mesh=useRef<InstancedMesh>(null)
  useLayoutEffect(()=>{
    const batch=mesh.current!
    placements.forEach((m,i)=>batch.setMatrixAt(i,m))
    batch.instanceMatrix.needsUpdate=true
    batch.computeBoundingSphere()
  },[placements])
  return <instancedMesh ref={mesh} args={[undefined,undefined,placements.length]}>
    <planeGeometry/>
    <meshBasicMaterial transparent depthWrite={false} map={getContactShadowTexture()} opacity={.9}/>
  </instancedMesh>
}

export function PatioLights({time}:{time:Daylight}){
  const ao=getContactShadowTexture(),halo=getGlowTexture()
  return <>{patio.map(([x,z])=><group key={x} position={[x,.032,z]} rotation-y={-.22} scale={1.07}>
    {[[0,0],[-.11,.564],[.068,-.507]].map(([a,b])=>
      <mesh key={b} position={[a,.002,b]} rotation-x={-Math.PI/2}>
        <planeGeometry args={[.89,.79]}/><meshBasicMaterial map={ao} transparent depthWrite={false} opacity={.86}/>
      </mesh>)}
    <group position={[-.08,.726,.07]}>
      <mesh position-y={.05}><cylinderGeometry args={[.053,.048,.1,16]}/><meshStandardMaterial color="#fff0cf" emissive="#ffaf4a" emissiveIntensity={lighting[time].glow}/></mesh>
      <mesh position-y={.062}><cylinderGeometry args={[.062,.057,.124,16,1,true]}/><meshStandardMaterial color="#ffc777" transparent opacity={.28} roughness={.13} depthWrite={false}/></mesh>
      {[.01,.123].map(y=><mesh key={y} position-y={y} rotation-x={Math.PI/2}><torusGeometry args={[.059,.004,5,20]}/><meshStandardMaterial metalness={.68} color="#ca8441"/></mesh>)}
      <mesh position-y={.13} scale={[.013,.033,.013]}><sphereGeometry args={[1,8,6]}/><meshBasicMaterial color={[5,2.3,.43]} toneMapped={false}/></mesh>
      <sprite position-y={.14} scale={.62}><spriteMaterial map={halo} color="#ffb75f" transparent opacity={lighting[time].glow} depthWrite={false}/></sprite>
    </group>
  </group>)}</>
}

// A local warm wrap approximation, restricted to the portrait rig and skin
// vertices. Never change shared materials on other visitors.
export function CloseSkin({body,tone}:{body:Group;tone:number}){
  const patched=useMemo(()=>new Map<Mesh,MeshStandardMaterial>(),[])
  const strength=useMemo(()=>({value:0}),[])
  useFrame(({camera})=>{
    strength.value=Math.max(0,Math.min(1,(3.5-camera.position.distanceTo(body.position))/1.4))
    const portrait=body.children[1]
    if(!portrait||!strength.value||patched.size)return
    const skin=new Color(skinColors[tone])
    portrait.traverse(o=>{
      if(!(o instanceof Mesh)||!(o.material instanceof MeshStandardMaterial))return
      const m=o.material.clone()
      patched.set(o,o.material)
      o.material=m
      m.onBeforeCompile=shader=>{
        shader.uniforms.skinTone={value:skin}
        shader.uniforms.softness=strength
        shader.fragmentShader='uniform vec3 skinTone; uniform float softness;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float skinMask=1.-smoothstep(.01,.045,distance(diffuseColor.rgb,skinTone));
          float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          outgoingLight+=skinMask*softness*diffuseColor.rgb*vec3(.42,.16,.08)*(.22+rim);
          #include <opaque_fragment>
        `)
      }
    })
  })
  useLayoutEffect(()=>()=>{for(const [o,m] of patched){if(!Array.isArray(o.material))o.material.dispose();o.material=m}patched.clear()},[patched])
  return null
}
