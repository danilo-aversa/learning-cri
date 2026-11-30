-- QB-08: explicit authoring of private practice questions and local equivalence.
-- No permission to modify a published release or a historical answer key.
begin;
alter table cri_question_private.question_groups add column origin_course_uid uuid references public.cri_courses(id);
create index qb_groups_origin on cri_question_private.question_groups(origin_course_uid,id);
create table cri_question_private.question_group_events(
 id uuid primary key default gen_random_uuid(),question_id uuid not null references cri_question_private.questions(id),
 previous_group_id uuid references cri_question_private.question_groups(id),new_group_id uuid references cri_question_private.question_groups(id),
 actor_id uuid not null references auth.users(id),created_at timestamptz not null default now(),
 check(previous_group_id is distinct from new_group_id)
);
alter table cri_question_private.question_group_events enable row level security;
revoke all on cri_question_private.question_group_events from public,anon,authenticated,service_role;
grant select on cri_question_private.question_group_events to service_role;
create trigger qb_group_event_immutable before update or delete on cri_question_private.question_group_events for each row execute function cri_question_private.immutable_row();
-- Authoring only accepts bounded bilingual text with known keys.
create function cri_question_private.valid_bilingual(v jsonb,p_max int) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='object' then
   v ?& array['it','en'] and (v-'it'-'en')='{}'::jsonb
   and jsonb_typeof(v->'it')='string' and jsonb_typeof(v->'en')='string'
   and length(btrim(v->>'it')) between 1 and p_max and length(btrim(v->>'en')) between 1 and p_max
 else false end
$$;
create function cri_question_private.save_question(p_course uuid,p_question uuid,p_expected uuid,p_payload jsonb,p_objective uuid,p_objective_title jsonb,p_source text,p_difficulty int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;q cri_question_private.questions;prev cri_question_private.question_revisions;obj uuid;rev uuid;n int;qid text;content jsonb;src jsonb;opt jsonb;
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
 return jsonb_build_object('id',q.id,'revisionId',rev,'revision',n);
end $$;
create function cri_question_private.authoring_metadata(p_course uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 return jsonb_build_object('objectives',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title) order by title->>'it',id) from cri_question_private.question_objectives where origin_course_uid=c.id and course_type=c.type_code),'[]'::jsonb),
 'groups',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label) order by label,id) from cri_question_private.question_groups where origin_course_uid=c.id and course_type=c.type_code),'[]'::jsonb));
end $$;
create function cri_question_private.set_group(p_course uuid,p_question uuid,p_expected uuid,p_group uuid,p_label text) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;q cri_question_private.questions;gid uuid;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null for share;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into q from cri_question_private.questions where id=p_question and origin_course_uid=c.id for update;
 if not found or q.archived_at is not null or q.purpose<>'practice' or q.course_type<>c.type_code then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if q.group_id is distinct from p_expected then raise exception 'question_revision_conflict' using errcode='40001';end if;
 if p_group is not null and p_label is not null then raise exception 'question_invalid_group' using errcode='22023';end if;
 if p_group is not null then
  select id into gid from cri_question_private.question_groups where id=p_group and origin_course_uid=c.id and course_type=c.type_code;
  if not found then raise exception 'question_invalid_group' using errcode='22023';end if;
 elsif p_label is not null then
  if length(btrim(p_label)) not between 1 and 200 then raise exception 'question_invalid_group' using errcode='22023';end if;
  insert into cri_question_private.question_groups(course_type,label,created_by,origin_course_uid) values(c.type_code,btrim(p_label),auth.uid(),c.id) returning id into gid;
 end if;
 if gid is distinct from q.group_id then
  update cri_question_private.questions set group_id=gid where id=q.id;
  insert into cri_question_private.question_group_events(question_id,previous_group_id,new_group_id,actor_id) values(q.id,q.group_id,gid,auth.uid());
 end if;
 return gid;
end $$;
-- Exact-match candidates show only the teacher's own bank or independently
-- approved practice revisions of this course type, never hidden private items.
create function cri_question_private.duplicate_candidates(p_course uuid,p_prompt jsonb,p_exclude uuid default null) returns jsonb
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
 where q.course_type=c.type_code and q.purpose='practice' and q.archived_at is null and q.id is distinct from p_exclude and r.format='legacy-single'
 and (r.hash_it=hi or r.hash_en=he) and (
 (q.origin_course_uid=c.id and r.revision=(select max(revision) from cri_question_private.question_revisions where question_id=q.id))
 or exists(select 1 from cri_question_private.question_shares s where s.question_id=q.id and s.revision_id=r.id and s.revoked_at is null))
 order by q.id,r.id limit 50) x),'[]'::jsonb);
end $$;
create function public.cri_qb_save_question(p_course uuid,p_question uuid,p_expected uuid,p_payload jsonb,p_objective uuid,p_objective_title jsonb,p_source text,p_difficulty int) returns jsonb language sql security invoker set search_path='' as $$ select cri_question_private.save_question(p_course,p_question,p_expected,p_payload,p_objective,p_objective_title,p_source,p_difficulty) $$;
create function public.cri_qb_authoring_metadata(p_course uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select cri_question_private.authoring_metadata(p_course) $$;
create function public.cri_qb_set_group(p_course uuid,p_question uuid,p_expected uuid,p_group uuid,p_label text) returns uuid language sql security invoker set search_path='' as $$ select cri_question_private.set_group(p_course,p_question,p_expected,p_group,p_label) $$;
create function public.cri_qb_duplicate_candidates(p_course uuid,p_prompt jsonb,p_exclude uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$ select cri_question_private.duplicate_candidates(p_course,p_prompt,p_exclude) $$;
revoke all on function cri_question_private.valid_bilingual(jsonb,int),cri_question_private.save_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int),cri_question_private.authoring_metadata(uuid),cri_question_private.set_group(uuid,uuid,uuid,uuid,text),cri_question_private.duplicate_candidates(uuid,jsonb,uuid),public.cri_qb_save_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int),public.cri_qb_authoring_metadata(uuid),public.cri_qb_set_group(uuid,uuid,uuid,uuid,text),public.cri_qb_duplicate_candidates(uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function cri_question_private.save_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int),cri_question_private.authoring_metadata(uuid),cri_question_private.set_group(uuid,uuid,uuid,uuid,text),cri_question_private.duplicate_candidates(uuid,jsonb,uuid),public.cri_qb_save_question(uuid,uuid,uuid,jsonb,uuid,jsonb,text,int),public.cri_qb_authoring_metadata(uuid),public.cri_qb_set_group(uuid,uuid,uuid,uuid,text),public.cri_qb_duplicate_candidates(uuid,jsonb,uuid) to authenticated;
commit;
