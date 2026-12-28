import { database, DatabaseError, database_timeout_ms } from './database.ts'
import type { User } from './session.ts'

// Adds the user on their first login, and updates their details on later ones.
export async function saveUser(user: User) {
  const { error } = await database
    .from('users')
    .upsert({ ...user, last_login_at: new Date().toISOString() })
    .abortSignal(AbortSignal.timeout(database_timeout_ms))

  if (error) throw new DatabaseError('Could not save the user', { cause: error })
}
