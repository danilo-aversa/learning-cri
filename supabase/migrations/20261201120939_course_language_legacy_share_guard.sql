-- Enforce the same translation requirement on retained legacy sharing endpoints.
CREATE OR REPLACE FUNCTION cri_question_private.request_share(p_question uuid, p_revision uuid, p_confirm_rights boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q cri_question_private.questions;c public.cri_courses;rid uuid;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or p_confirm_rights is distinct from true then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question for update;
 if not found or q.archived_at is not null or q.purpose<>'practice' or q.custodian_id<>auth.uid() then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=q.origin_course_uid and archived_at is null;
 if not found or c.owner_id<>auth.uid() or c.type_code<>q.course_type or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id where r.id=p_revision and r.question_id=q.id and (r.format='legacy-single' or (r.format='assessment-v1' and cri_question_private.valid_advanced_payload((r.content-'id'-'concept'-'moduleId')||s.answer_key))) and r.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id)) then raise exception 'question_revision_conflict' using errcode='40001';end if;
 if exists(select 1 from cri_question_private.question_revisions rv where rv.id=p_revision and rv.format='legacy-single' and (not cri_question_private.valid_bilingual(rv.content->'prompt',4000) or not cri_question_private.valid_labels(rv.content->'options'))) then raise exception 'question_share_requires_translations' using errcode='22023';end if;
  if exists(select 1 from cri_question_private.question_shares where question_id=q.id and revoked_at is null) then raise exception 'question_already_shared' using errcode='55000';end if;
 insert into cri_question_private.question_share_requests(question_id,revision_id,organization_id,requested_by)
 values(q.id,p_revision,c.organization_id,auth.uid()) returning id into rid;
 return rid;
end $function$
;
CREATE OR REPLACE FUNCTION cri_question_private.review_share(p_request uuid, p_decision text, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   or not exists(select 1 from cri_question_private.question_revisions rv where rv.id=r.revision_id and rv.question_id=q.id and (rv.format='legacy-single' or (rv.format='assessment-v1' and exists(select 1 from cri_question_private.question_solutions sol where sol.revision_id=rv.id and cri_question_private.valid_advanced_payload((rv.content-'id'-'concept'-'moduleId')||sol.answer_key)))) and rv.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id))
   then raise exception 'question_revision_conflict' using errcode='40001';end if;
  if exists(select 1 from cri_question_private.question_revisions rv where rv.id=r.revision_id and rv.format='legacy-single' and (not cri_question_private.valid_bilingual(rv.content->'prompt',4000) or not cri_question_private.valid_labels(rv.content->'options'))) then raise exception 'question_share_requires_translations' using errcode='22023';end if;
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by,authorized_at)
   values(q.id,r.revision_id,r.requested_by,auth.uid(),r.requested_at) returning id into sid;
 end if;
 update cri_question_private.question_share_requests set status=p_decision,decided_by=auth.uid(),decided_at=now(),note=coalesce(p_note,''),share_id=sid where id=r.id;
 return r.id;
end $function$
;
