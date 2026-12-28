import { database, DatabaseError } from './database.ts'
import type { User } from './session.ts'

const timeout_ms = 10_000

// Adds the user on their first login, and updates their details on later ones.
export async function saveUser(user: User) {
  const { error } = await database
    .from('users')
    .upsert({ ...user, last_login_at: new Date().toISOString() })
    .abortSignal(AbortSignal.timeout(timeout_ms))

  if (error) throw new DatabaseError('Could not save the user', { cause: error })
}
