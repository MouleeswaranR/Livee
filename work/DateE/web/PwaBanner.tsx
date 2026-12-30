import { useState } from 'react'
import { Download, RefreshCw, WifiOff, X } from 'lucide-react'
import { applyUpdate, dismissInstall, showInstallBanner, triggerInstall, usePwa } from './pwa'
import './pwa.css'

export function PwaBanner() {
  const state = usePwa()
  const [installHint, setInstallHint] = useState('')
  const offerInstall = showInstallBanner(state)
  if (state.online && !state.updateWaiting && !offerInstall) return null

  return <div className="pwa-bar" aria-live="polite">
    {!state.online && <div className="pwa-card offline" role="status">
      <WifiOff size={16} />
      <span>You’re offline. Cached guest previews and drafts still work; live chat and accounts need the DateE host.</span>
    </div>}
    {state.updateWaiting && <div className="pwa-card update" role="status">
      <RefreshCw size={16} />
      <span>A newer version of DateE is ready. Your drafts stay safe.</span>
      <button type="button" onClick={applyUpdate}>Update now</button>
    </div>}
    {state.online && !state.updateWaiting && offerInstall && <div className="pwa-card" role="region" aria-label="Install DateE">
      <Download size={16} />
      <span>{installHint || 'Add DateE to your device for quick return visits. Browser mode always works too.'}</span>
      <button type="button" onClick={async () => {
        const result = await triggerInstall()
        if (result === 'manual') {
          setInstallHint('Use your browser menu → “Install app” or “Add to Home Screen”.')
        }
      }}>Install app</button>
      <button type="button" className="ghost-btn" aria-label="Dismiss install offer" onClick={dismissInstall}><X size={15} /></button>
    </div>}
  </div>
}
