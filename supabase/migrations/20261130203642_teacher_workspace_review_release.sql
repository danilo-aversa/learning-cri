-- TW-03: immutable review snapshots and controlled release promotion.
-- Requires course_content_storage and teacher_workspace_drafts.
begin;
create table public.cri_course_reviews (
 id uuid primary key default gen_random_uuid(),
 draft_id uuid not null references public.cri_course_drafts(id),
 organization_id uuid not null references public.cri_organizations(id),
 course_id text not null,
 draft_revision integer not null check(draft_revision>0),
 publication_scope text not null check(publication_scope='practice-only'),
 payload jsonb not null,
 status text not null default 'submitted' check(status in ('submitted','approved','rejected','withdrawn','published')),
 author_id uuid not null,
 submitted_by uuid not null,
 submitted_at timestamptz not null default now(),
 reviewed_by uuid,
 reviewed_at timestamptz,
 review_note text not null default '' check(length(review_note)<=2000),
 published_by uuid,
 published_at timestamptz,
 release_id uuid unique references public.cri_course_versions(id),
 unique(draft_id,draft_revision)
);
create unique index course_reviews_active_idx on public.cri_course_reviews(draft_id) where status in ('submitted','approved');
create index course_reviews_org_idx on public.cri_course_reviews(organization_id,status,submitted_at desc);
alter table public.cri_course_reviews enable row level security;
revoke all on public.cri_course_reviews from public,anon,authenticated;
grant select on public.cri_course_reviews to authenticated;
grant insert(draft_id,draft_revision,publication_scope),update(status,review_note) on public.cri_course_reviews to authenticated;
create policy course_review_read on public.cri_course_reviews for select to authenticated using (
 cri_schedule_private.member(organization_id,array['admin','reviewer'])
 or (submitted_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher']))
);
create policy course_review_insert on public.cri_course_reviews for insert to authenticated with check (
 status='submitted' and submitted_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher','admin'])
);
create policy course_review_update on public.cri_course_reviews for update to authenticated using (
 cri_schedule_private.member(organization_id,array['admin','reviewer'])
 or (submitted_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher']))
) with check (
 cri_schedule_private.member(organization_id,array['admin','reviewer'])
 or (submitted_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['teacher']))
);
-- Internal receipt. No Data API grant to browser roles.
create table cri_schedule_private.course_release_receipts (
 review_id uuid primary key references public.cri_course_reviews(id),
 version_id uuid not null unique references public.cri_course_versions(id),
 validator_version text not null check(length(validator_version) between 1 and 120),
 validated_at timestamptz not null default now()
);
alter table cri_schedule_private.course_release_receipts enable row level security;
revoke all on cri_schedule_private.course_release_receipts from public,anon,authenticated;
-- Trigger captures the exact draft revision under lock, rather than trusting submitted JSON.
create function cri_schedule_private.course_review_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare d public.cri_course_drafts; caller uuid:=auth.uid();
begin
 if tg_op='INSERT' then
  select * into d from public.cri_course_drafts where id=new.draft_id for update;
  if not found or caller is null or not cri_schedule_private.member(d.organization_id,array['admin','teacher']) then raise exception 'review_forbidden' using errcode='42501';end if;
  if d.revision is distinct from new.draft_revision then raise exception 'draft_revision_conflict' using errcode='40001';end if;
  new.organization_id:=d.organization_id;new.course_id:=d.course_id;new.payload:=d.payload;new.author_id:=d.created_by;new.submitted_by:=caller;
  new.status:='submitted';new.submitted_at:=now();
  return new;
 end if;
 if new.id is distinct from old.id or new.draft_id is distinct from old.draft_id or new.organization_id is distinct from old.organization_id or new.course_id is distinct from old.course_id or new.draft_revision is distinct from old.draft_revision or new.publication_scope is distinct from old.publication_scope or new.payload is distinct from old.payload or new.author_id is distinct from old.author_id or new.submitted_by is distinct from old.submitted_by or new.submitted_at is distinct from old.submitted_at then
  raise exception 'review_snapshot_immutable' using errcode='42501';
 end if;
 -- Promotion is possible only from the checked private publication function, not via a column update.
 if new.status='published' and old.status='approved' and current_user='service_role' then
  if new.release_id is null or new.published_by is null or new.published_at is null then raise exception 'publication_invalid' using errcode='42501';end if;
  return new;
 end if;
 if new.release_id is distinct from old.release_id or new.published_by is distinct from old.published_by or new.published_at is distinct from old.published_at then raise exception 'publication_forbidden' using errcode='42501';end if;
 if old.status='submitted' and new.status in ('approved','rejected') and caller is not null and caller<>old.submitted_by and caller<>old.author_id and cri_schedule_private.member(old.organization_id,array['admin','reviewer']) then
  new.reviewed_by:=caller;new.reviewed_at:=now();
 elsif old.status in ('submitted','approved') and new.status='withdrawn' and caller is not null and (caller=old.submitted_by or cri_schedule_private.member(old.organization_id,array['admin'])) then
  new.review_note:=old.review_note;
 else
  raise exception 'review_transition_forbidden' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function cri_schedule_private.course_review_guard() from public,anon,authenticated;
create trigger course_review_guard before insert or update on public.cri_course_reviews for each row execute function cri_schedule_private.course_review_guard();
-- Serialize draft edits against the active review. Rejected/withdrawn/published snapshots remain historical.
create or replace function cri_schedule_private.course_draft_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.id is distinct from old.id or new.organization_id is distinct from old.organization_id
 or new.course_id is distinct from old.course_id or new.base_version_id is distinct from old.base_version_id
 or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
 then raise exception 'draft_identity_immutable' using errcode='42501'; end if;
 if new.revision::bigint<>old.revision::bigint+1 then raise exception 'draft_revision_conflict' using errcode='40001';end if;
 if exists(select 1 from public.cri_course_reviews r where r.draft_id=old.id and r.status in ('submitted','approved')) then raise exception 'draft_under_review' using errcode='55000';end if;
 new.updated_at:=pg_catalog.now();return new;
end $$;
-- Admin-submitted review must also be visible to the original teacher, so the draft lock cannot be bypassed.
create policy course_review_author_read on public.cri_course_reviews for select to authenticated using (
 cri_schedule_private.member(organization_id,array['teacher']) and exists (
 select 1 from public.cri_course_drafts d where d.id=cri_course_reviews.draft_id and d.created_by=(select auth.uid())
 )
);
create function public.cri_teacher_submit_review(p_expected_user uuid,p_org uuid,p_draft uuid,p_revision integer,p_scope text)
returns setof public.cri_course_reviews language plpgsql security invoker set search_path='' as $$
begin
 if p_expected_user is null or auth.uid() is distinct from p_expected_user then raise exception 'account_changed' using errcode='42501';end if;
 if not exists(select 1 from public.cri_course_drafts d where d.id=p_draft and d.organization_id=p_org) then raise exception 'review_forbidden' using errcode='42501';end if;
 return query insert into public.cri_course_reviews(draft_id,draft_revision,publication_scope) values(p_draft,p_revision,p_scope) returning *;
end $$;
create function public.cri_teacher_decide_review(p_expected_user uuid,p_org uuid,p_review uuid,p_status text,p_note text default '')
returns setof public.cri_course_reviews language plpgsql security invoker set search_path='' as $$
begin
 if p_expected_user is null or auth.uid() is distinct from p_expected_user then raise exception 'account_changed' using errcode='42501';end if;
 if p_status not in ('approved','rejected','withdrawn') or p_status is null then raise exception 'review_transition_forbidden' using errcode='42501';end if;
 return query update public.cri_course_reviews r set status=p_status,review_note=coalesce(p_note,'') where r.id=p_review and r.organization_id=p_org and r.status in ('submitted','approved') returning r.*;
 if not found then raise exception 'review_conflict' using errcode='40001';end if;
end $$;
revoke all on function public.cri_teacher_submit_review(uuid,uuid,uuid,integer,text),public.cri_teacher_decide_review(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.cri_teacher_submit_review(uuid,uuid,uuid,integer,text),public.cri_teacher_decide_review(uuid,uuid,uuid,text,text) to authenticated;

-- Trusted validation/promotion endpoint. Only a verified server process may call
-- this RPC, never a browser. It must validate the exact source payload with the
-- existing canonical parser, then prepare the normalized unit projection.
grant usage on schema cri_schedule_private to service_role;
grant select,insert on cri_schedule_private.course_release_receipts to service_role;
grant select,insert,update on public.cri_course_reviews to service_role;
grant select,update on public.cri_course_drafts to service_role;
grant select on public.cri_memberships to service_role;
grant select,insert on public.cri_course_versions,public.cri_course_units to service_role;
create function public.cri_teacher_commit_release(p_actor uuid,p_review uuid,p_source jsonb,p_bundle jsonb,p_validator text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.cri_course_reviews; d public.cri_course_drafts; latest uuid; expected uuid; n integer; new_id uuid; u jsonb; pos integer:=0; count_units integer;
begin
 -- This grant is the capability boundary. No user JWT may execute it directly.
 if current_user<>'service_role' then raise exception 'trusted_publisher_required' using errcode='42501';end if;
 select * into r from public.cri_course_reviews where id=p_review;
 if not found or p_actor is null or not exists(select 1 from public.cri_memberships m where m.organization_id=r.organization_id and m.user_id=p_actor and m.role='admin' and m.active) then raise exception 'publication_forbidden' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(r.organization_id::text||':'||r.course_id,0));
 select * into d from public.cri_course_drafts where id=r.draft_id for update;
 select * into r from public.cri_course_reviews where id=p_review for update;
 if r.status='published' then
  if r.payload is distinct from p_source then raise exception 'review_conflict' using errcode='40001';end if;
  return r.release_id;
 end if;
 if r.status<>'approved' or r.reviewed_by is null or r.reviewed_by=r.author_id or r.reviewed_by=r.submitted_by
 or d.revision is distinct from r.draft_revision or d.payload is distinct from r.payload or p_source is distinct from r.payload then raise exception 'review_conflict' using errcode='40001';end if;
 if not exists(select 1 from public.cri_memberships m where m.organization_id=r.organization_id and m.user_id=p_actor and m.role='admin' and m.active) then raise exception 'publication_forbidden' using errcode='42501';end if;
 if p_validator is null or length(p_validator) not between 1 and 120 or jsonb_typeof(p_bundle) is distinct from 'object' or octet_length(p_bundle::text)>4000000 or p_bundle->>'classification' is distinct from r.publication_scope or jsonb_typeof(p_bundle->'units') is distinct from 'array' then raise exception 'validation_required' using errcode='22023';end if;
 -- All visible releases are new versions; do not rewrite imported or historical rows.
 select v.id,v.course_version into latest,n from public.cri_course_versions v where v.organization_id=r.organization_id and v.course_id=r.course_id order by v.course_version desc limit 1;
 select cr.release_id into expected from public.cri_course_reviews cr where cr.draft_id=d.id and cr.status='published' order by cr.draft_revision desc limit 1;
 expected:=coalesce(expected,d.base_version_id);
 if latest is distinct from expected then raise exception 'base_version_conflict' using errcode='40001';end if;
 if coalesce(n,0)>=2147483647 then raise exception 'version_capacity' using errcode='22023';end if;
 n:=coalesce(n,0)+1;
 count_units:=jsonb_array_length(p_bundle->'units');
 if count_units not between 1 and 500 or p_bundle->'title' is distinct from r.payload->'title' or p_bundle->'description' is distinct from r.payload->'description' or p_bundle->'modules' is distinct from r.payload->'modules' then raise exception 'projection_mismatch' using errcode='22023';end if;
 -- The trusted validator provides exactly the normalized canonical package split into units.
 -- SQL independently verifies all lesson/reader identities, ordering, counts and source coverage.
 if jsonb_typeof(r.payload->'lessons') is distinct from 'array' or jsonb_array_length(r.payload->'lessons')<>count_units then raise exception 'projection_mismatch' using errcode='22023';end if;
 insert into public.cri_course_versions(organization_id,course_id,course_version,title,description,modules,unit_count,status)
 values(r.organization_id,r.course_id,n,p_bundle->'title',p_bundle->'description',p_bundle->'modules',count_units,'published') returning id into new_id;
 for u in select value from jsonb_array_elements(p_bundle->'units') loop
  pos:=pos+1;
  if u->>'lesson_id' is distinct from r.payload->'lessons'->(pos-1)->>'id'
   or u->'lesson'->>'id' is distinct from u->>'lesson_id'
   or u->'reader'->>'lessonId' is distinct from u->>'lesson_id'
   or u->'lesson' is distinct from r.payload->'lessons'->(pos-1)
   or u->'reader' is distinct from (case when r.payload ? 'readerLessons' then r.payload->'readerLessons'->(u->>'lesson_id') when r.payload ? 'readerPilots' then (select x from jsonb_array_elements(r.payload->'readerPilots') x where x->>'lessonId'=u->>'lesson_id') else r.payload->'readerPilot' end) then raise exception 'projection_mismatch' using errcode='22023';end if;
  insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
  values(new_id,pos,u->>'lesson_id',u->'lesson',u->'reader',u->'concepts',u->'questions',u->'sources');
 end loop;
 -- Compare all pool IDs with the reviewed snapshot. Require exact reviewed canonical objects, not just IDs; normalize before submitting a review.
 if (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from public.cri_course_units cu cross join lateral jsonb_array_elements(cu.questions) x where cu.version_id=new_id)
  is distinct from (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(r.payload->'questions') x)
 or (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from public.cri_course_units cu cross join lateral jsonb_array_elements(cu.concepts) x where cu.version_id=new_id)
  is distinct from (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(r.payload->'concepts') x)
 or (select coalesce(jsonb_agg(jsonb_build_array(x.key,x.value) order by x.key),'[]') from public.cri_course_units cu cross join lateral jsonb_each(cu.sources) x where cu.version_id=new_id)
  is distinct from (select coalesce(jsonb_agg(jsonb_build_array(x.key,x.value) order by x.key),'[]') from jsonb_each(r.payload->'sources') x)
 then raise exception 'projection_mismatch' using errcode='22023';end if;
 insert into cri_schedule_private.course_release_receipts(review_id,version_id,validator_version) values(r.id,new_id,p_validator);
 update public.cri_course_reviews set status='published',release_id=new_id,published_by=p_actor,published_at=now() where id=r.id;
 return new_id;
end $$;
revoke all on function public.cri_teacher_commit_release(uuid,uuid,jsonb,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.cri_teacher_commit_release(uuid,uuid,jsonb,jsonb,text) to service_role;
-- Protect only releases produced by the new workflow. Legacy imports are not changed.
create function cri_schedule_private.managed_course_release_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v uuid;
begin
 if tg_table_name='cri_course_versions' then
  v:=old.id;
 elsif tg_op='INSERT' then
  v:=new.version_id;
 else
  v:=old.version_id;
  if tg_op='UPDATE' and new.version_id is distinct from old.version_id and exists(select 1 from cri_schedule_private.course_release_receipts where version_id=new.version_id) then raise exception 'release_immutable' using errcode='42501';end if;
 end if;
 if exists(select 1 from cri_schedule_private.course_release_receipts where version_id=v) then raise exception 'release_immutable' using errcode='42501';end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function cri_schedule_private.managed_course_release_guard() from public,anon,authenticated;
create trigger managed_course_version_guard before update or delete on public.cri_course_versions for each row execute function cri_schedule_private.managed_course_release_guard();
create trigger managed_course_unit_guard before insert or update or delete on public.cri_course_units for each row execute function cri_schedule_private.managed_course_release_guard();
commit;
