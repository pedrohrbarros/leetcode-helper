import { Elysia, t } from 'elysia'
import { node } from '@elysiajs/node'
import { auth } from './auth.ts'
import { DatabaseError } from './database.ts'
import { GitHubAPIError } from './github.ts'
import {
  getQuestion,
  getQuestionTitle,
  LeetCodeAPIError,
  listQuestions,
  searchQuestions,
} from './leetcode-api.ts'
import { login_check } from './login-check.ts'
import { listPartCodes, max_code_length, savePartCode } from './part-codes.ts'
import {
  createWhiteboardSession,
  deleteWhiteboardSession,
  getWhiteboardSession,
  listWhiteboardSessions,
  touchWhiteboardSession,
} from './whiteboard-sessions.ts'

const question_slug_type = t.String({ pattern: '^[a-z0-9-]+$' })
const session_params_type = t.Object({ id: t.String({ format: 'uuid' }) })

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
  .get('/questions/search', ({ query }) => searchQuestions(query.text), {
    requires_login: true,
    query: t.Object({ text: t.String({ minLength: 1, maxLength: 200 }) }),
  })
  .get(
    '/questions/:slug',
    async ({ params, status }) => {
      const question = await getQuestion(params.slug)
      return question ?? status(404, { error: 'Question not found' })
    },
    {
      requires_login: true,
      params: t.Object({ slug: question_slug_type }),
    },
  )
  .get('/whiteboard-sessions', ({ user }) => listWhiteboardSessions(user.id), {
    requires_login: true,
  })
  .get(
    '/whiteboard-sessions/:id',
    async ({ user, params, status }) => {
      const session = await getWhiteboardSession(user.id, params.id)
      if (!session) return status(404, { error: 'Session not found' })

      const [question, codes] = await Promise.all([
        getQuestion(session.question_slug),
        listPartCodes(session.id),
      ])
      if (!question) return status(404, { error: 'Question not found' })
      return { ...session, question, codes }
    },
    { requires_login: true, params: session_params_type },
  )
  .delete(
    '/whiteboard-sessions/:id',
    async ({ user, params }) => ({ deleted: await deleteWhiteboardSession(user.id, params.id) }),
    { requires_login: true, params: session_params_type },
  )
  .put(
    '/whiteboard-sessions/:id/codes',
    async ({ user, params, body, status }) => {
      const is_owner = await touchWhiteboardSession(user.id, params.id)
      if (!is_owner) return status(404, { error: 'Session not found' })

      await savePartCode(params.id, body)
      return { saved: true }
    },
    {
      requires_login: true,
      params: session_params_type,
      body: t.Object({
        part_index: t.Integer({ minimum: 0, maximum: 999 }),
        language: t.String({ pattern: '^[a-z0-9]+$', maxLength: 50 }),
        code: t.String({ maxLength: max_code_length }),
      }),
    },
  )
  .post(
    '/whiteboard-sessions',
    async ({ user, body, status }) => {
      const question_title = await getQuestionTitle(body.question_slug)
      if (!question_title) return status(404, { error: 'Question not found' })

      const session = await createWhiteboardSession(user.id, body.question_slug, question_title)
      return status(201, session)
    },
    { requires_login: true, body: t.Object({ question_slug: question_slug_type }) },
  )

export type App = typeof app
