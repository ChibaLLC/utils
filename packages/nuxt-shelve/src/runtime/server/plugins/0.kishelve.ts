import { getSecrets, splitPublicPrivateVars } from '../client'
import { applyRuntimeConfigEnv, getTestVars, hasCompleteCredentials, reconcileConfig, setEnv } from '../env'

declare function defineNitroPlugin(plugin: (nitroApp: any) => void): unknown
declare function useRuntimeConfig(event?: any): Record<string, any>

export default defineNitroPlugin((nitroApp) => {
  let hydrated: Promise<void> | undefined

  nitroApp.hooks.hook('request', (event: any) => {
    hydrated ??= hydrate(event).catch((error) => {
      hydrated = undefined
      throw error
    })
    return hydrated
  })
})

async function hydrate(event: any) {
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
