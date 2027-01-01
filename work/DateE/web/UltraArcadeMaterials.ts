import {CanvasTexture,MeshStandardMaterial,NoColorSpace,RepeatWrapping,SRGBColorSpace,
  type BufferGeometry,type Texture} from 'three'

// The Blender kit projects UVs in metres. The scans contain 15 cobble courses
// and 12 roof courses respectively. One doorway measures 1.22 m across.
const surfaces={
  paving:[5,5,.82],
  plaster:[3.2,3.2,.38],
  tile:[6.4,4.32,.76],
  stucco:[2,2,.46]
} as const
type Surface=keyof typeof surfaces
const names=Object.keys(surfaces) as Surface[]
export const arcadeMaps=names.flatMap(name=>['color','normal','arm'].map(kind=>
  '/models/arcade/'+name+'-'+kind+'.png'))

export function dressSurface(m:MeshStandardMaterial,name:Surface,textures:Texture[]){
  const [width,height,relief]=surfaces[name]
  const start=names.indexOf(name)*3
  const [color,normal,packed]=textures.slice(start,start+3)
  for(const map of [color,normal,packed]){
    map.flipY=false
    map.colorSpace=map===color?SRGBColorSpace:NoColorSpace
    map.wrapS=map.wrapT=RepeatWrapping
    map.repeat.set(1/width,1/height)
    map.anisotropy=name==='paving'?8:4
  }
  m.map=color
  m.normalMap=normal
  m.normalScale.set(relief,-relief) // OpenGL data on glTF's inverted V axis
  m.aoMap=m.roughnessMap=packed
  m.roughness=1
  m.metalness=0 // packed blue is height
  m.aoMapIntensity=.85
}

// Blender MCP measured 12 overlapping courses per scan and a common +Z
// projection on both slopes. Project downhill from the ridge, aligning the
// courses with the 36 cm battens, and continue the scan across the 3.2 m bays.
export function roofPanel(source:BufferGeometry,outer:boolean){
  const geometry=source.clone()
  const {position,normal,uv}=geometry.attributes
  for(let i=0;i<position.count;i++){
    if(normal.getY(i)<.9)continue // retain the fascia, lip and underside UVs
    const slope=normal.getZ(i)<0?-1:1
    uv.setXY(i,position.getX(i)+(outer?3.2:0),slope*position.getZ(i))
  }
  return geometry
}

export function roomStyle(seed:number,x:number,floor:number){
  let k=Math.imul(seed^Math.round(x*10),0x45d9f3b)^Math.imul(floor,0x119de1f3)
  k=Math.imul(k^(k>>>16),0x45d9f3b)
  k^=k>>>16
  return {curtain:k&3,lit:floor===0||!!(k&4),shutters:!!(k&24),flowers:!!(k&96),lampLeft:!!(k&128)}
}

// Draw inside the existing recess. These maps are shared by windows of the
// same style, independent of how often the player moves past the shop.
export function roomMaterial(style:ReturnType<typeof roomStyle>,glow:number,display:string){
  const {lit,lampLeft,curtain}=style
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')!
  const wall=c.createLinearGradient(0,0,0,256)
  wall.addColorStop(0,lit?'#603737':'#162330')
  wall.addColorStop(.58,lit?'#edaf69':'#586274')
  wall.addColorStop(1,lit?'#7c4936':'#1f2c3d')
  c.fillStyle=wall
  c.fillRect(0,0,256,256)
  if(!lampLeft){c.translate(256,0);c.scale(-1,1)}
  const rect=(color:string,x:number,y:number,w:number,h:number)=>{
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  // Recessed shelves, books and a brass pendant with a pool of light.
  const oval=(x:number,y:number,w:number,h:number,color:string,angle=0)=>{
    c.fillStyle=color
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,2*Math.PI)
    c.fill()
  }
  if(display==='Posy'||(display==='home'&&curtain===1)){
    rect('#714538',130,170,95,9)
    for(const x of [151,190]){
      for(let i=-2;i<=2;i++){
        oval(x+i*7,126+Math.abs(i)*9,7,23,i%2?'#325e42':'#66874c',i*.39)
        oval(x+i*8,93+Math.abs(i)*10,9,9,i%2?'#f4bc8b':'#bd5155')
        oval(x+i*8,93+Math.abs(i)*10,3,3,'#fce893')
      }
      rect('#b15a3c',x-13,149,26,21)
      rect('#e49b6b',x-16,146,32,7)
    }
  }else if(display==='Hearth'){
    for(const y of [112,152,192]){
      rect('#593631',126,y,100,6)
      for(const x of [144,174,204]){
        oval(x,y-10,15,10,'#ae5e27')
        oval(x,y-13,13,7,'#efb455')
        for(const k of [-5,1,7])oval(x+k,y-15,1.5,5,'#ffe2a7',.5)
      }
    }
  }else if(display==='home'&&curtain>=2){
    rect('#593532',138,77,68,78)
    rect('#e6be80',143,82,58,68)
    rect(lit?'#ae6952':'#637888',148,87,48,58)
    oval(163,104,8,8,'#ffdc94')
    oval(180,131,16,11,'#3b5a53')
    rect('#4b3740',131,177,88,46)
    rect('#795057',136,181,78,16)
    oval(175,188,3,3,'#e6be80')
  }else{
    rect('#392a32',146,76,78,136)
    for(let row=0;row<4;row++){
      const y=107+row*31
      for(let i=0;i<8;i++){
        const h=12+((row*5+i*7+curtain)%14)
        rect(['#905446','#bb9053','#456061','#683e36'][(i+row+curtain)%4],151+i*8,y-h,6,h)
      }
      rect('#876148',145,y,80,4)
    }
  }
  rect('#422931',77,0,3,72)
  if(lit){
    const pool=c.createRadialGradient(79,89,4,79,89,82)
    pool.addColorStop(0,'#fff8b7')
    pool.addColorStop(1,'#ffb34b00')
    c.fillStyle=pool
    c.fillRect(0,0,164,175)
  }
  c.beginPath()
  c.arc(79,86,25,Math.PI,2*Math.PI)
  c.fillStyle=lit?'#fff1bb':'#82736a'
  c.fill()
  rect('#50322f',28,182,110,9)
  rect('#50322f',46,190,7,66)
  rect('#50322f',122,190,7,66)
  for(let edge=0;edge<2;edge++){
    c.save()
    if(edge){c.translate(256,0);c.scale(-1,1)}
    const w=42+curtain*8+edge*7
    for(let i=0;i<6;i++){
      const x=w*(1-i/6)
      c.fillStyle=i%2?'#392839':['#af604b','#4c787a','#997449','#855069'][curtain]
      c.beginPath()
      c.moveTo(0,0)
      c.lineTo(x,0)
      c.quadraticCurveTo(x*.32,138,x*.87,256)
      c.lineTo(0,256)
      c.fill()
    }
    c.restore()
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.flipY=false
  // Window glow panel spans x = +/-1.035 and y = 0.66..2.60.
  map.repeat.set(1/2.07,1/1.94)
  map.offset.set(.5,1.60/1.94)
  return new MeshStandardMaterial({name:'Arc_glow',map,emissiveMap:map,emissive:0xffffff,
    emissiveIntensity:lit ? .38+glow*1.45 : .12,roughness:.42})
}

// A single emissive mask projects warm light onto the two plaster piers.
// It reuses their metre UVs and adds no point lights or shadow passes.
export function lampWash(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')!
  for(const x of [39,217]){
    const pool=c.createRadialGradient(x,118,0,x,118,58)
    pool.addColorStop(0,'#ffbd69')
    pool.addColorStop(.32,'#d07832')
    pool.addColorStop(1,'#000000')
    c.fillStyle=pool
    c.fillRect(x-58,60,116,116)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.flipY=false
  map.repeat.set(1/3.2,1/3.6)
  map.offset.set(.5,1-1/3.6)
  return map
}
