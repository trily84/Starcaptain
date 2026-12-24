-- Star Captain: one row per player. Already applied to the shared Supabase project (Dec 2026).
-- The table itself is closed. The game can only use the two functions below.
create table if not exists public.starcaptain_players (
  name_key     text primary key check (length(name_key) between 1 and 24),
  display_name text not null,
  data         jsonb not null,
  rev          integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.starcaptain_players enable row level security;
revoke all on public.starcaptain_players from anon, authenticated;

create or replace function public.starcaptain_load(p_name text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('name', display_name, 'rev', rev, 'data', data)
  from public.starcaptain_players where name_key = lower(btrim(p_name));
$$;

-- p_base is the version this device last saw. If another device saved since, nothing is written
-- and the newer save is returned, so the game can combine the two and try again.
create or replace function public.starcaptain_save(p_name text, p_display text, p_data jsonb, p_base integer) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare k text := lower(btrim(p_name)); o public.starcaptain_players; r int;
begin
  if k is null or length(k) < 1 or length(k) > 24 then raise exception 'name must be 1-24 characters'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'stamps') is distinct from 'array' then raise exception 'not a save'; end if;
  if length(p_data::text) > 400000 then raise exception 'save is too big'; end if;
  select * into o from public.starcaptain_players where name_key = k for update;
  if o.name_key is null then
    if (select count(*) from public.starcaptain_players) >= 1000 then raise exception 'too many players'; end if;
    insert into public.starcaptain_players (name_key, display_name, data) values (k, left(btrim(p_display), 24), p_data)
    on conflict (name_key) do nothing returning rev into r;
    if r is not null then return jsonb_build_object('rev', r); end if;
    select * into o from public.starcaptain_players where name_key = k for update;
  end if;
  if o.rev is distinct from p_base then return jsonb_build_object('stale', true, 'name', o.display_name, 'rev', o.rev, 'data', o.data); end if;
  update public.starcaptain_players set data = p_data, rev = o.rev + 1, updated_at = now() where name_key = k;
  return jsonb_build_object('rev', o.rev + 1);
end; $$;
revoke all on function public.starcaptain_load(text) from public;
revoke all on function public.starcaptain_save(text, text, jsonb, integer) from public;
grant execute on function public.starcaptain_load(text) to anon, authenticated;
grant execute on function public.starcaptain_save(text, text, jsonb, integer) to anon, authenticated;
-- The hourly backup (backup.snapshot) also copies this table. To bring one player back:
--   select backup.restore_player('starcaptain', 'Name');

-- The first screen shows every player: name, portrait and number of stickers, nothing else.
create or replace function public.starcaptain_list() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(x order by x->>'u' desc), '[]'::jsonb) from (
    select jsonb_build_object('name', display_name, 'stickers', jsonb_array_length(data->'stamps'),
      'face', case when jsonb_typeof(data->'face') = 'string' and length(data->>'face') < 40000 and data->>'face' like 'data:image/jpeg;base64,%' then data->>'face' end,
      'u', updated_at) as x
    from public.starcaptain_players where name_key <> 'save check' order by updated_at desc limit 60) s;
$$;
revoke all on function public.starcaptain_list() from public;
grant execute on function public.starcaptain_list() to anon, authenticated;
