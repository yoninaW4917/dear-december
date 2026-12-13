import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';

/** The browser client. Uses only the public key; null when Supabase isn't configured. */
export const supabase: SupabaseClient | null = !env.supabaseUrl
  ? null
  : createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'dear-december-auth',
      },
      realtime: { params: { eventsPerSecond: 5 } },
    });
