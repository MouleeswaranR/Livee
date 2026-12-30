export const cityId = 'sunbeam'
export const standardCapacity = 200
export const buildings = {
  bloom: { city:cityId, id:'bloom', name:'Bloom Café' },
  terrace: { city:cityId, id:'terrace', name:'Sunset Terrace', capacity:standardCapacity },
  meadow: { city:cityId, id:'meadow', name:'Meadow Court', capacity:standardCapacity },
  garden: { city:cityId, id:'garden', name:'Secret Garden' }
} as const
export type HousingBuildingId = 'terrace' | 'meadow'
export const housingBuildings: readonly HousingBuildingId[] = ['terrace', 'meadow']

// A design address is never a tenancy or an access grant.
export function unitAddress(unit:number, buildingId:HousingBuildingId = 'terrace'){
  if(!housingBuildings.includes(buildingId))throw RangeError('Unknown apartment building')
  if(!Number.isInteger(unit)||unit<1||unit>standardCapacity)throw RangeError('Unit outside building')
  return cityId+'/'+buildings[buildingId].id+'/'+String(unit).padStart(3,'0')
}
export const dateOptions={
  Venue:['Bloom Café','Secret Garden','Riverside','Rooftop'],
  Weather:['Clear','Light rain','Snow'],
  Time:['Sunset','Morning','Night'],
  Activity:['Share a dessert','Sketch together','Stargaze','Take a walk'],
  Mood:['Cozy','Playful','Dreamy','Quiet']
}
export const avatarOptions={
  Face:['Round','Oval','Soft square'],Complexion:['Honey','Espresso','Umber','Peach','Sand','Walnut'],
  Height:['Medium','Short','Tall'],Build:['Classic','Slender','Broad'],
  Hair:['Bun','Curls','Crop','Bald'],Outfit:['Coral','Ocean','Lilac','Pine','Mustard'],
  Accessory:['Earrings','Glasses','None'],
  'Facial hair':['None','Moustache','Beard'],Expression:['Smile','Neutral','Delighted'],
  Gesture:['Relaxed','Wave','Hands up'],Walk:['Classic','Stroll','Brisk'],
  Preset:['Everyday','Denim','Evening'],Jewelry:['None','Gold chain','Silver pendant'],
  Tattoo:['None','Star','Heart'],'Mobility aid':['None','Cane','Wheelchair']
}
export const roomOptions={
  Profession:['Artist','Engineer','Chef','Astronomer','Photographer','Architect','None'],
  View:['River','Skyline','Park'],Style:['Terracotta','Sage','Midnight'],
  Shelf:['Books','Films'],Pet:['None','Cat','Dog'],Weather:['Clear','Rain','Snow'],
  Rug:['Sunrise','Lagoon','None'],Decor:['Flowers','Lamp','None']
}
export type Options=Record<string,string[]>
export type Choices<T extends Options>={ [K in keyof T]:number }
export type Avatar=Choices<typeof avatarOptions>
export type Room=Choices<typeof roomOptions>
export type DatePlan=Choices<typeof dateOptions>
export function clean<T extends Options>(options:T,value:unknown):Choices<T>{
  const raw=(value&&typeof value==='object'?value:{}) as Record<string,unknown>
  const result:Record<string,number>={}
  for(const k of Object.keys(options)){
    const v=raw[k]
    result[k]=typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<options[k].length?v:0
  }
  return result as Choices<T>
}
export function encodeDate(plan:DatePlan){
  const safe=clean(dateOptions,plan)
  return Object.keys(dateOptions).map(k=>safe[k as keyof DatePlan]).join('')
}
export function decodeDate(code:string):DatePlan|null{
  if(!/^[0-9]{5}$/.test(code))return null
  const plan=clean(dateOptions,Object.fromEntries(Object.keys(dateOptions).map((k,i)=>[k,Number(code[i])])))
  return encodeDate(plan)===code?plan:null
}
