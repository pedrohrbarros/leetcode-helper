import { database, DatabaseError, database_timeout_ms } from './database.ts'

const columns = 'id, question_slug, question_title, created_at, updated_at'

export async function listWhiteboardSessions(user_id: number) {
  const { data, error } = await database
    .from('whiteboard_sessions')
    .select(columns)
    .eq('user_id', user_id)
    .order('updated_at', { ascending: false })
    .abortSignal(AbortSignal.timeout(database_timeout_ms))

  if (error) throw new DatabaseError('Could not load the sessions', { cause: error })
  return data
}

// Returns null when the session doesn't exist or belongs to someone else.
export async function getWhiteboardSession(user_id: number, id: string) {
  const { data, error } = await database
    .from('whiteboard_sessions')
    .select(columns)
    .eq('id', id)
    .eq('user_id', user_id)
    .abortSignal(AbortSignal.timeout(database_timeout_ms))
    .maybeSingle()

  if (error) throw new DatabaseError('Could not load the session', { cause: error })
  return data
}

// Marks the session as just used, so it moves to the top of the list. Returns false when it doesn't
// exist or belongs to someone else.
export async function touchWhiteboardSession(user_id: number, id: string) {
  const { data, error } = await database
    .from('whiteboard_sessions')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user_id)
    .select('id')
    .abortSignal(AbortSignal.timeout(database_timeout_ms))
    .maybeSingle()

  if (error) throw new DatabaseError('Could not update the session', { cause: error })
  return data !== null
}

// The database also deletes the session's code. Returns false when there was nothing to delete.
export async function deleteWhiteboardSession(user_id: number, id: string) {
  const { data, error } = await database
    .from('whiteboard_sessions')
    .delete()
    .eq('id', id)
    .eq('user_id', user_id)
    .select('id')
    .abortSignal(AbortSignal.timeout(database_timeout_ms))

  if (error) throw new DatabaseError('Could not delete the session', { cause: error })
  return data.length > 0
}

export async function createWhiteboardSession(
  user_id: number,
  question_slug: string,
  question_title: string,
) {
  const { data, error } = await database
    .from('whiteboard_sessions')
    .insert({ user_id, question_slug, question_title })
    .select(columns)
    .abortSignal(AbortSignal.timeout(database_timeout_ms))
    .single()

  if (error) throw new DatabaseError('Could not create the session', { cause: error })
  return data
}
