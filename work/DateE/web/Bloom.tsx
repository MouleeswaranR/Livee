import {useEffect,useMemo} from 'react'
import * as T from 'three'
import {Painter} from './geometry'
import {getGlowTexture} from './Atmosphere'
import {getRichWoodPbr} from './PetShelterRealism'
import {
  CAFE_GROUND_FIXTURES, CAFE_GROUND_SETUPS, CAFE_GROUND_Y, CAFE_INNER, CAFE_STAIR,
  CAFE_UPPER_CEIL_Y, CAFE_UPPER_FIXTURES, CAFE_UPPER_SETUPS, CAFE_UPPER_Y,
  type SeatColor
} from '../shared/cafeLayout'

const enamel='#17453d',dark='#102b2b',gold='#d8a559',oak='#925338',ivory='#ffeacc'
const seatHex=(c:SeatColor)=>c==='teal'?enamel:c==='coral'?'#c85d52':'#d49b3a'
const palette=(c:string)=>c===gold?':brass':c===oak?':wood':c===enamel?':paint':''

function texture(width:number,height:number,paint:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  paint(canvas.getContext('2d')!)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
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
  const map=texture(1024,1024,c=>{
    c.scale(102.4,73.14)
    c.translate(3,18.0)
    function pool(x:number,z:number,w:number,d:number,color:string){
      c.save();c.translate(x,z);c.scale(w,d)
      const g=c.createRadialGradient(0,0,.21,0,0,1)
      g.addColorStop(0,color);g.addColorStop(1,'transparent')
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
    }
    for(const [x,z] of [[-.7,-6],[4.6,-6],[-.7,-9.4],[3.1,-9.6],[-.7,-12.8],[5.9,-13.8],[4.85,-15.8],[-1.2,-15.6]]){
      pool(x,z,2.3,2.05,'#ffb4574e')
    }
    for(const [x,z,w,d] of [[4.85,-16.0,3.6,1.65],[-.7,-6,1.38,.84],[4.6,-6,1.38,.84],[-.7,-9.4,1.38,.84],
      [3.1,-9.6,1.38,.84],[-.7,-12.8,1.38,.84],[5.9,-13.8,1.38,.84],[-1.2,-16.4,2.4,1.5],
      [-2.97,-11,.65,14.2],[6.97,-11,.65,14.2],[2,-17.6,12,1.06]]){
      pool(x,z,w,d,'#1a0908b0')
    }
  })
  const floor=new T.Mesh(new T.PlaneGeometry(10.2,13.6),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  floor.position.set(2,.148,-11.0)
  floor.rotation.x=-Math.PI/2
  p.group.add(floor)
}

function addPendant(parent:T.Group,name:string,x:number,y:number,z:number,ceilY:number,drop:number,capH:number,globeR:number,haloY?:number,haloSize=1.0){
  const lp=new Painter(palette)
  lp.tube(dark,x,ceilY-drop/2,z,.022,drop,.022)
  lp.tube(gold,x,ceilY-drop,z,.14,capH,.14)
  lp.ball('!#ffe6bc',x,ceilY-drop-.16,z,globeR,globeR+.02,globeR)
  if(haloY!==undefined)halo(lp,x,haloY,z+.1,haloSize)
  const g=assemble(lp)
  g.name=`camFade_pend_${name}`
  g.userData.camFade='lamp'
  for(const m of g.children)m.castShadow=false
  parent.add(g)
}

function addChairSetup(p:Painter,lampRoot:T.Group,id:string,x:number,y:number,z:number,seatCount:2|4,c0:string,c1:string,ceilY:number,drop:number){
  p.tube(dark,x,y+.04,z,.64,.07,.64)
  p.tube(gold,x,y+.39,z,.095,.70,.095)
  p.tube('#f6eee2',x,y+.74,z,1.18,.055,1.18)
  p.tube(gold,x,y+.735,z,1.21,.022,1.21)
  // Snug chairs tucked right under the 0.59m tabletop rim (r=0.60m, backrests strictly outward!)
  const seats: [number, number, number, string][] = seatCount===4
    ? [[-.60,0,0,c0],[.60,0,Math.PI,c1],[0,-.60,Math.PI/2,c1],[0,.60,-Math.PI/2,c0]]
    : [[-.60,0,0,c0],[.60,0,Math.PI,c1]]
  for(const [dx,dz,rot,col] of seats){
    const cx=x+dx,cz=z+dz
    for(const lx of [-.16,.16])for(const lz of [-.16,.16])p.tube(oak,cx+lx,y+.22,cz+lz,.042,.44,.042)
    p.tube(oak,cx,y+.43,cz,.45,.05,.45)
    p.tube(col,cx,y+.475,cz,.42,.07,.42)
    const bx=Math.cos(rot)*-.20,bz=Math.sin(rot)*-.20
    p.box(oak,cx+bx,y+.70,cz+bz,Math.abs(Math.cos(rot))>.5?.05:.36,.40,Math.abs(Math.cos(rot))>.5?.36:.05)
    p.tube(ivory,x+dx*.42,y+.78,z+dz*.42,.13,.02,.13)
    p.tube(ivory,x+dx*.42,y+.825,z+dz*.42,.085,.07,.085)
  }
  if(drop>0){
    addPendant(lampRoot,id,x,y,z,ceilY,drop,.18,.32,y>2?6.75:3.05,1.0)
  }
}

function addRug(p:Painter,x:number,y:number,z:number,w:number,d:number,color:string){
  p.box(gold,x,y+.008,z,w+.12,.014,d+.12)
  p.box(color,x,y+.012,z,w,.012,d)
}

function addSofaNook(p:Painter,x:number,y:number,z:number,sofaCol:string,pillowCol:string){
  p.box(sofaCol,x,y+.25,z,2.10,.26,.86)
  p.box(sofaCol,x,y+.58,z-.33,2.10,.62,.20)
  for(const s of [-1,1])p.box(sofaCol,x+s*.95,y+.44,z,.20,.46,.86)
  p.box(pillowCol,x+.58,y+.50,z-.14,.34,.32,.14,0,0,-.22)
  for(const lx of [-.92,.92])for(const lz of [-.34,.34])p.tube(oak,x+lx,y+.08,z+lz,.055,.16,.055)
  p.box(oak,x,y+.44,z+1.18,1.34,.06,.74)
  p.box(gold,x,y+.43,z+1.18,1.38,.02,.78)
  for(const lx of [-.56,.56])for(const lz of [-.28,.28])p.tube(dark,x+lx,y+.22,z+1.18+lz,.04,.44,.04)
  for(const dx of [-.32,.32]){
    p.tube(ivory,x+dx,y+.48,z+1.18,.13,.02,.13)
    p.tube(ivory,x+dx,y+.525,z+1.18,.085,.07,.085)
  }
}

function windowWall(p:Painter){
  // Preserve the real doorway and glass in the Central model.
  for(const x of [-2.56,.52,3.48,6.56])for(let j=0;j<8;j++)
    p.tube(j%2?'#833f34':'#a45b3a',x-.31+j*.09,2.65,-4.29,.128,2.97,.12)
}

function interior(seated:boolean){
  const p=new Painter(palette),plants=garden(640),fadeGroups=new T.Group()
  if(seated)windowWall(p)
  // Ground-floor expanded 10.6 × 14.0m coffered ceiling (leaves stairwell opening clear!)
  p.box('#e4dbcb',-0.9,4.21,-11.0,8.55,.12,13.6)
  p.box('#e4dbcb',5.2,4.21,-6.1,3.5,.12,4.0)
  p.box('#e4dbcb',5.2,4.21,-16.3,3.5,.12,3.4)
  for(let i=0;i<7;i++){
    const z=-4.7-i*2.0
    p.box(oak,-0.9,4.08,z,8.4,.2,.17)
    p.box(gold,-0.9,3.99,z,8.36,.026,.19)
  }
  for(const x of [-2.86,-.7,2,3.4])p.box(oak,x,4.05,-11.0,.16,.18,13.4)
  for(const x of [-2.94,6.94]){
    p.box(enamel,x,.75,-11.0,.12,1.18,13.4)
    p.box(gold,x,1.34,-11.0,.18,.06,13.4)
    for(let i=0;i<24;i++)p.box(dark,x,.74,-4.57-i*.55,.16,1.12,.034)
  }
  p.box(enamel,2,.7,-17.65,9.94,1.12,.14)
  p.box(gold,2,1.23,-17.60,9.94,.046,.14)
  for(let i=0;i<19;i++)p.box(dark,-2.86+i*.54,.69,-17.56,.048,1.08,.04)
  // Original HEAD back-wall menu board & full-width shelves (zero wall gap!)
  p.box(oak,2,2.75,-17.58,4.04,2.11,.14)
  plaque(p,artwork(true),2,2.75,-17.49,3.94,2)
  for(const x of [-1.47,5.47]){
    p.box(dark,x,2.74,-17.68,2.66,2.3,.07)
    for(const s of [-1,1])p.box(oak,x+s*1.27,2.74,-17.45,.12,2.33,.56)
    for(const y of [1.76,2.75,3.8]){
      p.box(oak,x,y,-17.35,2.61,.1,.68)
      p.box(gold,x,y,-17.0,2.62,.035,.035)
      p.box('!#ffd38b',x,y-.056,-17.09,2.42,.022,.1)
      if(y>3)continue
      for(let i=0;i<7;i++){
        const cx=x+(i-3)*.327,h=.38+((i*5+Math.round(y))%4)*.048
        p.tube([enamel,'#9b4930',ivory,dark][i%4],cx,y+.05+h/2,-17.17,.24,h,.24)
        p.tube(gold,cx,y+.06+h,-17.17,.26,.05,.26)
        p.box('#ebd5ac',cx,y+.28,-17.046,.147,.134,.011)
        p.box('#724438',cx,y+.28,-17.038,.099,.023,.01)
      }
    }
    plants.bed(x,3.78,-17.22,2.35,.61)
  }
  // Exact HEAD east-side marble-topped espresso bar (flush beside east wall, snug 1.6m aisle to back wall!)
  p.box(dark,4.85,.71,-15.39,3.6,1.03,.13)
  for(let j=0;j<54;j++)p.box(oak,3.103+j*.066,.72,-15.316,.049,.87,.068)
  for(const y of [.24,1.19])p.box(gold,4.85,y,-15.27,3.64,.049,.05)
  for(const x of [3.22,4.9,6.48])p.box(gold,x,.33,-15.24,.052,.05,.27)
  p.box(gold,4.85,.33,-15.12,3.4,.054,.06)
  // Solid plinth under pastry showcase so glass case sits flush on marble counter (zero floating!)
  p.box(dark,3.97,1.307,-16.07,1.58,.054,.78)
  for(const y of [1.35,1.68,2.05]){
    p.box(gold,3.97,y,-16.07,1.64,.032,.85)
    p.box(ivory,3.97,y+.02,-16.07,1.6,.015,.8)
    if(y>2)continue
    for(let j=0;j<5;j++){
      const x=3.36+j*.305
      for(const z of [-16.25,-15.89]){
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
  for(const x of [3.17,4.77])for(const z of [-16.47,-15.67])p.box(gold,x,1.7,z,.034,.73,.034)
  const glass=new T.Mesh(new T.BoxGeometry(1.61,.7,.8),new T.MeshPhysicalMaterial({
    color:'#baf2f4',roughness:.1,transparent:true,opacity:.13,depthWrite:false,clearcoat:.95
  }))
  glass.position.set(3.97,1.71,-16.07)
  p.group.add(glass)
  for(const x of [5.29,5.6,5.91]){
    p.tube(ivory,x,1.9,-16.02,.18,.16,.18)
    p.tube(gold,x,1.97,-16.02,.188,.027,.188)
  }
  for(const x of [6.34,6.56]){
    p.tube(enamel,x,1.47,-16.02,.17,.38,.17)
    p.tube(gold,x,1.72,-16.02,.062,.133,.062)
    p.box(gold,x,1.79,-16.02,.13,.025,.04)
  }
  for(const [bi,x] of [3.66,4.83,6].entries()){
    addPendant(fadeGroups,`bar_${bi}`,x,0,-15.64,4.02,.75,.22,.33,3.08,1.15)
  }
  // Ground-floor fixtures & seating driven directly from shared/bloomCafeManifest.json!
  addRug(p,-1.2,CAFE_GROUND_Y,-15.8,3.2,2.6,'#5e282d')
  for(const fx of CAFE_GROUND_FIXTURES){
    if(fx.kind==='sofa')addSofaNook(p,fx.x,CAFE_GROUND_Y,fx.z,seatHex(fx.color??'teal'),'#e7a4a8')
    else if(fx.kind==='console'){
      p.box(oak,fx.x,.94,fx.z,fx.w-.07,.08,fx.d-.07)
      p.box(dark,fx.x,.53,fx.z,fx.w-.17,.78,fx.d-.14)
      plants.bed(fx.x,.99,fx.z,fx.w-.47,.28)
    }
  }
  for(const s of CAFE_GROUND_SETUPS){
    addChairSetup(p,fadeGroups,s.id,s.x,CAFE_GROUND_Y,s.z,s.seats,seatHex(s.colors[0]),seatHex(s.colors[1]),4.2,s.drop)
    if(!s.drop)halo(p,s.x,2.75,s.z+.1,1.0)
  }
  // Open-rise walnut & iron staircase derived strictly from bloomCafeManifest.json (clear of east wainscoting wall!)
  const stairsP=new Painter(palette)
  const stCx=(CAFE_STAIR.minX+CAFE_STAIR.maxX)/2
  const stW=(CAFE_STAIR.maxX-CAFE_STAIR.minX)-.04
  const stSpan=CAFE_STAIR.startZ-CAFE_STAIR.endZ
  const stMidZ=(CAFE_STAIR.startZ+CAFE_STAIR.endZ)/2
  for(let si=0;si<CAFE_STAIR.steps;si++){
    const t=(si+.5)/CAFE_STAIR.steps,sz=CAFE_STAIR.startZ-t*stSpan,sy=CAFE_GROUND_Y+(si+1)*(4.24/CAFE_STAIR.steps)
    stairsP.box(oak,stCx,sy-.03,sz,stW,.06,.38)
    if(si%2===0)stairsP.box(dark,CAFE_STAIR.minX+.05,sy+.44,sz,.04,.92,.04)
  }
  const stairsGrp=assemble(stairsP)
  stairsGrp.name='camFade_stairs'
  stairsGrp.userData.camFade='stairs'
  for(const m of stairsGrp.children)m.castShadow=false
  fadeGroups.add(stairsGrp)
  // 2nd-floor mezzanine balustrade & loft driven directly from shared/bloomCafeManifest.json!
  const southRailW=Math.min(CAFE_INNER.eastX-.03,CAFE_STAIR.maxX)-CAFE_STAIR.railX
  for(let bi=0;bi<=16;bi++)p.box(dark,CAFE_STAIR.railX,4.88,CAFE_STAIR.startZ-bi*.4,.04,.96,.04)
  p.box(oak,CAFE_STAIR.railX,5.36,stMidZ,.08,.08,stSpan+.1)
  p.box(oak,CAFE_STAIR.railX+southRailW/2,5.36,CAFE_STAIR.startZ,southRailW,.08,.08)
  addRug(p,1.6,CAFE_UPPER_Y,-6.2,7.6,2.8,'#1d4b44')
  addRug(p,-1.2,CAFE_UPPER_Y,-11.4,3.4,5.4,'#6e2f34')
  addRug(p,3.2,CAFE_UPPER_Y,-11.4,3.2,5.6,'#1d4b44')
  addRug(p,.9,CAFE_UPPER_Y,-15.9,6.8,2.8,'#6e2f34')
  for(const s of CAFE_UPPER_SETUPS){
    addChairSetup(p,fadeGroups,s.id,s.x,CAFE_UPPER_Y,s.z,s.seats,seatHex(s.colors[0]),seatHex(s.colors[1]),CAFE_UPPER_CEIL_Y,s.drop)
  }
  for(const fx of CAFE_UPPER_FIXTURES){
    if(fx.kind==='sofa')addSofaNook(p,fx.x,CAFE_UPPER_Y,fx.z,fx.color==='coral'?'#9b4930':enamel,fx.color==='coral'?'#f4d7ac':'#e7a4a8')
    else if(fx.kind==='bookcase'){
      p.box(oak,fx.x,5.48,fx.z,fx.w-.05,2.2,fx.d-.06)
      for(const sy of [4.85,5.38,5.9,6.42])p.box(dark,fx.x,sy,fx.z+.05,fx.w-.15,.06,fx.d-.10)
    }
  }
  floorLighting(p)
  plants.finish(p)
  const room=assemble(p)
  for(const m of room.children)m.castShadow=false
  room.add(fadeGroups)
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
    {room&&lit&&<pointLight position={[2.65,2.97,-8.21]} intensity={11} distance={7.5} decay={1.8} color="#ffd5a0"/>}
  </>
}


