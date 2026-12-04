/**
 * Chat bridge — talk to a Hermes profile with memory via the CLI.
 *
 *   hermes -p <profile> chat -q "<msg>" -Q
 *   hermes -p <profile> chat --resume <id> -q "<msg>" -Q
 *
 * Session ids live in Hermes' own store; this module only keeps a pointer
 * (agent → session id) in DATA_DIR/chat-sessions.json.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CHAT_TIMEOUT_MS, hermesCli } from './cli'

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')

export function officeChatArgs(profile: string, message: string, sessionId?: string): string[] {
  const args = ['-p', profile, 'chat']
  if (sessionId) args.push('--resume', sessionId)
  args.push('-q', message, '-Q')
  return args
}

export type ChatSession = {
  id: string
  agent: string
  profile: string
  title: string
  createdAt: string
  updatedAt: string
  messageCount: number
  preview?: string
}

export type ChatMessage = {
  role: 'user' | 'assistant' | 'tool' | 'system'
  content: string
  ts: number
}

function storePath(): string {
  return path.join(DATA_DIR, 'chat-sessions.json')
}

async function readIndex(): Promise<Record<string, ChatSession>> {
  try {
    const raw = await readFile(storePath(), 'utf8')
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => {
        if (!value || typeof value !== 'object') return false
        const session = value as Partial<ChatSession>
        return (
          typeof session.id === 'string' &&
          typeof session.agent === 'string' &&
          typeof session.profile === 'string' &&
          typeof session.title === 'string' &&
          typeof session.createdAt === 'string' &&
          typeof session.updatedAt === 'string' &&
          typeof session.messageCount === 'number'
        )
      }),
    ) as Record<string, ChatSession>
  } catch {
    return {}
  }
}

async function writeIndex(index: Record<string, ChatSession>): Promise<void> {
  await mkdir(path.dirname(storePath()), { recursive: true })
  await writeFile(storePath(), JSON.stringify(index, null, 2), 'utf8')
}

export async function listChatSessions(): Promise<ChatSession[]> {
  const index = await readIndex()
  return Object.values(index).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getChatSession(agent: string): Promise<ChatSession | null> {
  const index = await readIndex()
  return index[agent] ?? null
}

const SESSION_RE = /session_id:\s*([A-Za-z0-9_]+)/

function cleanReply(stdout: string): string {
  return stdout
    .split('\n')
    .filter((l) => {
      const t = l.trim()
      if (!t) return true
      if (/^session_id:/.test(t)) return false
      if (/^↻\s*Resumed session/.test(t)) return false
      if (/^Warning: Unknown toolsets:/.test(t)) return false
      if (/^Error: Profile .* does not exist/.test(t)) return false
      if (/tirith security scanner/.test(t)) return false
      if (/^⚠/.test(t)) return false
      if (/^↻/.test(t)) return false
      return true
    })
    .join('\n')
    .trim()
}

const inFlight = new Map<string, number>()

export function chatTurnsInFlight(): string[] {
  return [...inFlight.keys()].sort()
}

export function isChatInFlight(agent: string): boolean {
  return (inFlight.get(agent) ?? 0) > 0
}

export type SendResult = {
  session: ChatSession
  reply: string
}

export async function sendChatMessage(
  agent: string,
  profile: string,
  message: string,
  opts: { sessionKey?: string; sessionId?: string } = {},
): Promise<SendResult> {
  const text = message.trim()
  if (!text) throw new Error('pesan kosong')
  if (text.length > 60_000) throw new Error('pesan terlalu panjang (maks 60.000 karakter)')

  const key = opts.sessionKey || agent
  const index = await readIndex()
  const existing = opts.sessionId
    ? ({ id: opts.sessionId } as ChatSession | undefined)
    : index[key]

  const args = officeChatArgs(profile, text, existing?.id)

  inFlight.set(agent, (inFlight.get(agent) ?? 0) + 1)
  let out: { stdout: string; stderr: string }
  try {
    out = await hermesCli(args, CHAT_TIMEOUT_MS)
  } finally {
    const n = (inFlight.get(agent) ?? 1) - 1
    if (n > 0) inFlight.set(agent, n)
    else inFlight.delete(agent)
  }

  const reply = cleanReply(out.stdout)
  const id =
    SESSION_RE.exec(out.stderr)?.[1] ||
    SESSION_RE.exec(out.stdout)?.[1] ||
    existing?.id
  if (!id) {
    const where = `${out.stdout}\n${out.stderr}`.trim().slice(0, 300)
    throw new Error(`tidak bisa membaca session_id dari keluaran CLI: ${where}`)
  }

  const now = new Date().toISOString()
  const prev = index[key]
  const session: ChatSession = {
    id,
    agent,
    profile,
    title: prev?.title || text.slice(0, 60),
    createdAt: prev?.createdAt || now,
    updatedAt: now,
    messageCount: (prev?.messageCount ?? 0) + 2,
  }
  if (!opts.sessionKey || opts.sessionKey === agent) {
    index[key] = session
    await writeIndex(index)
  }

  return { session, reply }
}

export async function readChatHistory(
  profile: string,
  sessionId: string,
  limit = 200,
): Promise<ChatMessage[]> {
  let out: string
  try {
    const r = await hermesCli(
      ['-p', profile, 'sessions', 'export', '--format', 'jsonl', '--session-id', sessionId, '-'],
      60_000,
    )
    out = r.stdout.includes('{') ? r.stdout : r.stdout + '\n' + r.stderr
  } catch {
    return []
  }

  const start = out.indexOf('{')
  if (start < 0) return []
  let doc: { messages?: Record<string, unknown>[] }
  try {
    doc = JSON.parse(out.slice(start))
  } catch {
    return []
  }

  const msgs = Array.isArray(doc.messages) ? doc.messages : []
  const out2: ChatMessage[] = []
  for (const m of msgs) {
    const role = String(m.role ?? '')
    if (role !== 'user' && role !== 'assistant') continue
    const content = typeof m.content === 'string' ? m.content.trim() : ''
    if (!content) continue
    out2.push({
      role,
      content,
      ts: typeof m.timestamp === 'number' ? m.timestamp * 1000 : Date.now(),
    })
  }
  return out2.slice(-limit)
}

export async function resetChatSession(agent: string): Promise<void> {
  const index = await readIndex()
  delete index[agent]
  await writeIndex(index)
}
