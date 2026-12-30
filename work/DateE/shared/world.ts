import { professions, sanitizeText } from './life.ts'

export const cityDistricts = [
  { id: 'central', name: 'Central District', template: 'Café & Restaurant', theme: 'Warm terracotta plazas', professions: ['chef', 'entrepreneur'] },
  { id: 'entertainment', name: 'Entertainment District', template: 'Arcade & Cinema', theme: 'Neon lantern boardwalk', professions: ['filmmaker', 'musician'] },
  { id: 'residential', name: 'Residential District', template: 'Standard 200-Unit Homes', theme: 'Sunlit courtyards', professions: ['architect'] },
  { id: 'nature', name: 'Nature District', template: 'Botanical Garden & Trails', theme: 'Cedar forest paths', professions: ['farmer', 'scientist'] },
  { id: 'coastal', name: 'Coastal District', template: 'Sunset Beach & Pier', theme: 'Indian coastal town', professions: ['photographer'] },
  { id: 'educational', name: 'Educational District', template: 'Museum & University', theme: 'Quiet brick arches', professions: ['writer', 'doctor'] },
  { id: 'business', name: 'Business District', template: 'Studios & Market', theme: 'Glass metropolitan hub', professions: ['engineer'] },
  { id: 'creative', name: 'Creative District', template: 'Theatre & Art Gallery', theme: 'Painted alleyways', professions: ['artist', 'fashion_designer'] },
  { id: 'romantic', name: 'Romantic District', template: 'Wedding Island & Rooftop', theme: 'Candlelight terraces', professions: [] },
  { id: 'adventure', name: 'Adventure District', template: 'Observatory & Wilderness', theme: 'Alpine timber ridge', professions: ['astronomer', 'pilot', 'detective'] },
  { id: 'community', name: 'Community District', template: 'Square & Festival Grounds', theme: 'Colorful bunting lanes', professions: [] },
  { id: 'fantasy', name: 'Fantasy District', template: 'Castle, forest and space station', theme: 'Floating starlit islands', professions: [] }
] as const

export type DistrictId = typeof cityDistricts[number]['id']

export const neighborhoods = [
  { id: 'metropolitan', name: 'Metropolitan Core', style: 'Modern glass & warm streetlamps' },
  { id: 'countryside', name: 'Peaceful Countryside', style: 'Stone walls & garden lanes' },
  { id: 'japanese', name: 'Lantern Garden Street', style: 'Cedar eaves & quiet bridges' },
  { id: 'european', name: 'Cobblestone Village', style: 'Pastel shutters & bakeries' },
  { id: 'indian_coast', name: 'Indian Coastal Town', style: 'Verandas, palms & sea breeze' },
  { id: 'alpine', name: 'Mountain Village', style: 'Timber gables & pine trails' },
  { id: 'floating', name: 'Floating Island', style: 'Sky bridges & cloud lanterns' }
] as const

export const transitModes = [
  { id: 'bicycle', name: 'Bicycle', tier: 'basic', cost: 0 },
  { id: 'bus', name: 'Public Bus', tier: 'basic', cost: 0 },
  { id: 'metro', name: 'City Metro', tier: 'basic', cost: 0 },
  { id: 'boat', name: 'Coastal Boat', tier: 'basic', cost: 0 },
  { id: 'car', name: 'Car (ride-share)', tier: 'scripted', cost: 0 },
  { id: 'taxi', name: 'City Taxi', tier: 'scripted', cost: 0 },
  { id: 'motorcycle', name: 'Motorcycle', tier: 'scripted', cost: 0 },
  { id: 'yacht', name: 'Coastal Yacht', tier: 'venue', cost: 0 },
  { id: 'cable_car', name: 'Mountain Cable Car', tier: 'venue', cost: 0 },
  { id: 'aircraft', name: 'Scenic Aircraft', tier: 'venue', cost: 0 },
  { id: 'balloon', name: 'Hot Air Balloon', tier: 'venue', cost: 0 }
] as const
export type TransitModeId = typeof transitModes[number]['id']

export const worldSeasons = ['spring', 'summer', 'autumn', 'winter'] as const
export const worldWeathers = ['clear', 'rain', 'snow', 'thunderstorm'] as const
export const skyEvents = ['none', 'meteor_shower', 'northern_lights'] as const
export const culturalFestivals = [
  { id: 'diwali', name: 'Diwali Festival of Lights', district: 'community', summary: 'Diyas, rangoli courtyard, and lantern walks.' },
  { id: 'pongal', name: 'Pongal Harvest Celebration', district: 'nature', summary: 'Kolam art, shared cooking, and warm morning music.' },
  { id: 'christmas', name: 'Christmas & Winter Market', district: 'central', summary: 'Snowlights, cocoa stands, and gift exchanges.' },
  { id: 'new_year', name: 'New Year Sky Countdown', district: 'coastal', summary: 'Fireworks reflected over Sunset Beach.' }
] as const

export const allProfessionsUnlocked = professions.map(p => ({ ...p, available: true }))

export const dreamWorldThemes = [
  'underwater_city',
  'cloud_castle',
  'distant_planet',
  'floating_island',
  'prehistoric_forest',
  'futuristic_city',
  'empty_canvas'
] as const
export type DreamWorldTheme = typeof dreamWorldThemes[number]

export function blendMysteryDate(interestA: string, interestB: string): { destination: string; description: string } {
  const a = sanitizeText(interestA, 30).toLowerCase()
  const b = sanitizeText(interestB, 30).toLowerCase()
  if (a && a === b) return { destination: `Shared ${a} studio`, description: `Both picked ${a}!` }
  if ((a.includes('star') || a.includes('astro')) && (b.includes('ocean') || b.includes('beach'))) {
    return { destination: 'Nighttime Boat Under the Stars', description: 'Blends astronomy + coastal serenity.' }
  }
  if ((b.includes('star') || b.includes('astro')) && (a.includes('ocean') || a.includes('beach'))) {
    return { destination: 'Nighttime Boat Under the Stars', description: 'Blends coastal serenity + astronomy.' }
  }
  return {
    destination: `${sanitizeText(interestA, 20) || 'Music'} × ${sanitizeText(interestB, 20) || 'Art'} Lounge`,
    description: 'Combined surprise venue crafted from both picks.'
  }
}

export function secretAdmirerView(admirer: { id: string; from: string; to: string; hint: string; mutual: boolean }, viewerId: string) {
  const revealed = admirer.mutual || viewerId === admirer.from
  return {
    id: admirer.id,
    hint: admirer.hint,
    mutual: admirer.mutual,
    from: revealed ? admirer.from : null,
    identityHidden: !revealed
  }
}

const phraseBook: Record<string, Record<string, string>> = {
  ta: { 'hello': 'vanakkam', 'thank you': 'nandri', 'see you soon': 'viravil sandhippom', 'happy festival': 'inba thiruvizha' },
  hi: { 'hello': 'namaste', 'thank you': 'dhanyavaad', 'see you soon': 'jald milenge', 'happy festival': 'shubh tyohar' },
  es: { 'hello': 'hola', 'thank you': 'gracias', 'see you soon': 'hasta pronto', 'happy festival': 'feliz festival' }
}

export function translateLocal(text: string, lang: 'en' | 'ta' | 'hi' | 'es'): { text: string; translated: boolean } {
  if (lang === 'en') return { text, translated: false }
  const dict = phraseBook[lang]
  const key = text.trim().toLowerCase()
  if (dict && dict[key]) return { text: dict[key], translated: true }
  return { text: `[${lang.toUpperCase()} local] ${text}`, translated: true }
}

export const cinemaCatalog = [
  { id: 'sunset_short', title: 'Sunbeam Harbor (local demo reel)', durationSec: 90, licensed: 'Local synthetic placeholder — replace with authorized local media' },
  { id: 'starlight_loop', title: 'Starlight Observatory Reel', durationSec: 120, licensed: 'Local synthetic placeholder — replace with authorized local media' }
] as const
