'use client'

import { useEffect, useState } from 'react'
import { fetchJson } from '@/lib/api'

type Turn = {
  speaker: string
  text: string
  kind: string
  at: string
}

type Meeting = {
  id: string
  topic: string
  participants: string[]
  maxRounds: number
  status: string
  turns: Turn[]
  minutes: string | null
  currentSpeaker: string | null
  error?: string
}

export default function MeetingPanel({
  open,
  onClose,
  profiles,
}: {
  open: boolean
  onClose: () => void
  profiles: string[]
}) {
  const [selected, setSelected] = useState<string[]>([])
  const [topic, setTopic] = useState('')
  const [rounds, setRounds] = useState(3)
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [interject, setInterject] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const pull = async () => {
      const res = await fetchJson<{ active?: Meeting | null }>('/api/meeting')
      if (cancelled) return
      if (res.ok) setMeeting(res.data?.active ?? null)
    }
    void pull()
    const t = window.setInterval(pull, 1500)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [open])

  function toggle(name: string) {
    setSelected((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]))
  }

  async function start() {
    setBusy(true)
    setErr(null)
    const res = await fetchJson<{ meeting?: Meeting }>('/api/meeting', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participants: selected, topic, maxRounds: rounds }),
    })
    setBusy(false)
    if (!res.ok) {
      setErr(res.error)
      return
    }
    setMeeting(res.data?.meeting ?? null)
  }

  async function stop() {
    if (!meeting) return
    setBusy(true)
    const res = await fetchJson(`/api/meeting/${meeting.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop' }),
    })
    setBusy(false)
    if (!res.ok) setErr(res.error)
  }

  async function sendInterject() {
    if (!meeting || !interject.trim()) return
    const res = await fetchJson(`/api/meeting/${meeting.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'interject', text: interject.trim() }),
    })
    if (!res.ok) setErr(res.error)
    else setInterject('')
  }

  if (!open) return null

  const live =
    meeting &&
    (meeting.status === 'gathering' ||
      meeting.status === 'running' ||
      meeting.status === 'minutes')

  return (
    <aside className="panel meeting-panel" role="dialog" aria-label="Gather meeting">
      <header className="panel-head">
        <div>
          <strong>Gather</strong>
          <div className="muted">pick agents · set a topic · let them talk</div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>

      {!live && (
        <div className="pad stack">
          <label className="field">
            <span>Topic</span>
            <input
              className="input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What should they discuss?"
            />
          </label>
          <label className="field">
            <span>Rounds</span>
            <input
              className="input"
              type="number"
              min={1}
              max={10}
              value={rounds}
              onChange={(e) => setRounds(Number(e.target.value) || 3)}
            />
          </label>
          <div className="field">
            <span>Participants</span>
            <div className="chip-row">
              {profiles.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`chip ${selected.includes(p) ? 'on' : ''}`}
                  onClick={() => toggle(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn primary"
            disabled={busy || selected.length < 2 || !topic.trim()}
            onClick={() => void start()}
          >
            Start meeting
          </button>
        </div>
      )}

      {meeting && (
        <div className="pad stack">
          <div className="meeting-meta">
            <strong>{meeting.topic}</strong>
            <span className="pill">{meeting.status}</span>
            {meeting.currentSpeaker && (
              <span className="muted">speaking: {meeting.currentSpeaker}</span>
            )}
          </div>
          <div className="chat-log meeting-log">
            {meeting.turns
              .filter((t) => t.kind !== 'minutes')
              .map((t, i) => (
                <div key={i} className={`bubble-row ${t.kind === 'user' ? 'user' : 'assistant'}`}>
                  <div className="bubble">
                    <strong>{t.speaker}</strong>
                    {t.kind === 'pass' ? ' · PASS' : ''}
                    <div>{t.text}</div>
                  </div>
                </div>
              ))}
          </div>
          {meeting.minutes && (
            <pre className="minutes">{meeting.minutes}</pre>
          )}
          {live && (
            <div className="chat-compose">
              <input
                className="input"
                value={interject}
                placeholder="Interject…"
                onChange={(e) => setInterject(e.target.value)}
              />
              <button type="button" className="btn" onClick={() => void sendInterject()}>
                Say
              </button>
              <button type="button" className="btn danger" disabled={busy} onClick={() => void stop()}>
                Stop
              </button>
            </div>
          )}
        </div>
      )}

      {err && <div className="error-banner">{err}</div>}
    </aside>
  )
}
