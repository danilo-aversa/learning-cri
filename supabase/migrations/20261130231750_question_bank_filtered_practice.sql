-- QB-11: server-authoritative selection, explicit metadata and targeted recovery.
begin;
alter table cri_question_private.quiz_attempts add column filters jsonb not null default '{"minDifficulty":1,"maxDifficulty":5,"includeUnclassified":true,"objectives":[],"topics":[],"recoveryFrom":null}'::jsonb;
create function cri_question_private.practice_type(p_edition uuid) returns text
language plpgsql stable security invoker set search_path='' as $$
declare typ text;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 select c.type_code into typ from public.cri_course_editions e join public.cri_courses c using(organization_id,course_id) join public.cri_course_versions v on v.organization_id=e.organization_id and v.course_id=e.course_id and v.course_version=e.course_version where e.id=p_edition and c.archived_at is null and v.status='published';
 if not found then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 return typ;
end $$;
create function cri_question_private.practice_candidates(typ text)
returns table(id uuid,group_id uuid,revision_id uuid,hash_it text,hash_en text,content jsonb,objective_id uuid,difficulty smallint)
language sql stable security invoker set search_path='' as $$
 select q.id,q.group_id,r.id,r.hash_it,r.hash_en,r.content,r.objective_id,r.difficulty
 from cri_question_private.questions q
 join public.cri_courses c on c.id=q.origin_course_uid and c.type_code=q.course_type and c.archived_at is null
 join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
 join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id
 where q.course_type=typ and q.purpose='practice' and q.archived_at is null and r.format='legacy-single'
$$;
create function cri_question_private.canonical_practice_filters(p jsonb) returns jsonb
language plpgsql immutable security invoker set search_path='' as $$
declare f jsonb;lo int;hi int;v jsonb;k text;arr jsonb;result jsonb;
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>10000 or exists(select 1 from jsonb_object_keys(p) as keys(key) where keys.key not in ('minDifficulty','maxDifficulty','includeUnclassified','objectives','topics','recoveryFrom')) then raise exception 'question_filter_invalid' using errcode='22023';end if;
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
 return f;
end $$;
-- Expose only labels and counts from approved eligible revisions, never private content.
create function cri_question_private.practice_facets(p_edition uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare typ text;total int;obj jsonb;topics jsonb;difficulty jsonb;
begin
 typ:=cri_question_private.practice_type(p_edition);
 select count(*) into total from cri_question_private.practice_candidates(typ);
 if total>5000 then raise exception 'question_pool_capacity' using errcode='54000';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'count',n) order by title->>'it',id),'[]'::jsonb) into obj from (
  select o.id,o.title,count(*) n from cri_question_private.practice_candidates(typ) c join cri_question_private.question_objectives o on o.id=c.objective_id and o.course_type=typ group by o.id,o.title
 ) s;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'count',n) order by title->>'it',id),'[]'::jsonb) into topics from (
  select t.id,t.title,count(*) n from cri_question_private.practice_candidates(typ) c join cri_question_private.question_topic_links l on l.revision_id=c.revision_id and l.course_type=typ join cri_question_private.question_topics t on t.id=l.topic_id and t.course_type=typ group by t.id,t.title
 ) s;
 select coalesce(jsonb_agg(jsonb_build_object('level',level,'count',n) order by level nulls last),'[]'::jsonb) into difficulty from (
  select c.difficulty level,count(*) n from cri_question_private.practice_candidates(typ) c group by c.difficulty
 ) s;
 return jsonb_build_object('total',total,'objectives',obj,'topics',topics,'difficulty',difficulty);
end $$;
create function cri_question_private.start_filtered_practice(p_edition uuid,p_request uuid,p_mode text,p_count int,p_filters jsonb) returns jsonb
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
  where ((c.difficulty between min_d and max_d) or (c.difficulty is null and unclassified))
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
  select array_agg(k order by random()) into options from generate_series(0,jsonb_array_length(rec.content->'options')-1) k;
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
 select coalesce(jsonb_agg(jsonb_build_object('position',i.position,'questionId',i.question_id,'revisionId',i.revision_id,
  'prompt',r.content->'prompt','options',o.options,'selectedIndex',ans.selected_index)
  ||case when a.status='finished' then jsonb_build_object('isCorrect',coalesce(ans.is_correct,false),'correctIndex',array_position(i.option_order,(s.answer_key->>'correct')::int)-1,'explanation',s.answer_key->'explanation') else '{}'::jsonb end
  order by i.position),'[]'::jsonb),count(*) filter(where ans.is_correct=true)
 into items,correct_count from cri_question_private.quiz_attempt_items i
 join cri_question_private.question_revisions r on r.id=i.revision_id
 join cri_question_private.question_solutions s on s.revision_id=r.id
 left join cri_question_private.quiz_answers ans using(attempt_id,position)
 cross join lateral(select jsonb_agg(r.content->'options'->x.value order by x.ord) options from unnest(i.option_order) with ordinality x(value,ord)) o
 where i.attempt_id=a.id;
 return jsonb_build_object('id',a.id,'mode',a.mode,'status',case when a.status='active' and a.expires_at<=now() then 'expired' else a.status end,
  'filters',a.filters,'requestedCount',a.requested_count,'itemCount',a.item_count,'shortfall',a.requested_count-a.item_count,'expiresAt',a.expires_at,'items',items)
  ||case when a.status='finished' then jsonb_build_object('correctCount',correct_count,'finishedAt',a.finished_at) else '{}'::jsonb end;
end $$;

-- Backwards-compatible default call and new explicitly filtered endpoint.
create or replace function cri_question_private.start_practice(p_edition uuid,p_request uuid,p_mode text,p_count int) returns jsonb
language sql security definer set search_path='' as $$ select cri_question_private.start_filtered_practice(p_edition,p_request,p_mode,p_count,'{}'::jsonb) $$;
create function public.cri_qb_start_filtered_practice(p_edition uuid,p_request uuid,p_mode text,p_count int,p_filters jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select cri_question_private.start_filtered_practice(p_edition,p_request,p_mode,p_count,p_filters) $$;
create function public.cri_qb_practice_facets(p_edition uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select cri_question_private.practice_facets(p_edition) $$;
revoke all on function cri_question_private.practice_type(uuid),cri_question_private.practice_candidates(text),cri_question_private.canonical_practice_filters(jsonb),cri_question_private.practice_facets(uuid),cri_question_private.start_filtered_practice(uuid,uuid,text,int,jsonb),public.cri_qb_start_filtered_practice(uuid,uuid,text,int,jsonb),public.cri_qb_practice_facets(uuid) from public,anon,authenticated;
grant execute on function cri_question_private.practice_facets(uuid),cri_question_private.start_filtered_practice(uuid,uuid,text,int,jsonb),public.cri_qb_start_filtered_practice(uuid,uuid,text,int,jsonb),public.cri_qb_practice_facets(uuid) to authenticated;
commit;
