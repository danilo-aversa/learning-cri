begin;
-- Independent review also excludes the author of the precise revision.
create or replace function cri_question_private.share_guard() returns trigger language plpgsql set search_path='' as $$
declare q cri_question_private.questions;
begin
 select * into q from cri_question_private.questions where id=new.question_id;
 if not found or q.purpose<>'practice' or q.archived_at is not null or q.custodian_id<>new.authorized_by
 or new.approved_by is not distinct from q.author_id
 or exists(select 1 from cri_question_private.question_revisions rv where rv.id=new.revision_id and rv.authored_by=new.approved_by)
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.approved_by and m.active and m.role in ('admin','reviewer'))
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.authorized_by and m.active and m.role in ('teacher','admin'))
 then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_solutions s where s.revision_id=new.revision_id) then raise exception 'question_solution_missing' using errcode='22023';end if;
 return new;
end $$;
create or replace function cri_question_private.review_share(p_request uuid,p_decision text,p_note text) returns uuid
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
  if not cri_schedule_private.member(r.organization_id,array['admin','reviewer']) or auth.uid()=r.requested_by or auth.uid()=q.custodian_id or auth.uid() is not distinct from q.author_id or exists(select 1 from cri_question_private.question_revisions rv where rv.id=r.revision_id and rv.authored_by=auth.uid()) then raise exception 'question_share_forbidden' using errcode='42501';end if;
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
create or replace function cri_question_private.share_review_queue(p_org uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.member(p_org,array['admin','reviewer']) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select a.id,jsonb_build_object('id',a.id,'questionId',q.id,'revisionId',r.id,'courseType',q.course_type,'revision',r.revision,'requestedBy',a.requested_by,'requestedAt',a.requested_at,
   'canDecide',auth.uid()<>a.requested_by and auth.uid()<>q.custodian_id and auth.uid() is distinct from q.author_id and auth.uid() is distinct from r.authored_by,
   'payload',r.content||s.answer_key,'source',r.source_ref) as row
  from cri_question_private.question_share_requests a join cri_question_private.questions q on q.id=a.question_id
  join cri_question_private.question_revisions r on r.id=a.revision_id join cri_question_private.question_solutions s on s.revision_id=r.id
  where a.organization_id=p_org and a.status='submitted' and (p_after is null or a.id>p_after) order by a.id limit p_limit
 ) x;
 return result;
end $$;

commit;
