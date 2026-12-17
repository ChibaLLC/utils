# kishelve (`@chiballc/utils/kishelve`)

Zero-CLI Nuxt & runtime secrets integration for [Shelve](https://github.com/ChibaLLC/shelve), built for **Cloudflare Workers**, Node, and Bun.

Unlike the Shelve CLI, `kishelve` talks directly to Shelve's REST API using a scoped API key (`Authorization: Bearer <token>`), enforces bounded response reads (64 KiB default), supports `AbortSignal`, keeps private variables out of public runtime config, and throws value-free `KishelveRequestError` errors that never leak tokens or payloads.

## Usage in Nuxt

```ts
export default defineNuxtConfig({
  modules: ['@chiballc/utils/kishelve'],
  kishelve: {
    shelve: {
      baseURL: 'https://shelve.chiba.llc',
      team: 'chiballc',
      project: 'tenzi',
      environment: 'production',
      // Provide token via SHELVE_TOKEN or NUXT_KISHELVE_TOKEN (never commit tokens)
    },
  },
})
```

## Direct runtime usage (Cloudflare Workers / scripts)

```ts
import { getSecrets, splitPublicPrivateVars } from '@chiballc/utils/kishelve/runtime'

const controller = new AbortController()
const secrets = await getSecrets(
  {
    baseURL: 'https://shelve.chiba.llc',
    token: process.env.SHELVE_TOKEN!,
    team: 'chiballc',
    project: 'tenzi',
    environment: 'production',
  },
  { signal: controller.signal },
)
```

## Environment variables

| Variable | Description |
| --- | --- |
| `SHELVE_URL` / `NUXT_KISHELVE_URL` | Base URL of your Shelve instance |
| `SHELVE_TOKEN` / `NUXT_KISHELVE_TOKEN` | Scoped Shelve API key |
| `SHELVE_TEAM` / `NUXT_KISHELVE_TEAM` | Team slug |
| `SHELVE_PROJECT` / `SHELVE_PROJECT_ID` | Project name or numeric ID |
| `SHELVE_ENVIRONMENT` / `SHELVE_ENVIRONMENT_ID` | Environment name (default `production`) or numeric ID |
| `SHELVE_GROUP` | Optional variable group filter |
