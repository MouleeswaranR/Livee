import type {Crown} from './canopies'
import * as T from 'three'
import type {Avatar} from '../shared/city'
import {skinColors,outfits} from './draft'

const shapes = {
  box:new T.BoxGeometry(), ball:new T.SphereGeometry(.5,16,12),
  leaf:new T.DodecahedronGeometry(.5), tube:new T.CylinderGeometry(.5,.5,1,24),
  cone:new T.CylinderGeometry(.12,.5,1,12)
}
type Shape = keyof typeof shapes
// Instance repeated forms by geometry and material, with one paint per item.
export class Painter {
  constructor(private surface?:(color:string)=>string){}

  group=new T.Group()
  crowns:Crown[]=[]
  parts=new Map<string,{matrix:T.Matrix4;color:T.Color}[]>()
  part(shape:Shape, color:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0){
    const key=shape+(color.startsWith('!')?'Lit':this.surface?.(color)??'')
    if(!this.parts.has(key))this.parts.set(key,[])
    const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz))
    matrix.scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
    this.parts.get(key)!.push({matrix,color:new T.Color(color.replace('!',''))})
  }
  box=this.part.bind(this,'box')
  ball=this.part.bind(this,'ball')
  tube=this.part.bind(this,'tube')
  leaf=this.part.bind(this,'leaf')
  rod(c:string,a:number[],b:number[],width:number){
    const start=new T.Vector3(...a),end=new T.Vector3(...b)
    const mid=start.clone().lerp(end,.5)
    const angle=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0,1,0),end.clone().sub(start).normalize()))
    this.tube(c,mid.x,mid.y,mid.z,width,start.distanceTo(end),width,angle.x,angle.y,angle.z)
  }
  sign(text:string,ink:string,x:number,y:number,z:number,w:number,h:number,font='Georgia'){
    const canvas=document.createElement('canvas')
    canvas.width=2048
    canvas.height=Math.ceil(2048*h/w)
    const ctx=canvas.getContext('2d')!
    ctx.shadowColor='rgba(40,22,16,0.45)'
    ctx.shadowBlur=12
    ctx.shadowOffsetY=5
    ctx.fillStyle=ink
    ctx.font='bold '+canvas.height*.78+'px '+font
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(text,1024,canvas.height*.54,1980)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=16
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true}))
    mesh.position.set(x,y,z)
    this.group.add(mesh)
  }
  finish(){
    this.group.userData.crowns=this.crowns
    for(const [name,batch] of this.parts){
      const lit=name.endsWith('Lit')
      const material=lit?new T.MeshBasicMaterial():new T.MeshStandardMaterial({roughness:.95})
      const [shape,surface]=name.replace('Lit','').split(':')
      if(surface)material.name=surface
      const mesh=new T.InstancedMesh(shapes[shape as Shape],material,batch.length)
      batch.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      mesh.castShadow=mesh.receiveShadow=!lit
      this.group.add(mesh)
    }
    return this.group
  }
}

export function visitor(avatar:Avatar){
  const p=new Painter()
  const hair='#422738',skin=skinColors[avatar.Complexion],coral=avatar.Preset===1?'#446d92':avatar.Preset===2?'#482643':outfits[avatar.Outfit],jeans='#344363',cream='#fff0cd'
  p.ball(coral,0,.96,0,.72,.8,.49)
  p.tube(coral,0,.74,0,.65,.12,.48)
  p.ball(coral,0,1.22,.085,.82,.32,.62)
  p.ball(skin,0,1.54,0,[.69,.62,.76][avatar.Face],[.72,.81,.71][avatar.Face],.68)
  if(avatar.Face===2)p.box(skin,0,1.48,0,.61,.43,.42)
  p.ball('#9d4847',0,1.403,-.315,.115,[.04,.018,.09][avatar.Expression],.042)
  if(avatar['Facial hair'])p.ball(hair,0,1.46,-.338,.24,.055,.047)
  if(avatar['Facial hair']===2)p.ball(hair,0,1.324,-.225,.51,.183,.18)
  if(avatar.Jewelry){
    const metal=avatar.Jewelry===1?'#ffd957':'#dee5ef'
    for(const side of [-1,1])p.rod(metal,[side*.19,1.21,-.24],[0,1,-.26],.033)
    p.ball(metal,0,1,-.26,.1,.13,.039)
  }
  if(avatar['Mobility aid']===1)p.rod('#8c5946',[.44,.72,.01],[.5,.01,-.13],.065)
  if(avatar['Mobility aid']===2){
    p.box('#294655',0,.62,.07,.84,.13,.76)
    p.box('#294655',0,.88,.47,.84,.58,.13)
    for(const side of [-1,1]){
      p.tube('#303342',side*.485,.412,.14,.82,.1,.82,0,0,Math.PI/2)
      p.tube('#bcc7d4',side*.545,.412,.14,.65,.021,.65,0,0,Math.PI/2)
      p.tube('#303342',side*.36,.132,-.39,.26,.085,.26,0,0,Math.PI/2)
    }
  }
  if(avatar.Accessory===1)p.box('#473347',0,1.56,-.355,.55,.032,.036)
  for(const s of [-1,1]){
    p.ball(skin,s*.335,1.5,0,.13,.19,.13)
    if(avatar.Accessory===0)p.ball('#ffda83',s*.36,1.435,-.012,.07,.09,.07)
    if(avatar.Accessory===1)p.ball('#473347',s*.153,1.54,-.345,.22,.148,.056)
    p.ball('#291b2c',s*.14,1.54,-.315,.06,.085,.045)
    if(avatar.Hair!==3)p.ball(hair,s*.28,1.7,-.15,.2,.32,.24)
    p.ball('#60382f',s*.215,1,.232,.083,.54,.08)
  }
  if(avatar.Hair!==3){
    p.ball(hair,0,1.77,.045,.79,.48,.79)
    p.ball(hair,0,1.64,.183,.73,.48,.56)
  }
  if(avatar.Hair===0){
    for(let i=0;i<7;i++)p.ball(hair,Math.cos(i*1.3)*.165,2.08+.06*Math.cos(i*2),.16+Math.sin(i*1.3)*.15,.34,.34,.34)
    p.tube('#ffbc53',0,1.991,.14,.42,.09,.4)
  }
  if(avatar.Hair===1)for(let i=0;i<14;i++)p.ball(hair,.32*Math.cos(i),1.84+.07*Math.sin(5*i),.32*Math.sin(i),.34,.36,.36)
  p.ball('#a75132',0,.954,.29,.54,.61,.28)
  p.box('#dc8136',0,.9,.34,.46,.35,.18)
  p.ball('#ffb447',0,1.077,.36,.5,.3,.21)
  p.ball('#fff1bc',0,1.025,.466,.07,.07,.025)
  p.sign('♥',cream,0,.87,.436,.21,.18)
  const body=p.finish(),limbs:{s:number;a:T.Group;l:T.Group}[]=[]
  for(const s of [-1,1]){
    const arm=new Painter(),leg=new Painter()
    arm.ball(coral,0,-.22,0,.252,.59,.29)
    arm.ball(skin,0,-.49,0,.17,.24,.21)
    if(avatar.Tattoo&&s===1)arm.sign(avatar.Tattoo===1?'★':'♥','#352843',0,-.5,.111,.136,.13)
    leg.tube(jeans,0,-.235,0,.295,.53,.31)
    leg.ball(jeans,0,-.46,0,.294,.16,.31)
    leg.ball(cream,0,-.577,-.044,.303,.215,.45)
    leg.box('#d69b77',0,-.65,-.05,.28,.062,.401)
    const a=arm.finish(),l=leg.finish()
    a.position.set(s*.349,1.171,0);a.rotation.z=s*(avatar.Gesture===2||avatar.Gesture===1&&s===1?2.44:.12)
    l.position.set(s*.166,.69,0)
    body.add(a,l)
    limbs.push({s,a,l})
  }
  body.scale.set([1,.84,1.18][avatar.Build],[1,.88,1.11][avatar.Height],1)
  function animate(time:number,moving:boolean){
    const pace=[1,.68,1.36][avatar.Walk]
    const swing=moving?Math.sin(time*pace)*.49:0
    const seated=avatar['Mobility aid']===2
    for(const {s,a,l} of limbs){
      a.rotation.x=s*swing*(seated?.28:1)
      l.rotation.x=seated?1.16:-s*swing
    }
    return seated?0:Math.abs(swing)*.08
  }
  return {body,animate,speed:avatar.Walk===1?.76:avatar.Walk===2?1.21:1}
}
