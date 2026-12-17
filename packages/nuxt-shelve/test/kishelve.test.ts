import { describe, expect, it } from 'vitest'
import {
  getSecrets,
  getShelveVariables,
  KishelveRequestError,
  splitPublicPrivateVars,
} from '../src/runtime/client'
import { applyRuntimeConfigEnv, getTestVars, hasCompleteCredentials, reconcileConfig } from '../src/runtime/env'

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...(extraHeaders ?? {}) },
  })
}

describe('kishelve client', () => {
  it('resolves project and environment names and returns decrypted variables', async () => {
    const seenUrls: string[] = []
    const seenAuth: string[] = []
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input)
      seenUrls.push(url)
      seenAuth.push(new Headers(init?.headers).get('authorization') ?? '')
      if (url.endsWith('/api/teams/chiballc/projects/name/tenzi')) {
        return jsonResponse({ id: 7, name: 'tenzi' })
      }
      if (url.endsWith('/api/teams/chiballc/environments')) {
        return jsonResponse([
          { id: 1, name: 'development' },
          { id: 2, name: 'production' },
        ])
      }
      if (url.endsWith('/api/teams/chiballc/projects/7/variables/env/2')) {
        return jsonResponse([
          { key: 'NUXT_APP_SECRET', value: 'sec_demo_value', group: { name: 'core' } },
          { key: 'NUXT_PUBLIC_SITE_URL', value: 'https://tenzi.chiba.llc', group: { name: 'core' } },
          { key: 'OTHER_GROUP_VAR', value: 'ignored', group: { name: 'analytics' } },
        ])
      }
      return jsonResponse({ message: 'not found' }, 404)
    }

    const secrets = await getSecrets(
      {
        baseURL: 'https://shelve.example.com',
        token: 'she_test_token_value',
        team: 'chiballc',
        project: 'tenzi',
        environment: 'production',
        group: 'core',
      },
      { fetch: mockFetch },
    )

    expect(secrets).toEqual({
      NUXT_APP_SECRET: 'sec_demo_value',
      NUXT_PUBLIC_SITE_URL: 'https://tenzi.chiba.llc',
    })
    expect(seenAuth.every((a) => a === 'Bearer she_test_token_value')).toBe(true)
    expect(seenUrls).toHaveLength(3)
  })

  it('uses direct projectId and environmentId fast path in a single HTTP request', async () => {
    let calls = 0
    const mockFetch: typeof fetch = async (input) => {
      calls++
      expect(String(input)).toBe('https://shelve.example.com/api/teams/chiballc/projects/12/variables/env/3')
      return jsonResponse([{ key: 'TENZI_SIGNING_KEY', value: 'pem_value' }])
    }

    const items = await getShelveVariables(
      {
        baseURL: 'https://shelve.example.com',
        token: 'she_direct',
        team: 'chiballc',
        projectId: 12,
        environmentId: 3,
      },
      { fetch: mockFetch },
    )

    expect(calls).toBe(1)
    expect(items).toHaveLength(1)
    expect(items[0]?.key).toBe('TENZI_SIGNING_KEY')
  })

  it('enforces bounded response sizes and never leaks tokens or bodies in errors', async () => {
    const secretToken = 'she_super_secret_token_999'
    const bigPayload = [{ key: 'BIG', value: 'x'.repeat(2048) }]
    const mockFetch: typeof fetch = async () => jsonResponse(bigPayload)

    await expect(
      getSecrets(
        {
          baseURL: 'https://shelve.example.com',
          token: secretToken,
          team: 'chiballc',
          projectId: 1,
          environmentId: 1,
        },
        { fetch: mockFetch, maxResponseBytes: 128 },
      ),
    ).rejects.toThrow(KishelveRequestError)

    const errorFetch: typeof fetch = async () => jsonResponse({ detail: 'secret_leak_body' }, 403)
    try {
      await getSecrets(
        {
          baseURL: 'https://shelve.example.com',
          token: secretToken,
          team: 'chiballc',
          projectId: 1,
          environmentId: 1,
        },
        { fetch: errorFetch },
      )
      expect.unreachable('should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(KishelveRequestError)
      const msg = (err as Error).message
      expect(msg).not.toContain(secretToken)
      expect(msg).not.toContain('secret_leak_body')
      expect(msg).not.toContain('shelve.example.com')
    }
  })

  it('aborts cleanly when AbortSignal is triggered', async () => {
    const controller = new AbortController()
    controller.abort()
    const mockFetch: typeof fetch = async () => {
      throw new DOMException('Aborted', 'AbortError')
    }

    await expect(
      getSecrets(
        {
          baseURL: 'https://shelve.example.com',
          token: 'she_abc',
          team: 'chiballc',
          projectId: 1,
          environmentId: 1,
        },
        { fetch: mockFetch, signal: controller.signal },
      ),
    ).rejects.toThrow('aborted')
  })

  it('separates NUXT_PUBLIC_* vars from private secrets and applies runtime config cleanly', () => {
    const split = splitPublicPrivateVars({
      NUXT_PUBLIC_SITE_URL: 'https://tenzi.chiba.llc',
      NUXT_APP_SECRET: 'private_only',
      TENZI_ENCRYPTION_KEY: 'never_public',
    })
    expect(split.public).toEqual({ NUXT_PUBLIC_SITE_URL: 'https://tenzi.chiba.llc' })
    expect(split.private).toEqual({
      NUXT_APP_SECRET: 'private_only',
      TENZI_ENCRYPTION_KEY: 'never_public',
    })

    const rc = { appSecret: '', public: { siteUrl: '' } }
    applyRuntimeConfigEnv({ ...split.public, ...split.private }, rc)
    expect(rc.appSecret).toBe('private_only')
    expect(rc.public.siteUrl).toBe('https://tenzi.chiba.llc')
  })

  it('supports synthetic test fixtures and env reconciliation', () => {
    const cfg = reconcileConfig({
      test: {
        enabled: true,
        vars: {
          public: { NUXT_PUBLIC_APP: 'tenzi' },
          private: { SECRET_KEY: 'synthetic' },
        },
      },
    })
    expect(getTestVars(cfg)).toEqual({
      public: { NUXT_PUBLIC_APP: 'tenzi' },
      private: { SECRET_KEY: 'synthetic' },
    })
    expect(hasCompleteCredentials({ baseURL: 'https://shelve.example.com', token: 't', team: 'a', project: 'p' })).toBe(
      true,
    )
    expect(hasCompleteCredentials({ baseURL: 'https://shelve.example.com', token: 't', team: 'a' })).toBe(false)
  })
})
