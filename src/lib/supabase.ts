import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, isDemoMode } from '../config/env';

/** The browser client. Uses only the public anon key; null in demo mode. */
export const supabase: SupabaseClient | null = isDemoMode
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
