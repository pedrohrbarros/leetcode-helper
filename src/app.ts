import { Elysia, t } from 'elysia'
import { node } from '@elysiajs/node'
import { auth } from './auth.ts'
import { DatabaseError } from './database.ts'
import { GitHubAPIError } from './github.ts'
import { getQuestion, LeetCodeAPIError, listQuestions } from './leetcode-api.ts'
import { login_check } from './login-check.ts'
import { listWhiteboardSessions } from './whiteboard-sessions.ts'

export const app = new Elysia({ adapter: node() })
  .onError(({ error, status }) => {
    if (
      error instanceof LeetCodeAPIError ||
      error instanceof GitHubAPIError ||
      error instanceof DatabaseError
    ) {
      console.error(error.message, error.cause)
      return status(502, { error: error.message })
    }
  })
  .use(auth)
  .use(login_check)
  .get('/health', () => ({ status: 'ok' }))
  .get('/questions', ({ query }) => listQuestions(query.page, query.limit), {
    requires_login: true,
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
    {
      requires_login: true,
      params: t.Object({ slug: t.String({ pattern: '^[a-z0-9-]+$' }) }),
    },
  )
  .get('/whiteboard-sessions', ({ user }) => listWhiteboardSessions(user.id), {
    requires_login: true,
  })

export type App = typeof app
