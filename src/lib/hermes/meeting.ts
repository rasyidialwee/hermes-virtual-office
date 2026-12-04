/**
 * Multi-agent meeting orchestrator.
 *
 * Round-robin turns over the Hermes CLI. Each participant keeps a separate
 * meeting session (so private chat is not polluted). Speakers may PASS or hand
 * the floor with `TO: Name`. Minutes are written to DATA_DIR/meetings/<id>.md.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { sendChatMessage } from './chat'

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')
const MAX_TURNS = Number(process.env.MAX_MEETING_TURNS || 24)
const DEFAULT_ROUNDS = Number(process.env.DEFAULT_MEETING_ROUNDS || 3)

export type MeetingTurn = {
  speaker: string
  text: string
  kind: 'speech' | 'pass' | 'user' | 'minutes' | 'error'
  at: string
}

export type MeetingStatus = 'gathering' | 'running' | 'minutes' | 'done' | 'cancelled'

export type Meeting = {
  id: string
  topic: string
  participants: string[]
  maxRounds: number
  status: MeetingStatus
  turns: MeetingTurn[]
  minutes: string | null
  currentSpeaker: string | null
  bubble: { speaker: string; text: string } | null
  createdAt: string
  updatedAt: string
  /** Per-participant Hermes session id for this meeting. */
  sessions: Record<string, string>
  error?: string
}

const meetings = new Map<string, Meeting>()
let activeId: string | null = null

function meetingsDir(): string {
  return path.join(DATA_DIR, 'meetings')
}

function newId(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  return `mtg_${stamp}_${Math.random().toString(36).slice(2, 6)}`
}

/** Parse a speaker reply for PASS / TO: handoff. Pure — tested by scripts/check.ts. */
export function parseMeetingReply(raw: string): {
  kind: 'speech' | 'pass'
  text: string
  handoff: string | null
} {
  const text = raw.trim()
  if (!text) return { kind: 'pass', text: 'PASS', handoff: null }

  const firstLine = text.split(/\r?\n/, 1)[0].trim()
  if (/^pass\b/i.test(firstLine) || firstLine.toUpperCase() === 'PASS') {
    return { kind: 'pass', text: 'PASS', handoff: null }
  }

  const to = /^TO:\s*([A-Za-z0-9_-]+)\s*(.*)$/is.exec(text)
  if (to) {
    const rest = to[2].trim()
    if (!rest || /^pass\b/i.test(rest)) {
      return { kind: 'pass', text: 'PASS', handoff: to[1] }
    }
    return { kind: 'speech', text: rest, handoff: to[1] }
  }
  return { kind: 'speech', text, handoff: null }
}

function transcriptSince(meeting: Meeting, speaker: string): string {
  const lines: string[] = []
  let sawSelf = false
  for (const t of meeting.turns) {
    if (t.kind === 'minutes') continue
    if (t.speaker === speaker) sawSelf = true
    if (!sawSelf && t.kind !== 'user') {
      // still include earlier context, but keep it short
    }
    if (t.kind === 'pass') lines.push(`[${t.speaker}] PASS`)
    else if (t.kind === 'user') lines.push(`[User] ${t.text}`)
    else if (t.kind === 'error') lines.push(`[${t.speaker}] (error: ${t.text})`)
    else lines.push(`[${t.speaker}] ${t.text}`)
  }
  // Cap to last ~12 lines so the prompt stays small.
  return lines.slice(-12).join('\n')
}

function turnPrompt(meeting: Meeting, speaker: string): string {
  const others = meeting.participants.filter((p) => p !== speaker).join(', ')
  const recent = transcriptSince(meeting, speaker)
  return [
    `You are ${speaker} in a short office meeting.`,
    `Topic: ${meeting.topic}`,
    `Participants: ${meeting.participants.join(', ')}.`,
    others ? `The others are: ${others}.` : '',
    '',
    'Rules:',
    '- Reply in 1–4 short sentences. No markdown, no bullet lists.',
    '- If you have nothing useful to add, reply with exactly: PASS',
    '- To hand the floor to someone, start with: TO: Name',
    '',
    recent ? `Recent transcript:\n${recent}` : 'You open the discussion.',
    '',
    'Your turn. Speak now.',
  ]
    .filter(Boolean)
    .join('\n')
}

const MINUTES_PROMPT = (meeting: Meeting) => {
  const body = meeting.turns
    .filter((t) => t.kind === 'speech' || t.kind === 'user')
    .map((t) => `[${t.speaker}] ${t.text}`)
    .join('\n')
  return [
    `Summarize this meeting into short engineering minutes.`,
    `Topic: ${meeting.topic}`,
    `Participants: ${meeting.participants.join(', ')}`,
    '',
    'Use exactly these headings:',
    '## Decisions',
    '## Action Items',
    '## Risks',
    '',
    'Transcript:',
    body || '(empty)',
  ].join('\n')
}

async function persist(meeting: Meeting): Promise<void> {
  await mkdir(meetingsDir(), { recursive: true })
  const lines = [
    `# Meeting: ${meeting.topic}`,
    '',
    `- id: ${meeting.id}`,
    `- status: ${meeting.status}`,
    `- participants: ${meeting.participants.join(', ')}`,
    `- created: ${meeting.createdAt}`,
    `- updated: ${meeting.updatedAt}`,
    '',
    '## Transcript',
    '',
  ]
  for (const t of meeting.turns) {
    if (t.kind === 'minutes') continue
    lines.push(`**${t.speaker}** (${t.kind}) · ${t.at}`)
    lines.push('')
    lines.push(t.text)
    lines.push('')
  }
  if (meeting.minutes) {
    lines.push('## Minutes')
    lines.push('')
    lines.push(meeting.minutes)
    lines.push('')
  }
  await writeFile(path.join(meetingsDir(), `${meeting.id}.md`), lines.join('\n'), 'utf8')
}

function touch(meeting: Meeting): void {
  meeting.updatedAt = new Date().toISOString()
}

function push(meeting: Meeting, turn: MeetingTurn): void {
  meeting.turns.push(turn)
  if (turn.kind === 'speech' || turn.kind === 'user') {
    meeting.bubble = { speaker: turn.speaker, text: turn.text.slice(0, 160) }
  } else if (turn.kind === 'pass') {
    meeting.bubble = { speaker: turn.speaker, text: '…' }
  }
  touch(meeting)
}

async function speak(meeting: Meeting, speaker: string): Promise<string | null> {
  meeting.currentSpeaker = speaker
  touch(meeting)
  try {
    const result = await sendChatMessage(speaker, speaker, turnPrompt(meeting, speaker), {
      sessionKey: `meeting:${meeting.id}:${speaker}`,
      sessionId: meeting.sessions[speaker],
    })
    meeting.sessions[speaker] = result.session.id
    const parsed = parseMeetingReply(result.reply)
    push(meeting, {
      speaker,
      text: parsed.text,
      kind: parsed.kind,
      at: new Date().toISOString(),
    })
    return parsed.handoff
  } catch (err) {
    push(meeting, {
      speaker,
      text: (err as Error).message,
      kind: 'error',
      at: new Date().toISOString(),
    })
    return null
  }
}

async function writeMinutes(meeting: Meeting): Promise<void> {
  meeting.status = 'minutes'
  meeting.currentSpeaker = meeting.participants[0] || null
  touch(meeting)
  const chair = meeting.participants[0]
  if (!chair) {
    meeting.minutes = '## Decisions\n(none)\n\n## Action Items\n(none)\n\n## Risks\n(none)'
    return
  }
  try {
    const result = await sendChatMessage(chair, chair, MINUTES_PROMPT(meeting), {
      sessionKey: `meeting:${meeting.id}:${chair}:minutes`,
      sessionId: meeting.sessions[chair],
    })
    meeting.sessions[chair] = result.session.id
    meeting.minutes = result.reply.trim()
  } catch (err) {
    meeting.minutes =
      `## Decisions\nMinutes failed: ${(err as Error).message}\n\n` +
      `## Action Items\n(none)\n\n## Risks\nNotulen gagal; baca transkrip di atas.`
  }
  push(meeting, {
    speaker: chair,
    text: meeting.minutes,
    kind: 'minutes',
    at: new Date().toISOString(),
  })
}

async function runLoop(meeting: Meeting): Promise<void> {
  meeting.status = 'running'
  touch(meeting)

  let nextForced: string | null = null
  let consecutivePasses = 0
  let turnCount = 0
  let round = 0
  let idx = 0
  let keepGoing = true

  while (keepGoing) {
    if (meeting.status !== 'running') break
    if (turnCount >= MAX_TURNS || round >= meeting.maxRounds) break

    const forced =
      nextForced && meeting.participants.includes(nextForced) ? nextForced : null
    const speaker: string = forced ?? meeting.participants[idx % meeting.participants.length]
    nextForced = null

    const handoff = await speak(meeting, speaker)
    turnCount++
    const last = meeting.turns[meeting.turns.length - 1]
    if (last?.kind === 'pass') consecutivePasses++
    else consecutivePasses = 0

    if (consecutivePasses >= meeting.participants.length) break

    if (handoff && meeting.participants.includes(handoff) && handoff !== speaker) {
      nextForced = handoff
    } else {
      idx = (meeting.participants.indexOf(speaker) + 1) % meeting.participants.length
      if (idx === 0) round++
    }

    // Honour a cancel requested mid-turn.
    if (meeting.status !== 'running') keepGoing = false
  }

  // status may have been flipped to `cancelled` mid-await by stopMeeting();
  // read through a helper so TS does not keep the loop's `'running'` narrowing.
  if ((meeting as Meeting).status === 'cancelled') {
    meeting.minutes =
      `## Decisions\nMeeting cancelled after ${meeting.turns.filter((t) => t.kind !== 'minutes').length} turns.\n\n` +
      `## Action Items\n(none)\n\n## Risks\nIncomplete discussion.`
    await persist(meeting)
    meeting.currentSpeaker = null
    meeting.bubble = null
    if (activeId === meeting.id) activeId = null
    touch(meeting)
    return
  }

  await writeMinutes(meeting)
  meeting.status = 'done'
  meeting.currentSpeaker = null
  meeting.bubble = null
  await persist(meeting)
  if (activeId === meeting.id) activeId = null
  touch(meeting)
}

export function listMeetings(): Meeting[] {
  return [...meetings.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getMeeting(id: string): Meeting | null {
  return meetings.get(id) ?? null
}

export function activeMeeting(): Meeting | null {
  return activeId ? meetings.get(activeId) ?? null : null
}

/** Profiles currently in a gathering/running/minutes meeting. */
export function meetingParticipantsNow(): Set<string> {
  const out = new Set<string>()
  for (const m of meetings.values()) {
    if (m.status === 'gathering' || m.status === 'running' || m.status === 'minutes') {
      for (const p of m.participants) out.add(p)
    }
  }
  return out
}

export async function startMeeting(input: {
  participants: string[]
  topic: string
  maxRounds?: number
}): Promise<Meeting> {
  if (activeId) {
    const cur = meetings.get(activeId)
    if (cur && (cur.status === 'gathering' || cur.status === 'running' || cur.status === 'minutes')) {
      throw new Error(`sudah ada rapat aktif (${cur.id})`)
    }
  }
  const participants = [...new Set(input.participants.map((p) => p.trim()).filter(Boolean))]
  if (participants.length < 2) throw new Error('butuh minimal 2 peserta')
  if (participants.length > 8) throw new Error('maksimal 8 peserta')
  const topic = input.topic.trim()
  if (!topic) throw new Error('topik wajib')

  const now = new Date().toISOString()
  const meeting: Meeting = {
    id: newId(),
    topic,
    participants,
    maxRounds: Math.max(1, Math.min(10, input.maxRounds ?? DEFAULT_ROUNDS)),
    status: 'gathering',
    turns: [],
    minutes: null,
    currentSpeaker: null,
    bubble: null,
    createdAt: now,
    updatedAt: now,
    sessions: {},
  }
  meetings.set(meeting.id, meeting)
  activeId = meeting.id

  // Brief gather window so the client can walk avatars in, then start talking.
  setTimeout(() => {
    if (meeting.status !== 'gathering') return
    void runLoop(meeting).catch((err) => {
      meeting.status = 'cancelled'
      meeting.error = (err as Error).message
      meeting.currentSpeaker = null
      if (activeId === meeting.id) activeId = null
      touch(meeting)
      void persist(meeting)
    })
  }, 2500)

  return meeting
}

export async function interject(id: string, text: string, nextSpeaker?: string): Promise<Meeting> {
  const meeting = meetings.get(id)
  if (!meeting) throw new Error('rapat tidak ditemukan')
  if (meeting.status !== 'running' && meeting.status !== 'gathering') {
    throw new Error('rapat sudah selesai')
  }
  const msg = text.trim()
  if (!msg) throw new Error('pesan kosong')
  push(meeting, {
    speaker: 'User',
    text: msg,
    kind: 'user',
    at: new Date().toISOString(),
  })
  if (nextSpeaker && meeting.participants.includes(nextSpeaker)) {
    // Stash as a synthetic handoff by rewriting the last turn's speaker hint via
    // a pending field — simplest: prepend a TO marker into a queue the loop reads.
    // We encode it on the meeting object.
    ;(meeting as Meeting & { _forceNext?: string })._forceNext = nextSpeaker
  }
  return meeting
}

export async function stopMeeting(id: string): Promise<Meeting> {
  const meeting = meetings.get(id)
  if (!meeting) throw new Error('rapat tidak ditemukan')
  if (meeting.status === 'done' || meeting.status === 'cancelled') return meeting
  meeting.status = 'cancelled'
  meeting.currentSpeaker = null
  meeting.bubble = null
  touch(meeting)
  if (activeId === meeting.id) activeId = null
  await persist(meeting)
  return meeting
}

export async function listArchived(): Promise<{ id: string; topic: string; status: string }[]> {
  try {
    const files = await readdir(meetingsDir())
    const out: { id: string; topic: string; status: string }[] = []
    for (const f of files) {
      if (!f.endsWith('.md')) continue
      const id = f.replace(/\.md$/, '')
      const text = await readFile(path.join(meetingsDir(), f), 'utf8')
      const topic = /^# Meeting:\s*(.+)$/m.exec(text)?.[1]?.trim() || id
      const status = /^- status:\s*(\w+)/m.exec(text)?.[1] || 'done'
      out.push({ id, topic, status })
    }
    return out.sort((a, b) => b.id.localeCompare(a.id))
  } catch {
    return []
  }
}

export async function readArchived(id: string): Promise<string | null> {
  try {
    return await readFile(path.join(meetingsDir(), `${id}.md`), 'utf8')
  } catch {
    return null
  }
}
