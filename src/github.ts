import { config } from './config.ts'

const timeout_ms = 10_000

export class GitHubAPIError extends Error {}

export function getLoginURL(state: string, code_challenge: string) {
  const url = new URL('https://github.com/login/oauth/authorize')
  url.search = new URLSearchParams({
    client_id: config.github_client_id,
    redirect_uri: config.github_callback_url,
    state,
    code_challenge,
    code_challenge_method: 'S256',
  }).toString()
  return url.toString()
}

export async function getUser(code: string, code_verifier: string) {
  try {
    const access_token = await exchangeCode(code, code_verifier)
    const response = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(timeout_ms),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const user = (await response.json()) as { id: number; login: string; avatar_url: string }
    return { id: user.id, username: user.login, avatar_url: user.avatar_url }
  } catch (cause) {
    throw new GitHubAPIError('Could not sign in with GitHub', { cause })
  }
}

async function exchangeCode(code: string, code_verifier: string) {
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: config.github_client_id,
      client_secret: config.github_client_secret,
      redirect_uri: config.github_callback_url,
      code,
      code_verifier,
    }),
    signal: AbortSignal.timeout(timeout_ms),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  // GitHub reports a rejected code with a 200 status and an error field.
  const data = (await response.json()) as { access_token?: string; error?: string }
  if (!data.access_token) throw new Error(data.error ?? 'no access token')
  return data.access_token
}
