import { Elysia, t } from 'elysia'
import { node } from '@elysiajs/node'
import { auth } from './auth.ts'
import { GitHubAPIError } from './github.ts'
import { getQuestion, LeetCodeAPIError, listQuestions } from './leetcode-api.ts'

export const app = new Elysia({ adapter: node() })
  .onError(({ error, status }) => {
    if (error instanceof LeetCodeAPIError || error instanceof GitHubAPIError) {
      console.error(error.message, error.cause)
      return status(502, { error: error.message })
    }
  })
  .use(auth)
  .get('/health', () => ({ status: 'ok' }))
  .get('/questions', ({ query }) => listQuestions(query.page, query.limit), {
    query: t.Object({
      page: t.Integer({ minimum: 1, default: 1 }),
      limit: t.Integer({ minimum: 1, maximum: 100, default: 20 }),
    }),
  })
  .get(
    '/questions/:slug',
    async ({ params, status }) => {
      const question = await getQuestion(params.slug)
      return question ?? status(404, { error: 'Question not found' })
    },
    { params: t.Object({ slug: t.String({ pattern: '^[a-z0-9-]+$' }) }) },
  )

export type App = typeof app
