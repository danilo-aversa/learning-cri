-- HW-05 candidate: authoritative response persistence and immutable submissions; no real learner onboarding.
create function cri_homework_private.effective_due(a cri_homework_private.assignments,r cri_homework_private.recipients)
returns timestamptz language sql immutable set search_path='' as $$select coalesce(r.due_override,a.due_at)$$;
create function cri_homework_private.effective_late(a cri_homework_private.assignments,r cri_homework_private.recipients)
returns timestamptz language sql immutable set search_path='' as $$select case when r.cycle>1 then cri_homework_private.effective_due(a,r) when a.late_until is null then null else greatest(a.late_until,cri_homework_private.effective_due(a,r)) end$$;
create function cri_homework_private.receipt(s cri_homework_private.submissions)
returns jsonb language sql immutable set search_path='' as $$select jsonb_build_object('id',s.id,'versionId',s.version_id,'cycle',s.cycle,'submittedAt',s.submitted_at,'late',s.late,'state','SUBMITTED')$$;
create function cri_homework_private.check_window(a cri_homework_private.assignments,r cri_homework_private.recipients,p_now timestamptz)
returns void language plpgsql set search_path='' as $$
declare due timestamptz;late_until timestamptz;
begin
 if a.cancelled or r.state not in ('ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION') or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 if p_now<greatest(a.available_at,coalesce(r.reopened_at,a.available_at)) then raise exception using errcode='22023',message='not-available';end if;
 due:=cri_homework_private.effective_due(a,r);late_until:=cri_homework_private.effective_late(a,r);
 if due is not null and p_now>due and (r.cycle>1 or not a.allow_late or (late_until is not null and p_now>late_until)) then raise exception using errcode='22023',message='deadline-passed';end if;
end $$;

create function cri_homework_private.learner_list(p_course text,p_course_version integer)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'assignmentId',a.id,'versionId',v.id,'version',v.version,'title',case when v.withdrawn then 'Withdrawn' else v.learner_document->>'title' end,'editionId',e.id,'editionTitle',e.title,'eventId',a.event_id,'availableAt',greatest(a.available_at,coalesce(r.reopened_at,a.available_at)),'dueAt',cri_homework_private.effective_due(a,r),'allowLate',(a.allow_late and r.cycle=1),'lateUntil',cri_homework_private.effective_late(a,r),'state',case when v.withdrawn then 'WITHDRAWN' when a.cancelled then 'CANCELLED' else r.state end,'revision',r.revision) order by cri_homework_private.effective_due(a,r) nulls last,r.id),'[]'::jsonb)
 from cri_homework_private.recipients r join cri_homework_private.assignments a on a.id=r.assignment_id
 join cri_homework_private.versions v on v.id=a.version_id join public.cri_course_editions e on e.id=a.edition_id
 where r.learner_id=(select auth.uid()) and r.state<>'REVOKED' and e.course_id=p_course and e.course_version=p_course_version and cri_homework_private.is_learner(e.id,r.learner_id)
$$;
create function cri_homework_private.learner_get(p_recipient uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;s cri_homework_private.submissions%rowtype;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id;
 select * into s from cri_homework_private.submissions where recipient_id=r.id order by cycle desc limit 1;
 if a.cancelled or v.withdrawn then
  return jsonb_build_object('id',r.id,'assignmentId',a.id,'state',case when v.withdrawn then 'WITHDRAWN' else 'CANCELLED' end,'receipt',case when s.id is null then null else cri_homework_private.receipt(s) end);
 end if;
 if statement_timestamp()<greatest(a.available_at,coalesce(r.reopened_at,a.available_at)) then raise exception using errcode='22023',message='not-available';end if;
 return jsonb_build_object('id',r.id,'assignmentId',a.id,'versionId',v.id,'document',v.learner_document,'state',r.state,'revision',r.revision,'responses',r.responses,'serverNow',statement_timestamp(),'cycle',r.cycle,'revisionReason',r.revision_reason,'availableAt',greatest(a.available_at,coalesce(r.reopened_at,a.available_at)),'dueAt',cri_homework_private.effective_due(a,r),'allowLate',(a.allow_late and r.cycle=1),'lateUntil',cri_homework_private.effective_late(a,r),'receipt',case when s.id is null then null else cri_homework_private.receipt(s) end);
end $$;
create function cri_homework_private.responses_save(p_recipient uuid,p_expected integer,p_responses jsonb,p_op uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;ts timestamptz;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id for share;
 perform cri_homework_private.require(p_op is not null and p_expected>=0,'invalid-request');
 if r.last_save_op=p_op then
  if r.state='IN_PROGRESS' and not a.cancelled and not v.withdrawn and r.last_save_expected=p_expected and r.responses=p_responses then return jsonb_build_object('id',r.id,'revision',r.revision,'state',r.state,'savedAt',r.updated_at);end if;
  perform cri_homework_private.conflict();
 end if;
 if r.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 ts:=clock_timestamp();perform cri_homework_private.check_window(a,r,ts);
 perform cri_homework_private.validate_responses(v.learner_document,p_responses,false);
 update cri_homework_private.recipients set responses=p_responses,state='IN_PROGRESS',revision=revision+1,last_save_op=p_op,last_save_expected=p_expected,updated_at=ts where id=p_recipient returning * into r;
 return jsonb_build_object('id',r.id,'revision',r.revision,'state',r.state,'savedAt',r.updated_at);
end $$;
create function cri_homework_private.submission_create(p_recipient uuid,p_expected integer,p_op uuid,p_language text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;s cri_homework_private.submissions%rowtype;ts timestamptz;due timestamptz;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 perform cri_homework_private.require(p_op is not null and p_expected>=0 and p_language in ('it','en'),'invalid-request');
 select * into s from cri_homework_private.submissions where recipient_id=r.id and op_id=p_op;
 if found then
  if s.cycle=r.cycle and s.expected_revision=p_expected and s.language=p_language then return cri_homework_private.receipt(s);end if;
  perform cri_homework_private.conflict();
 end if;
 if r.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id for share;
 ts:=clock_timestamp();perform cri_homework_private.check_window(a,r,ts);
 perform cri_homework_private.validate_responses(v.learner_document,r.responses,true);
 due:=cri_homework_private.effective_due(a,r);
 insert into cri_homework_private.submissions(recipient_id,version_id,op_id,expected_revision,response_snapshot,policy_snapshot,language,submitted_at,late,cycle)
 values(r.id,a.version_id,p_op,p_expected,r.responses,jsonb_build_object('availableAt',greatest(a.available_at,coalesce(r.reopened_at,a.available_at)),'dueAt',due,'allowLate',(a.allow_late and r.cycle=1),'lateUntil',cri_homework_private.effective_late(a,r)),p_language,ts,coalesce(ts>due,false),r.cycle) returning * into s;
 update cri_homework_private.recipients set state='SUBMITTED',revision=revision+1,updated_at=ts where id=r.id;
 perform cri_homework_private.record_audit('submission-created',s.id,jsonb_build_object('recipientId',r.id,'versionId',a.version_id));
 return cri_homework_private.receipt(s);
end $$;
create function cri_homework_private.recipient_extend(p_recipient uuid,p_expected integer,p_due timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;old_due timestamptz;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from r.revision or a.cancelled or r.state not in ('ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION') then perform cri_homework_private.conflict();end if;
 old_due:=cri_homework_private.effective_due(a,r);
 perform cri_homework_private.require(old_due is not null and p_due is not null and isfinite(p_due) and p_due>old_due and p_due>clock_timestamp(),'invalid-extension');
 update cri_homework_private.recipients set due_override=p_due,revision=revision+1,last_save_op=null,last_save_expected=null,updated_at=clock_timestamp() where id=r.id returning * into r;
 perform cri_homework_private.record_audit('recipient-extended',r.id,jsonb_build_object('previousDueAt',old_due,'dueAt',p_due));
 return jsonb_build_object('id',r.id,'revision',r.revision,'dueAt',p_due);
end $$;
create function cri_homework_private.assignment_cancel(p_assignment uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare a cri_homework_private.assignments%rowtype;
begin
 select * into a from cri_homework_private.assignments where id=p_assignment for update;
 if not found or cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from a.revision or a.cancelled then perform cri_homework_private.conflict();end if;
 update cri_homework_private.assignments set cancelled=true,revision=revision+1 where id=a.id returning * into a;
 perform cri_homework_private.record_audit('assignment-cancelled',a.id);
 return jsonb_build_object('id',a.id,'revision',a.revision,'cancelled',true);
end $$;
create function cri_homework_private.staff_assignments(p_edition uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if cri_homework_private.is_staff(p_edition) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'revision',a.revision,'title',case when v.withdrawn then 'Withdrawn' else v.learner_document->>'title' end,'versionId',v.id,'version',v.version,'availableAt',a.available_at,'dueAt',a.due_at,'cancelled',a.cancelled,'recipientCount',(select count(*) from cri_homework_private.recipients r where r.assignment_id=a.id),'submittedCount',(select count(*) from cri_homework_private.recipients r where r.assignment_id=a.id and r.state in ('SUBMITTED','IN_REVIEW','GRADED'))) order by a.created_at desc,a.id),'[]'::jsonb) into result
 from cri_homework_private.assignments a join cri_homework_private.versions v on v.id=a.version_id where a.edition_id=p_edition;
 return result;
end $$;
