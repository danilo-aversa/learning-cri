-- Preserve exact immutable release questions; validate only active course languages at import.
CREATE OR REPLACE FUNCTION cri_question_private.import_version(p_version uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v public.cri_course_versions;c public.cri_courses;rec record;qr cri_question_private.questions;
 rev_id uuid;obj_id uuid;concept jsonb;src jsonb;src_key text;digest text;n integer:=0;links integer:=0;old cri_question_private.import_receipts;next_revision integer;adopt cri_question_private.question_adoptions;source_content jsonb;source_answer jsonb;new_source jsonb;new_answer jsonb;
begin
 select * into v from public.cri_course_versions where id=p_version for share;
 if not found then raise exception 'question_import_version_missing';end if;
 select * into c from public.cri_courses where organization_id=v.organization_id and course_id=v.course_id for share;
 if not found then raise exception 'question_import_course_missing';end if;
 perform pg_advisory_xact_lock(hashtextextended('question-bank:'||c.id::text,0));
 perform 1 from public.cri_course_units where version_id=p_version order by position for share;
 select encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(u.position,u.lesson_id,u.lesson,u.reader,u.concepts,u.questions,u.sources) order by u.position),'[]'::jsonb)::text,'UTF8')),'hex')
 into digest from public.cri_course_units u where u.version_id=p_version;
 select * into old from cri_question_private.import_receipts where version_id=p_version;
 if found then
  if old.source_digest<>digest then raise exception 'question_import_source_changed' using errcode='40001';end if;
  return old.question_count;
 end if;
 if (select count(*) from public.cri_course_units where version_id=p_version)<>v.unit_count then raise exception 'question_import_incomplete_version';end if;
 for rec in select u.position,q.value as q from public.cri_course_units u cross join lateral jsonb_array_elements(u.questions) q where u.version_id=p_version order by u.position,q.value->>'id' loop
  if jsonb_typeof(rec.q) is distinct from 'object' or coalesce(rec.q->>'id','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'
   or exists(select 1 from jsonb_array_elements_text(coalesce(v.course_info->'languages','["it","en"]'::jsonb)) l(lang) where coalesce(btrim(rec.q->'prompt'->>l.lang),'')='')
   or jsonb_typeof(rec.q->'options') is distinct from 'array' or jsonb_array_length(rec.q->'options') not between 2 and 8
   or coalesce(rec.q->>'correct','') !~ '^[0-7]$' or (rec.q->>'correct')::integer>=jsonb_array_length(rec.q->'options')
   or exists(select 1 from jsonb_array_elements(rec.q->'options') o cross join jsonb_array_elements_text(coalesce(v.course_info->'languages','["it","en"]'::jsonb)) l(lang) where coalesce(btrim(o->>l.lang),'')='')
   then raise exception 'question_import_invalid_payload';end if;
  if exists(select 1 from cri_question_private.course_question_revisions x where x.version_id=p_version and x.legacy_id=rec.q->>'id') then raise exception 'question_import_duplicate_id';end if;
  -- An adopted alias is a permanent authorization and exact source revision.
  -- The local concept/module may differ, but pedagogical content cannot.
  if (rec.q->>'id') like 'qb-adopt-%' then
   select * into adopt from cri_question_private.question_adoptions where destination_course_uid=c.id and alias=rec.q->>'id';
   if not found or adopt.course_type<>c.type_code or adopt.module_id is distinct from rec.q->>'moduleId' or adopt.concept_id is distinct from rec.q->>'concept' then raise exception 'question_adoption_missing' using errcode='22023';end if;
   select r.content,s.answer_key into strict source_content,source_answer from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id where r.id=adopt.source_revision_id and r.question_id=adopt.source_question_id;
   if (rec.q-'id'-'concept'-'moduleId') is distinct from ((source_content||source_answer)-'id'-'concept'-'moduleId') then raise exception 'question_adoption_modified' using errcode='22023';end if;
   select * into strict qr from cri_question_private.questions where id=adopt.source_question_id and course_type=c.type_code and purpose='practice';
   rev_id:=adopt.source_revision_id;
  else
   select value into strict concept from public.cri_course_units u cross join lateral jsonb_array_elements(u.concepts) where u.version_id=p_version and value->>'id'=rec.q->>'concept';
   src_key:=concept->>'source';
   select distinct u.sources->src_key into strict src from public.cri_course_units u where u.version_id=p_version and u.sources ? src_key;
   insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title)
    values(c.type_code,c.id,concept->>'id',concept->'title') on conflict(origin_course_uid,legacy_key) do nothing;
   select id into strict obj_id from cri_question_private.question_objectives where origin_course_uid=c.id and legacy_key=concept->>'id' and course_type=c.type_code;
   insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,legacy_id,purpose)
    values(c.type_code,c.id,c.owner_id,rec.q->>'id','practice') on conflict(origin_course_uid,legacy_id) do nothing;
   select * into strict qr from cri_question_private.questions where origin_course_uid=c.id and legacy_id=rec.q->>'id' and course_type=c.type_code and purpose='practice' for update;
   new_source:=jsonb_build_object('key',src_key,'source',src,'concept',concept);
   new_answer:=jsonb_build_object('correct',rec.q->'correct')||case when rec.q ? 'explanation' then jsonb_build_object('explanation',rec.q->'explanation') else '{}'::jsonb end;
   -- Reuse an identical revision rather than generating artificial revisions
   -- every time a course is republished. An old release cannot supersede
   -- a newer teacher-authored revision merely by reimporting old content.
   select r.id into rev_id from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id
    where r.question_id=qr.id and r.format='legacy-single' and r.content=(rec.q-'correct'-'explanation')
     and r.objective_id=obj_id and r.source_ref=new_source and s.answer_key=new_answer order by r.revision desc limit 1;
   if not found then
    select coalesce(max(revision),0)+1 into next_revision from cri_question_private.question_revisions where question_id=qr.id;
    insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref)
     values(qr.id,c.type_code,next_revision,'legacy-single',rec.q-'correct'-'explanation',obj_id,new_source) returning id into rev_id;
    insert into cri_question_private.question_solutions(revision_id,answer_key) values(rev_id,new_answer);
   end if;
  end if;
  insert into cri_question_private.course_question_revisions(version_id,legacy_id,question_id,revision_id,storage_position)
   values(p_version,rec.q->>'id',qr.id,rev_id,rec.position);
  n:=n+1;
 end loop;
 -- The storage unit is not necessarily the lesson that actually uses a question.
 -- Pin real references in Reader steps (including recoveries) and legacy blocks.
 for rec in
  select u.lesson_id,'reader/'||s.ord||'/checkpoint' as path,s.value->>'question' as qid
   from public.cri_course_units u cross join lateral jsonb_array_elements(u.reader->'steps') with ordinality s(value,ord) where u.version_id=p_version and s.value->>'question' is not null
  union all
  select u.lesson_id,'reader/'||s.ord||'/recovery',s.value->'recovery'->>'question'
   from public.cri_course_units u cross join lateral jsonb_array_elements(u.reader->'steps') with ordinality s(value,ord) where u.version_id=p_version and s.value->'recovery'->>'question' is not null
  union all
  select u.lesson_id,'reader/'||s.ord||'/final/'||a.ord,a.value
   from public.cri_course_units u cross join lateral jsonb_array_elements(u.reader->'steps') with ordinality s(value,ord) cross join lateral jsonb_array_elements_text(coalesce(s.value->'questions','[]'::jsonb)) with ordinality a(value,ord) where u.version_id=p_version
  union all
  select u.lesson_id,'legacy/'||b.ord,b.value->>'ref'
   from public.cri_course_units u cross join lateral jsonb_array_elements(u.lesson->'blocks') with ordinality b(value,ord) where u.version_id=p_version and b.value->>'type'='question'
 loop
  select revision_id into strict rev_id from cri_question_private.course_question_revisions where version_id=p_version and legacy_id=rec.qid;
  insert into cri_question_private.lesson_questions(version_id,lesson_id,reference_path,legacy_id,revision_id) values(p_version,rec.lesson_id,rec.path,rec.qid,rev_id);
  links:=links+1;
 end loop;
 insert into cri_question_private.import_receipts(version_id,source_digest,question_count,link_count) values(p_version,digest,n,links);
 return n;
end $function$
;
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
 -- Private imported monolingual questions retain exact source content; the shared pool still requires both locales.
 if exists(select 1 from cri_question_private.question_revisions r where r.id=p_revision and r.format='legacy-single' and (not cri_question_private.valid_bilingual(r.content->'prompt',4000) or not cri_question_private.valid_labels(r.content->'options'))) then raise exception 'question_share_requires_translations' using errcode='22023';end if;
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
