import type {Avatar,Room} from './city'
export const modes=['Real-life dating','Virtual relationships','Social living']
export const categories=['Harassment','Impersonation','Unwanted contact','Other']
export const decisions=['Dismiss','Warn','Suspend']
export const textFields={
  name:'Display name',language:'Languages',interests:'Interests',hobbies:'Hobbies',
  activities:'Preferred activities',gender:'Gender identity',
  pronouns:'Pronouns',attraction:'Attraction preferences',personality:'Personality',
  lifestyle:'Lifestyle',availability:'Availability',occupation:'Occupation'
}
export const options={
  discover:'Appear in discovery',showGender:'Share gender identity',showPronouns:'Share pronouns',
  showOccupation:'Share occupation',showInterests:'Share interests',showAttraction:'Share attraction preferences',
  showModes:'Share intentions',online:'Share online status'
}
export type Profile=Record<keyof typeof textFields,string>&Record<keyof typeof options,boolean>&{
  modes:string[];min:number;max:number;topMode?:string;analyticsOptIn?:boolean
}
export type Designs={avatar:Avatar;room:Room}
export type Person={id:string;name:string;online?:boolean;muted?:boolean;avatar?:Avatar;
  interests?:string;gender?:string;pronouns?:string;occupation?:string;attraction?:string;modes?:string[]}
export type ReminderSettings={enabled:boolean;discreet:boolean;leadMinutes:15|60|180}
export type Account={id:string;intent?:string;profile:Profile;designs?:Designs;reminders?:ReminderSettings;blocked:string[];muted:string[];contact?:string;email?:string;oauth?:boolean;
  suspended:boolean;moderator:boolean;revision:string;backup:boolean}
export type Case={id:string;target:string;category:string;detail?:string;reporter?:string;status:string;reason?:string;
  appeal?:string;history?:{at:number;by:string;event:string;reason:string}[]}
export function defaults(intent:string):Profile{
  return {name:'',language:'',interests:'',hobbies:'',activities:'',gender:'',pronouns:'',attraction:'',personality:'',lifestyle:'',availability:'',occupation:'',
    min:18,max:99,discover:false,showGender:false,showPronouns:false,showOccupation:false,showInterests:false,
    showAttraction:false,showModes:false,online:false,modes:intent==='Dating'?modes.slice(0,2):intent==='Both'?[...modes]:[modes[2]]}
}
export function parseProfile(input:unknown):Profile|null{
  if(!input||typeof input!=='object')return null
  const src=input as Partial<Profile>,p=defaults('')
  if(!Array.isArray(src.modes)||!src.modes.length||src.modes.some(m=>!modes.includes(m)))return null
  p.modes=modes.filter(m=>src.modes!.includes(m))
  if(typeof src.min!=='number'||typeof src.max!=='number'||!Number.isInteger(src.min)||!Number.isInteger(src.max)||src.min<18||src.max>120||src.min>src.max)return null
  p.min=src.min;p.max=src.max
  for(const key of Object.keys(textFields) as (keyof typeof textFields)[]){
    const raw=src[key]
    const value=raw===undefined&&(key==='hobbies'||key==='activities')?'':raw
    if(typeof value!=='string'||value.length>(key==='name'?40:160))return null
    p[key]=value.trim()
  }
  for(const key of Object.keys(options) as (keyof typeof options)[])p[key]=src[key]===true
  if(typeof src.topMode==='string'&&p.modes.includes(src.topMode))p.topMode=src.topMode
  if(src.analyticsOptIn===true)p.analyticsOptIn=true
  if(!p.name&&p.discover)return null
  return p
}
export function visible(id:string,p:Profile,online:boolean):Person{
  const view:Person={id,name:p.name}
  if(p.showGender)view.gender=p.gender
  if(p.showPronouns)view.pronouns=p.pronouns
  if(p.showInterests)view.interests=p.interests
  if(p.showAttraction)view.attraction=p.attraction
  if(p.showOccupation)view.occupation=p.occupation
  if(p.showModes)view.modes=p.modes
  if(p.online)view.online=online
  return view
}
