/**
 * Read SOUL.md and turn it into a room theme (title, colors, decor style).
 * Filesystem only — no CLI.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { hermesHome } from './profiles'

export type DecorStyle = 'trader' | 'engineer' | 'finance' | 'companion' | 'default'

export type RoomTheme = {
  title: string
  tagline: string
  accent: number
  floor: number
  wall: number
  chair: number
  decor: DecorStyle
}

export async function readSoul(name: string): Promise<string | null> {
  const home = hermesHome()
  const file =
    name === 'default'
      ? path.join(home, 'SOUL.md')
      : path.join(home, 'profiles', name, 'SOUL.md')
  try {
    return await readFile(file, 'utf8')
  } catch {
    return null
  }
}

function hashHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return h % 360
}

function firstQuote(soul: string): string {
  const m = />\s*(.+)/.exec(soul)
  if (m) return m[1].replace(/\*\*/g, '').trim()
  const lines = soul.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  for (const line of lines) {
    if (line.startsWith('#')) continue
    if (line === '---') continue
    return line.replace(/\*\*/g, '').trim()
  }
  return ''
}

function h1Role(soul: string): string | null {
  const m = /^#\s+(.+)$/m.exec(soul)
  if (!m) return null
  const raw = m[1].replace(/^SOUL\.md\s*[—–-]\s*/i, '').trim()
  if (!raw || /^SOUL\.md$/i.test(raw)) return null
  // "SENIOR SOFTWARE ENGINEER" / "SAM" / "Sarah"
  if (raw.length <= 40) return raw
  return raw.slice(0, 40)
}

/** Count regex hits — used to pick the strongest SOUL role signal. */
function score(text: string, patterns: RegExp[]): number {
  let n = 0
  for (const re of patterns) {
    const m = text.match(re)
    if (m) n += m.length
  }
  return n
}

/** Pure: SOUL text → room theme. Covered by scripts/check.ts. */
export function themeFromSoul(name: string, soul: string | null): RoomTheme {
  const text = (soul || '').toLowerCase()
  const quote = firstQuote(soul || '')
  const heading = soul ? h1Role(soul) : null
  const hue = hashHue(name)

  const scores: Record<DecorStyle, number> = {
    companion: score(text, [
      /girlfriend/g,
      /boyfriend/g,
      /sayang/g,
      /flirty/g,
      /naughty/g,
      /tease/g,
      /mesra/g,
      /awak panggil/g,
    ]),
    engineer: score(text, [
      /software engineer/g,
      /laravel/g,
      /typescript/g,
      /maintainable/g,
      /n\+1/g,
      /engineering problem/g,
      /\bphp\b/g,
      /javascript/g,
      /senior software/g,
    ]),
    finance: score(text, [
      /financial advisor/g,
      /debt strategist/g,
      /\bdebt\b/g,
      /hutang/g,
      /akpk/g,
      /emergency savings/g,
      /financial stability/g,
      /wealth creation/g,
      /debt freedom/g,
    ]),
    trader: score(text, [
      /\btrader\b/g,
      /fomo/g,
      /stop loss/g,
      /high-probability/g,
      /opend-/g,
      /moomoo/g,
      /risk-aware/g,
      /position sizing/g,
      /market data/g,
      /pullback/g,
    ]),
    default: 0,
  }

  let decor: DecorStyle = 'default'
  let best = 0
  for (const [k, v] of Object.entries(scores) as [DecorStyle, number][]) {
    if (k === 'default') continue
    if (v > best) {
      best = v
      decor = k
    }
  }

  let title = heading || name
  let accent = hsl(hue, 0.45, 0.48)
  let floor = 0xe8eef5
  let wall = 0xe8ecf2
  let chair = 0x4a5564

  if (decor === 'companion') {
    // Prefer a role label over the person's own name as the door title.
    title =
      heading && !/^SOUL/i.test(heading) && heading.toLowerCase() !== name.toLowerCase()
        ? softTitle(heading)
        : 'Companion'
    accent = 0xd45a8a
    floor = 0xf6e9ee
    wall = 0xf8d5e3 // soft blush wallpaper
    chair = 0xb86b88
  } else if (decor === 'engineer') {
    title = /engineer/i.test(heading || '') ? softTitle(heading!) : 'Engineer'
    accent = 0x3b82f6
    floor = 0xe8eef6
    wall = 0xd9e3f0 // cool blue-grey paint
    chair = 0x334155
  } else if (decor === 'finance') {
    title =
      heading && /advisor|finance/i.test(heading) ? softTitle(heading) : 'Finance'
    accent = 0xc9a227
    floor = 0xf2ebe0
    wall = 0xf0e6d2 // warm cream
    chair = 0x3d4a5c
  } else if (decor === 'trader') {
    title = 'Trader'
    accent = 0x16a34a
    floor = 0xe8f2eb
    wall = 0xbee3db // mint like the 3d-room refs
    chair = 0x1f2937
  } else if (heading && heading.toLowerCase() !== name.toLowerCase()) {
    title = softTitle(heading)
  }

  // mrlah — orange trader suite (reference desk setup)
  if (name.trim().toLowerCase() === 'mrlah') {
    title = 'Trader'
    decor = 'trader'
    accent = 0xea580c
    floor = 0x3d2a1c // dark warm wood
    wall = 0xf5a65b // orange wall panels
    chair = 0x1a1a1a
  }

  const tagline = (quote || `${title}`).slice(0, 52)
  return { title, tagline, accent, floor, wall, chair, decor }
}

function softTitle(s: string): string {
  // "SENIOR SOFTWARE ENGINEER" → "Engineer" when long; keep short names
  if (s.length <= 18) return s
  if (/engineer/i.test(s)) return 'Engineer'
  if (/advisor|finance/i.test(s)) return 'Finance'
  if (/trader/i.test(s)) return 'Trader'
  return s.split(/\s+/).slice(-2).join(' ')
}

function hsl(h: number, s: number, l: number): number {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const R = Math.round((r + m) * 255)
  const G = Math.round((g + m) * 255)
  const B = Math.round((b + m) * 255)
  return (R << 16) | (G << 8) | B
}

export async function themesForProfiles(
  names: string[],
): Promise<Record<string, RoomTheme>> {
  const out: Record<string, RoomTheme> = {}
  await Promise.all(
    names.map(async (name) => {
      const soul = await readSoul(name)
      out[name] = themeFromSoul(name, soul)
    }),
  )
  return out
}
