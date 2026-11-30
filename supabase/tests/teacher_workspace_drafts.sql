begin;
-- Synthetic fixtures only. Execute against DEV after the additive draft migration.
insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('ea000000-0000-4000-8000-000000000001','tw-draft-author@example.invalid','',now(),now(),now()),
('ea000000-0000-4000-8000-000000000002','tw-draft-peer@example.invalid','',now(),now(),now()),
('ea000000-0000-4000-8000-000000000003','tw-draft-admin@example.invalid','',now(),now(),now()),
('ea000000-0000-4000-8000-000000000004','tw-draft-learner@example.invalid','',now(),now(),now()),
('ea000000-0000-4000-8000-000000000005','tw-draft-outsider@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values
('ea100000-0000-4000-8000-000000000001','tw-qa-draft-a','TW QA A'),
('ea100000-0000-4000-8000-000000000002','tw-qa-draft-b','TW QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('ea100000-0000-4000-8000-000000000001','ea000000-0000-4000-8000-000000000001','teacher'),
('ea100000-0000-4000-8000-000000000001','ea000000-0000-4000-8000-000000000002','teacher'),
('ea100000-0000-4000-8000-000000000001','ea000000-0000-4000-8000-000000000003','admin'),
('ea100000-0000-4000-8000-000000000001','ea000000-0000-4000-8000-000000000004','learner'),
('ea100000-0000-4000-8000-000000000002','ea000000-0000-4000-8000-000000000005','teacher');
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count,status) values
('ea200000-0000-4000-8000-000000000001','ea100000-0000-4000-8000-000000000001','tw-draft-base',1,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m1"}]',1,'published');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare d public.cri_course_drafts; begin
 select * into d from public.cri_teacher_create_draft('ea000000-0000-4000-8000-000000000001','ea100000-0000-4000-8000-000000000001','tw-draft-owned',null,'{"schemaVersion":1,"id":"tw-draft-owned","title":{"it":"A","en":"A"}}');
 if d.id is null or d.revision<>1 or d.created_by<>auth.uid() then raise exception 'create draft';end if;
 select * into d from public.cri_teacher_save_draft(auth.uid(),d.organization_id,d.id,d.course_id,1,'{"schemaVersion":1,"id":"tw-draft-owned","title":{"it":"B","en":"B"}}');
 if d.revision<>2 or d.payload->'title'->>'it'<>'B' then raise exception 'save draft';end if;
 begin perform * from public.cri_teacher_save_draft(auth.uid(),d.organization_id,d.id,d.course_id,1,d.payload);raise exception 'stale revision accepted';exception when serialization_failure then null;end;
 begin perform * from public.cri_teacher_save_draft('ea000000-0000-4000-8000-000000000002',d.organization_id,d.id,d.course_id,2,d.payload);raise exception 'account mismatch accepted';exception when insufficient_privilege then null;end;
 begin update public.cri_course_drafts set revision=8 where id=d.id;raise exception 'arbitrary revision accepted';exception when serialization_failure then null;end;
 begin update public.cri_course_drafts set organization_id='ea100000-0000-4000-8000-000000000002' where id=d.id;raise exception 'organization transfer accepted';exception when insufficient_privilege then null;end;
 begin delete from public.cri_course_drafts where id=d.id;raise exception 'delete accepted';exception when insufficient_privilege then null;end;
 begin perform * from public.cri_teacher_create_draft(auth.uid(),d.organization_id,'tw-draft-base','ea200000-0000-4000-8000-000000000001','{"schemaVersion":1,"id":"tw-draft-base"}');raise exception 'teacher adoption accepted';exception when insufficient_privilege then null;end;
 begin perform * from public.cri_teacher_create_draft(auth.uid(),d.organization_id,'tw-draft-base',null,'{"schemaVersion":1,"id":"tw-draft-base"}');raise exception 'existing course identity collision accepted';exception when insufficient_privilege then null;end;
 begin perform * from public.cri_teacher_create_draft(auth.uid(),'ea100000-0000-4000-8000-000000000002','tw-draft-cross',null,'{"schemaVersion":1,"id":"tw-draft-cross"}');raise exception 'cross organization create accepted';exception when insufficient_privilege then null;end;
 begin perform * from public.cri_teacher_save_draft(auth.uid(),d.organization_id,d.id,d.course_id,2,'{"schemaVersion":1,"id":"wrong"}');raise exception 'payload identity mismatch accepted';exception when check_violation then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if exists(select 1 from public.cri_course_drafts where course_id='tw-draft-owned') then raise exception 'peer draft leak';end if;
 begin update public.cri_course_drafts set revision=3 where course_id='tw-draft-owned';if found then raise exception 'peer write';end if;end;
end $$;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ declare d public.cri_course_drafts;begin
 select * into d from public.cri_course_drafts where course_id='tw-draft-owned';
 if d.id is null then raise exception 'admin read';end if;
 select * into d from public.cri_teacher_save_draft(auth.uid(),d.organization_id,d.id,d.course_id,2,d.payload);
 if d.revision<>3 or d.created_by='ea000000-0000-4000-8000-000000000003' then raise exception 'admin save or ownership';end if;
 select * into d from public.cri_teacher_create_draft(auth.uid(),d.organization_id,'tw-draft-base','ea200000-0000-4000-8000-000000000001','{"schemaVersion":1,"id":"tw-draft-base"}');
 if d.base_version_id is null or d.revision<>1 then raise exception 'admin adoption';end if;
 begin perform * from public.cri_teacher_create_draft(auth.uid(),d.organization_id,'tw-draft-other','ea200000-0000-4000-8000-000000000001','{"schemaVersion":1,"id":"tw-draft-other"}');raise exception 'wrong base identity accepted';exception when insufficient_privilege then null;end;
 if (select status from public.cri_course_versions where id='ea200000-0000-4000-8000-000000000001')<>'published' then raise exception 'published release changed';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if exists(select 1 from public.cri_course_drafts where course_id in ('tw-draft-owned','tw-draft-base')) then raise exception 'learner draft leak';end if;
 begin perform * from public.cri_teacher_create_draft(auth.uid(),'ea100000-0000-4000-8000-000000000001','tw-draft-learner',null,'{"schemaVersion":1,"id":"tw-draft-learner"}');raise exception 'learner write accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_drafts where course_id in ('tw-draft-owned','tw-draft-base')) then raise exception 'outsider leak';end if;end $$;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}',true);
do $$ begin if exists(select 1 from public.cri_course_drafts where course_id in ('tw-draft-owned','tw-draft-base')) then raise exception 'anonymous staff claim leak';end if;end $$;
reset role;
update public.cri_memberships set active=false where user_id='ea000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"ea000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_course_drafts where course_id='tw-draft-owned') then raise exception 'revoked author leak';end if;end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
 begin perform id from public.cri_course_drafts;raise exception 'anon select';exception when insufficient_privilege then null;end;
 begin perform * from public.cri_teacher_create_draft(null,'ea100000-0000-4000-8000-000000000001','tw-draft-anon',null,'{"schemaVersion":1,"id":"tw-draft-anon"}');raise exception 'anon RPC';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'TW course draft RLS and RPC PASS' result;
