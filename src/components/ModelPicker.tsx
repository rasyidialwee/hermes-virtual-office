'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

export type ModelChoice = { model: string; provider: string; label: string }

export function filterModels(
  models: ModelChoice[],
  query: string,
  limit = 80,
): { shown: ModelChoice[]; total: number } {
  const needle = query.trim().toLowerCase()
  const hit =
    needle.length >= 3 ? models.filter((m) => m.label.toLowerCase().includes(needle)) : models
  return { shown: hit.slice(0, limit), total: hit.length }
}

export default function ModelPicker({
  value,
  onChange,
  models,
  emptyLabel = 'pilih model…',
  disabled,
  title,
}: {
  value: string
  onChange: (model: string, provider?: string) => void
  models: ModelChoice[]
  emptyLabel?: string
  disabled?: boolean
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  const hit = models.find((m) => m.model === value)
  const { shown, total } = useMemo(() => filterModels(models, query), [models, query])
  const text = open ? query : hit?.label ?? emptyLabel

  useEffect(() => {
    if (!open) return
    const onDoc = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  function choose(model: string, provider?: string) {
    onChange(model, provider)
    setOpen(false)
    setQuery('')
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      if (open) event.preventDefault()
      return setOpen(false)
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) return setOpen(true)
      const next = active + (event.key === 'ArrowDown' ? 1 : -1)
      setActive(Math.max(0, Math.min(shown.length - 1, next)))
      return
    }
    if (event.key === 'Enter' && open && shown[active]) {
      event.preventDefault()
      choose(shown[active].model, shown[active].provider)
    }
  }

  return (
    <div className="model-picker" ref={box}>
      <input
        className="input"
        value={text}
        disabled={disabled}
        title={title}
        placeholder={emptyLabel}
        role="combobox"
        aria-expanded={open}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          if (!open) setOpen(true)
        }}
        onFocus={() => {
          setOpen(true)
          setQuery('')
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div className="model-menu" role="listbox">
          {shown.map((m, i) => (
            <button
              key={`${m.provider}/${m.model}`}
              type="button"
              role="option"
              aria-selected={i === active}
              className="model-item"
              data-active={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(m.model, m.provider)
              }}
            >
              {m.label}
            </button>
          ))}
          {!shown.length && <div className="model-empty">no matching model</div>}
          {total > shown.length && (
            <div className="model-empty">…{total - shown.length} more — type to filter</div>
          )}
        </div>
      )}
    </div>
  )
}
