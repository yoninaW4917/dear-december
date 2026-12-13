-- ════════════════════════════════════════════════════════════════════════════
-- Dear December — complete database setup
--
-- GENERATED from supabase/migrations by `npm run db:bundle`. Don't edit by hand.
--
-- Run this ONCE: Supabase dashboard → SQL Editor → New query → paste everything
-- → Run. It either finishes completely or changes nothing at all.
-- ════════════════════════════════════════════════════════════════════════════
begin;

do $guard$
begin
  if to_regclass('public.tree_settings') is not null then
    raise exception 'Dear December is already installed in this project, so nothing was changed.';
  end if;
end
$guard$;

-- ▸▸▸ 20261212000000_dear_december.sql

-- ════════════════════════════════════════════════════════════════════════════
-- Dear December — schema, row level security and server-side functions
--
-- Security model
--   • Public visitors (anon) can only SELECT permitted ornament metadata for the
--     current season, the current season's dates and the tree's settings.
--   • Private letters live in `messages`, which has RLS enabled and NO policies
--     and no table privileges for anon/authenticated. The only ways to read them
--     are the owner_* functions below, which check ownership AND the unlock time
--     inside Postgres.
--   • Visitors never write tables directly. Submissions go through the
--     `submit-ornament` edge function (validation, bot checks, IP hashing),
--     which calls `create_ornament` with the service role. That function inserts
--     the ornament, its letter and its metadata in one transaction.
--   • The owner is whoever is listed in `owners` (a Supabase Auth user id).
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Owners ─────────────────────────────────────────────────────────────────
create table public.owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.owners enable row level security;
revoke all on table public.owners from anon, authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.owners o where o.user_id = (select auth.uid()));
$$;
-- RLS policies call is_owner() as the querying role, so anon needs EXECUTE too
-- (it simply returns false for visitors).
revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated, service_role;

create or replace function public.assert_owner()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501', hint = 'Only the tree owner can do this.';
  end if;
end;
$$;
revoke all on function public.assert_owner() from public, anon, authenticated;

-- ─── Seasons ────────────────────────────────────────────────────────────────
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  year integer not null unique check (year between 2000 and 2200),
  title text not null default 'Christmas' check (char_length(title) between 1 and 60),
  unlock_at timestamptz not null,
  timezone text not null default 'America/Toronto' check (char_length(timezone) between 1 and 64),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.seasons enable row level security;

-- ─── Tree settings (single row) ─────────────────────────────────────────────
create or replace function public.valid_appearance(a jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(a) = 'object'
    and (select count(*) from jsonb_object_keys(a)) = 5
    and (a ->> 'lights') in ('warm', 'champagne', 'vintage')
    and (a ->> 'topper') in ('star', 'north-star', 'finial')
    and jsonb_typeof(a -> 'garland') = 'boolean'
    and (a ->> 'snow') in ('still', 'gentle', 'flurry')
    and (a ->> 'scene') in ('night', 'day'),
    false
  );
$$;

create table public.tree_settings (
  id smallint primary key default 1 check (id = 1),
  owner_name text not null default 'Yonina' check (char_length(owner_name) between 1 and 40),
  submissions_open boolean not null default true,
  current_season_id uuid not null references public.seasons (id),
  appearance jsonb not null default '{"lights":"warm","topper":"star","garland":true,"snow":"gentle","scene":"night"}'::jsonb
    check (public.valid_appearance(appearance)),
  updated_at timestamptz not null default now()
);
alter table public.tree_settings enable row level security;

create or replace function public.current_season_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ts.current_season_id from public.tree_settings ts where ts.id = 1;
$$;
grant execute on function public.current_season_id() to anon, authenticated, service_role;

-- ─── Ornaments (public metadata) ────────────────────────────────────────────
create table public.ornaments (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  slot smallint not null check (slot >= 0 and slot < 207),
  kind text not null check (kind ~ '^[a-z][a-z-]{1,31}$'),
  color text not null check (color ~ '^[a-z]{2,16}$'),
  finish text not null check (finish ~ '^[a-z]{2,16}$'),
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (season_id, slot)
);
create index ornaments_season_created_idx on public.ornaments (season_id, created_at);
alter table public.ornaments enable row level security;

-- ─── Messages (private letters) ─────────────────────────────────────────────
create table public.messages (
  ornament_id uuid primary key references public.ornaments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  sender_name text check (sender_name is null or char_length(sender_name) between 1 and 40),
  signature text not null check (signature in ('signed', 'secret', 'anonymous')),
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
-- No policies on purpose, and no privileges: unreadable except through owner_* functions.
revoke all on table public.messages from anon, authenticated;

-- ─── Submission metadata (private, for moderation and rate limiting) ────────
create table public.submission_meta (
  ornament_id uuid primary key references public.ornaments (id) on delete cascade,
  ip_hash text not null check (char_length(ip_hash) = 64),
  client_summary text check (client_summary is null or char_length(client_summary) <= 80),
  created_at timestamptz not null default now()
);
create index submission_meta_ip_created_idx on public.submission_meta (ip_hash, created_at desc);
create index submission_meta_created_idx on public.submission_meta (created_at desc);
alter table public.submission_meta enable row level security;
revoke all on table public.submission_meta from anon, authenticated;

-- ─── Row level security policies ────────────────────────────────────────────
-- Visitors never insert, update or delete directly.
revoke insert, update, delete, truncate on table public.seasons, public.tree_settings, public.ornaments from anon, authenticated;

create policy "Anyone can read the tree settings"
  on public.tree_settings for select
  to anon, authenticated
  using (true);

create policy "Anyone can read the current season; the owner can read all"
  on public.seasons for select
  to anon, authenticated
  using (id = public.current_season_id() or public.is_owner());

create policy "Anyone can see ornaments on the current tree; the owner can see the archive"
  on public.ornaments for select
  to anon, authenticated
  using (season_id = public.current_season_id() or public.is_owner());

-- ─── Public read: everything the tree needs in one round trip ───────────────
create or replace function public.get_tree()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'settings', (
      select jsonb_build_object(
        'owner_name', ts.owner_name,
        'submissions_open', ts.submissions_open,
        'appearance', ts.appearance,
        'current_season_id', ts.current_season_id
      )
      from public.tree_settings ts where ts.id = 1
    ),
    'season', (
      select jsonb_build_object('id', s.id, 'year', s.year, 'title', s.title, 'unlock_at', s.unlock_at, 'timezone', s.timezone)
      from public.seasons s where s.id = public.current_season_id()
    ),
    'ornaments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'season_id', o.season_id, 'slot', o.slot, 'kind', o.kind, 'color', o.color,
        'finish', o.finish, 'display_name', o.display_name, 'created_at', o.created_at
      ) order by o.created_at)
      from public.ornaments o where o.season_id = public.current_season_id()
    ), '[]'::jsonb),
    'server_time', now()
  );
$$;
grant execute on function public.get_tree() to anon, authenticated;

-- ─── Atomic submission (service role only, called by the edge function) ─────
create or replace function public.create_ornament(
  p_kind text,
  p_color text,
  p_finish text,
  p_slots integer[],
  p_message text,
  p_sender_name text,
  p_display_name text,
  p_signature text,
  p_ip_hash text,
  p_client_summary text default null
)
returns public.ornaments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_settings public.tree_settings;
  v_season public.seasons;
  v_slot integer;
  v_count integer;
  v_row public.ornaments;
begin
  -- Serialise submissions: slot choice and rate limits are then race-free.
  perform pg_advisory_xact_lock(hashtext('dear-december:create_ornament'));

  select * into v_settings from public.tree_settings where id = 1;
  if not found then
    raise exception 'not_configured';
  end if;
  if not v_settings.submissions_open then
    raise exception 'submissions_closed';
  end if;

  select * into v_season from public.seasons where id = v_settings.current_season_id;
  if v_season.archived_at is not null then
    raise exception 'submissions_closed';
  end if;
  if now() >= v_season.unlock_at then
    raise exception 'season_unlocked';
  end if;

  -- Defence in depth (the edge function has already validated all of this).
  if p_signature is null or p_signature not in ('signed', 'secret', 'anonymous') then
    raise exception 'invalid_input';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 1 or char_length(p_message) > 1000 then
    raise exception 'invalid_input';
  end if;
  if p_signature = 'anonymous' and (p_sender_name is not null or p_display_name is not null) then
    raise exception 'invalid_input';
  end if;
  if p_signature <> 'anonymous' and (p_sender_name is null or char_length(btrim(p_sender_name)) < 1) then
    raise exception 'invalid_input';
  end if;
  if p_signature = 'signed' and p_display_name is distinct from p_sender_name then
    raise exception 'invalid_input';
  end if;
  if p_signature = 'secret' and p_display_name is not null then
    raise exception 'invalid_input';
  end if;
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_input';
  end if;
  if p_slots is null or cardinality(p_slots) < 1 or cardinality(p_slots) > 8 then
    raise exception 'invalid_input';
  end if;

  -- Rate limits: per visitor (hashed IP) and a global flood guard.
  select count(*) into v_count from public.submission_meta m
    where m.ip_hash = p_ip_hash and m.created_at > now() - interval '10 minutes';
  if v_count >= 3 then
    raise exception 'rate_limited';
  end if;
  select count(*) into v_count from public.submission_meta m
    where m.ip_hash = p_ip_hash and m.created_at > now() - interval '1 day';
  if v_count >= 12 then
    raise exception 'rate_limited';
  end if;
  select count(*) into v_count from public.submission_meta m
    where m.created_at > now() - interval '1 minute';
  if v_count >= 40 then
    raise exception 'busy';
  end if;

  select count(*) into v_count from public.ornaments o where o.season_id = v_season.id;
  if v_count >= 207 then
    raise exception 'tree_full';
  end if;

  -- First free slot among the visitor's preferences (nearest first).
  select t.s into v_slot
    from unnest(p_slots) with ordinality as t(s, ord)
    where t.s >= 0 and t.s < 207
      and not exists (select 1 from public.ornaments o where o.season_id = v_season.id and o.slot = t.s)
    order by t.ord
    limit 1;
  if v_slot is null then
    raise exception 'slot_taken';
  end if;

  insert into public.ornaments (season_id, slot, kind, color, finish, display_name)
    values (v_season.id, v_slot, p_kind, p_color, p_finish, p_display_name)
    returning * into v_row;

  insert into public.messages (ornament_id, body, sender_name, signature)
    values (v_row.id, p_message, p_sender_name, p_signature);

  insert into public.submission_meta (ornament_id, ip_hash, client_summary)
    values (v_row.id, p_ip_hash, left(p_client_summary, 80));

  return v_row;
end;
$$;
revoke all on function public.create_ornament(text, text, text, integer[], text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_ornament(text, text, text, integer[], text, text, text, text, text, text) to service_role;

-- ─── Owner functions (authenticated + owner check + unlock check) ───────────
create or replace function public.owner_whoami()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('user_id', auth.uid(), 'is_owner', public.is_owner());
$$;

create or replace function public.owner_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.tree_settings;
  v_season public.seasons;
begin
  perform public.assert_owner();
  select * into v_settings from public.tree_settings where id = 1;
  select * into v_season from public.seasons where id = v_settings.current_season_id;
  return jsonb_build_object(
    'settings', jsonb_build_object(
      'owner_name', v_settings.owner_name,
      'submissions_open', v_settings.submissions_open,
      'appearance', v_settings.appearance,
      'current_season_id', v_settings.current_season_id,
      'updated_at', v_settings.updated_at
    ),
    'season', to_jsonb(v_season),
    'unlocked', now() >= v_season.unlock_at,
    'server_time', now(),
    'total', (select count(*) from public.ornaments o where o.season_id = v_season.id),
    'last_24h', (select count(*) from public.ornaments o where o.season_id = v_season.id and o.created_at > now() - interval '1 day'),
    'signed', (select count(*) from public.messages m join public.ornaments o on o.id = m.ornament_id
               where o.season_id = v_season.id and m.signature = 'signed'),
    'anonymous', (select count(*) from public.messages m join public.ornaments o on o.id = m.ornament_id
                  where o.season_id = v_season.id and m.signature = 'anonymous')
  );
end;
$$;

-- Ornaments with moderation metadata. Letter text and secret names are only
-- included once the season has unlocked.
create or replace function public.owner_list_ornaments(p_season_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
  v_unlocked boolean;
begin
  perform public.assert_owner();
  select * into v_season from public.seasons
    where id = coalesce(p_season_id, public.current_season_id());
  if not found then
    raise exception 'season_not_found';
  end if;
  v_unlocked := now() >= v_season.unlock_at;

  return jsonb_build_object(
    'season', to_jsonb(v_season),
    'unlocked', v_unlocked,
    'ornaments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'season_id', o.season_id,
        'slot', o.slot,
        'kind', o.kind,
        'color', o.color,
        'finish', o.finish,
        'display_name', o.display_name,
        'created_at', o.created_at,
        'signature', m.signature,
        'sender_name', case when v_unlocked or m.signature = 'signed' then m.sender_name end,
        'message_length', char_length(m.body),
        'message', case when v_unlocked then m.body end,
        'client_summary', sm.client_summary
      ) order by o.created_at desc)
      from public.ornaments o
      join public.messages m on m.ornament_id = o.id
      left join public.submission_meta sm on sm.ornament_id = o.id
      where o.season_id = v_season.id
    ), '[]'::jsonb)
  );
end;
$$;

-- The letters themselves. Refuses (server-side) before the unlock time.
create or replace function public.owner_read_letters(p_season_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_season public.seasons;
begin
  perform public.assert_owner();
  select * into v_season from public.seasons
    where id = coalesce(p_season_id, public.current_season_id());
  if not found then
    raise exception 'season_not_found';
  end if;
  if now() < v_season.unlock_at then
    raise exception 'letters_sealed' using hint = 'Letters open at the season''s unlock time.';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'ornament_id', o.id,
      'slot', o.slot,
      'kind', o.kind,
      'color', o.color,
      'finish', o.finish,
      'created_at', o.created_at,
      'sender_name', m.sender_name,
      'signature', m.signature,
      'body', m.body
    ) order by o.created_at)
    from public.ornaments o
    join public.messages m on m.ornament_id = o.id
    where o.season_id = v_season.id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.owner_remove_ornament(p_ornament_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_owner();
  delete from public.ornaments where id = p_ornament_id;
  return found;
end;
$$;

create or replace function public.owner_update_settings(
  p_owner_name text default null,
  p_submissions_open boolean default null,
  p_appearance jsonb default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.tree_settings;
begin
  perform public.assert_owner();
  if p_appearance is not null and not public.valid_appearance(p_appearance) then
    raise exception 'invalid_appearance';
  end if;
  update public.tree_settings set
    owner_name = coalesce(nullif(btrim(p_owner_name), ''), owner_name),
    submissions_open = coalesce(p_submissions_open, submissions_open),
    appearance = coalesce(p_appearance, appearance),
    updated_at = now()
  where id = 1
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;

-- Set the unlock moment as a wall-clock time in an IANA time zone.
create or replace function public.owner_set_unlock(
  p_local_time timestamp,
  p_timezone text,
  p_season_id uuid default null,
  p_title text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.seasons;
begin
  perform public.assert_owner();
  if p_local_time is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone';
  end if;
  update public.seasons set
    unlock_at = p_local_time at time zone p_timezone,
    timezone = p_timezone,
    title = coalesce(nullif(btrim(p_title), ''), title)
  where id = coalesce(p_season_id, public.current_season_id())
  returning * into v_row;
  if not found then
    raise exception 'season_not_found';
  end if;
  return to_jsonb(v_row);
end;
$$;

-- Archive the current season and start a fresh, empty tree.
create or replace function public.owner_start_season(
  p_year integer,
  p_local_unlock timestamp,
  p_timezone text,
  p_title text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_new public.seasons;
begin
  perform public.assert_owner();
  if p_local_unlock is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone';
  end if;
  if exists (select 1 from public.seasons where year = p_year) then
    raise exception 'season_exists';
  end if;

  update public.seasons set archived_at = now()
    where id = public.current_season_id() and archived_at is null;

  insert into public.seasons (year, title, unlock_at, timezone)
    values (p_year, coalesce(nullif(btrim(p_title), ''), 'Christmas ' || p_year), p_local_unlock at time zone p_timezone, p_timezone)
    returning * into v_new;

  update public.tree_settings set current_season_id = v_new.id, updated_at = now() where id = 1;
  return to_jsonb(v_new);
end;
$$;

create or replace function public.owner_list_seasons()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_owner();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'year', s.year, 'title', s.title, 'unlock_at', s.unlock_at, 'timezone', s.timezone,
      'archived_at', s.archived_at, 'created_at', s.created_at,
      'is_current', s.id = public.current_season_id(),
      'unlocked', now() >= s.unlock_at,
      'ornament_count', (select count(*) from public.ornaments o where o.season_id = s.id)
    ) order by s.year desc)
    from public.seasons s
  ), '[]'::jsonb);
end;
$$;

-- Owner functions are callable by signed-in users only; each re-checks ownership.
revoke all on function public.owner_whoami() from public, anon;
revoke all on function public.owner_overview() from public, anon;
revoke all on function public.owner_list_ornaments(uuid) from public, anon;
revoke all on function public.owner_read_letters(uuid) from public, anon;
revoke all on function public.owner_remove_ornament(uuid) from public, anon;
revoke all on function public.owner_update_settings(text, boolean, jsonb) from public, anon;
revoke all on function public.owner_set_unlock(timestamp, text, uuid, text) from public, anon;
revoke all on function public.owner_start_season(integer, timestamp, text, text) from public, anon;
revoke all on function public.owner_list_seasons() from public, anon;
grant execute on function public.owner_whoami() to authenticated;
grant execute on function public.owner_overview() to authenticated;
grant execute on function public.owner_list_ornaments(uuid) to authenticated;
grant execute on function public.owner_read_letters(uuid) to authenticated;
grant execute on function public.owner_remove_ornament(uuid) to authenticated;
grant execute on function public.owner_update_settings(text, boolean, jsonb) to authenticated;
grant execute on function public.owner_set_unlock(timestamp, text, uuid, text) to authenticated;
grant execute on function public.owner_start_season(integer, timestamp, text, text) to authenticated;
grant execute on function public.owner_list_seasons() to authenticated;

-- ─── Realtime ───────────────────────────────────────────────────────────────
-- Inserts are delivered to visitors per the RLS policies above; deletes carry
-- only the primary key. Letters are never published.
alter publication supabase_realtime add table public.ornaments, public.tree_settings, public.seasons;

-- ─── First season ───────────────────────────────────────────────────────────
-- Midnight on December 25, 2026 in Toronto. Change it later from the dashboard.
insert into public.seasons (year, title, unlock_at, timezone)
  values (2026, 'Christmas 2026', timestamp '2026-12-25 00:00:00' at time zone 'America/Toronto', 'America/Toronto');

insert into public.tree_settings (id, current_season_id)
  select 1, s.id from public.seasons s where s.year = 2026;

-- ▸▸▸ 20261213000000_production_hardening.sql

-- ════════════════════════════════════════════════════════════════════════════
-- Dear December — production hardening
--
--   1. Explicit Data API permissions. New Supabase projects no longer grant
--      anon/authenticated access to new tables automatically, so every privilege
--      the site needs is spelled out here, and everything else is revoked.
--   2. Placement coordinates are stored with each ornament.
--   3. An ornament without its letter is impossible, whatever writes the row.
--   4. Letters can never open before Christmas Day, even from the dashboard.
--   5. Rate limits that suit shared connections, an hourly flood limit, and
--      protection against double submissions.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. Permissions ─────────────────────────────────────────────────────────
grant usage on schema public to anon, authenticated, service_role;

-- Start from nothing…
revoke all on table
  public.owners, public.seasons, public.tree_settings, public.ornaments, public.messages, public.submission_meta
  from public, anon, authenticated, service_role;

-- …then allow reading the public tree. Row level security still decides which
-- rows: the current season only (plus the archive for the owner). These grants
-- are also what lets Realtime deliver changes to visitors.
grant select on table public.tree_settings, public.seasons, public.ornaments to anon, authenticated;

-- Letters (messages), moderation metadata (submission_meta) and owners get no
-- grants at all. Not even the service role can select them through the API.

revoke all on function public.valid_appearance(jsonb) from public, anon, authenticated;
revoke all on function public.current_season_id() from public;
grant execute on function public.current_season_id() to anon, authenticated, service_role;

-- ─── 2. Placement coordinates ───────────────────────────────────────────────
-- Every place an ornament can hang, in the 3D scene's units (y is up, +z faces
-- the visitor). Generated from src/tree/shape.ts; a test keeps the two in step.
create table public.tree_slots (
  id smallint primary key check (id >= 0 and id < 207),
  x double precision not null,
  y double precision not null,
  z double precision not null
);
alter table public.tree_slots enable row level security;
revoke all on table public.tree_slots from public, anon, authenticated, service_role;

insert into public.tree_slots (id, x, y, z) values
  (0, -0.0352, 0.7864, 1.6931), (1, 0.3640, 0.7689, 1.6684), (2, 0.7555, 0.7717, 1.4455), (3, 1.0674, 0.7848, 1.2806),
  (4, 1.3444, 0.7672, 0.9852), (5, 1.5636, 0.7968, 0.6236), (6, 1.6404, 0.7682, 0.2538), (7, 1.7150, 0.7981, -0.2037),
  (8, 1.5526, 0.7711, -0.5833), (9, 1.4187, 0.7715, -0.9447), (10, 1.1502, 0.7720, -1.2979), (11, 0.8192, 0.7616, -1.4545),
  (12, 0.4032, 0.7897, -1.6164), (13, -0.0080, 0.7871, -1.6945), (14, -0.3865, 0.7612, -1.7039), (15, -0.7572, 0.7987, -1.5374),
  (16, -1.0627, 0.7797, -1.2544), (17, -1.4237, 0.7840, -0.9721), (18, -1.5652, 0.7840, -0.5990), (19, -1.6937, 0.7916, -0.2286),
  (20, -1.7238, 0.7869, 0.1911), (21, -1.5543, 0.7605, 0.5572), (22, -1.4483, 0.7981, 0.9376), (23, -1.1498, 0.7668, 1.2318),
  (24, -0.8229, 0.7715, 1.5307), (25, -0.4140, 0.7606, 1.6947), (26, 0.2888, 1.0594, 1.5623), (27, 0.6791, 1.0508, 1.4781),
  (28, 1.0370, 1.0885, 1.2173), (29, 1.2968, 1.0881, 0.9627), (30, 1.4233, 1.0685, 0.5324), (31, 1.6057, 1.0831, 0.1707),
  (32, 1.5122, 1.0577, -0.2581), (33, 1.4592, 1.0897, -0.6663), (34, 1.2453, 1.0629, -1.0045), (35, 0.9027, 1.0578, -1.3087),
  (36, 0.5270, 1.0520, -1.4964), (37, 0.1748, 1.0751, -1.5740), (38, -0.2394, 1.0591, -1.5397), (39, -0.6254, 1.0860, -1.4218),
  (40, -0.9713, 1.0660, -1.2215), (41, -1.3063, 1.0835, -0.8964), (42, -1.4563, 1.0646, -0.5258), (43, -1.5219, 1.0591, -0.1468),
  (44, -1.5103, 1.0883, 0.2284), (45, -1.3776, 1.0894, 0.6514), (46, -1.2153, 1.0573, 0.9754), (47, -0.8807, 1.0535, 1.2826),
  (48, -0.5809, 1.0736, 1.4707), (49, -0.1174, 1.0645, 1.5732), (50, 0.0467, 1.3750, 1.4598), (51, 0.4477, 1.3662, 1.4195),
  (52, 0.7986, 1.3535, 1.2222), (53, 1.1053, 1.3449, 0.9182), (54, 1.3443, 1.3428, 0.5862), (55, 1.4310, 1.3468, 0.1731),
  (56, 1.4644, 1.3672, -0.2307), (57, 1.3024, 1.3443, -0.6198), (58, 1.0909, 1.3774, -1.0271), (59, 0.7416, 1.3468, -1.2445),
  (60, 0.3851, 1.3796, -1.4127), (61, -0.0227, 1.3785, -1.4574), (62, -0.4512, 1.3608, -1.4248), (63, -0.8666, 1.3477, -1.2472),
  (64, -1.1076, 1.3439, -0.9439), (65, -1.2962, 1.3452, -0.5819), (66, -1.4789, 1.3405, -0.1893), (67, -1.4615, 1.3424, 0.2411),
  (68, -1.2931, 1.3552, 0.5971), (69, -1.0892, 1.3535, 0.9828), (70, -0.7778, 1.3621, 1.2837), (71, -0.3759, 1.3576, 1.3786),
  (72, 0.3217, 1.6624, 1.3262), (73, 0.6761, 1.6596, 1.1972), (74, 0.9880, 1.6583, 0.9512), (75, 1.2684, 1.6350, 0.6115),
  (76, 1.3429, 1.6503, 0.2029), (77, 1.3792, 1.6585, -0.2130), (78, 1.2477, 1.6454, -0.5920), (79, 1.0173, 1.6306, -0.9780),
  (80, 0.6698, 1.6368, -1.1645), (81, 0.2814, 1.6532, -1.3578), (82, -0.1286, 1.6679, -1.3829), (83, -0.4874, 1.6440, -1.2876),
  (84, -0.8374, 1.6440, -1.0902), (85, -1.0999, 1.6637, -0.7569), (86, -1.3195, 1.6572, -0.4301), (87, -1.3617, 1.6393, 0.0168),
  (88, -1.2711, 1.6500, 0.3603), (89, -1.1192, 1.6516, 0.7867), (90, -0.8330, 1.6681, 1.0439), (91, -0.5139, 1.6686, 1.2918),
  (92, -0.0787, 1.6502, 1.3884), (93, 0.2029, 1.9213, 1.2059), (94, 0.5585, 1.9289, 1.0805), (95, 0.9024, 1.9248, 0.8743),
  (96, 1.1196, 1.9533, 0.5493), (97, 1.2095, 1.9436, 0.1348), (98, 1.2182, 1.9437, -0.2567), (99, 1.0318, 1.9527, -0.6717),
  (100, 0.7757, 1.9570, -0.9424), (101, 0.4387, 1.9353, -1.1673), (102, 0.0474, 1.9450, -1.2310), (103, -0.3538, 1.9235, -1.2051),
  (104, -0.7334, 1.9313, -0.9854), (105, -1.0633, 1.9460, -0.6913), (106, -1.2033, 1.9450, -0.3646), (107, -1.2464, 1.9243, 0.0548),
  (108, -1.1380, 1.9481, 0.4975), (109, -0.9664, 1.9518, 0.8137), (110, -0.6074, 1.9493, 1.1175), (111, -0.2126, 1.9264, 1.2068),
  (112, 0.0950, 2.2273, 1.1658), (113, 0.5031, 2.2239, 1.0205), (114, 0.8738, 2.2022, 0.7879), (115, 1.0593, 2.2162, 0.4071),
  (116, 1.1463, 2.2097, -0.0028), (117, 1.0328, 2.2255, -0.4053), (118, 0.8608, 2.2336, -0.7929), (119, 0.5214, 2.2073, -1.0598),
  (120, 0.0697, 2.2136, -1.1496), (121, -0.3215, 2.2007, -1.0941), (122, -0.7152, 2.2302, -0.9046), (123, -0.9529, 2.2399, -0.5912),
  (124, -1.0948, 2.2129, -0.2042), (125, -1.1444, 2.2190, 0.2305), (126, -0.9383, 2.2282, 0.6129), (127, -0.6987, 2.2160, 0.8931),
  (128, -0.3184, 2.2207, 1.1154), (129, -0.1288, 2.4901, 1.0527), (130, 0.2548, 2.4946, 0.9672), (131, 0.5988, 2.4888, 0.8084),
  (132, 0.8759, 2.5144, 0.4780), (133, 0.9888, 2.5177, 0.0928), (134, 0.9789, 2.4823, -0.2649), (135, 0.8137, 2.5086, -0.6562),
  (136, 0.5186, 2.5200, -0.8649), (137, 0.1585, 2.4985, -1.0381), (138, -0.3036, 2.5033, -0.9812), (139, -0.6655, 2.4967, -0.8130),
  (140, -0.8946, 2.5157, -0.5113), (141, -1.0392, 2.4833, -0.1350), (142, -0.9895, 2.4957, 0.3013), (143, -0.7739, 2.4951, 0.6369),
  (144, -0.4760, 2.4952, 0.8866), (145, 0.0683, 2.7604, 0.9413), (146, 0.4554, 2.7954, 0.8196), (147, 0.7658, 2.7893, 0.4840),
  (148, 0.9128, 2.7896, 0.1419), (149, 0.9037, 2.7731, -0.3038), (150, 0.6497, 2.7688, -0.6501), (151, 0.3538, 2.7966, -0.8760),
  (152, -0.0582, 2.7723, -0.8969), (153, -0.4793, 2.7937, -0.7663), (154, -0.7595, 2.7675, -0.5313), (155, -0.9084, 2.7741, -0.1345),
  (156, -0.9051, 2.7697, 0.2779), (157, -0.6677, 2.7761, 0.6256), (158, -0.3576, 2.7850, 0.8639), (159, 0.0517, 3.0656, 0.8100),
  (160, 0.3982, 3.0526, 0.6924), (161, 0.6763, 3.0679, 0.3974), (162, 0.8433, 3.0378, -0.0179), (163, 0.7336, 3.0340, -0.4191),
  (164, 0.3726, 3.0463, -0.7229), (165, -0.0437, 3.0559, -0.8114), (166, -0.4380, 3.0596, -0.6799), (167, -0.7316, 3.0506, -0.3858),
  (168, -0.8080, 3.0556, 0.0188), (169, -0.6937, 3.0680, 0.4464), (170, -0.3963, 3.0593, 0.7229), (171, 0.2028, 3.3334, 0.6584),
  (172, 0.5544, 3.3463, 0.4146), (173, 0.7052, 3.3127, 0.0488), (174, 0.6248, 3.3126, -0.3170), (175, 0.3305, 3.3336, -0.6314),
  (176, -0.0363, 3.3443, -0.7210), (177, -0.4045, 3.3249, -0.5802), (178, -0.6586, 3.3395, -0.2256), (179, -0.6989, 3.3213, 0.1140),
  (180, -0.5060, 3.3433, 0.5104), (181, -0.1269, 3.3389, 0.6731), (182, 0.0745, 3.6181, 0.5720), (183, 0.4475, 3.5912, 0.4244),
  (184, 0.5886, 3.6172, 0.0211), (185, 0.4669, 3.5863, -0.3510), (186, 0.1261, 3.5914, -0.6072), (187, -0.3163, 3.5855, -0.5349),
  (188, -0.5442, 3.5939, -0.2115), (189, -0.5440, 3.6181, 0.1930), (190, -0.3405, 3.5965, 0.4822), (191, 0.1761, 3.8485, 0.4538),
  (192, 0.4974, 3.8418, 0.1083), (193, 0.3653, 3.8670, -0.3155), (194, -0.0022, 3.8710, -0.5017), (195, -0.3751, 3.8491, -0.3440),
  (196, -0.4788, 3.8475, 0.1057), (197, -0.2319, 3.8497, 0.4392), (198, 0.0097, 4.1215, 0.3834), (199, 0.3542, 4.1485, 0.1221),
  (200, 0.2131, 4.1195, -0.3070), (201, -0.2270, 4.1366, -0.2871), (202, -0.3767, 4.1152, 0.1151), (203, 0.1370, 4.3969, 0.2142),
  (204, 0.1887, 4.3890, -0.1937), (205, -0.1639, 4.4029, -0.2119), (206, -0.2036, 4.3841, 0.1770);

alter table public.ornaments
  add constraint ornaments_slot_exists foreign key (slot) references public.tree_slots (id),
  add column pos_x double precision,
  add column pos_y double precision,
  add column pos_z double precision;

update public.ornaments o set pos_x = s.x, pos_y = s.y, pos_z = s.z
  from public.tree_slots s where s.id = o.slot;

alter table public.ornaments
  alter column pos_x set not null,
  alter column pos_y set not null,
  alter column pos_z set not null;

-- Coordinates come from the server's own list, never from the visitor.
create or replace function public.set_ornament_position()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select s.x, s.y, s.z into new.pos_x, new.pos_y, new.pos_z
    from public.tree_slots s where s.id = new.slot;
  return new;
end;
$$;
revoke all on function public.set_ornament_position() from public, anon, authenticated;

create trigger ornaments_set_position
  before insert or update of slot on public.ornaments
  for each row execute function public.set_ornament_position();

create or replace function public.get_tree()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'settings', (
      select jsonb_build_object(
        'owner_name', ts.owner_name,
        'submissions_open', ts.submissions_open,
        'appearance', ts.appearance,
        'current_season_id', ts.current_season_id
      )
      from public.tree_settings ts where ts.id = 1
    ),
    'season', (
      select jsonb_build_object('id', s.id, 'year', s.year, 'title', s.title, 'unlock_at', s.unlock_at, 'timezone', s.timezone)
      from public.seasons s where s.id = public.current_season_id()
    ),
    'ornaments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'season_id', o.season_id, 'slot', o.slot, 'kind', o.kind, 'color', o.color,
        'finish', o.finish, 'display_name', o.display_name, 'created_at', o.created_at,
        'pos_x', o.pos_x, 'pos_y', o.pos_y, 'pos_z', o.pos_z
      ) order by o.created_at)
      from public.ornaments o where o.season_id = public.current_season_id()
    ), '[]'::jsonb),
    'server_time', now()
  );
$$;
revoke all on function public.get_tree() from public;
grant execute on function public.get_tree() to anon, authenticated;

-- ─── 3. No ornament without its letter ──────────────────────────────────────
-- Checked when the transaction commits, so create_ornament can insert the
-- ornament first. Removing an ornament still removes its letter (cascade), but
-- a letter can't be removed on its own.
alter table public.ornaments
  add constraint ornaments_have_a_letter foreign key (id) references public.messages (ornament_id)
  deferrable initially deferred;

-- ─── 4. Letters never open before Christmas Day ─────────────────────────────
-- The owner may move the opening later, or back again, but not earlier than
-- midnight on December 25 of the season's year in Toronto.
create or replace function public.earliest_unlock(p_year integer)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select make_timestamp(p_year, 12, 25, 0, 0, 0) at time zone 'America/Toronto';
$$;
revoke all on function public.earliest_unlock(integer) from public, anon, authenticated;

alter table public.seasons
  add constraint seasons_unlock_not_before_christmas check (unlock_at >= public.earliest_unlock(year));

create or replace function public.owner_set_unlock(
  p_local_time timestamp,
  p_timezone text,
  p_season_id uuid default null,
  p_title text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.seasons;
begin
  perform public.assert_owner();
  if p_local_time is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone';
  end if;
  select * into v_row from public.seasons where id = coalesce(p_season_id, public.current_season_id());
  if not found then
    raise exception 'season_not_found';
  end if;
  if (p_local_time at time zone p_timezone) < public.earliest_unlock(v_row.year) then
    raise exception 'unlock_too_early';
  end if;
  update public.seasons set
    unlock_at = p_local_time at time zone p_timezone,
    timezone = p_timezone,
    title = coalesce(nullif(btrim(p_title), ''), title)
  where id = v_row.id
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;

create or replace function public.owner_start_season(
  p_year integer,
  p_local_unlock timestamp,
  p_timezone text,
  p_title text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_new public.seasons;
begin
  perform public.assert_owner();
  if p_local_unlock is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone';
  end if;
  if exists (select 1 from public.seasons where year = p_year) then
    raise exception 'season_exists';
  end if;
  if (p_local_unlock at time zone p_timezone) < public.earliest_unlock(p_year) then
    raise exception 'unlock_too_early';
  end if;

  update public.seasons set archived_at = now()
    where id = public.current_season_id() and archived_at is null;

  insert into public.seasons (year, title, unlock_at, timezone)
    values (p_year, coalesce(nullif(btrim(p_title), ''), 'Christmas ' || p_year), p_local_unlock at time zone p_timezone, p_timezone)
    returning * into v_new;

  update public.tree_settings set current_season_id = v_new.id, updated_at = now() where id = 1;
  return to_jsonb(v_new);
end;
$$;

revoke all on function public.owner_set_unlock(timestamp, text, uuid, text) from public, anon;
revoke all on function public.owner_start_season(integer, timestamp, text, text) from public, anon;
grant execute on function public.owner_set_unlock(timestamp, text, uuid, text) to authenticated;
grant execute on function public.owner_start_season(integer, timestamp, text, text) to authenticated;

-- ─── 5. Submissions: rate limits, no accidental doubles ─────────────────────
create or replace function public.create_ornament(
  p_kind text,
  p_color text,
  p_finish text,
  p_slots integer[],
  p_message text,
  p_sender_name text,
  p_display_name text,
  p_signature text,
  p_ip_hash text,
  p_client_summary text default null
)
returns public.ornaments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_settings public.tree_settings;
  v_season public.seasons;
  v_slot integer;
  v_count integer;
  v_row public.ornaments;
begin
  -- Serialise submissions: slot choice and rate limits are then race-free.
  perform pg_advisory_xact_lock(hashtext('dear-december:create_ornament'));

  select * into v_settings from public.tree_settings where id = 1;
  if not found then
    raise exception 'not_configured';
  end if;
  if not v_settings.submissions_open then
    raise exception 'submissions_closed';
  end if;

  select * into v_season from public.seasons where id = v_settings.current_season_id;
  if v_season.archived_at is not null then
    raise exception 'submissions_closed';
  end if;
  if now() >= v_season.unlock_at then
    raise exception 'season_unlocked';
  end if;

  -- Defence in depth (the edge function has already validated all of this).
  if p_signature is null or p_signature not in ('signed', 'secret', 'anonymous') then
    raise exception 'invalid_input';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 1 or char_length(p_message) > 1000 then
    raise exception 'invalid_input';
  end if;
  if p_signature = 'anonymous' and (p_sender_name is not null or p_display_name is not null) then
    raise exception 'invalid_input';
  end if;
  if p_signature <> 'anonymous' and (p_sender_name is null or char_length(btrim(p_sender_name)) < 1) then
    raise exception 'invalid_input';
  end if;
  if p_signature = 'signed' and p_display_name is distinct from p_sender_name then
    raise exception 'invalid_input';
  end if;
  if p_signature = 'secret' and p_display_name is not null then
    raise exception 'invalid_input';
  end if;
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_input';
  end if;
  if p_slots is null or cardinality(p_slots) < 1 or cardinality(p_slots) > 8 then
    raise exception 'invalid_input';
  end if;

  -- Rate limits per internet address (hashed), and a global flood guard. A whole
  -- campus, party or phone network can share one address, so leave friends room.
  select count(*) into v_count from public.submission_meta m
    where m.ip_hash = p_ip_hash and m.created_at > now() - interval '10 minutes';
  if v_count >= 8 then
    raise exception 'rate_limited';
  end if;
  select count(*) into v_count from public.submission_meta m
    where m.ip_hash = p_ip_hash and m.created_at > now() - interval '1 day';
  if v_count >= 40 then
    raise exception 'rate_limited';
  end if;
  select count(*) into v_count from public.submission_meta m
    where m.created_at > now() - interval '1 minute';
  if v_count >= 30 then
    raise exception 'busy';
  end if;
  select count(*) into v_count from public.submission_meta m
    where m.created_at > now() - interval '1 hour';
  if v_count >= 120 then
    raise exception 'busy';
  end if;

  -- The same letter again (a second tap, or a retry after a dropped reply).
  if exists (
    select 1 from public.submission_meta sm
    join public.messages m on m.ornament_id = sm.ornament_id
    where sm.ip_hash = p_ip_hash and sm.created_at > now() - interval '10 minutes'
      and m.body = p_message and m.sender_name is not distinct from p_sender_name
  ) then
    raise exception 'duplicate_letter';
  end if;

  select count(*) into v_count from public.ornaments o where o.season_id = v_season.id;
  if v_count >= 207 then
    raise exception 'tree_full';
  end if;

  -- First free slot among the visitor's preferences (nearest first).
  select t.s into v_slot
    from unnest(p_slots) with ordinality as t(s, ord)
    where t.s >= 0 and t.s < 207
      and not exists (select 1 from public.ornaments o where o.season_id = v_season.id and o.slot = t.s)
    order by t.ord
    limit 1;
  if v_slot is null then
    raise exception 'slot_taken';
  end if;

  insert into public.ornaments (season_id, slot, kind, color, finish, display_name)
    values (v_season.id, v_slot, p_kind, p_color, p_finish, p_display_name)
    returning * into v_row;

  insert into public.messages (ornament_id, body, sender_name, signature)
    values (v_row.id, p_message, p_sender_name, p_signature);

  insert into public.submission_meta (ornament_id, ip_hash, client_summary)
    values (v_row.id, p_ip_hash, left(p_client_summary, 80));

  return v_row;
end;
$$;
revoke all on function public.create_ornament(text, text, text, integer[], text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_ornament(text, text, text, integer[], text, text, text, text, text, text) to service_role;

commit;

-- Let the Data API notice the new functions straight away.
notify pgrst, 'reload schema';

-- What you should see: one row saying the tree is ready, with 0 ornaments.
select 'Dear December is ready' as status,
       (select count(*) from public.ornaments) as ornaments,
       to_char(s.unlock_at at time zone s.timezone, 'FMMonth DD, YYYY HH24:MI') || ' (' || s.timezone || ')' as letters_open
from public.seasons s where s.id = public.current_season_id();
