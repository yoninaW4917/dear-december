const clean = (value: string | undefined) => (value ?? '').trim();

export const env = {
  supabaseUrl: clean(import.meta.env.VITE_SUPABASE_URL),
  supabaseAnonKey: clean(import.meta.env.VITE_SUPABASE_ANON_KEY),
  turnstileSiteKey: clean(import.meta.env.VITE_TURNSTILE_SITE_KEY),
  /** Canonical public URL, used for share links. */
  siteUrl: clean(import.meta.env.VITE_SITE_URL) || `${window.location.origin}${import.meta.env.BASE_URL}`,
} as const;

/** Cloudflare Turnstile runs only when a site key is configured. */
export const turnstileEnabled = Boolean(env.turnstileSiteKey);

/**
 * Without Supabase credentials the app runs a clearly labelled demo:
 * sample ornaments, nothing persisted, no real letters.
 */
export const isDemoMode = !env.supabaseUrl || !env.supabaseAnonKey;
