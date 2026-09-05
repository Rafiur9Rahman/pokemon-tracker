-- Dexkeeper sync schema.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to re-run: every statement is guarded.

create table if not exists public.collections (
  user_id    uuid primary key references auth.users on delete cascade,
  data       jsonb       not null,
  updated_at timestamptz not null default now()
);

comment on table public.collections is
  'One row per signed-in person: their whole Dexkeeper collection as version 2 JSON.';

-- Row level security is what makes the public anon key safe to ship in the
-- frontend. Without this every signed-in person could read everyone else's row.
alter table public.collections enable row level security;

drop policy if exists "read own collection"   on public.collections;
drop policy if exists "insert own collection" on public.collections;
drop policy if exists "update own collection" on public.collections;
drop policy if exists "delete own collection" on public.collections;

create policy "read own collection"
  on public.collections for select
  using (auth.uid() = user_id);

create policy "insert own collection"
  on public.collections for insert
  with check (auth.uid() = user_id);

create policy "update own collection"
  on public.collections for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "delete own collection"
  on public.collections for delete
  using (auth.uid() = user_id);

-- Refuse anything that is not a version 2 collection, so a broken client
-- cannot store something the app will later fail to read.
alter table public.collections drop constraint if exists collections_is_v2;
alter table public.collections add constraint collections_is_v2
  check (
    data ? 'version'
    and (data->>'version') = '2'
    and jsonb_typeof(data->'entries') = 'object'
  );

-- Account deletion.
--
-- A browser holding the anon key cannot delete a row from auth.users, and it
-- should not be able to: that would be a way to delete other people. So the
-- deletion runs inside the database as a definer function, which can touch
-- auth.users but only ever deletes the caller's own id. The collections row
-- goes with it through the on delete cascade above.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- PostgREST caches the schema, so a newly created function can still 404 until
-- it reloads. This asks it to, which makes the file safe to paste and use
-- immediately rather than waiting.
notify pgrst, 'reload schema';
