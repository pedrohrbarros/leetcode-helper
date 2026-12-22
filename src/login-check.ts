import { Elysia } from 'elysia'
import { readSession } from './session.ts'

// Adds the requires_login option to routes. Those routes also receive the signed-in user.
export const login_check = new Elysia({ name: 'login-check' }).macro({
  requires_login: {
    resolve({ cookie, status }) {
      const user = readSession(cookie.session!.value)
      if (!user) return status(401, { error: 'Sign in to continue' })
      return { user }
    },
  },
})
