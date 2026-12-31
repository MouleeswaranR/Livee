import {useMemo,createRef} from 'react'
import {Vector3,type Camera} from 'three'
import {reactionGlyphs,type Pose} from '../shared/cafe'

// Keep both labels in the page's React root. Drei Html creates nested DOM
// roots whose asynchronous cleanup could remove a newer bubble on reconnect.
function anchor(){
  const ref=createRef<HTMLDivElement>()
  const position=new Vector3(),clip=new Vector3()
  return {ref,position,project(camera:Camera){
    const el=ref.current
    if(!el)return
    clip.copy(position).project(camera)
    el.hidden=clip.z< -1||clip.z>1
    el.style.left=(50+50*clip.x)+'%'
    el.style.top=(50-50*clip.y)+'%'
  }}
}
export function useBubbles(){
  return useMemo(()=>({mine:anchor(),other:anchor()}),[])
}
export type Labels={labels:ReturnType<typeof useBubbles>}
type Props=Labels & {myPose:Pose;partnerPose?:Pose;partnerName:string;partnerOnline:boolean;myBubble?:string;partnerBubble?:string}
export function StageBubbles({labels,myPose,partnerPose,partnerName,partnerOnline,myBubble,partnerBubble}:Props){
  function label(pose:Pose,name:string,message:string|undefined,other=false){
    if(!message&&pose.gesture==='None'&&pose.reaction==='None'&&!(other&&partnerOnline))return null
    return <div className={other?'cafe-bubble partner':'cafe-bubble'}>
      <small>{name}{pose.reaction!=='None'?' '+(reactionGlyphs[pose.reaction]||''):''}{pose.gesture!=='None'?' · '+pose.gesture:''}</small>
      {message||(other?(partnerOnline?'Here with you':'Stepped away'):'')}
    </div>
  }
  const style={position:'absolute',transform:'translate(-50%,-50%)',pointerEvents:'none'} as const
  return <>
    <div style={style} ref={labels.mine.ref}>{label(myPose,'You',myBubble)}</div>
    <div style={style} ref={labels.other.ref}>{partnerPose&&label(partnerPose,partnerName,partnerBubble,true)}</div>
  </>
}
