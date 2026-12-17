export interface KishelveRequestOptions {
  signal?: AbortSignal
  maxResponseBytes?: number
  fetch?: typeof globalThis.fetch
}

export interface KishelveCredentials {
  /** Base URL of your Shelve instance, e.g. `https://shelve.chiba.llc`. */
  baseURL: string
  /** Scoped Shelve API key (sent as `Authorization: Bearer <token>`). */
  token: string
  /** Team slug in Shelve, e.g. `chiballc`. */
  team: string
  /** Project ID (fast path; avoids extra project lookup) or project name. */
  projectId?: number
  project?: string
  /** Environment ID (fast path; avoids extra environment lookup) or environment name (e.g. `production`). */
  environmentId?: number
  environment?: string
  /** Optional group name filter (only return variables belonging to this group). */
  group?: string
}

export interface ShelveVariableItem {
  key: string
  value: string
  description?: string
  group?: {
    name: string
    description?: string
  }
}

export interface KishelveTestOptions {
  enabled?: boolean
  vars?: {
    public?: Record<string, string>
    private?: Record<string, string>
  }
}

export interface KishelveModuleOptions {
  disabled?: boolean
  /** Keep private secrets strictly on the server (default: true). */
  serverOnly?: boolean
  /** Connection settings for Shelve REST API. Can also come from SHELVE_* / NUXT_KISHELVE_* env vars. */
  shelve?: Partial<KishelveCredentials>
  /** Maximum response size in bytes per Shelve API call (default: 65536). */
  maxResponseBytes?: number
  /** Synthetic test fixtures (never enable in production). */
  test?: KishelveTestOptions
  /** Populated at build/startup with loaded variables. */
  vars?: Record<string, string>
}

export interface KishelveConfig {
  kishelve: KishelveModuleOptions
}

export interface KishelveVars {
  public: Record<string, string>
  private: Record<string, string>
}
