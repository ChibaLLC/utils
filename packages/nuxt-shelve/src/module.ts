import {
  addImportsSources,
  addServerImports,
  createResolver,
  defineNuxtModule,
  updateRuntimeConfig,
} from '@nuxt/kit'
import { consola } from 'consola'
import type { NuxtModule } from '@nuxt/schema'
import type { KishelveConfig, KishelveModuleOptions } from './types'
import { getSecrets, splitPublicPrivateVars } from './runtime/client'
import {
  applyRuntimeConfigEnv,
  getTestVars,
  hasCompleteCredentials,
  reconcileConfig,
  setEnv,
} from './runtime/env'

declare module '@nuxt/schema' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  export interface RuntimeConfig extends KishelveConfig {}
}

const kishelveModule: NuxtModule<KishelveModuleOptions> = defineNuxtModule<KishelveModuleOptions>({
  meta: {
    name: 'kishelve',
    configKey: 'kishelve',
  },
  defaults: {
    disabled: false,
    serverOnly: true,
  },
  async setup(options, nuxt) {
    const log = consola.withTag('kishelve')
    const resolver = createResolver(import.meta.url)

    const resolved = reconcileConfig(options, nuxt.options.runtimeConfig)
    if (resolved.disabled) return

    const typeImports = [
      'KishelveConfig',
      'KishelveCredentials',
      'KishelveModuleOptions',
      'KishelveRequestOptions',
      'KishelveVars',
      'ShelveVariableItem',
    ]
    addImportsSources({
      from: resolver.resolve('./runtime/types'),
      imports: typeImports,
      type: true,
    })
    for (const name of typeImports) {
      addServerImports({
        from: resolver.resolve('./runtime/types'),
        name,
        type: true,
      })
    }

    const testVars = getTestVars(resolved)
    let grouped = testVars
    if (!grouped) {
      if (!hasCompleteCredentials(resolved.shelve)) {
        log.warn('No Shelve credentials configured, skipping build-time hydration.')
      } else {
        const fetched = await getSecrets(resolved.shelve, {
          maxResponseBytes: resolved.maxResponseBytes,
        })
        grouped = splitPublicPrivateVars(fetched)
        log.success(
          `Loaded ${Object.keys(grouped.private).length} private and ${Object.keys(grouped.public).length} public variables from Shelve.`,
        )
      }
    }

    if (grouped) {
      const merged = { ...grouped.public, ...grouped.private }
      setEnv(merged)
      applyRuntimeConfigEnv(merged, nuxt.options.runtimeConfig)

      updateRuntimeConfig({
        public: {
          kishelve: {
            disabled: resolved.disabled,
            vars: grouped.public,
          },
        },
        kishelve: {
          ...resolved,
          vars: merged,
        },
      })
    }

    const serverPlugin = resolver.resolve('./runtime/server/plugins/0.kishelve').replaceAll('\\', '/')
    nuxt.hook('nitro:config', (nitroConfig) => {
      nitroConfig.plugins = nitroConfig.plugins || []
      nitroConfig.plugins.unshift(serverPlugin)
    })
  },
})

export default kishelveModule
