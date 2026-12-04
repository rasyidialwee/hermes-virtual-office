import { NextRequest, NextResponse } from 'next/server'
import { activeMeeting, listArchived, listMeetings, startMeeting } from '@/lib/hermes/meeting'
import { listOfficeProfiles } from '@/lib/hermes/profiles'
import { assertLocalWriteRequest } from '@/lib/local-guard'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET() {
  try {
    return NextResponse.json({
      active: activeMeeting(),
      meetings: listMeetings().map(publicMeeting),
      archived: await listArchived(),
    })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'meeting_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}

export async function POST(req: NextRequest) {
  const denied = assertLocalWriteRequest(req)
  if (denied) return denied
  const body = await req.json().catch(() => null)
  const topic = typeof body?.topic === 'string' ? body.topic : ''
  const participants = Array.isArray(body?.participants)
    ? body.participants.map((p: unknown) => String(p).trim()).filter(Boolean)
    : []
  const maxRounds = typeof body?.maxRounds === 'number' ? body.maxRounds : undefined

  try {
    const known = new Set(await listOfficeProfiles())
    const missing = participants.filter((p: string) => !known.has(p))
    if (missing.length) {
      return NextResponse.json(
        {
          error: {
            code: 'invalid_request',
            message: `profil tidak ada: ${missing.join(', ')}`,
            status: 400,
          },
        },
        { status: 400 },
      )
    }
    const meeting = await startMeeting({ participants, topic, maxRounds })
    return NextResponse.json({ success: true, meeting: publicMeeting(meeting) })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'meeting_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}

function publicMeeting(m: {
  id: string
  topic: string
  participants: string[]
  maxRounds: number
  status: string
  turns: unknown[]
  minutes: string | null
  currentSpeaker: string | null
  bubble: { speaker: string; text: string } | null
  createdAt: string
  updatedAt: string
  error?: string
}) {
  return {
    id: m.id,
    topic: m.topic,
    participants: m.participants,
    maxRounds: m.maxRounds,
    status: m.status,
    turns: m.turns,
    minutes: m.minutes,
    currentSpeaker: m.currentSpeaker,
    bubble: m.bubble,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    error: m.error,
  }
}
