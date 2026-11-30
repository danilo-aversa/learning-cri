-- QB-14: typed bank adoption into the existing, separately assigned Homework contract.
begin;
create function cri_question_private.homework_compatible(fmt text,content jsonb,sol jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare kind text:=content->>'type';n int;
begin
 if not cri_question_private.valid_bilingual(content->'prompt',4000) or not cri_question_private.valid_bilingual(sol->'explanation',8000) then return false;end if;
 if fmt='assessment-v1' then
  if not cri_question_private.valid_advanced_payload((content-'id'-'concept'-'moduleId')||sol) then return false;end if;
  if kind='completion' then
   return not exists(select 1 from jsonb_array_elements_text(sol->'accepted'->'it') x where length(x)>500) and not exists(select 1 from jsonb_array_elements_text(sol->'accepted'->'en') x where length(x)>500);
  end if;
  if kind='matching' and exists(select 1 from jsonb_array_elements(content->'left') x where not cri_question_private.valid_bilingual(x,1000)) then return false;end if;
 elsif fmt='legacy-single' then
  if jsonb_typeof(content->'options') is distinct from 'array' or jsonb_typeof(sol->'correct') is distinct from 'number' or sol->>'correct' !~ '^[0-7]$' then return false;end if;
  n:=jsonb_array_length(content->'options');
  if n not between 2 and 8 or (sol->>'correct')::int>=n then return false;end if;
 else return false;
 end if;
 return not exists(select 1 from jsonb_array_elements(content->'options') x where not cri_question_private.valid_bilingual(x,1000))
 and not exists(select 1 from jsonb_array_elements(content->'options') x group by lower(normalize(btrim(x->>'it'),NFKC)) having count(*)>1)
 and not exists(select 1 from jsonb_array_elements(content->'options') x group by lower(normalize(btrim(x->>'en'),NFKC)) having count(*)>1);
end $$;
create or replace function cri_question_private.homework_block(a cri_question_private.homework_adoptions)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare r cri_question_private.question_revisions;s cri_question_private.question_solutions;opts jsonb;key jsonb;pairs jsonb;kind text;base jsonb;
begin
 select * into strict r from cri_question_private.question_revisions where id=a.source_revision_id and question_id=a.source_question_id and format in ('legacy-single','assessment-v1');
 select * into strict s from cri_question_private.question_solutions where revision_id=r.id;
 if not cri_question_private.homework_compatible(r.format,r.content,s.answer_key) then raise exception 'question_homework_incompatible' using errcode='22023';end if;
 kind:=case when r.format='legacy-single' then 'single' else r.content->>'type' end;
 base:=jsonb_build_object('id',a.block_id,'type',kind,'prompt',r.content->'prompt'->>a.language,'required',true,'points',1);
 if kind='completion' then return base||jsonb_build_object('accepted',s.answer_key->'accepted');end if;
 select jsonb_agg(jsonb_build_object('id',a.block_id||'-o'||ord,'text',o->>a.language) order by ord) into opts from jsonb_array_elements(r.content->'options') with ordinality x(o,ord);
 if kind in ('single','boolean') then key:=jsonb_build_array(a.block_id||'-o'||((s.answer_key->>'correct')::int+1));
 elsif kind='matching' then
  key:='[]'::jsonb;
  select jsonb_agg(jsonb_build_object('id',a.block_id||'-p'||ord,'prompt',l->>a.language,'answer',a.block_id||'-o'||(((s.answer_key->'correct'->>((ord-1)::int))::int)+1)) order by ord) into pairs from jsonb_array_elements(r.content->'left') with ordinality x(l,ord);
 else
  select jsonb_agg(a.block_id||'-o'||(v::int+1) order by ord) into key from jsonb_array_elements_text(s.answer_key->'correct') with ordinality x(v,ord);
 end if;
 return base||jsonb_build_object('options',opts,'correct',key)||case when kind='matching' then jsonb_build_object('pairs',pairs) else '{}'::jsonb end;
end $$;
create function cri_question_private.homework_typed_catalog(p_course uuid,p_query text,p_after uuid,p_limit int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.cri_courses;needle text;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 50 or length(coalesce(p_query,''))>200 then raise exception 'question_bank_invalid_page' using errcode='22023';end if;
 needle:=lower(btrim(coalesce(p_query,'')));
 return coalesce((select jsonb_agg(x.row order by x.id) from (
 select q.id,jsonb_build_object('id',q.id,'revisionId',r.id,'revision',r.revision,'own',q.origin_course_uid=c.id,'prompt',r.content->'prompt','type',case when r.format='legacy-single' then 'single' else r.content->>'type' end,'difficulty',r.difficulty,'source',jsonb_strip_nulls(jsonb_build_object('reference',r.source_ref->'reference','source',r.source_ref->'source')),'groupId',q.group_id) row
 from cri_question_private.questions q join public.cri_courses origin on origin.id=q.origin_course_uid and origin.type_code=q.course_type and origin.archived_at is null
 join lateral(select rv.* from cri_question_private.question_revisions rv where rv.question_id=q.id and
 ((q.origin_course_uid=c.id) or exists(select 1 from cri_question_private.question_shares s where s.question_id=q.id and s.revision_id=rv.id and s.revoked_at is null))
 order by rv.revision desc limit 1) r on true
 join cri_question_private.question_solutions sol on sol.revision_id=r.id
 where q.course_type=c.type_code and q.purpose='practice' and q.archived_at is null and cri_question_private.homework_compatible(r.format,r.content,sol.answer_key)
 and (p_after is null or q.id>p_after) and (needle='' or strpos(lower(r.content->'prompt'->>'it'),needle)>0 or strpos(lower(r.content->'prompt'->>'en'),needle)>0)
 order by q.id limit p_limit) x),'[]'::jsonb);
end $$;
create or replace function cri_question_private.homework_catalog(p_edition uuid,p_document uuid,p_key text,p_query text,p_after uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare dest record;
begin
 select * into strict dest from cri_question_private.homework_destination(p_edition,p_document,p_key);
 return cri_question_private.homework_typed_catalog(dest.course_uid,p_query,p_after,30);
end $$;
create or replace function cri_question_private.adopt_homework(p_edition uuid,p_document uuid,p_key text,p_question uuid,p_revision uuid,p_language text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare dest record;c public.cri_courses;q cri_question_private.questions;r cri_question_private.question_revisions;a cri_question_private.homework_adoptions;aid uuid;
begin
 select * into strict dest from cri_question_private.homework_destination(p_edition,p_document,p_key);
 if p_language is null or p_language not in ('it','en') then raise exception 'question_homework_incompatible' using errcode='22023';end if;
 select * into strict c from public.cri_courses where id=dest.course_uid;
 select * into q from cri_question_private.questions where id=p_question and course_type=c.type_code and purpose='practice' and archived_at is null for share;
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select * into r from cri_question_private.question_revisions where id=p_revision and question_id=q.id and format in ('legacy-single','assessment-v1');
 if not found then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 if q.origin_course_uid<>c.id then
  if not exists(select 1 from public.cri_courses origin where origin.id=q.origin_course_uid and origin.type_code=q.course_type and origin.archived_at is null) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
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
revoke all on function cri_question_private.homework_compatible(text,jsonb,jsonb),cri_question_private.homework_typed_catalog(uuid,text,uuid,int) from public,anon,authenticated;
commit;
