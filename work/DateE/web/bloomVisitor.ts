import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type {Avatar} from '../shared/city'
import {outfits,skinColors} from './draft'
import {Painter,visitor} from './geometry'

const zip='#ebb671',leather='#653222',denim='#283449',hair='#301d23'
const brass=(color:string)=>color===zip?':brass':''

// Rings describe the half-width, depth and centre of each cross section.
type Ring=[number,number,number,number?]
function tailor(p:Painter,color:string,x:number,rings:Ring[]){
  const points:number[]=[],faces:number[]=[]
  const steps=24
  for(const [i,[y,w,d,z=0]] of rings.entries()){
    for(let j=0;j<steps;j++){
      const t=j*2*Math.PI/steps
      points.push(x+w*Math.sin(t),y,z+d*Math.cos(t))
      const a=i*steps+j,b=i*steps+(j+1)%steps
      if(i)faces.push(a-steps,b-steps,a,b-steps,b,a)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(faces);g.computeVertexNormals()
  const m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.84}))
  m.castShadow=m.receiveShadow=true
  p.group.add(m)
}

function pack(p:Painter){
  function panel(color:string,y:number,z:number,w:number,h:number,d:number,r:number){
    const m=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,r),new T.MeshStandardMaterial({color,roughness:.52}))
    m.castShadow=m.receiveShadow=true
    m.position.set(0,y,z)
    p.group.add(m)
  }
  panel(leather,1.16,.182,.382,.456,.197,.071)
  panel('#aa5531',1.16,.201,.37,.44,.18,.062)
  panel('#cb793d',1.28,.251,.367,.189,.111,.055)
  panel('#904029',1.059,.285,.312,.158,.068,.024)
  p.box(zip,0,1.109,.32,.282,.008,.006)
  p.box(zip,.09,1.091,.324,.015,.041,.008,0,0,-.24)
  p.box(leather,0,1.219,.311,.055,.114,.016)
  p.tube(zip,0,1.188,.325,.029,.011,.029,Math.PI/2)
  for(let i=-9;i<=9;i++){
    p.box('#edbc7d',i*.015,1.218,.307,.008,.004,.002)
    p.box('#e6a674',i*.015,1.008,.32,.008,.004,.002)
  }
  for(const s of [-1,1]){
    p.rod(leather,[s*.144,1.29,.155],[s*.173,1.417,0],.047)
    p.rod(leather,[s*.172,1.416,.01],[s*.153,1.362,-.118],.048)
    p.rod(leather,[s*.153,1.362,-.118],[s*.136,1.27,-.143],.047)
    p.rod(leather,[s*.136,1.27,-.143],[s*.173,1.092,-.083],.047)
    p.rod(leather,[s*.173,1.092,-.083],[s*.183,1.014,.068],.045)
    p.rod(leather,[s*.188,1.008,.064],[s*.151,1.06,.2],.042)
    p.box(zip,s*.186,1.055,.123,.021,.044,.039)
  }
}

export function portrait(a:Avatar){
  const p=new Painter(brass),skin=skinColors[a.Complexion]
  const jacket=a.Preset===1?'#446d92':a.Preset===2?'#482643':outfits[a.Outfit]
  tailor(p,jacket,0,[[.852,0,0],[.861,.193,.13],[.91,.195,.13],[.94,.213,.133],[.96,.192,.132],
    [1.01,.19,.126],[1.035,.181,.124],[1.08,.189,.129],[1.24,.225,.147,-.009],[1.337,.25,.136],
    [1.385,.226,.113],[1.437,.102,.086],[1.438,0,0]])
  p.ball(jacket,0,1.386,.103,.419,.158,.256)
  p.tube(skin,0,1.481,0,.155,.211,.152)
  p.rod('#743c37',[0,.918,-.133],[0,1.24,-.159],.012)
  p.rod('#743c37',[0,1.24,-.159],[0,1.375,-.127],.012)
  p.box(zip,0,1.345,-.139,.014,.032,.012)
  const width=[.14,.128,.147][a.Face]
  tailor(p,skin,0,[[1.466,0,0,-.073],[1.479,.057,.071,-.071],[1.526,width*.77,.117,-.032],
    [1.605,width,.143,-.01],[1.708,width,.139,.004],[1.778,.098,.09],[1.803,0,0]])
  p.ball(skin,0,1.597,-.143,.035,.06,.047)
  p.ball(skin,0,1.581,-.157,.037,.025,.029)
  for(let j=-5;j<=5;j++){
    const curve=j*j/25
    p.ball('#8d3835',j*.008,1.535+(a.Expression===1?0:.011*curve),-.148+.008*curve,.012,[.011,.007,.024][a.Expression]*(1-.55*curve),.009)
  }
  if(a['Facial hair'])p.ball(hair,0,1.56,-.153,.097,.02,.017)
  if(a['Facial hair']===2)p.ball(hair,0,1.498,-.099,.178,.076,.111)
  if(a.Accessory===1)p.box(hair,0,1.63,-.159,.165,.008,.008)
  for(const s of [-1,1]){
    p.ball(skin,s*width,1.597,.003,.041,.072,.039)
    if(!a.Accessory)p.tube(zip,s*width,1.556,0,.035,.009,.035,Math.PI/2)
    p.ball('#fff0df',s*.058,1.628,-.139,.055,.024,.011)
    p.ball(hair,s*.058,1.628,-.145,.021,.023,.008)
    p.ball('!#ffecd3',s*.058-.004,1.631,-.15,.005,.005,.004)
    p.ball(hair,s*.059,1.659,-.134,.066,.009,.013,0,0,-s*.085)
    if(a.Accessory===1)p.ball('#312638',s*.061,1.626,-.154,.101,.069,.02)
    p.rod('#ffe8cc',[s*.061,1.406,-.126],[s*.079,1.24,-.164],.007)
    if(a.Jewelry)p.rod(a.Jewelry===1?zip:'#eeeef3',[s*.096,1.38,-.11],[0,1.19,-.16],.009)
  }
  if(a.Hair!==3){
    p.ball(hair,0,1.725,.018,.319,.233,.342)
    p.ball(hair,0,1.645,.1,.288,.264,.185)
    for(let i=-9;i<=9;i++){
      p.ball(i%3?'#40252b':'#583432',i*.012,1.708,.084,.075,.254,.239,0,0,-i*.028)
      if(a.Hair===1)p.ball(hair,.149*Math.cos(i),1.769+Math.cos(i*3)*.032,.139*Math.sin(i),.107,.133,.119)
    }
    if(!a.Hair){
      p.tube(zip,0,1.817,.098,.125,.036,.124,-.51)
      for(let i=0;i<14;i++)p.ball(i%3?hair:'#4a2a29',.058*Math.sin(i),1.871+.027*Math.cos(i),.116+.052*Math.cos(i),.133,.117,.126,i,.3,i*.7)
    }
  }
  if(a.Jewelry)p.ball(a.Jewelry===1?zip:'#eeeef3',0,1.19,-.168,.04,.05,.013)
  pack(p)
  const body=p.finish()
  const limbs=[-1,1].map(s=>{
    const sleeve=new Painter(),leg=new Painter(),shin=new Painter()
    tailor(sleeve,jacket,0,[[-.523,0,0],[-.519,.066,.068,-.046],[-.465,.067,.071,-.042],
      [-.44,.084,.088,-.04],[-.409,.079,.073,-.029],[-.31,.092,.092,.007],[-.279,.081,.08,.017],
      [-.249,.098,.099,.012],[-.218,.087,.095],[-.086,.103,.098],[0,.099,.094],[.057,.072,.076],[.081,0,0]])
    sleeve.ball(skin,0,-.571,-.056,.111,.167,.113)
    sleeve.ball(skin,-s*.043,-.566,-.1,.042,.083,.05)
    if(s===1&&a.Tattoo)sleeve.sign(a.Tattoo===1?'★':'♥','#412837',0,-.56,.004,.069,.066)
    tailor(leg,denim,0,[[-.448,0,0],[-.412,.081,.088],[-.328,.087,.098],[-.136,.103,.111],[.01,.11,.125],[.092,0,0]])
    tailor(shin,denim,0,[[-.359,0,0],[-.356,.077,.082],[-.301,.073,.077],[-.29,.083,.089],
      [-.238,.071,.077],[-.117,.084,.093,.015],[0,.078,.087],[.064,0,0]])
    shin.ball('#f5dcc0',0,-.377,-.058,.169,.15,.303)
    shin.box('#703d2b',0,-.43,-.062,.149,.039,.257)
    shin.ball('#f9e9ce',0,-.409,-.066,.174,.062,.318)
    shin.box('#ab5a38',0,-.375,.075,.051,.074,.021)
    for(let j=0;j<3;j++)shin.box('#fffbed',0,-.311-j*.006,-.087-j*.026,.113,.017,.013)
    const arm=sleeve.finish(),thigh=leg.finish(),calf=shin.finish()
    thigh.add(calf)
    calf.position.y=-.4
    thigh.position.set(s*.107,.851,0)
    arm.position.set(s*.252,1.306,0)
    arm.rotation.z=s*(a.Gesture===2||a.Gesture===1&&s===1?2.48:.092)
    body.add(arm,thigh)
    return {s,arm,thigh,calf}
  })
  body.scale.set([1,.84,1.18][a.Build],[1,.88,1.11][a.Height],1)
  // Keep the silhouette in the shadow pass without redrawing tiny stitches and buckles.
  body.traverse(m=>{if(m instanceof T.InstancedMesh)m.castShadow=false})
  function animate(time:number,moving:boolean,seated=false){
    const t=time*[1,.68,1.36][a.Walk]
    const swing=moving?Math.sin(t)*.48:0
    for(const {s,arm,thigh,calf} of limbs){
      arm.rotation.x=seated?.55:s*swing*.72
      thigh.rotation.x=seated?1.48:-s*swing
      calf.rotation.x=seated?-1.48:moving?-.57*Math.max(0,s*Math.cos(t)):0
    }
    return Math.abs(swing)*.058
  }
  return {body,animate,speed:a.Walk===1?.76:a.Walk===2?1.21:1}
}

// Keep the plaza rig and its mobility equipment everywhere outside the café approach.
export function atBloom(x:number,z:number,centre=2){
  return Math.abs(x-centre)<7&&z>=-11.6&&z<7
}

export function bloomVisitor(a:Avatar){
  const base=visitor(a),body=new T.Group()
  body.add(base.body)
  let detail:ReturnType<typeof portrait>|undefined
  function animate(time:number,moving:boolean,close:boolean){
    if(close&&!a['Mobility aid']&&!detail){
      detail=portrait(a)
      body.add(detail.body)
    }
    if(detail)detail.body.visible=close
    base.body.visible=!detail||!close
    return detail&&close?detail.animate(time,moving):base.animate(time,moving)
  }
  return {body,animate,speed:base.speed}
}

