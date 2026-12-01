-- TW-06: search across all own questions, replace a share atomically, read own completed history.
CREATE OR REPLACE FUNCTION cri_question_private.search_course_bank(p_course uuid, p_query text, p_after uuid, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not exists(
  select 1 from public.cri_courses c where c.id=p_course and c.archived_at is null and cri_schedule_private.course_staff(c.organization_id,c.course_id))
 then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_query is null or length(p_query)>200 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select q.id,jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'courseType',q.course_type,'legacyId',q.legacy_id,'authorId',q.author_id,'groupId',q.group_id,'objectiveId',r.objective_id,'source',r.source_ref,'format',r.format,'difficulty',r.difficulty,'topics',cri_question_private.revision_topics(r.id),
   'canAuthorize',q.custodian_id=auth.uid() and c.owner_id=auth.uid() and c.type_code=q.course_type and q.purpose='practice',
   'sharedRevisionId',sh.revision_id,'pendingRequestId',a.id,'pendingRevisionId',a.revision_id,
   'visibility',case when q.purpose='reserved' then 'reserved' when sh.revision_id=r.id then 'shared' else 'private' end,'payload',r.content||s.answer_key) as row
  from cri_question_private.questions q join public.cri_courses c on c.id=q.origin_course_uid
  join lateral(select * from cri_question_private.question_revisions r where r.question_id=q.id order by r.revision desc limit 1) r on true
  join cri_question_private.question_solutions s on s.revision_id=r.id
  left join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  left join cri_question_private.question_share_requests a on a.question_id=q.id and a.status='submitted'
  where q.origin_course_uid=p_course and q.archived_at is null and (p_after is null or q.id>p_after) and (btrim(p_query)='' or strpos(lower(r.content->'prompt'->>'it'),lower(btrim(p_query)))>0 or strpos(lower(r.content->'prompt'->>'en'),lower(btrim(p_query)))>0) order by q.id limit p_limit
 ) x;
 return result;
end $function$
;

create function public.cri_qb_search_course_bank(p_course uuid,p_query text,p_after uuid,p_limit int) returns jsonb language sql stable security invoker set search_path='' as $$select cri_question_private.search_course_bank(p_course,p_query,p_after,p_limit)$$;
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
 -- Explicitly sharing the current revision replaces the old share atomically.
 update cri_question_private.question_shares set revoked_at=now() where question_id=q.id and revoked_at is null;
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
end $function$
;

create function cri_question_private.practice_history(p_edition uuid,p_before timestamptz,p_before_id uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 50 or (p_before is null)<>(p_before_id is null) then raise exception 'question_attempt_invalid' using errcode='22023';end if;
 return coalesce((select jsonb_agg(x.row order by x.finished_at desc,x.id desc) from (
 select a.id,a.finished_at,jsonb_build_object('id',a.id,'mode',a.mode,'finishedAt',a.finished_at,'itemCount',a.item_count,'correctCount',(select count(*) from cri_question_private.quiz_answers ans where ans.attempt_id=a.id and ans.is_correct=true)) row
 from cri_question_private.quiz_attempts a where a.user_id=auth.uid() and a.edition_id=p_edition and a.status='finished' and (p_before is null or (a.finished_at,a.id)<(p_before,p_before_id))
 order by a.finished_at desc,a.id desc limit p_limit
 ) x),'[]'::jsonb);
end $$;
create function public.cri_qb_practice_history(p_edition uuid,p_before timestamptz,p_before_id uuid,p_limit int) returns jsonb language sql stable security invoker set search_path='' as $$select cri_question_private.practice_history(p_edition,p_before,p_before_id,p_limit)$$;
revoke all on function cri_question_private.search_course_bank(uuid,text,uuid,int),public.cri_qb_search_course_bank(uuid,text,uuid,int),cri_question_private.practice_history(uuid,timestamptz,uuid,int),public.cri_qb_practice_history(uuid,timestamptz,uuid,int) from public,anon,authenticated;
grant execute on function cri_question_private.search_course_bank(uuid,text,uuid,int),public.cri_qb_search_course_bank(uuid,text,uuid,int),cri_question_private.practice_history(uuid,timestamptz,uuid,int),public.cri_qb_practice_history(uuid,timestamptz,uuid,int) to authenticated;
