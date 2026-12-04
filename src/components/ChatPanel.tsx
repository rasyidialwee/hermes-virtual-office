'use client'

import { useEffect, useRef, useState } from 'react'
import { fetchJson } from '@/lib/api'
import ModelPicker, { type ModelChoice } from './ModelPicker'

type Message = { role: 'user' | 'assistant'; content: string; ts: number }

export default function ChatPanel({
  agent,
  open,
  onClose,
  currentModel,
  themeTitle,
  themeTagline,
}: {
  agent: string | null
  open: boolean
  onClose: () => void
  currentModel?: string | null
  themeTitle?: string | null
  themeTagline?: string | null
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [models, setModels] = useState<ModelChoice[]>([])
  const [model, setModel] = useState('')
  const scroller = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open || !agent) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setErr(null)
      const res = await fetchJson<{ messages?: Message[] }>(
        `/api/chat?agent=${encodeURIComponent(agent)}`,
      )
      if (cancelled) return
      if (!res.ok) setErr(res.error)
      else setMessages(res.data?.messages ?? [])
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [open, agent])

  useEffect(() => {
    if (!open) return
    void fetchJson<{ models?: ModelChoice[] }>('/api/models').then((res) => {
      if (res.ok) setModels(res.data?.models ?? [])
    })
  }, [open])

  useEffect(() => {
    setModel(currentModel || '')
  }, [currentModel, agent])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [messages, busy])

  async function send() {
    if (!agent || !draft.trim() || busy) return
    const text = draft.trim()
    setDraft('')
    setBusy(true)
    setErr(null)
    setMessages((m) => [...m, { role: 'user', content: text, ts: Date.now() }])
    const res = await fetchJson<{ reply?: string }>('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent, message: text }),
    })
    setBusy(false)
    if (!res.ok) {
      setErr(res.error)
      return
    }
    setMessages((m) => [
      ...m,
      { role: 'assistant', content: res.data?.reply || '(empty reply)', ts: Date.now() },
    ])
  }

  async function changeModel(next: string, provider?: string) {
    if (!agent || !next) return
    setModel(next)
    const res = await fetchJson('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: agent, model: next, provider }),
    })
    if (!res.ok) setErr(res.error)
  }

  if (!open || !agent) return null

  return (
    <aside className="panel chat-panel" role="dialog" aria-label={`Chat with ${agent}`}>
      <header className="panel-head">
        <div>
          <strong>{agent}</strong>
          <div className="muted">
            {themeTitle ? `${themeTitle}` : 'Agent'}
            {themeTagline ? ` · ${themeTagline}` : ' · chat with memory'}
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>

      <div className="panel-row">
        <ModelPicker value={model} onChange={changeModel} models={models} title="Model for this profile" />
      </div>

      <div className="chat-log" ref={scroller}>
        {loading && <div className="muted pad">loading…</div>}
        {!loading && !messages.length && (
          <div className="muted pad">Say hello to start a conversation.</div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`bubble-row ${m.role}`}>
            <div className="bubble">{m.content}</div>
          </div>
        ))}
        {busy && <div className="muted pad">{agent} is thinking…</div>}
      </div>

      {err && <div className="error-banner">{err}</div>}

      <form
        className="chat-compose"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <input
          className="input"
          value={draft}
          disabled={busy}
          placeholder={`Message ${agent}…`}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn primary" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
    </aside>
  )
}
