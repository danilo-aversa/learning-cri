-- QB-12: revision-bound topic classification. No automatic national taxonomy.
begin;
alter table cri_question_private.question_topics add column origin_course_uid uuid references public.cri_courses(id),add column created_by uuid references auth.users(id),add column normalized_key text;
alter table cri_question_private.question_topics add check((origin_course_uid is null and created_by is null and normalized_key is null) or (origin_course_uid is not null and created_by is not null and normalized_key is not null and normalized_key ~ '^[0-9a-f]{64}$'));
create unique index qb_course_topic_exact on cri_question_private.question_topics(origin_course_uid,course_type,normalized_key) where origin_course_uid is not null;
create trigger qb_topic_immutable before update or delete on cri_question_private.question_topics for each row execute function cri_question_private.immutable_row();
create trigger qb_topic_link_immutable before update or delete on cri_question_private.question_topic_links for each row execute function cri_question_private.immutable_row();
revoke insert on cri_question_private.question_topic_links from service_role;
create function cri_question_private.guard_topic_link() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from cri_question_private.question_shares where revision_id=new.revision_id)
 or exists(select 1 from cri_question_private.question_share_requests where revision_id=new.revision_id)
 or exists(select 1 from cri_question_private.course_question_revisions where revision_id=new.revision_id)
 or exists(select 1 from cri_question_private.question_adoptions where source_revision_id=new.revision_id)
 or exists(select 1 from cri_question_private.homework_adoptions where source_revision_id=new.revision_id)
 or exists(select 1 from cri_question_private.quiz_attempt_items where revision_id=new.revision_id)
 then raise exception 'question_history_immutable' using errcode='42501';end if;
 return new;
end $$;
create trigger qb_topic_link_guard before insert on cri_question_private.question_topic_links for each row execute function cri_question_private.guard_topic_link();
create function cri_question_private.revision_topics(p_revision uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title) order by t.title->>'it',t.id),'[]'::jsonb)
 from cri_question_private.question_topic_links l join cri_question_private.question_topics t on t.id=l.topic_id and t.course_type=l.course_type where l.revision_id=p_revision
$$;
create function cri_question_private.save_classified_question(p_course uuid,p_question uuid,p_expected uuid,p_payload jsonb,p_objective uuid,p_objective_title jsonb,p_source text,p_difficulty int,p_topic_ids uuid[],p_new_topics jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;q cri_question_private.questions;prev cri_question_private.question_revisions;obj uuid;rev uuid;n int;qid text;content jsonb;src jsonb;opt jsonb;tag jsonb;tid uuid;tag_ids uuid[];tag_key text;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into c from public.cri_courses where id=p_course and archived_at is null for share;
 if not found or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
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
  if not found or prev.id is distinct from p_expected or prev.format<>'legacy-single' then raise exception 'question_revision_conflict' using errcode='40001';end if;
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
 content:=jsonb_build_object('id',qid,'prompt',p_payload->'prompt','options',p_payload->'options');
 if prev.content ? 'concept' then content:=content||jsonb_build_object('concept',prev.content->'concept');end if;
 if prev.content ? 'moduleId' then content:=content||jsonb_build_object('moduleId',prev.content->'moduleId');end if;
 insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref,difficulty,authored_by)
 values(q.id,c.type_code,n,'legacy-single',content,obj,src,p_difficulty,auth.uid()) returning id into rev;
 insert into cri_question_private.question_solutions(revision_id,answer_key)
 values(rev,jsonb_build_object('correct',p_payload->'correct','explanation',p_payload->'explanation'));
 insert into cri_question_private.question_topic_links(revision_id,topic_id,course_type) select rev,x,c.type_code from unnest(tag_ids) x;
 return jsonb_build_object('id',q.id,'revisionId',rev,'revision',n);
end $$;
create or replace function cri_question_private.authoring_metadata(p_course uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 return jsonb_build_object('objectives',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title) order by title->>'it',id) from cri_question_private.question_objectives where origin_course_uid=c.id and course_type=c.type_code),'[]'::jsonb),
 'topics',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title) order by t.title->>'it',t.id) from cri_question_private.question_topics t where t.course_type=c.type_code and (t.origin_course_uid is null or t.origin_course_uid=c.id or exists(select 1 from cri_question_private.question_topic_links l join cri_question_private.practice_candidates(c.type_code) pc on pc.revision_id=l.revision_id where l.topic_id=t.id) or exists(select 1 from cri_question_private.question_topic_links l join cri_question_private.question_revisions rv on rv.id=l.revision_id join cri_question_private.questions ownq on ownq.id=rv.question_id where l.topic_id=t.id and ownq.origin_course_uid=c.id))),'[]'::jsonb),
 'groups',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label) order by label,id) from cri_question_private.question_groups where origin_course_uid=c.id and course_type=c.type_code),'[]'::jsonb));
end $$;
create or replace function cri_question_private.course_bank(p_course uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not exists(
  select 1 from public.cri_courses c where c.id=p_course and c.archived_at is null and cri_schedule_private.course_staff(c.organization_id,c.course_id))
 then raise exception 'question_bank_forbidden' using errcode='42501';end if;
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
  where q.origin_course_uid=p_course and q.archived_at is null and (p_after is null or q.id>p_after) order by q.id limit p_limit
 ) x;
 return result;
end $$;
create or replace function cri_question_private.share_review_queue(p_org uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.member(p_org,array['admin','reviewer']) then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select a.id,jsonb_build_object('id',a.id,'questionId',q.id,'revisionId',r.id,'courseType',q.course_type,'revision',r.revision,'requestedBy',a.requested_by,'requestedAt',a.requested_at,
   'canDecide',auth.uid()<>a.requested_by and auth.uid()<>q.custodian_id and auth.uid() is distinct from q.author_id and auth.uid() is distinct from r.authored_by,
   'payload',r.content||s.answer_key,'source',r.source_ref,'topics',cri_question_private.revision_topics(r.id)) as row
  from cri_question_private.question_share_requests a join cri_question_private.questions q on q.id=a.question_id
  join cri_question_private.question_revisions r on r.id=a.revision_id join cri_question_private.question_solutions s on s.revision_id=r.id
  where a.organization_id=p_org and a.status='submitted' and (p_after is null or a.id>p_after) order by a.id limit p_limit
 ) x;
 return result;
end $$;
create or replace function cri_question_private.save_question(p_course uuid,p_question uuid,p_expected uuid,p_payload jsonb,p_objective uuid,p_objective_title jsonb,p_source text,p_difficulty int)
returns jsonb language sql security definer set search_path='' as $$ select cri_question_private.save_classified_question(p_course,p_question,p_expected,p_payload,p_objective,p_objective_title,p_source,p_difficulty,null,null) $$;
create function public.cri_qb_save_classified_question(p_course uuid,p_question uuid,p_expected uuid,p_payload jsonb,p_objective uuid,p_objective_title jsonb,p_source text,p_difficulty int,p_topic_ids uuid[],p_new_topics jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select cri_question_private.save_classified_question(p_course,p_question,p_expected,p_payload,p_objective,p_objective_title,p_source,p_difficulty,p_topic_ids,p_new_topics) $$;
revoke all on function cri_question_private.guard_topic_link(),cri_question_private.revision_topics(uuid),cri_question_private.save_classified_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int,uuid[],jsonb),public.cri_qb_save_classified_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int,uuid[],jsonb) from public,anon,authenticated;
grant execute on function cri_question_private.save_classified_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int,uuid[],jsonb),public.cri_qb_save_classified_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int,uuid[],jsonb) to authenticated;
commit;
