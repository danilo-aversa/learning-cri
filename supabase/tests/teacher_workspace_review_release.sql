begin;
select set_config('twqa.payload','{"schemaVersion":1,"id":"tw-review-qa","version":1,"title":{"it":"Synthetic course","en":"Synthetic course"},"description":{"it":"Synthetic","en":"Synthetic"},"modules":[{"id":"m1","title":{"it":"Module","en":"Module"}}],"sources":{"s1":{"title":{"it":"Synthetic source","en":"Synthetic source"},"file":"fixture","pages":"1"},"s2":{"title":{"it":"Synthetic source","en":"Synthetic source"},"file":"fixture","pages":"1"}},"concepts":[{"id":"c1","title":{"it":"c1","en":"c1"},"text":{"it":"Synthetic","en":"Synthetic"},"source":"s1"},{"id":"c2","title":{"it":"c2","en":"c2"},"text":{"it":"Synthetic","en":"Synthetic"},"source":"s2"}],"questions":[{"id":"q1","prompt":{"it":"Question?","en":"Question?"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"concept":"c1","moduleId":"m1"},{"id":"q2","prompt":{"it":"Question?","en":"Question?"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"concept":"c2","moduleId":"m1"}],"lessons":[{"id":"l1","version":1,"moduleId":"m1","title":{"it":"l1","en":"l1"},"blocks":[{"id":"l1-b","type":"concept","ref":"c1"}]},{"id":"l2","version":1,"moduleId":"m1","title":{"it":"l2","en":"l2"},"blocks":[{"id":"l2-b","type":"concept","ref":"c2"}]}],"readerLessons":{"l1":{"schemaVersion":2,"lessonId":"l1","terms":{},"steps":[{"id":"l1-theory","type":"theory","title":{"it":"Theory","en":"Theory"},"blocks":[{"type":"rich","content":{"it":[{"text":"Synthetic QA"}],"en":[{"text":"Synthetic QA"}]}}]},{"id":"l1-final","type":"final","title":{"it":"Practice","en":"Practice"},"questions":["q1"]}]},"l2":{"schemaVersion":2,"lessonId":"l2","terms":{},"steps":[{"id":"l2-theory","type":"theory","title":{"it":"Theory","en":"Theory"},"blocks":[{"type":"rich","content":{"it":[{"text":"Synthetic QA"}],"en":[{"text":"Synthetic QA"}]}}]},{"id":"l2-final","type":"final","title":{"it":"Practice","en":"Practice"},"questions":["q2"]}]}}}'::jsonb::text,true);
select set_config('twqa.bundle','{"classification":"practice-only","title":{"it":"Synthetic course","en":"Synthetic course"},"description":{"it":"Synthetic","en":"Synthetic"},"modules":[{"id":"m1","title":{"it":"Module","en":"Module"}}],"units":[{"lesson_id":"l1","lesson":{"id":"l1","version":1,"moduleId":"m1","title":{"it":"l1","en":"l1"},"blocks":[{"id":"l1-b","type":"concept","ref":"c1"}]},"reader":{"schemaVersion":2,"lessonId":"l1","terms":{},"steps":[{"id":"l1-theory","type":"theory","title":{"it":"Theory","en":"Theory"},"blocks":[{"type":"rich","content":{"it":[{"text":"Synthetic QA"}],"en":[{"text":"Synthetic QA"}]}}]},{"id":"l1-final","type":"final","title":{"it":"Practice","en":"Practice"},"questions":["q1"]}]},"concepts":[{"id":"c1","title":{"it":"c1","en":"c1"},"text":{"it":"Synthetic","en":"Synthetic"},"source":"s1"}],"questions":[{"id":"q1","prompt":{"it":"Question?","en":"Question?"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"concept":"c1","moduleId":"m1"}],"sources":{"s1":{"title":{"it":"Synthetic source","en":"Synthetic source"},"file":"fixture","pages":"1"}}},{"lesson_id":"l2","lesson":{"id":"l2","version":1,"moduleId":"m1","title":{"it":"l2","en":"l2"},"blocks":[{"id":"l2-b","type":"concept","ref":"c2"}]},"reader":{"schemaVersion":2,"lessonId":"l2","terms":{},"steps":[{"id":"l2-theory","type":"theory","title":{"it":"Theory","en":"Theory"},"blocks":[{"type":"rich","content":{"it":[{"text":"Synthetic QA"}],"en":[{"text":"Synthetic QA"}]}}]},{"id":"l2-final","type":"final","title":{"it":"Practice","en":"Practice"},"questions":["q2"]}]},"concepts":[{"id":"c2","title":{"it":"c2","en":"c2"},"text":{"it":"Synthetic","en":"Synthetic"},"source":"s2"}],"questions":[{"id":"q2","prompt":{"it":"Question?","en":"Question?"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"concept":"c2","moduleId":"m1"}],"sources":{"s2":{"title":{"it":"Synthetic source","en":"Synthetic source"},"file":"fixture","pages":"1"}}}]}'::jsonb::text,true);
insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('eb000000-0000-4000-8000-000000000001','tw-review-author@example.invalid','',now(),now(),now()),
('eb000000-0000-4000-8000-000000000002','tw-review-reviewer@example.invalid','',now(),now(),now()),
('eb000000-0000-4000-8000-000000000003','tw-review-admin@example.invalid','',now(),now(),now()),
('eb000000-0000-4000-8000-000000000004','tw-review-learner@example.invalid','',now(),now(),now()),
('eb000000-0000-4000-8000-000000000005','tw-review-other@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values ('eb100000-0000-4000-8000-000000000001','tw-review-qa-a','TW QA A'),('eb100000-0000-4000-8000-000000000002','tw-review-qa-b','TW QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('eb100000-0000-4000-8000-000000000001','eb000000-0000-4000-8000-000000000001','teacher'),
('eb100000-0000-4000-8000-000000000001','eb000000-0000-4000-8000-000000000002','reviewer'),
('eb100000-0000-4000-8000-000000000001','eb000000-0000-4000-8000-000000000003','admin'),
('eb100000-0000-4000-8000-000000000001','eb000000-0000-4000-8000-000000000004','learner'),
('eb100000-0000-4000-8000-000000000002','eb000000-0000-4000-8000-000000000005','admin');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"eb000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare d public.cri_course_drafts; begin
 select * into d from public.cri_teacher_create_draft(auth.uid(),'eb100000-0000-4000-8000-000000000001','tw-review-qa',null,current_setting('twqa.payload')::jsonb);
 perform set_config('twqa.draft',d.id::text,true);
 begin perform public.cri_teacher_publish_direct(auth.uid(),d.id,1,d.payload,current_setting('twqa.bundle')::jsonb,'qa');raise exception 'browser publication accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role service_role;
do $$ declare v uuid; bad jsonb;d uuid:=current_setting('twqa.draft')::uuid; payload jsonb:=current_setting('twqa.payload')::jsonb; bundle jsonb:=current_setting('twqa.bundle')::jsonb;actor uuid:='eb000000-0000-4000-8000-000000000001'; forbidden uuid;
begin
 foreach forbidden in array array['eb000000-0000-4000-8000-000000000002'::uuid,'eb000000-0000-4000-8000-000000000003'::uuid,'eb000000-0000-4000-8000-000000000004'::uuid,'eb000000-0000-4000-8000-000000000005'::uuid] loop
  begin perform public.cri_teacher_publish_direct(forbidden,d,1,payload,bundle,'qa');raise exception 'unrelated actor publish accepted';exception when insufficient_privilege then null;end;
 end loop;
 begin perform public.cri_teacher_publish_direct(actor,d,2,payload,bundle,'qa');raise exception 'stale publish accepted';exception when serialization_failure then null;end;
 begin perform public.cri_teacher_publish_direct(actor,d,1,'{}',bundle,'qa');raise exception 'snapshot mismatch accepted';exception when serialization_failure then null;end;
 bad:=jsonb_set(bundle,'{units,1,questions,0,correct}','1');
 begin perform public.cri_teacher_publish_direct(actor,d,1,payload,bad,'qa');raise exception 'altered question published';exception when invalid_parameter_value then null;end;
 if exists(select 1 from public.cri_course_versions where organization_id='eb100000-0000-4000-8000-000000000001' and course_id='tw-review-qa') or exists(select 1 from public.cri_course_reviews where draft_id=d) then raise exception 'partial version or receipt after error';end if;
 v:=public.cri_teacher_publish_direct(actor,d,1,payload,bundle,'qa-test');
 if v is null then raise exception 'missing release';end if;
 perform set_config('twqa.release',v::text,true);
 if (select count(*) from public.cri_course_units where version_id=v)<>2 then raise exception 'unit count';end if;
 if not exists(select 1 from public.cri_course_reviews where draft_id=d and status='published' and published_by=actor and reviewed_by is null and release_id=v) then raise exception 'direct receipt missing';end if;
 if public.cri_teacher_publish_direct(actor,d,1,payload,bundle,'qa-test')<>v then raise exception 'idempotency';end if;
 begin update public.cri_course_units set lesson=lesson where version_id=v;raise exception 'release unit mutation allowed';exception when insufficient_privilege then null;end;
 begin update public.cri_course_versions set status='archived' where id=v;raise exception 'release mutation allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values ('eb200000-0000-4000-8000-000000000001','eb100000-0000-4000-8000-000000000001','tw-review-qa',1,'QA edition');
insert into public.cri_course_enrollments(edition_id,user_id) values ('eb200000-0000-4000-8000-000000000001','eb000000-0000-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"eb000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if not exists(select 1 from public.cri_course_versions where id=current_setting('twqa.release')::uuid and status='published') or (select count(*) from public.cri_course_units where version_id=current_setting('twqa.release')::uuid)<>2 then raise exception 'learner release read failed';end if; if exists(select 1 from public.cri_course_reviews where draft_id=current_setting('twqa.draft')::uuid) then raise exception 'receipt data leak';end if;end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"eb000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare d public.cri_course_drafts;begin
 select * into d from public.cri_teacher_save_draft(auth.uid(),'eb100000-0000-4000-8000-000000000001',current_setting('twqa.draft')::uuid,'tw-review-qa',1,current_setting('twqa.payload')::jsonb);
 if d.revision<>2 then raise exception 'new revision after release failed';end if;
end $$;
reset role;
set local role service_role;
do $$ declare v uuid;begin
 v:=public.cri_teacher_publish_direct('eb000000-0000-4000-8000-000000000001',current_setting('twqa.draft')::uuid,2,current_setting('twqa.payload')::jsonb,current_setting('twqa.bundle')::jsonb,'qa-test');
 if v=current_setting('twqa.release')::uuid or (select course_version from public.cri_course_versions where id=v)<>2 then raise exception 'second release not new version';end if;
 if (select count(*) from public.cri_course_units where version_id=current_setting('twqa.release')::uuid)<>2 then raise exception 'historic release lost';end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"eb000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if (select count(*) from public.cri_course_versions where course_id='tw-review-qa')<>1 or not exists(select 1 from public.cri_course_versions where id=current_setting('twqa.release')::uuid) then raise exception 'edition version pin changed';end if;end $$;
reset role;
do $$ declare v1 uuid:=current_setting('twqa.release')::uuid;v2 uuid;begin
 select id into strict v2 from public.cri_course_versions where course_id='tw-review-qa' and organization_id='eb100000-0000-4000-8000-000000000001' and course_version=2;
 if (select count(*) from cri_question_private.course_question_revisions where version_id in (v1,v2))<>4 then raise exception 'QB publication pins missing';end if;
 if (select count(distinct question_id) from cri_question_private.course_question_revisions where version_id in (v1,v2))<>2 then raise exception 'QB publication question identity changed';end if;
 if (select count(distinct revision_id) from cri_question_private.course_question_revisions where version_id in (v1,v2))<>2 then raise exception 'QB identical publication must reuse exact revision';end if;
 if (select count(*) from cri_question_private.import_receipts where version_id in (v1,v2))<>2 then raise exception 'QB receipt not atomic';end if;
end $$;
rollback;
select 'TW DIRECT RELEASE + QB PIN PASS' result;
