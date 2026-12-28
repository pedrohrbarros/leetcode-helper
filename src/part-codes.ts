import { database, DatabaseError, database_timeout_ms } from './database.ts'

export const max_code_length = 50_000

export type PartCode = { part_index: number; language: string; code: string }

// These functions don't check who owns the session, so the caller must do it first.

export async function listPartCodes(session_id: string) {
  const { data, error } = await database
    .from('part_codes')
    .select('part_index, language, code, updated_at')
    .eq('session_id', session_id)
    .order('updated_at', { ascending: false })
    .abortSignal(AbortSignal.timeout(database_timeout_ms))

  if (error) throw new DatabaseError('Could not load the code', { cause: error })
  return data
}

// Replaces the code already saved for the same part and language.
export async function savePartCode(session_id: string, part_code: PartCode) {
  const { error } = await database
    .from('part_codes')
    .upsert({ session_id, ...part_code, updated_at: new Date().toISOString() })
    .abortSignal(AbortSignal.timeout(database_timeout_ms))

  if (error) throw new DatabaseError('Could not save the code', { cause: error })
}
