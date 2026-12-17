# Kishelve API Reference

## Entry points

- `@chiballc/utils/kishelve` — Nuxt module (`kishelve`)
- `@chiballc/utils/kishelve/runtime` — Standalone REST client & runtime config helpers

## Runtime exports

| Export | Description |
| --- | --- |
| `fetchShelveVariables(config, options?)` | Resolves the project & environment on Shelve and returns `{ public, private, all }` variable maps. |
| `resolveKishelveConfig(moduleOptions?, env?)` | Merges Nuxt module options with `SHELVE_*` / `NUXT_KISHELVE_*` environment variables. |
| `splitPublicPrivateVars(vars)` | Splits a flat `Record<string, string>` into `{ public, private }` using the `NUXT_PUBLIC_` prefix. |
| `applyVarsToRuntimeConfig(runtimeConfig, vars)` | Writes loaded variables to matching Nuxt `runtimeConfig` keys (server and `public`). |
| `KISHELVE_MAX_RESPONSE_BYTES` | Maximum allowed JSON response size (`262144` bytes / 256 KiB). |

## Direct runtime usage

```ts
import { fetchShelveVariables } from "@chiballc/utils/kishelve/runtime";

const controller = new AbortController();
setTimeout(() => controller.abort(), 4_000);

const result = await fetchShelveVariables(
  {
    baseURL: "https://shelve.example.com",
    token: process.env.SHELVE_TOKEN!,
    teamSlug: "chiballc",
    project: "tenzi",
    environment: "production",
  },
  { signal: controller.signal },
);
```
