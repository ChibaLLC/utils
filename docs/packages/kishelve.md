# Kishelve

Kishelve is a zero-CLI Nuxt module and bounded REST client that reads project variables directly from a [Shelve](https://github.com/ChibaLLC/shelve) instance (such as `https://shelve.chiba.llc`) and applies them to Nuxt runtime configuration. It is provided by the root package's `@chiballc/utils/kishelve` export.

For every runtime export and type, see the [Kishelve API reference](/reference/kishelve).

```bash
pnpm add @chiballc/utils
```

## Configure Shelve access

Register `@chiballc/utils/kishelve` in `nuxt.config.ts` and configure your Shelve URL, team slug, project name, environment, and scoped API key (supplied via environment variables in production):

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ["@chiballc/utils/kishelve"],
  kishelve: {
    shelve: {
      baseURL: "https://shelve.example.com",
      teamSlug: "chiballc",
      project: "tenzi",
      environment: "production",
    },
  },
});
```

Set `SHELVE_TOKEN` (or `NUXT_KISHELVE_TOKEN`) in your deployment environment — never commit real API keys.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `SHELVE_URL` / `NUXT_KISHELVE_URL` | Shelve server origin (e.g. `https://shelve.example.com`) |
| `SHELVE_TOKEN` / `NUXT_KISHELVE_TOKEN` | Scoped Shelve API key (`Bearer` token) |
| `SHELVE_TEAM_SLUG` / `NUXT_KISHELVE_TEAM_SLUG` | Team slug in Shelve |
| `SHELVE_PROJECT` / `NUXT_KISHELVE_PROJECT` | Project name or ID |
| `SHELVE_ENVIRONMENT` / `NUXT_KISHELVE_ENVIRONMENT` | Environment name (`development`, `staging`, `production`) |

## Runtime behavior

- **Zero CLI required:** Talks directly to Shelve's `/api/teams/:slug/projects` and `/api/teams/:slug/projects/:projectId/variables` endpoints over standard `fetch` (works on Cloudflare Workers, Node, and Bun).
- **Public vs. private split:** Keys starting with `NUXT_PUBLIC_` are placed in `public` (and synced to `runtimeConfig.public`); all other keys stay strictly server-side (`private`).
- **Bounded & safe:** Supports caller-owned `AbortSignal`, enforces a strict `256 KiB` response ceiling (`KISHELVE_MAX_RESPONSE_BYTES`), and strips secret values/tokens from all error messages.
- **Test fixtures:** Set `kishelve.test = { enabled: true, vars: { ... } }` in tests to inject values without calling Shelve.
