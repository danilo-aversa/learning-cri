-- TW-03: immutable review snapshots and controlled release promotion.
-- Requires course_content_storage and teacher_workspace_drafts.
begin;
create table public.cri_course_reviews (
 id uuid primary key default gen_random_uuid(),
 draft_id uuid not null references public.cri_course_drafts(id),
 organization_id uuid not null references public.cri_organizations(id),
 course_id text not null,
 draft_revision integer not null check(draft_revision>0),
 payload jsonb not null,
 status text not null default 'submitted' check(status in ('submitted','approved','rejected','withdrawn','published')),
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
grant insert(draft_id,draft_revision),update(status,review_note) on public.cri_course_reviews to authenticated;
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
  new.organization_id:=d.organization_id;new.course_id:=d.course_id;new.payload:=d.payload;new.submitted_by:=caller;
  new.status:='submitted';new.submitted_at:=now();
  return new;
 end if;
 if new.id is distinct from old.id or new.draft_id is distinct from old.draft_id or new.organization_id is distinct from old.organization_id or new.course_id is distinct from old.course_id or new.draft_revision is distinct from old.draft_revision or new.payload is distinct from old.payload or new.submitted_by is distinct from old.submitted_by or new.submitted_at is distinct from old.submitted_at then
  raise exception 'review_snapshot_immutable' using errcode='42501';
 end if;
 -- Promotion is possible only from the checked private publication function, not via a column update.
 if new.status='published' and old.status='approved' and current_user not in ('authenticated','anon') then
  if new.release_id is null or new.published_by is distinct from caller or new.published_at is null then raise exception 'publication_invalid' using errcode='42501';end if;
  return new;
 end if;
 if new.release_id is distinct from old.release_id or new.published_by is distinct from old.published_by or new.published_at is distinct from old.published_at then raise exception 'publication_forbidden' using errcode='42501';end if;
 if old.status='submitted' and new.status in ('approved','rejected') and caller is not null and caller<>old.submitted_by and cri_schedule_private.member(old.organization_id,array['admin','reviewer']) then
  new.reviewed_by:=caller;new.reviewed_at:=now();
 elsif old.status in ('submitted','approved') and new.status='withdrawn' and caller is not null and (caller=old.submitted_by or cri_schedule_private.member(old.organization_id,array['admin'])) then
  null;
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
create function public.cri_teacher_submit_review(p_expected_user uuid,p_org uuid,p_draft uuid,p_revision integer)
returns setof public.cri_course_reviews language plpgsql security invoker set search_path='' as $$
begin
 if p_expected_user is null or auth.uid() is distinct from p_expected_user then raise exception 'account_changed' using errcode='42501';end if;
 if not exists(select 1 from public.cri_course_drafts d where d.id=p_draft and d.organization_id=p_org) then raise exception 'review_forbidden' using errcode='42501';end if;
 return query insert into public.cri_course_reviews(draft_id,draft_revision) values(p_draft,p_revision) returning *;
end $$;
create function public.cri_teacher_decide_review(p_expected_user uuid,p_org uuid,p_review uuid,p_status text,p_note text default '')
returns setof public.cri_course_reviews language plpgsql security invoker set search_path='' as $$
begin
 if p_expected_user is null or auth.uid() is distinct from p_expected_user then raise exception 'account_changed' using errcode='42501';end if;
 if p_status not in ('approved','rejected','withdrawn') or p_status is null then raise exception 'review_transition_forbidden' using errcode='42501';end if;
 return query update public.cri_course_reviews r set status=p_status,review_note=coalesce(p_note,'') where r.id=p_review and r.organization_id=p_org and r.status in ('submitted','approved') returning r.*;
 if not found then raise exception 'review_conflict' using errcode='40001';end if;
end $$;
revoke all on function public.cri_teacher_submit_review(uuid,uuid,uuid,integer),public.cri_teacher_decide_review(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.cri_teacher_submit_review(uuid,uuid,uuid,integer),public.cri_teacher_decide_review(uuid,uuid,uuid,text,text) to authenticated;
commit;
