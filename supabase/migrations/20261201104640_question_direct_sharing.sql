-- DEC-023: direct opt-in sharing by custodian/owner, retaining historical share receipts.
-- Do not publish any existing row automatically.
alter table cri_question_private.question_shares drop constraint question_shares_check;
CREATE OR REPLACE FUNCTION cri_question_private.share_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare q cri_question_private.questions;
begin
 select * into q from cri_question_private.questions where id=new.question_id;
 if not found or q.purpose<>'practice' or q.archived_at is not null or q.custodian_id<>new.authorized_by
 or (new.approved_by=new.authorized_by and (auth.uid() is distinct from new.authorized_by or not exists(select 1 from public.cri_courses c where c.id=q.origin_course_uid and c.owner_id=new.authorized_by and c.archived_at is null and c.type_code=q.course_type)))
 or (new.approved_by<>new.authorized_by and (new.approved_by is not distinct from q.author_id
 or exists(select 1 from cri_question_private.question_revisions rv where rv.id=new.revision_id and rv.authored_by=new.approved_by)
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.approved_by and m.active and m.role in ('admin','reviewer'))))
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.authorized_by and m.active and m.role in ('teacher','admin'))
 then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_solutions s where s.revision_id=new.revision_id) then raise exception 'question_solution_missing' using errcode='22023';end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION cri_question_private.share_direct(p_question uuid, p_revision uuid, p_confirm_rights boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q cri_question_private.questions;c public.cri_courses;rid uuid;sid uuid;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or p_confirm_rights is distinct from true then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question for update;
 if not found or q.archived_at is not null or q.purpose<>'practice' or q.custodian_id<>auth.uid() then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=q.origin_course_uid and archived_at is null;
 if not found or c.owner_id<>auth.uid() or c.type_code<>q.course_type or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id where r.id=p_revision and r.question_id=q.id and (r.format='legacy-single' or (r.format='assessment-v1' and cri_question_private.valid_advanced_payload((r.content-'id'-'concept'-'moduleId')||s.answer_key))) and r.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id)) then raise exception 'question_revision_conflict' using errcode='40001';end if;
 select id into sid from cri_question_private.question_shares where question_id=q.id and revision_id=p_revision and revoked_at is null;
 if found then return sid;end if;
 if exists(select 1 from cri_question_private.question_shares where question_id=q.id and revoked_at is null) then raise exception 'question_already_shared' using errcode='55000';end if;
 -- A legacy pending request is not published until the owner explicitly calls this RPC.
 select id into rid from cri_question_private.question_share_requests where question_id=q.id and revision_id=p_revision and organization_id=c.organization_id and requested_by=auth.uid() and status='submitted' for update;
 if not found then
  insert into cri_question_private.question_share_requests(question_id,revision_id,organization_id,requested_by)
  values(q.id,p_revision,c.organization_id,auth.uid()) returning id into rid;
 end if;
 insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by)
 values(q.id,p_revision,auth.uid(),auth.uid()) returning id into sid;
 update cri_question_private.question_share_requests set status='approved',decided_by=auth.uid(),decided_at=now(),note='DEC-023 direct publication',share_id=sid where id=rid;
 return sid;
end $function$;

create function public.cri_qb_share_direct(p_question uuid,p_revision uuid,p_confirm_rights boolean) returns uuid language sql set search_path='' as $$ select cri_question_private.share_direct(p_question,p_revision,p_confirm_rights) $$;
revoke all on function cri_question_private.share_direct(uuid,uuid,boolean),public.cri_qb_share_direct(uuid,uuid,boolean) from public,anon;
grant execute on function cri_question_private.share_direct(uuid,uuid,boolean),public.cri_qb_share_direct(uuid,uuid,boolean) to authenticated;
