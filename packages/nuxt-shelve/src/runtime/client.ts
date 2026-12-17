import { joinURL } from 'ufo'
import type { KishelveCredentials, KishelveRequestOptions, KishelveVars, ShelveVariableItem } from './types'

export const KISHELVE_DEFAULT_MAX_RESPONSE_BYTES = 64 * 1024

/**
 * Value-free transport error: never includes tokens, URLs, secrets or raw response bodies.
 */
export class KishelveRequestError extends Error {
  readonly status?: number

  constructor(message: string, options?: { status?: number; cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'KishelveRequestError'
    this.status = options?.status
  }
}

function responseLimit(options?: KishelveRequestOptions): number {
  const limit = options?.maxResponseBytes ?? KISHELVE_DEFAULT_MAX_RESPONSE_BYTES
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new KishelveRequestError('The Kishelve response limit is invalid.')
  }
  return limit
}

async function cancelBody(body: ReadableStream<Uint8Array> | null | undefined) {
  try {
    await body?.cancel()
  } catch {
    // Best-effort cancellation.
  }
}

async function readBoundedJson<T>(response: Response, options?: KishelveRequestOptions): Promise<T> {
  const limit = responseLimit(options)
  const declaredLength = response.headers.get('content-length')
  if (declaredLength && /^\d+$/.test(declaredLength) && Number(declaredLength) > limit) {
    await cancelBody(response.body)
    throw new KishelveRequestError('The Kishelve response exceeds the allowed size.')
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  if (!contentType.includes('application/json')) {
    await cancelBody(response.body)
    throw new KishelveRequestError('The Kishelve response is not JSON.')
  }

  if (!response.body) {
    throw new KishelveRequestError('The Kishelve response body is empty.')
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      if (options?.signal?.aborted) {
        throw new KishelveRequestError('The Kishelve request was aborted.')
      }
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        throw new KishelveRequestError('The Kishelve response exceeds the allowed size.')
      }
      chunks.push(value)
    }
  } catch (error) {
    try {
      await reader.cancel()
    } catch {
      // ignore
    }
    if (error instanceof KishelveRequestError) throw error
    throw new KishelveRequestError('Failed reading the Kishelve response.')
  } finally {
    reader.releaseLock()
  }

  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }

  try {
    return JSON.parse(new TextDecoder().decode(combined)) as T
  } catch {
    throw new KishelveRequestError('The Kishelve response contained invalid JSON.')
  }
}

async function shelveGet<T>(
  credentials: Pick<KishelveCredentials, 'baseURL' | 'token'>,
  path: string,
  options?: KishelveRequestOptions,
): Promise<T> {
  const fetcher = options?.fetch ?? globalThis.fetch
  if (!credentials.baseURL || !credentials.token) {
    throw new KishelveRequestError('Missing Shelve baseURL or API token.')
  }

  let response: Response
  try {
    response = await fetcher(joinURL(credentials.baseURL, path), {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${credentials.token}`,
      },
      signal: options?.signal,
    })
  } catch {
    throw new KishelveRequestError(
      options?.signal?.aborted ? 'The Kishelve request was aborted.' : 'Unable to reach the Shelve server.',
    )
  }

  if (!response.ok) {
    await cancelBody(response.body)
    throw new KishelveRequestError(`Shelve request failed with status ${response.status}.`, {
      status: response.status,
    })
  }

  return readBoundedJson<T>(response, options)
}

async function resolveProjectId(
  credentials: KishelveCredentials,
  options?: KishelveRequestOptions,
): Promise<number> {
  if (typeof credentials.projectId === 'number' && Number.isInteger(credentials.projectId) && credentials.projectId > 0) {
    return credentials.projectId
  }
  if (!credentials.project) {
    throw new KishelveRequestError('Either projectId or project name is required for Kishelve.')
  }
  const team = encodeURIComponent(credentials.team)
  const name = encodeURIComponent(credentials.project)
  const project = await shelveGet<{ id?: number }>(credentials, `/api/teams/${team}/projects/name/${name}`, options)
  if (typeof project?.id !== 'number' || !Number.isInteger(project.id) || project.id <= 0) {
    throw new KishelveRequestError('Shelve project could not be resolved.')
  }
  return project.id
}

async function resolveEnvironmentId(
  credentials: KishelveCredentials,
  options?: KishelveRequestOptions,
): Promise<number> {
  if (
    typeof credentials.environmentId === 'number' &&
    Number.isInteger(credentials.environmentId) &&
    credentials.environmentId > 0
  ) {
    return credentials.environmentId
  }
  const wanted = (credentials.environment || 'production').trim().toLowerCase()
  const team = encodeURIComponent(credentials.team)
  const envs = await shelveGet<Array<{ id?: number; name?: string }>>(
    credentials,
    `/api/teams/${team}/environments`,
    options,
  )
  if (!Array.isArray(envs)) {
    throw new KishelveRequestError('Shelve environments response is invalid.')
  }
  const match = envs.find((env) => typeof env?.name === 'string' && env.name.trim().toLowerCase() === wanted)
  if (!match || typeof match.id !== 'number' || !Number.isInteger(match.id) || match.id <= 0) {
    throw new KishelveRequestError('Requested Shelve environment was not found.')
  }
  return match.id
}

/**
 * Fetches decrypted variable items directly from Shelve's REST API using a scoped API key.
 * Zero CLI dependency; works on Cloudflare Workers, Node, and Bun.
 */
export async function getShelveVariables(
  credentials: KishelveCredentials,
  options?: KishelveRequestOptions,
): Promise<ShelveVariableItem[]> {
  if (!credentials.team) {
    throw new KishelveRequestError('Missing Shelve team slug.')
  }
  const [projectId, envId] = await Promise.all([
    resolveProjectId(credentials, options),
    resolveEnvironmentId(credentials, options),
  ])
  const team = encodeURIComponent(credentials.team)
  const items = await shelveGet<ShelveVariableItem[]>(
    credentials,
    `/api/teams/${team}/projects/${projectId}/variables/env/${envId}`,
    options,
  )
  if (!Array.isArray(items)) {
    throw new KishelveRequestError('Shelve variables response is invalid.')
  }
  return credentials.group
    ? items.filter((item) => item.group?.name === credentials.group)
    : items
}

/**
 * Fetches variables as a flat `Record<string, string>`.
 */
export async function getSecrets(
  credentials: KishelveCredentials,
  options?: KishelveRequestOptions,
): Promise<Record<string, string>> {
  const items = await getShelveVariables(credentials, options)
  const out: Record<string, string> = {}
  for (const item of items) {
    if (typeof item?.key === 'string' && typeof item?.value === 'string') {
      out[item.key] = item.value
    }
  }
  return out
}

/**
 * Splits a flat variable record into `public` (`NUXT_PUBLIC_*`) and `private` (everything else).
 * Private secrets are never placed under `public`.
 */
export function splitPublicPrivateVars(vars: Record<string, string>): KishelveVars {
  const pub: Record<string, string> = {}
  const priv: Record<string, string> = {}
  for (const [key, value] of Object.entries(vars)) {
    if (key.startsWith('NUXT_PUBLIC_')) pub[key] = value
    else priv[key] = value
  }
  return { public: pub, private: priv }
}
