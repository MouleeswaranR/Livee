import type { Camera } from 'three'
import { CAFE_BACK_Z } from '../shared/cafeLayout.ts'

// A held direction has one fixed reference frame. Once a turn ends—or when the
// user rolls straight from A/D into W before releasing A/D—forward continues
// along that turned heading even while the trailing camera catches up.
export function createHeading(){
  let facing=0,base=0,lastDrag=0,prevRight=0,prevForward=0,rolloverStraight=false
  return (right:number,forward:number,dragYaw:number)=>{
    if(lastDrag!==dragYaw){
      base=facing=dragYaw
      lastDrag=dragYaw
      rolloverStraight=false
    }
    if(!right&&prevRight){
      base=facing
      rolloverStraight=false
    }
    if(!right&&!forward){
      base=facing
      rolloverStraight=false
    }else if(prevRight!==0&&prevForward===0&&right===prevRight&&forward>0){
      base=facing
      rolloverStraight=true
    }else if(rolloverStraight&&right===prevRight&&forward>0){
      facing=base
    }else if(right||forward){
      rolloverStraight=false
      facing=base+Math.atan2(-right,forward)
    }
    prevRight=right
    prevForward=forward
    return facing
  }
}

export function angleDiff(target: number, current: number) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current))
}

export function stepAngle(current: number, target: number, dt: number, speed: number, instant = false) {
  if (instant) return target
  const diff = angleDiff(target, current)
  if (Math.abs(diff) < 0.002) return target
  return current + diff * (1 - Math.exp(-speed * dt))
}

// geometry.ts visitor() faces -Z when rotation.y === 0.
export function faceForward(yaw: number) {
  return { fx: -Math.sin(yaw), fz: -Math.cos(yaw) }
}

// Only a camera on the plaza side looking in needs to see through the
// storefront. The same clipping plane also cuts the plaza's merged geometry.
export function cutBloomFront(inside:boolean,playerZ:number,cameraZ:number){
  return inside && cameraZ > -4.4 && cameraZ > playerZ
}

// Keep the trailing camera in front of the back wall and below the door
// lintel on the way out. The camera may still cross the front when entering.
export function frameBloom(camera:Camera,x:number,z:number,centre=2,y=0){
  const eye=camera.position
  if(Math.abs(x-centre)>5.3||z<CAFE_BACK_Z||z>5)return
  if(z< -4){
    eye.x=Math.max(centre-4.65,Math.min(centre+4.65,eye.x))
    eye.z=Math.max(CAFE_BACK_Z+0.9,eye.z)
  }
  if(y>=2.4){
    eye.y=Math.min(eye.y,7.35)
    return
  }
  if(eye.z<z&&eye.z< -1.6&&Math.abs(eye.x-centre)<5.3){
    eye.y=Math.min(eye.y,2.24+Math.max(0,-4-z)*.25)
    if(z< -4&&Math.hypot(eye.x-x,eye.z-z)<1.35)eye.y=2.58
  }
}

export function placeBehindCamera(
  camera: Camera,
  x: number,
  y: number,
  z: number,
  yaw: number,
  distance: number,
  eyeHeight: number,
  lookAhead: number,
  lookHeight: number
) {
  const { fx, fz } = faceForward(yaw)
  camera.position.set(x - fx * distance, y + eyeHeight, z - fz * distance)
  camera.lookAt(x + fx * lookAhead, y + lookHeight, z + fz * lookAhead)
}
