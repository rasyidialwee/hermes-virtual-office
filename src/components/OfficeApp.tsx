'use client'

import { useEffect, useRef } from 'react'
import dynamic from 'next/dynamic'
import { fetchJson } from '@/lib/api'
import { useOffice, type MeetingSummary, type ProfileRow } from '@/lib/store'
import ChatPanel from './ChatPanel'
import MeetingPanel from './MeetingPanel'

const Office3D = dynamic(() => import('@/office/Office3D'), { ssr: false })

export default function OfficeApp() {
  const {
    profiles,
    meeting,
    focused,
    chatAgent,
    chatOpen,
    menuAgent,
    gatherOpen,
    error,
    openAgentMenu,
    closeAgentMenu,
    showRoom,
    talkTo,
    setChatOpen,
    setGatherOpen,
    setRoster,
    setError,
  } = useOffice()

  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    const pull = async () => {
      const res = await fetchJson<{
        profiles?: ProfileRow[]
        meeting?: MeetingSummary
      }>('/api/profiles')
      if (cancelled) return
      if (!res.ok) {
        setError(res.error)
        return
      }
      setError(null)
      setRoster(res.data?.profiles ?? [], res.data?.meeting ?? null)
    }
    void pull()
    const t = window.setInterval(pull, 1500)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [setRoster, setError])

  useEffect(() => {
    if (!menuAgent) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAgentMenu()
    }
    const onPointer = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeAgentMenu()
      }
    }
    window.addEventListener('keydown', onKey)
    // delay so the opening click doesn't immediately close
    const t = window.setTimeout(() => window.addEventListener('pointerdown', onPointer), 0)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [menuAgent, closeAgentMenu])

  const chatRow = profiles.find((p) => p.name === chatAgent)
  const menuRow = profiles.find((p) => p.name === menuAgent)

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" />
          <div>
            <div className="brand-name">Hermes Office</div>
            <div className="brand-sub">
              {profiles.length} room{profiles.length === 1 ? '' : 's'}
              {meeting ? ` · ${meeting.status}: ${meeting.topic}` : ''}
            </div>
          </div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn primary" onClick={() => setGatherOpen(true)}>
            Gather
          </button>
        </div>
      </header>

      {error && <div className="error-banner top-error">{error}</div>}

      <main className="stage">
        <Office3D
          profiles={profiles.map((p) => ({ name: p.name, status: p.status, theme: p.theme }))}
          meeting={meeting}
          focusName={focused}
          onSelect={(name) => openAgentMenu(name)}
        />
        <div className="agent-bar" aria-label="Agents">
          {profiles.map((p) => (
            <button
              key={p.name}
              type="button"
              className={`agent-chip ${focused === p.name || menuAgent === p.name ? 'on' : ''}`}
              data-status={p.status}
              style={
                p.theme
                  ? { borderColor: `#${p.theme.accent.toString(16).padStart(6, '0')}` }
                  : undefined
              }
              onClick={() => openAgentMenu(p.name)}
              title={p.theme ? `${p.theme.title} — ${p.theme.tagline}` : p.name}
            >
              <span className="agent-chip-name">{p.name}</span>
              {p.theme && <span className="agent-chip-role">{p.theme.title}</span>}
            </button>
          ))}
        </div>

        {menuAgent && menuRow && (
          <div className="agent-menu" ref={menuRef} role="menu" aria-label={`${menuAgent} actions`}>
            <div className="agent-menu-head">
              <strong>{menuAgent}</strong>
              {menuRow.theme && <span>{menuRow.theme.title}</span>}
            </div>
            <button type="button" role="menuitem" onClick={() => showRoom(menuAgent)}>
              Show room
            </button>
            <button type="button" role="menuitem" onClick={() => talkTo(menuAgent)}>
              Talk
            </button>
          </div>
        )}

        <div className="view-hint">
          click a name · Show room or Talk · scroll for campus
        </div>
      </main>

      <ChatPanel
        agent={chatAgent}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        currentModel={chatRow?.model}
        themeTitle={chatRow?.theme?.title}
        themeTagline={chatRow?.theme?.tagline}
      />
      <MeetingPanel
        open={gatherOpen}
        onClose={() => setGatherOpen(false)}
        profiles={profiles.map((p) => p.name)}
      />
    </div>
  )
}
