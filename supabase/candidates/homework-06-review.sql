-- HW-05 review, release and new immutable submission cycle. Candidate only.
create table cri_homework_private.reviews (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references cri_homework_private.submissions(id) on delete restrict,
 review_number integer not null default 1 check(review_number>0),
 grader_id uuid not null references auth.users(id) on delete restrict,
 revision integer not null default 1 check(revision>0),
 items jsonb not null check(jsonb_typeof(items)='array' and octet_length(items::text)<=1000000),
 feedback text not null default '' check(length(feedback)<=12000),
 correction_reason text check(length(correction_reason)<=12000),
 released_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 unique(submission_id,review_number)
);
alter table cri_homework_private.reviews enable row level security;
revoke all on cri_homework_private.reviews from public,anon,authenticated;
create function cri_homework_private.normalize_answer(t text) returns text language sql immutable set search_path='' as $$
 select lower(btrim(regexp_replace(normalize(t,NFKC),'[[:space:]]+',' ','g')))
$$;
create function cri_homework_private.accepted_credit(keys jsonb,v jsonb,l text) returns numeric language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='string' and length(cri_homework_private.normalize_answer(v#>>'{}'))>0 and exists(select 1 from jsonb_array_elements_text(keys->l) x where cri_homework_private.normalize_answer(x)=cri_homework_private.normalize_answer(v#>>'{}')) then 1 else 0 end
$$;
create function cri_homework_private.exercise_credit(b jsonb,v jsonb,l text) returns numeric language plpgsql immutable set search_path='' as $$
declare typ text:=b->>'type';hits integer;total integer;n numeric;expected numeric;tol numeric;eps numeric;
begin
 if v is null then return 0;end if;
 if typ='open' then return case when length(cri_homework_private.normalize_answer(v#>>'{}'))>0 then null else 0 end;
 elsif typ='completion' then return cri_homework_private.accepted_credit(b->'accepted',v,l);
 elsif typ in ('single','boolean') then return case when v=b->'correct'->0 then 1 else 0 end;
 elsif typ='multiple' then return case when jsonb_array_length(v)=jsonb_array_length(b->'correct') and v @> (b->'correct') then 1 else 0 end;
 elsif typ='ordering' then return case when v=b->'correct' then 1 else 0 end;
 elsif typ='matching' then return case when not exists(select 1 from jsonb_array_elements(b->'pairs') z where v->>(z.value->>'id') is distinct from z.value->>'answer') then 1 else 0 end;
 elsif typ='numeric' then
  if btrim(v#>>'{}') !~ '^[+-]?([0-9]+([.,][0-9]+)?|[.,][0-9]+)$' then return 0;end if;
  n:=replace(btrim(v#>>'{}'),',','.')::numeric;expected:=(b->>'expected')::numeric;tol:=(b->>'tolerance')::numeric;
  if abs(n)>1000000000000 then return 0;end if;
  -- Same boundary convention as the JS evaluator, including explicit zero tolerance.
  eps:=0.0000000000000004440892098500626*greatest(1,abs(n),abs(expected));
  return case when (tol=0 and n=expected) or (tol>0 and abs(n-expected)<=tol+eps) then 1 else 0 end;
 elsif typ='table-completion' then
  select count(*),count(*) filter(where cri_homework_private.accepted_credit(z.value->'accepted',v->(z.value->>'id'),l)=1) into total,hits from jsonb_array_elements(b->'rows') z;
  if exists(select 1 from jsonb_array_elements(b->'rows') z where not v ? (z.value->>'id') or length(cri_homework_private.normalize_answer(v->>(z.value->>'id')))=0) then return 0;end if;
  return case when b->'partialCredit'='true'::jsonb then hits::numeric/total when hits=total then 1 else 0 end;
 end if;
 raise exception using errcode='22023',message='unknown-exercise';
end $$;
create function cri_homework_private.staff_recipient(p_recipient uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;s cri_homework_private.submissions%rowtype;rv cri_homework_private.reviews%rowtype;doc jsonb;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id;
 select * into s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 if s.id is not null then
  select * into rv from cri_homework_private.reviews where submission_id=s.id order by review_number desc limit 1;
  select authored_document into doc from cri_homework_private.version_secrets where version_id=v.id;
 end if;
 return jsonb_build_object('id',r.id,'learnerId',r.learner_id,'state',r.state,'cycle',r.cycle,'revision',r.revision,'cancelled',a.cancelled,'withdrawn',v.withdrawn,'dueAt',cri_homework_private.effective_due(a,r),'document',doc,'submission',case when s.id is null then null else jsonb_build_object('id',s.id,'responses',s.response_snapshot,'language',s.language,'submittedAt',s.submitted_at) end,'review',case when rv.id is null then null else jsonb_build_object('id',rv.id,'revision',rv.revision,'items',rv.items,'feedback',rv.feedback,'releasedAt',rv.released_at,'reviewNumber',rv.review_number) end);
end $$;
create function cri_homework_private.staff_recipients(p_assignment uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a cri_homework_private.assignments%rowtype;result jsonb;
begin
 select * into a from cri_homework_private.assignments where id=p_assignment;
 if not found or cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'learnerId',r.learner_id,'displayName',coalesce(nullif(p.display_name,''),r.learner_id::text),'state',r.state,'revision',r.revision,'cycle',r.cycle,'dueAt',cri_homework_private.effective_due(a,r)) order by coalesce(p.display_name,''),r.id),'[]') into result
 from cri_homework_private.recipients r left join public.cri_profiles p on p.user_id=r.learner_id where r.assignment_id=a.id;
 return result;
end $$;
create function cri_homework_private.review_start(p_recipient uuid,p_expected integer,p_correction_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;s cri_homework_private.submissions%rowtype;rv cri_homework_private.reviews%rowtype;doc jsonb;b jsonb;items jsonb:='[]';maxp numeric;c numeric;review_no integer:=1;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from r.revision or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) or r.state not in ('SUBMITTED','GRADED') then perform cri_homework_private.conflict();end if;
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 if r.state='GRADED' then
  perform cri_homework_private.require(p_correction_reason is not null and length(btrim(p_correction_reason)) between 1 and 12000,'correction-reason-required');
  select * into strict rv from cri_homework_private.reviews where submission_id=s.id order by review_number desc limit 1;
  if rv.released_at is null then perform cri_homework_private.conflict();end if;
  review_no:=rv.review_number+1;items:=rv.items;
 else
  select authored_document into strict doc from cri_homework_private.version_secrets where version_id=s.version_id;
  for b in select x.block from jsonb_array_elements(doc->'steps') st cross join lateral jsonb_array_elements(st.value->'blocks') x(block) where x.block->>'type'<>'text' loop
   maxp:=case when doc->'scored'='true'::jsonb then (b->>'points')::numeric else 0 end;
   c:=cri_homework_private.exercise_credit(b,s.response_snapshot->(b->>'id'),s.language);
   items:=items||jsonb_build_array(jsonb_build_object('id',b->>'id','max',maxp,'points',c*maxp,'autoPoints',case when b->>'type'='open' then null else c*maxp end,'manual',b->>'type'='open','feedback','','overrideReason',''));
  end loop;
 end if;
 insert into cri_homework_private.reviews(submission_id,review_number,grader_id,items,feedback,correction_reason) values(s.id,review_no,(select auth.uid()),items,coalesce(rv.feedback,''),case when review_no>1 then p_correction_reason end) returning * into rv;
 update cri_homework_private.recipients set state='IN_REVIEW',revision=revision+1 where id=r.id;
 perform cri_homework_private.record_audit('review-started',rv.id,jsonb_build_object('submissionId',s.id,'reviewNumber',review_no));
 return cri_homework_private.staff_recipient(r.id);
end $$;
create function cri_homework_private.review_save(p_recipient uuid,p_review uuid,p_expected integer,p_items jsonb,p_feedback text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;rv cri_homework_private.reviews%rowtype;s cri_homework_private.submissions%rowtype;i jsonb;edit jsonb;result jsonb:='[]';pt numeric;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if r.state<>'IN_REVIEW' or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 select * into rv from cri_homework_private.reviews where id=p_review and submission_id=s.id for update;
 if not found or rv.released_at is not null or rv.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(jsonb_typeof(p_items)='array' and octet_length(p_items::text)<=1000000 and p_feedback is not null and length(p_feedback)<=12000,'invalid-review');
 perform cri_homework_private.require(jsonb_array_length(p_items)=jsonb_array_length(rv.items),'invalid-review-items');
 for i in select value from jsonb_array_elements(rv.items) loop
  perform cri_homework_private.require((select count(*) from jsonb_array_elements(p_items) z where z.value->>'id'=i->>'id')=1,'invalid-item');
  select value into edit from jsonb_array_elements(p_items) where value->>'id'=i->>'id';
  perform cri_homework_private.require(cri_homework_private.txt(edit->'feedback',12000,false) and cri_homework_private.txt(edit->'overrideReason',1000,false) and (edit->'points'='null'::jsonb and i->'manual'='true'::jsonb or cri_homework_private.number_between(edit->'points',0,(i->>'max')::numeric)),'invalid-grade');
  pt:=(edit->>'points')::numeric;
  if i->'manual'='false'::jsonb and pt is distinct from (i->>'autoPoints')::numeric then perform cri_homework_private.require(length(btrim(edit->>'overrideReason'))>0,'override-reason-required');end if;
  result:=result||jsonb_build_array(i||jsonb_build_object('points',pt,'feedback',edit->>'feedback','overrideReason',edit->>'overrideReason'));
 end loop;
 update cri_homework_private.reviews set items=result,feedback=p_feedback,revision=revision+1,grader_id=(select auth.uid()) where id=rv.id returning * into rv;
 perform cri_homework_private.record_audit('review-saved',rv.id,jsonb_build_object('revision',rv.revision));
 return cri_homework_private.staff_recipient(r.id);
end $$;
create function cri_homework_private.review_release(p_recipient uuid,p_review uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;s cri_homework_private.submissions%rowtype;rv cri_homework_private.reviews%rowtype;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if r.state<>'IN_REVIEW' or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 select * into rv from cri_homework_private.reviews where id=p_review and submission_id=s.id for update;
 if not found or rv.released_at is not null or rv.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(not exists(select 1 from jsonb_array_elements(rv.items) z where jsonb_typeof(z.value->'points') is distinct from 'number'),'incomplete-review');
 update cri_homework_private.reviews set released_at=clock_timestamp(),revision=revision+1,grader_id=(select auth.uid()) where id=rv.id;
 update cri_homework_private.recipients set state='GRADED',revision=revision+1 where id=r.id;
 perform cri_homework_private.record_audit('review-released',rv.id);
 return cri_homework_private.staff_recipient(r.id);
end $$;
create function cri_homework_private.recipient_return(p_recipient uuid,p_expected integer,p_reason text,p_due timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;s cri_homework_private.submissions%rowtype;ts timestamptz:=clock_timestamp();
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if r.revision is distinct from p_expected or r.state not in ('SUBMITTED','IN_REVIEW','GRADED') or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(p_reason is not null and length(btrim(p_reason)) between 1 and 12000 and p_due is not null and isfinite(p_due) and p_due>ts and r.cycle<1000,'invalid-return');
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 update cri_homework_private.recipients set cycle=cycle+1,state='RETURNED_FOR_REVISION',revision=revision+1,responses=s.response_snapshot,due_override=p_due,revision_reason=p_reason,reopened_at=ts,last_save_op=null,last_save_expected=null,updated_at=ts where id=r.id returning * into r;
 perform cri_homework_private.record_audit('revision-requested',r.id,jsonb_build_object('priorSubmission',s.id,'cycle',r.cycle,'dueAt',p_due));
 return jsonb_build_object('id',r.id,'state',r.state,'revision',r.revision,'cycle',r.cycle,'dueAt',p_due);
end $$;
create function cri_homework_private.learner_history(p_recipient uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;result jsonb;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('receipt',cri_homework_private.receipt(s),'responses',case when a.cancelled or v.withdrawn then null else s.response_snapshot end,'review',case when a.cancelled or v.withdrawn or rv.id is null then null else jsonb_build_object('id',rv.id,'reviewNumber',rv.review_number,'releasedAt',rv.released_at,'feedback',rv.feedback,'items',(select jsonb_agg(jsonb_build_object('id',z.value->'id','points',z.value->'points','max',z.value->'max','feedback',z.value->'feedback')) from jsonb_array_elements(rv.items) z)) end) order by s.cycle),'[]') into result
 from cri_homework_private.submissions s join cri_homework_private.versions v on v.id=s.version_id
 left join lateral(select * from cri_homework_private.reviews where submission_id=s.id and released_at is not null order by review_number desc limit 1) rv on true where s.recipient_id=r.id;
 return result;
end $$;

-- Assignment selector: only active enrolled learners and course-event metadata, scoped by edition.
create function cri_homework_private.assignment_options(p_edition uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.cri_course_editions%rowtype;roster jsonb;events jsonb;
begin
 if cri_homework_private.is_staff(p_edition) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict e from public.cri_course_editions where id=p_edition;
 select coalesce(jsonb_agg(jsonb_build_object('id',n.user_id,'displayName',coalesce(nullif(p.display_name,''),n.user_id::text)) order by coalesce(p.display_name,''),n.user_id),'[]') into roster
 from public.cri_course_enrollments n join public.cri_memberships m on m.user_id=n.user_id and m.organization_id=e.organization_id and m.role='learner' and m.active left join public.cri_profiles p on p.user_id=n.user_id where n.edition_id=e.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'date',c.event_date,'start',c.start_time,'type',c.type) order by c.event_date desc,c.start_time desc,c.id),'[]') into events
 from (select * from public.cri_calendar_events where edition_id=e.id and type in ('lesson','practice','exam') order by event_date desc,start_time desc,id limit 500) c;
 return jsonb_build_object('roster',roster,'events',events);
end $$;
create function cri_homework_private.admin_editions(p_course text,p_course_version integer) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'organizationId',e.organization_id) order by e.title,e.id),'[]')
 from public.cri_course_editions e where e.course_id=p_course and e.course_version=p_course_version and cri_schedule_private.member(e.organization_id,array['admin'])
$$;
