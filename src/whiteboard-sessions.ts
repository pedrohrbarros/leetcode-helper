import { database, DatabaseError, database_timeout_ms } from './database.ts'

export async function listWhiteboardSessions(user_id: number) {
  const { data, error } = await database
    .from('whiteboard_sessions')
    .select('id, question_slug, question_title, created_at, updated_at')
    .eq('user_id', user_id)
    .order('updated_at', { ascending: false })
    .abortSignal(AbortSignal.timeout(database_timeout_ms))

  if (error) throw new DatabaseError('Could not load the sessions', { cause: error })
  return data
}
