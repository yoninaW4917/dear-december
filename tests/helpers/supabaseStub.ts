/**
 * Boots an in-process Postgres (PGlite) that mimics the parts of Supabase the
 * migrations rely on: the anon / authenticated / service_role roles, the
 * `auth` schema with `auth.uid()` and the realtime publication. Then applies
 * the real migration files.
 *
 * By default nothing is granted automatically, like a Supabase project with
 * "Automatically expose new tables" switched off. Pass `autoExpose: true` for
 * the older behaviour, where every new table is granted to anon/authenticated.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const BOOTSTRAP = /* sql */ `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key, email text unique);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(
      coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      ),
      ''
    )::uuid
  $$;

  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

const AUTO_EXPOSE = /* sql */ `
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

const NO_AUTO_EXPOSE = /* sql */ `
  alter default privileges revoke execute on functions from public;
`;

export type Role = 'anon' | 'authenticated' | 'service_role';

export interface TestDb {
  db: PGlite;
  /** Run SQL as a Supabase role, optionally as a signed-in user. */
  as<T = Record<string, unknown>>(role: Role, sql: string, params?: unknown[], userId?: string): Promise<T[]>;
  admin<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface TestDbOptions {
  autoExpose?: boolean;
  /** Apply the copy-paste supabase/setup.sql instead of the individual migrations. */
  fromSetupScript?: boolean;
}

export async function createTestDb({ autoExpose = false, fromSetupScript = false }: TestDbOptions = {}): Promise<TestDb> {
  const db = new PGlite();
  await db.exec(BOOTSTRAP);
  await db.exec(autoExpose ? AUTO_EXPOSE : NO_AUTO_EXPOSE);

  if (fromSetupScript) {
    await db.exec(readFileSync(join(process.cwd(), 'supabase', 'setup.sql'), 'utf8'));
  } else {
    const dir = join(process.cwd(), 'supabase', 'migrations');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(join(dir, file), 'utf8'));
    }
  }

  async function as<T>(role: Role, sql: string, params: unknown[] = [], userId?: string): Promise<T[]> {
    return db.transaction(async (tx) => {
      const claims = userId ? JSON.stringify({ sub: userId, role }) : JSON.stringify({ role });
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
      await tx.exec(`set local role ${role}`);
      const result = await tx.query<T>(sql, params);
      return result.rows;
    });
  }

  async function admin<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await db.query<T>(sql, params);
    return result.rows;
  }

  return { db, as, admin };
}
