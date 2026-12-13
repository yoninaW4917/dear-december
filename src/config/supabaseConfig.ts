/**
 * Checks the two public Supabase settings. Shared by the production build
 * (which refuses to build with bad settings), the app and the live check, so a
 * mistake is caught before anyone visits. Never include a key in a message.
 */
export type SupabaseConfig = { ok: true; url: string; key: string } | { ok: false; missing: boolean; problems: string[] };

const isLocal = (host: string) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

/** The role inside a legacy JWT key, or null when it isn't one. */
function jwtRole(key: string): string | null {
  const payload = key.split('.')[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const role = (JSON.parse(json) as { role?: unknown }).role;
    return typeof role === 'string' ? role : null;
  } catch {
    return null;
  }
}

/** True for keys that bypass row level security and must never reach a browser. */
export const isPrivateKey = (key: string) => key.startsWith('sb_secret_') || (jwtRole(key) !== null && jwtRole(key) !== 'anon');

export function checkSupabaseConfig(rawUrl: string | undefined, rawKey: string | undefined): SupabaseConfig {
  const url = (rawUrl ?? '').trim();
  const key = (rawKey ?? '').trim();
  const problems: string[] = [];
  let origin = '';

  if (!url) problems.push('VITE_SUPABASE_URL is missing.');
  else {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && !isLocal(parsed.hostname)) problems.push('VITE_SUPABASE_URL must start with https://');
      // People often copy the Data API address, which ends in /rest/v1/.
      origin = parsed.origin;
    } catch {
      problems.push('VITE_SUPABASE_URL is not a web address. It looks like https://your-project-ref.supabase.co');
    }
  }

  if (!key) problems.push('VITE_SUPABASE_ANON_KEY is missing.');
  else if (isPrivateKey(key)) {
    problems.push(
      'VITE_SUPABASE_ANON_KEY holds a SECRET key. It would be visible to every visitor. Use the publishable key (sb_publishable_…) instead, and replace the secret key in Supabase if it was ever published.',
    );
  } else if (/\s/.test(key)) problems.push('VITE_SUPABASE_ANON_KEY contains spaces or line breaks. Copy the key again.');

  return problems.length ? { ok: false, missing: !url && !key, problems } : { ok: true, url: origin, key };
}
