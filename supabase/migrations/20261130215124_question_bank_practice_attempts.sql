-- QB-06/07: server-authoritative shared PRACTICE attempts (single-choice).
-- No reserved/assigned/official examination content is eligible in this path.
begin;
create table cri_question_private.quiz_attempts(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),
 edition_id uuid not null references public.cri_course_editions(id),course_type text not null references public.cri_course_types(code),
 request_id uuid not null,mode text not null check(mode in ('training','exam')),
 requested_count integer not null check(requested_count between 1 and 100),item_count integer not null default 0 check(item_count>=0 and item_count<=requested_count),
 status text not null default 'active' check(status in ('active','finished','expired')),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '2 hours',finished_at timestamptz,
 unique(user_id,request_id),check((status='finished')=(finished_at is not null))
);
create unique index qb_one_active_attempt on cri_question_private.quiz_attempts(user_id,edition_id) where status='active';
create index qb_attempt_history on cri_question_private.quiz_attempts(user_id,created_at desc);
create table cri_question_private.quiz_attempt_items(
 attempt_id uuid not null references cri_question_private.quiz_attempts(id),position integer not null check(position between 1 and 100),
 question_id uuid not null,revision_id uuid not null,group_id uuid,hash_it text,hash_en text,
 option_order integer[] not null check(cardinality(option_order) between 2 and 8),
 primary key(attempt_id,position),unique(attempt_id,question_id),
 foreign key(revision_id,question_id) references cri_question_private.question_revisions(id,question_id)
);
create unique index qb_attempt_group_unique on cri_question_private.quiz_attempt_items(attempt_id,group_id) where group_id is not null;
create unique index qb_attempt_it_unique on cri_question_private.quiz_attempt_items(attempt_id,hash_it) where hash_it is not null;
create unique index qb_attempt_en_unique on cri_question_private.quiz_attempt_items(attempt_id,hash_en) where hash_en is not null;
create table cri_question_private.quiz_answers(
 attempt_id uuid not null,position integer not null,selected_index integer not null check(selected_index between 0 and 7),
 answered_at timestamptz not null default now(),is_correct boolean,
 primary key(attempt_id,position),foreign key(attempt_id,position) references cri_question_private.quiz_attempt_items(attempt_id,position)
);
do $$ declare t text;begin
 foreach t in array array['quiz_attempts','quiz_attempt_items','quiz_answers'] loop
  execute format('alter table cri_question_private.%I enable row level security',t);
  execute format('revoke all on cri_question_private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on cri_question_private.%I to service_role',t);
 end loop;
end $$;
create trigger qb_attempt_items_immutable before update or delete on cri_question_private.quiz_attempt_items for each row execute function cri_question_private.immutable_row();
-- Caller and edition scope rechecked on every read or mutation. Pinned attempts
-- may finish after a share is revoked, but never after course access is lost.
create function cri_question_private.attempt_for(p_attempt uuid) returns cri_question_private.quiz_attempts
language plpgsql stable security invoker set search_path='' as $$
declare a cri_question_private.quiz_attempts;
begin
 select * into a from cri_question_private.quiz_attempts where id=p_attempt and user_id=auth.uid();
 if not found or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(a.edition_id) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 return a;
end $$;
create function cri_question_private.attempt_state(p_attempt uuid) returns jsonb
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
  'requestedCount',a.requested_count,'itemCount',a.item_count,'shortfall',a.requested_count-a.item_count,'expiresAt',a.expires_at,'items',items)
  ||case when a.status='finished' then jsonb_build_object('correctCount',correct_count,'finishedAt',a.finished_at) else '{}'::jsonb end;
end $$;
create function cri_question_private.start_practice(p_edition uuid,p_request uuid,p_mode text,p_count int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;typ text;rec record;blocked uuid[]:=array[]::uuid[];component uuid[];n int:=0;options integer[];aid uuid;pool_count int;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 if p_request is null or p_mode is null or p_mode not in ('training','exam') or p_count is null or p_count not between 1 and 100 then raise exception 'question_attempt_invalid' using errcode='22023';end if;
 select c.type_code into strict typ from public.cri_course_editions e join public.cri_courses c using(organization_id,course_id) join public.cri_course_versions v on v.organization_id=e.organization_id and v.course_id=e.course_id and v.course_version=e.course_version where e.id=p_edition and c.archived_at is null and v.status='published';
 perform pg_advisory_xact_lock(hashtextextended('qb-start:'||auth.uid()::text,0));
 select * into a from cri_question_private.quiz_attempts where user_id=auth.uid() and request_id=p_request;
 if found then
  if a.edition_id<>p_edition or a.mode<>p_mode or a.requested_count<>p_count then raise exception 'question_attempt_conflict' using errcode='40001';end if;
  return cri_question_private.attempt_state(a.id);
 end if;
 update cri_question_private.quiz_attempts set status='expired' where user_id=auth.uid() and status='active' and expires_at<=now();
 if exists(select 1 from cri_question_private.quiz_attempts where user_id=auth.uid() and edition_id=p_edition and status='active') then raise exception 'question_attempt_active' using errcode='55000';end if;
 if (select count(*) from cri_question_private.quiz_attempts where user_id=auth.uid() and created_at>=now()-interval '24 hours')>=30 then raise exception 'question_attempt_rate_limit' using errcode='54000';end if;
 select count(*) into pool_count from cri_question_private.questions q join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id where q.course_type=typ and q.purpose='practice' and q.archived_at is null and r.format='legacy-single';
 if pool_count=0 then raise exception 'question_pool_empty' using errcode='22023';end if;
 if pool_count>5000 then raise exception 'question_pool_capacity' using errcode='54000';end if;
 insert into cri_question_private.quiz_attempts(user_id,edition_id,course_type,request_id,mode,requested_count)
 values(auth.uid(),p_edition,typ,p_request,p_mode,p_count) returning id into aid;
 -- One randomized choice from each connected component of ID/prompt/group.
 -- Restrict every expansion to the same eligible approved practice pool.
 for rec in select q.id,q.group_id,r.id as revision_id,r.hash_it,r.hash_en,r.content
  from cri_question_private.questions q join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id
  where q.course_type=typ and q.purpose='practice' and q.archived_at is null and r.format='legacy-single' order by random()
 loop
  if rec.id=any(blocked) then continue;end if;
  -- Serialize against revocation and group edits; a concurrent invalidated share
  -- is skipped rather than silently used in a newly created attempt.
  perform 1 from cri_question_private.questions q join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
  where q.id=rec.id and q.purpose='practice' and q.archived_at is null and q.group_id is not distinct from rec.group_id and sh.revision_id=rec.revision_id for share of q,sh;
  if not found then continue;end if;
  with recursive peers(id,group_id,hash_it,hash_en) as (
   select rec.id,rec.group_id,rec.hash_it,rec.hash_en
   union
   select q.id,q.group_id,r.hash_it,r.hash_en
   from peers p join cri_question_private.questions q on q.course_type=typ and q.purpose='practice' and q.archived_at is null
   join cri_question_private.question_shares sh on sh.question_id=q.id and sh.revoked_at is null
   join cri_question_private.question_revisions r on r.id=sh.revision_id and r.question_id=q.id and r.format='legacy-single'
   where (p.group_id is not null and p.group_id=q.group_id) or (p.hash_it is not null and p.hash_it=r.hash_it) or (p.hash_en is not null and p.hash_en=r.hash_en)
  ) select array_agg(id) into component from peers;
  if blocked && component then blocked:=blocked||component;continue;end if;
  blocked:=blocked||component;
  select array_agg(k order by random()) into options from generate_series(0,jsonb_array_length(rec.content->'options')-1) k;
  n:=n+1;
  insert into cri_question_private.quiz_attempt_items(attempt_id,position,question_id,revision_id,group_id,hash_it,hash_en,option_order)
  values(aid,n,rec.id,rec.revision_id,rec.group_id,rec.hash_it,rec.hash_en,options);
  exit when n>=p_count;
 end loop;
 if n=0 then raise exception 'question_pool_empty' using errcode='22023';end if;
 update cri_question_private.quiz_attempts set item_count=n where id=aid;
 return cri_question_private.attempt_state(aid);
end $$;
create function cri_question_private.answer_practice(p_attempt uuid,p_position int,p_selected int) returns boolean
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;sz int;
begin
 a:=cri_question_private.attempt_for(p_attempt);
 select * into a from cri_question_private.quiz_attempts where id=a.id for update;
 if a.status<>'active' or a.expires_at<=now() then raise exception 'question_attempt_closed' using errcode='55000';end if;
 select cardinality(option_order) into sz from cri_question_private.quiz_attempt_items where attempt_id=a.id and position=p_position;
 if not found or p_selected is null or p_selected<0 or p_selected>=sz then raise exception 'question_answer_invalid' using errcode='22023';end if;
 insert into cri_question_private.quiz_answers(attempt_id,position,selected_index) values(a.id,p_position,p_selected)
 on conflict(attempt_id,position) do update set selected_index=excluded.selected_index,answered_at=now();
 return true;
end $$;
create function cri_question_private.finish_practice(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a cri_question_private.quiz_attempts;
begin
 a:=cri_question_private.attempt_for(p_attempt);
 select * into a from cri_question_private.quiz_attempts where id=a.id for update;
 if a.status='finished' then return cri_question_private.attempt_state(a.id);end if;
 if a.status<>'active' or a.expires_at<=now() then raise exception 'question_attempt_closed' using errcode='55000';end if;
 update cri_question_private.quiz_answers ans set is_correct=(i.option_order[ans.selected_index+1]=(s.answer_key->>'correct')::int)
 from cri_question_private.quiz_attempt_items i join cri_question_private.question_solutions s on s.revision_id=i.revision_id
 where i.attempt_id=a.id and ans.attempt_id=i.attempt_id and ans.position=i.position;
 update cri_question_private.quiz_attempts set status='finished',finished_at=now() where id=a.id;
 return cri_question_private.attempt_state(a.id);
end $$;
create function public.cri_qb_start_practice(p_edition uuid,p_request uuid,p_mode text,p_count int) returns jsonb language sql security invoker set search_path='' as $$ select cri_question_private.start_practice(p_edition,p_request,p_mode,p_count) $$;
create function public.cri_qb_attempt(p_attempt uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select cri_question_private.attempt_state(p_attempt) $$;
create function public.cri_qb_answer_practice(p_attempt uuid,p_position int,p_selected int) returns boolean language sql security invoker set search_path='' as $$ select cri_question_private.answer_practice(p_attempt,p_position,p_selected) $$;
create function public.cri_qb_finish_practice(p_attempt uuid) returns jsonb language sql security invoker set search_path='' as $$ select cri_question_private.finish_practice(p_attempt) $$;
revoke all on function cri_question_private.attempt_for(uuid),cri_question_private.start_practice(uuid,uuid,text,int),cri_question_private.attempt_state(uuid),cri_question_private.answer_practice(uuid,int,int),cri_question_private.finish_practice(uuid),public.cri_qb_start_practice(uuid,uuid,text,int),public.cri_qb_attempt(uuid),public.cri_qb_answer_practice(uuid,int,int),public.cri_qb_finish_practice(uuid) from public,anon,authenticated;
grant execute on function cri_question_private.start_practice(uuid,uuid,text,int),cri_question_private.attempt_state(uuid),cri_question_private.answer_practice(uuid,int,int),cri_question_private.finish_practice(uuid),public.cri_qb_start_practice(uuid,uuid,text,int),public.cri_qb_attempt(uuid),public.cri_qb_answer_practice(uuid,int,int),public.cri_qb_finish_practice(uuid) to authenticated;
commit;
