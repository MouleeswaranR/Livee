import { create } from 'zustand'
import { defaultReminderPrefs, shouldOfferInstall, type ReminderPrefs } from '../shared/pwa'

const milestoneKey = 'datee.milestone.v1'
const dismissedKey = 'datee.install.dismissed.v1'
const reminderKey = 'datee.reminders.v1'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function readReminders(): ReminderPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(reminderKey) || '{}')
    const lead = [15, 60, 180].includes(raw.leadMinutes) ? raw.leadMinutes : 60
    return {
      enabled: raw.enabled !== false,
      discreet: raw.discreet !== false,
      leadMinutes: lead
    }
  } catch {
    return defaultReminderPrefs()
  }
}
function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
}

type PwaState = {
  online: boolean
  updateWaiting: boolean
  canPromptInstall: boolean
  installed: boolean
  dismissed: boolean
  hasMilestone: boolean
  hasScheduledDate: boolean
  reminders: ReminderPrefs
  browserNoticePermission: NotificationPermission | 'unsupported'
}

export const usePwa = create<PwaState>(() => ({
  online: navigator.onLine,
  updateWaiting: false,
  canPromptInstall: false,
  installed: isStandalone(),
  dismissed: localStorage.getItem(dismissedKey) === 'yes',
  hasMilestone: localStorage.getItem(milestoneKey) === 'yes',
  hasScheduledDate: false,
  reminders: readReminders(),
  browserNoticePermission: typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}))

let deferredPrompt: BeforeInstallPromptEvent | null = null
let waitingWorker: ServiceWorker | null = null
let initialized = false
let shouldReloadOnControl = false

export function initPwa() {
  if (initialized) return
  initialized = true
  window.addEventListener('online', () => usePwa.setState({ online: true }))
  window.addEventListener('offline', () => usePwa.setState({ online: false }))
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    usePwa.setState({ canPromptInstall: true })
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    usePwa.setState({ installed: true, canPromptInstall: false })
  })
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    const hadController = !!navigator.serviceWorker.controller
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(reg => {
      if (reg.waiting) {
        waitingWorker = reg.waiting
        usePwa.setState({ updateWaiting: true })
      }
      reg.addEventListener('updatefound', () => {
        const next = reg.installing
        if (!next) return
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = next
            usePwa.setState({ updateWaiting: true })
          }
        })
      })
    }).catch(() => {})
    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Never force-reload on first-time SW claim or when another tab triggered the upgrade.
      if (shouldReloadOnControl && !reloading) {
        reloading = true
        location.reload()
        return
      }
      if (hadController) {
        waitingWorker = null
        usePwa.setState({ updateWaiting: true })
      }
    })
  }
}

export function markMilestone() {
  localStorage.setItem(milestoneKey, 'yes')
  usePwa.setState({ hasMilestone: true })
}
export function setHasScheduledDate(value: boolean) {
  usePwa.setState({ hasScheduledDate: value })
}
export function dismissInstall() {
  localStorage.setItem(dismissedKey, 'yes')
  usePwa.setState({ dismissed: true })
}
export function hydrateReminderPrefs(saved?: Partial<ReminderPrefs>) {
  if (!saved) return
  const lead = saved.leadMinutes === 15 || saved.leadMinutes === 60 || saved.leadMinutes === 180 ? saved.leadMinutes : usePwa.getState().reminders.leadMinutes
  const next: ReminderPrefs = {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : usePwa.getState().reminders.enabled,
    discreet: typeof saved.discreet === 'boolean' ? saved.discreet : usePwa.getState().reminders.discreet,
    leadMinutes: lead
  }
  localStorage.setItem(reminderKey, JSON.stringify(next))
  usePwa.setState({ reminders: next })
}
export function updateReminderPrefs(patch: Partial<ReminderPrefs>) {
  const next = { ...usePwa.getState().reminders, ...patch }
  localStorage.setItem(reminderKey, JSON.stringify(next))
  usePwa.setState({ reminders: next })
  return next
}
export async function requestBrowserNotifications() {
  if (typeof Notification === 'undefined') return 'unsupported' as const
  const result = await Notification.requestPermission()
  usePwa.setState({ browserNoticePermission: result })
  return result
}
export async function triggerInstall(): Promise<'accepted' | 'dismissed' | 'manual'> {
  if (!deferredPrompt) return 'manual'
  await deferredPrompt.prompt()
  const { outcome } = await deferredPrompt.userChoice
  deferredPrompt = null
  usePwa.setState({ canPromptInstall: false, installed: outcome === 'accepted' })
  return outcome
}
export function applyUpdate() {
  if (waitingWorker) {
    shouldReloadOnControl = true
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  } else {
    location.reload()
  }
}
export function showInstallBanner(s: PwaState) {
  return shouldOfferInstall({
    hasMeaningfulExperience: s.hasMilestone,
    hasScheduledDate: s.hasScheduledDate,
    dismissed: s.dismissed,
    installed: s.installed
  })
}
