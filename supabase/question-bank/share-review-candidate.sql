-- QB-02: owner consent and independent question-level sharing review.
-- No automatic migration to shared; approval pins exactly one revision.
begin;
create table cri_question_private.question_share_requests(
 id uuid primary key default gen_random_uuid(),question_id uuid not null,revision_id uuid not null,
 organization_id uuid not null references public.cri_organizations(id),
 requested_by uuid not null references auth.users(id),requested_at timestamptz not null default now(),
 status text not null default 'submitted' check(status in ('submitted','approved','rejected','withdrawn')),
 decided_by uuid references auth.users(id),decided_at timestamptz,
 note text not null default '' check(length(note)<=2000),
 share_id uuid unique references cri_question_private.question_shares(id),
 foreign key(revision_id,question_id) references cri_question_private.question_revisions(id,question_id),
 check((status='submitted' and decided_by is null and decided_at is null) or (status<>'submitted' and decided_by is not null and decided_at is not null)),
 check((status='approved')=(share_id is not null))
);
create unique index question_share_request_active on cri_question_private.question_share_requests(question_id) where status='submitted';
create index question_share_review_queue on cri_question_private.question_share_requests(organization_id,id) where status='submitted';
alter table cri_question_private.question_share_requests enable row level security;
revoke all on cri_question_private.question_share_requests from public,anon,authenticated,service_role;
grant select on cri_question_private.question_share_requests to service_role;
-- A historical request is never rewritten or silently deleted.
create function cri_question_private.share_request_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'question_share_history_immutable' using errcode='42501';end if;
 if old.status<>'submitted' or new.status not in ('approved','rejected','withdrawn')
 or new.id<>old.id or new.question_id<>old.question_id or new.revision_id<>old.revision_id or new.organization_id<>old.organization_id or new.requested_by<>old.requested_by or new.requested_at<>old.requested_at
 then raise exception 'question_share_history_immutable' using errcode='42501';end if;
 return new;
end $$;
create trigger question_share_request_guard before update or delete on cri_question_private.question_share_requests for each row execute function cri_question_private.share_request_guard();
revoke all on function cri_question_private.share_request_guard() from public,anon,authenticated;
create function cri_question_private.request_share(p_question uuid,p_revision uuid,p_confirm_rights boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare q cri_question_private.questions;c public.cri_courses;rid uuid;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or p_confirm_rights is distinct from true then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question for update;
 if not found or q.archived_at is not null or q.purpose<>'practice' or q.custodian_id<>auth.uid() then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=q.origin_course_uid and archived_at is null;
 if not found or c.owner_id<>auth.uid() or c.type_code<>q.course_type or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id where r.id=p_revision and r.question_id=q.id and r.format='legacy-single' and r.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id)) then raise exception 'question_revision_conflict' using errcode='40001';end if;
 if exists(select 1 from cri_question_private.question_shares where question_id=q.id and revoked_at is null) then raise exception 'question_already_shared' using errcode='55000';end if;
 insert into cri_question_private.question_share_requests(question_id,revision_id,organization_id,requested_by)
 values(q.id,p_revision,c.organization_id,auth.uid()) returning id into rid;
 return rid;
end $$;
create function cri_question_private.review_share(p_request uuid,p_decision text,p_note text) returns uuid
language plpgsql security definer set search_path='' as $$
declare r cri_question_private.question_share_requests;q cri_question_private.questions;c public.cri_courses;sid uuid;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or p_decision is null or p_decision not in ('approved','rejected','withdrawn') or length(coalesce(p_note,''))>2000 then raise exception 'question_share_forbidden' using errcode='42501';end if;
 -- All mutations use question then request lock order.
 select * into r from cri_question_private.question_share_requests where id=p_request;
 if not found then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=r.question_id for update;
 select * into r from cri_question_private.question_share_requests where id=p_request for update;
 if r.status<>'submitted' then raise exception 'question_review_conflict' using errcode='40001';end if;
 select * into c from public.cri_courses where id=q.origin_course_uid;
 if not found or c.organization_id<>r.organization_id then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if p_decision='withdrawn' then
  if auth.uid()<>r.requested_by or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 else
  if not cri_schedule_private.member(r.organization_id,array['admin','reviewer']) or auth.uid()=r.requested_by or auth.uid()=q.custodian_id or auth.uid() is not distinct from q.author_id then raise exception 'question_share_forbidden' using errcode='42501';end if;
 end if;
 if p_decision='approved' then
  if c.archived_at is not null or c.owner_id<>r.requested_by or c.type_code<>q.course_type or q.archived_at is not null or q.purpose<>'practice'
   or not exists(select 1 from cri_question_private.question_revisions rv where rv.id=r.revision_id and rv.question_id=q.id and rv.format='legacy-single' and rv.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id))
   then raise exception 'question_revision_conflict' using errcode='40001';end if;
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by,authorized_at)
   values(q.id,r.revision_id,r.requested_by,auth.uid(),r.requested_at) returning id into sid;
 end if;
 update cri_question_private.question_share_requests set status=p_decision,decided_by=auth.uid(),decided_at=now(),note=coalesce(p_note,''),share_id=sid where id=r.id;
 return r.id;
end $$;
create function cri_question_private.revoke_share(p_question uuid,p_revision uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare q cri_question_private.questions;c public.cri_courses;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question for update;
 if not found or q.custodian_id<>auth.uid() then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=q.origin_course_uid;
 if not found or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 update cri_question_private.question_shares set revoked_at=now() where question_id=q.id and revision_id=p_revision and revoked_at is null;
 if not found then raise exception 'question_revision_conflict' using errcode='40001';end if;
 return true;
end $$;
create function cri_question_private.share_review_queue(p_org uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.member(p_org,array['admin','reviewer']) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select a.id,jsonb_build_object('id',a.id,'questionId',q.id,'revisionId',r.id,'courseType',q.course_type,'revision',r.revision,'requestedBy',a.requested_by,'requestedAt',a.requested_at,
   'canDecide',auth.uid()<>a.requested_by and auth.uid()<>q.custodian_id and auth.uid() is distinct from q.author_id,
   'payload',r.content||s.answer_key,'source',r.source_ref) as row
  from cri_question_private.question_share_requests a join cri_question_private.questions q on q.id=a.question_id
  join cri_question_private.question_revisions r on r.id=a.revision_id join cri_question_private.question_solutions s on s.revision_id=r.id
  where a.organization_id=p_org and a.status='submitted' and (p_after is null or a.id>p_after) order by a.id limit p_limit
 ) x;
 return result;
end $$;
-- Add request state to staff list; expose neither another course nor an unrelated
-- organization admin's private bank. Custodian and course owner can authorize.
create or replace function cri_question_private.course_bank(p_course uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not exists(
  select 1 from public.cri_courses c where c.id=p_course and c.archived_at is null and cri_schedule_private.course_staff(c.organization_id,c.course_id))
 then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select q.id,jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'courseType',q.course_type,'legacyId',q.legacy_id,'authorId',q.author_id,'groupId',q.group_id,'objectiveId',r.objective_id,'source',r.source_ref,'format',r.format,'difficulty',r.difficulty,
   'canAuthorize',q.custodian_id=auth.uid() and c.owner_id=auth.uid() and c.type_code=q.course_type and q.purpose='practice',
   'sharedRevisionId',sh.revision_id,'pendingRequestId',a.id,'pendingRevisionId',a.revision_id,
   'visibility',case when q.purpose='reserved' then 'reserved' when sh.revision_id=r.id then 'shared' else 'private' end,'payload',r.content||s.answer_key) as row
  from cri_question_private.questions q join public.cri_courses c on c.id=q.origin_course_uid
  join lateral(select * from cri_question_private.question_revisions r where r.question_id=q.id order by r.revision desc limit 1) r on true
  join cri_question_private.question_solutions s on s.revision_id=r.id
  left join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  left join cri_question_private.question_share_requests a on a.question_id=q.id and a.status='submitted'
  where q.origin_course_uid=p_course and q.archived_at is null and (p_after is null or q.id>p_after) order by q.id limit p_limit
 ) x;
 return result;
end $$;
create function public.cri_qb_request_share(p_question uuid,p_revision uuid,p_confirm_rights boolean) returns uuid
language sql security invoker set search_path='' as $$ select cri_question_private.request_share(p_question,p_revision,p_confirm_rights) $$;
create function public.cri_qb_review_share(p_request uuid,p_decision text,p_note text default '') returns uuid
language sql security invoker set search_path='' as $$ select cri_question_private.review_share(p_request,p_decision,p_note) $$;
create function public.cri_qb_revoke_share(p_question uuid,p_revision uuid) returns boolean
language sql security invoker set search_path='' as $$ select cri_question_private.revoke_share(p_question,p_revision) $$;
create function public.cri_qb_share_review_queue(p_org uuid,p_after uuid default null,p_limit int default 50) returns jsonb
language sql stable security invoker set search_path='' as $$ select cri_question_private.share_review_queue(p_org,p_after,p_limit) $$;
revoke all on function cri_question_private.request_share(uuid,uuid,boolean),cri_question_private.review_share(uuid,text,text),cri_question_private.revoke_share(uuid,uuid),cri_question_private.share_review_queue(uuid,uuid,int),public.cri_qb_request_share(uuid,uuid,boolean),public.cri_qb_review_share(uuid,text,text),public.cri_qb_revoke_share(uuid,uuid),public.cri_qb_share_review_queue(uuid,uuid,int) from public,anon,authenticated;
grant execute on function cri_question_private.request_share(uuid,uuid,boolean),cri_question_private.review_share(uuid,text,text),cri_question_private.revoke_share(uuid,uuid),cri_question_private.share_review_queue(uuid,uuid,int),public.cri_qb_request_share(uuid,uuid,boolean),public.cri_qb_review_share(uuid,text,text),public.cri_qb_revoke_share(uuid,uuid),public.cri_qb_share_review_queue(uuid,uuid,int) to authenticated;
commit;
