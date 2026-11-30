-- Learning CRI SB-01 / SB-02 / SB-07 foundation, version 1.
-- Run once on the new development project. Atomic; no content or learner records.
begin;

create table public.cri_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  created_at timestamptz not null default now()
);
create table public.cri_organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text not null check (char_length(name) between 1 and 160),
  created_at timestamptz not null default now()
);
create table public.cri_memberships (
  organization_id uuid not null references public.cri_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','teacher','reviewer','learner')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id, role)
);
create index cri_memberships_user_idx on public.cri_memberships(user_id, organization_id);
create table public.cri_user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 1 check (schema_version = 1),
  preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object' and octet_length(preferences::text) <= 8192)
);

alter table public.cri_profiles enable row level security;
alter table public.cri_organizations enable row level security;
alter table public.cri_memberships enable row level security;
alter table public.cri_user_preferences enable row level security;

-- Remove default Data API grants, then explicitly allow only intended operations.
revoke all on table public.cri_profiles, public.cri_organizations,
  public.cri_memberships, public.cri_user_preferences from public, anon, authenticated;
grant select on table public.cri_profiles, public.cri_organizations,
  public.cri_memberships, public.cri_user_preferences to authenticated;
grant insert (user_id, display_name), update (display_name)
  on table public.cri_profiles to authenticated;
grant insert (user_id, schema_version, preferences), update (schema_version, preferences)
  on table public.cri_user_preferences to authenticated;

-- The anonymous Auth role (future QR devices) is not a normal portal account.
create policy cri_profiles_owner_select on public.cri_profiles for select to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');
create policy cri_profiles_owner_insert on public.cri_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');
create policy cri_profiles_owner_update on public.cri_profiles for update to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false')
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');

create policy cri_memberships_self_select on public.cri_memberships for select to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');
create policy cri_organizations_member_select on public.cri_organizations for select to authenticated
  using (coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false' and exists (
    select 1 from public.cri_memberships m
    where m.organization_id = cri_organizations.id and m.user_id = (select auth.uid()) and m.active
  ));

create policy cri_preferences_owner_select on public.cri_user_preferences for select to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');
create policy cri_preferences_owner_insert on public.cri_user_preferences for insert to authenticated
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');
create policy cri_preferences_owner_update on public.cri_user_preferences for update to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false')
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false');

-- Readiness only: no table access, no private data, no elevated execution.
create function public.cri_foundation_version()
returns integer
language sql stable security invoker set search_path = ''
as $$ select 1 $$;
revoke all on function public.cri_foundation_version() from public, anon, authenticated;
grant execute on function public.cri_foundation_version() to anon, authenticated;

-- Abort the entire migration if these minimum privilege invariants do not hold.
do $qa$
declare t text;
begin
  foreach t in array array['cri_profiles','cri_organizations','cri_memberships','cri_user_preferences']
  loop
    if not exists (
      select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t and c.relrowsecurity
    ) then raise exception 'RLS missing on %', t; end if;
    if pg_catalog.has_any_column_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,REFERENCES')
       or pg_catalog.has_table_privilege('anon','public.'||t,'DELETE,TRUNCATE,TRIGGER')
    then raise exception 'Unexpected anonymous privilege on %', t; end if;
  end loop;
  foreach t in array array['cri_organizations','cri_memberships']
  loop
    if pg_catalog.has_any_column_privilege('authenticated','public.'||t,'INSERT,UPDATE')
       or pg_catalog.has_table_privilege('authenticated','public.'||t,'DELETE,TRUNCATE,TRIGGER')
    then raise exception 'Unexpected membership administration privilege on %', t; end if;
  end loop;
  if pg_catalog.has_column_privilege('authenticated','public.cri_profiles','user_id','UPDATE')
     or pg_catalog.has_column_privilege('authenticated','public.cri_user_preferences','user_id','UPDATE')
  then raise exception 'Identity column must not be editable'; end if;
  if public.cri_foundation_version() <> 1 then raise exception 'Version mismatch'; end if;
end $qa$;

commit;

-- Expected visible result in the SQL Editor.
select public.cri_foundation_version() as learning_cri_foundation_version;
