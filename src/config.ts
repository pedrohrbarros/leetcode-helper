const required_names = [
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_CALLBACK_URL',
  'SESSION_SECRET',
  'FRONTEND_URL',
  'LEETCODE_API_URL',
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY',
]
const missing_names = required_names.filter((name) => !process.env[name])

if (missing_names.length > 0) {
  console.error(`Missing environment variables: ${missing_names.join(', ')}. Add them to .env`)
  process.exit(1)
}

export const config = {
  port: Number(process.env.PORT || 3001),
  github_client_id: process.env.GITHUB_CLIENT_ID!,
  github_client_secret: process.env.GITHUB_CLIENT_SECRET!,
  github_callback_url: process.env.GITHUB_CALLBACK_URL!,
  session_secret: process.env.SESSION_SECRET!,
  frontend_url: process.env.FRONTEND_URL!,
  leetcode_api_url: process.env.LEETCODE_API_URL!,
  supabase_url: process.env.SUPABASE_URL!,
  supabase_secret_key: process.env.SUPABASE_SECRET_KEY!,
}
