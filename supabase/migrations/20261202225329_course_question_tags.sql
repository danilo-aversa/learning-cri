-- Free-text question tags use the existing revision-bound topic index.
-- A tag-only question has no documentary source and no artificial course concept.
begin;
create function cri_question_private.tag_key(t text) returns text
language sql immutable strict set search_path='' as $$
 select lower(btrim(regexp_replace(normalize(t,NFKC),'[[:space:]]+',' ','g')))
$$;
create function cri_question_private.valid_course_tags(v jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between 1 and 20 then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) t where jsonb_typeof(t)<>'string' or length(t#>>'{}') not between 1 and 120 or (t#>>'{}')<>btrim(regexp_replace(normalize(t#>>'{}',NFKC),'[[:space:]]+',' ','g')) or (t#>>'{}')~'[[:cntrl:]]') then return false;end if;
 return (select count(distinct cri_question_private.tag_key(t))=jsonb_array_length(v) from jsonb_array_elements_text(v) t);
end $$;
create function cri_question_private.course_tag_objective(p_course uuid,p_type text,p_tag text) returns uuid
language plpgsql set search_path='' as $$
declare k text:='tag-'||encode(sha256(convert_to(cri_question_private.tag_key(p_tag),'UTF8')),'hex'); result uuid;
begin
 insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title) values(p_type,p_course,k,jsonb_build_object('it',p_tag,'en',p_tag)) on conflict(origin_course_uid,legacy_key,course_type) do nothing;
 select id into strict result from cri_question_private.question_objectives where origin_course_uid=p_course and course_type=p_type and legacy_key=k;
 return result;
end $$;
create function cri_question_private.link_course_tags(p_revision uuid,p_type text,p_tags jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare t text;k text;tid uuid;
begin
 if not cri_question_private.valid_course_tags(p_tags) then return;end if;
 if not exists(select 1 from cri_question_private.question_revisions r where r.id=p_revision and r.course_type=p_type and r.content->'tags'=p_tags) then raise exception 'question_invalid_topics' using errcode='22023';end if;
 for t in select jsonb_array_elements_text(p_tags) loop
  k:='tag-'||encode(sha256(convert_to(cri_question_private.tag_key(t),'UTF8')),'hex');
  insert into cri_question_private.question_topics(course_type,code,title) values(p_type,k,jsonb_build_object('it',t,'en',t)) on conflict(course_type,code) do nothing;
  select id into strict tid from cri_question_private.question_topics where course_type=p_type and code=k;
  insert into cri_question_private.question_topic_links(revision_id,topic_id,course_type) values(p_revision,tid,p_type) on conflict do nothing;
 end loop;
end $$;

create or replace function cri_question_private.course_question_valid(v jsonb, langs jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare lang text; n int; item jsonb; label jsonb;
begin
 if jsonb_typeof(v) is distinct from 'object' or jsonb_typeof(langs) is distinct from 'array' then return false;end if;
 if jsonb_array_length(langs) not between 1 and 2 or exists(select 1 from jsonb_array_elements_text(langs) l where l not in ('it','en')) then return false;end if;
 if v ? 'tags' and not cri_question_private.valid_course_tags(v->'tags') then return false;end if;
 if jsonb_typeof(v->'options') is distinct from 'array' or jsonb_typeof(v->'correct') is distinct from 'number' or coalesce(v->>'correct','') !~ '^[0-7]$' then return false;end if;
 n:=jsonb_array_length(v->'options');
 if n not between 2 and 8 or (v->>'correct')::int>=n or octet_length(v::text)>100000 then return false;end if;
 -- A complete explanation is needed for independent practice and import.
 for item in select v->'prompt' union all select v->'explanation' union all select value from jsonb_array_elements(v->'options') loop
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'it') is distinct from 'string' or jsonb_typeof(item->'en') is distinct from 'string' then return false;end if;
  if length(item->>'it')>12000 or length(item->>'en')>12000 then return false;end if;
  for lang in select jsonb_array_elements_text(langs) loop
   if coalesce(btrim(item->>lang),'')='' then return false;end if;
  end loop;
 end loop;
 for lang in select jsonb_array_elements_text(langs) loop
  if exists(select 1 from jsonb_array_elements(v->'options') o group by cri_question_private.normalized_text(o->>lang) having count(*)>1) then return false;end if;
 end loop;
 return true;
end $$;
create or replace function cri_question_private.sync_course_question_index(p_course uuid,p_payload jsonb,p_actor uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare c public.cri_courses; item jsonb; concept jsonb; src jsonb; langs jsonb; qr cri_question_private.questions;
 obj uuid; rev uuid; n int; v_content jsonb; v_answer jsonb; v_source_ref jsonb; active uuid[]:=array[]::uuid[]; total int:=0;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null for share;
 if not found then return 0;end if;
 if not exists(select 1 from public.cri_memberships m where m.organization_id=c.organization_id and m.user_id=c.owner_id and m.active and m.role in ('teacher','admin')) then return 0;end if;
 if jsonb_typeof(p_payload->'questions') is distinct from 'array' or jsonb_typeof(p_payload->'concepts') is distinct from 'array'
  or jsonb_typeof(p_payload->'modules') is distinct from 'array' or jsonb_typeof(p_payload->'sources') is distinct from 'object' then return 0;end if;
 if jsonb_array_length(p_payload->'questions')>2000 then return 0;end if;
 langs:=coalesce(p_payload->'courseInfo'->'languages','["it","en"]'::jsonb);
 if jsonb_typeof(langs) is distinct from 'array' then return 0;end if;
 perform pg_advisory_xact_lock(hashtextextended('question-bank:'||c.id::text,0));
 for item in select value from jsonb_array_elements(p_payload->'questions') loop
  if coalesce(item->>'id','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' or item->>'id' like 'qb-adopt-%'
    or not cri_question_private.course_question_valid(item,langs) then continue;end if;
  if (select count(*) from jsonb_array_elements(p_payload->'questions') v where v->>'id'=item->>'id')<>1 then continue;end if;
  if not exists(select 1 from jsonb_array_elements(p_payload->'modules') m where m->>'id'=item->>'moduleId') then continue;end if;
  if item ? 'concept' then
   select value into concept from jsonb_array_elements(p_payload->'concepts') where value->>'id'=item->>'concept' limit 1;
   if not found or jsonb_typeof(concept->'title') is distinct from 'object' or coalesce(concept->>'id','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' then continue;end if;
   src:=p_payload->'sources'->(concept->>'source');
   if jsonb_typeof(src) is distinct from 'object' then continue;end if;
   insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title)
    values(c.type_code,c.id,concept->>'id',concept->'title') on conflict(origin_course_uid,legacy_key,course_type) do nothing;
   select id into obj from cri_question_private.question_objectives where origin_course_uid=c.id and legacy_key=concept->>'id' and course_type=c.type_code;
   v_source_ref:=jsonb_build_object('key',concept->>'source','source',src,'concept',concept);
  elsif cri_question_private.valid_course_tags(item->'tags') then
   obj:=cri_question_private.course_tag_objective(c.id,c.type_code,item->'tags'->>0);
   v_source_ref:='{}'::jsonb;
  else continue;end if;
  insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,author_id,legacy_id,purpose)
   values(c.type_code,c.id,c.owner_id,p_actor,item->>'id','practice') on conflict(origin_course_uid,legacy_id,course_type) do nothing;
  select * into qr from cri_question_private.questions where origin_course_uid=c.id and legacy_id=item->>'id'
   and course_type=c.type_code and purpose='practice' and archived_at is null for update;
  if not found or qr.custodian_id<>c.owner_id then continue;end if;
  -- Use the same canonical representation as import_version, so publication can
  -- reuse an existing exact revision instead of creating redundant snapshots.
  v_content:=jsonb_build_object('id',item->'id','prompt',item->'prompt','options',item->'options','moduleId',item->'moduleId')||case when item ? 'concept' then jsonb_build_object('concept',item->'concept') else '{}'::jsonb end||case when item ? 'tags' then jsonb_build_object('tags',item->'tags') else '{}'::jsonb end;
  v_answer:=jsonb_build_object('correct',item->'correct','explanation',item->'explanation');
  select r.id into rev from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id
   where r.question_id=qr.id and r.format='legacy-single' and r.content=v_content and r.objective_id=obj
     and r.source_ref=v_source_ref and s.answer_key=v_answer order by r.revision desc limit 1;
  if not found then
   select coalesce(max(revision),0)+1 into n from cri_question_private.question_revisions where question_id=qr.id;
   insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref,authored_by)
    values(qr.id,c.type_code,n,'legacy-single',v_content,obj,v_source_ref,p_actor) returning id into rev;
   insert into cri_question_private.question_solutions(revision_id,answer_key) values(rev,v_answer);
   perform cri_question_private.link_course_tags(rev,c.type_code,item->'tags');
  end if;
  perform cri_question_private.set_automatic_share(qr.id,rev,c.owner_id);
  active:=array_append(active,qr.id);total:=total+1;
 end loop;
 -- Removing a question from the working course removes it from future common
 -- pools. Historical manually authorized rows and pinned attempts are untouched.
 update cri_question_private.question_shares sh set revoked_at=now()
 from cri_question_private.questions q
 where q.id=sh.question_id and q.origin_course_uid=c.id and sh.automatic and sh.revoked_at is null
  and not(q.id=any(active));
 return total;
end $$;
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
   if rec.q ? 'tags' and not cri_question_private.valid_course_tags(rec.q->'tags') then raise exception 'question_invalid_topics' using errcode='22023';end if;
   if rec.q ? 'concept' then
    select value into strict concept from public.cri_course_units u cross join lateral jsonb_array_elements(u.concepts) where u.version_id=p_version and value->>'id'=rec.q->>'concept';
    src_key:=concept->>'source';
    select distinct u.sources->src_key into strict src from public.cri_course_units u where u.version_id=p_version and u.sources ? src_key;
    insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title)
     values(c.type_code,c.id,concept->>'id',concept->'title') on conflict(origin_course_uid,legacy_key,course_type) do nothing;
    select id into strict obj_id from cri_question_private.question_objectives where origin_course_uid=c.id and legacy_key=concept->>'id' and course_type=c.type_code;
    new_source:=jsonb_build_object('key',src_key,'source',src,'concept',concept);
   elsif cri_question_private.valid_course_tags(rec.q->'tags') then
    obj_id:=cri_question_private.course_tag_objective(c.id,c.type_code,rec.q->'tags'->>0);
    new_source:='{}'::jsonb;
   else raise exception 'question_invalid_topics' using errcode='22023';end if;
   insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,legacy_id,purpose)
    values(c.type_code,c.id,c.owner_id,rec.q->>'id','practice') on conflict(origin_course_uid,legacy_id,course_type) do nothing;
   select * into strict qr from cri_question_private.questions where origin_course_uid=c.id and legacy_id=rec.q->>'id' and course_type=c.type_code and purpose='practice' for update;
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
    perform cri_question_private.link_course_tags(rev_id,c.type_code,rec.q->'tags');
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
create or replace function cri_question_private.course_import_catalog(p_course uuid,p_query text,p_after uuid,p_limit int,p_include_similar boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses; needle text; langs jsonb; own jsonb; after_type text; after_rank int;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 50 or length(coalesce(p_query,''))>200 or p_include_similar is null then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 needle:=lower(btrim(coalesce(p_query,'')));
 select d.payload->'questions',coalesce(d.payload->'courseInfo'->'languages','["it","en"]'::jsonb) into own,langs from public.cri_course_drafts d where d.organization_id=c.organization_id and d.course_id=c.course_id;
 if not found then
  select coalesce((select jsonb_agg(q.value) from public.cri_course_units u cross join lateral jsonb_array_elements(u.questions) q where u.version_id=v.id),'[]'::jsonb),coalesce(v.course_info->'languages','["it","en"]'::jsonb)
   into own,langs from public.cri_course_versions v where v.organization_id=c.organization_id and v.course_id=c.course_id and v.status='published' order by v.course_version desc limit 1;
 end if;
 own:=coalesce(own,'[]'::jsonb);langs:=coalesce(langs,'["it","en"]'::jsonb);
 if jsonb_typeof(own) is distinct from 'array' then own:='[]'::jsonb;end if;
 if p_after is not null then
  select q.course_type into after_type from cri_question_private.questions q where q.id=p_after;
  if not found then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
  after_rank:=case when after_type=c.type_code then 0 else 1 end;
 end if;
 return coalesce((select jsonb_agg(x.row order by x.rank,x.id) from (
  select q.id,case when q.course_type=c.type_code then 0 else 1 end rank,
   jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'prompt',r.content->'prompt','courseType',q.course_type,'similar',dup.similar,'difficulty',r.difficulty) row
  from cri_question_private.questions q
  join public.cri_courses origin on origin.id=q.origin_course_uid and origin.archived_at is null and origin.type_code=q.course_type
  join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id and r.format='legacy-single'
  join cri_question_private.question_solutions sol on sol.revision_id=r.id
  cross join lateral(select exists(
   select 1 from jsonb_array_elements(own) local
   where cri_question_private.course_prompt_similar(local->'prompt',r.content->'prompt')
   union all
   select 1 from cri_question_private.questions localq
    join cri_question_private.question_shares ls on ls.question_id=localq.id and ls.revoked_at is null
    where localq.origin_course_uid=c.id and exists(select 1 from jsonb_array_elements(own) o where o->>'id'=localq.legacy_id)
    and ((q.group_id is not null and q.group_id=localq.group_id) or exists(select 1 from cri_question_private.question_equivalence_links e where e.revoked_at is null
     and ((e.source_revision=r.id and e.target_revision=ls.revision_id) or (e.target_revision=r.id and e.source_revision=ls.revision_id))))
   ) similar) dup
  where q.origin_course_uid<>c.id and q.purpose='practice' and q.archived_at is null
   and cri_question_private.course_question_valid(r.content||sol.answer_key,langs)
   and (p_include_similar or not dup.similar)
   and (needle='' or strpos(lower(coalesce(r.content->'prompt'->>'it','')),needle)>0 or strpos(lower(coalesce(r.content->'prompt'->>'en','')),needle)>0 or strpos(lower(q.course_type),needle)>0 or exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(r.content->'tags')='array' then r.content->'tags' else '[]'::jsonb end) t where strpos(lower(t),needle)>0))
   and (p_after is null or (case when q.course_type=c.type_code then 0 else 1 end,q.id)>(after_rank,p_after))
  order by rank,q.id limit p_limit
 ) x),'[]'::jsonb);
end $$;
create or replace function cri_question_private.copy_course_question(p_course uuid,p_question uuid,p_revision uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cri_courses; q cri_question_private.questions; r cri_question_private.question_revisions; sol jsonb; langs jsonb; local_id text;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null for share;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question and origin_course_uid<>c.id and purpose='practice' and archived_at is null for share;
 if not found or not exists(select 1 from public.cri_courses origin where origin.id=q.origin_course_uid and origin.archived_at is null and origin.type_code=q.course_type) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 perform 1 from cri_question_private.question_shares where question_id=q.id and revision_id=p_revision and revoked_at is null for share;
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into r from cri_question_private.question_revisions where id=p_revision and question_id=q.id and format='legacy-single';
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select answer_key into sol from cri_question_private.question_solutions where revision_id=r.id;
 select d.payload->'courseInfo'->'languages' into langs from public.cri_course_drafts d where d.organization_id=c.organization_id and d.course_id=c.course_id;
 if not found then select v.course_info->'languages' into langs from public.cri_course_versions v where v.organization_id=c.organization_id and v.course_id=c.course_id and v.status='published' order by v.course_version desc limit 1;end if;
 if not cri_question_private.course_question_valid(r.content||sol,coalesce(langs,'["it","en"]'::jsonb)) then raise exception 'question_copy_invalid' using errcode='22023';end if;
 local_id:='question-'||gen_random_uuid()::text;
 insert into cri_question_private.course_question_copies(id,destination_course_uid,source_question_id,source_revision_id,copied_by)
 values(local_id,c.id,q.id,r.id,auth.uid());
 return jsonb_build_object('id',local_id,'prompt',r.content->'prompt','options',r.content->'options','correct',sol->'correct','explanation',sol->'explanation')||case when cri_question_private.valid_course_tags(r.content->'tags') then jsonb_build_object('tags',r.content->'tags') else '{}'::jsonb end;
end $$;
create function cri_question_private.course_tag_suggestions(p_course uuid,p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses;needle text;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if length(coalesce(p_query,''))>120 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 needle:=cri_question_private.tag_key(coalesce(p_query,''));
 if needle='' then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(x.label order by x.rank,x.label) from (
  select min(v.label) label,case when strpos(cri_question_private.tag_key(v.label),needle)=1 then 0 else 1 end rank
  from cri_question_private.question_topics t
  cross join lateral (values(t.title->>'it'),(t.title->>'en')) v(label)
  where v.label is not null and length(v.label) between 1 and 120 and strpos(cri_question_private.tag_key(v.label),needle)>0
   and exists(select 1 from cri_question_private.question_topic_links l join cri_question_private.question_revisions r on r.id=l.revision_id join cri_question_private.questions q on q.id=r.question_id join public.cri_courses o on o.id=q.origin_course_uid and o.archived_at is null and o.type_code=q.course_type
   where l.topic_id=t.id and q.purpose='practice' and q.archived_at is null and (q.origin_course_uid=c.id or exists(select 1 from cri_question_private.question_shares s where s.question_id=q.id and s.revision_id=r.id and s.revoked_at is null)))
  group by cri_question_private.tag_key(v.label) order by rank,label limit 20
 ) x),'[]'::jsonb);
end $$;
create function public.cri_qb_course_tag_suggestions(p_course uuid,p_query text) returns jsonb
language sql stable security invoker set search_path='' as $$select cri_question_private.course_tag_suggestions(p_course,p_query)$$;
revoke all on function cri_question_private.tag_key(text),cri_question_private.valid_course_tags(jsonb),cri_question_private.course_tag_objective(uuid,text,text),cri_question_private.link_course_tags(uuid,text,jsonb),cri_question_private.course_tag_suggestions(uuid,text),public.cri_qb_course_tag_suggestions(uuid,text) from public,anon,authenticated;
grant execute on function cri_question_private.course_tag_suggestions(uuid,text),public.cri_qb_course_tag_suggestions(uuid,text) to authenticated;
grant execute on function cri_question_private.tag_key(text),cri_question_private.valid_course_tags(jsonb),cri_question_private.course_tag_objective(uuid,text,text),cri_question_private.link_course_tags(uuid,text,jsonb) to service_role;
commit;
