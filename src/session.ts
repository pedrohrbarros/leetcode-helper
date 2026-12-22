import { createHmac, timingSafeEqual } from 'node:crypto'
import { config } from './config.ts'

export const session_seconds = 7 * 24 * 60 * 60

export type User = { id: number; username: string; avatar_url: string }

export function createSession(user: User) {
  const expires_at = Date.now() + session_seconds * 1000
  const payload = Buffer.from(JSON.stringify({ user, expires_at })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function readSession(session: unknown): User | null {
  if (typeof session !== 'string') return null

  const [payload = '', signature = ''] = session.split('.')
  const expected = Buffer.from(sign(payload))
  const received = Buffer.from(signature)
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null

  const { user, expires_at } = JSON.parse(Buffer.from(payload, 'base64url').toString())
  return Date.now() < expires_at ? user : null
}

function sign(payload: string) {
  return createHmac('sha256', config.session_secret).update(payload).digest('base64url')
}
