import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { mockFetch, sendRequest, sendSignedInRequest, silenceErrors } from './helpers.ts'

const leetcode_url = 'https://leetcode.com/graphql'
const sessions_table_url = 'http://supabase.test/rest/v1/whiteboard_sessions'

afterEach(() => mock.restoreAll())

function sendCreateRequest(question_slug: string) {
  return sendSignedInRequest('/whiteboard-sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question_slug }),
  })
}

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

test('requires signing in', async () => {
  const fetch_mock = mockFetch({})

  assert.equal((await sendRequest('/whiteboard-sessions')).status, 401)
  const create_response = await sendRequest('/whiteboard-sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question_slug: 'two-sum' }),
  })
  assert.equal(create_response.status, 401)
  assert.equal(fetch_mock.mock.callCount(), 0)
})

test('returns 502 when the sessions cannot be loaded', async () => {
  silenceErrors()
  mockFetch({ [sessions_table_url]: () => Response.json({ message: 'failed' }, { status: 500 }) })

  assert.equal((await sendSignedInRequest('/whiteboard-sessions')).status, 502)
})

test('creates a session for the signed-in user', async () => {
  const session = { id: 'a', question_slug: 'two-sum', question_title: 'Two Sum' }
  const fetch_mock = mockFetch({
    [leetcode_url]: () => Response.json({ data: { question: { title: 'Two Sum' } } }),
    [sessions_table_url]: () => Response.json(session, { status: 201 }),
  })

  const response = await sendCreateRequest('two-sum')

  assert.equal(response.status, 201)
  assert.deepEqual(await response.json(), session)
  assert.deepEqual(JSON.parse(String(fetch_mock.mock.calls[1]!.arguments[1]!.body)), {
    user_id: 1,
    question_slug: 'two-sum',
    question_title: 'Two Sum',
  })
})

test('does not create a session for a question that does not exist', async () => {
  const fetch_mock = mockFetch({
    [leetcode_url]: () => Response.json({ data: { question: null } }),
  })

  assert.equal((await sendCreateRequest('missing')).status, 404)
  assert.equal((await sendCreateRequest('Not A Slug')).status, 422)
  assert.equal(fetch_mock.mock.callCount(), 1)
})
