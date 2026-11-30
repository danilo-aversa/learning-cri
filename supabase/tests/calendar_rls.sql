begin;
insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('c0000000-0000-4000-8000-000000000001','calendar-qa-admin@example.invalid','',now(),now(),now()),
('c0000000-0000-4000-8000-000000000002','calendar-qa-learner@example.invalid','',now(),now(),now()),
('c0000000-0000-4000-8000-000000000003','calendar-qa-other@example.invalid','',now(),now(),now()),
('c0000000-0000-4000-8000-000000000004','calendar-qa-teacher@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values ('c1000000-0000-4000-8000-000000000001','calendar-qa-one','Calendar QA A'),('c1000000-0000-4000-8000-000000000002','calendar-qa-two','Calendar QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','admin'),
('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002','learner'),
('c1000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000003','learner'),
('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000004','teacher');
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','qa',1,'QA edition');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if (select count(*) from public.cri_course_editions where id='c2000000-0000-4000-8000-000000000001')<>1 then raise exception 'admin read';end if;
 if (select count(*) from public.cri_calendar_roster('c2000000-0000-4000-8000-000000000001'))<>1 then raise exception 'roster';end if;
 insert into public.cri_course_enrollments(edition_id,user_id) values ('c2000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002');
 begin insert into public.cri_course_enrollments(edition_id,user_id) values ('c2000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000003');raise exception 'cross organization allowed';exception when insufficient_privilege then null;end;
 insert into public.cri_calendar_events(edition_id,type,title,event_date,start_time,end_time,lesson_ids) values ('c2000000-0000-4000-8000-000000000001','exam','QA exam','2026-12-13','15:00','16:00',array['l1']);
 begin update public.cri_calendar_events set start_time='15:00:30' where edition_id='c2000000-0000-4000-8000-000000000001';raise exception 'seconds allowed';exception when check_violation then null;end;
 begin update public.cri_calendar_events set lesson_ids=array['bad ref'] where edition_id='c2000000-0000-4000-8000-000000000001';raise exception 'invalid ref allowed';exception when check_violation then null;end;
 update public.cri_calendar_events set title='QA updated' where edition_id='c2000000-0000-4000-8000-000000000001';
 if (select revision from public.cri_calendar_events where edition_id='c2000000-0000-4000-8000-000000000001')<>2 then raise exception 'revision';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare n integer;begin
 if (select count(*) from public.cri_calendar_events where edition_id='c2000000-0000-4000-8000-000000000001')<>1 then raise exception 'learner read';end if;
 update public.cri_calendar_events set title='bad' where edition_id='c2000000-0000-4000-8000-000000000001';get diagnostics n=row_count;if n<>0 then raise exception 'learner write';end if;
 if (select count(*) from public.cri_calendar_roster('c2000000-0000-4000-8000-000000000001'))<>0 then raise exception 'learner roster';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_editions where id='c2000000-0000-4000-8000-000000000001') or exists(select 1 from public.cri_calendar_events where edition_id='c2000000-0000-4000-8000-000000000001') then raise exception 'cross org read';end if;end $$;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare n integer; begin update public.cri_calendar_events set title='QA teacher' where edition_id='c2000000-0000-4000-8000-000000000001';get diagnostics n=row_count;if n<>1 then raise exception 'teacher write';end if;if (select count(*) from public.cri_calendar_roster('c2000000-0000-4000-8000-000000000001'))<>0 then raise exception 'teacher roster';end if;end $$;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
do $$ begin if exists(select 1 from public.cri_course_editions where id='c2000000-0000-4000-8000-000000000001') then raise exception 'anonymous';end if;end $$;
reset role;
update public.cri_memberships set active=false where user_id='c0000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_calendar_events where edition_id='c2000000-0000-4000-8000-000000000001') then raise exception 'revoked membership';end if;end $$;
reset role;
rollback;
select 'calendar RLS PASS' as result;