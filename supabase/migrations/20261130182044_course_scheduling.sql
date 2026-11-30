begin;
create schema cri_schedule_private;
revoke all on schema cri_schedule_private from public, anon, authenticated;
grant usage on schema cri_schedule_private to authenticated;

create table public.cri_course_editions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.cri_organizations(id) on delete cascade,
 course_id text not null check(length(course_id) between 1 and 100),
 course_version integer not null check(course_version>0),
 title text not null check(length(btrim(title)) between 1 and 160),
 created_at timestamptz not null default now()
);
create index cri_course_editions_org_idx on public.cri_course_editions(organization_id,course_id,course_version);
create table public.cri_course_enrollments (
 edition_id uuid not null references public.cri_course_editions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 primary key(edition_id,user_id)
);
create index cri_course_enrollments_user_idx on public.cri_course_enrollments(user_id,edition_id);
create table public.cri_calendar_events (
 id uuid primary key default gen_random_uuid(),
 edition_id uuid not null references public.cri_course_editions(id) on delete cascade,
 type text not null check(type in ('lesson','practice','exam','deadline')),
 title text not null check(length(btrim(title)) between 1 and 160),
 event_date date not null check(event_date between date '1900-01-01' and date '2199-12-31'),
 start_time time not null,
 end_time time not null check(end_time>start_time),
 place text not null default '' check(length(place)<=160),
 notes text not null default '' check(length(notes)<=1000),
 lesson_ids text[] not null default '{}' check(cardinality(lesson_ids)<=100),
 repeat_count integer not null default 1 check(repeat_count between 1 and 52),
 revision integer not null default 1 check(revision>0)
);
create index cri_calendar_events_edition_idx on public.cri_calendar_events(edition_id,event_date);
alter table public.cri_course_editions enable row level security;
alter table public.cri_course_enrollments enable row level security;
alter table public.cri_calendar_events enable row level security;
revoke all on public.cri_course_editions, public.cri_course_enrollments, public.cri_calendar_events from public, anon, authenticated;
grant select on public.cri_course_editions, public.cri_course_enrollments, public.cri_calendar_events to authenticated;
grant insert(organization_id,course_id,course_version,title),update(title) on public.cri_course_editions to authenticated;
grant insert(edition_id,user_id),delete on public.cri_course_enrollments to authenticated;
grant insert(edition_id,type,title,event_date,start_time,end_time,place,notes,lesson_ids,repeat_count),update(type,title,event_date,start_time,end_time,place,notes,lesson_ids,repeat_count),delete on public.cri_calendar_events to authenticated;

create function cri_schedule_private.member(org uuid, roles text[] default null)
returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and ((select auth.jwt())->>'is_anonymous')='false' and exists(
 select 1 from public.cri_memberships m where m.organization_id=org and m.user_id=(select auth.uid()) and m.active and (roles is null or m.role=any(roles))) $$;
create function cri_schedule_private.edition_access(ed uuid, staff_only boolean default false, admin_only boolean default false)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.cri_course_editions e where e.id=ed and (
 cri_schedule_private.member(e.organization_id,case when admin_only then array['admin'] else array['admin','teacher'] end)
 or (not staff_only and not admin_only and cri_schedule_private.member(e.organization_id) and exists(select 1 from public.cri_course_enrollments n where n.edition_id=e.id and n.user_id=(select auth.uid())))
 )) $$;
create function cri_schedule_private.enrollable(ed uuid, usr uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select cri_schedule_private.edition_access(ed,true,true) and exists(
 select 1 from public.cri_course_editions e join public.cri_memberships m on m.organization_id=e.organization_id where e.id=ed and m.user_id=usr and m.active and m.role='learner') $$;
revoke all on function cri_schedule_private.member(uuid,text[]),cri_schedule_private.edition_access(uuid,boolean,boolean),cri_schedule_private.enrollable(uuid,uuid) from public,anon,authenticated;
grant execute on function cri_schedule_private.member(uuid,text[]),cri_schedule_private.edition_access(uuid,boolean,boolean),cri_schedule_private.enrollable(uuid,uuid) to authenticated;
create policy edition_read on public.cri_course_editions for select to authenticated using(cri_schedule_private.edition_access(id));
create policy edition_insert on public.cri_course_editions for insert to authenticated with check(cri_schedule_private.member(organization_id,array['admin','teacher']));
create policy edition_update on public.cri_course_editions for update to authenticated using(cri_schedule_private.edition_access(id,true)) with check(cri_schedule_private.member(organization_id,array['admin','teacher']));
create policy enrollment_read on public.cri_course_enrollments for select to authenticated using(cri_schedule_private.edition_access(edition_id) and (user_id=(select auth.uid()) or cri_schedule_private.edition_access(edition_id,true)));
create policy enrollment_insert on public.cri_course_enrollments for insert to authenticated with check(cri_schedule_private.enrollable(edition_id,user_id));
create policy enrollment_delete on public.cri_course_enrollments for delete to authenticated using(cri_schedule_private.edition_access(edition_id,true,true));
create policy event_read on public.cri_calendar_events for select to authenticated using(cri_schedule_private.edition_access(edition_id));
create policy event_insert on public.cri_calendar_events for insert to authenticated with check(cri_schedule_private.edition_access(edition_id,true));
create policy event_update on public.cri_calendar_events for update to authenticated using(cri_schedule_private.edition_access(edition_id,true)) with check(cri_schedule_private.edition_access(edition_id,true));
create policy event_delete on public.cri_calendar_events for delete to authenticated using(cri_schedule_private.edition_access(edition_id,true));
create function cri_schedule_private.bump_event_revision() returns trigger language plpgsql security invoker set search_path='' as $$ begin new.revision:=old.revision+1;return new;end $$;
revoke all on function cri_schedule_private.bump_event_revision() from public,anon,authenticated;
create trigger calendar_event_revision before update on public.cri_calendar_events for each row execute function cri_schedule_private.bump_event_revision();
-- Admin-only roster lookup. No email addresses or other organizations.
create function cri_schedule_private.roster(ed uuid) returns table(user_id uuid,display_name text,enrolled boolean)
language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(nullif(p.display_name,''),m.user_id::text),exists(select 1 from public.cri_course_enrollments n where n.edition_id=ed and n.user_id=m.user_id)
 from public.cri_course_editions e join public.cri_memberships m on e.organization_id=m.organization_id
 left join public.cri_profiles p on p.user_id=m.user_id
 where e.id=ed and m.active and m.role='learner' and cri_schedule_private.edition_access(ed,true,true)
 order by 2,1
$$;
revoke all on function cri_schedule_private.roster(uuid) from public,anon,authenticated;
grant execute on function cri_schedule_private.roster(uuid) to authenticated;
create function public.cri_calendar_roster(p_edition uuid) returns table(user_id uuid,display_name text,enrolled boolean)
language sql stable security invoker set search_path='' as $$ select * from cri_schedule_private.roster(p_edition) $$;
revoke all on function public.cri_calendar_roster(uuid) from public,anon,authenticated;
grant execute on function public.cri_calendar_roster(uuid) to authenticated;
commit;
