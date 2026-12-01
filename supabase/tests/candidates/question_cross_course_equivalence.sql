-- TW-06: explicit equivalence links between exact revisions; no third-party approval.
create extension if not exists pg_trgm with schema extensions;
create table cri_question_private.question_equivalence_links (
 source_revision uuid not null references cri_question_private.question_revisions(id),
 target_revision uuid not null references cri_question_private.question_revisions(id),
 created_by uuid not null, created_at timestamptz not null default now(), revoked_at timestamptz,
 primary key(source_revision,target_revision), check(source_revision<>target_revision)
);
create index qb_equivalence_target_active on cri_question_private.question_equivalence_links(target_revision,source_revision) where revoked_at is null;
create table cri_question_private.question_equivalence_events (
 id uuid primary key default gen_random_uuid(),source_revision uuid not null,target_revision uuid not null,
 actor_id uuid not null,linked boolean not null,created_at timestamptz not null default now(),
 foreign key(source_revision,target_revision) references cri_question_private.question_equivalence_links(source_revision,target_revision)
);
alter table cri_question_private.question_equivalence_links enable row level security;
alter table cri_question_private.question_equivalence_events enable row level security;
revoke all on cri_question_private.question_equivalence_links,cri_question_private.question_equivalence_events from public,anon,authenticated;
create trigger qb_equivalence_event_immutable before update or delete on cri_question_private.question_equivalence_events for each row execute function cri_question_private.immutable_row();

create function cri_question_private.equivalence_source(p_course uuid,p_revision uuid,p_owner boolean) returns cri_question_private.questions
language plpgsql stable security invoker set search_path='' as $$
declare c public.cri_courses;q cri_question_private.questions;
begin
 select * into c from public.cri_courses where id=p_course and archived_at is null;
 if not found or auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id,p_owner) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
 select qq.* into q from cri_question_private.questions qq join cri_question_private.question_revisions rr on rr.question_id=qq.id
 where rr.id=p_revision and qq.origin_course_uid=c.id and qq.course_type=c.type_code and qq.purpose='practice' and qq.archived_at is null
 and rr.revision=(select max(r.revision) from cri_question_private.question_revisions r where r.question_id=qq.id);
 if not found then raise exception 'question_revision_conflict' using errcode='40001';end if;
 return q;
end $$;

create function cri_question_private.equivalence_visible(p_course uuid,p_type text)
returns table(id uuid,revision_id uuid,prompt jsonb,hash_it text,hash_en text,own boolean)
language sql stable security invoker set search_path='' as $$
 select q.id,r.id,r.content->'prompt',r.hash_it,r.hash_en,q.origin_course_uid=p_course
 from cri_question_private.questions q join public.cri_courses c on c.id=q.origin_course_uid and c.archived_at is null and c.type_code=q.course_type
 join cri_question_private.question_revisions r on r.question_id=q.id
 where q.course_type=p_type and q.purpose='practice' and q.archived_at is null and
 ((q.origin_course_uid=p_course and r.revision=(select max(rr.revision) from cri_question_private.question_revisions rr where rr.question_id=q.id))
 or exists(select 1 from cri_question_private.question_shares sh where sh.question_id=q.id and sh.revision_id=r.id and sh.revoked_at is null))
$$;

create function cri_question_private.equivalence_candidates(p_course uuid,p_revision uuid,p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q cri_question_private.questions;r cri_question_private.question_revisions;needle text;
begin
 q:=cri_question_private.equivalence_source(p_course,p_revision,false);
 if p_query is null or length(p_query)>200 then raise exception 'question_invalid_payload' using errcode='22023';end if;
 needle:=lower(btrim(p_query));
 select * into strict r from cri_question_private.question_revisions where id=p_revision;
 return coalesce((select jsonb_agg(z.row order by z.linked desc,z.score desc,z.id) from (
 select v.id,coalesce(l.revoked_at is null and l.source_revision is not null,false) linked,
 greatest(case when v.hash_it=r.hash_it or v.hash_en=r.hash_en then 1.0 else 0.0 end,
 extensions.similarity(lower(v.prompt->>'it'),lower(r.content->'prompt'->>'it')),
 extensions.similarity(lower(v.prompt->>'en'),lower(r.content->'prompt'->>'en'))) score,
 jsonb_build_object('id',v.id,'revisionId',v.revision_id,'prompt',v.prompt,'own',v.own,
 'linked',coalesce(l.revoked_at is null and l.source_revision is not null,false),
 'exact',coalesce(v.hash_it=r.hash_it or v.hash_en=r.hash_en,false)) row
 from cri_question_private.equivalence_visible(p_course,q.course_type) v
 left join cri_question_private.question_equivalence_links l on l.source_revision=p_revision and l.target_revision=v.revision_id
 where v.id<>q.id and (
 (l.source_revision is not null and l.revoked_at is null)
 or (needle<>'' and (strpos(lower(v.prompt->>'it'),needle)>0 or strpos(lower(v.prompt->>'en'),needle)>0))
 or (needle='' and (v.hash_it=r.hash_it or v.hash_en=r.hash_en or extensions.similarity(lower(v.prompt->>'it'),lower(r.content->'prompt'->>'it'))>=0.28 or extensions.similarity(lower(v.prompt->>'en'),lower(r.content->'prompt'->>'en'))>=0.28)))
 order by linked desc,score desc,v.id,v.revision_id limit 50
 ) z),'[]'::jsonb);
end $$;

create function cri_question_private.set_equivalence(p_course uuid,p_revision uuid,p_peer uuid,p_link boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare q cri_question_private.questions;linked boolean;changed integer;
begin
 q:=cri_question_private.equivalence_source(p_course,p_revision,true);
 if p_peer is null or p_link is null or p_revision=p_peer then raise exception 'question_invalid_group' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('qb-equivalence:'||q.course_type,0));
 perform 1 from cri_question_private.questions where id=q.id for update;
 q:=cri_question_private.equivalence_source(p_course,p_revision,true);
 if p_link then
  if not exists(select 1 from cri_question_private.equivalence_visible(p_course,q.course_type) v where v.revision_id=p_peer and v.id<>q.id) then raise exception 'question_bank_forbidden' using errcode='42501';end if;
  insert into cri_question_private.question_equivalence_links(source_revision,target_revision,created_by) values(p_revision,p_peer,auth.uid())
  on conflict(source_revision,target_revision) do update set revoked_at=null where cri_question_private.question_equivalence_links.revoked_at is not null;
 else
  update cri_question_private.question_equivalence_links set revoked_at=now() where source_revision=p_revision and target_revision=p_peer and revoked_at is null;
 end if;
 get diagnostics changed=row_count;
 if changed>0 then insert into cri_question_private.question_equivalence_events(source_revision,target_revision,actor_id,linked) values(p_revision,p_peer,auth.uid(),p_link);end if;
 return true;
end $$;
create function public.cri_qb_equivalence_candidates(p_course uuid,p_revision uuid,p_query text) returns jsonb language sql stable security invoker set search_path='' as $$select cri_question_private.equivalence_candidates(p_course,p_revision,p_query)$$;
create function public.cri_qb_set_equivalence(p_course uuid,p_revision uuid,p_peer uuid,p_link boolean) returns boolean language sql security invoker set search_path='' as $$select cri_question_private.set_equivalence(p_course,p_revision,p_peer,p_link)$$;
revoke all on function cri_question_private.equivalence_source(uuid,uuid,boolean),cri_question_private.equivalence_visible(uuid,text),cri_question_private.equivalence_candidates(uuid,uuid,text),cri_question_private.set_equivalence(uuid,uuid,uuid,boolean),public.cri_qb_equivalence_candidates(uuid,uuid,text),public.cri_qb_set_equivalence(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function cri_question_private.equivalence_candidates(uuid,uuid,text),cri_question_private.set_equivalence(uuid,uuid,uuid,boolean),public.cri_qb_equivalence_candidates(uuid,uuid,text),public.cri_qb_set_equivalence(uuid,uuid,uuid,boolean) to authenticated;
create or replace function cri_question_private.start_filtered_practice(p_edition uuid,p_request uuid,p_mode text,p_count int,p_filters jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;typ text;rec record;blocked uuid[]:=array[]::uuid[];component uuid[];n int:=0;options integer[];aid uuid;pool_count int;filters jsonb;objectives uuid[];topics uuid[];min_d int;max_d int;unclassified boolean;recovery uuid;prior cri_question_private.quiz_attempts;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 if p_request is null or p_mode is null or p_mode not in ('training','exam') or p_count is null or p_count not between 1 and 100 then raise exception 'question_attempt_invalid' using errcode='22023';end if;
 typ:=cri_question_private.practice_type(p_edition);
 perform pg_advisory_xact_lock_shared(hashtextextended('qb-equivalence:'||typ,0));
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
  with recursive peers(id,group_id,hash_it,hash_en,revision_id) as (
   select rec.id,rec.group_id,rec.hash_it,rec.hash_en,rec.revision_id
   union
   select c.id,c.group_id,c.hash_it,c.hash_en,c.revision_id from peers p cross join cri_question_private.practice_candidates(typ) c
   where (p.group_id is not null and p.group_id=c.group_id) or (p.hash_it is not null and p.hash_it=c.hash_it) or (p.hash_en is not null and p.hash_en=c.hash_en) or exists(select 1 from cri_question_private.question_equivalence_links e where e.revoked_at is null and ((e.source_revision=p.revision_id and e.target_revision=c.revision_id) or (e.target_revision=p.revision_id and e.source_revision=c.revision_id)))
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
