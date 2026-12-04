import { NextRequest, NextResponse } from 'next/server'
import {
  getChatSession,
  listChatSessions,
  readChatHistory,
  resetChatSession,
  sendChatMessage,
} from '@/lib/hermes/chat'
import { listOfficeProfiles } from '@/lib/hermes/profiles'
import { assertLocalWriteRequest } from '@/lib/local-guard'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(req: NextRequest) {
  const agent = req.nextUrl.searchParams.get('agent')
  try {
    if (!agent) {
      const profiles = await listOfficeProfiles()
      return NextResponse.json({
        sessions: await listChatSessions(),
        agents: profiles,
        profiles,
      })
    }

    const session = await getChatSession(agent)
    if (!session) {
      return NextResponse.json({ agent, session: null, messages: [] })
    }
    return NextResponse.json({
      agent,
      session,
      messages: await readChatHistory(session.profile, session.id),
    })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'chat_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}

export async function POST(req: NextRequest) {
  const denied = assertLocalWriteRequest(req)
  if (denied) return denied
  const body = await req.json().catch(() => null)
  const agent = typeof body?.agent === 'string' ? body.agent.trim() : ''
  const message = typeof body?.message === 'string' ? body.message : ''

  if (!agent) return bad('agent wajib')
  if (!message.trim()) return bad('pesan kosong')

  try {
    const known = await listOfficeProfiles()
    if (!known.includes(agent)) {
      return bad(`profil "${agent}" tidak ada di kantor`)
    }
    const result = await sendChatMessage(agent, agent, message)
    return NextResponse.json({
      success: true,
      session: result.session,
      reply: result.reply,
    })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'chat_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}

export async function DELETE(req: NextRequest) {
  const denied = assertLocalWriteRequest(req)
  if (denied) return denied
  const agent = req.nextUrl.searchParams.get('agent')
  if (!agent) return bad('agent wajib')
  try {
    await resetChatSession(agent)
    return NextResponse.json({ success: true, agent, reset: true })
  } catch (err) {
    return NextResponse.json(
      { error: { code: 'chat_failed', message: (err as Error).message, status: 502 } },
      { status: 502 },
    )
  }
}

function bad(message: string) {
  return NextResponse.json(
    { error: { code: 'invalid_request', message, status: 400 } },
    { status: 400 },
  )
}
