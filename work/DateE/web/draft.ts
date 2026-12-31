import {avatarOptions,roomOptions,clean,type Options,type Choices} from '../shared/city'
export const skinColors=['#ce8059','#583323','#985637','#ffbc9d','#e2a57a','#784430']
export const outfits=['#ed5149','#3375a1','#9462be','#278168','#dfa439']
function read<T extends Options>(key:string,options:T):Choices<T>{
  try{return clean(options,JSON.parse(localStorage.getItem(key)||'{}'))}
  catch{return clean(options,{})}
}
export const readAvatar=()=>read('datee.avatar.v1',avatarOptions)
export const readRoom=()=>read('datee.room.v1',roomOptions)
export const lowData=()=>localStorage.getItem('datee.text')==='yes'
let cachedWebGL:boolean|undefined
export function webGL(){
  if(lowData())return false
  if(cachedWebGL!==undefined)return cachedWebGL
  if(typeof WebGL2RenderingContext==='undefined')return cachedWebGL=false
  const gl=document.createElement('canvas').getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return cachedWebGL=!!gl
}
