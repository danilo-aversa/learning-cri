begin;
insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('d0000000-0000-4000-8000-000000000001','content-qa-admin@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000002','content-qa-learner@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000003','content-qa-other@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000004','content-qa-unenrolled@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000005','content-qa-teacher@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values
('d1000000-0000-4000-8000-000000000001','content-qa-one','Content QA A'),
('d1000000-0000-4000-8000-000000000002','content-qa-two','Content QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','admin'),
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002','learner'),
('d1000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000003','admin'),
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000004','learner'),
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000005','teacher');
insert into public.cri_courses(organization_id,course_id,owner_id) values ('d1000000-0000-4000-8000-000000000001','qa-content','d0000000-0000-4000-8000-000000000001');
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count,status) values
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','qa-content',1,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1,'draft'),
('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','qa-content',2,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1,'published'),
('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000001','qa-content',3,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1,'archived');
insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
select id,1,'qa','{"id":"qa"}','{"lessonId":"qa"}','[{}]','[{}]','{}' from public.cri_course_versions where course_id='qa-content';
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values
('d3000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','qa-content',1,'QA draft edition'),
('d3000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','qa-content',2,'QA published edition');
insert into public.cri_course_enrollments(edition_id,user_id) values
('d3000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002'),
('d3000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare n integer;begin
 insert into public.cri_course_progress(version_id,edition_id,kind,payload) values ('d2000000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000002','reader','{"schemaVersion":1,"completed":["qa"]}');
 if (select count(*) from public.cri_course_progress where version_id='d2000000-0000-4000-8000-000000000002')<>1 then raise exception 'own progress read';end if;
 update public.cri_course_progress set payload='{"schemaVersion":1}',revision=2 where version_id='d2000000-0000-4000-8000-000000000002' and revision=1;get diagnostics n=row_count;if n<>1 then raise exception 'CAS success';end if;
 update public.cri_course_progress set payload='{}',revision=2 where version_id='d2000000-0000-4000-8000-000000000002' and revision=1;get diagnostics n=row_count;if n<>0 then raise exception 'stale CAS';end if;
 begin insert into public.cri_course_progress(version_id,kind,payload) values ('d2000000-0000-4000-8000-000000000001','reader','{}');raise exception 'draft write';exception when insufficient_privilege then null;end;
 begin insert into public.cri_course_progress(version_id,user_id,kind,payload) values ('d2000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000001','assessment','{}');raise exception 'spoofed ownership';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare n integer;begin
 if exists(select 1 from public.cri_course_progress where version_id='d2000000-0000-4000-8000-000000000002') then raise exception 'admin read other progress';end if;
 update public.cri_course_progress set payload='{}' where version_id='d2000000-0000-4000-8000-000000000002';get diagnostics n=row_count;if n<>0 then raise exception 'admin edit other progress';end if;
end $$;
reset role;
update public.cri_memberships set active=false where user_id='d0000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_progress where version_id='d2000000-0000-4000-8000-000000000002') then raise exception 'revoked progress visibility';end if;end $$;
reset role;
rollback;
select 'course progress RLS PASS' as result;