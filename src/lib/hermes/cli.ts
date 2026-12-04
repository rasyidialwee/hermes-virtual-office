/**
 * Shared Hermes CLI runner.
 *
 * Every call strips the agent-session markers that make the CLI refuse to run
 * inside a delegated worker context. The office is a server, not a worker, but
 * it may have been started from inside one.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const HERMES_BIN = process.env.HERMES_BIN || 'hermes'
export const CHAT_TIMEOUT_MS = Number(process.env.CHAT_TIMEOUT_MS || 180_000)
export const CLI_TIMEOUT_MS = Number(process.env.CLI_TIMEOUT_MS || 20_000)

const STRIP = [
  'HERMES_DELEGATED_CHILD_CONTEXT',
  'HERMES_SUPERVISED_CHILD',
  'HERMES_SESSION_ID',
  'HERMES_SESSION_PLATFORM',
  'HERMES_SESSION_CHAT_ID',
  'HERMES_SESSION_USER_ID',
  'HERMES_KANBAN_TASK',
  'HERMES_KANBAN_WORKSPACE',
  'HERMES_KANBAN_BRANCH',
]

export function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env }
  for (const k of STRIP) delete env[k]
  return env
}

export type CliResult = { stdout: string; stderr: string }

/**
 * Run `hermes` with the given args. Returns both streams: the CLI prints the
 * answer on stdout and banners / `session_id:` on stderr.
 */
export async function hermesCli(
  args: string[],
  timeout = CLI_TIMEOUT_MS,
): Promise<CliResult> {
  try {
    const { stdout, stderr } = await run(HERMES_BIN, args, {
      env: cleanEnv(),
      timeout,
      maxBuffer: 8 * 1024 * 1024,
    })
    return { stdout, stderr }
  } catch (err) {
    const e = err as NodeJS.ErrnoException & {
      stdout?: string
      stderr?: string
      killed?: boolean
    }
    if (e.code === 'ENOENT') {
      throw new Error(`Hermes CLI tidak ditemukan di "${HERMES_BIN}". Set HERMES_BIN.`)
    }
    const partial = [e.stdout, e.stderr].filter(Boolean).join('\n').trim()
    if (e.killed || (err as Error).name === 'AbortError') {
      throw new Error(
        `hermes timeout setelah ${Math.round(timeout / 1000)}s` +
          (partial ? ` (sebagian: ${partial.slice(0, 200)})` : ''),
      )
    }
    throw new Error(`hermes ${args.join(' ')} gagal: ${(e.stderr || e.message || '').trim()}`)
  }
}

/** Parse the first JSON value out of a CLI stdout that may carry banners. */
export function parseJsonSlice<T>(out: string): T {
  const start = out.search(/[[{]/)
  if (start < 0) throw new Error('expected JSON from hermes CLI')
  return JSON.parse(out.slice(start)) as T
}

/** Short TTL memo for cheap CLI reads (profile list, model catalogue). */
const readCache = new Map<string, { at: number; out: string }>()
const READ_TTL_MS = 3000

export function clearCliCache(): void {
  readCache.clear()
}

export async function hermesJson<T>(args: string[], timeout = CLI_TIMEOUT_MS): Promise<T> {
  const key = args.join(' ')
  const hit = readCache.get(key)
  const out =
    hit && Date.now() - hit.at < READ_TTL_MS
      ? hit.out
      : await hermesCli(args, timeout).then(({ stdout }) => {
          readCache.set(key, { at: Date.now(), out: stdout })
          return stdout
        })
  return parseJsonSlice<T>(out)
}

export async function hermesWrite(args: string[], timeout = CLI_TIMEOUT_MS): Promise<string> {
  clearCliCache()
  const { stdout } = await hermesCli(args, timeout)
  return stdout
}
