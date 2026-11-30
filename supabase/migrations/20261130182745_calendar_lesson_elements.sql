begin;
create function cri_schedule_private.valid_lesson_ids(ids text[]) returns boolean language sql immutable security invoker set search_path='' as $$
 select cardinality(ids)<=100 and not exists(select 1 from unnest(ids) as x where x is null or x !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' or x='prototype')
$$;
revoke all on function cri_schedule_private.valid_lesson_ids(text[]) from public,anon,authenticated;
grant execute on function cri_schedule_private.valid_lesson_ids(text[]) to authenticated;
alter table public.cri_calendar_events add constraint calendar_lesson_elements check (cri_schedule_private.valid_lesson_ids(lesson_ids));
commit;