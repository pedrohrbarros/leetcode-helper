import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { afterEach, mock, test } from 'node:test'
import { readSession } from '../src/session.ts'
import { mockFetch, sendRequest, silenceErrors } from './helpers.ts'

const token_url = 'https://github.com/login/oauth/access_token'
const user_url = 'https://api.github.com/user'
const users_table_url = 'http://supabase.test/rest/v1/users'

const approved_login = {
  [token_url]: () => Response.json({ access_token: 'token' }),
  [user_url]: () => Response.json({ id: 1, login: 'octocat', avatar_url: 'https://a.test/1' }),
}

afterEach(() => mock.restoreAll())

async function startLogin() {
  const response = await sendRequest('/auth/github')
  const login_url = new URL(response.headers.get('location')!)
  return {
    response,
    login_url,
    state: login_url.searchParams.get('state')!,
    cookie: `login=${getCookie(response, 'login')}`,
  }
}

function getCookie(response: Response, name: string) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`))
  return cookie?.split(';')[0]!.slice(name.length + 1)
}

test('redirects to GitHub to sign in', async () => {
  const { response, login_url } = await startLogin()

  assert.equal(response.status, 302)
  assert.equal(login_url.origin + login_url.pathname, 'https://github.com/login/oauth/authorize')
  assert.equal(login_url.searchParams.get('client_id'), 'test-client-id')
  assert.equal(login_url.searchParams.get('code_challenge_method'), 'S256')
  assert.match(response.headers.getSetCookie()[0]!, /HttpOnly/)
})

test('starts a session after GitHub approves the login', async () => {
  const { login_url, state, cookie } = await startLogin()
  const fetch_mock = mockFetch({
    ...approved_login,
    [users_table_url]: () => new Response(null, { status: 201 }),
  })

  const response = await sendRequest(`/auth/github/callback?code=code&state=${state}`, { headers: { cookie } })

  assert.equal(response.status, 302)
  assert.equal(new URL(response.headers.get('location')!).origin, 'http://frontend.test')
  assert.deepEqual(readSession(getCookie(response, 'session')), {
    id: 1,
    username: 'octocat',
    avatar_url: 'https://a.test/1',
  })

  // The verifier sent to GitHub must match the challenge from the first step.
  const token_request = fetch_mock.mock.calls[0]!.arguments[1]!
  const code_verifier = (token_request.body as URLSearchParams).get('code_verifier')!
  const code_challenge = createHash('sha256').update(code_verifier).digest('base64url')
  assert.equal(code_challenge, login_url.searchParams.get('code_challenge'))
})

test('saves the user to the database when they sign in', async () => {
  const { state, cookie } = await startLogin()
  const fetch_mock = mockFetch({
    ...approved_login,
    [users_table_url]: () => new Response(null, { status: 201 }),
  })
  const login_time = Date.now()

  await sendRequest(`/auth/github/callback?code=code&state=${state}`, { headers: { cookie } })

  const save_request = fetch_mock.mock.calls[2]!.arguments[1]!
  const { last_login_at, ...saved_user } = JSON.parse(String(save_request.body))
  assert.equal(save_request.method, 'POST')
  // Without this option, signing in a second time would fail.
  assert.match(new Headers(save_request.headers).get('prefer')!, /resolution=merge-duplicates/)
  assert.deepEqual(saved_user, { id: 1, username: 'octocat', avatar_url: 'https://a.test/1' })
  assert.ok(Date.parse(last_login_at) >= login_time)
})

test('returns 502 without a session when the user cannot be saved', async () => {
  silenceErrors()
  const { state, cookie } = await startLogin()
  mockFetch({
    ...approved_login,
    [users_table_url]: () => Response.json({ message: 'failed' }, { status: 500 }),
  })

  const response = await sendRequest(`/auth/github/callback?code=code&state=${state}`, { headers: { cookie } })

  assert.equal(response.status, 502)
  assert.equal(getCookie(response, 'session'), undefined)
})

test('rejects a callback whose state does not match', async () => {
  const { cookie } = await startLogin()
  const fetch_mock = mockFetch({})

  const response = await sendRequest('/auth/github/callback?code=code&state=wrong', { headers: { cookie } })

  assert.equal(response.status, 400)
  assert.equal(getCookie(response, 'session'), undefined)
  assert.equal(fetch_mock.mock.callCount(), 0)
})

test('rejects a callback without the login cookie', async () => {
  const { state } = await startLogin()

  const response = await sendRequest(`/auth/github/callback?code=code&state=${state}`)

  assert.equal(response.status, 400)
})

test('returns to the frontend without a session when the user cancels', async () => {
  const { state, cookie } = await startLogin()

  const response = await sendRequest(
    `/auth/github/callback?error=access_denied&state=${state}`,
    { headers: { cookie } },
  )

  assert.equal(response.status, 302)
  assert.equal(getCookie(response, 'session'), undefined)
})

test('returns 502 when GitHub rejects the code', async () => {
  silenceErrors()
  const { state, cookie } = await startLogin()
  mockFetch({ [token_url]: () => Response.json({ error: 'bad_verification_code' }) })

  const response = await sendRequest(`/auth/github/callback?code=bad&state=${state}`, { headers: { cookie } })

  assert.equal(response.status, 502)
  assert.equal(getCookie(response, 'session'), undefined)
})

test('removes the session cookie on logout', async () => {
  const response = await sendRequest('/auth/logout', { method: 'POST' })

  assert.equal(response.status, 204)
  assert.equal(getCookie(response, 'session'), '')
  assert.match(response.headers.getSetCookie()[0]!, /Max-Age=0; Path=\/;/)
})
