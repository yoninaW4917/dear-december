/**
 * submit-ornament — the only way to hang an ornament.
 *
 * 1. CORS + method + size checks
 * 2. Bot protection: honeypot field, minimum compose time, optional Turnstile
 * 3. Authoritative validation (shared with the browser)
 * 4. Visitor IP is hashed with a secret salt (raw IPs are never stored)
 * 5. `create_ornament` runs with the service role and inserts the ornament,
 *    its private letter and moderation metadata in one transaction, enforcing
 *    rate limits, open/closed state, the unlock date and slot availability.
 *
 * The response contains public ornament metadata only.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { LIMITS } from '../_shared/catalog.ts';
import { validateSubmission } from '../_shared/validation.ts';
import { summarizeUserAgent } from '../_shared/clientSummary.ts';
import { corsHeaders, isOriginAllowed } from '../_shared/cors.ts';
import { findServiceKey } from '../_shared/serviceKey.ts';

const MAX_BODY_BYTES = 8 * 1024;

const KNOWN_ERRORS: Record<string, [number, string]> = {
  submissions_closed: [403, 'The tree is resting right now — new ornaments are closed.'],
  season_unlocked: [403, 'It’s Christmas! This year’s letters have already been opened.'],
  slot_taken: [409, 'Someone just hung an ornament in that spot. Choose another?'],
  tree_full: [409, 'The tree is completely full. What a lot of love.'],
  rate_limited: [429, 'Several ornaments have just come from your connection — please wait a little while.'],
  duplicate_letter: [409, 'This letter is already hanging on the tree — it arrived the first time.'],
  busy: [503, 'The tree is very busy right now. Please try again in a minute.'],
  invalid_input: [422, 'Something about that letter wasn’t quite right.'],
  not_configured: [503, 'The tree is not set up yet.'],
};

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return req.headers.get('cf-connecting-ip') ?? forwarded ?? req.headers.get('x-real-ip') ?? 'unknown';
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyTurnstile(token: unknown, ip: string, secret: string): Promise<boolean> {
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip !== 'unknown') form.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, cors);
  if (!isOriginAllowed(origin)) return json({ error: 'This site is not allowed to hang ornaments here.', code: 'origin_not_allowed' }, 403, cors);

  // Supabase provides these to every deployed function; nothing to configure.
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = findServiceKey((name) => Deno.env.get(name));
  if (!url || !serviceKey) {
    console.error('submit-ornament has no SUPABASE_URL or secret key in its environment');
    return json({ error: KNOWN_ERRORS.not_configured[1], code: 'not_configured' }, 503, cors);
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: 'That letter is too large.' }, 413, cors);

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'Malformed request.' }, 400, cors);
  }

  // Honeypot: a visually hidden field real visitors never fill in.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return json({ error: 'Could not hang this ornament.' }, 400, cors);
  }

  // Humans take a moment to write a letter.
  const composeMs = Number(body.composeMs);
  if (!Number.isFinite(composeMs) || composeMs < LIMITS.minComposeMs) {
    return json({ error: 'That was very quick! Take a moment with your letter.', code: 'too_quick' }, 400, cors);
  }

  const ip = clientIp(req);

  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (turnstileSecret && !(await verifyTurnstile(body.turnstileToken, ip, turnstileSecret))) {
    return json({ error: 'Please complete the little “are you human” check.' }, 400, cors);
  }

  const result = validateSubmission(body);
  if (!result.ok) return json({ error: result.error, field: result.field }, 422, cors);

  // Any private value works as the salt. RATE_LIMIT_SALT is optional: without
  // it, the project's own secret key (which never leaves the server) is used.
  const salt = Deno.env.get('RATE_LIMIT_SALT') || serviceKey;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const v = result.value;
  const { data, error } = await admin
    .rpc('create_ornament', {
      p_kind: v.kind,
      p_color: v.color,
      p_finish: v.finish,
      p_slots: v.slots,
      p_message: v.message,
      p_sender_name: v.senderName,
      p_display_name: v.displayName,
      p_signature: v.signature,
      p_ip_hash: await sha256Hex(`${salt}:${ip}`),
      p_client_summary: summarizeUserAgent(req.headers.get('user-agent')),
    })
    .single();

  if (error) {
    const key = Object.keys(KNOWN_ERRORS).find((k) => error.message?.includes(k));
    if (key) {
      const [status, message] = KNOWN_ERRORS[key];
      return json({ error: message, code: key }, status, cors);
    }
    console.error('create_ornament failed', error);
    return json({ error: 'The ornament slipped. Please try again.' }, 500, cors);
  }

  const row = data as Record<string, unknown>;
  return json(
    {
      ornament: {
        id: row.id,
        season_id: row.season_id,
        slot: row.slot,
        kind: row.kind,
        color: row.color,
        finish: row.finish,
        display_name: row.display_name,
        created_at: row.created_at,
        pos_x: row.pos_x,
        pos_y: row.pos_y,
        pos_z: row.pos_z,
      },
    },
    201,
    cors,
  );
});
