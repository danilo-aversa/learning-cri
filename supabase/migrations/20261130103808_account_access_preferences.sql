-- SB-02 / SB-07: invite-only authorization boundary and validated preference envelope.
begin;
alter policy cri_memberships_self_select on public.cri_memberships using (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false');
alter policy cri_organizations_member_select on public.cri_organizations using (((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.organization_id = cri_organizations.id and m.user_id = (select auth.uid()) and m.active));
alter policy cri_profiles_owner_select on public.cri_profiles using (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active));
alter policy cri_profiles_owner_insert on public.cri_profiles with check (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active));
alter policy cri_profiles_owner_update on public.cri_profiles using (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active)) with check (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active));
alter policy cri_preferences_owner_select on public.cri_user_preferences using (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active));
alter policy cri_preferences_owner_insert on public.cri_user_preferences with check (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active));
alter policy cri_preferences_owner_update on public.cri_user_preferences using (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active)) with check (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false' and exists (select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active));

alter table public.cri_user_preferences add column revision bigint not null default 1 check (revision >= 1);
alter table public.cri_user_preferences add constraint cri_preferences_known_keys check (
  preferences - array['language','theme','scale','contrast','motion','strongFocus','termBackground','termBorder']::text[] = '{}'::jsonb
  and (not preferences ? 'language' or preferences->'language' in ('"it"'::jsonb,'"en"'::jsonb))
  and (not preferences ? 'theme' or preferences->'theme' in ('"light"'::jsonb,'"dark"'::jsonb,'"system"'::jsonb))
  and (not preferences ? 'scale' or preferences->'scale' in ('100'::jsonb,'115'::jsonb,'130'::jsonb,'150'::jsonb,'175'::jsonb,'200'::jsonb))
  and (not preferences ? 'contrast' or jsonb_typeof(preferences->'contrast')='boolean')
  and (not preferences ? 'motion' or jsonb_typeof(preferences->'motion')='boolean')
  and (not preferences ? 'strongFocus' or jsonb_typeof(preferences->'strongFocus')='boolean')
  and (not preferences ? 'termBackground' or jsonb_typeof(preferences->'termBackground')='boolean')
  and (not preferences ? 'termBorder' or jsonb_typeof(preferences->'termBorder')='boolean')
);
-- A revision is server-managed; clients only update preferences and compare the old revision.
create function public.cri_increment_preferences_revision()
returns trigger language plpgsql security invoker set search_path = ''
as $revision$
begin
  new.revision := old.revision + 1;
  return new;
end;
$revision$;
revoke all on function public.cri_increment_preferences_revision() from public, anon, authenticated;
create trigger cri_preferences_revision before update on public.cri_user_preferences
for each row execute function public.cri_increment_preferences_revision();

-- Explicit account state; no elevated rights and no enumeration of other accounts.
create function public.cri_account_access()
returns boolean language sql stable security invoker set search_path = ''
as $access$
  select ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and exists(select 1 from public.cri_memberships m where m.user_id = (select auth.uid()) and m.active)
$access$;
revoke all on function public.cri_account_access() from public, anon, authenticated;
grant execute on function public.cri_account_access() to authenticated;

-- Existing readiness endpoint is backward compatible.
commit;
