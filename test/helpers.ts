import { mock } from 'node:test'
import { app } from '../src/app.ts'
import { createSession } from '../src/session.ts'

export function sendRequest(path: string, options: RequestInit = {}) {
  return app.handle(new Request(`http://localhost${path}`, options))
}

export function sendSignedInRequest(path: string, options: RequestInit = {}) {
  const user = { id: 1, username: 'octocat', avatar_url: 'https://a.test/1' }
  const headers = new Headers(options.headers)
  headers.set('cookie', `session=${createSession(user)}`)
  return sendRequest(path, { ...options, headers })
}

// Replaces fetch, so tests never reach the internet. Unexpected addresses fail the request.
export function mockFetch(responses: Record<string, () => Response>) {
  return mock.method(globalThis, 'fetch', async (input: string | URL | Request, _init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const createResponse = responses[url.origin + url.pathname]
    if (!createResponse) throw new Error(`Unexpected request to ${url}`)
    return createResponse()
  })
}

// Hides the errors that failure tests log on purpose.
export function silenceErrors() {
  mock.method(console, 'error', () => {})
}
