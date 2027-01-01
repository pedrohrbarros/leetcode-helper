import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { mockFetch, sendRequest, sendSignedInRequest, silenceErrors } from './helpers.ts'

const leetcode_url = 'https://leetcode.com/graphql'
const sessions_table_url = 'http://supabase.test/rest/v1/whiteboard_sessions'
const codes_table_url = 'http://supabase.test/rest/v1/part_codes'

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

const session_id = '7c0f5c0e-0a3b-4a57-9d0e-1f7f6d1f2a11'

test('returns one session with its question and saved code', async () => {
  const session = { id: session_id, question_slug: 'two-sum', question_title: 'Two Sum' }
  const question = {
    questionFrontendId: '1',
    title: 'Two Sum',
    titleSlug: 'two-sum',
    difficulty: 'Easy',
    isPaidOnly: false,
    topicTags: [],
    content: '<p>Text</p>',
    hints: [],
    codeSnippets: [{ lang: 'C++', langSlug: 'cpp', code: 'class Solution {};' }],
    metaData: null,
    exampleTestcaseList: null,
  }
  const codes = [{ part_index: 0, language: 'cpp', code: 'int a;' }]
  const fetch_mock = mockFetch({
    [sessions_table_url]: () => Response.json([session]),
    [leetcode_url]: () => Response.json({ data: { question } }),
    [codes_table_url]: () => Response.json(codes),
  })

  const response = await sendSignedInRequest(`/whiteboard-sessions/${session_id}`)

  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.id, session_id)
  assert.equal(body.question.description_html, '<p>Text</p>')
  assert.deepEqual(body.question.languages, [
    { name: 'C++', slug: 'cpp', starting_code: 'class Solution {};' },
  ])
  assert.deepEqual(body.codes, codes)
  const { searchParams } = new URL(String(fetch_mock.mock.calls[0]!.arguments[0]))
  assert.equal(searchParams.get('id'), `eq.${session_id}`)
  assert.equal(searchParams.get('user_id'), 'eq.1')
})

test("returns 404 for a session that doesn't exist or isn't the user's", async () => {
  mockFetch({ [sessions_table_url]: () => Response.json([]) })

  assert.equal((await sendSignedInRequest(`/whiteboard-sessions/${session_id}`)).status, 404)
})

test('rejects an invalid or signed-out request for a session', async () => {
  const fetch_mock = mockFetch({})

  assert.equal((await sendSignedInRequest('/whiteboard-sessions/abc')).status, 422)
  assert.equal((await sendRequest(`/whiteboard-sessions/${session_id}`)).status, 401)
  assert.equal(fetch_mock.mock.callCount(), 0)
})

const part_code = { part_index: 2, language: 'python3', code: 'print("hi")\n' }

function sendSaveRequest(body: object, id = session_id) {
  return sendSignedInRequest(`/whiteboard-sessions/${id}/codes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test("saves the code of one part in the user's session", async () => {
  const fetch_mock = mockFetch({
    [sessions_table_url]: () => Response.json([{ id: session_id }]),
    [codes_table_url]: () => new Response(null, { status: 201 }),
  })

  const response = await sendSaveRequest(part_code)

  assert.equal(response.status, 200)
  const [touch_call, save_call] = fetch_mock.mock.calls
  const { searchParams } = new URL(String(touch_call!.arguments[0]))
  assert.equal(searchParams.get('id'), `eq.${session_id}`)
  assert.equal(searchParams.get('user_id'), 'eq.1')

  const save_options = save_call!.arguments[1]!
  assert.match(new Headers(save_options.headers).get('Prefer')!, /resolution=merge-duplicates/)
  const { updated_at, ...saved_row } = JSON.parse(String(save_options.body))
  assert.deepEqual(saved_row, { session_id, ...part_code })
  assert.ok(updated_at)
})

test("does not save code in a session that isn't the user's", async () => {
  const fetch_mock = mockFetch({ [sessions_table_url]: () => Response.json([]) })

  assert.equal((await sendSaveRequest(part_code)).status, 404)
  assert.equal(fetch_mock.mock.callCount(), 1)
})

test('accepts code up to the limit and rejects anything longer', async () => {
  const fetch_mock = mockFetch({
    [sessions_table_url]: () => Response.json([{ id: session_id }]),
    [codes_table_url]: () => new Response(null, { status: 201 }),
  })

  assert.equal((await sendSaveRequest({ ...part_code, code: 'a'.repeat(50_001) })).status, 422)
  assert.equal(fetch_mock.mock.callCount(), 0)
  assert.equal((await sendSaveRequest({ ...part_code, code: 'a'.repeat(50_000) })).status, 200)
})

test('rejects an invalid or signed-out request to save code', async () => {
  const fetch_mock = mockFetch({})

  assert.equal((await sendSaveRequest(part_code, 'abc')).status, 422)
  assert.equal((await sendSaveRequest({ ...part_code, part_index: -1 })).status, 422)
  assert.equal((await sendSaveRequest({ ...part_code, language: 'C++' })).status, 422)
  const signed_out_response = await sendRequest(`/whiteboard-sessions/${session_id}/codes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(part_code),
  })
  assert.equal(signed_out_response.status, 401)
  assert.equal(fetch_mock.mock.callCount(), 0)
})

test('returns 502 when the code cannot be saved', async () => {
  silenceErrors()
  mockFetch({
    [sessions_table_url]: () => Response.json([{ id: session_id }]),
    [codes_table_url]: () => Response.json({ message: 'failed' }, { status: 500 }),
  })

  assert.equal((await sendSaveRequest(part_code)).status, 502)
})

test("deletes only the signed-in user's session", async () => {
  const fetch_mock = mockFetch({ [sessions_table_url]: () => Response.json([{ id: session_id }]) })

  const response = await sendSignedInRequest(`/whiteboard-sessions/${session_id}`, {
    method: 'DELETE',
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { deleted: true })
  const [url, options] = fetch_mock.mock.calls[0]!.arguments
  assert.equal(options!.method, 'DELETE')
  const { searchParams } = new URL(String(url))
  assert.equal(searchParams.get('id'), `eq.${session_id}`)
  assert.equal(searchParams.get('user_id'), 'eq.1')
})

test('reports when there was no session to delete', async () => {
  mockFetch({ [sessions_table_url]: () => Response.json([]) })

  const response = await sendSignedInRequest(`/whiteboard-sessions/${session_id}`, {
    method: 'DELETE',
  })

  assert.deepEqual(await response.json(), { deleted: false })
})

test('rejects an invalid or signed-out request to delete a session', async () => {
  const fetch_mock = mockFetch({})
  const options = { method: 'DELETE' }

  assert.equal((await sendSignedInRequest('/whiteboard-sessions/abc', options)).status, 422)
  assert.equal((await sendRequest(`/whiteboard-sessions/${session_id}`, options)).status, 401)
  assert.equal(fetch_mock.mock.callCount(), 0)
})
