import { getStarterProfession, sanitizeText, type StarterProfessionId } from './life.ts'

export const homeTemplates = ['garden', 'party_deck', 'theatre', 'pool', 'rooftop', 'garage'] as const
export type HomeTemplate = typeof homeTemplates[number]
export const templateTitles: Record<HomeTemplate, string> = {
  garden: 'Balcony garden',
  party_deck: 'Party terrace',
  theatre: 'Home theatre',
  pool: 'Courtyard pool',
  rooftop: 'Rooftop lounge',
  garage: 'Workshop garage'
}

export const lightingModes = ['warm_evening', 'soft_day', 'lantern_party', 'starlight_dim'] as const
export type LightingMode = typeof lightingModes[number]
export const lightingTitles: Record<LightingMode, string> = {
  warm_evening: 'Warm evening',
  soft_day: 'Soft daylight',
  lantern_party: 'Lantern party',
  starlight_dim: 'Starlight dim'
}

export const furnitureKinds = ['sofa', 'lamp', 'plant', 'bookshelf', 'tea_table', 'projector', 'swing', 'planter'] as const
export type FurnitureKind = typeof furnitureKinds[number]
export type PlacedFurniture = { id: string; kind: FurnitureKind; room: string; x: number; z: number }

export function clampFurniture(raw: unknown): PlacedFurniture[] {
  if (!Array.isArray(raw)) return []
  const out: PlacedFurniture[] = []
  for (const item of raw.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue
    const e = item as Record<string, unknown>
    if (!furnitureKinds.includes(e.kind as FurnitureKind)) continue
    const x = Math.max(-4, Math.min(4, Number.isFinite(Number(e.x)) ? Number(e.x) : 0))
    const z = Math.max(-3.5, Math.min(3.5, Number.isFinite(Number(e.z)) ? Number(e.z) : 0))
    out.push({
      id: sanitizeText(e.id, 32) || 'furn-' + (out.length + 1),
      kind: e.kind as FurnitureKind,
      room: sanitizeText(e.room, 24) || 'hall',
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100
    })
  }
  return out
}

export function cleanTemplates(raw: unknown): HomeTemplate[] {
  if (!Array.isArray(raw)) return ['garden']
  const out: HomeTemplate[] = []
  for (const t of raw) {
    if (homeTemplates.includes(t as HomeTemplate) && !out.includes(t as HomeTemplate)) out.push(t as HomeTemplate)
  }
  return out.length ? out : ['garden']
}

export function combineProfessionRooms(raw: unknown): StarterProfessionId[] {
  if (!Array.isArray(raw)) return []
  const out: StarterProfessionId[] = []
  for (const id of raw) {
    const found = getStarterProfession(id)
    if (found && !out.includes(found.id)) out.push(found.id)
  }
  return out.slice(0, 5)
}

export const sundayTopics = [
  { id: 'breakfast', label: 'Breakfast ritual', options: ['Filter coffee & dosa', 'Pancakes & berries', 'Tea & toast', 'Smoothie bowls'] },
  { id: 'weekend', label: 'Weekend pace', options: ['Slow morning indoors', 'Market & café stroll', 'Museum & library', 'Outdoor trail'] },
  { id: 'budget', label: 'Fictional Sunday budget', options: ['Cozy free day', 'Save for a dream trip', 'Splurge on dinner', 'Hobby supplies'] },
  { id: 'chores', label: 'Sharing chores', options: ['Swap each week', 'Cook vs tidy split', 'Music & do together', 'Morning reset'] },
  { id: 'decorating', label: 'Decorating focus', options: ['Balcony plants', 'Warm lamps', 'Art wall', 'Cozy reading nook'] },
  { id: 'vacation', label: 'Dream getaway', options: ['Coastal lighthouse', 'Snowy cabin', 'Lantern old town', 'Forest camp'] },
  { id: 'pet_care', label: 'Pet care moment', options: ['Morning park walk', 'Trick training', 'Homemade treats', 'Cozy nap photo'] }
] as const
export type SundayTopicId = typeof sundayTopics[number]['id']
export type SundayAnswers = Partial<Record<SundayTopicId, number>>

export function cleanSundayAnswers(raw: unknown): SundayAnswers {
  const out: SundayAnswers = {}
  if (!raw || typeof raw !== 'object') return out
  const src = raw as Record<string, unknown>
  for (const topic of sundayTopics) {
    const v = Number(src[topic.id])
    if (Number.isInteger(v) && v >= 0 && v < topic.options.length) out[topic.id] = v
  }
  return out
}

export type SundayPrompt = {
  topicId: SundayTopicId
  label: string
  answers: { by: string; choice: string }[]
  prompt: string
}

export function buildSundayPrompts(
  entries: { by: string; answers: SundayAnswers }[],
  bothRevealed: boolean
): SundayPrompt[] {
  if (!bothRevealed || entries.length < 2) return []
  return sundayTopics.map(topic => {
    const picked = entries.map(e => ({
      by: e.by,
      idx: e.answers[topic.id],
      choice: e.answers[topic.id] !== undefined ? topic.options[e.answers[topic.id]!] : 'Skipped'
    }))
    const same = picked[0].idx !== undefined && picked[0].idx === picked[1].idx
    return {
      topicId: topic.id,
      label: topic.label,
      answers: picked.map(p => ({ by: p.by, choice: p.choice })),
      prompt: same
        ? `You both leaned toward "${picked[0].choice}" — how would you make it yours?`
        : `Different takes (${picked[0].choice} vs ${picked[1].choice}) — could you try both or blend them?`
    }
  })
}

export function generateDreamBlueprint(a: SundayAnswers, b: SundayAnswers): {
  template: HomeTemplate
  lighting: LightingMode
  rooms: string[]
  prompts: SundayPrompt[]
} {
  const decA = a.decorating ?? 0
  const decB = b.decorating ?? 0
  const template: HomeTemplate = (decA === 0 || decB === 0) ? 'garden'
    : (decA === 1 || decB === 1) ? 'rooftop'
      : (decA === 2 || decB === 2) ? 'theatre' : 'pool'
  const lighting: LightingMode = (a.weekend === 0 || b.weekend === 0) ? 'warm_evening'
    : (a.vacation === 2 || b.vacation === 2) ? 'lantern_party' : 'starlight_dim'
  const rooms = ['Hall', 'Bedroom', 'Kitchen', 'Restroom', templateTitles[template]]
  const prompts = buildSundayPrompts(
    [{ by: 'Partner A', answers: a }, { by: 'Partner B', answers: b }],
    true
  )
  return { template, lighting, rooms, prompts }
}

export const petSpecies = ['dog', 'cat', 'rabbit', 'fox'] as const
export type PetSpecies = typeof petSpecies[number]
export const petAccessories = ['none', 'scarf', 'bowtie', 'bandana', 'collar'] as const
export const petHouses = ['basket', 'cottage', 'cloud_bed', 'window_perch'] as const
export const petTricks = ['sit', 'wave', 'fetch', 'spin'] as const

export function positiveReturnGreeting(name: string, lastVisitAt: number, now: number): string {
  const days = Math.max(0, Math.floor((now - lastVisitAt) / 86400000))
  if (days >= 7) return `${name} wags happily — so glad to see you back after ${days} days away! Zero penalties ever.`
  if (days >= 1) return `${name} greets you at the door after a restful ${days}-day break!`
  return `${name} is happy you stopped by today.`
}

export const mailKinds = ['letter', 'postcard', 'scheduled_message', 'gift', 'fridge_note', 'surprise'] as const
export type MailKind = typeof mailKinds[number]
export const mailTitles: Record<MailKind, string> = {
  letter: 'Private letter',
  postcard: 'Postcard',
  scheduled_message: 'Scheduled message',
  gift: 'Gift',
  fridge_note: 'Fridge note',
  surprise: 'Birthday / anniversary surprise'
}

export function isMailVisible(item: { from: string; to: string; deliverAt: number }, viewerId: string, now: number): boolean {
  if (viewerId === item.from) return true
  if (viewerId !== item.to) return false
  return item.deliverAt <= now
}
