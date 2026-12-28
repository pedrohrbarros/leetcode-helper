import { createHash, randomBytes } from 'node:crypto'
import { Elysia, t } from 'elysia'
import { config } from './config.ts'
import { getLoginURL, getUser } from './github.ts'
import { createSession, session_seconds } from './session.ts'
import { saveUser } from './users.ts'

const cookie_options = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.github_callback_url.startsWith('https://'),
} as const

const login_cookie_options = { ...cookie_options, path: '/auth/github', maxAge: 10 * 60 }
const session_cookie_options = { ...cookie_options, path: '/', maxAge: session_seconds }

export const auth = new Elysia({ prefix: '/auth' })
  .get('/github', ({ cookie, redirect }) => {
    const state = randomBytes(32).toString('base64url')
    const code_verifier = randomBytes(32).toString('base64url')
    const code_challenge = createHash('sha256').update(code_verifier).digest('base64url')

    cookie.login!.set({ ...login_cookie_options, value: `${state}.${code_verifier}` })
    return redirect(getLoginURL(state, code_challenge))
  })
  .get(
    '/github/callback',
    async ({ cookie, query, redirect, status }) => {
      const [state, code_verifier] = String(cookie.login!.value ?? '').split('.')
      cookie.login!.set({ ...login_cookie_options, value: '', maxAge: 0 })

      if (!state || !code_verifier || state !== query.state) {
        return status(400, { error: 'This login is invalid or has expired. Try again.' })
      }
      // The user clicked Cancel on GitHub.
      if (!query.code) return redirect(config.frontend_url)

      const user = await getUser(query.code, code_verifier)
      await saveUser(user)
      cookie.session!.set({ ...session_cookie_options, value: createSession(user) })
      return redirect(config.frontend_url)
    },
    { query: t.Object({ state: t.String(), code: t.Optional(t.String()) }) },
  )
  .post('/logout', ({ cookie, status }) => {
    cookie.session!.set({ ...session_cookie_options, value: '', maxAge: 0 })
    return status(204)
  })
