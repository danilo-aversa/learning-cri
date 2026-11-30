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
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='qa-content') or exists(select 1 from public.cri_course_units where lesson_id='qa') or exists(select 1 from public.cri_course_editions where course_id='qa-content') then raise exception 'same committee teacher leak';end if; begin perform public.cri_course_invite('d4000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000002','content-qa-learner@example.invalid','learner');raise exception 'unexpected access';exception when insufficient_privilege then null;end; begin perform public.cri_teacher_create_draft('d0000000-0000-4000-8000-000000000005','d1000000-0000-4000-8000-000000000001','qa-content','d2000000-0000-4000-8000-000000000002','{"id":"qa-content","schemaVersion":1}');raise exception 'unexpected access';exception when insufficient_privilege then null;end; perform public.cri_teacher_create_draft('d0000000-0000-4000-8000-000000000005','d1000000-0000-4000-8000-000000000001','qa-private-new',null,'{"id":"qa-private-new","schemaVersion":1,"title":{"it":"OPEM","en":"OPEM"}}');if not exists(select 1 from public.cri_courses where course_id='qa-private-new' and owner_id=auth.uid()) then raise exception 'new course registry absent';end if; end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin if (select count(*) from public.cri_course_versions where course_id='qa-content')<>2 then raise exception 'owner read';end if; if exists(select 1 from public.cri_courses where course_id='qa-private-new') then raise exception 'foreign draft visible to admin';end if;
perform set_config('qa.invite',public.cri_course_invite('d4000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000002','content-qa-learner@example.invalid','learner')::text,true);
perform set_config('qa.collab',public.cri_course_invite('d4000000-0000-4000-8000-000000000001',null,'content-qa-teacher@example.invalid','collaborator')::text,true);
perform set_config('qa.revoked',public.cri_course_invite('d4000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000002','content-qa-unenrolled@example.invalid','learner')::text,true);
perform public.cri_course_invite_revoke(current_setting('qa.revoked')::uuid); end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_invitations where id=current_setting('qa.invite')::uuid) then raise exception 'foreign invitation visible';end if;begin perform public.cri_course_invite_accept(current_setting('qa.invite')::uuid);raise exception 'unexpected access';exception when insufficient_privilege then null;end; begin perform public.cri_course_invite_accept(current_setting('qa.revoked')::uuid);raise exception 'unexpected access';exception when insufficient_privilege then null;end; begin insert into public.cri_course_enrollments(edition_id,user_id) values('d3000000-0000-4000-8000-000000000002',auth.uid());raise exception 'unexpected access';exception when insufficient_privilege then null;end; end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='qa-content') then raise exception 'pre-accept leak';end if; if not exists(select 1 from public.cri_course_invitations where id=current_setting('qa.invite')::uuid) then raise exception 'invite invisible';end if; perform public.cri_course_invite_accept(current_setting('qa.invite')::uuid);if (select count(*) from public.cri_course_versions where course_id='qa-content')<>1 then raise exception 'published exact access';end if; if (select count(*) from public.cri_course_editions where course_id='qa-content')<>1 then raise exception 'edition isolation';end if; begin perform public.cri_course_invite_accept(current_setting('qa.invite')::uuid);raise exception 'unexpected access';exception when insufficient_privilege then null;end; insert into public.cri_course_progress(version_id,edition_id,kind,payload) values('d2000000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000002','reader','{}');begin insert into public.cri_course_progress(version_id,kind,payload) values('d2000000-0000-4000-8000-000000000002','reader','{}');raise exception 'unexpected access';exception when insufficient_privilege then null;end; end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin perform public.cri_course_invite_accept(current_setting('qa.collab')::uuid);if (select count(*) from public.cri_course_versions where course_id='qa-content')<>2 then raise exception 'collaborator read';end if; if cri_schedule_private.edition_access('d3000000-0000-4000-8000-000000000002',true,true) then raise exception 'collaborator owner rights';end if; end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin if not public.cri_course_collaborator_remove('d4000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000005') then raise exception 'collab removal';end if; delete from public.cri_course_enrollments where edition_id='d3000000-0000-4000-8000-000000000002' and user_id='d0000000-0000-4000-8000-000000000002'; end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='qa-content') or exists(select 1 from public.cri_course_progress where edition_id='d3000000-0000-4000-8000-000000000002') then raise exception 'revoked student access';end if; end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_versions where course_id='qa-content') then raise exception 'revoked collaborator access';end if; end $$;
reset role;

rollback;
select 'PERSONAL COURSE RLS PASS' as result;
