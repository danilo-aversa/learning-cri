begin;
-- Only synthetic test rows, rolled back at the end.
insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('e9000000-0000-4000-8000-000000000001','tw-base-teacher@example.invalid','',now(),now(),now()),
('e9000000-0000-4000-8000-000000000002','tw-base-learner@example.invalid','',now(),now(),now()),
('e9000000-0000-4000-8000-000000000003','tw-base-outsider@example.invalid','',now(),now(),now()),
('e9000000-0000-4000-8000-000000000004','tw-base-unenrolled@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values
('e9100000-0000-4000-8000-000000000001','tw-qa-baseline-a','TW QA A'),
('e9100000-0000-4000-8000-000000000002','tw-qa-baseline-b','TW QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('e9100000-0000-4000-8000-000000000001','e9000000-0000-4000-8000-000000000001','teacher'),
('e9100000-0000-4000-8000-000000000001','e9000000-0000-4000-8000-000000000002','learner'),
('e9100000-0000-4000-8000-000000000002','e9000000-0000-4000-8000-000000000003','teacher'),
('e9100000-0000-4000-8000-000000000001','e9000000-0000-4000-8000-000000000004','learner');
insert into public.cri_courses(organization_id,course_id,owner_id) values ('e9100000-0000-4000-8000-000000000001','tw-qa','e9000000-0000-4000-8000-000000000001');
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count,status) values
('e9200000-0000-4000-8000-000000000001','e9100000-0000-4000-8000-000000000001','tw-qa',1,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"qa","title":{"it":"QA","en":"QA"}}]',1,'published'),
('e9200000-0000-4000-8000-000000000002','e9100000-0000-4000-8000-000000000001','tw-qa',2,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"qa","title":{"it":"QA","en":"QA"}}]',1,'draft');
insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
select id,1,'qa','{"id":"qa"}','{"lessonId":"qa"}','[{}]','[{}]','{}' from public.cri_course_versions where id in ('e9200000-0000-4000-8000-000000000001','e9200000-0000-4000-8000-000000000002');
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values
('e9300000-0000-4000-8000-000000000001','e9100000-0000-4000-8000-000000000001','tw-qa',1,'TW QA Edition');
insert into public.cri_course_enrollments(edition_id,user_id) values ('e9300000-0000-4000-8000-000000000001','e9000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e9000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if (select count(*) from public.cri_course_versions where course_id='tw-qa')<>2 then raise exception 'teacher catalog access'; end if;
 if (select count(*) from public.cri_course_units where version_id in ('e9200000-0000-4000-8000-000000000001','e9200000-0000-4000-8000-000000000002'))<>2 then raise exception 'teacher unit access';end if;
 begin update public.cri_course_versions set status='published' where id='e9200000-0000-4000-8000-000000000002';raise exception 'teacher publish bypass';exception when insufficient_privilege then null;end;
 begin update public.cri_course_units set lesson='{"id":"qa"}' where version_id='e9200000-0000-4000-8000-000000000001';raise exception 'published unit write bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"e9000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if (select count(*) from public.cri_course_versions where course_id='tw-qa')<>1 or not exists(select 1 from public.cri_course_versions where id='e9200000-0000-4000-8000-000000000001') then raise exception 'enrolled learner publication isolation';end if;
 if exists(select 1 from public.cri_course_units where version_id='e9200000-0000-4000-8000-000000000002') then raise exception 'learner draft unit leak';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e9000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='tw-qa') then raise exception 'cross organization leak';end if;end $$;
select set_config('request.jwt.claims','{"sub":"e9000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='tw-qa') then raise exception 'unenrolled learner leak';end if;end $$;
select set_config('request.jwt.claims','{"sub":"e9000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='tw-qa') then raise exception 'anonymous user leak';end if;end $$;
reset role;
update public.cri_memberships set active=false where user_id='e9000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e9000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='tw-qa') then raise exception 'revoked membership leak';end if;end $$;
reset role;
rollback;
select 'TW course baseline RLS PASS' result;
