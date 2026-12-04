import { NextRequest, NextResponse } from 'next/server'
import { getMeeting, interject, readArchived, stopMeeting } from '@/lib/hermes/meeting'
import { assertLocalWriteRequest } from '@/lib/local-guard'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  try {
    const live = getMeeting(id)
    if (live) {
      return NextResponse.json({
        meeting: {
          id: live.id,
          topic: live.topic,
          participants: live.participants,
          maxRounds: live.maxRounds,
          status: live.status,
          turns: live.turns,
          minutes: live.minutes,
          currentSpeaker: live.currentSpeaker,
          bubble: live.bubble,
          createdAt: live.createdAt,
          updatedAt: live.updatedAt,
          error: live.error,
        },
      })
    }
    const archived = await readArchived(id)
    if (!archived) {
      return NextResponse.json(
        { error: { code: 'not_found', message: 'rapat tidak ditemukan', status: 404 } },
        { status: 404 },
      )
    }
    return NextResponse.json({ meeting: null, archived })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'meeting_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const denied = assertLocalWriteRequest(req)
  if (denied) return denied
  const { id } = await ctx.params
  const body = await req.json().catch(() => null)
  const action = typeof body?.action === 'string' ? body.action : ''

  try {
    if (action === 'stop' || action === 'cancel') {
      const meeting = await stopMeeting(id)
      return NextResponse.json({ success: true, meeting })
    }
    if (action === 'interject') {
      const text = typeof body?.text === 'string' ? body.text : ''
      const nextSpeaker = typeof body?.nextSpeaker === 'string' ? body.nextSpeaker : undefined
      const meeting = await interject(id, text, nextSpeaker)
      return NextResponse.json({ success: true, meeting })
    }
    return NextResponse.json(
      { error: { code: 'invalid_request', message: 'action harus stop|interject', status: 400 } },
      { status: 400 },
    )
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'meeting_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}
