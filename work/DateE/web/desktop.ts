export type StreetQuality = 'low' | 'full' | 'ultra'

type DesktopBridge = {
  isDesktop?: boolean
}

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false
  return (window as { dateeDesktop?: DesktopBridge }).dateeDesktop?.isDesktop === true
}

export function readStreetQuality(): StreetQuality {
  if (typeof window === 'undefined') return 'full'
  const raw = localStorage.streetQuality
  if (raw === 'ultra' && isDesktopApp()) return 'ultra'
  if (raw === 'low') return 'low'
  if (raw === 'full') return 'full'
  return window.innerWidth < 700 ? 'low' : 'full'
}

export function writeStreetQuality(next: StreetQuality): StreetQuality {
  const safe: StreetQuality = next === 'ultra' && !isDesktopApp() ? 'full' : next
  localStorage.streetQuality = safe
  return safe
}
