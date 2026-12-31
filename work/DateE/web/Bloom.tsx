import {useEffect,useMemo} from 'react'
import * as T from 'three'
import {Painter} from './geometry'
import {getGlowTexture} from './Atmosphere'
import {getRichWoodPbr} from './PetShelterRealism'

const enamel='#17453d',dark='#102b2b',gold='#d8a559',oak='#925338',ivory='#ffeacc'
const palette=(c:string)=>c===gold?':brass':c===oak?':wood':c===enamel?':paint':''

function texture(width:number,height:number,paint:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  paint(canvas.getContext('2d')!)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  map.userData.bloom=true
  return map
}

function artwork(menu:boolean){
  return texture(1536,menu?768:212,c=>{
    const h=c.canvas.height
    const gradient=c.createLinearGradient(0,0,0,h)
    gradient.addColorStop(0,'#101b1a')
    gradient.addColorStop(.42,'#234339')
    gradient.addColorStop(1,'#102321')
    c.fillStyle=gradient
    c.fillRect(0,0,1536,h)
    c.strokeStyle='#dfa961'
    for(const i of [10,21]){
      c.lineWidth=i===10?5:2
      c.strokeRect(i,i,1536-2*i,h-2*i)
    }
    c.fillStyle='#ffe6af'
    c.textAlign='center'
    c.shadowColor='#050c0c'
    c.shadowOffsetY=5
    c.shadowBlur=6
    c.font=menu?'italic 100px Georgia':'bold 145px Georgia'
    c.fillText('Bloom Café',768,menu?142:155)
    for(const s of [-1,1]){
      c.save()
      c.translate(768+s*575,104)
      c.scale(s,1)
      c.beginPath();c.moveTo(-104,16);c.quadraticCurveTo(0,17,110,-29);c.stroke()
      for(let i=0;i<6;i++){
        const x=-65+i*30
        c.beginPath();c.ellipse(x,9-i*i*1.5+(i%2?16:-15),26,8,i%2?.48:-1,0,Math.PI*2);c.fill()
      }
      c.restore()
    }
    if(!menu)return
    c.fillRect(80,184,1376,2)
    c.fillRect(768,240,2,448)
    const drinks=['Espresso','Flat white','Rose latte','Cold brew']
    const bakes=['Croissant','Almond twist','Lemon tart','Berry cake']
    for(const [i,items] of [drinks,bakes].entries()){
      const x=95+i*730
      c.textAlign='left'
      c.font='bold 46px Georgia'
      c.fillStyle='#f8b974'
      c.fillText(i?'PÂTISSERIE':'COFFEE',x,288)
      c.fillStyle='#fff4da'
      c.font='56px Georgia'
      items.forEach((name,j)=>{
        const y=390+j*94
        c.fillText(name,x,y)
        c.fillRect(x,y+16,580,1)
        c.fillText(['03','04','05','05'][j],x+510,y)
      })
    }
  })
}

function plaque(p:Painter,map:T.Texture,x:number,y:number,z:number,w:number,h:number){
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({
    map,roughness:.57,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.52
  }))
  face.position.set(x,y,z)
  p.group.add(face)
}

// A single bent, woven canvas with a piped scallop at the end of each stripe.
function canopy(p:Painter){
  const map=texture(1024,512,c=>{
    for(let i=0;i<8;i++){
      const x=i*128
      const g=c.createLinearGradient(x,0,x+128,0)
      const colors=i%2?['#bfaa82','#fff1cf','#eddbb2']:['#12362e','#30665a','#205446']
      colors.forEach((v,j)=>g.addColorStop(j/2,v))
      c.fillStyle=g;c.fillRect(x,0,128,512)
      c.fillStyle='#ffeed414'
      for(let j=0;j<128;j+=4)c.fillRect(x+j,0,1,512)
    }
    c.fillStyle='#120b1214'
    for(let j=0;j<512;j+=4)c.fillRect(0,j,1024,1)
    c.fillStyle='#e9b568';c.fillRect(0,499,1024,6)
  })
  map.wrapS=T.RepeatWrapping
  map.repeat.x=4
  const ribs=[[3.98,-3.85],[3.94,-3.47],[3.84,-3.04],[3.68,-2.61],[3.51,-2.32],[3.42,-2.26],[3.06,-2.26]]
  const geo=new T.PlaneGeometry(11.2,1,256,ribs.length-1)
  const pos=geo.attributes.position
  ribs.forEach(([y,z],j)=>{
    for(let i=0;i<=256;i++){
      const k=j*257+i
      pos.setXYZ(k,11.2*i/256-3.6,y-(j===6?.115*Math.sin(i%8*Math.PI/8):0),z)
      geo.attributes.uv.setY(k,[1,.83,.61,.39,.25,.2,0][j])
    }
  })
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.88}))
  mesh.castShadow=mesh.receiveShadow=true
  p.group.add(mesh)
}

// Folded leaf blades and rosettes share a vertex-coloured mesh per side of the cutaway.
function garden(seed:number){
  const positions:number[]=[],colors:number[]=[],indices:number[]=[]
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function blade(x:number,y:number,z:number,a:number,l:number,rise:number,color:string){
    const dx=l*Math.cos(a),dz=l*Math.sin(a)
    const base=positions.length/3
    const c=new T.Color(color).multiplyScalar(.66+rnd()*.6)
    for(const [u,v,h,b] of [[0,0,0,.42],[.48,.31,.09,.85],[.51,0,.24,1.2],[.48,-.32,.07,.83],[1,0,0,1]]){
      positions.push(x+dx*u-dz*v,y+rise*u+l*h,z+dz*u+dx*v)
      colors.push(c.r*b,c.g*b,c.b*b)
    }
    for(const i of [0,1,2,2,1,4,2,4,3,0,2,3])indices.push(i+base)
  }
  function bed(x:number,y:number,z:number,w:number,drop:number){
    const greens=['#29532f','#4f772f','#658742','#93a941','#224431']
    for(let i=0;i<w*32;i++){
      const cx=x+(rnd()-.5)*w,cy=y+rnd()*.22,cz=z+rnd()*.23
      for(let j=0;j<5;j++)blade(cx,cy,cz,j*2.4+rnd(),.08+.17*rnd(),rnd()*.29-.1,greens[Math.floor(rnd()*5)])
      if(i%3===0){
        const shade=['#ffadc2','#e14564','#fff1ca','#fc7581'][Math.floor(4*rnd())]
        for(let j=0;j<12;j++)blade(cx,cy+.16,cz+.13,j*2.4,.04+j*.005,.09-j*.009,shade)
      }
    }
    for(let i=0;i<w*4;i++){
      const l=drop*(.25+.75*rnd()),cx=x+w*(rnd()-.5)
      for(let j=0;j<l;j+=.055)blade(cx+Math.sin(8*j+i)*.045,y+.08-j,z+.24,1.5+Math.cos(j*56),.12,-.12,greens[Math.floor(rnd()*5)])
    }
  }
  function finish(p:Painter){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(indices);g.computeVertexNormals()
    const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
    m.castShadow=m.receiveShadow=true
    p.group.add(m)
  }
  return {bed,finish}
}

function halo(p:Painter,x:number,y:number,z:number,size:number){
  const sprite=new T.Sprite(new T.SpriteMaterial({map:getGlowTexture(),blending:T.AdditiveBlending,depthWrite:false,opacity:.63}))
  sprite.position.set(x,y,z)
  sprite.scale.setScalar(size)
  p.group.add(sprite)
}

function assemble(p:Painter){
  const group=p.finish()
  for(const child of group.children){
    if(!(child instanceof T.InstancedMesh))continue
    const m=child.material
    if(m.name==='brass'){m.metalness=.64;m.roughness=.28}
    if(m.name==='paint')m.roughness=.38
    if(m.name==='wood')Object.assign(m,getRichWoodPbr())
  }
  return group
}

export function bloomFront(){
  const p=new Painter(palette),flowers=garden(518)
  canopy(p)
  p.box(dark,2,4.35,-3.29,11.12,.89,.36)
  for(const y of [3.96,4.76]){
    p.box(enamel,2,y,-3.13,11.25,.13,.22)
    p.box(gold,2,y,-3.005,11.22,.028,.05)
  }
  p.box(gold,2,4.36,-3.04,6.27,.93,.19)
  plaque(p,artwork(false),2,4.36,-2.935,6.2,.86)
  for(let j=-2;j<=2;j++){
    const x=2+j*1.9
    p.box(ivory,x,6.91,-3.55,1.65,.16,.32)
    p.box(gold,x,6.83,-3.48,1.54,.04,.25)
    for(const s of [-1,1])p.box(ivory,x+s*.64,5.93,-3.57,.12,1.8,.21)
    for(const y of [4.97,5.45])p.box(dark,x,y,-3.03,1.59,.046,.065)
    for(let i=-5;i<=5;i++)p.box(dark,x+i*.15,5.22,-3.03,.025,.53,.025)
    flowers.bed(x,5.18,-3.25,1.42,j===0?.34:.48)
  }
  for(const s of [-1,1]){
    const x=2+s*3.36
    for(let j=0;j<3;j++)p.box(gold,2+s*4.3,4.36+(j-1)*.1,-3.09,1.63-Math.abs(j-1)*.38,.02,.055)
    for(const cx of [2+s*1.3,2+s*5.15]){
      p.box(enamel,cx,1.68,-3.65,.48,3.36,.5)
      for(const y of [.2,.49,2.88,3.12]){
        p.box(dark,cx,y,-3.57,.61,.18,.48)
        p.box(gold,cx,y+.09,-3.56,.64,.035,.5)
      }
      for(let j=-2;j<=2;j++)p.box('#356053',cx+j*.082,1.68,-3.397,.036,2.14,.04)
      p.box(dark,cx,2.25,-3.26,.22,.48,.24)
      p.tube(gold,cx,2.26,-3.08,.225,.54,.225)
      p.tube('!#ffdf94',cx,2.26,-3.08,.23,.41,.23)
      halo(p,cx,2.26,-2.94,1.3)
    }
    for(let j=-2;j<=2;j++)p.box(enamel,x+j*.835,1.92,-3.66,.08,2.51,.14)
    for(const y of [.7,2.38,2.95])p.box(enamel,x,y,-3.62,3.47,.092,.17)
    for(let j=-2;j<=1;j++)for(const dir of [-1,1])
      p.box(gold,x+(j+.5)*.835,2.66,-3.61,.026,.94,.04,0,0,dir*.99)
    p.box(enamel,x,.42,-3.22,3.26,.48,.4)
    p.box(gold,x,.64,-3.21,3.33,.046,.46)
    flowers.bed(x,.79,-3.03,3,.56)
  }
  p.box(enamel,2,2.92,-3.62,2.35,.38,.35)
  p.sign('E S T .   2 0 2 6','#ffdf9e',2,2.884,-3.43,1.57,.19)
  plaque(p,artwork(true),3.75,1.46,-2.1,1.29,.89)
  flowers.finish(p)
  return assemble(p)
}

// Bake shelf spill, pools under the pendants and furniture occlusion into
// a single local overlay. No additional shadow map or full-scene light pass.
function floorLighting(p:Painter){
  const map=texture(1024,768,c=>{
    c.scale(102.4,102.4)
    c.translate(3,11.65)
    function pool(x:number,z:number,w:number,d:number,color:string){
      c.save();c.translate(x,z);c.scale(w,d)
      const g=c.createRadialGradient(0,0,.21,0,0,1)
      g.addColorStop(0,color);g.addColorStop(1,'transparent')
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
    }
    for(const [x,z] of [[-.7,-6],[-1.6,-8.5],[4.8,-8.4]])pool(x,z,2.55,2.24,'#ffb45755')
    for(const [x,z,w,d] of [[4.85,-9.28,3.21,1.65],[-.7,-6,1.38,.84],[-1.62,-9.49,2.44,1.57],
      [-2.97,-7.94,.65,8],[6.97,-7.94,.65,8],[2,-11.46,12,1.06],[-1.6,-8.4,.84,.72]]){
      pool(x,z,w,d,'#1a0908c0')
    }
    for(const x of [-1.62,.21])pool(x,-6,.51,.52,'#1a090897')
  })
  const floor=new T.Mesh(new T.PlaneGeometry(10,7.5),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  floor.position.set(2,.148,-7.9)
  floor.rotation.x=-Math.PI/2
  p.group.add(floor)
}

function windowWall(p:Painter){
  // Preserve the real doorway and glass in the Central model.
  for(const x of [-2.56,.52,3.48,6.56])for(let j=0;j<8;j++)
    p.tube(j%2?'#833f34':'#a45b3a',x-.31+j*.09,2.65,-4.29,.128,2.97,.12)
}

function interior(seated:boolean){
  const p=new Painter(palette),plants=garden(640)
  if(seated)windowWall(p)
  // The ceiling stays above the indoor follow camera.
  p.box('#f4d7ac',2,4.21,-7.94,10,.12,7.2)
  for(let i=0;i<5;i++){
    p.box(oak,2,4.08,-4.54-i*1.68,9.98,.2,.17)
    p.box(gold,2,3.99,-4.54-i*1.68,9.92,.026,.19)
  }
  for(const x of [-2.86,-.7,2,4.7,6.86])p.box(oak,x,4.05,-7.95,.16,.18,7.03)
  for(const x of [-2.94,6.94]){
    p.box(enamel,x,.75,-7.95,.12,1.18,7.05)
    p.box(gold,x,1.34,-7.95,.18,.06,7.05)
    for(let i=0;i<13;i++)p.box(dark,x,.74,-4.57-i*.55,.16,1.12,.034)
  }
  p.box(enamel,2,.7,-11.28,9.94,1.12,.14)
  p.box(gold,2,1.23,-11.24,9.94,.046,.14)
  for(let i=0;i<19;i++)p.box(dark,-2.86+i*.54,.69,-11.2,.048,1.08,.04)
  p.box(oak,2,2.75,-11.23,4.04,2.11,.14)
  plaque(p,artwork(true),2,2.75,-11.14,3.94,2)
  for(const x of [-1.47,5.47]){
    p.box(dark,x,2.74,-11.34,2.66,2.3,.07)
    for(const s of [-1,1])p.box(oak,x+s*1.27,2.74,-11.1,.12,2.33,.56)
    for(const y of [1.76,2.75,3.8]){
      p.box(oak,x,y,-11,2.61,.1,.68)
      p.box(gold,x,y,-10.645,2.62,.035,.035)
      p.box('!#ffd38b',x,y-.056,-10.74,2.42,.022,.1)
      if(y>3)continue
      for(let i=0;i<7;i++){
        const cx=x+(i-3)*.327,h=.38+((i*5+Math.round(y))%4)*.048
        p.tube([enamel,'#9b4930',ivory,dark][i%4],cx,y+.05+h/2,-10.82,.24,h,.24)
        p.tube(gold,cx,y+.06+h,-10.82,.26,.05,.26)
        p.box('#ebd5ac',cx,y+.28,-10.696,.147,.134,.011)
        p.box('#724438',cx,y+.28,-10.688,.099,.023,.01)
      }
    }
    plants.bed(x,3.78,-10.87,2.35,.61)
  }
  // Marble-topped bar, fluted fronts and brass foot rail.
  p.box(dark,4.85,.71,-8.69,3.6,1.03,.13)
  for(let j=0;j<54;j++)p.box(oak,3.103+j*.066,.72,-8.616,.049,.87,.068)
  for(const y of [.24,1.19])p.box(gold,4.85,y,-8.57,3.64,.049,.05)
  for(const x of [3.22,4.9,6.48])p.box(gold,x,.33,-8.54,.052,.05,.27)
  p.box(gold,4.85,.33,-8.42,3.4,.054,.06)
  for(const y of [1.35,1.68,2.05]){
    p.box(gold,3.97,y,-9.37,1.64,.032,.85)
    p.box(ivory,3.97,y+.02,-9.37,1.6,.015,.8)
    if(y>2)continue
    for(let j=0;j<5;j++){
      const x=3.36+j*.305
      for(const z of [-9.55,-9.19]){
        if(y<1.6){
          p.tube('#d98133',x,y+.086,z,.239,.1,.239)
          p.tube('#ffdeb2',x,y+.133,z,.214,.023,.214)
          for(let i=0;i<6;i++)p.leaf(i%2?'#bf223d':'#542943',x+.067*Math.sin(i),y+.17,z+.067*Math.cos(i),.075,.082,.077)
        }else{
          for(let i=-2;i<=2;i++)p.leaf(i%2?'#cf7029':'#f4ae50',x+i*.042,y+.093,z+i*i*.024,.11,.163-.02*Math.abs(i),.188)
        }
      }
    }
  }
  for(const x of [3.17,4.77])for(const z of [-9.77,-8.97])p.box(gold,x,1.7,z,.034,.73,.034)
  const glass=new T.Mesh(new T.BoxGeometry(1.61,.7,.8),new T.MeshPhysicalMaterial({
    color:'#baf2f4',roughness:.1,transparent:true,opacity:.13,depthWrite:false,clearcoat:.95
  }))
  glass.position.set(3.97,1.71,-9.37)
  p.group.add(glass)
  for(const x of [5.29,5.6,5.91]){
    p.tube(ivory,x,1.9,-9.32,.18,.16,.18)
    p.tube(gold,x,1.97,-9.32,.188,.027,.188)
  }
  for(const x of [6.34,6.56]){
    p.tube(enamel,x,1.54,-9.32,.17,.38,.17)
    p.tube(gold,x,1.79,-9.32,.062,.133,.062)
    p.box(gold,x,1.86,-9.32,.13,.025,.04)
  }
  for(const x of [3.66,4.83,6]){
    p.tube(dark,x,3.65,-8.94,.022,.75,.022)
    p.tube(gold,x,3.27,-8.94,.14,.22,.14)
    p.ball('!#ffe6bc',x,3.08,-8.94,.33,.35,.33)
    halo(p,x,3.08,-8.75,1.25)
  }
  floorLighting(p)
  plants.finish(p)
  const room=assemble(p)
  for(const m of room.children)m.castShadow=false
  return room
}

function release(group:T.Group){
  group.traverse(m=>{
    if(m instanceof T.InstancedMesh)m.dispose()
    else if(m instanceof T.Mesh)m.geometry.dispose()
    if(m instanceof T.Mesh||m instanceof T.Sprite){
      if(m.material.map?.userData.bloom)m.material.map.dispose()
      m.material.dispose()
    }
  })
}

export function Bloom({front,low=false,lit=true,seated=false}:{front:T.Group;low?:boolean;lit?:boolean;seated?:boolean}){
  const room=useMemo(()=>low?null:interior(seated),[low,seated])
  useEffect(()=>()=>release(front),[front])
  useEffect(()=>()=>{if(room)release(room)},[room])
  return <>
    <primitive object={front}/>
    {room&&<primitive object={room}/>}
    {room&&lit&&<pointLight position={[2.65,2.97,-8.21]} intensity={17} distance={7} color="#ffd39a"/>}
  </>
}


