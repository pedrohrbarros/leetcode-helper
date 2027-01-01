import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { mockFetch, sendRequest, sendSignedInRequest, silenceErrors } from './helpers.ts'

const list_url = 'http://leetcode-api.test/problems'
const leetcode_url = 'https://leetcode.com/graphql'

const api_question = {
  questionFrontendId: '1',
  title: 'Two Sum',
  titleSlug: 'two-sum',
  difficulty: 'Easy',
  isPaidOnly: false,
  topicTags: [{ name: 'Array' }],
}

const question = {
  id: '1',
  title: 'Two Sum',
  slug: 'two-sum',
  difficulty: 'Easy',
  paid_only: false,
  tags: ['Array'],
}

afterEach(() => mock.restoreAll())

test('lists a page of questions', async () => {
  const fetch_mock = mockFetch({
    [list_url]: () =>
      Response.json({ totalQuestions: 100, problemsetQuestionList: [api_question] }),
  })

  const response = await sendSignedInRequest('/questions?page=3&limit=10')

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { total: 100, questions: [question] })
  const { searchParams } = new URL(String(fetch_mock.mock.calls[0]!.arguments[0]))
  assert.equal(searchParams.get('limit'), '10')
  assert.equal(searchParams.get('skip'), '20')
})

test('rejects invalid parameters without calling the LeetCode API', async () => {
  const fetch_mock = mockFetch({})

  for (const path of ['?page=0', '?page=abc', '?limit=0', '?limit=101', '/Two_Sum']) {
    const response = await sendSignedInRequest(`/questions${path}`)
    assert.equal(response.status, 422, path)
  }
  assert.equal(fetch_mock.mock.callCount(), 0)
})

test('returns one question', async () => {
  mockFetch({
    [leetcode_url]: () =>
      Response.json({
        data: {
          question: {
            ...api_question,
            content: '<p>Text</p>',
            hints: ['Hint'],
            codeSnippets: [{ lang: 'C++', langSlug: 'cpp', code: 'class Solution {};' }],
            metaData: JSON.stringify({
              name: 'twoSum',
              params: [
                { name: 'nums', type: 'integer[]' },
                { name: 'target', type: 'integer' },
              ],
              return: { type: 'list<integer>' },
            }),
            exampleTestcaseList: ['[2,7]\n9'],
          },
        },
      }),
  })

  const response = await sendSignedInRequest('/questions/two-sum')

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    ...question,
    link: 'https://leetcode.com/problems/two-sum',
    description_html: '<p>Text</p>',
    hints: ['Hint'],
    languages: [{ name: 'C++', slug: 'cpp', starting_code: 'class Solution {};' }],
    example_inputs: ['[2,7]\n9'],
    signature: {
      kind: 'function',
      name: 'twoSum',
      params: [
        { name: 'nums', type: 'integer[]' },
        { name: 'target', type: 'integer' },
      ],
      return_type: 'integer[]',
      output_param: null,
      returns_output_size: false,
    },
  })
})

test('returns a paid-only question without its description and hints', async () => {
  mockFetch({
    [leetcode_url]: () =>
      Response.json({
        data: {
          question: {
            ...api_question,
            isPaidOnly: true,
            content: null,
            hints: null,
            codeSnippets: null,
            metaData: null,
            exampleTestcaseList: null,
          },
        },
      }),
  })

  const response = await sendSignedInRequest('/questions/two-sum')
  const body = await response.json()

  assert.equal(body.paid_only, true)
  assert.equal(body.description_html, null)
  assert.deepEqual(body.hints, [])
  assert.deepEqual(body.example_inputs, [])
  assert.equal(body.signature, null)
})

test('returns 404 when the question does not exist', async () => {
  mockFetch({ [leetcode_url]: () => Response.json({ data: { question: null } }) })

  const response = await sendSignedInRequest('/questions/missing')

  assert.equal(response.status, 404)
})

test('returns 502 when the LeetCode API fails', async () => {
  silenceErrors()
  const failures = [
    () => new Response('Too many requests', { status: 429 }),
    () => new Response('<html>'),
    () => Response.json({}),
  ]

  for (const createResponse of failures) {
    mockFetch({ [list_url]: createResponse, [leetcode_url]: createResponse })
    assert.equal((await sendSignedInRequest('/questions')).status, 502)
    assert.equal((await sendSignedInRequest('/questions/two-sum')).status, 502)
  }
})

test('requires a valid session', async () => {
  const fetch_mock = mockFetch({})

  for (const path of ['/questions', '/questions/two-sum', '/questions/search?text=two']) {
    assert.equal((await sendRequest(path)).status, 401)
    assert.equal((await sendRequest(path, { headers: { cookie: 'session=abc.def' } })).status, 401)
  }
  assert.equal(fetch_mock.mock.callCount(), 0)
})

test('searches questions by text', async () => {
  const fetch_mock = mockFetch({
    [leetcode_url]: () => Response.json({ data: { questionList: { data: [api_question] } } }),
  })

  const response = await sendSignedInRequest('/questions/search?text=Two%20Sum')

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), [question])
  const request_body = JSON.parse(String(fetch_mock.mock.calls[0]!.arguments[1]!.body))
  assert.equal(request_body.variables.text, 'Two Sum')
})

test('rejects a search without text', async () => {
  assert.equal((await sendSignedInRequest('/questions/search')).status, 422)
  assert.equal((await sendSignedInRequest('/questions/search?text=')).status, 422)
})

test('returns 502 when LeetCode rejects the search', async () => {
  silenceErrors()
  mockFetch({ [leetcode_url]: () => Response.json({ errors: [{ message: 'x' }], data: null }) })

  assert.equal((await sendSignedInRequest('/questions/search?text=two')).status, 502)
})
