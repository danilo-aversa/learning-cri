-- TW-03 candidate. Depends on course_content_storage; do not apply before integration review.
-- This table holds editable workspace state, never a learner-visible release.
create table public.cri_course_drafts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.cri_organizations(id),
 course_id text not null check(course_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' and course_id not in ('constructor','prototype')),
 base_version_id uuid references public.cri_course_versions(id),
 revision integer not null default 1 check(revision between 1 and 2147483647),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2000000 and payload ?& array['schemaVersion','id'] and payload->'schemaVersion'='1'::jsonb and jsonb_typeof(payload->'id')='string' and payload->>'id'=course_id),
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(organization_id,course_id)
);
alter table public.cri_course_drafts enable row level security;
revoke all on public.cri_course_drafts from public,anon,authenticated;
grant select on public.cri_course_drafts to authenticated;
grant insert(organization_id,course_id,base_version_id,payload),update(payload,revision) on public.cri_course_drafts to authenticated;
create policy course_draft_read on public.cri_course_drafts for select to authenticated using (
 cri_schedule_private.member(organization_id,array['admin']) or
 (created_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher']))
);
create policy course_draft_create on public.cri_course_drafts for insert to authenticated with check (
 created_by=(select auth.uid()) and revision=1 and
 cri_schedule_private.member(organization_id,array['admin','teacher']) and
 (
  (base_version_id is null and not exists(select 1 from public.cri_course_versions v where v.organization_id=cri_course_drafts.organization_id and v.course_id=cri_course_drafts.course_id))
  or
  (base_version_id is not null and cri_schedule_private.member(organization_id,array['admin']) and exists(select 1 from public.cri_course_versions v where v.id=base_version_id and v.organization_id=cri_course_drafts.organization_id and v.course_id=cri_course_drafts.course_id and v.status in ('published','draft')))
 )
);
create policy course_draft_update on public.cri_course_drafts for update to authenticated using (
 cri_schedule_private.member(organization_id,array['admin']) or
 (created_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher']))
) with check (
 cri_schedule_private.member(organization_id,array['admin']) or
 (created_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher']))
);
create function cri_schedule_private.course_draft_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.id is distinct from old.id or new.organization_id is distinct from old.organization_id
 or new.course_id is distinct from old.course_id or new.base_version_id is distinct from old.base_version_id
 or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
 then raise exception 'draft_identity_immutable' using errcode='42501'; end if;
 if new.revision::bigint<>old.revision::bigint+1 then
  raise exception 'draft_revision_conflict' using errcode='40001';
 end if;
 new.updated_at:=pg_catalog.now();
 return new;
end $$;
revoke all on function cri_schedule_private.course_draft_guard() from public,anon,authenticated;
create trigger course_draft_guard before update on public.cri_course_drafts
for each row execute function cri_schedule_private.course_draft_guard();
comment on table public.cri_course_drafts is 'Editable staff workspace; no public projection. Published versions remain in cri_course_versions and cri_course_units.';

-- SECURITY INVOKER: bind the UI operation to the verified account, then let RLS
-- and column grants authorize the row. No privilege elevation.
create function public.cri_teacher_create_draft(p_expected_user uuid,p_org uuid,p_course_id text,p_base_version uuid,p_payload jsonb)
returns setof public.cri_course_drafts language plpgsql security invoker set search_path='' as $$
begin
 if p_expected_user is null or auth.uid() is distinct from p_expected_user then
  raise exception 'account_changed' using errcode='42501';
 end if;
 return query insert into public.cri_course_drafts(organization_id,course_id,base_version_id,payload)
 values(p_org,p_course_id,p_base_version,p_payload) returning *;
end $$;
create function public.cri_teacher_save_draft(p_expected_user uuid,p_org uuid,p_id uuid,p_course_id text,p_expected_revision integer,p_payload jsonb)
returns setof public.cri_course_drafts language plpgsql security invoker set search_path='' as $$
begin
 if p_expected_user is null or auth.uid() is distinct from p_expected_user then
  raise exception 'account_changed' using errcode='42501';
 end if;
 if p_expected_revision is null or p_expected_revision<1 or p_expected_revision>=2147483647 then
  raise exception 'draft_revision_conflict' using errcode='40001';
 end if;
 return query update public.cri_course_drafts d set payload=p_payload,revision=p_expected_revision+1
 where d.id=p_id and d.organization_id=p_org and d.course_id=p_course_id and d.revision=p_expected_revision returning d.*;
 if not found then raise exception 'draft_revision_conflict' using errcode='40001'; end if;
end $$;
revoke all on function public.cri_teacher_create_draft(uuid,uuid,text,uuid,jsonb),public.cri_teacher_save_draft(uuid,uuid,uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.cri_teacher_create_draft(uuid,uuid,text,uuid,jsonb),public.cri_teacher_save_draft(uuid,uuid,uuid,text,integer,jsonb) to authenticated;
