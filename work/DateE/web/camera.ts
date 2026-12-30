import type { Camera } from 'three'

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
