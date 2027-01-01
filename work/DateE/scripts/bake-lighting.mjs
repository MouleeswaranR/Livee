// Offline wall/ceiling form-factor approximation. No sun, camera, or shadows.
// Run from the desktop project with node scripts/bake-lighting.mjs.
import {Buffer} from 'node:buffer'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import {Color} from 'three'
import {lamps} from '../web/ultraLight.ts'

const width=384, height=192 // 8 samples per metre, two storeys stacked vertically
const pixels=Buffer.alloc(width*height*2*3)
for(const name of ['bloomCafe','roseBakery','folioTea']){
  const room=JSON.parse(readFileSync('shared/'+name+'Manifest.json','utf8'))
  const {westX:w,eastX:e,northZ:n,southZ:s}=room.innerWalls
  const c=Math.cos(room.yaw||0),t=Math.sin(room.yaw||0)
  function local(x,z){
    if(room.yaw===undefined)return [x,z]
    const dx=x-room.origin.x,dz=z-room.origin.z
    return [dx*c-dz*t,dx*t+dz*c]
  }
  for(const level of [0,1]){
    const floor=level?room.dimensions.upperY:room.dimensions.groundY
    const top=level?room.dimensions.upperCeilY:room.dimensions.ceilingH
    const sources=lamps.flatMap(([x,y,z,power,,color])=>{
      const [a,b]=local(x,z)
      if(y<floor||y>=top||a<w||a>e||b<n||b>s)return []
      return [{a,b,y,power,rgb:new Color(color).toArray()}]
    })
    if(!sources.length)throw Error('No fixtures in '+name+' floor '+level)
    const patches=[]
    function patch(x,y,z,nx,ny,nz,area){
      const radiance=[0,0,0]
      for(const l of sources){
        const dx=l.a-x,dy=l.y-y,dz=l.b-z
        const r2=dx*dx+dy*dy+dz*dz+.36
        const incoming=l.power*Math.max(0,nx*dx+ny*dy+nz*dz)/(r2**1.5)
        for(let i=0;i<3;i++)radiance[i]+=incoming*l.rgb[i]*[.74,.59,.47][i]*area/Math.PI
      }
      patches.push({x,y,z,nx,ny,nz,radiance})
    }
    const dx=(e-w)/10,dz=(s-n)/10,dy=(top-floor)/4
    for(let i=0;i<10;i++){
      const x=w+(i+.5)*dx,z=n+(i+.5)*dz
      for(let j=0;j<10;j++)patch(x,top,n+(j+.5)*dz,0,-1,0,dx*dz)
      for(let j=0;j<4;j++){
        const y=floor+(j+.5)*dy
        patch(w,y,z,1,0,0,dy*dz)
        patch(e,y,z,-1,0,0,dy*dz)
        patch(x,y,n,0,0,1,dy*dx)
        // Glazed shop fronts reflect little light.
        patch(x,y,s,0,0,-1,.15*dy*dx)
      }
    }
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
      const [x,z]=local((col+.5)/8-24,-(row+.5)/8)
      if(x<w-.25||x>e+.25||z<n-.25||z>s+.25)continue
      const rgb=[0,0,0]
      for(const p of patches){
        const a=x-p.x,b=floor+1.25-p.y,d=z-p.z
        const weight=Math.max(0,a*p.nx+b*p.ny+d*p.nz)/(a*a+b*b+d*d+.5)**1.5
        for(let i=0;i<3;i++)rgb[i]+=p.radiance[i]*weight
      }
      const start=((row+(1-level)*height)*width+col)*3
      rgb.forEach((v,i)=>pixels[start+i]=Math.min(255,Math.round(v*60)))
    }
  }
}
await sharp(pixels,{raw:{width,height:height*2,channels:3}}).png().toFile('desktop-assets/models/arcade/indirect.png')

