-- QB-10: Classroom must use the exact revisions pinned to the published lesson.
-- This endpoint is a staff-only integrity preflight, not a shared question draw.
begin;
create function cri_question_private.classroom_manifest(p_version uuid,p_lesson text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v public.cri_course_versions;u public.cri_course_units;refs jsonb;items jsonb;ref record;pin cri_question_private.lesson_questions;q jsonb;r cri_question_private.question_revisions;sol cri_question_private.question_solutions;
begin
 select * into v from public.cri_course_versions where id=p_version and status='published';
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.active_course_staff(v.organization_id,v.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into u from public.cri_course_units where version_id=p_version and lesson_id=p_lesson;
 if not found then raise exception 'question_classroom_lesson_missing' using errcode='22023';end if;
 if not exists(select 1 from cri_question_private.import_receipts where version_id=p_version) then
  if exists(select 1 from cri_schedule_private.course_release_receipts where version_id=p_version) then raise exception 'question_classroom_pin_missing' using errcode='40001';end if;
  return jsonb_build_object('versionId',p_version,'lessonId',p_lesson,'status','legacy','items','[]'::jsonb);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('path',x.path,'legacyId',x.qid) order by x.path),'[]'::jsonb) into refs from (
  select 'reader/'||s.ord||'/checkpoint' as path,s.value->>'question' as qid from jsonb_array_elements(u.reader->'steps') with ordinality s(value,ord) where s.value->>'question' is not null
  union all
  select 'reader/'||s.ord||'/recovery',s.value->'recovery'->>'question' from jsonb_array_elements(u.reader->'steps') with ordinality s(value,ord) where s.value->'recovery'->>'question' is not null
  union all
  select 'reader/'||s.ord||'/final/'||a.ord,a.value from jsonb_array_elements(u.reader->'steps') with ordinality s(value,ord) cross join lateral jsonb_array_elements_text(coalesce(s.value->'questions','[]'::jsonb)) with ordinality a(value,ord)
  union all
  select 'legacy/'||b.ord,b.value->>'ref' from jsonb_array_elements(u.lesson->'blocks') with ordinality b(value,ord) where b.value->>'type'='question'
 ) x;
 if (select count(*) from cri_question_private.lesson_questions where version_id=p_version and lesson_id=p_lesson)<>jsonb_array_length(refs) then raise exception 'question_classroom_pin_missing' using errcode='40001';end if;
 items:='[]'::jsonb;
 for ref in select x->>'path' path,x->>'legacyId' qid from jsonb_array_elements(refs) x loop
  select * into pin from cri_question_private.lesson_questions where version_id=p_version and lesson_id=p_lesson and reference_path=ref.path and legacy_id=ref.qid;
  if not found then raise exception 'question_classroom_pin_missing' using errcode='40001';end if;
  select rv.* into strict r from cri_question_private.course_question_revisions p join cri_question_private.question_revisions rv on rv.id=p.revision_id and rv.question_id=p.question_id
  where p.version_id=p_version and p.legacy_id=pin.legacy_id and p.revision_id=pin.revision_id;
  select * into strict sol from cri_question_private.question_solutions where revision_id=r.id;
  select question.value into strict q from public.cri_course_units cu cross join lateral jsonb_array_elements(cu.questions) question where cu.version_id=p_version and question.value->>'id'=pin.legacy_id;
  if pin.legacy_id like 'qb-adopt-%' then
   if (q-'id'-'concept'-'moduleId') is distinct from ((r.content||sol.answer_key)-'id'-'concept'-'moduleId')
   or not exists(select 1 from cri_question_private.question_adoptions a join public.cri_courses c on c.id=a.destination_course_uid where c.organization_id=v.organization_id and c.course_id=v.course_id and a.alias=pin.legacy_id and a.source_revision_id=r.id and a.source_question_id=r.question_id and a.concept_id=q->>'concept' and a.module_id=q->>'moduleId')
   then raise exception 'question_classroom_revision_mismatch' using errcode='40001';end if;
  elsif q is distinct from (r.content||sol.answer_key) then raise exception 'question_classroom_revision_mismatch' using errcode='40001';end if;
  items:=items||jsonb_build_array(jsonb_build_object('path',pin.reference_path,'legacyId',pin.legacy_id,'questionId',r.question_id,'revisionId',r.id,'revision',r.revision));
 end loop;
 return jsonb_build_object('versionId',p_version,'lessonId',p_lesson,'status','pinned','items',items);
end $$;
create function public.cri_qb_classroom_manifest(p_version uuid,p_lesson text)
returns jsonb language sql stable security invoker set search_path='' as $$ select cri_question_private.classroom_manifest(p_version,p_lesson) $$;
revoke all on function cri_question_private.classroom_manifest(uuid,text),public.cri_qb_classroom_manifest(uuid,text) from public,anon,authenticated;
grant execute on function cri_question_private.classroom_manifest(uuid,text),public.cri_qb_classroom_manifest(uuid,text) to authenticated;
commit;
