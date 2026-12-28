import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { manage } from './handler.js'

const service = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  },
)
Deno.serve((req) => manage(req, service))
