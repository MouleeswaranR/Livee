export const cachePrefix = 'datee-shell-'

const forbiddenSegments = [
  '/v2/', '/rpc/', '/ws', '/api/', '/nakama', '/profile', '/chat',
  '/family', '/photo', '/media', '/garden', '/resident', '/social', '/pilot', '/access'
]
const publicExtensions = ['.html', '.js', '.css', '.svg', '.png', '.webp', '.woff2', '.glb', '.webmanifest']

// Strict allowlist + denylist: private profiles, chat, family, photos, RPCs, and cross-origin data never enter the shared cache.
export function isCacheableRequest(
  appOrigin: string,
  requestUrl: string,
  method: string,
  hasAuthHeader: boolean
): boolean {
  if (method !== 'GET' || hasAuthHeader) return false
  let url: URL
  try { url = new URL(requestUrl, appOrigin) } catch { return false }
  if (url.origin !== appOrigin) return false
  const lower = url.pathname.toLowerCase()
  if (forbiddenSegments.some(seg => lower.includes(seg))) return false
  if (url.search && !url.search.startsWith('?v=')) return false
  if (lower === '/' || lower === '/index.html' || lower === '/sw.js') return lower !== '/sw.js'
  return publicExtensions.some(ext => lower.endsWith(ext))
}

export function shouldOfferInstall(state: {
  hasMeaningfulExperience: boolean
  hasScheduledDate: boolean
  dismissed: boolean
  installed: boolean
}): boolean {
  if (state.installed || state.dismissed) return false
  return state.hasMeaningfulExperience || state.hasScheduledDate
}

export type ReminderPrefs = {
  enabled: boolean
  discreet: boolean
  leadMinutes: 15 | 60 | 180
}
export function defaultReminderPrefs(): ReminderPrefs {
  return { enabled: true, discreet: true, leadMinutes: 60 }
}
export function formatReminderPreview(
  venue: 'cafe' | 'beach',
  scheduledFor: number,
  discreet: boolean
): { title: string; body: string } {
  if (discreet) {
    return { title: 'DateE reminder', body: 'You have an upcoming scheduled visit.' }
  }
  const time = new Date(scheduledFor).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return {
    title: 'Upcoming visit',
    body: `${venue === 'beach' ? 'Sunset Beach' : 'Café'} visit scheduled around ${time}.`
  }
}
