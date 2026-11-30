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
insert into public.cri_courses(id,organization_id,course_id,owner_id,type_code) values ('d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','qa-content','d0000000-0000-4000-8000-000000000001','opem');
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count,status) values
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','qa-content',1,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1,'draft'),
('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','qa-content',2,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1,'published'),
('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000001','qa-content',3,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1,'archived');
insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
select id,1,'qa','{"id":"qa"}','{"lessonId":"qa"}','[{}]','[{}]','{}' from public.cri_course_versions where course_id='qa-content';
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values
('d3000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','qa-content',1,'QA draft edition'),
('d3000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','qa-content',2,'QA published edition');
insert into public.cri_course_enrollments(edition_id,user_id) values ('d3000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002');
insert into public.cri_course_progress(version_id,user_id,edition_id,kind,payload) values ('d2000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000002','reader','{"completed":["qa","unrecognized","qa"],"notes":{"qa":"PRIVATE-NOTE"}}');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare j jsonb;begin
j:=public.cri_teacher_edition_metrics(null);if jsonb_array_length(j)<>1 or j->0->>'enrolled'<>'1' or j->0->>'waiting'<>'0' then raise exception 'incorrect summary';end if;
j:=public.cri_teacher_edition_results('d3000000-0000-4000-8000-000000000002');if jsonb_array_length(j)<>1 or j->0->>'completed'<>'1' or j->0->>'total'<>'1' or j::text like '%PRIVATE-NOTE%' then raise exception 'incorrect or excessive reporting';end if;
if exists(select 1 from public.cri_course_progress where user_id='d0000000-0000-4000-8000-000000000002') then raise exception 'private progress exposed';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin if public.cri_teacher_edition_metrics(null)<>'[]'::jsonb then raise exception 'foreign aggregate';end if;begin perform public.cri_teacher_edition_results('d3000000-0000-4000-8000-000000000002');raise exception 'foreign report';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if public.cri_teacher_edition_metrics(null)<>'[]'::jsonb then raise exception 'foreign aggregate';end if;begin perform public.cri_teacher_edition_results('d3000000-0000-4000-8000-000000000002');raise exception 'foreign report';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ begin if public.cri_teacher_edition_metrics(null)<>'[]'::jsonb then raise exception 'foreign aggregate';end if;begin perform public.cri_teacher_edition_results('d3000000-0000-4000-8000-000000000002');raise exception 'foreign report';exception when insufficient_privilege then null;end;end $$;
reset role;
insert into public.cri_course_collaborators(course_uid,user_id) values ('d4000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000005');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if jsonb_array_length(public.cri_teacher_edition_results('d3000000-0000-4000-8000-000000000002'))<>1 then raise exception 'collaborator blocked';end if;end $$;
reset role;delete from public.cri_course_collaborators where course_uid='d4000000-0000-4000-8000-000000000001' and user_id='d0000000-0000-4000-8000-000000000005';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if public.cri_teacher_edition_metrics(null)<>'[]'::jsonb then raise exception 'revoked aggregate';end if;begin perform public.cri_teacher_edition_results('d3000000-0000-4000-8000-000000000002');raise exception 'revoked result';exception when insufficient_privilege then null;end;end $$;
reset role;
rollback;
select 'TEACHER EDITION METRICS RLS PASS' as result;