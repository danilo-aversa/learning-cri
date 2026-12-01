-- QB-10: explicit, immutable adoption into existing Homework authoring.
-- Practice questions only. Homework remains separately assigned and reviewed.
begin;
create table cri_question_private.homework_adoptions(
 id uuid primary key default gen_random_uuid(),destination_course_uid uuid not null references public.cri_courses(id),
 course_version integer not null check(course_version>0),document_key text not null,
 owner_id uuid not null references auth.users(id),source_question_id uuid not null,source_revision_id uuid not null,
 language text not null check(language in ('it','en')),block_id text not null unique,
 group_id uuid,hash_it text,hash_en text,adopted_at timestamptz not null default now(),
 foreign key(source_revision_id,source_question_id) references cri_question_private.question_revisions(id,question_id),
 check(document_key ~ '^[A-Za-z0-9_-]{1,100}$'),check(block_id='qb-hw-'||id::text),
 unique(destination_course_uid,course_version,document_key,owner_id,source_revision_id,language)
);
create table cri_question_private.homework_version_pins(
 version_id uuid not null references cri_homework_private.versions(id),
 adoption_id uuid not null references cri_question_private.homework_adoptions(id),
 primary key(version_id,adoption_id)
);
alter table cri_question_private.homework_adoptions enable row level security;
alter table cri_question_private.homework_version_pins enable row level security;
revoke all on cri_question_private.homework_adoptions,cri_question_private.homework_version_pins from public,anon,authenticated,service_role;
grant select on cri_question_private.homework_adoptions,cri_question_private.homework_version_pins to service_role;
create trigger qb_hw_adoption_immutable before update or delete on cri_question_private.homework_adoptions for each row execute function cri_question_private.immutable_row();
create trigger qb_hw_pin_immutable before update or delete on cri_question_private.homework_version_pins for each row execute function cri_question_private.immutable_row();

-- Derive destination from authoritative edition or document, never a caller-
-- supplied organization/course string. Enforce existing Homework ownership.
create function cri_question_private.homework_destination(p_edition uuid,p_document uuid,p_key text)
returns table(course_uid uuid,course_version integer,owner_id uuid,document_key text)
language plpgsql stable security invoker set search_path='' as $$
declare e public.cri_course_editions;d cri_homework_private.documents;c public.cri_courses;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or (p_edition is null)=(p_document is null)
 or not coalesce(cri_homework_private.safe_id(p_key),false) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_edition is not null then
  if not cri_homework_private.is_staff(p_edition) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
  select * into strict e from public.cri_course_editions where id=p_edition;
  select * into strict c from public.cri_courses where organization_id=e.organization_id and course_id=e.course_id;
  course_uid:=c.id;course_version:=e.course_version;owner_id:=auth.uid();
 else
  select * into d from cri_homework_private.documents where id=p_document;
  if not found or cri_homework_private.can_author(d) is distinct from true or d.state not in ('DRAFT','PUBLISHED') or d.draft->>'id' is distinct from p_key then raise exception 'question_bank_forbidden' using errcode='42501';end if;
  select * into strict c from public.cri_courses where organization_id=d.organization_id and course_id=d.course_id;
  course_uid:=c.id;course_version:=d.course_version;owner_id:=d.owner_id;
 end if;
 if c.archived_at is not null then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 document_key:=p_key;return next;
end $$;

-- Existing shared catalogue is already authorization-scoped and returns no keys.
create function cri_question_private.homework_catalog(p_edition uuid,p_document uuid,p_key text,p_query text,p_after uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare dest record;
begin
 select * into strict dest from cri_question_private.homework_destination(p_edition,p_document,p_key);
 return cri_question_private.adoption_catalog(dest.course_uid,p_query,p_after,30);
end $$;

-- Convert exactly one bilingual source revision into the monolingual Homework
-- block contract. Option IDs identify positions, not correctness.
create function cri_question_private.homework_block(a cri_question_private.homework_adoptions)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare r cri_question_private.question_revisions;s cri_question_private.question_solutions;opts jsonb;correct_index int;
begin
 select * into strict r from cri_question_private.question_revisions where id=a.source_revision_id and question_id=a.source_question_id and format='legacy-single';
 select * into strict s from cri_question_private.question_solutions where revision_id=r.id;
 correct_index:=(s.answer_key->>'correct')::int;
 if not coalesce(cri_question_private.valid_bilingual(r.content->'prompt',4000),false)
 or jsonb_typeof(r.content->'options') is distinct from 'array' or jsonb_array_length(r.content->'options') not between 2 and 8
 or correct_index is null or correct_index not between 0 and jsonb_array_length(r.content->'options')-1
 or exists(select 1 from jsonb_array_elements(r.content->'options') o where not coalesce(cri_question_private.valid_bilingual(o,1000),false))
 or exists(select 1 from jsonb_array_elements(r.content->'options') o group by lower(normalize(btrim(o->>a.language),NFKC)) having count(*)>1)
 then raise exception 'question_homework_incompatible' using errcode='22023';end if;
 select jsonb_agg(jsonb_build_object('id',a.block_id||'-o'||ord,'text',o->>a.language) order by ord) into opts from jsonb_array_elements(r.content->'options') with ordinality x(o,ord);
 return jsonb_build_object('id',a.block_id,'type','single','prompt',r.content->'prompt'->>a.language,'required',true,'points',1,'options',opts,'correct',jsonb_build_array(a.block_id||'-o'||(correct_index+1)));
end $$;

create function cri_question_private.adopt_homework(p_edition uuid,p_document uuid,p_key text,p_question uuid,p_revision uuid,p_language text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare dest record;c public.cri_courses;q cri_question_private.questions;r cri_question_private.question_revisions;a cri_question_private.homework_adoptions;aid uuid;
begin
 select * into strict dest from cri_question_private.homework_destination(p_edition,p_document,p_key);
 if p_language is null or p_language not in ('it','en') then raise exception 'question_homework_incompatible' using errcode='22023';end if;
 select * into strict c from public.cri_courses where id=dest.course_uid;
 select * into q from cri_question_private.questions where id=p_question and course_type=c.type_code and purpose='practice' and archived_at is null for share;
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into r from cri_question_private.question_revisions where id=p_revision and question_id=q.id and format='legacy-single';
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if q.origin_course_uid<>c.id then
  perform 1 from cri_question_private.question_shares s where s.question_id=q.id and s.revision_id=r.id and s.revoked_at is null for share;
  if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 end if;
 aid:=gen_random_uuid();
 insert into cri_question_private.homework_adoptions(id,destination_course_uid,course_version,document_key,owner_id,source_question_id,source_revision_id,language,block_id,group_id,hash_it,hash_en)
 values(aid,c.id,dest.course_version,p_key,dest.owner_id,q.id,r.id,p_language,'qb-hw-'||aid::text,q.group_id,r.hash_it,r.hash_en)
 on conflict(destination_course_uid,course_version,document_key,owner_id,source_revision_id,language) do nothing;
 select * into strict a from cri_question_private.homework_adoptions where destination_course_uid=c.id and course_version=dest.course_version and document_key=p_key and owner_id=dest.owner_id and source_revision_id=r.id and language=p_language;
 return jsonb_build_object('adoptionId',a.id,'questionId',q.id,'revisionId',r.id,'revision',r.revision,'language',a.language,'block',cri_question_private.homework_block(a));
end $$;

-- A private draft can move/remove adopted blocks or change required/points.
-- Its source prompt/options/key are immutable. IDs alone cannot authorize adoption.
create function cri_question_private.validate_homework_adoptions(p_course uuid,p_version int,p_owner uuid,p_draft jsonb)
returns uuid[] language plpgsql stable security invoker set search_path='' as $$
declare b jsonb;a cri_question_private.homework_adoptions;expected jsonb;ids uuid[]:='{}';qs uuid[]:='{}';gs uuid[]:='{}';hi text[]:='{}';he text[]:='{}';
begin
 for b in select x.value from jsonb_array_elements(p_draft->'steps') s cross join lateral jsonb_array_elements(s->'blocks') x where x.value->>'id' like 'qb-hw-%' loop
  select * into a from cri_question_private.homework_adoptions where block_id=b->>'id' and destination_course_uid=p_course and course_version=p_version and owner_id=p_owner and document_key=p_draft->>'id';
  if not found then raise exception 'question_homework_adoption_missing' using errcode='22023';end if;
  expected:=cri_question_private.homework_block(a);
  if (b-'required'-'points') is distinct from (expected-'required'-'points') then raise exception 'question_homework_adoption_modified' using errcode='22023';end if;
  if a.source_question_id=any(qs) or (a.group_id is not null and a.group_id=any(gs)) or (a.hash_it is not null and a.hash_it=any(hi)) or (a.hash_en is not null and a.hash_en=any(he))
  then raise exception 'question_homework_duplicate_adoption' using errcode='22023';end if;
  ids:=array_append(ids,a.id);qs:=array_append(qs,a.source_question_id);
  if a.group_id is not null then gs:=array_append(gs,a.group_id);end if;
  if a.hash_it is not null then hi:=array_append(hi,a.hash_it);end if;
  if a.hash_en is not null then he:=array_append(he,a.hash_en);end if;
 end loop;
 return ids;
end $$;

create function cri_question_private.guard_homework_draft() returns trigger
language plpgsql security invoker set search_path='' as $$
declare c uuid;
begin
 select id into strict c from public.cri_courses where organization_id=new.organization_id and course_id=new.course_id;
 perform cri_question_private.validate_homework_adoptions(c,new.course_version,new.owner_id,new.draft);
 return new;
end $$;
create trigger qb_guard_homework_draft before insert or update of draft,state on cri_homework_private.documents for each row execute function cri_question_private.guard_homework_draft();

create function cri_question_private.pin_homework_version() returns trigger
language plpgsql security invoker set search_path='' as $$
declare d cri_homework_private.documents;c uuid;ids uuid[];
begin
 select doc.* into strict d from cri_homework_private.versions v join cri_homework_private.documents doc on doc.id=v.document_id where v.id=new.version_id;
 select id into strict c from public.cri_courses where organization_id=d.organization_id and course_id=d.course_id;
 if new.authored_document is distinct from d.draft then raise exception 'question_homework_snapshot_mismatch' using errcode='22023';end if;
 ids:=cri_question_private.validate_homework_adoptions(c,d.course_version,d.owner_id,new.authored_document);
 insert into cri_question_private.homework_version_pins(version_id,adoption_id) select new.version_id,x from unnest(ids) x;
 return new;
end $$;
create trigger qb_pin_homework_version after insert on cri_homework_private.version_secrets for each row execute function cri_question_private.pin_homework_version();

create function public.cri_qb_homework_catalog(p_edition uuid,p_document uuid,p_key text,p_query text default '',p_after uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$ select cri_question_private.homework_catalog(p_edition,p_document,p_key,p_query,p_after) $$;
create function public.cri_qb_adopt_homework(p_edition uuid,p_document uuid,p_key text,p_question uuid,p_revision uuid,p_language text)
returns jsonb language sql security invoker set search_path='' as $$ select cri_question_private.adopt_homework(p_edition,p_document,p_key,p_question,p_revision,p_language) $$;
revoke all on function cri_question_private.homework_destination(uuid,uuid,text),cri_question_private.homework_block(cri_question_private.homework_adoptions),cri_question_private.validate_homework_adoptions(uuid,int,uuid,jsonb),cri_question_private.guard_homework_draft(),cri_question_private.pin_homework_version(),cri_question_private.homework_catalog(uuid,uuid,text,text,uuid),cri_question_private.adopt_homework(uuid,uuid,text,uuid,uuid,text),public.cri_qb_homework_catalog(uuid,uuid,text,text,uuid),public.cri_qb_adopt_homework(uuid,uuid,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function cri_question_private.homework_catalog(uuid,uuid,text,text,uuid),cri_question_private.adopt_homework(uuid,uuid,text,uuid,uuid,text),public.cri_qb_homework_catalog(uuid,uuid,text,text,uuid),public.cri_qb_adopt_homework(uuid,uuid,text,uuid,uuid,text) to authenticated;
commit;
