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
