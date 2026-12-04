/**
 * Profile discovery and per-profile model management.
 *
 * Profiles are directories under ~/.hermes/profiles/<name>/ that contain a
 * config.yaml, plus the install's own `default` profile at ~/.hermes/.
 */
import { access, readdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { clearCliCache, hermesJson, hermesWrite } from './cli'

export function hermesHome(): string {
  return process.env.HERMES_HOME || path.join(os.homedir(), '.hermes')
}

/** Comma-separated profiles that should not appear in the office. */
export function hiddenProfiles(): Set<string> {
  const raw = process.env.HIDDEN_PROFILES
  const list = (raw === undefined ? 'default' : raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return new Set(list)
}

/**
 * Profiles on disk. Read from the filesystem rather than `hermes profile list`,
 * because that command has no `--json` mode.
 */
export async function listProfiles(): Promise<string[]> {
  const out: string[] = []

  try {
    await access(path.join(hermesHome(), 'config.yaml'))
    out.push('default')
  } catch {
    // no root config
  }

  const dir = path.join(hermesHome(), 'profiles')
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const e of entries) {
      if (!e.isDirectory()) continue
      try {
        await access(path.join(dir, e.name, 'config.yaml'))
        out.push(e.name)
      } catch {
        // not a profile
      }
    }
  } catch {
    // no profiles/ yet
  }
  return [...new Set(out)].sort()
}

/** Profiles that get a room in the office. */
export async function listOfficeProfiles(): Promise<string[]> {
  const hidden = hiddenProfiles()
  return (await listProfiles()).filter((n) => !hidden.has(n))
}

export type ModelChoice = { model: string; provider: string; label: string }

export type RawProvider = {
  name?: string
  base_url?: string
  model?: string
  models?: Record<string, unknown>
}

export function providersToModels(raw: RawProvider[]): ModelChoice[] {
  const out: ModelChoice[] = []
  const seen = new Set<string>()
  for (const p of raw) {
    const name = String(p?.name || '').trim()
    const base = String(p?.base_url || '').trim()
    if (!name || !base) continue
    const ids = [...new Set([...(p?.model ? [p.model] : []), ...Object.keys(p?.models || {})])]
    for (const id of ids) {
      if (!id || seen.has(id)) continue
      seen.add(id)
      out.push({ model: id, provider: name, label: `${id} · ${name}` })
    }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label))
}

export async function listModels(): Promise<ModelChoice[]> {
  try {
    const raw = await hermesJson<RawProvider[]>(['config', 'get', 'custom_providers', '--json'])
    return providersToModels(Array.isArray(raw) ? raw : [])
  } catch {
    return []
  }
}

export async function profileModel(
  name: string,
): Promise<{ model: string | null; provider: string | null }> {
  try {
    const raw = await hermesJson<{ default?: string; provider?: string } | string>([
      '-p',
      name,
      'config',
      'get',
      'model',
      '--json',
    ])
    if (typeof raw === 'string') return { model: raw || null, provider: null }
    return { model: raw?.default || null, provider: raw?.provider || null }
  } catch {
    return { model: null, provider: null }
  }
}

/**
 * Set a profile's default model. When the provider is a `custom:<name>` slug,
 * the matching definition is copied from the global config into the profile so
 * chat does not die with "Unknown provider".
 */
export async function setProfileModel(
  name: string,
  model: string | null,
  provider?: string | null,
): Promise<void> {
  if (!model) throw new Error('model wajib diisi')
  const qualified = provider
    ? provider.includes(':')
      ? provider
      : `custom:${provider.trim().toLowerCase()}`
    : null
  const customName =
    qualified && qualified.trim().toLowerCase().startsWith('custom:')
      ? qualified.trim().slice('custom:'.length).trim().toLowerCase()
      : null

  let defJson: string | null = null
  if (customName) {
    const global = await hermesJson<RawProvider[]>([
      'config',
      'get',
      'custom_providers',
      '--json',
    ]).catch(() => [] as RawProvider[])
    const list = Array.isArray(global) ? global : []
    const match = list.find((p) => String(p?.name || '').trim().toLowerCase() === customName)
    if (!match || !String(match.base_url || '').trim()) {
      throw new Error(
        `provider "${qualified}" tidak dikenal — tidak ada definisi custom_providers bernama "${customName}"`,
      )
    }
    defJson = JSON.stringify([match])
  }

  if (defJson) {
    await hermesWrite(['-p', name, 'config', 'set', 'custom_providers', defJson])
  }
  await hermesWrite(['-p', name, 'config', 'set', 'model.default', model])
  if (qualified) {
    await hermesWrite(['-p', name, 'config', 'set', 'model.provider', qualified])
  }
  clearCliCache()
}
