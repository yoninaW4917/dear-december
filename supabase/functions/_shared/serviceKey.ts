/**
 * The server-side key Supabase injects into edge functions. Newer projects
 * provide SUPABASE_SECRET_KEYS, a JSON object of named `sb_secret_…` keys; the
 * older SUPABASE_SERVICE_ROLE_KEY still exists unless legacy keys are disabled.
 */
export function findServiceKey(get: (name: string) => string | undefined): string | null {
  const dictionary = get('SUPABASE_SECRET_KEYS');
  if (dictionary) {
    try {
      const keys = JSON.parse(dictionary) as Record<string, unknown>;
      const key = keys.default ?? Object.values(keys)[0];
      if (typeof key === 'string' && key) return key;
    } catch {
      /* fall through to the legacy key */
    }
  }
  return get('SUPABASE_SERVICE_ROLE_KEY') || null;
}
