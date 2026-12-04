import { NextResponse } from 'next/server'
import { chatTurnsInFlight, isChatInFlight } from '@/lib/hermes/chat'
import { activeMeeting, meetingParticipantsNow } from '@/lib/hermes/meeting'
import { listOfficeProfiles, profileModel } from '@/lib/hermes/profiles'
import { themesForProfiles, type RoomTheme } from '@/lib/hermes/soul'

export const dynamic = 'force-dynamic'

export type ProfileStatus = 'idle' | 'thinking' | 'meeting'

export type ProfileRow = {
  name: string
  model: string | null
  provider: string | null
  status: ProfileStatus
  theme: RoomTheme
}

let cachedNames: { at: number; names: string[] } | null = null
let cachedThemes: { at: number; key: string; themes: Record<string, RoomTheme> } | null = null
const modelCache = new Map<string, { at: number; model: string | null; provider: string | null }>()
const NAMES_TTL_MS = 15_000
const THEMES_TTL_MS = 60_000
const MODEL_TTL_MS = 60_000
let modelRefresh: Promise<void> | null = null

async function officeNames(): Promise<string[]> {
  if (cachedNames && Date.now() - cachedNames.at < NAMES_TTL_MS) return cachedNames.names
  const names = await listOfficeProfiles()
  cachedNames = { at: Date.now(), names }
  return names
}

async function officeThemes(names: string[]): Promise<Record<string, RoomTheme>> {
  const key = names.slice().sort().join(',')
  if (cachedThemes && cachedThemes.key === key && Date.now() - cachedThemes.at < THEMES_TTL_MS) {
    return cachedThemes.themes
  }
  const themes = await themesForProfiles(names)
  cachedThemes = { at: Date.now(), key, themes }
  return themes
}

async function refreshModels(names: string[]): Promise<void> {
  await Promise.all(
    names.map(async (name) => {
      const hit = modelCache.get(name)
      if (hit && Date.now() - hit.at < MODEL_TTL_MS) return
      try {
        const m = await profileModel(name)
        modelCache.set(name, { at: Date.now(), ...m })
      } catch {
        // leave cache empty; next poll retries
      }
    }),
  )
}

/**
 * GET /api/profiles — roster + SOUL-derived room themes.
 * Themes come from SOUL.md on disk (fast). Models refresh in the background.
 */
export async function GET() {
  try {
    const names = await officeNames()
    const themes = await officeThemes(names)
    const inMeeting = meetingParticipantsNow()
    const meeting = activeMeeting()

    const stale = names.some((n) => {
      const hit = modelCache.get(n)
      return !hit || Date.now() - hit.at >= MODEL_TTL_MS
    })
    if (stale && !modelRefresh) {
      modelRefresh = refreshModels(names).finally(() => {
        modelRefresh = null
      })
    }

    const rows: ProfileRow[] = names.map((name) => {
      let status: ProfileStatus = 'idle'
      if (inMeeting.has(name)) status = 'meeting'
      else if (isChatInFlight(name)) status = 'thinking'
      const m = modelCache.get(name)
      return {
        name,
        model: m?.model ?? null,
        provider: m?.provider ?? null,
        status,
        theme: themes[name],
      }
    })

    return NextResponse.json({
      profiles: rows,
      inFlight: chatTurnsInFlight(),
      meeting: meeting
        ? {
            id: meeting.id,
            topic: meeting.topic,
            status: meeting.status,
            participants: meeting.participants,
            currentSpeaker: meeting.currentSpeaker,
            bubble: meeting.bubble,
          }
        : null,
    })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'profiles_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}
