import { defu } from 'defu'
import { env } from 'std-env'
import type { KishelveCredentials, KishelveModuleOptions, KishelveVars } from './types'

type RuntimeConfigLike = Record<string, any> & {
  public?: Record<string, any>
  kishelve?: Partial<KishelveModuleOptions>
}

function readEnv(name: string): string | undefined {
  if (typeof process === 'undefined' || !process.env) return undefined
  const val = process.env[name]?.trim()
  return val || undefined
}

function readIntEnv(name: string): number | undefined {
  const raw = readEnv(name)
  if (!raw || !/^\d+$/.test(raw)) return undefined
  const num = Number(raw)
  return Number.isSafeInteger(num) && num > 0 ? num : undefined
}

export function getShelveEnvCredentials(): Partial<KishelveCredentials> {
  return {
    baseURL: readEnv('NUXT_KISHELVE_URL') || readEnv('SHELVE_URL'),
    token: readEnv('NUXT_KISHELVE_TOKEN') || readEnv('SHELVE_TOKEN'),
    team: readEnv('NUXT_KISHELVE_TEAM') || readEnv('SHELVE_TEAM'),
    project: readEnv('NUXT_KISHELVE_PROJECT') || readEnv('SHELVE_PROJECT'),
    projectId: readIntEnv('NUXT_KISHELVE_PROJECT_ID') || readIntEnv('SHELVE_PROJECT_ID'),
    environment: readEnv('NUXT_KISHELVE_ENVIRONMENT') || readEnv('SHELVE_ENVIRONMENT'),
    environmentId: readIntEnv('NUXT_KISHELVE_ENVIRONMENT_ID') || readIntEnv('SHELVE_ENVIRONMENT_ID'),
    group: readEnv('NUXT_KISHELVE_GROUP') || readEnv('SHELVE_GROUP'),
  }
}

export function reconcileConfig(
  options: Partial<KishelveModuleOptions> | undefined,
  config?: RuntimeConfigLike | null,
): KishelveModuleOptions {
  const envCreds = getShelveEnvCredentials()
  const runtimeSection = config?.kishelve ?? {}
  const merged = defu(
    {
      shelve: Object.fromEntries(Object.entries(envCreds).filter(([, v]) => v !== undefined)),
    },
    runtimeSection,
    options ?? {},
    {
      disabled: false,
      serverOnly: true,
    },
  ) as KishelveModuleOptions
  return merged
}

export function hasCompleteCredentials(
  creds?: Partial<KishelveCredentials>,
): creds is KishelveCredentials {
  if (!creds?.baseURL || !creds.token || !creds.team) return false
  return Boolean(creds.projectId || creds.project)
}

export function getTestVars(config?: KishelveModuleOptions): KishelveVars | null {
  if (config?.test?.enabled !== true) return null
  return {
    public: { ...(config.test.vars?.public ?? {}) },
    private: { ...(config.test.vars?.private ?? {}) },
  }
}

export function setEnv(vars: Record<string, string>) {
  if (typeof process === 'undefined') {
    globalThis.process = { env: {} } as any
  }
  if (!globalThis.process.env) {
    globalThis.process.env = {}
  }
  for (const [key, value] of Object.entries(vars)) {
    process.env[key] = value
    env[key] = value
  }
}

export function applyRuntimeConfigEnv(vars: Record<string, string>, config?: RuntimeConfigLike | null) {
  if (!config || typeof config !== 'object') return
  for (const [key, value] of Object.entries(vars)) {
    if (!key.startsWith('NUXT_')) continue
    const parts = key.replace(/^NUXT_/, '').split('_').filter(Boolean)
    const root = parts[0] === 'PUBLIC' ? 'public' : undefined
    const segments = (root ? parts.slice(1) : parts).map((p) => p.toLowerCase())
    for (const candidate of pathCandidates(segments)) {
      const fullPath = root ? [root, ...candidate] : candidate
      if (setExistingPath(config, fullPath, value)) break
    }
  }
}

function pathCandidates(segments: string[]): string[][] {
  if (segments.length === 0) return []
  const [first, ...rest] = segments
  const tail = pathCandidates(rest)
  const out: string[][] = tail.map((t) => [first!, ...t])
  for (const t of tail) {
    const [next, ...remaining] = t
    out.push([toCamelCase(first!, next!), ...remaining])
  }
  out.push([toCamelCase(first!, ...rest)])
  return out
}

function toCamelCase(first: string, ...rest: string[]): string {
  return [first, ...rest.map((p) => p.charAt(0).toUpperCase() + p.slice(1))].join('')
}

function setExistingPath(target: Record<string, any>, path: string[], value: string): boolean {
  let current = target
  for (const segment of path.slice(0, -1)) {
    if (!current || typeof current !== 'object' || !(segment in current)) return false
    current = current[segment]
  }
  const last = path[path.length - 1]
  if (!last || !current || typeof current !== 'object' || !(last in current)) return false
  try {
    current[last] = value
    return true
  } catch {
    return false
  }
}
