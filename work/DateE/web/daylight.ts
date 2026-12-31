// World-space direction from the street towards the sun (moon at night).
// The sky, key light and reflection probe share the same orientation.
export const daylight = {
  Dawn: {
    direction:[32,21,20], key:'#ffbe98', power:2.15, fill:'#e0dfff', ground:'#97778e', ambient:1.05,
    horizon:'#ffddca', mid:'#f3acaa', zenith:'#8aa4da', cloud:'#fff3de', shade:'#c599b5',
    reflection:.47, glow:.44
  },
  Noon: {
    direction:[14,49,-12], key:'#fff3df', power:2.75, fill:'#d9eeff', ground:'#b99376', ambient:1.26,
    horizon:'#e2f4ff', mid:'#86c6ee', zenith:'#4271bc', cloud:'#fffdf9', shade:'#abc3db',
    reflection:.55, glow:.09
  },
  Dusk: {
    direction:[-34,24,19], key:'#ffd29a', power:2.45, fill:'#fff1e5', ground:'#99728b', ambient:1.02,
    horizon:'#ffd9b4', mid:'#f6aa90', zenith:'#a696c6', cloud:'#ffecd0', shade:'#df9fa4',
    reflection:.46, glow:.36
  },
  Night: {
    direction:[-19,39,-27], key:'#adcaff', power:.72, fill:'#95acff', ground:'#906692', ambient:.57,
    horizon:'#635985', mid:'#30345f', zenith:'#10152e', cloud:'#545780', shade:'#272749',
    reflection:.24, glow:.72
  }
} as const
export type Daylight = keyof typeof daylight
export function readDaylight(value:string|null):Daylight {
  return value && Object.hasOwn(daylight,value) ? value as Daylight : 'Dusk'
}
