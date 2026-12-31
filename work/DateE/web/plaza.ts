import { Mesh, PlaneGeometry } from 'three'
import { Painter } from './geometry'
import { centralPaving } from './floors'
import type { Point,Scene } from '../shared/scene'
const cream='#ffeac2',wood='#894331',teal='#24595b',dark='#333143',brass='#ce8342'

// This scene must render before any external image or GLB finishes.
// Scale the UVs on each slab so the cached sandstone maps remain shared.
function paving(width:number,depth:number) {
  const geometry=new PlaneGeometry(width,depth)
  const uv=geometry.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width/2.4,uv.getY(i)*depth/2.4)
  return new Mesh(geometry,centralPaving())
}

export function buildWorld(scene:Scene) {
  const trees:Point[]=[]
  let seed=scene.seed
  const rand=()=> ((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const pick=(a:string[])=>a[Math.floor(rand()*a.length)]
  const p=new Painter(), facade=new Painter(), roof=new Painter()
  const {box,ball,tube,leaf}=p
  const cx=scene.entrance.x
  box('#c08e78',0,-.22,0,90,.35,90)
  const plazaCobble=paving(48,34)
  plazaCobble.rotation.x=-Math.PI/2
  plazaCobble.position.set(0,-.002,2)
  plazaCobble.receiveShadow=true
  p.group.add(plazaCobble)
  const cafeFloor=paving(10,7)
  cafeFloor.rotation.x=-Math.PI/2
  cafeFloor.position.set(cx,.04,-7.5)
  cafeFloor.receiveShadow=true
  p.group.add(cafeFloor)
  function flowers(x:number,y:number,z:number,w:number){
    box('#b76040',x,y+.22,z,w,.44,.64)
    box('#eb9360',x,y+.445,z,w+.08,.1,.74)
    for(let i=0;i<w*10;i++){
      const dx=x+(rand()-.5)*w, dz=z+(rand()-.5)*.55
      leaf(pick(['#48734b','#79a047','#569757']),dx,y+.59,dz,.48,.49,.49)
      ball(pick(['#ff4d68','#fff0cd','#ff9fad','#f7534f']),dx,y+.77+rand()*.15,dz,.166,.15,.17)
    }
  }
  function tree(x:number,z:number,h:number,pink:boolean){
    trees.push({x,z})
    tube('#bb795b',x,.21,z,2.35,.42,2.35)
    tube(cream,x,.429,z,2.45,.115,2.45)
    tube('#688451',x,.51,z,2.21,.09,2.21)
    tube(wood,x,h/2,z,.415,h,.42)
    for(let i=0;i<7;i++){
      const a=i*2.4, dx=Math.cos(a)*1.24,dz=Math.sin(a)*1.24
      p.rod(wood,[x,h*.49,z],[x+dx,h-.24,z+dz],.19)
    }
    for(let i=0;i<43;i++){
      const a=rand()*6.28,r=Math.sqrt(rand())*2.27
      const color=pink?pick(['#ff92a9','#ffb2ba','#f87c96','#ffccd0']):pick(['#99ac4f','#63934f','#b6bd54','#78ab69'])
      leaf(color,x+Math.cos(a)*r,h+1.55-r*.74+rand()*1.2,z+Math.sin(a)*r,1.5+rand(),1.35+rand(),1.63+rand())
    }
    for(let i=0;i<21;i++)leaf('#91ac52',x+Math.sin(i)*.89,.61,z+Math.cos(i)*.89,.52,.54,.53)
  }
  for(const o of scene.obstacles) {
    if(o.id.startsWith('tree'))tree(o.x,o.z,4.28,o.id!=='tree.back')
    if(o.id.startsWith('flowers'))flowers(o.x,0,o.z,o.width)
    if(o.id.startsWith('lamp')){
      const {x,z}=o
      tube(dark,x,1.62,z,.122,3.24,.122)
      tube(dark,x,.32,z,.28,.64,.28)
      for(const y of [.12,.7,2.94,3.12,3.81])tube(brass,x,y,z,y>3?.53:.28,.083,y>3?.53:.28)
      tube('!#fff8b6',x,3.46,z,.433,.69,.433)
      for(const a of [-1,1])for(const b of [-1,1])tube(dark,x+a*.169,3.46,z+b*.169,.04,.69,.04)
      p.part('cone',dark,x,4,z,.736,.36,.736)
      ball(brass,x,4.23,z,.17,.21,.17)
    }
  }
  const fx=-5.8
  for(const [y,w,h,c] of [[.15,4,.28,'#d58c69'],[.36,3.73,.4,'#efae87'],[.57,3.95,.18,cream],[.67,3.55,.035,'#53c9ce'],[1,.57,1,cream],[1.36,1.93,.2,'#ffcaa0'],[1.49,1.88,.08,'#57d7de'],[1.84,.34,.74,cream],[2.16,.97,.16,cream]] as const)tube(c,fx,y,-1,w,h,w)
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6
    for(let j=0;j<14;j++){
      const t=j/14,r=.85+.59*t
      ball('!#bff8eb',fx+Math.cos(a)*r,1.5+.22*t-1.07*t*t,-1+Math.sin(a)*r,.057,.098,.057)
    }
    ball('!#f4ffdc',fx+Math.cos(a)*1.5,.7,-1+Math.sin(a)*1.5,.22,.02,.09)
  }
  ball('#74e4dc',fx,2.37,-1,.19,.54,.19)
  for(let i=0;i<4;i++){
    box(wood,7.6,.53,2.55+i*.19,3,.13,.16)
    box(wood,7.6,.76+i*.173,2.49,3,.14,.12)
  }
  for(const x of [6.5,8.7])box(dark,x,.31,2.87,.13,.62,.73)

  // Front and upper floor can be hidden independently when the camera follows indoors.
  box('#f6c491',cx,.018,-7.5,10,.04,7)
  box('#dc7757',cx,2.2,-11,10,4.4,.32)
  for(const s of [-1,1]){
    box('#ec8965',cx+5*s,2.17,-7.5,.25,4.34,7)
    const x=cx+3*s
    facade.box('#ea8362',x,2.14,-4,4,4.28,.29)
    facade.box(teal,x,1.75,-3.82,3.39,2.77,.17)
    facade.box('#497270',x,1.8,-3.71,3.1,2.45,.06)
    for(let j=-1;j<=1;j++){
      const a=x+j*1.03
      facade.box('#ffca82',a,2.49,-3.666,.93,.76,.045)
      facade.box('#ffab69',a,1.49,-3.666,.93,1.075,.045)
      facade.box(wood,a,2.68,-3.63,.028,.44,.05)
      facade.part('cone',teal,a,2.43,-3.61,.45,.21,.23)
      facade.ball('!#fff7bd',a,2.29,-3.605,.26,.22,.07)
      facade.box(teal,a,1.02,-3.61,.075,1.84,.07)
    }
    for(const y of [.61,1.97,3.03])facade.box(teal,x,y,-3.578,3.33,.105,.14)
    for(const dx of [-1.83,1.83])facade.box(cream,x+dx,1.5,-3.7,.158,3,.2)
    facade.box(teal,cx+s*1.035,1.62,-3.88,.148,3.24,.48)
  }
  facade.box(teal,cx,3.56,-3.88,2.21,.78,.46)
  facade.box(cream,cx,3.13,-3.66,2.16,.09,.2)
  for(let i=0;i<23;i++){
    const x=cx+(i-11)*.455, c=i%2?'#fff2cb':'#dc4d41'
    facade.box(c,x,3.64,-3.31,.457,.125,1.59,.33)
    facade.box(c,x,3.305,-2.581,.457,.275,.093)
    facade.ball(c,x,3.187,-2.582,.456,.34,.097)
  }
  roof.box('#ef9467',cx,5.48,-7.5,10,2.91,7.05)
  for(const y of [4.11,6.85])roof.box(cream,cx,y,-7.5,10.46,.23,7.42)
  for(const dx of [-3.8,-1.9,0,1.9,3.8]){
    roof.box(cream,cx+dx,5.67,-3.925,1.44,1.95,.19)
    roof.box(teal,cx+dx,5.68,-3.816,1.18,1.72,.08)
    roof.box('#ffcc8a',cx+dx,5.66,-3.753,.986,1.48,.085)
    roof.box(teal,cx+dx,5.74,-3.69,1.11,.085,.06)
    roof.box(teal,cx+dx,5.74,-3.69,.085,1.65,.06)
    roof.box('#ac513f',cx+dx,4.94,-3.53,1.51,.33,.51)
    for(let i=0;i<10;i++)roof.leaf(i%3?'#68904b':'#ff6481',cx+dx+(rand()-.5)*1.4,5.17+rand()*.22,-3.44,.37,.34,.42)
  }
  for(let i=0;i<6;i++)roof.box(i%2?'#ad4840':'#be5148',cx,7.05+i*.216,-7.45,10.88-i*.23,.26,8.1-i*.95)
  roof.box('#974333',cx+3.4,8.03,-6.8,.89,1.76,.86)
  roof.box(cream,cx+3.4,8.94,-6.8,1.08,.21,1.03)
  facade.box('#ffcd7b',cx,4.35,-3.15,5.03,1.14,.28)
  facade.box('#204e50',cx,4.35,-2.992,4.91,1.024,.08)
  facade.sign('Bloom Café','#ffedba',cx,4.35,-2.934,4.31,.97)
  for(const s of [-1,1])facade.ball('!#ffde8f',cx+s*2.24,4.35,-2.93,.139,.139,.075)
  box(wood,cx+1.55,.684,-2.45,.85,1.26,.13)
  box('#244449',cx+1.55,.73,-2.369,.74,1.02,.06)
  p.sign('Coffee','#ffe6b0',cx+1.55,1.016,-2.315,.67,.25)
  p.sign('☕','#ffffff',cx+1.55,.695,-2.315,.57,.34,'Segoe UI Symbol')
  p.sign('♥','#ff9896',cx+1.55,.393,-2.315,.25,.18)
  box(wood,cx+3,.6,-8.6,3,1.2,1.2)
  box(cream,cx+3,1.22,-8.6,3.12,.1,1.32)
  // Interior fixtures stay on the existing counter and back wall.
  box(wood,cx,.49,-10.8,10,.94,.09)
  box(cream,cx,.99,-10.72,10,.08,.14)
  box(wood,cx,2.58,-10.77,3.95,1.85,.11)
  box(teal,cx,2.58,-10.69,3.8,1.7,.09)
  p.sign('Bloom Café','#fff3cf',cx,2.84,-10.63,3.1,.61)
  p.sign('COFFEE   •   TEA   •   CAKE','#ffc385',cx,2.26,-10.63,3,.32)
  for(const s of [-1,1]){
    const x=cx+s*3.32
    for(const y of [1.85,2.87]){
      box(wood,x,y,-10.6,2.25,.09,.47)
      for(let i=0;i<5;i++){
        const dx=x+(i-2)*.395
        tube([cream,'#e38b68',teal][i%3],dx,y+.255,-10.54,.29,.41,.29)
        tube(brass,dx,y+.49,-10.54,.31,.07,.31)
      }
    }
    tube(wood,x,3.96,-8.6,.036,.9,.036)
    p.part('cone',teal,x,3.44,-8.6,.85,.41,.85)
    ball('!#fff5bb',x,3.22,-8.6,.38,.33,.38)
    const cup=cx-2.7+s*.33
    tube(cream,cup,1.13,-6,.21,.22,.21)
    tube('#632f23',cup,1.243,-6,.175,.012,.175)
    ball(cream,cup+s*.118,1.135,-6,.09,.11,.05)
  }
  for(let i=0;i<8;i++)box('#aa5536',cx+1.7+i*.37,.66,-7.98,.3,.99,.045)
  box(teal,cx+3.55,1.67,-8.61,1.14,.8,.65)
  box(brass,cx+3.55,1.83,-8.25,1.2,.2,.1)
  tube(cream,cx+3.55,1.42,-8.17,.26,.25,.26)
  tube('#fcbd85',cx+2.09,1.49,-8.6,.45,.43,.45)
  for(let i=0;i<9;i++)leaf(i%2?'#538751':'#95b256',cx+2.09+Math.sin(i)*.2,1.82,-8.6+Math.cos(i)*.2,.25,.6,.24,0,i,i*.57)
  for(const a of scene.seats){
    tube(wood,a.x,.34,a.z,.49,.66,.49)
    tube(teal,a.x,.69,a.z,.72,.155,.72)
  }
  tube(wood,cx-2.7,.46,-6,.2,.92,.2)
  tube(cream,cx-2.7,.948,-6,1.19,.125,1.19)
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,x=23*Math.cos(a),z=23*Math.sin(a)
    const h=4+rand()*7
    const paint=pick(['#ef967c','#eaba87','#c19299','#88b4ad','#f4b758'])
    box(paint,x,h/2,z,5.1,h,5.1)
    box(cream,x,h,z,5.36,.32,5.36)
    for(let j=1;j<h-1;j+=2.35)for(const k of [-1.51,0,1.51]){
      const c=pick(['#735369','#efd096','#956878'])
      box(c,x+k,j+.38,z-Math.sign(z)*2.57,.92,1.52,.11)
      box(c,x-Math.sign(x)*2.57,j+.38,z+k,.11,1.52,.92)
    }
    if(i%2===0)tree(x*.68,z*.68,3+rand()*2,i%6===0)
  }
  for(const side of [-1,1]){
    const point=(i:number)=>[cx+side*(5+i*.64),5.73-1.34*Math.sin(i/15*Math.PI),-3.78+i*.33]
    for(let i=0;i<15;i++){
      const [x,y,z]=point(i)
      p.rod(dark,point(i),point(i+1),.033)
      tube(dark,x,y-.08,z,.074,.17,.074)
      ball('!#fffbc5',x,y-.22,z,.177,.218,.177)
    }
  }
  for(let i=0;i<270;i++){
    const x=rand()*24-12,z=rand()*18-8
    if(Math.abs(x)<3 && rand()<.65)continue
    ball(pick(['#ff8290','#fca8a1','#ffdcac']),x,.011,z,.11,.019,.06,0,rand()*6)
  }
  return {ground:p.finish(),front:facade.finish(),top:roof.finish(),trees}
}
