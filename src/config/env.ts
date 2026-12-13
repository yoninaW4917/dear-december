import { checkSupabaseConfig } from './supabaseConfig';

const clean = (value: string | undefined) => (value ?? '').trim();

const config = checkSupabaseConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export const env = {
  supabaseUrl: config.ok ? config.url : '',
  supabaseAnonKey: config.ok ? config.key : '',
  turnstileSiteKey: clean(import.meta.env.VITE_TURNSTILE_SITE_KEY),
  /** Canonical public URL, used for share links. */
  siteUrl: clean(import.meta.env.VITE_SITE_URL) || `${window.location.origin}${import.meta.env.BASE_URL}`,
} as const;

/** Cloudflare Turnstile runs only when a site key is configured. */
export const turnstileEnabled = Boolean(env.turnstileSiteKey);

/**
 * The sample tree is for development only: `npm run dev` without credentials,
 * or a build made with VITE_DEMO=true. Both sides are replaced at build time,
 * so a production build contains no demo code at all.
 */
export const DEMO_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_DEMO === 'true';

/** Sample ornaments, nothing saved, clearly labelled. Never on in production. */
export const isDemoMode = DEMO_ALLOWED && !config.ok && config.missing;
