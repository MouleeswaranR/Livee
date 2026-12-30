export type ProfessionMode = 'real' | 'dream' | 'suggested' | 'skip'
export type StarterProfessionId = 'engineer' | 'chef' | 'architect' | 'photographer' | 'astronomer'
export type ExpansionProfessionId =
  | 'doctor' | 'scientist' | 'artist' | 'entrepreneur' | 'farmer'
  | 'fashion_designer' | 'writer' | 'pilot' | 'detective' | 'filmmaker' | 'musician'
export type ProfessionId = StarterProfessionId | ExpansionProfessionId

export type ActivityDef = {
  id: string
  title: string
  prompt: string
  slots: readonly [readonly string[], readonly string[], readonly string[]]
}

export type ProfessionDef = {
  id: ProfessionId
  name: string
  available: boolean
  roomTheme: string
  keywords: readonly string[]
  activity: ActivityDef
  roomIndex: number // maps to roomOptions.Profession index for hall preview compatibility
}

export const professions: readonly ProfessionDef[] = [
  {
    id: 'engineer',
    name: 'Software engineer',
    available: true,
    roomTheme: 'Gadget lab corner',
    keywords: ['code', 'tech', 'software', 'robot', 'build', 'gadget', 'game', 'math'],
    activity: {
      id: 'build_gadget',
      title: 'Build a gadget',
      prompt: 'Assemble a cozy helper gadget for your desk.',
      slots: [
        ['Micro-controller', 'Solar chip', 'Pocket synth'],
        ['Rain sensor', 'Starlight dial', 'Focus chime'],
        ['Terracotta case', 'Clear acrylic', 'Walnut shell']
      ]
    },
    roomIndex: 1
  },
  {
    id: 'chef',
    name: 'Chef',
    available: true,
    roomTheme: 'Kitchen studio',
    keywords: ['cook', 'food', 'bake', 'coffee', 'tea', 'spice', 'recipe', 'dinner'],
    activity: {
      id: 'cook_dish',
      title: 'Cook a dish',
      prompt: 'Plate a signature dish inside your kitchen.',
      slots: [
        ['Handmade pasta', 'Warm masala bowl', 'Citrus tart'],
        ['Roasted garlic', 'Toasted cardamom', 'Garden basil'],
        ['Ceramic plate', 'Wooden board', 'Copper pan']
      ]
    },
    roomIndex: 2
  },
  {
    id: 'architect',
    name: 'Architect',
    available: true,
    roomTheme: 'Drafting studio',
    keywords: ['design', 'home', 'room', 'building', 'sketch', 'house', 'bridge', 'space'],
    activity: {
      id: 'design_room',
      title: 'Design a room',
      prompt: 'Sketch a small architectural concept for Sunbeam City.',
      slots: [
        ['Courtyard loft', 'Glass sunroom', 'Cedar cabin'],
        ['Golden louvers', 'Lantern cove', 'Skylight grid'],
        ['Reading nook', 'Bonsai atrium', 'Window bench']
      ]
    },
    roomIndex: 5
  },
  {
    id: 'photographer',
    name: 'Photographer',
    available: true,
    roomTheme: 'Photo studio',
    keywords: ['photo', 'camera', 'film', 'sunset', 'portrait', 'travel', 'light', 'art'],
    activity: {
      id: 'photo_venue',
      title: 'Photograph a venue',
      prompt: 'Frame a postcard-worthy shot of Sunbeam City.',
      slots: [
        ['Bloom Café', 'Sunset Beach', 'City Library'],
        ['35mm prime', '50mm portrait', 'Wide scenic'],
        ['Golden hour', 'Blue dusk', 'Soft rain']
      ]
    },
    roomIndex: 4
  },
  {
    id: 'astronomer',
    name: 'Astronomer',
    available: true,
    roomTheme: 'Stargazing corner',
    keywords: ['star', 'space', 'moon', 'night', 'sky', 'planet', 'science', 'astronomy'],
    activity: {
      id: 'stargaze',
      title: 'Host a stargazing session',
      prompt: 'Log a clear-sky observation from your terrace window.',
      slots: [
        ['Lantern Fox', 'Harbor Compass', 'River Swan'],
        ['Clear dusk', 'Meteor shower', 'Moonrise haze'],
        ['Quiet wish', 'Sketched map', 'Open notebook']
      ]
    },
    roomIndex: 3
  },
  // Expansion definitions using the exact same schema (unlocked in Iteration 11).
  { id: 'doctor', name: 'Doctor', available: false, roomTheme: 'Medical study', keywords: ['health', 'care'], activity: { id: 'clinic_sim', title: 'Calm care check', prompt: 'Upcoming in city expansion.', slots: [['Kit'], ['Note'], ['Badge']] }, roomIndex: 6 },
  { id: 'scientist', name: 'Scientist', available: false, roomTheme: 'Research lab', keywords: ['research', 'lab'], activity: { id: 'lab_note', title: 'Discovery note', prompt: 'Upcoming in city expansion.', slots: [['Sample'], ['Method'], ['Log']] }, roomIndex: 6 },
  { id: 'artist', name: 'Artist', available: false, roomTheme: 'Art gallery', keywords: ['paint', 'draw'], activity: { id: 'paint_canvas', title: 'Paint canvas', prompt: 'Upcoming in city expansion.', slots: [['Canvas'], ['Palette'], ['Mood']] }, roomIndex: 0 },
  { id: 'entrepreneur', name: 'Entrepreneur', available: false, roomTheme: 'Private office', keywords: ['shop', 'business'], activity: { id: 'plan_venture', title: 'Plan venture', prompt: 'Upcoming in city expansion.', slots: [['Idea'], ['Booth'], ['Name']] }, roomIndex: 6 },
  { id: 'farmer', name: 'Farmer', available: false, roomTheme: 'Farmhouse corner', keywords: ['garden', 'plant'], activity: { id: 'tend_crop', title: 'Tend garden', prompt: 'Upcoming in city expansion.', slots: [['Seed'], ['Soil'], ['Water']] }, roomIndex: 6 },
  { id: 'fashion_designer', name: 'Fashion designer', available: false, roomTheme: 'Clothing studio', keywords: ['style', 'fashion'], activity: { id: 'sketch_outfit', title: 'Sketch outfit', prompt: 'Upcoming in city expansion.', slots: [['Fabric'], ['Cut'], ['Trim']] }, roomIndex: 6 },
  { id: 'writer', name: 'Writer', available: false, roomTheme: 'Personal library', keywords: ['book', 'story'], activity: { id: 'write_story', title: 'Draft story', prompt: 'Upcoming in city expansion.', slots: [['Theme'], ['Place'], ['Ending']] }, roomIndex: 6 },
  { id: 'pilot', name: 'Pilot', available: false, roomTheme: 'Aviation study', keywords: ['fly', 'sky'], activity: { id: 'route_plan', title: 'Plot scenic flight', prompt: 'Upcoming in city expansion.', slots: [['Route'], ['Altitude'], ['Window']] }, roomIndex: 6 },
  { id: 'detective', name: 'Detective', available: false, roomTheme: 'Investigation desk', keywords: ['mystery', 'clue'], activity: { id: 'solve_case', title: 'Map a mystery', prompt: 'Upcoming in city expansion.', slots: [['Clue'], ['Alibi'], ['Note']] }, roomIndex: 6 },
  { id: 'filmmaker', name: 'Filmmaker', available: false, roomTheme: 'Editing studio', keywords: ['movie', 'cinema'], activity: { id: 'cut_reel', title: 'Cut short reel', prompt: 'Upcoming in city expansion.', slots: [['Scene'], ['Score'], ['Lens']] }, roomIndex: 6 },
  { id: 'musician', name: 'Musician', available: false, roomTheme: 'Recording nook', keywords: ['music', 'song'], activity: { id: 'compose_loop', title: 'Compose melody', prompt: 'Upcoming in city expansion.', slots: [['Instrument'], ['Tempo'], ['Key']] }, roomIndex: 6 }
]

export const starterProfessions = professions.filter(p => p.available) as readonly (ProfessionDef & { id: StarterProfessionId })[]
export const expansionProfessions = professions.filter(p => !p.available)

export function getStarterProfession(id: unknown): (ProfessionDef & { id: StarterProfessionId }) | null {
  return starterProfessions.find(p => p.id === id) || null
}

export function suggestProfessions(interestsText: string, seed: string): StarterProfessionId[] {
  const lower = (interestsText || '').toLowerCase()
  const hash = (s: string) => {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    return h >>> 0
  }
  const ranked = starterProfessions
    .map(p => ({
      id: p.id,
      score: p.keywords.filter(k => lower.includes(k)).length,
      tie: hash(seed + ':' + p.id)
    }))
    .sort((a, b) => b.score - a.score || a.tie - b.tie)
  return ranked.slice(0, 3).map(x => x.id)
}

export function computeActivityOutput(profId: StarterProfessionId, rawChoices: unknown): { label: string; detail: string; choices: [number, number, number] } {
  const prof = getStarterProfession(profId)
  if (!prof) throw new RangeError('Unknown starter profession')
  const arr = Array.isArray(rawChoices) ? rawChoices : []
  const c: [number, number, number] = [0, 1, 2].map(i => {
    const v = Number(arr[i])
    return Number.isInteger(v) && v >= 0 && v < prof.activity.slots[i].length ? v : 0
  }) as [number, number, number]
  const parts = [prof.activity.slots[0][c[0]], prof.activity.slots[1][c[1]], prof.activity.slots[2][c[2]]]
  return { label: parts[0] + ' · ' + parts[2], detail: parts.join(' + '), choices: c }
}

export const showroomCategories = ['books', 'artwork', 'hobbies', 'achievements', 'objects'] as const
export type ShowroomCategory = typeof showroomCategories[number]

export type ShowroomItem = {
  id: string
  category: ShowroomCategory
  title: string
  note: string
}

export type ShowroomConfig = {
  enabled: boolean
  experienceEnabled: boolean
  inviteText: string
  items: ShowroomItem[]
}

export type CityVenue = {
  id: string
  name: string
  hash: string
  cost: 0
  summary: string
}

export const cityVenues: readonly CityVenue[] = [
  { id: 'plaza', name: 'Sunbeam Plaza', hash: '#plaza', cost: 0, summary: 'Central fountain and Bloom Café entrance.' },
  { id: 'terrace', name: 'Sunset Terrace Lobby', hash: '#city', cost: 0, summary: 'Standard building · 200 equal starter homes.' },
  { id: 'meadow', name: 'Meadow Court Lobby', hash: '#city', cost: 0, summary: 'Second standard building · 200 equal starter homes.' },
  { id: 'library', name: 'City Library', hash: '#city', cost: 0, summary: 'Solo reading notes and shared book shelves.' },
  { id: 'square', name: 'Community Square', hash: '#city', cost: 0, summary: 'Hobby clubs open to every resident with zero matches.' },
  { id: 'gallery', name: 'Photo Gallery', hash: '#city', cost: 0, summary: 'Submit venue snapshots and vote in community contests.' },
  { id: 'beach', name: 'Sunset Beach', hash: '#date', cost: 0, summary: 'Coastal preview and shared outdoor visit destination.' }
]

export const hobbyClubs = [
  { id: 'sketching', name: 'Sketching Club', summary: 'Share favorite subjects and warm-up doodles.' },
  { id: 'stargazing', name: 'Stargazing Club', summary: 'Night-sky sightings and constellation prompts.' },
  { id: 'cooking', name: 'Cooking Club', summary: 'Simple comfort recipes from around the world.' },
  { id: 'photography', name: 'Photography Club', summary: 'Golden-hour lighting and framing tips.' },
  { id: 'reading', name: 'Book Club', summary: 'Quiet reads, essays, and favorite chapters.' }
] as const
export type ClubId = typeof hobbyClubs[number]['id']

export const exploreLandmarks = [
  { id: 'fountain', name: 'Fountain Courtyard', hint: 'Left of the striped awning in Sunbeam Plaza.' },
  { id: 'lighthouse', name: 'Lighthouse Point', hint: 'Overlooking the Sunset Beach shoreline.' },
  { id: 'alcove', name: 'Reading Alcove', hint: 'Quiet timber corner inside the City Library.' },
  { id: 'mural', name: 'Mural Terrace', hint: 'Coastal easel where approved memories appear.' }
] as const
export type LandmarkId = typeof exploreLandmarks[number]['id']

export const starterAllowance = 100
export const activityReward = 15
export const weekMs = 7 * 86400000

export function sanitizeText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  let out = ''
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i)
    if (c >= 32 && c !== 127) out += value[i]
  }
  return out.trim().slice(0, max)
}

export function cleanShowroomItems(raw: unknown): ShowroomItem[] {
  if (!Array.isArray(raw)) return []
  const items: ShowroomItem[] = []
  for (const entry of raw.slice(0, 12)) {
    if (!entry || typeof entry !== 'object') continue
    const e = entry as Record<string, unknown>
    const category = showroomCategories.includes(e.category as ShowroomCategory) ? e.category as ShowroomCategory : null
    const title = sanitizeText(e.title, 60)
    const note = sanitizeText(e.note, 160)
    if (!category || !title) continue
    items.push({ id: sanitizeText(e.id, 40) || 'item-' + (items.length + 1), category, title, note })
  }
  return items
}

export type PublicShowroom = {
  id: string
  name: string
  inviteText: string
  experienceEnabled: boolean
  profession: { id: StarterProfessionId; name: string; activityTitle: string } | null
  employer?: string
  items: ShowroomItem[]
}

export function buildPublicShowroom(input: {
  id: string
  name: string
  showroom: ShowroomConfig
  showOccupation: boolean
  showEmployer: boolean
  professionId: StarterProfessionId | null
  employer: string
}): PublicShowroom {
  const prof = input.showOccupation && input.professionId ? getStarterProfession(input.professionId) : null
  const result: PublicShowroom = {
    id: input.id,
    name: input.name || 'Resident',
    inviteText: input.showroom.inviteText,
    experienceEnabled: input.showroom.experienceEnabled && !!prof,
    profession: prof ? { id: prof.id, name: prof.name, activityTitle: prof.activity.title } : null,
    items: input.showroom.items.map(i => ({ id: i.id, category: i.category, title: i.title, note: i.note }))
  }
  // Never expose employer unless BOTH occupation and employer disclosure are explicitly enabled.
  if (input.showOccupation && input.showEmployer && input.employer) {
    result.employer = input.employer
  }
  return result
}
