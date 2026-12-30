import { sanitizeText } from './life.ts'

export const pregnancyChance = 0.03
export const pregnancyVirtualMonths = 10
export const pregnancyRealDays = 90
export const pregnancyRealMs = pregnancyRealDays * 86400000
export const adultAgingYearMs = 365 * 86400000

export const familyPaths = ['child_free', 'adoption', 'pregnancy'] as const
export type FamilyPath = typeof familyPaths[number]

export const nurseryThemes = ['clouds', 'meadow', 'stars', 'rainbows'] as const
export type NurseryTheme = typeof nurseryThemes[number]

export const parentingActivities = ['bedtime_story', 'first_steps', 'finger_painting', 'park_picnic'] as const
export type ParentingActivity = typeof parentingActivities[number]

export type NurseryConfig = {
  theme: NurseryTheme
  crib: string
  mobile: string
  wallArt: string
}

export function cleanNursery(raw: unknown): NurseryConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    theme: nurseryThemes.includes(r.theme as NurseryTheme) ? r.theme as NurseryTheme : 'clouds',
    crib: sanitizeText(r.crib, 40) || 'Natural oak crib',
    mobile: sanitizeText(r.mobile, 40) || 'Paper stars',
    wallArt: sanitizeText(r.wallArt, 40) || 'Warm sunset print'
  }
}

export function resolvePregnancyOutcome(roll: number): 'pregnant' | 'not_pregnant' {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new RangeError('Roll must be in [0, 1)')
  return roll < pregnancyChance ? 'pregnant' : 'not_pregnant'
}

export function computePregnancyProgress(startedAt: number, now: number, clockScale = 1): {
  virtualMonths: number
  complete: boolean
  effectiveElapsedMs: number
} {
  const scale = Number.isFinite(clockScale) && clockScale > 0 ? Math.min(clockScale, 100000) : 1
  const elapsed = Math.max(0, now - startedAt) * scale
  const rawMonths = (elapsed / pregnancyRealMs) * pregnancyVirtualMonths
  const virtualMonths = Math.min(pregnancyVirtualMonths, Math.round(rawMonths * 100) / 100)
  return {
    virtualMonths,
    complete: rawMonths >= pregnancyVirtualMonths,
    effectiveElapsedMs: elapsed
  }
}

export function computeAdultVisualYears(startedAt: number, now: number, enabled: boolean): number {
  if (!enabled) return 0
  const elapsed = Math.max(0, now - startedAt)
  return Math.floor((elapsed / adultAgingYearMs) * 10) / 10
}

export function createSimulatedChild(id: string, name: string, origin: 'adoption' | 'pregnancy', bornAt: number) {
  return {
    id,
    name: sanitizeText(name, 30) || 'Little Star',
    origin,
    bornAt,
    isSimulatedCharacter: true as const,
    hasDatingAccount: false as const,
    hasSocialAccount: false as const
  }
}

export type SimulatedChild = ReturnType<typeof createSimulatedChild>

export function childLifeStage(bornAt: number, now: number, clockScale = 1): string {
  const scale = Number.isFinite(clockScale) && clockScale > 0 ? Math.min(clockScale, 100000) : 1
  const virtualMonths = ((Math.max(0, now - bornAt) * scale) / pregnancyRealMs) * 10
  if (virtualMonths < 12) return 'Infant'
  if (virtualMonths < 36) return 'Toddler'
  if (virtualMonths < 120) return 'Child'
  return 'Growing storyteller'
}
