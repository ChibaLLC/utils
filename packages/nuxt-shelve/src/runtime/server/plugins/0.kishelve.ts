import { getSecrets, splitPublicPrivateVars } from '../../client'
import { applyRuntimeConfigEnv, getTestVars, hasCompleteCredentials, reconcileConfig, setEnv } from '../../env'

declare function defineNitroPlugin(plugin: (nitroApp: any) => void): unknown
declare function useRuntimeConfig(event?: any): Record<string, any>

const BOOTSTRAP_KEYS = [
  'SHELVE_URL',
  'SHELVE_TOKEN',
  'SHELVE_TEAM',
  'SHELVE_PROJECT',
  'SHELVE_PROJECT_ID',
  'SHELVE_ENVIRONMENT',
  'SHELVE_ENVIRONMENT_ID',
  'SHELVE_GROUP',
  'NUXT_KISHELVE_URL',
  'NUXT_KISHELVE_TOKEN',
  'NUXT_KISHELVE_TEAM',
  'NUXT_KISHELVE_PROJECT',
  'NUXT_KISHELVE_PROJECT_ID',
  'NUXT_KISHELVE_ENVIRONMENT',
  'NUXT_KISHELVE_ENVIRONMENT_ID',
  'NUXT_KISHELVE_GROUP',
] as const

function copyBootstrapEnv(source: Record<string, unknown> | undefined) {
  if (!source) return
  const patch: Record<string, string> = {}
  for (const key of BOOTSTRAP_KEYS) {
    const val = source[key]
    if (typeof val === 'string' && val.trim() && !process.env[key]) {
      patch[key] = val.trim()
    }
  }
  if (Object.keys(patch).length) setEnv(patch)
}

export default defineNitroPlugin((nitroApp) => {
  let hydrated: Promise<void> | undefined

  const ensureHydrated = (event?: any, cfEnv?: Record<string, unknown>) => {
    const envObj = cfEnv ?? (event?.context as { cloudflare?: { env?: Record<string, unknown> } } | undefined)?.cloudflare?.env
    copyBootstrapEnv(envObj)
    hydrated ??= hydrate(event).catch((error) => {
      hydrated = undefined
      throw error
    })
    return hydrated
  }

  nitroApp.hooks.hook('request', (event: any) => ensureHydrated(event))
  nitroApp.hooks.hook('cloudflare:scheduled', ({ env: rawEnv }: { env?: unknown }) => {
    const cfEnv = rawEnv && typeof rawEnv === 'object' ? (rawEnv as Record<string, unknown>) : undefined
    return ensureHydrated(undefined, cfEnv)
  })
})

async function hydrate(event?: any) {
  const runtimeConfig = useRuntimeConfig(event)
  const resolved = reconcileConfig(runtimeConfig.kishelve, runtimeConfig)
  if (resolved.disabled) return

  const testVars = getTestVars(resolved)
  if (testVars) {
    const merged = { ...testVars.public, ...testVars.private }
    setEnv(merged)
    applyRuntimeConfigEnv(merged, runtimeConfig)
    return
  }

  if (!hasCompleteCredentials(resolved.shelve)) return

  const loaded = await getSecrets(resolved.shelve, {
    maxResponseBytes: resolved.maxResponseBytes,
  })
  const grouped = splitPublicPrivateVars(loaded)
  const merged = { ...grouped.public, ...grouped.private }
  setEnv(merged)
  applyRuntimeConfigEnv(merged, runtimeConfig)
}
