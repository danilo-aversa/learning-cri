create table public.cri_course_progress (
 version_id uuid not null references public.cri_course_versions(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('reader','assessment')),
 revision integer not null default 1 check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2000000),
 primary key(version_id,user_id,kind)
);
alter table public.cri_course_progress enable row level security;
revoke all on public.cri_course_progress from public,anon,authenticated;
grant select on public.cri_course_progress to authenticated;
grant insert(version_id,kind,payload) on public.cri_course_progress to authenticated;
grant update(payload,revision) on public.cri_course_progress to authenticated;
create policy course_progress_read on public.cri_course_progress for select to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.cri_course_versions v where v.id=version_id));
create policy course_progress_insert on public.cri_course_progress for insert to authenticated with check (user_id=(select auth.uid()) and revision=1 and exists(select 1 from public.cri_course_versions v where v.id=version_id));
create policy course_progress_update on public.cri_course_progress for update to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.cri_course_versions v where v.id=version_id)) with check (user_id=(select auth.uid()) and exists(select 1 from public.cri_course_versions v where v.id=version_id));
create index cri_course_progress_user_idx on public.cri_course_progress(user_id);
comment on table public.cri_course_progress is 'Self-reported study state, not authenticated grades. Access follows version visibility. Client uses revision compare-and-swap.';