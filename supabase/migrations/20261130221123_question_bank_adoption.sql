-- QB-09: scoped discovery and immutable adoption receipts for Lesson Studio.
begin;
create table cri_question_private.question_adoptions(
 id uuid primary key default gen_random_uuid(),destination_course_uid uuid not null references public.cri_courses(id),
 source_question_id uuid not null,source_revision_id uuid not null,course_type text not null references public.cri_course_types(code),
 alias text not null unique check(alias ~ '^qb-adopt-[0-9a-f-]{36}$'),
 concept_id text not null check(concept_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),
 module_id text not null check(module_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),
 adopted_by uuid not null references auth.users(id),adopted_at timestamptz not null default now(),
 foreign key(source_revision_id,source_question_id) references cri_question_private.question_revisions(id,question_id),
 foreign key(source_question_id,course_type) references cri_question_private.questions(id,course_type),
 unique(destination_course_uid,source_revision_id,concept_id,module_id)
);
alter table cri_question_private.question_adoptions enable row level security;
revoke all on cri_question_private.question_adoptions from public,anon,authenticated,service_role;
grant select on cri_question_private.question_adoptions to service_role;
create trigger qb_adoption_immutable before update or delete on cri_question_private.question_adoptions for each row execute function cri_question_private.immutable_row();
create function cri_question_private.adoption_catalog(p_course uuid,p_query text,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses;needle text;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 50 or length(coalesce(p_query,''))>200 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 needle:=lower(btrim(coalesce(p_query,'')));
 return coalesce((select jsonb_agg(x.row order by x.id) from (
 select q.id,jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'own',q.origin_course_uid=c.id,'prompt',r.content->'prompt','difficulty',r.difficulty,'source',jsonb_strip_nulls(jsonb_build_object('reference',r.source_ref->'reference','source',r.source_ref->'source')),'groupId',q.group_id) row
 from cri_question_private.questions q
 join lateral(select rv.* from cri_question_private.question_revisions rv where rv.question_id=q.id and
 ((q.origin_course_uid=c.id) or exists(select 1 from cri_question_private.question_shares s where s.question_id=q.id and s.revision_id=rv.id and s.revoked_at is null))
 order by rv.revision desc limit 1) r on true
 join cri_question_private.question_solutions sol on sol.revision_id=r.id
 where q.course_type=c.type_code and q.purpose='practice' and q.archived_at is null and r.format='legacy-single'
 and coalesce(cri_question_private.valid_bilingual(sol.answer_key->'explanation',8000),false)
 and (p_after is null or q.id>p_after) and (needle='' or strpos(lower(r.content->'prompt'->>'it'),needle)>0 or strpos(lower(r.content->'prompt'->>'en'),needle)>0)
 order by q.id limit p_limit) x),'[]'::jsonb);
end $$;
create function cri_question_private.adopt_revision(p_course uuid,p_question uuid,p_revision uuid,p_concept text,p_module text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;q cri_question_private.questions;r cri_question_private.question_revisions;s cri_question_private.question_solutions;a cri_question_private.question_adoptions;aid uuid;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null for share;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if coalesce(p_concept,'') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' or coalesce(p_module,'') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' then raise exception 'question_adoption_invalid' using errcode='22023';end if;
 if not exists(select 1 from public.cri_course_drafts d cross join lateral jsonb_array_elements(d.payload->'modules') m where d.organization_id=c.organization_id and d.course_id=c.course_id and m->>'id'=p_module) then raise exception 'question_adoption_invalid' using errcode='22023';end if;
 select * into q from cri_question_private.questions where id=p_question and course_type=c.type_code and purpose='practice' and archived_at is null for share;
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into r from cri_question_private.question_revisions where id=p_revision and question_id=q.id and format='legacy-single';
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if q.origin_course_uid<>c.id then
  perform 1 from cri_question_private.question_shares sh where sh.question_id=q.id and sh.revision_id=r.id and sh.revoked_at is null for share;
  if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 end if;
 select * into strict s from cri_question_private.question_solutions where revision_id=r.id;
 if not coalesce(cri_question_private.valid_bilingual(s.answer_key->'explanation',8000),false) then raise exception 'question_adoption_invalid' using errcode='22023';end if;
 aid:=gen_random_uuid();
 insert into cri_question_private.question_adoptions(id,destination_course_uid,source_question_id,source_revision_id,course_type,alias,concept_id,module_id,adopted_by)
 values(aid,c.id,q.id,r.id,c.type_code,'qb-adopt-'||aid::text,p_concept,p_module,auth.uid())
 on conflict(destination_course_uid,source_revision_id,concept_id,module_id) do nothing;
 select * into strict a from cri_question_private.question_adoptions where destination_course_uid=c.id and source_revision_id=r.id and concept_id=p_concept and module_id=p_module;
 return jsonb_build_object('adoptionId',a.id,'questionId',q.id,'revisionId',r.id,'revision',r.revision,
 'payload',jsonb_build_object('id',a.alias,'prompt',r.content->'prompt','options',r.content->'options','correct',s.answer_key->'correct','explanation',s.answer_key->'explanation','concept',p_concept,'moduleId',p_module));
end $$;
create function public.cri_qb_adoption_catalog(p_course uuid,p_query text default '',p_after uuid default null,p_limit int default 30) returns jsonb language sql stable security invoker set search_path='' as $$ select cri_question_private.adoption_catalog(p_course,p_query,p_after,p_limit) $$;
create function public.cri_qb_adopt_revision(p_course uuid,p_question uuid,p_revision uuid,p_concept text,p_module text) returns jsonb language sql security invoker set search_path='' as $$ select cri_question_private.adopt_revision(p_course,p_question,p_revision,p_concept,p_module) $$;
revoke all on function cri_question_private.adoption_catalog(uuid,text,uuid,int),cri_question_private.adopt_revision(uuid,uuid,uuid,text,text),public.cri_qb_adoption_catalog(uuid,text,uuid,int),public.cri_qb_adopt_revision(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function cri_question_private.adoption_catalog(uuid,text,uuid,int),cri_question_private.adopt_revision(uuid,uuid,uuid,text,text),public.cri_qb_adoption_catalog(uuid,text,uuid,int),public.cri_qb_adopt_revision(uuid,uuid,uuid,text,text) to authenticated;
create or replace function cri_question_private.import_version(p_version uuid) returns integer
language plpgsql security invoker set search_path='' as $$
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
   or coalesce(btrim(rec.q->'prompt'->>'it'),'')='' or coalesce(btrim(rec.q->'prompt'->>'en'),'')=''
   or jsonb_typeof(rec.q->'options') is distinct from 'array' or jsonb_array_length(rec.q->'options') not between 2 and 8
   or coalesce(rec.q->>'correct','') !~ '^[0-7]$' or (rec.q->>'correct')::integer>=jsonb_array_length(rec.q->'options')
   or exists(select 1 from jsonb_array_elements(rec.q->'options') o where coalesce(btrim(o->>'it'),'')='' or coalesce(btrim(o->>'en'),'')='')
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
end $$;

commit;
