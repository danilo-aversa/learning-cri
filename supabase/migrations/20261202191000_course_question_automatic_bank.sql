-- Course questions are the source of truth. Central bank is a derived index.
-- Automatic shares are distinguished from historical, explicitly authorized shares.
-- Published lesson pins, reserved items, existing attempt snapshots and source revisions remain immutable.
begin;
alter table cri_question_private.question_shares add column automatic boolean not null default false;

create function cri_question_private.course_question_valid(v jsonb, langs jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare lang text; n int; item jsonb; label jsonb;
begin
 if jsonb_typeof(v) is distinct from 'object' or jsonb_typeof(langs) is distinct from 'array' then return false;end if;
 if jsonb_array_length(langs) not between 1 and 2 or exists(select 1 from jsonb_array_elements_text(langs) l where l not in ('it','en')) then return false;end if;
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

CREATE OR REPLACE FUNCTION cri_question_private.share_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare q cri_question_private.questions;
begin
 if new.automatic then
  select * into q from cri_question_private.questions where id=new.question_id;
  if not found or q.purpose<>'practice' or q.archived_at is not null
   or q.custodian_id<>new.authorized_by or new.approved_by<>new.authorized_by
   or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id
    where c.id=q.origin_course_uid and c.owner_id=q.custodian_id and c.archived_at is null and c.type_code=q.course_type
    and m.user_id=c.owner_id and m.active and m.role in ('teacher','admin'))
   or not exists(select 1 from cri_question_private.question_revisions rv join cri_question_private.question_solutions sol on sol.revision_id=rv.id
    where rv.id=new.revision_id and rv.question_id=q.id and rv.format='legacy-single'
    and (cri_question_private.course_question_valid(rv.content||sol.answer_key,'["it"]'::jsonb) or cri_question_private.course_question_valid(rv.content||sol.answer_key,'["en"]'::jsonb)))
  then raise exception 'question_share_forbidden' using errcode='42501';end if;
  return new;
 end if;
 select * into q from cri_question_private.questions where id=new.question_id;
 if not found or q.purpose<>'practice' or q.archived_at is not null or q.custodian_id<>new.authorized_by
 or (new.approved_by=new.authorized_by and (auth.uid() is distinct from new.authorized_by or not exists(select 1 from public.cri_courses c where c.id=q.origin_course_uid and c.owner_id=new.authorized_by and c.archived_at is null and c.type_code=q.course_type)))
 or (new.approved_by<>new.authorized_by and (new.approved_by is not distinct from q.author_id
 or exists(select 1 from cri_question_private.question_revisions rv where rv.id=new.revision_id and rv.authored_by=new.approved_by)
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.approved_by and m.active and m.role in ('admin','reviewer'))))
 or not exists(select 1 from public.cri_courses c join public.cri_memberships m on m.organization_id=c.organization_id where c.id=q.origin_course_uid and m.user_id=new.authorized_by and m.active and m.role in ('teacher','admin'))
 then raise exception 'question_share_forbidden' using errcode='42501';end if;
 if not exists(select 1 from cri_question_private.question_solutions s where s.revision_id=new.revision_id) then raise exception 'question_solution_missing' using errcode='22023';end if;
 return new;
end $function$;


create function cri_question_private.set_automatic_share(p_question uuid,p_revision uuid,p_owner uuid) returns void
language plpgsql set search_path='' as $$
begin
 if exists(select 1 from cri_question_private.question_shares where question_id=p_question and revision_id=p_revision and revoked_at is null) then return;end if;
 update cri_question_private.question_shares set revoked_at=now() where question_id=p_question and revoked_at is null;
 insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by,automatic)
 values(p_question,p_revision,p_owner,p_owner,true);
end $$;

-- Only the course save trigger / trusted backfill can call this function. Do not
-- fail a partial draft for incomplete questions: they remain private until valid.
create function cri_question_private.sync_course_question_index(p_course uuid,p_payload jsonb,p_actor uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare c public.cri_courses; item jsonb; concept jsonb; src jsonb; langs jsonb; qr cri_question_private.questions;
 obj uuid; rev uuid; n int; content jsonb; answer jsonb; source_ref jsonb; active uuid[]:=array[]::uuid[]; total int:=0;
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
  select value into concept from jsonb_array_elements(p_payload->'concepts') where value->>'id'=item->>'concept' limit 1;
  if not found or jsonb_typeof(concept->'title') is distinct from 'object' or coalesce(concept->>'id','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' then continue;end if;
  src:=p_payload->'sources'->(concept->>'source');
  if jsonb_typeof(src) is distinct from 'object' then continue;end if;
  insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title)
   values(c.type_code,c.id,concept->>'id',concept->'title') on conflict(origin_course_uid,legacy_key) do nothing;
  select id into obj from cri_question_private.question_objectives where origin_course_uid=c.id and legacy_key=concept->>'id' and course_type=c.type_code;
  if not found then continue;end if;
  insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,author_id,legacy_id,purpose)
   values(c.type_code,c.id,c.owner_id,p_actor,item->>'id','practice') on conflict(origin_course_uid,legacy_id) do nothing;
  select * into qr from cri_question_private.questions where origin_course_uid=c.id and legacy_id=item->>'id'
   and course_type=c.type_code and purpose='practice' and archived_at is null for update;
  if not found or qr.custodian_id<>c.owner_id then continue;end if;
  -- Use the same canonical representation as import_version, so publication can
  -- reuse an existing exact revision instead of creating redundant snapshots.
  content:=jsonb_build_object('id',item->'id','prompt',item->'prompt','options',item->'options','concept',item->'concept','moduleId',item->'moduleId');
  answer:=jsonb_build_object('correct',item->'correct','explanation',item->'explanation');
  source_ref:=jsonb_build_object('key',concept->>'source','source',src,'concept',concept);
  select r.id into rev from cri_question_private.question_revisions r join cri_question_private.question_solutions s on s.revision_id=r.id
   where r.question_id=qr.id and r.format='legacy-single' and r.content=content and r.objective_id=obj
     and r.source_ref=source_ref and s.answer_key=answer order by r.revision desc limit 1;
  if not found then
   select coalesce(max(revision),0)+1 into n from cri_question_private.question_revisions where question_id=qr.id;
   insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref,authored_by)
    values(qr.id,c.type_code,n,'legacy-single',content,obj,source_ref,p_actor) returning id into rev;
   insert into cri_question_private.question_solutions(revision_id,answer_key) values(rev,answer);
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
create function cri_question_private.sync_course_question_draft() returns trigger
language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 select id into uid from public.cri_courses where organization_id=new.organization_id and course_id=new.course_id and archived_at is null;
 if uid is not null then perform cri_question_private.sync_course_question_index(uid,new.payload,coalesce(auth.uid(),new.created_by));end if;
 return new;
end $$;
create trigger qb_sync_course_draft after insert or update of payload on public.cri_course_drafts
 for each row execute function cri_question_private.sync_course_question_draft();

-- Existing published packages without a draft have their own immutable release
-- pins. Use only the active release's own practice questions, not all history.
create function cri_question_private.sync_published_question_index(p_version uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare c public.cri_courses; v public.cri_course_versions; rec record; langs jsonb; n int:=0;
begin
 select * into v from public.cri_course_versions where id=p_version and status='published';
 if not found then return 0;end if;
 select * into c from public.cri_courses where organization_id=v.organization_id and course_id=v.course_id and archived_at is null for share;
 if not found or exists(select 1 from public.cri_course_drafts d where d.organization_id=c.organization_id and d.course_id=c.course_id) then return 0;end if;
 if not exists(select 1 from public.cri_memberships m where m.organization_id=c.organization_id and m.user_id=c.owner_id and m.active and m.role in ('teacher','admin')) then return 0;end if;
 if exists(select 1 from public.cri_course_versions x where x.organization_id=v.organization_id and x.course_id=v.course_id and x.status='published' and x.course_version>v.course_version) then return 0;end if;
 langs:=coalesce(v.course_info->'languages','["it","en"]'::jsonb);
 perform pg_advisory_xact_lock(hashtextextended('question-bank:'||c.id::text,0));
 for rec in select q.id,r.id revision_id from cri_question_private.course_question_revisions pin
  join cri_question_private.questions q on q.id=pin.question_id and q.origin_course_uid=c.id and q.purpose='practice' and q.archived_at is null and q.course_type=c.type_code and q.custodian_id=c.owner_id
  join cri_question_private.question_revisions r on r.id=pin.revision_id and r.format='legacy-single'
  join cri_question_private.question_solutions s on s.revision_id=r.id
  where pin.version_id=v.id and cri_question_private.course_question_valid(r.content||s.answer_key,langs) loop
   perform cri_question_private.set_automatic_share(rec.id,rec.revision_id,c.owner_id);n:=n+1;
 end loop;
 return n;
end $$;
create function cri_question_private.sync_course_release_questions() returns trigger
language plpgsql security definer set search_path='' as $$
begin perform cri_question_private.sync_published_question_index(new.version_id);return new;end $$;
-- Runs after the existing qb_pin_managed_release trigger (alphabetical order).
create trigger zz_qb_sync_managed_release after insert on cri_schedule_private.course_release_receipts
 for each row execute function cri_question_private.sync_course_release_questions();

-- Private provenance receipt for a new, editable copy, not a shared alias.
create table cri_question_private.course_question_copies(
 id text primary key check(id ~ '^question-[0-9a-f-]{36}$'),
 destination_course_uid uuid not null references public.cri_courses(id),
 source_question_id uuid not null, source_revision_id uuid not null,
 copied_by uuid not null references auth.users(id),copied_at timestamptz not null default now(),
 foreign key(source_revision_id,source_question_id) references cri_question_private.question_revisions(id,question_id)
);
alter table cri_question_private.course_question_copies enable row level security;
revoke all on cri_question_private.course_question_copies from public,anon,authenticated,service_role;
grant select on cri_question_private.course_question_copies to service_role;
create trigger qb_course_copy_immutable before update or delete on cri_question_private.course_question_copies for each row execute function cri_question_private.immutable_row();

-- Course-authorized discovery: foreign active practice questions; no solution,
-- identity or unpublished course document in the search result.
create function cri_question_private.course_import_catalog(p_course uuid,p_query text,p_after uuid,p_limit int,p_include_similar boolean)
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
   where exists(select 1 from jsonb_array_elements_text(langs) l(lang)
    where coalesce(btrim(local->'prompt'->>l.lang),'')<>'' and coalesce(btrim(r.content->'prompt'->>l.lang),'')<>''
      and (cri_question_private.text_hash(local->'prompt'->>l.lang)=cri_question_private.text_hash(r.content->'prompt'->>l.lang)
      or extensions.similarity(cri_question_private.normalized_text(local->'prompt'->>l.lang),cri_question_private.normalized_text(r.content->'prompt'->>l.lang))>=0.85))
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
   and (needle='' or strpos(lower(coalesce(r.content->'prompt'->>'it','')),needle)>0 or strpos(lower(coalesce(r.content->'prompt'->>'en','')),needle)>0 or strpos(lower(q.course_type),needle)>0)
   and (p_after is null or (case when q.course_type=c.type_code then 0 else 1 end,q.id)>(after_rank,p_after))
  order by rank,q.id limit p_limit
 ) x),'[]'::jsonb);
end $$;
create function cri_question_private.copy_course_question(p_course uuid,p_question uuid,p_revision uuid)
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
 return jsonb_build_object('id',local_id,'prompt',r.content->'prompt','options',r.content->'options','correct',sol->'correct','explanation',sol->'explanation');
end $$;
create function public.cri_qb_course_import_catalog(p_course uuid,p_query text default '',p_after uuid default null,p_limit int default 30,p_include_similar boolean default false)
returns jsonb language sql stable security invoker set search_path='' as $$select cri_question_private.course_import_catalog(p_course,p_query,p_after,p_limit,p_include_similar)$$;
create function public.cri_qb_copy_course_question(p_course uuid,p_question uuid,p_revision uuid)
returns jsonb language sql security invoker set search_path='' as $$select cri_question_private.copy_course_question(p_course,p_question,p_revision)$$;
revoke all on function cri_question_private.course_question_valid(jsonb,jsonb),cri_question_private.set_automatic_share(uuid,uuid,uuid),cri_question_private.sync_course_question_index(uuid,jsonb,uuid),cri_question_private.sync_course_question_draft(),cri_question_private.sync_published_question_index(uuid),cri_question_private.sync_course_release_questions(),cri_question_private.course_import_catalog(uuid,text,uuid,int,boolean),cri_question_private.copy_course_question(uuid,uuid,uuid),public.cri_qb_course_import_catalog(uuid,text,uuid,int,boolean),public.cri_qb_copy_course_question(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function cri_question_private.course_import_catalog(uuid,text,uuid,int,boolean),cri_question_private.copy_course_question(uuid,uuid,uuid),public.cri_qb_course_import_catalog(uuid,text,uuid,int,boolean),public.cri_qb_copy_course_question(uuid,uuid,uuid) to authenticated;
grant execute on function cri_question_private.course_question_valid(jsonb,jsonb),cri_question_private.sync_course_question_index(uuid,jsonb,uuid),cri_question_private.sync_published_question_index(uuid) to service_role;
-- Reconcile the current working courses without creating or changing any course draft.
do $$ declare rec record;begin
 for rec in select c.id,d.payload,d.created_by from public.cri_courses c join public.cri_course_drafts d using(organization_id,course_id) where c.archived_at is null loop
  perform cri_question_private.sync_course_question_index(rec.id,rec.payload,rec.created_by);
 end loop;
 for rec in select distinct on (v.organization_id,v.course_id) v.id from public.cri_course_versions v
  join cri_question_private.import_receipts ir on ir.version_id=v.id where v.status='published' order by v.organization_id,v.course_id,v.course_version desc loop
  perform cri_question_private.sync_published_question_index(rec.id);
 end loop;
end $$;
commit;
