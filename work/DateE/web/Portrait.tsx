import type { Avatar } from '../shared/city'
import {outfits,skinColors} from './draft'
export function Portrait({avatar:a,trait}:{avatar:Avatar;trait:string}){
  const skin=skinColors[a.Complexion],shirt=a.Preset===1?'#446d92':a.Preset===2?'#482643':outfits[a.Outfit],hair='#432c3b'
  const width=[76,66,86][a.Face],height=[78,88,75][a.Face]
  return <svg viewBox="0 0 460 530" role="img" aria-label="Your character" xmlns="http://www.w3.org/2000/svg">
    <rect width="460" height="530" fill="#ffdab6" rx="32"/>
    <circle cx="230" cy="220" r="179" fill="#fff0cc"/>
    <ellipse cx="230" cy="444" rx="116" ry="14" fill="#df9e86"/>
    <g transform={'translate(230 442) scale('+[1,.9,1.12][a.Build]+' '+[1,.86,1.07][a.Height]+')'}>
      {a['Mobility aid']===2&&<><rect x="-92" y="-205" width="184" height="143" rx="24" fill="#365666"/>
        {[-1,1].map(s=><rect key={s} x={s*94-13} y="-168" width="26" height="165" rx="13" fill="#303344"/>)}</>}
      {a['Mobility aid']===1&&<path d="M75 -131 Q94 -155 101 -126 L112 -4" stroke="#724f42" strokeWidth="12" fill="none" strokeLinecap="round"/>}
      {[-1,1].map(s=><g key={s}>
        <rect x={s*31-26} y="-139" width="52" height="133" rx="18" fill="#3b4059"/>
        <rect x={s*34-30} y="-29" width="60" height="30" rx="13" fill="#fff6e4"/>
        <g transform={'rotate('+(a.Gesture===2||a.Gesture===1&&s===-1?-s*147:-s*9)+' '+s*66+' -201)'}>
          <circle cx={s*66} cy="-128" r="18" fill={skin}/>
          <rect x={s*66-20} y="-218" width="40" height="77" rx="19" fill={shirt}/>
          {!!a.Tattoo&&s===-1&&<text x={s*66} y="-122" fontSize="19" textAnchor="middle" fill="#442237">{a.Tattoo===1?'★':'♥'}</text>}
        </g>
      </g>)}
      <rect x="-62" y="-229" width="124" height="120" rx="31" fill={shirt}/>
      {!!a.Preset&&<path d="M-60 -201 L0 -137 L60 -201 V-114 H-60Z" fill={a.Preset===1?'#304f74':'#2d1932'}/>}
      {!!a.Jewelry&&<path d="M-44 -216 Q0 -137 44 -216" fill="none" stroke={a.Jewelry===1?'#ffe283':'#dadce8'} strokeWidth="6"/>}
      <path fill="#fff4cd" d="M0 -149C-48 -182 -12 -196 0 -178C12 -196 48 -182 0 -149"/>
      {a.Hair===0&&<circle cy="-365" r="41" fill={hair}/>}
      <rect x={-width} y={-287-height} width={2*width} height={2*height} rx={a.Face===2?46:80} fill={skin}/>
      {a.Hair!==3&&<path d="M-82 -276 Q-105 -374 0 -375 Q99 -374 82 -276 Q60 -319 33 -326 Q-11 -291 -82 -302" fill={hair}/>}
      {a.Hair===1&&Array.from({length:7},(_,i)=><circle key={i} cx={Math.cos(i*.52)*74} cy={-311-Math.sin(i*.52)*45} r="25" fill={hair}/>)}
      {[-1,1].map(s=><g key={s}>
        <circle cx={s*width} cy="-275" r="14" fill={skin}/>
        <ellipse cx={s*31} cy="-278" rx="7" ry="11" fill="#302137"/>
        <ellipse cx={s*45} cy="-257" rx="13" ry="6" fill="#fe8377" opacity=".5"/>
        {a.Accessory===0&&<circle cx={s*width} cy="-260" r="7" fill="#ffc854"/>}
        {a.Accessory===1&&<circle cx={s*32} cy="-278" r="24" stroke={hair} strokeWidth="6" fill="none"/>}
      </g>)}
      {a.Accessory===1&&<path d="M-8 -278H8" stroke={hair} strokeWidth="6"/>}
      {a['Facial hair']===2&&<path d="M-65 -264 Q-60 -184 0 -198 Q60 -184 65 -264 Q0 -203 -65 -264" fill={hair}/>}
      {!!a['Facial hair']&&<path d="M-28 -251 Q0 -276 28 -251 Q0 -246 -28 -251" fill={hair}/>}
      <path d={['M-13 -244 Q0 -231 13 -244','M-11 -241 H11','M-18 -245 Q0 -217 18 -245Z'][a.Expression]} stroke="#692f3b" strokeWidth="5" fill={a.Expression===2?'white':'none'} strokeLinecap="round"/>
    </g>
    <text x="230" y="497" textAnchor="middle" fontSize="23" fontWeight="bold" fill="#46243a" fontFamily="Georgia">{trait||'DateE'}</text>
  </svg>
}
export async function downloadPortrait(avatar:Avatar,trait:string){
  const {renderToStaticMarkup}=await import('react-dom/server')
  const svg=renderToStaticMarkup(<Portrait avatar={avatar} trait={trait}/>)
  const a=document.createElement('a')
  a.download=trait?'datee-card.svg':'datee-avatar.svg'
  a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
