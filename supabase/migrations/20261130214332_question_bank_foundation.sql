-- TW-06 QB-01..05: additive central bank, private by default.
-- Existing course packages and student progress are unchanged. Only historical
-- practice material is imported. Import is lossless, replay-safe and never shares.
begin;
create schema cri_question_private;
revoke all on schema cri_question_private from public,anon,authenticated;
grant usage on schema cri_question_private to service_role;
create function cri_question_private.normalized_text(v text) returns text
language sql immutable strict set search_path='' as $$
 select btrim(regexp_replace(regexp_replace(btrim(regexp_replace(translate(lower(normalize(v,NFKC)), '‘’‐‑‒–—', '''''-----'), '[[:space:]]+', ' ', 'g')), '[?!.,;:…]+$', ''), '[,;:!?]+(?= )', '', 'g'))
$$;
create function cri_question_private.text_hash(v text) returns text
language sql immutable strict set search_path='' as $$
 select encode(sha256(convert_to(cri_question_private.normalized_text(v),'UTF8')),'hex')
$$;
create table cri_question_private.question_groups(
 id uuid primary key default gen_random_uuid(),course_type text not null references public.cri_course_types(code),
 label text not null check(length(btrim(label)) between 1 and 200),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),unique(id,course_type)
);
create table cri_question_private.question_objectives(
 id uuid primary key default gen_random_uuid(),course_type text not null references public.cri_course_types(code),
 origin_course_uid uuid references public.cri_courses(id),legacy_key text,
 title jsonb not null check(jsonb_typeof(title)='object'),
 check((origin_course_uid is null)=(legacy_key is null)),
 unique(origin_course_uid,legacy_key),unique(id,course_type)
);
create table cri_question_private.question_topics(
 id uuid primary key default gen_random_uuid(),course_type text not null references public.cri_course_types(code),
 code text not null check(length(code) between 1 and 100),title jsonb not null check(jsonb_typeof(title)='object'),
 unique(course_type,code),unique(id,course_type)
);
create table cri_question_private.questions(
 id uuid primary key default gen_random_uuid(),course_type text not null references public.cri_course_types(code),
 origin_course_uid uuid not null references public.cri_courses(id),
 custodian_id uuid not null references auth.users(id),author_id uuid references auth.users(id),
 legacy_id text check(legacy_id is null or legacy_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),
 purpose text not null check(purpose in ('practice','reserved')),
 group_id uuid,created_at timestamptz not null default now(),archived_at timestamptz,
 unique(origin_course_uid,legacy_id),unique(id,course_type),unique(id,origin_course_uid),
 foreign key(group_id,course_type) references cri_question_private.question_groups(id,course_type),
 check(legacy_id is null or purpose='practice')
);
create table cri_question_private.question_revisions(
 id uuid primary key default gen_random_uuid(),question_id uuid not null,
 course_type text not null,revision integer not null check(revision>0),format text not null check(format in ('legacy-single','assessment-v1')),
 content jsonb not null check(jsonb_typeof(content)='object' and not(content ?| array['correct','accepted','rubric','explanation','solution','hint'])),
 objective_id uuid not null,source_ref jsonb not null check(jsonb_typeof(source_ref)='object'),
 difficulty smallint check(difficulty between 1 and 5),authored_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 hash_it text generated always as (cri_question_private.text_hash(content->'prompt'->>'it')) stored,
 hash_en text generated always as (cri_question_private.text_hash(content->'prompt'->>'en')) stored,
 foreign key(question_id,course_type) references cri_question_private.questions(id,course_type),
 foreign key(objective_id,course_type) references cri_question_private.question_objectives(id,course_type),
 unique(question_id,revision),unique(id,question_id),unique(id,course_type),
 check(octet_length(content::text)<=1000000)
);
create index question_hash_it on cri_question_private.question_revisions(course_type,hash_it);
create index question_hash_en on cri_question_private.question_revisions(course_type,hash_en);
create index question_group_idx on cri_question_private.questions(group_id);
create index question_origin_idx on cri_question_private.questions(origin_course_uid,id);
-- Never exposed through generic revision reads. Solution and answer explanation
-- are separate even for legacy practice material. The assessment-v1 format is
-- reserved for a future trusted validator; no browser can write any format.
create table cri_question_private.question_solutions(
 revision_id uuid primary key references cri_question_private.question_revisions(id),
 answer_key jsonb not null check(jsonb_typeof(answer_key)='object' and octet_length(answer_key::text)<=1000000)
);
create table cri_question_private.question_topic_links(
 revision_id uuid not null,topic_id uuid not null,course_type text not null,
 primary key(revision_id,topic_id),
 foreign key(revision_id,course_type) references cri_question_private.question_revisions(id,course_type),
 foreign key(topic_id,course_type) references cri_question_private.question_topics(id,course_type)
);
-- Explicit owner consent AND independent approval of an exact revision are
-- prerequisites to national practice sharing. No imported row is auto-approved.
create table cri_question_private.question_shares(
 id uuid primary key default gen_random_uuid(),question_id uuid not null,revision_id uuid not null,
 authorized_by uuid not null references auth.users(id),approved_by uuid not null references auth.users(id),
 authorized_at timestamptz not null default now(),approved_at timestamptz not null default now(),revoked_at timestamptz,
 foreign key(revision_id,question_id) references cri_question_private.question_revisions(id,question_id),
 check(authorized_by<>approved_by),check(approved_at>=authorized_at),check(revoked_at is null or revoked_at>=approved_at)
);
create unique index question_share_active on cri_question_private.question_shares(question_id) where revoked_at is null;
create table cri_question_private.course_question_revisions(
 version_id uuid not null references public.cri_course_versions(id),
 legacy_id text not null,question_id uuid not null,revision_id uuid not null,
 storage_position integer not null,
 primary key(version_id,legacy_id),unique(version_id,legacy_id,revision_id),
 foreign key(revision_id,question_id) references cri_question_private.question_revisions(id,question_id),
 foreign key(version_id,storage_position) references public.cri_course_units(version_id,position)
);
create table cri_question_private.lesson_questions(
 version_id uuid not null,lesson_id text not null,reference_path text not null,
 legacy_id text not null,revision_id uuid not null,
 primary key(version_id,lesson_id,reference_path),
 foreign key(version_id,lesson_id) references public.cri_course_units(version_id,lesson_id),
 foreign key(version_id,legacy_id,revision_id) references cri_question_private.course_question_revisions(version_id,legacy_id,revision_id)
);
create table cri_question_private.import_receipts(
 version_id uuid primary key references public.cri_course_versions(id),source_digest text not null,
 question_count integer not null,link_count integer not null,imported_at timestamptz not null default now()
);
-- Browser roles have no table grants. Defense in depth: no permissive RLS.
do $$ declare t text;begin
 foreach t in array array['question_groups','question_objectives','question_topics','questions','question_revisions','question_solutions','question_topic_links','question_shares','course_question_revisions','lesson_questions','import_receipts'] loop
  execute format('alter table cri_question_private.%I enable row level security',t);
  execute format('revoke all on cri_question_private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert on cri_question_private.%I to service_role',t);
 end loop;
end $$;
grant update(group_id,archived_at) on cri_question_private.questions to service_role;
grant update(revoked_at) on cri_question_private.question_shares to service_role;
-- Append-only history even for service-role commands.
create function cri_question_private.immutable_row() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'question_history_immutable' using errcode='42501';end $$;
create trigger question_revision_immutable before update or delete on cri_question_private.question_revisions for each row execute function cri_question_private.immutable_row();
create trigger question_solution_immutable before update or delete on cri_question_private.question_solutions for each row execute function cri_question_private.immutable_row();
create trigger question_release_pin_immutable before update or delete on cri_question_private.course_question_revisions for each row execute function cri_question_private.immutable_row();
create trigger question_lesson_pin_immutable before update or delete on cri_question_private.lesson_questions for each row execute function cri_question_private.immutable_row();
create trigger question_import_receipt_immutable before update or delete on cri_question_private.import_receipts for each row execute function cri_question_private.immutable_row();
create function cri_question_private.share_guard() returns trigger language plpgsql set search_path='' as $$
declare q cri_question_private.questions;
begin
 select * into q from cri_question_private.questions where id=new.question_id;
 if not found or q.purpose<>'practice' or q.archived_at is not null or q.custodian_id<>new.authorized_by
 or new.approved_by is not distinct from q.author_id
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.approved_by and m.active and m.role in ('admin','reviewer'))
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.authorized_by and m.active and m.role in ('teacher','admin'))
 then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_solutions s where s.revision_id=new.revision_id) then raise exception 'question_solution_missing' using errcode='22023';end if;
 return new;
end $$;
create trigger question_share_guard before insert on cri_question_private.question_shares for each row execute function cri_question_private.share_guard();
-- Lossless import of legacy versions. Course registry supplies the custodian,
-- not the unknown historical author. Local concept IDs are not global topics.
create function cri_question_private.import_version(p_version uuid) returns integer
language plpgsql security invoker set search_path='' as $$
declare v public.cri_course_versions;c public.cri_courses;rec record;qr cri_question_private.questions;
 rev_id uuid;obj_id uuid;concept jsonb;src jsonb;src_key text;digest text;n integer:=0;links integer:=0;old cri_question_private.import_receipts;next_revision integer;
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
  select value into strict concept from public.cri_course_units u cross join lateral jsonb_array_elements(u.concepts) where u.version_id=p_version and value->>'id'=rec.q->>'concept';
  src_key:=concept->>'source';
  select distinct u.sources->src_key into strict src from public.cri_course_units u where u.version_id=p_version and u.sources ? src_key;
  insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title)
   values(c.type_code,c.id,concept->>'id',concept->'title') on conflict(origin_course_uid,legacy_key) do nothing;
  select id into strict obj_id from cri_question_private.question_objectives where origin_course_uid=c.id and legacy_key=concept->>'id' and course_type=c.type_code;
  insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,legacy_id,purpose)
   values(c.type_code,c.id,c.owner_id,rec.q->>'id','practice') on conflict(origin_course_uid,legacy_id) do nothing;
  select * into strict qr from cri_question_private.questions where origin_course_uid=c.id and legacy_id=rec.q->>'id' and course_type=c.type_code and purpose='practice';
  select coalesce(max(revision),0)+1 into next_revision from cri_question_private.question_revisions where question_id=qr.id;
  insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref)
   values(qr.id,c.type_code,next_revision,'legacy-single',rec.q-'correct'-'explanation',obj_id,jsonb_build_object('key',src_key,'source',src,'concept',concept)) returning id into rev_id;
  insert into cri_question_private.question_solutions(revision_id,answer_key)
   values(rev_id,jsonb_build_object('correct',rec.q->'correct')||case when rec.q ? 'explanation' then jsonb_build_object('explanation',rec.q->'explanation') else '{}'::jsonb end);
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
-- Public wrapper is INVOKER, and executable solely by a trusted server.
create function public.cri_qb_import_version(p_version uuid) returns integer
language sql security invoker set search_path='' as $$
 select cri_question_private.import_version(p_version)
$$;
revoke all on all functions in schema cri_question_private from public,anon,authenticated;
grant execute on function cri_question_private.normalized_text(text),cri_question_private.text_hash(text),cri_question_private.import_version(uuid) to service_role;
revoke all on function public.cri_qb_import_version(uuid) from public,anon,authenticated;
grant execute on function public.cri_qb_import_version(uuid) to service_role;
-- Read API: private DEFINER helpers perform explicit caller authorization,
-- public INVOKER wrappers only delegate. No arbitrary table/solution reads.
create function cri_question_private.course_bank(p_course uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not exists(
  select 1 from public.cri_courses c where c.id=p_course and c.archived_at is null and cri_schedule_private.course_staff(c.organization_id,c.course_id))
 then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select q.id,jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'courseType',q.course_type,'legacyId',q.legacy_id,'authorId',q.author_id,'groupId',q.group_id,'objectiveId',r.objective_id,'source',r.source_ref,'format',r.format,'difficulty',r.difficulty,'visibility',case when q.purpose='reserved' then 'reserved' when exists(select 1 from cri_question_private.question_shares sh where sh.question_id=q.id and sh.revision_id=r.id and sh.revoked_at is null) then 'shared' else 'private' end,'payload',r.content||s.answer_key) as row
  from cri_question_private.questions q
  join lateral(select * from cri_question_private.question_revisions r where r.question_id=q.id order by r.revision desc limit 1) r on true
  join cri_question_private.question_solutions s on s.revision_id=r.id
  where q.origin_course_uid=p_course and q.archived_at is null and (p_after is null or q.id>p_after) order by q.id limit p_limit
 ) x;
 return result;
end $$;
create function public.cri_qb_course_bank(p_course uuid,p_after uuid default null,p_limit int default 50) returns jsonb
language sql stable security invoker set search_path='' as $$
 select cri_question_private.course_bank(p_course,p_after,p_limit)
$$;
-- Shared practice only; caller proves an actual enrollment/authorized edition.
-- Never return answers, owner IDs, course identifiers or unapproved revisions.
create function cri_question_private.practice_pool(p_edition uuid,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare typ text;result jsonb;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_pool_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 select c.type_code into strict typ from public.cri_course_editions e join public.cri_courses c using(organization_id,course_id) where e.id=p_edition and c.archived_at is null;
 select coalesce(jsonb_agg(x.row order by x.id),'[]'::jsonb) into result from (
  select q.id,jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'courseType',q.course_type,'groupId',q.group_id,'objectiveId',r.objective_id,'difficulty',r.difficulty,'format',r.format,
    'visibility','shared','sharedApproved',true,
    'prompt',r.content->'prompt','options',r.content->'options') as row
  from cri_question_private.questions q join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id
  where q.course_type=typ and q.purpose='practice' and q.archived_at is null and r.format='legacy-single'
    and (p_after is null or q.id>p_after) order by q.id limit p_limit
 ) x;
 return result;
end $$;
create function public.cri_qb_practice_pool(p_edition uuid,p_after uuid default null,p_limit int default 50) returns jsonb
language sql stable security invoker set search_path='' as $$
 select cri_question_private.practice_pool(p_edition,p_after,p_limit)
$$;
revoke all on function cri_question_private.course_bank(uuid,uuid,int),cri_question_private.practice_pool(uuid,uuid,int),public.cri_qb_course_bank(uuid,uuid,int),public.cri_qb_practice_pool(uuid,uuid,int) from public,anon,authenticated;
grant usage on schema cri_question_private to authenticated;
grant execute on function cri_question_private.course_bank(uuid,uuid,int),cri_question_private.practice_pool(uuid,uuid,int),public.cri_qb_course_bank(uuid,uuid,int),public.cri_qb_practice_pool(uuid,uuid,int) to authenticated;
-- One-time replay-safe migration. Future publication must pin via trusted import
-- before cutover; existing JSON remains authoritative until that gate.
do $$ declare v record;begin
 for v in select id from public.cri_course_versions order by organization_id,course_id,course_version loop
  perform cri_question_private.import_version(v.id);
 end loop;
end $$;
commit;
