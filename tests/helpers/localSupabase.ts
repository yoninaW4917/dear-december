/**
 * A small local stand-in for a Supabase project, for tests only.
 *
 * Real: Postgres (PGlite) running this repository's migrations under the anon,
 * authenticated and service_role roles, with row level security; the actual
 * submit-ornament edge function; the official supabase-js client on the other
 * end. Imitated, as closely as these tests need: the HTTP surface of PostgREST,
 * Auth and Realtime. It does not replace checking a hosted project
 * (`npm run check:live`).
 */
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { createTestDb, type Role, type TestDb } from './supabaseStub';

export const PUBLISHABLE_KEY = 'sb_publishable_local_test';
export const SECRET_KEY = 'sb_secret_local_test';
const JWT_SECRET = 'local-test-only';

interface Identity {
  role: Role;
  userId?: string;
}
interface User {
  id: string;
  email: string;
  password: string;
}
interface Change {
  table: string;
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  id: string;
  record: Record<string, unknown> | null;
}
interface Subscription {
  socket: WebSocket;
  topic: string;
  joinRef: string;
  identity: Identity;
  bindings: { id: number; event: string; schema: string; table: string }[];
}

export interface LocalSupabase {
  url: string;
  t: TestDb;
  addUser(email: string, password: string, owner?: boolean): Promise<User>;
  /** Sign-in links "sent" by email, newest last. */
  mailbox: { email: string; link: string }[];
  /** Run SQL as the database owner and announce the resulting changes. */
  sql(query: string, params?: unknown[]): Promise<void>;
  /** Drop every realtime connection, like a phone losing signal. */
  dropConnections(): void;
  /** Pretend the project is paused: every request fails. */
  setDown(down: boolean): void;
  /** Every response body sent to a browser, to search for leaks. */
  traffic: string[];
  close(): Promise<void>;
}

const b64 = (value: string | Buffer) => Buffer.from(value).toString('base64url');
function signJwt(claims: Record<string, unknown>) {
  const head = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify(claims))}`;
  return `${head}.${createHmac('sha256', JWT_SECRET).update(head).digest('base64url')}`;
}
function readJwt(token: string): Record<string, unknown> | null {
  const [head, body, signature] = token.split('.');
  if (!signature || createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url') !== signature) return null;
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString()) as { exp: number };
  return claims.exp * 1000 > Date.now() ? claims : null;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, x-supabase-api-version, x-retry-count',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

export interface LocalSupabaseOptions {
  port?: number;
  autoExpose?: boolean;
  /** The edge function: a request handler, or the address of one running in Deno. */
  edgeFunction: ((req: Request) => Promise<Response>) | string;
}

export async function startLocalSupabase({ port = 0, autoExpose = false, edgeFunction }: LocalSupabaseOptions): Promise<LocalSupabase> {
  const t = await createTestDb({ autoExpose });

  // Stand-in for the replication stream Realtime reads: record changes to the
  // published tables, and only those.
  await t.db.exec(`
    create schema harness;
    create table harness.changes (n bigserial primary key, tbl text, type text, id text, record jsonb);
    create function harness.record() returns trigger language plpgsql security definer set search_path = '' as $$
    begin
      insert into harness.changes (tbl, type, id, record)
        values (tg_table_name, tg_op, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
                case when tg_op = 'DELETE' then null else to_jsonb(new) end);
      return null;
    end $$;
    do $$ declare r record; begin
      for r in select tablename from pg_publication_tables where pubname = 'supabase_realtime' loop
        execute format('create trigger harness_record after insert or update or delete on public.%I for each row execute function harness.record()', r.tablename);
      end loop;
    end $$;
  `);

  const users = new Map<string, User>();
  const refreshTokens = new Map<string, User>();
  const codes = new Map<string, { user: User; challenge: string }>();
  const subscriptions = new Set<Subscription>();
  const mailbox: LocalSupabase['mailbox'] = [];
  const traffic: string[] = [];
  let down = false;

  // ── Realtime ──────────────────────────────────────────────────────────────
  async function announce() {
    const changes = await t.admin<Change & { tbl: string; n: number }>(`with d as (delete from harness.changes returning *) select * from d order by n`);
    for (const c of changes) {
      const columns = await t.admin<{ name: string; type: string }>(
        `select a.attname as name, format_type(a.atttypid, null) as type from pg_attribute a
          where a.attrelid = ('public.' || $1)::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`,
        [c.tbl],
      );
      for (const sub of subscriptions) {
        const ids = sub.bindings.filter((b) => b.table === c.tbl && (b.event === '*' || b.event === c.type)).map((b) => b.id);
        if (!ids.length) continue;
        // Like Supabase's own check: the subscriber's role needs SELECT, and
        // must be able to see the row. Deletes carry the primary key only.
        const [{ allowed }] = await t.admin<{ allowed: boolean }>(`select has_table_privilege($1, 'public.' || $2, 'SELECT') as allowed`, [
          sub.identity.role,
          c.tbl,
        ]);
        if (!allowed) continue;
        if (c.type !== 'DELETE') {
          const visible = await t.as(sub.identity.role, `select 1 from public.${c.tbl} where id::text = $1`, [c.id], sub.identity.userId);
          if (!visible.length) continue;
        }
        send(sub.socket, [
          sub.joinRef,
          null,
          sub.topic,
          'postgres_changes',
          {
            ids,
            data: {
              schema: 'public',
              table: c.tbl,
              type: c.type,
              commit_timestamp: new Date().toISOString(),
              columns: c.type === 'DELETE' ? columns.filter((x) => x.name === 'id') : columns,
              record: c.record ?? {},
              old_record: c.type === 'INSERT' ? undefined : { id: c.id },
              errors: null,
            },
          },
        ]);
      }
    }
  }
  function send(socket: WebSocket, message: unknown[]) {
    const text = JSON.stringify(message);
    traffic.push(text);
    if (socket.readyState === socket.OPEN) socket.send(text);
  }
  function identify(token: string | undefined): Identity | null {
    if (!token || token === PUBLISHABLE_KEY) return { role: 'anon' };
    if (token === SECRET_KEY) return { role: 'service_role' };
    const claims = readJwt(token);
    return claims ? { role: 'authenticated', userId: String(claims.sub) } : null;
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  const publicUser = (u: User) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() });
  function session(user: User) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const refresh_token = randomUUID();
    refreshTokens.set(refresh_token, user);
    return {
      access_token: signJwt({ sub: user.id, role: 'authenticated', aud: 'authenticated', email: user.email, exp }),
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      refresh_token,
      user: publicUser(user),
    };
  }
  type Reply = [status: number, body: unknown];
  function auth(path: string, query: URLSearchParams, body: Record<string, string & Record<string, unknown>>, token: string): Reply {
    const invalid = (code: string, msg: string): Reply => [400, { code: 400, error_code: code, msg }];
    if (path === 'settings') return [200, { disable_signup: true, external: { email: true } }];
    if (path === 'token') {
      const grant = query.get('grant_type');
      if (grant === 'password') {
        const user = users.get(String(body.email).toLowerCase());
        return user && user.password === body.password ? [200, session(user)] : invalid('invalid_credentials', 'Invalid login credentials');
      }
      if (grant === 'refresh_token') {
        const user = refreshTokens.get(body.refresh_token);
        refreshTokens.delete(body.refresh_token);
        return user ? [200, session(user)] : invalid('refresh_token_not_found', 'Invalid Refresh Token');
      }
      if (grant === 'pkce') {
        const entry = codes.get(body.auth_code);
        codes.delete(body.auth_code);
        const proof = createHash('sha256').update(String(body.code_verifier)).digest('base64url');
        return entry && entry.challenge === proof ? [200, session(entry.user)] : invalid('bad_code_verifier', 'code challenge does not match');
      }
    }
    if (path === 'otp') {
      const user = users.get(String(body.email).toLowerCase());
      if (!user) return [422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }];
      const code = randomUUID();
      codes.set(code, { user, challenge: body.code_challenge });
      const link = new URL(query.get('redirect_to') ?? '');
      link.searchParams.set('code', code);
      mailbox.push({ email: user.email, link: link.href });
      return [200, {}];
    }
    if (path === 'logout') return [204, null];
    if (path === 'signup') return [422, { code: 422, error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' }];
    if (path === 'user') {
      const claims = readJwt(token);
      const user = [...users.values()].find((u) => u.id === claims?.sub);
      return user ? [200, publicUser(user)] : [401, { code: 401, msg: 'invalid JWT' }];
    }
    return [404, { msg: 'not found' }];
  }

  // ── Data API ──────────────────────────────────────────────────────────────
  const IDENT = /^[a-z_]+$/;
  async function rest(method: string, path: string, query: URLSearchParams, body: Record<string, unknown>, who: Identity): Promise<Reply> {
    try {
      const [, fn] = path.match(/^rpc\/([a-z_]+)$/) ?? [];
      if (fn) {
        const [proc] = await t.admin<{ names: string[]; types: string[]; scalar: boolean }>(
          `select coalesce(p.proargnames, '{}') as names,
                  array(select format_type(x, null) from unnest(p.proargtypes) with ordinality u(x, o) order by o) as types,
                  (select typtype <> 'c' from pg_type where oid = p.prorettype) as scalar
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1 and p.prorettype <> 'trigger'::regtype`,
          [fn],
        );
        const given = Object.keys(body);
        if (!proc || given.some((k) => !proc.names.includes(k))) {
          return [404, { code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` }];
        }
        const args = given.map((k, i) => `${k} => $${i + 1}::${proc.types[proc.names.indexOf(k)]}`);
        const values = given.map((k) => (body[k] !== null && typeof body[k] === 'object' && !Array.isArray(body[k]) ? JSON.stringify(body[k]) : body[k]));
        const rows = await t.as<{ r: unknown }>(who.role, `select to_jsonb(r) as r from public.${fn}(${args.join(', ')}) r`, values, who.userId);
        return [200, rows[0]?.r ?? null];
      }
      if (!IDENT.test(path)) return [404, { code: 'PGRST205', message: 'not found' }];
      const embedded = [...(query.get('select') ?? '').matchAll(/([a-z_]+)(?:![a-z_]+)?\(/g)].map((m) => m[1]).filter((n) => IDENT.test(n));
      if (method === 'GET') {
        const extra = embedded.map((e) => `, (select jsonb_agg(to_jsonb(e)) from public.${e} e) as ${e}`).join('');
        return [200, await t.as(who.role, `select t.*${extra} from public.${path} t`, [], who.userId)];
      }
      if (method === 'POST') {
        return [201, await t.as(who.role, `insert into public.${path} select * from jsonb_populate_record(null::public.${path}, $1::jsonb) returning *`, [JSON.stringify(body)], who.userId)];
      }
      if (method === 'PATCH') {
        const [column, value] = Object.entries(body)[0];
        return [200, await t.as(who.role, `update public.${path} set ${column} = $1 returning *`, [value], who.userId)];
      }
      return [200, await t.as(who.role, `delete from public.${path} returning *`, [], who.userId)];
    } catch (error) {
      const e = error as { code?: string; message: string; hint?: string };
      const status = e.code === '42501' ? (who.role === 'anon' ? 401 : 403) : e.code === '42P01' ? 404 : 400;
      return [status, { code: e.code ?? 'XX000', message: e.message, hint: e.hint ?? null, details: null }];
    } finally {
      await announce();
    }
  }

  // ── HTTP ──────────────────────────────────────────────────────────────────
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://local');
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);

    if (url.pathname === '/functions/v1/submit-ornament') {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && !['host', 'connection', 'content-length'].includes(k)) headers.set(k, v);
      const init = { method: req.method, headers, body: req.method === 'POST' ? new Uint8Array(raw) : undefined };
      const reply = typeof edgeFunction === 'string' ? await fetch(edgeFunction, init) : await edgeFunction(new Request('http://local/submit-ornament', init));
      const text = await reply.text();
      traffic.push(text);
      const out = Object.fromEntries([...reply.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding'].includes(k)));
      res.writeHead(reply.status, out).end(text);
      return;
    }
    if (req.method === 'OPTIONS') return void res.writeHead(200, CORS).end();
    const reply = ([status, body]: Reply) => {
      const text = body === null ? '' : JSON.stringify(body);
      if (apikey !== SECRET_KEY) traffic.push(text);
      res.writeHead(status, { ...CORS, 'Content-Type': 'application/json' }).end(text);
    };

    const apikey = String(req.headers.apikey ?? url.searchParams.get('apikey') ?? '');
    if (down) return reply([503, { message: 'project paused' }]);
    if (apikey !== PUBLISHABLE_KEY && apikey !== SECRET_KEY) return reply([401, { message: 'Invalid API key' }]);
    const bearer = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
    const body = raw.length ? JSON.parse(raw.toString()) : {};
    const [, service, rest_] = url.pathname.match(/^\/(auth|rest)\/v1\/(.*)$/) ?? [];
    if (service === 'auth') return reply(auth(rest_, url.searchParams, body, bearer));
    const who = apikey === SECRET_KEY ? { role: 'service_role' as const } : identify(bearer);
    if (!who) return reply([401, { code: 'PGRST301', message: 'JWT expired' }]);
    if (service === 'rest') return reply(await rest(req.method ?? 'GET', rest_, url.searchParams, body, who));
    reply([404, { message: 'not found' }]);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      console.error('local supabase:', error);
      res.writeHead(500, CORS).end('{"message":"local harness error"}');
    });
  });
  const wss = new WebSocketServer({ server, path: '/realtime/v1/websocket' });
  wss.on('connection', (socket, req) => {
    if (down || !req.url?.includes(PUBLISHABLE_KEY)) return socket.close();
    socket.on('close', () => subscriptions.forEach((s) => s.socket === socket && subscriptions.delete(s)));
    socket.on('message', (data) => {
      const [joinRef, ref, topic, event, payload] = JSON.parse(String(data));
      const ok = (response: unknown = {}) => send(socket, [joinRef, ref, topic, 'phx_reply', { status: 'ok', response }]);
      if (event === 'phx_join') {
        const bindings = (payload.config.postgres_changes as Subscription['bindings']).map((b, i) => ({ ...b, id: subscriptions.size * 100 + i + 1 }));
        const identity = identify(payload.access_token);
        if (!identity) return send(socket, [joinRef, ref, topic, 'phx_reply', { status: 'error', response: { reason: 'InvalidJWT' } }]);
        subscriptions.add({ socket, topic, joinRef, identity, bindings });
        ok({ postgres_changes: bindings });
      } else if (event === 'phx_leave') {
        subscriptions.forEach((s) => s.socket === socket && s.topic === topic && subscriptions.delete(s));
        ok();
        send(socket, [joinRef, ref, topic, 'phx_close', {}]);
      } else if (event === 'access_token') {
        const identity = identify(payload.access_token);
        subscriptions.forEach((s) => s.socket === socket && s.topic === topic && identity && (s.identity = identity));
      } else if (event === 'heartbeat') ok();
    });
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    t,
    mailbox,
    traffic,
    async addUser(email, password, owner = false) {
      const user = { id: randomUUID(), email: email.toLowerCase(), password };
      users.set(user.email, user);
      await t.admin(`insert into auth.users (id, email) values ($1, $2)`, [user.id, user.email]);
      if (owner) await t.admin(`insert into public.owners (user_id) values ($1)`, [user.id]);
      return user;
    },
    async sql(query, params) {
      await t.admin(query, params);
      await announce();
    },
    dropConnections: () => wss.clients.forEach((c) => c.terminate()),
    setDown(value) {
      down = value;
      if (value) wss.clients.forEach((c) => c.terminate());
    },
    async close() {
      wss.clients.forEach((c) => c.terminate());
      wss.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await t.db.close();
    },
  };
}
