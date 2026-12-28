import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { mockFetch, sendRequest, sendSignedInRequest, silenceErrors } from './helpers.ts'

const sessions_table_url = 'http://supabase.test/rest/v1/whiteboard_sessions'

afterEach(() => mock.restoreAll())

test("lists only the signed-in user's sessions, latest first", async () => {
  const sessions = [{ id: 'a', question_slug: 'two-sum', question_title: 'Two Sum' }]
  const fetch_mock = mockFetch({ [sessions_table_url]: () => Response.json(sessions) })

  const response = await sendSignedInRequest('/whiteboard-sessions')

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), sessions)
  const { searchParams } = new URL(String(fetch_mock.mock.calls[0]!.arguments[0]))
  assert.equal(searchParams.get('user_id'), 'eq.1')
  assert.equal(searchParams.get('order'), 'updated_at.desc')
})

test('requires signing in to list sessions', async () => {
  const fetch_mock = mockFetch({})

  assert.equal((await sendRequest('/whiteboard-sessions')).status, 401)
  assert.equal(fetch_mock.mock.callCount(), 0)
})

test('returns 502 when the sessions cannot be loaded', async () => {
  silenceErrors()
  mockFetch({ [sessions_table_url]: () => Response.json({ message: 'failed' }, { status: 500 }) })

  assert.equal((await sendSignedInRequest('/whiteboard-sessions')).status, 502)
})
