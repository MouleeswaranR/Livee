import {Painter} from './geometry'
import type {Venue} from '../shared/promenade'

const cream='#ffecc6',timber='#713d2c',bronze='#bf753a',leaf='#49804b'
const petal=['#e84754','#ff9374','#ffdb65',cream]
const covers=['#3d6b74','#bc483d','#a97435','#587644','#7d4158']

// Local metres, looking towards the shop from the positive Z approach.
export function shopDetails(p:Painter,v:Venue){
  const {width:w,accent,name}=v
  if(!w)return
  const cafe=name.includes('Café')||name==='Indian Garden'||name==='Bakery'
  const study=['Library','Bookstore Café','University'].includes(name)
  const shop=name==='Flower Shop'||name==='Boutique'||name==='Post Office'
  const mountain=name==='Forest Cabin'||v.district[0]==='d10_adventure'
  const apt=w===22&&v.levels===10
  const sides=[-1,1]
  for(const s of sides){
    // Sconce bracket, cap, finial and glazed lantern.
    const x=s*1.34
    p.box(timber,x,2.48,.36,.2,.36,.75)
    p.box(bronze,x,2.73,.62,.09,.084,.66)
    p.box('!#ffdb81',x,2.34,.83,.24,.44,.24)
    for(const t of sides){
      p.box(timber,x+t*.13,2.34,.97,.035,.49,.035)
      p.box(timber,x,2.34+t*.24,.83,.33,.064,.34)
    }
    p.part('cone',bronze,x,2.67,.83,.44,.21,.43)
    if(mountain){
      for(let j=0;j<10;j++){
        const u=s*(w*.5-.31)
        p.box(j%2?timber:'#ac6741',u,.41+j*.31,.28,.67,.29,.52)
        p.tube('#d7995a',u,.41+j*.31,.57,.28,.08,.28,Math.PI/2)
      }
    }
    if(apt){
      for(let k=0;k<3;k++){
        const u=s*(3.42+.43*k)
        for(let j=0;j<4;j++){
          p.box('#264443',u,1.1+j*.34,.44,.406,.318,.22)
          p.box('#e3ad65',u,1.17+j*.34,.567,.28,.045,.04)
          p.box(cream,u,1.05+j*.34,.567,.15,.059,.04)
        }
      }
      for(let j=0;j<5;j++)p.box(j%2?timber:bronze,s*2.6,3.24+j*.067,2.31,.36,.06,.38)
    }
    if(name==='Post Office'){
      p.box('#9b2536',s*2.67,1.12,.48,.82,1.56,.47)
      p.box('#ffe1ac',s*2.67,1.38,.75,.63,.23,.08)
      p.box(timber,s*2.67,1.4,.81,.52,.08,.04)
      p.part('cone','#bf293c',s*2.67,2.03,.48,1.04,.33,.72)
    }
  }
  if(apt){
    p.box('#2f4d43',0,3.22,2.39,3.3,.45,.1)
    p.sign('Homes 001 – 200',cream,0,3.22,2.46,2.82,.36)
  }
  if(cafe||shop||mountain||study){
    // Tiled hood with exposed rafters above the entrance.
    for(let j=-10;j<=10;j++){
      const x=j*.275
      p.box(j%3===0?'#b34f31':mountain?'#593537':'#cc603d',x,4.38,.65,.28,.15,1.59,.22)
      p.tube(mountain?timber:'#a34025',x+.11,4.49,.65,.105,1.62,.105,1.79)
      if(j%4===0)p.box(timber,x,4.15,.41,.14,.29,.88,.25)
    }
    p.box(timber,0,4.13,1.37,5.92,.13,.14)
  }
  const count=Math.floor(w/2.7)
  for(let i=0;i<count;i++){
    const x=w*((i+.5)/count-.5)
    if(Math.abs(x)<1.8)continue
    if(study||cafe||shop){
      p.box(timber,x,2.12,.29,1.97,1.83,.22)
      p.box('#f5b878',x,2.12,.43,1.79,1.63,.064)
      for(let shelf=0;shelf<2;shelf++){
        const y=1.59+shelf*.59
        p.box(timber,x,y,.57,1.92,.086,.38)
        if(study){
          for(let j=0;j<10;j++){
            const u=x-.77+j*.17,h=.31+.06*((j+2*i+shelf)%4)
            p.box(covers[(j+i+shelf)%5],u,y+h/2+.04,.592,.142,h,.21)
            p.box(cream,u,y+.12,.706,.126,.031,.018)
          }
        }else if(name==='Bakery'){
          for(let j=-2;j<=2;j++){
            const u=x+j*.33
            p.ball('#bd6126',u,y+.16,.59,.32,.22,.25)
            for(const k of [-1,0,1])p.box('#f5c280',u+.07*k,y+.238,.65,.025,.082,.059,0,0,.46)
          }
        }else if(name==='Flower Shop'||name==='Indian Garden'){
          for(let j=-2;j<=2;j++){
            const u=x+j*.32
            p.tube(accent,u,y+.167,.61,.231,.262,.231)
            for(let k=-1;k<=1;k++){
              p.leaf(leaf,u+.081*k,y+.345,.62,.18,.21,.18)
              p.leaf(petal[(j+3+k+shelf)%4],u+.102*k,y+.45,.66,.18,.17,.18)
            }
          }
        }else{
          for(let j=-2;j<=2;j++){
            const u=x+.32*j
            p.tube(j%2?accent:cream,u,y+.159,.59,.201,.224,.201)
            p.tube(bronze,u,y+.286,.59,.218,.041,.218)
          }
        }
      }
      for(const u of [-.89,0,.89])p.box(timber,x+u,2.18,.79,.063,1.63,.064)
      p.box(timber,x,2.81,.79,1.85,.076,.076)
    }
    if(name==='Japanese Café'){
      p.ball('#df422e',x,2.48,1.24,.48,.8,.48)
      for(let t=-2;t<=2;t++)p.tube(timber,x,2.48+t*.166,1.24,.5-.044*t*t,.03,.5-.044*t*t)
    }
    if(name==='Art Gallery'||name==='Music Studio'){
      p.box(timber,x,2.08,.49,1.72,1.77,.171)
      p.box('#fff3d9',x,2.08,.59,1.55,1.59,.06)
      for(let j=-2;j<=2;j++)p.box(covers[j+2],x+j*.25,2.08,.65,.19,.53+.63*Math.abs(Math.sin(i+j)),.04,0,0,j*.1)
    }
  }
}
