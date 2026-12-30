export const napkinCols = 12
export const napkinRows = 8
export const napkinSize = napkinCols * napkinRows
export const napkinPalette = ['#fff5e4', '#d85b4f', '#24595b', '#4d2e4c', '#e6b13c'] as const

export const mysterySymbols = ['Star', 'Compass', 'Moon', 'Lantern', 'Shell', 'Anchor'] as const
export const mysterySolution = ['Star', 'Compass', 'Moon'] as const
export const mysteryCluesA = [
  'Slot 1 guides travelers in the night sky.',
  'Slot 2 points north when the mist rises.'
] as const
export const mysteryCluesB = [
  'Slot 2 points north when the mist rises.',
  'Slot 3 pulls the sunset tide toward shore.'
] as const

export const sandcastleParts = [
  { id: 'foundation', label: 'Base wall' },
  { id: 'westTower', label: 'West tower' },
  { id: 'eastTower', label: 'East tower' },
  { id: 'gate', label: 'Arch gate' },
  { id: 'moat', label: 'Shell moat' },
  { id: 'shells', label: 'Sea shells' },
  { id: 'flag', label: 'Sunset flag' }
] as const

export type ActivityKind = 'napkin' | 'mystery' | 'sandcastle'
export type PostChoice = 'again' | 'friends' | 'move_on'
export type PostOutcome = 'pending' | 'meet_again' | 'stay_friends' | 'closed'

export type NapkinState = { cells: number[]; updatedBy?: string; seq: number }
export type MysteryState = { slots: string[]; solved: boolean; attempts: number; contributors: string[]; seq: number }
export type SandcastleState = { parts: Record<string, number>; seq: number }
export type ActivitiesState = {
  napkin: NapkinState
  mystery: MysteryState
  sandcastle: SandcastleState
  processedActionIds: string[]
}

export type SharedMemory = {
  id: string; pairKey: string; sourceDateId: string; sceneVersion: number
  drawing: number[]; approvals: string[]
  status: 'pending' | 'approved' | 'withdrawn'
  updatedAt: number
}

export type ActivityCommand =
  | { kind: 'napkin'; op: 'paint'; index: number; color: number }
  | { kind: 'napkin'; op: 'constellation' }
  | { kind: 'napkin'; op: 'clear' }
  | { kind: 'mystery'; op: 'set'; slot: number; symbol: string }
  | { kind: 'sandcastle'; op: 'build'; part: string }

export function emptyActivities(): ActivitiesState {
  return {
    napkin: { cells: Array(napkinSize).fill(0), seq: 0 },
    mystery: { slots: ['', '', ''], solved: false, attempts: 0, contributors: [], seq: 0 },
    sandcastle: {
      parts: Object.fromEntries(sandcastleParts.map(p => [p.id, 0])),
      seq: 0
    },
    processedActionIds: []
  }
}

export function constellationCells() {
  const cells = Array(napkinSize).fill(0)
  // Friendly Big-Dipper-like star motif in gold (4) and teal (2).
  for (const idx of [14, 27, 40, 53, 55, 67, 69]) cells[idx] = 4
  for (const idx of [26, 28, 52, 56, 79, 80, 81]) cells[idx] = 2
  return cells
}

export function applyActivityCommand(
  current: ActivitiesState,
  actorId: string,
  actionId: string,
  cmd: ActivityCommand,
  nextSeq: number
): { state: ActivitiesState; duplicate: boolean } | null {
  if (current.processedActionIds.includes(actionId)) {
    return { state: current, duplicate: true }
  }
  const processed = [...current.processedActionIds, actionId].slice(-120)
  if (cmd.kind === 'napkin') {
    let cells = [...current.napkin.cells]
    if (cmd.op === 'paint') {
      if (!Number.isInteger(cmd.index) || cmd.index < 0 || cmd.index >= napkinSize) return null
      if (!Number.isInteger(cmd.color) || cmd.color < 0 || cmd.color >= napkinPalette.length) return null
      cells[cmd.index] = cmd.color
    } else if (cmd.op === 'constellation') {
      cells = constellationCells()
    } else if (cmd.op === 'clear') {
      cells = Array(napkinSize).fill(0)
    } else return null
    return {
      duplicate: false,
      state: { ...current, napkin: { cells, updatedBy: actorId, seq: nextSeq }, processedActionIds: processed }
    }
  }
  if (cmd.kind === 'mystery') {
    if (cmd.op !== 'set') return null
    if (!Number.isInteger(cmd.slot) || cmd.slot < 0 || cmd.slot > 2) return null
    if (!(mysterySymbols as readonly string[]).includes(cmd.symbol)) return null
    const slots = [...current.mystery.slots]
    slots[cmd.slot] = cmd.symbol
    const contributors = current.mystery.contributors.includes(actorId)
      ? current.mystery.contributors
      : [...current.mystery.contributors, actorId]
    const allFilled = slots.every(Boolean)
    const solved = slots[0] === mysterySolution[0] && slots[1] === mysterySolution[1] && slots[2] === mysterySolution[2]
    return {
      duplicate: false,
      state: {
        ...current,
        mystery: {
          slots, solved,
          attempts: current.mystery.attempts + (allFilled ? 1 : 0),
          contributors,
          seq: nextSeq
        },
        processedActionIds: processed
      }
    }
  }
  if (cmd.kind === 'sandcastle') {
    if (cmd.op !== 'build') return null
    if (!sandcastleParts.some(p => p.id === cmd.part)) return null
    const prev = current.sandcastle.parts[cmd.part] || 0
    const next = Math.min(2, prev + 1)
    return {
      duplicate: false,
      state: {
        ...current,
        sandcastle: { parts: { ...current.sandcastle.parts, [cmd.part]: next }, seq: nextSeq },
        processedActionIds: processed
      }
    }
  }
  return null
}

// Never reveal who chose 'move_on' or expose an unreciprocated choice.
export function resolvePostDate(choices: Record<string, PostChoice> | undefined, a: string, b: string): PostOutcome {
  const ca = choices?.[a]
  const cb = choices?.[b]
  if (!ca || !cb) return 'pending'
  if (ca === 'move_on' || cb === 'move_on') return 'closed'
  if (ca === 'again' && cb === 'again') return 'meet_again'
  return 'stay_friends'
}

export function muralVisible(memory: SharedMemory | null | undefined, currentDateId: string, a: string, b: string): boolean {
  if (!memory || memory.status !== 'approved') return false
  if (memory.sourceDateId === currentDateId) return false
  return memory.approvals.includes(a) && memory.approvals.includes(b)
}

export const weekMs = 168 * 3600 * 1000

export type PilotEventKind = 'preview_open' | 'avatar_saved' | 'date_completed' | 'early_exit'
export type PilotEvent = {
  id: string
  kind: PilotEventKind
  at: number
  pairId?: string
  dateId?: string
  origin?: 'invite' | 'stranger'
  staffOrDemo?: boolean
}
export type CohortBucket = { maturePairs: number; pendingPairs: number; returnedPairs: number; repeatRate: number | null }
export type PilotMetrics = CohortBucket & {
  previewOpens: number
  savedAvatars: number
  optInCount: number
  earlyExits: number
  byCohort: { inviteCouples: CohortBucket; newStrangers: CohortBucket }
}

function summarizeBucket(pairs: { firstAt: number; returned: boolean }[], now: number): CohortBucket {
  let maturePairs = 0, pendingPairs = 0, returnedPairs = 0
  for (const p of pairs) {
    if (now - p.firstAt >= weekMs) {
      maturePairs++
      if (p.returned) returnedPairs++
    } else {
      pendingPairs++
    }
  }
  return {
    maturePairs,
    pendingPairs,
    returnedPairs,
    repeatRate: maturePairs > 0 ? Math.round((returnedPairs / maturePairs) * 1000) / 10 : null
  }
}

// Exact PLAN.md metric: unordered pair counted once by earliest completed visit;
// return counts only for a different completed session within 168 hours.
export function computePilotMetrics(events: PilotEvent[], now: number, optInCount: number): PilotMetrics {
  let previewOpens = 0, savedAvatars = 0, earlyExits = 0
  const byPair = new Map<string, { sessions: Map<string, number>; origin: 'invite' | 'stranger' }>()
  for (const ev of events) {
    if (ev.staffOrDemo) continue
    if (ev.kind === 'preview_open') previewOpens++
    else if (ev.kind === 'avatar_saved') savedAvatars++
    else if (ev.kind === 'early_exit') earlyExits++
    else if (ev.kind === 'date_completed' && ev.pairId && ev.dateId) {
      const entry = byPair.get(ev.pairId) || { sessions: new Map<string, number>(), origin: ev.origin || 'stranger' }
      const existingAt = entry.sessions.get(ev.dateId)
      if (existingAt === undefined || ev.at < existingAt) entry.sessions.set(ev.dateId, ev.at)
      byPair.set(ev.pairId, entry)
    }
  }
  const allPairs: { firstAt: number; returned: boolean }[] = []
  const inviteCouples: { firstAt: number; returned: boolean }[] = []
  const newStrangers: { firstAt: number; returned: boolean }[] = []
  for (const { sessions, origin } of byPair.values()) {
    const sorted = [...sessions.entries()].sort((a, b) => a[1] - b[1])
    if (!sorted.length) continue
    const [firstId, firstAt] = sorted[0]
    const returned = sorted.some(([dateId, at]) => dateId !== firstId && at >= firstAt && at - firstAt <= weekMs)
    const row = { firstAt, returned }
    allPairs.push(row)
    if (origin === 'invite') inviteCouples.push(row)
    else newStrangers.push(row)
  }
  return {
    ...summarizeBucket(allPairs, now),
    previewOpens,
    savedAvatars,
    optInCount,
    earlyExits,
    byCohort: {
      inviteCouples: summarizeBucket(inviteCouples, now),
      newStrangers: summarizeBucket(newStrangers, now)
    }
  }
}

export function beachBounds() {
  return { left: -10, right: 10, front: 7, back: -7, sandcastle: { x: 0, z: 0.5 }, mural: { x: -4.2, z: -2.0 }, lighthouse: { x: 5.5, z: -4.2 } }
}
