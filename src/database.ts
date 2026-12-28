import { createAdminClient } from '@supabase/server/core'
import { config } from './config.ts'

// Uses the secret key, which bypasses Row Level Security. Every query on personal data must
// filter by the signed-in user.
export const database = createAdminClient({
  env: {
    url: config.supabase_url,
    secretKeys: { default: config.supabase_secret_key },
  },
})
