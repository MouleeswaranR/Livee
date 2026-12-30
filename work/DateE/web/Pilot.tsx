import { useEffect, useState } from 'react'
import { BarChart3 } from 'lucide-react'
import type { PilotMetrics } from '../shared/date'
import { cafeRpc } from './session'
import './date.css'

export function PilotDashboard() {
  const [metrics, setMetrics] = useState<PilotMetrics | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    cafeRpc<PilotMetrics>({ action: 'pilotDashboard' })
      .then(res => { if (alive) setMetrics(res) })
      .catch(() => { if (alive) setError('Pilot dashboard requires moderator access.') })
    return () => { alive = false }
  }, [])

  if (error) return <section className="panel"><h1>Pilot dashboard</h1><p role="status">{error}</p></section>
  if (!metrics) return <section className="panel"><p>Loading aggregate metrics…</p></section>
  const rate = metrics.repeatRate === null ? 'Pending' : `${metrics.repeatRate}% (${metrics.returnedPairs}/${metrics.maturePairs})`
  const fmt = (b: PilotMetrics['byCohort']['inviteCouples']) =>
    b.repeatRate === null ? `Pending (${b.pendingPairs} in window)` : `${b.repeatRate}% (${b.returnedPairs}/${b.maturePairs}), ${b.pendingPairs} pending`

  return <section className="panel">
    <div className="kicker"><BarChart3 size={18} /> Opt-in pilot metrics</div>
    <h1>7-day return rate</h1>
    <p>Counts unordered opted-in pairs once using their earliest visit confirmed complete by both people. Staff, demo accounts, refreshes, and message contents are excluded.</p>
    <div className="pilot-stats">
      <div className="stat-card"><small>Repeat rate (168h)</small><strong>{rate}</strong></div>
      <div className="stat-card"><small>Mature pairs</small><strong>{metrics.maturePairs}</strong></div>
      <div className="stat-card"><small>Pending cohort</small><strong>{metrics.pendingPairs}</strong></div>
      <div className="stat-card"><small>Early exits</small><strong>{metrics.earlyExits}</strong></div>
      <div className="stat-card"><small>Opt-in accounts</small><strong>{metrics.optInCount}</strong></div>
      <div className="stat-card"><small>Preview opens</small><strong>{metrics.previewOpens}</strong></div>
      <div className="stat-card"><small>Saved avatars</small><strong>{metrics.savedAvatars}</strong></div>
    </div>
    <h2>Cohort breakdown</h2>
    <p><strong>Invitation-based couples:</strong> {fmt(metrics.byCohort.inviteCouples)}</p>
    <p><strong>Newly introduced strangers:</strong> {fmt(metrics.byCohort.newStrangers)}</p>
  </section>
}
