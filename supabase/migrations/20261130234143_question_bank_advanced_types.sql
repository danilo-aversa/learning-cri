-- QB-13: strict typed practice revisions, immutable shuffled delivery and server grading.
begin;
-- Keep old single-choice receipts unchanged; typed answers never use selected_index.
alter table cri_question_private.quiz_attempt_items drop constraint quiz_attempt_items_option_order_check;
alter table cri_question_private.quiz_attempt_items add check(cardinality(option_order)=0 or cardinality(option_order) between 2 and 8);
alter table cri_question_private.quiz_answers alter column selected_index drop not null,add column response jsonb;
alter table cri_question_private.quiz_answers add check((selected_index is not null)<>(response is not null)),add check(response is null or octet_length(response::text)<=10000);
-- Strict bounded integer arrays; never cast untrusted text before validation.
create function cri_question_private.valid_indices(v jsonb,n int,min_count int,max_count int) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between min_count and max_count then return false;end if;
 if exists(select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) is distinct from 'number' or x::text !~ '^[0-7]$') then return false;end if;
 return not exists(select 1 from jsonb_array_elements_text(v) x where x::int>=n)
 and (select count(distinct x) from jsonb_array_elements_text(v) x)=jsonb_array_length(v);
end $$;
create function cri_question_private.valid_labels(v jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
begin
 if jsonb_typeof(v) is distinct from 'array' then return false;end if;
 if jsonb_array_length(v) not between 2 and 8 then return false;end if;
 return not exists(select 1 from jsonb_array_elements(v) x where not cri_question_private.valid_bilingual(x,2000))
 and not exists(select 1 from jsonb_array_elements(v) x group by cri_question_private.normalized_text(x->>'it') having count(*)>1)
 and not exists(select 1 from jsonb_array_elements(v) x group by cri_question_private.normalized_text(x->>'en') having count(*)>1);
end $$;
-- Completion normalization is deliberately conservative: Unicode normalization,
-- case and whitespace only. Internal punctuation and diacritics remain meaningful.
create function cri_question_private.completion_norm(v text) returns text
language sql immutable strict security invoker set search_path='' as $$
 select btrim(regexp_replace(lower(normalize(v,NFKC)),'[[:space:]]+',' ','g'))
$$;
create function cri_question_private.valid_advanced_payload(p jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare kind text;n int;lang text;arr jsonb;
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>100000 or not coalesce(cri_question_private.valid_bilingual(p->'prompt',4000),false) or not coalesce(cri_question_private.valid_bilingual(p->'explanation',8000),false) then return false;end if;
 kind:=p->>'type';
 if kind='completion' then
  if (p-'type'-'prompt'-'explanation'-'accepted')<>'{}'::jsonb or jsonb_typeof(p->'accepted') is distinct from 'object' or ((p->'accepted')-'it'-'en')<>'{}'::jsonb then return false;end if;
  foreach lang in array array['it','en'] loop
   arr:=p->'accepted'->lang;
   if jsonb_typeof(arr) is distinct from 'array' then return false;end if;
   if jsonb_array_length(arr) not between 1 and 10 or exists(select 1 from jsonb_array_elements(arr) x where jsonb_typeof(x) is distinct from 'string' or length(cri_question_private.completion_norm(x#>>'{}')) not between 1 and 500) then return false;end if;
  end loop;
  return true;
 end if;
 if kind is null or kind not in ('multiple','boolean','matching','ordering') or (p-'type'-'prompt'-'explanation'-'options'-'correct'-'left')<>'{}'::jsonb or not cri_question_private.valid_labels(p->'options') then return false;end if;
 n:=jsonb_array_length(p->'options');
 if kind='matching' then
  return coalesce(cri_question_private.valid_labels(p->'left') and jsonb_array_length(p->'left')=n and cri_question_private.valid_indices(p->'correct',n,n,n),false);
 end if;
 if p ? 'left' then return false;end if;
 if kind='boolean' then
  return coalesce(p->'options'='[{"it":"Vero","en":"True"},{"it":"Falso","en":"False"}]'::jsonb and jsonb_typeof(p->'correct')='number' and p->>'correct' ~ '^[01]$',false);
 end if;
 return cri_question_private.valid_indices(p->'correct',n,case when kind='multiple' then 2 else n end,case when kind='multiple' then n-1 else n end);
end $$;
-- Convert a private solution to the presentation indices of this exact attempt.
create function cri_question_private.display_solution(content jsonb,sol jsonb,ord integer[]) returns jsonb
language plpgsql immutable security invoker set search_path='' as $$
declare kind text:=content->>'type';out jsonb;
begin
 if kind='completion' then return sol->'accepted';end if;
 if kind='boolean' then return to_jsonb(array_position(ord,(sol->>'correct')::int)-1);end if;
 select jsonb_agg(array_position(ord,x.value::int)-1 order by case when kind='multiple' then array_position(ord,x.value::int) else x.pos end) into out from jsonb_array_elements_text(sol->'correct') with ordinality x(value,pos);
 return out;
end $$;
create function cri_question_private.valid_advanced_response(content jsonb,v jsonb,n int) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare kind text:=content->>'type';
begin
 if kind='completion' then return coalesce(jsonb_typeof(v)='object' and (v-'language'-'text')='{}'::jsonb and v->>'language' in ('it','en') and jsonb_typeof(v->'text')='string' and length(cri_question_private.completion_norm(v->>'text')) between 1 and 500,false);end if;
 if kind='boolean' then return coalesce(jsonb_typeof(v)='number' and v::text ~ '^[01]$',false);end if;
 if kind='multiple' then return cri_question_private.valid_indices(v,n,1,n);end if;
 if kind in ('matching','ordering') then return cri_question_private.valid_indices(v,n,n,n);end if;
 return false;
end $$;
create function cri_question_private.grade_advanced(content jsonb,sol jsonb,ord integer[],v jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare expected jsonb;actual jsonb;
begin
 if not cri_question_private.valid_advanced_response(content,v,cardinality(ord)) then return false;end if;
 if content->>'type'='completion' then return exists(select 1 from jsonb_array_elements_text(sol->'accepted'->(v->>'language')) x where cri_question_private.completion_norm(x)=cri_question_private.completion_norm(v->>'text'));end if;
 expected:=cri_question_private.display_solution(content,sol,ord);actual:=v;
 if content->>'type'='multiple' then select jsonb_agg(x::int order by x::int) into actual from jsonb_array_elements_text(v) x;end if;
 return coalesce(actual=expected,false);
end $$;
create or replace function cri_question_private.save_classified_question(p_course uuid,p_question uuid,p_expected uuid,p_payload jsonb,p_objective uuid,p_objective_title jsonb,p_source text,p_difficulty int,p_topic_ids uuid[],p_new_topics jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;q cri_question_private.questions;prev cri_question_private.question_revisions;obj uuid;rev uuid;n int;qid text;content jsonb;src jsonb;opt jsonb;tag jsonb;tid uuid;tag_ids uuid[];tag_key text;fmt text;kind text;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=p_course and archived_at is null for share;
 if not found or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 kind:=p_payload->>'type';
 if kind is null then
 if jsonb_typeof(p_payload) is distinct from 'object' or (p_payload-'prompt'-'options'-'correct'-'explanation')<>'{}'::jsonb
 or not coalesce(cri_question_private.valid_bilingual(p_payload->'prompt',4000),false)
 or not coalesce(cri_question_private.valid_bilingual(p_payload->'explanation',8000),false)
 or jsonb_typeof(p_payload->'options') is distinct from 'array' or jsonb_typeof(p_payload->'correct') is distinct from 'number'
 or coalesce(p_payload->>'correct','') !~ '^[0-7]$' or octet_length(p_payload::text)>100000
 or (p_difficulty is not null and p_difficulty not between 1 and 5)
 then raise exception 'question_invalid_payload' using errcode='22023';end if;
 if jsonb_array_length(p_payload->'options') not between 2 and 8 or (p_payload->>'correct')::int>=jsonb_array_length(p_payload->'options')
 or exists(select 1 from jsonb_array_elements(p_payload->'options') o where not coalesce(cri_question_private.valid_bilingual(o,2000),false))
 or exists(select 1 from jsonb_array_elements(p_payload->'options') o group by cri_question_private.normalized_text(o->>'it') having count(*)>1)
 or exists(select 1 from jsonb_array_elements(p_payload->'options') o group by cri_question_private.normalized_text(o->>'en') having count(*)>1)
 then raise exception 'question_invalid_options' using errcode='22023';end if;
  fmt:='legacy-single';
 else
  if not cri_question_private.valid_advanced_payload(p_payload) or (p_difficulty is not null and p_difficulty not between 1 and 5) then raise exception 'question_invalid_payload' using errcode='22023';end if;
  fmt:='assessment-v1';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('question-bank:'||c.id::text,0));
 if p_question is null then
  if p_expected is not null then raise exception 'question_revision_conflict' using errcode='40001';end if;
  q.id:=gen_random_uuid();qid:='qb-'||q.id::text;
  insert into cri_question_private.questions(id,course_type,origin_course_uid,custodian_id,author_id,legacy_id,purpose)
   values(q.id,c.type_code,c.id,c.owner_id,auth.uid(),qid,'practice') returning * into q;
  n:=1;
 else
  select * into q from cri_question_private.questions where id=p_question and origin_course_uid=c.id for update;
  if not found or q.archived_at is not null or q.purpose<>'practice' or q.course_type<>c.type_code then raise exception 'question_bank_forbidden' using errcode='42501';end if;
  select * into prev from cri_question_private.question_revisions where question_id=q.id order by revision desc limit 1;
  if not found or prev.id is distinct from p_expected or prev.format<>fmt or (fmt='assessment-v1' and prev.content->>'type' is distinct from kind) then raise exception 'question_revision_conflict' using errcode='40001';end if;
  if exists(select 1 from cri_question_private.question_share_requests where question_id=q.id and status='submitted') then raise exception 'question_under_review' using errcode='55000';end if;
  n:=prev.revision+1;qid:=q.legacy_id;
 end if;
 if p_objective is not null then
  if p_objective_title is not null then raise exception 'question_invalid_objective' using errcode='22023';end if;
  select id into obj from cri_question_private.question_objectives where id=p_objective and course_type=c.type_code and origin_course_uid=c.id;
  if not found then raise exception 'question_invalid_objective' using errcode='22023';end if;
 else
  if not coalesce(cri_question_private.valid_bilingual(p_objective_title,500),false) then raise exception 'question_invalid_objective' using errcode='22023';end if;
  insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title)
   values(c.type_code,c.id,'qb-objective-'||gen_random_uuid()::text,p_objective_title) returning id into obj;
 end if;
 -- NULL is the backward-compatible path: preserve prior revision tags.
 -- An explicit empty list removes them on the new revision only.
 if p_topic_ids is null and p_new_topics is null then
  select coalesce(array_agg(topic_id),array[]::uuid[]) into tag_ids from cri_question_private.question_topic_links where revision_id=prev.id;
 else
  if p_topic_ids is null or cardinality(p_topic_ids)>20 or array_position(p_topic_ids,null) is not null or jsonb_typeof(p_new_topics) is distinct from 'array' or jsonb_array_length(p_new_topics)>10 or octet_length(p_new_topics::text)>10000 then raise exception 'question_invalid_topics' using errcode='22023';end if;
  select array(select distinct unnest(p_topic_ids)) into tag_ids;
  if exists(select 1 from unnest(tag_ids) x where not exists(
   select 1 from cri_question_private.question_topics t where t.id=x and t.course_type=c.type_code and (t.origin_course_uid is null or t.origin_course_uid=c.id or exists(
    select 1 from cri_question_private.question_topic_links l join cri_question_private.practice_candidates(c.type_code) pc on pc.revision_id=l.revision_id where l.topic_id=t.id) or exists(select 1 from cri_question_private.question_topic_links l join cri_question_private.question_revisions rv on rv.id=l.revision_id join cri_question_private.questions ownq on ownq.id=rv.question_id where l.topic_id=t.id and ownq.origin_course_uid=c.id))
  )) then raise exception 'question_invalid_topics' using errcode='22023';end if;
  for tag in select value from jsonb_array_elements(p_new_topics) loop
   if not coalesce(cri_question_private.valid_bilingual(tag,200),false) then raise exception 'question_invalid_topics' using errcode='22023';end if;
   -- Scope exact-name reuse to this course. Same labels from other courses are
   -- not asserted equivalent; national taxonomy may later be moderated.
   tag_key:=encode(sha256(convert_to(jsonb_build_array(cri_question_private.normalized_text(tag->>'it'),cri_question_private.normalized_text(tag->>'en'))::text,'UTF8')),'hex');
   select id into tid from cri_question_private.question_topics where origin_course_uid=c.id and course_type=c.type_code and normalized_key=tag_key;
   if not found then
    insert into cri_question_private.question_topics(course_type,code,title,origin_course_uid,created_by,normalized_key)
    values(c.type_code,'qb-topic-'||gen_random_uuid()::text,jsonb_build_object('it',btrim(tag->>'it'),'en',btrim(tag->>'en')),c.id,auth.uid(),tag_key) returning id into tid;
   end if;
   if not tid=any(tag_ids) then tag_ids:=array_append(tag_ids,tid);end if;
  end loop;
  if cardinality(tag_ids)>20 then raise exception 'question_invalid_topics' using errcode='22023';end if;
 end if;
 -- Preserve original source snapshot unless an explicit new reference is supplied.
 if p_source is null then
  if prev.id is null then raise exception 'question_source_required' using errcode='22023';end if;
  src:=prev.source_ref;
 else
  if length(btrim(p_source)) not between 1 and 2000 then raise exception 'question_source_required' using errcode='22023';end if;
  src:=jsonb_build_object('reference',btrim(p_source));
 end if;
 -- Legacy identifiers are stable. New central items are not silently inserted
 -- into lesson packages; a later explicit adoption must map concept/module.
 content:=jsonb_build_object('id',qid)|| (p_payload-'correct'-'accepted'-'explanation');
 if prev.content ? 'concept' then content:=content||jsonb_build_object('concept',prev.content->'concept');end if;
 if prev.content ? 'moduleId' then content:=content||jsonb_build_object('moduleId',prev.content->'moduleId');end if;
 insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref,difficulty,authored_by)
 values(q.id,c.type_code,n,fmt,content,obj,src,p_difficulty,auth.uid()) returning id into rev;
 insert into cri_question_private.question_solutions(revision_id,answer_key)
 values(rev,case when kind='completion' then jsonb_build_object('accepted',p_payload->'accepted','explanation',p_payload->'explanation') else jsonb_build_object('correct',p_payload->'correct','explanation',p_payload->'explanation') end);
 insert into cri_question_private.question_topic_links(revision_id,topic_id,course_type) select rev,x,c.type_code from unnest(tag_ids) x;
 return jsonb_build_object('id',q.id,'revisionId',rev,'revision',n);
end $$;
create or replace function cri_question_private.request_share(p_question uuid,p_revision uuid,p_confirm_rights boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare q cri_question_private.questions;c public.cri_courses;rid uuid;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or p_confirm_rights is distinct from true then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question for update;
 if not found or q.archived_at is not null or q.purpose<>'practice' or q.custodian_id<>auth.uid() then raise exception 'question_share_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=q.origin_course_uid and archived_at is null;
 if not found or c.owner_id<>auth.uid() or c.type_code<>q.course_type or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id where r.id=p_revision and r.question_id=q.id and (r.format='legacy-single' or (r.format='assessment-v1' and cri_question_private.valid_advanced_payload((r.content-'id'-'concept'-'moduleId')||s.answer_key))) and r.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id)) then raise exception 'question_revision_conflict' using errcode='40001';end if;
 if exists(select 1 from cri_question_private.question_shares where question_id=q.id and revoked_at is null) then raise exception 'question_already_shared' using errcode='55000';end if;
 insert into cri_question_private.question_share_requests(question_id,revision_id,organization_id,requested_by)
 values(q.id,p_revision,c.organization_id,auth.uid()) returning id into rid;
 return rid;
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
   or not exists(select 1 from cri_question_private.question_revisions rv where rv.id=r.revision_id and rv.question_id=q.id and (rv.format='legacy-single' or (rv.format='assessment-v1' and exists(select 1 from cri_question_private.question_solutions sol where sol.revision_id=rv.id and cri_question_private.valid_advanced_payload((rv.content-'id'-'concept'-'moduleId')||sol.answer_key)))) and rv.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id))
   then raise exception 'question_revision_conflict' using errcode='40001';end if;
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by,authorized_at)
   values(q.id,r.revision_id,r.requested_by,auth.uid(),r.requested_at) returning id into sid;
 end if;
 update cri_question_private.question_share_requests set status=p_decision,decided_by=auth.uid(),decided_at=now(),note=coalesce(p_note,''),share_id=sid where id=r.id;
 return r.id;
end $$;
create or replace function cri_question_private.duplicate_candidates(p_course uuid,p_prompt jsonb,p_exclude uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses;hi text;he text;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if not coalesce(cri_question_private.valid_bilingual(p_prompt,4000),false) then raise exception 'question_invalid_payload' using errcode='22023';end if;
 hi:=cri_question_private.text_hash(p_prompt->>'it');he:=cri_question_private.text_hash(p_prompt->>'en');
 return coalesce((select jsonb_agg(x.row) from (
 select jsonb_build_object('id',q.id,'revisionId',r.id,'prompt',r.content->'prompt','own',q.origin_course_uid=c.id,'groupId',q.group_id,'matchIt',r.hash_it=hi,'matchEn',r.hash_en=he) row
 from cri_question_private.questions q join cri_question_private.question_revisions r on r.question_id=q.id
 where q.course_type=c.type_code and q.purpose='practice' and q.archived_at is null and q.id is distinct from p_exclude and r.format in ('legacy-single','assessment-v1')
 and (r.hash_it=hi or r.hash_en=he) and (
 (q.origin_course_uid=c.id and r.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id))
 or exists(select 1 from cri_question_private.question_shares s where s.question_id=q.id and s.revision_id=r.id and s.revoked_at is null))
 order by q.id,r.id limit 50) x),'[]'::jsonb);
end $$;
create or replace function cri_question_private.practice_candidates(typ text)
returns table(id uuid,group_id uuid,revision_id uuid,hash_it text,hash_en text,content jsonb,objective_id uuid,difficulty smallint)
language sql stable security invoker set search_path='' as $$
 select q.id,q.group_id,r.id,r.hash_it,r.hash_en,r.content,r.objective_id,r.difficulty
 from cri_question_private.questions q
 join public.cri_courses c on c.id=q.origin_course_uid and c.type_code=q.course_type and c.archived_at is null
 join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
 join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id
 where q.course_type=typ and q.purpose='practice' and q.archived_at is null and r.format in ('legacy-single','assessment-v1')
$$;

create or replace function cri_question_private.canonical_practice_filters(p jsonb) returns jsonb
language plpgsql immutable security invoker set search_path='' as $$
declare f jsonb;lo int;hi int;v jsonb;k text;arr jsonb;result jsonb;
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>10000 or exists(select 1 from jsonb_object_keys(p) as keys(key) where keys.key not in ('minDifficulty','maxDifficulty','includeUnclassified','objectives','topics','recoveryFrom','types')) then raise exception 'question_filter_invalid' using errcode='22023';end if;
 f:='{"minDifficulty":1,"maxDifficulty":5,"includeUnclassified":true,"objectives":[],"topics":[],"recoveryFrom":null}'::jsonb||p;
 if jsonb_typeof(f->'minDifficulty') is distinct from 'number' or jsonb_typeof(f->'maxDifficulty') is distinct from 'number' or f->>'minDifficulty' !~ '^[1-5]$' or f->>'maxDifficulty' !~ '^[1-5]$' or jsonb_typeof(f->'includeUnclassified') is distinct from 'boolean' then raise exception 'question_filter_invalid' using errcode='22023';end if;
 lo:=(f->>'minDifficulty')::int;hi:=(f->>'maxDifficulty')::int;
 if lo>hi or (f->'recoveryFrom'<>'null'::jsonb and (jsonb_typeof(f->'recoveryFrom')<>'string' or f->>'recoveryFrom' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')) then raise exception 'question_filter_invalid' using errcode='22023';end if;
 foreach k in array array['objectives','topics'] loop
  arr:=f->k;
  if jsonb_typeof(arr) is distinct from 'array' or jsonb_array_length(arr)>50 then raise exception 'question_filter_invalid' using errcode='22023';end if;
  for v in select value from jsonb_array_elements(arr) loop
   if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'question_filter_invalid' using errcode='22023';end if;
  end loop;
  select coalesce(jsonb_agg(x order by x),'[]'::jsonb) into result from (select distinct value::uuid::text x from jsonb_array_elements_text(arr)) a;
  f:=jsonb_set(f,array[k],result);
 end loop;
 if f->'recoveryFrom'<>'null'::jsonb then f:=jsonb_set(f,'{recoveryFrom}',to_jsonb((f->>'recoveryFrom')::uuid::text));end if;
 if p ? 'types' then
  arr:=p->'types';
  if jsonb_typeof(arr) is distinct from 'array' or jsonb_array_length(arr) not between 1 and 6 or exists(select 1 from jsonb_array_elements(arr) as types(item) where jsonb_typeof(types.item) is distinct from 'string' or types.item#>>'{}' not in ('single','multiple','boolean','matching','ordering','completion')) then raise exception 'question_filter_invalid' using errcode='22023';end if;
  select jsonb_agg(x order by x) into result from (select distinct value x from jsonb_array_elements_text(arr)) s;
  f:=jsonb_set(f,'{types}',result);
 end if;
 return f;
end $$;
create or replace function cri_question_private.start_filtered_practice(p_edition uuid,p_request uuid,p_mode text,p_count int,p_filters jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;typ text;rec record;blocked uuid[]:=array[]::uuid[];component uuid[];n int:=0;options integer[];aid uuid;pool_count int;filters jsonb;objectives uuid[];topics uuid[];min_d int;max_d int;unclassified boolean;recovery uuid;prior cri_question_private.quiz_attempts;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 if p_request is null or p_mode is null or p_mode not in ('training','exam') or p_count is null or p_count not between 1 and 100 then raise exception 'question_attempt_invalid' using errcode='22023';end if;
 typ:=cri_question_private.practice_type(p_edition);
 filters:=cri_question_private.canonical_practice_filters(p_filters);
 select array(select jsonb_array_elements_text(filters->'objectives')::uuid),array(select jsonb_array_elements_text(filters->'topics')::uuid),(filters->>'minDifficulty')::int,(filters->>'maxDifficulty')::int,(filters->>'includeUnclassified')::boolean,(filters->>'recoveryFrom')::uuid into objectives,topics,min_d,max_d,unclassified,recovery;
 perform pg_advisory_xact_lock(hashtextextended('qb-start:'||auth.uid()::text,0));
 select * into a from cri_question_private.quiz_attempts where user_id=auth.uid() and request_id=p_request;
 if found then
  if a.edition_id<>p_edition or a.mode<>p_mode or a.requested_count<>p_count or a.filters is distinct from filters then raise exception 'question_attempt_conflict' using errcode='40001';end if;
  return cri_question_private.attempt_state(a.id);
 end if;
 if recovery is not null then
  prior:=cri_question_private.attempt_for(recovery);
  if prior.edition_id<>p_edition or prior.course_type<>typ or prior.status<>'finished' or p_mode<>'training' then raise exception 'question_recovery_invalid' using errcode='22023';end if;
  if not exists(select 1 from cri_question_private.quiz_attempt_items i left join cri_question_private.quiz_answers ans using(attempt_id,position) where i.attempt_id=prior.id and ans.is_correct is distinct from true) then raise exception 'question_recovery_empty' using errcode='22023';end if;
 end if;
 if exists(select 1 from unnest(objectives) x where not exists(select 1 from cri_question_private.practice_candidates(typ) c where c.objective_id=x)) or exists(select 1 from unnest(topics) x where not exists(select 1 from cri_question_private.practice_candidates(typ) c join cri_question_private.question_topic_links l on l.revision_id=c.revision_id and l.course_type=typ where l.topic_id=x)) then raise exception 'question_filter_unavailable' using errcode='22023';end if;
 update cri_question_private.quiz_attempts set status='expired' where user_id=auth.uid() and status='active' and expires_at<=now();
 if exists(select 1 from cri_question_private.quiz_attempts where user_id=auth.uid() and edition_id=p_edition and status='active') then raise exception 'question_attempt_active' using errcode='55000';end if;
 if (select count(*) from cri_question_private.quiz_attempts where user_id=auth.uid() and created_at>=now()-interval '24 hours')>=30 then raise exception 'question_attempt_rate_limit' using errcode='54000';end if;
 select count(*) into pool_count from cri_question_private.practice_candidates(typ);
 if pool_count=0 then raise exception 'question_pool_empty' using errcode='22023';end if;
 if pool_count>5000 then raise exception 'question_pool_capacity' using errcode='54000';end if;
 insert into cri_question_private.quiz_attempts(user_id,edition_id,course_type,request_id,mode,requested_count,filters)
 values(auth.uid(),p_edition,typ,p_request,p_mode,p_count,filters) returning id into aid;
 -- One randomized choice from each connected component of ID/prompt/group.
 -- Restrict every expansion to the same eligible approved practice pool.
 for rec in
  select c.* from cri_question_private.practice_candidates(typ) c
  where (case when c.content ? 'type' then c.content->>'type' else 'single' end) in (select jsonb_array_elements_text(coalesce(filters->'types','["single"]'::jsonb)))
   and ((c.difficulty between min_d and max_d) or (c.difficulty is null and unclassified))
   and (cardinality(objectives)=0 or c.objective_id=any(objectives))
   and (cardinality(topics)=0 or exists(select 1 from cri_question_private.question_topic_links l where l.revision_id=c.revision_id and l.course_type=typ and l.topic_id=any(topics)))
   and (recovery is null or exists(
    select 1 from cri_question_private.quiz_attempt_items i
    join cri_question_private.question_revisions old on old.id=i.revision_id
    left join cri_question_private.quiz_answers ans using(attempt_id,position)
    where i.attempt_id=recovery and ans.is_correct is distinct from true
    and (i.question_id=c.id or (i.group_id is not null and i.group_id=c.group_id) or (i.hash_it is not null and i.hash_it=c.hash_it) or (i.hash_en is not null and i.hash_en=c.hash_en) or (old.objective_id is not null and old.objective_id=c.objective_id))
   ))
  order by random()
 loop
  if rec.id=any(blocked) then continue;end if;
  -- Serialize against revocation and group edits; a concurrent invalidated share
  -- is skipped rather than silently used in a newly created attempt.
  perform 1 from cri_question_private.questions q join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  where q.id=rec.id and q.course_type=typ and q.purpose='practice' and q.archived_at is null and q.group_id is not distinct from rec.group_id and sh.revision_id=rec.revision_id for share of q,sh;
  if not found then continue;end if;
  with recursive peers(id,group_id,hash_it,hash_en) as (
   select rec.id,rec.group_id,rec.hash_it,rec.hash_en
   union
   select c.id,c.group_id,c.hash_it,c.hash_en from peers p cross join cri_question_private.practice_candidates(typ) c
   where (p.group_id is not null and p.group_id=c.group_id) or (p.hash_it is not null and p.hash_it=c.hash_it) or (p.hash_en is not null and p.hash_en=c.hash_en)
  ) select array_agg(id) into component from peers;
  if blocked && component then blocked:=blocked||component;continue;end if;
  blocked:=blocked||component;
  select coalesce(array_agg(k order by random()),array[]::integer[]) into options from generate_series(0,coalesce(jsonb_array_length(rec.content->'options'),0)-1) k;
  n:=n+1;
  insert into cri_question_private.quiz_attempt_items(attempt_id,position,question_id,revision_id,group_id,hash_it,hash_en,option_order)
  values(aid,n,rec.id,rec.revision_id,rec.group_id,rec.hash_it,rec.hash_en,options);
  exit when n>=p_count;
 end loop;
 if n=0 then raise exception using message=case when recovery is not null then 'question_recovery_empty' else 'question_filter_empty' end,errcode='22023';end if;
 update cri_question_private.quiz_attempts set item_count=n where id=aid;
 return cri_question_private.attempt_state(aid);
end $$;
create or replace function cri_question_private.attempt_state(p_attempt uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;items jsonb;correct_count int;
begin
 a:=cri_question_private.attempt_for(p_attempt);
 select coalesce(jsonb_agg(jsonb_build_object('position',i.position,'questionId',i.question_id,'revisionId',i.revision_id,'prompt',r.content->'prompt')
  ||case when r.format='legacy-single' then jsonb_build_object('options',o.options,'selectedIndex',ans.selected_index)
       ||case when a.status='finished' then jsonb_build_object('isCorrect',coalesce(ans.is_correct,false),'correctIndex',array_position(i.option_order,(s.answer_key->>'correct')::int)-1,'explanation',s.answer_key->'explanation') else '{}'::jsonb end
      else jsonb_build_object('type',r.content->>'type','response',ans.response)
       ||case when r.content->>'type'='completion' then '{}'::jsonb else jsonb_build_object('options',o.options) end
       ||case when r.content->>'type'='matching' then jsonb_build_object('left',r.content->'left') else '{}'::jsonb end
       ||case when a.status='finished' then jsonb_build_object('isCorrect',coalesce(ans.is_correct,false),'correctResponse',cri_question_private.display_solution(r.content,s.answer_key,i.option_order),'explanation',s.answer_key->'explanation') else '{}'::jsonb end
      end order by i.position),'[]'::jsonb),count(*) filter(where ans.is_correct=true)
 into items,correct_count from cri_question_private.quiz_attempt_items i
 join cri_question_private.question_revisions r on r.id=i.revision_id
 join cri_question_private.question_solutions s on s.revision_id=r.id
 left join cri_question_private.quiz_answers ans using(attempt_id,position)
 cross join lateral(select coalesce(jsonb_agg(r.content->'options'->x.value order by x.ord),'[]'::jsonb) options from unnest(i.option_order) with ordinality x(value,ord)) o
 where i.attempt_id=a.id;
 return jsonb_build_object('id',a.id,'mode',a.mode,'status',case when a.status='active' and a.expires_at<=now() then 'expired' else a.status end,
  'filters',a.filters,'requestedCount',a.requested_count,'itemCount',a.item_count,'shortfall',a.requested_count-a.item_count,'expiresAt',a.expires_at,'items',items)
  ||case when a.status='finished' then jsonb_build_object('correctCount',correct_count,'finishedAt',a.finished_at) else '{}'::jsonb end;
end $$;
create or replace function cri_question_private.answer_practice(p_attempt uuid,p_position int,p_selected int) returns boolean
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;sz int;
begin
 a:=cri_question_private.attempt_for(p_attempt);
 select * into a from cri_question_private.quiz_attempts where id=a.id for update;
 if a.status<>'active' or a.expires_at<=now() then raise exception 'question_attempt_closed' using errcode='55000';end if;
 select cardinality(i.option_order) into sz from cri_question_private.quiz_attempt_items i join cri_question_private.question_revisions r on r.id=i.revision_id and r.format='legacy-single' where i.attempt_id=a.id and i.position=p_position;
 if not found or p_selected is null or p_selected<0 or p_selected>=sz then raise exception 'question_answer_invalid' using errcode='22023';end if;
 insert into cri_question_private.quiz_answers(attempt_id,position,selected_index) values(a.id,p_position,p_selected)
 on conflict(attempt_id,position) do update set selected_index=excluded.selected_index,answered_at=now();
 return true;
end $$;
create or replace function cri_question_private.finish_practice(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;
begin
 a:=cri_question_private.attempt_for(p_attempt);
 select * into a from cri_question_private.quiz_attempts where id=a.id for update;
 if a.status='finished' then return cri_question_private.attempt_state(a.id);end if;
 if a.status<>'active' or a.expires_at<=now() then raise exception 'question_attempt_closed' using errcode='55000';end if;
 update cri_question_private.quiz_answers ans set is_correct=case when r.format='legacy-single' then (i.option_order[ans.selected_index+1]=(s.answer_key->>'correct')::int) else cri_question_private.grade_advanced(r.content,s.answer_key,i.option_order,ans.response) end
 from cri_question_private.quiz_attempt_items i join cri_question_private.question_solutions s on s.revision_id=i.revision_id join cri_question_private.question_revisions r on r.id=i.revision_id
 where i.attempt_id=a.id and ans.attempt_id=i.attempt_id and ans.position=i.position;
 update cri_question_private.quiz_attempts set status='finished',finished_at=now() where id=a.id;
 return cri_question_private.attempt_state(a.id);
end $$;
create function cri_question_private.answer_typed_practice(p_attempt uuid,p_position int,p_response jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;item record;
begin
 a:=cri_question_private.attempt_for(p_attempt);
 select * into a from cri_question_private.quiz_attempts where id=a.id for update;
 if a.status<>'active' or a.expires_at<=now() then raise exception 'question_attempt_closed' using errcode='55000';end if;
 select r.content,cardinality(i.option_order) n into item from cri_question_private.quiz_attempt_items i join cri_question_private.question_revisions r on r.id=i.revision_id and r.format='assessment-v1' where i.attempt_id=a.id and i.position=p_position;
 if not found or p_response is null or octet_length(p_response::text)>10000 or not cri_question_private.valid_advanced_response(item.content,p_response,item.n) then raise exception 'question_answer_invalid' using errcode='22023';end if;
 insert into cri_question_private.quiz_answers(attempt_id,position,response) values(a.id,p_position,p_response)
 on conflict(attempt_id,position) do update set response=excluded.response,answered_at=now();
 return true;
end $$;
create function public.cri_qb_answer_typed_practice(p_attempt uuid,p_position int,p_response jsonb) returns boolean
language sql security invoker set search_path='' as $$ select cri_question_private.answer_typed_practice(p_attempt,p_position,p_response) $$;
revoke all on function cri_question_private.valid_indices(jsonb,int,int,int),cri_question_private.valid_labels(jsonb),cri_question_private.completion_norm(text),cri_question_private.valid_advanced_payload(jsonb),cri_question_private.display_solution(jsonb,jsonb,int[]),cri_question_private.valid_advanced_response(jsonb,jsonb,int),cri_question_private.grade_advanced(jsonb,jsonb,int[],jsonb),cri_question_private.answer_typed_practice(uuid,int,jsonb),public.cri_qb_answer_typed_practice(uuid,int,jsonb) from public,anon,authenticated;
grant execute on function cri_question_private.answer_typed_practice(uuid,int,jsonb),public.cri_qb_answer_typed_practice(uuid,int,jsonb) to authenticated;
commit;
