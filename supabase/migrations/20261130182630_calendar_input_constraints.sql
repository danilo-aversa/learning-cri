begin;
alter table public.cri_calendar_events add constraint calendar_minute_precision check (extract(second from start_time)=0 and extract(second from end_time)=0 and end_time<time '24:00');
alter table public.cri_calendar_events add constraint calendar_lesson_refs check (array_position(lesson_ids,null) is null and length(array_to_string(lesson_ids,','))<=8192 and (cardinality(lesson_ids)=0 or array_to_string(lesson_ids,',') ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}(,[A-Za-z0-9][A-Za-z0-9_-]{0,80})*$'));
commit;