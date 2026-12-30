import { useState, type FormEvent } from 'react'
import { Check, Compass, Eraser, Palette, Puzzle, Sparkles, Castle, Calendar } from 'lucide-react'
import {
  mysterySymbols, napkinCols, napkinPalette, sandcastleParts,
  type ActivitiesState, type ActivityCommand, type ActivityKind, type PostChoice, type PostOutcome
} from '../shared/date'
import './date.css'

export type MemoryView = {
  id: string; sourceDateId: string; sceneVersion: number
  status: 'pending' | 'approved' | 'withdrawn'
  approvals: string[]; approvedByMe: boolean; drawing: number[]
}

export function MuralPreview({ drawing, label }: { drawing: number[]; label: string }) {
  return <div className="mural-card" role="region" aria-label={label}>
    <strong><Sparkles size={14} /> {label}</strong>
    <div className="mural-mini" aria-hidden="true">
      {drawing.map((color, i) => <span key={i} style={{ background: napkinPalette[color] || napkinPalette[0] }} />)}
    </div>
  </div>
}

export function ActivityPanel({
  activeTab, setActiveTab, activities, myClues, currentDateId, memory, muralVisible,
  onAction, onPropose, onApprove, onWithdraw
}: {
  activeTab: ActivityKind
  setActiveTab: (k: ActivityKind) => void
  activities: ActivitiesState
  myClues: readonly string[]
  currentDateId: string
  memory: MemoryView | null
  muralVisible: boolean
  onAction: (cmd: ActivityCommand) => Promise<void>
  onPropose: () => Promise<void>
  onApprove: () => Promise<void>
  onWithdraw: () => Promise<void>
}) {
  const [ink, setInk] = useState(1)
  const hasInk = activities.napkin.cells.some(c => c > 0)
  const sandLevel = Object.values(activities.sandcastle.parts).reduce((a, b) => a + b, 0)
  const sandMax = sandcastleParts.length * 2

  return <div className="act-box">
    <div className="act-tabs" role="tablist" aria-label="Shared date activities">
      <button role="tab" aria-pressed={activeTab === 'napkin'} onClick={() => setActiveTab('napkin')}><Palette size={14} /> Napkin</button>
      <button role="tab" aria-pressed={activeTab === 'mystery'} onClick={() => setActiveTab('mystery')}><Puzzle size={14} /> Mystery</button>
      <button role="tab" aria-pressed={activeTab === 'sandcastle'} onClick={() => setActiveTab('sandcastle')}><Castle size={14} /> Sandcastle</button>
    </div>

    {activeTab === 'napkin' && <>
      <div className="napkin-palette" aria-label="Ink colors">
        {napkinPalette.map((hex, i) => <button key={hex} type="button" className="swatch"
          aria-label={i === 0 ? 'Eraser' : `Color ${i}`} aria-pressed={ink === i}
          style={{ background: hex }} onClick={() => setInk(i)} />)}
        <button type="button" onClick={() => void onAction({ kind: 'napkin', op: 'constellation' })}><Sparkles size={14} /> Constellation</button>
        <button type="button" onClick={() => void onAction({ kind: 'napkin', op: 'clear' })}><Eraser size={14} /> Clear</button>
      </div>
      <div className="napkin-grid" role="grid" aria-label="Shared napkin drawing grid">
        {activities.napkin.cells.map((c, idx) => {
          const row = Math.floor(idx / napkinCols) + 1
          const col = (idx % napkinCols) + 1
          return <button key={idx} type="button" className="napkin-cell"
            aria-label={`Row ${row} column ${col}`}
            style={{ background: napkinPalette[c] || napkinPalette[0] }}
            onClick={() => void onAction({ kind: 'napkin', op: 'paint', index: idx, color: ink })} />
        })}
      </div>
      <div className="tools">
        {hasInk && (!memory || memory.sourceDateId !== currentDateId) &&
          <button type="button" onClick={() => void onPropose()}>Propose shared memory</button>}
        {memory && memory.sourceDateId === currentDateId && !memory.approvedByMe &&
          <button type="button" className="cta" onClick={() => void onApprove()}><Check size={14} /> Approve shared memory</button>}
        {memory && memory.approvedByMe && memory.status !== 'approved' &&
          <span className="pill">Waiting for partner approval</span>}
        {memory && memory.status === 'approved' &&
          <span className="pill good"><Sparkles size={13} /> Saved as pair-only mural</span>}
        {memory && memory.status !== 'withdrawn' &&
          <button type="button" onClick={() => void onWithdraw()}>Withdraw memory</button>}
      </div>
      {muralVisible && memory?.drawing?.length ? <MuralPreview drawing={memory.drawing} label="Pair-only mural from your saved date" /> : null}
    </>}

    {activeTab === 'mystery' && <>
      <p style={{ margin: 0, fontSize: 13.5 }}>Solve the Observatory Key lock together. You see your clues below:</p>
      <ul className="mystery-clues">{myClues.map(clue => <li key={clue}>{clue}</li>)}</ul>
      <div className="mystery-slots">
        {[0, 1, 2].map(slot => <label key={slot}>Slot {slot + 1}
          <select aria-label={`Mystery slot ${slot + 1}`} value={activities.mystery.slots[slot] || ''}
            onChange={e => e.target.value && void onAction({ kind: 'mystery', op: 'set', slot, symbol: e.target.value })}>
            <option value="">Choose…</option>
            {mysterySymbols.map(sym => <option key={sym} value={sym}>{sym}</option>)}
          </select>
        </label>)}
      </div>
      {activities.mystery.solved ? <span className="pill good"><Compass size={14} /> Mystery solved together!</span> :
        <span className="pill">Attempts: {activities.mystery.attempts}</span>}
    </>}

    {activeTab === 'sandcastle' && <>
      <p style={{ margin: 0, fontSize: 13.5 }}>Build your sunset sandcastle together ({sandLevel}/{sandMax}). Changes show live on Sunset Beach.</p>
      <div className="sand-grid">
        {sandcastleParts.map(part => {
          const lvl = activities.sandcastle.parts[part.id] || 0
          return <button key={part.id} type="button" className={'sand-part lvl' + lvl}
            disabled={lvl >= 2}
            onClick={() => void onAction({ kind: 'sandcastle', op: 'build', part: part.id })}>
            <span>{part.label}</span>
            <small>{lvl === 0 ? 'Add' : lvl === 1 ? 'Upgrade' : 'Done'}</small>
          </button>
        })}
      </div>
    </>}
  </div>
}

export function PostDatePanel({
  myId, serverNow, completedBy, myChoice, outcome, onConfirmComplete, onPostChoice, onSchedule
}: {
  myId: string
  serverNow: number
  completedBy: Record<string, number>
  myChoice: PostChoice | null
  outcome: PostOutcome
  onConfirmComplete: () => Promise<void>
  onPostChoice: (choice: PostChoice) => Promise<void>
  onSchedule: (venue: 'cafe' | 'beach', whenMs: number) => Promise<void>
}) {
  const [venue, setVenue] = useState<'cafe' | 'beach'>('beach')
  const [when, setWhen] = useState(() => new Date(serverNow + 86400000).toISOString().slice(0, 16))
  const iConfirmed = !!completedBy[myId]
  const bothConfirmed = Object.keys(completedBy).length >= 2

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = Date.parse(when)
    if (Number.isFinite(parsed)) void onSchedule(venue, parsed)
  }

  return <div className="act-box post-grid">
    <div className="tools">
      <button type="button" disabled={iConfirmed} onClick={() => void onConfirmComplete()}>
        <Check size={14} /> {bothConfirmed ? 'Visit completed by both' : iConfirmed ? 'Waiting for partner to confirm end' : 'Finish visit'}
      </button>
    </div>
    <div>
      <small style={{ fontWeight: 800 }}>Private next step (only mutual choices are revealed)</small>
      <div className="cafe-controls" style={{ marginTop: 6 }} aria-label="Post-date choice">
        {([['again', 'Meet again'], ['friends', 'Stay friends'], ['move_on', 'Move on']] as const).map(([val, label]) =>
          <button key={val} type="button" aria-pressed={myChoice === val} onClick={() => void onPostChoice(val)}>{label}</button>)}
      </div>
      {outcome === 'meet_again' && <p className="pill good" style={{ marginTop: 8 }}>Mutual! Schedule a second date below.</p>}
      {outcome === 'stay_friends' && <p className="pill good" style={{ marginTop: 8 }}>Both open to staying friends. Schedule another hangout below.</p>}
      {outcome === 'closed' && <p className="pill" style={{ marginTop: 8 }}>No further invitation was unlocked for this visit.</p>}
    </div>
    {(outcome === 'meet_again' || outcome === 'stay_friends') && <form className="post-schedule" onSubmit={submit}>
      <label>Next venue
        <select value={venue} onChange={e => setVenue(e.target.value === 'cafe' ? 'cafe' : 'beach')}>
          <option value="beach">Sunset Beach</option>
          <option value="cafe">Same café</option>
        </select>
      </label>
      <label>Date &amp; time
        <input type="datetime-local" required value={when} onChange={e => setWhen(e.target.value)} />
      </label>
      <button type="submit" className="cta" style={{ gridColumn: '1 / -1' }}><Calendar size={15} /> Schedule next visit</button>
    </form>}
  </div>
}
