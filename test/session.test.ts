import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { createSession, readSession, session_seconds } from '../src/session.ts'

const user = { id: 1, username: 'octocat', avatar_url: 'https://example.com/avatar.png' }

afterEach(() => mock.timers.reset())

test('reads back the user from a valid session', () => {
  assert.deepEqual(readSession(createSession(user)), user)
})

test('rejects a session whose user was changed', () => {
  const [payload, signature] = createSession(user).split('.')
  const data = JSON.parse(Buffer.from(payload!, 'base64url').toString())
  data.user.id = 2
  const changed_payload = Buffer.from(JSON.stringify(data)).toString('base64url')

  assert.equal(readSession(`${changed_payload}.${signature}`), null)
})

test('rejects an expired session', () => {
  mock.timers.enable({ apis: ['Date'], now: 0 })
  const session = createSession(user)

  mock.timers.setTime(session_seconds * 1000 - 1)
  assert.deepEqual(readSession(session), user)

  mock.timers.setTime(session_seconds * 1000)
  assert.equal(readSession(session), null)
})

test('rejects missing or malformed sessions', () => {
  for (const session of [undefined, '', 'abc', 'abc.def', { a: 1 }]) {
    assert.equal(readSession(session), null)
  }
})
