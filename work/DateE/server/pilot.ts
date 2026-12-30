import { computePilotMetrics, type PilotEvent, type PilotEventKind } from '../shared/date'
import { auth, get, list, people, pilot, put } from './store'

type NK = nkruntime.Nakama

export function isOptedIn(nk: NK, userId: string): boolean {
  const row = get(nk, people, userId)?.value
  return row?.profile?.analyticsOptIn === true
}
export function isStaff(nk: NK, userId: string): boolean {
  return !!get(nk, auth, 'moderator-' + userId)
}

// Store ONLY privacy-safe event metadata. Never accept or write message/drawing text.
export function recordPilotEvent(
  nk: NK,
  kind: PilotEventKind,
  at: number,
  extra: { pairId?: string; dateId?: string; origin?: 'invite' | 'stranger'; userIds?: string[] } = {}
) {
  const users = extra.userIds || []
  if (users.length && !users.every(id => isOptedIn(nk, id))) return false
  const staffOrDemo = users.some(id => isStaff(nk, id))
  const id = nk.uuidv4()
  const ev: PilotEvent = {
    id, kind, at,
    pairId: extra.pairId,
    dateId: extra.dateId,
    origin: extra.origin,
    staffOrDemo
  }
  nk.storageWrite([put(pilot, 'ev-' + id, ev)])
  return true
}

export function pilotDashboard(nk: NK, now: number) {
  const events: PilotEvent[] = list(nk, pilot)
    .filter(r => r.key.startsWith('ev-'))
    .map(r => r.value as PilotEvent)
  let optInCount = 0
  for (const row of list(nk, people)) {
    if (row.value?.profile?.analyticsOptIn === true && !isStaff(nk, row.key)) optInCount++
  }
  return computePilotMetrics(events, now, optInCount)
}
