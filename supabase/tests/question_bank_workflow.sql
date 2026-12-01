begin;


insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('fa000000-0000-4000-8000-000000000001','qb-qa-owner-a@example.invalid','',now(),now(),now()),
('fa000000-0000-4000-8000-000000000002','qb-qa-owner-b@example.invalid','',now(),now(),now()),
('fa000000-0000-4000-8000-000000000003','qb-qa-reviewer-b@example.invalid','',now(),now(),now()),
('fa000000-0000-4000-8000-000000000004','qb-qa-learner@example.invalid','',now(),now(),now()),
('fa000000-0000-4000-8000-000000000005','qb-qa-unrelated-a@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values
('fa100000-0000-4000-8000-000000000001','qb-qa-a','QB QA A'),
('fa100000-0000-4000-8000-000000000002','qb-qa-b','QB QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('fa100000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000001','teacher'),
('fa100000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000004','learner'),
('fa100000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000005','admin'),
('fa100000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','teacher'),
('fa100000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000003','reviewer');
insert into public.cri_courses(id,organization_id,course_id,owner_id,type_code) values
('fa200000-0000-4000-8000-000000000001','fa100000-0000-4000-8000-000000000001','qb-qa-a','fa000000-0000-4000-8000-000000000001','opem'),
('fa200000-0000-4000-8000-000000000002','fa100000-0000-4000-8000-000000000002','qb-qa-b','fa000000-0000-4000-8000-000000000002','opem'),
('fa200000-0000-4000-8000-000000000003','fa100000-0000-4000-8000-000000000002','qb-qa-c','fa000000-0000-4000-8000-000000000002','tssa');
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count,status)
select x.id::uuid,c.organization_id,c.course_id,x.ver,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m1","title":{"it":"QA","en":"QA"}}]',1,'published'
from (values
('fa300000-0000-4000-8000-000000000001','qb-qa-a',1),
('fa300000-0000-4000-8000-000000000002','qb-qa-a',2),
('fa300000-0000-4000-8000-000000000003','qb-qa-b',1),
('fa300000-0000-4000-8000-000000000004','qb-qa-c',1)) x(id,course_id,ver) join public.cri_courses c on c.course_id=x.course_id and c.id::text like 'fa200000-%';
insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
select v.id,1,'l1',
'{"id":"l1","version":1,"moduleId":"m1","title":{"it":"QA","en":"QA"},"blocks":[{"id":"l1-b","type":"question","ref":"q1"}]}',
'{"schemaVersion":2,"lessonId":"l1","terms":{},"steps":[{"id":"s1","type":"theory","title":{"it":"QA","en":"QA"},"blocks":[{"type":"rich","content":{"it":[{"text":"Synthetic"}],"en":[{"text":"Synthetic"}]}}]},{"id":"s2","type":"final","title":{"it":"QA","en":"QA"},"questions":["q1"]}]}',
'[{"id":"c1","title":{"it":"QA","en":"QA"},"text":{"it":"Synthetic","en":"Synthetic"},"source":"s1"}]',
jsonb_build_array(jsonb_build_object('id','q1','prompt',jsonb_build_object('it',case when v.course_version=2 then 'Domanda revisionata?' else 'Domanda?' end,'en',case when v.course_version=2 then 'Revised question?' else 'Question?' end),'options','[{"it":"A","en":"A"},{"it":"B","en":"B"}]'::jsonb,'correct',case when v.course_version=2 then 1 else 0 end,'concept','c1','moduleId','m1','explanation','{"it":"QA","en":"QA"}'::jsonb)),
'{"s1":{"title":{"it":"QA","en":"QA"},"file":"fixture","pages":"1"}}'
from public.cri_course_versions v where v.id::text like 'fa300000-%';
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values
('fa400000-0000-4000-8000-000000000001','fa100000-0000-4000-8000-000000000001','qb-qa-a',1,'QA edition A'),
('fa400000-0000-4000-8000-000000000002','fa100000-0000-4000-8000-000000000002','qb-qa-b',1,'QA edition B');
insert into public.cri_course_enrollments(edition_id,user_id) values ('fa400000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000004');
set local role service_role;
do $$ declare v record;begin
 for v in select id from public.cri_course_versions where id::text like 'fa300000-%' order by course_version,id loop
  if public.cri_qb_import_version(v.id)<>1 or public.cri_qb_import_version(v.id)<>1 then raise exception 'QB import not idempotent';end if;
 end loop;
end $$;
reset role;
do $$ declare a uuid;b uuid;r1 uuid;r2 uuid;grp uuid;reserved uuid;reserved_rev uuid;obj uuid;begin
 if (select count(*) from cri_question_private.questions where origin_course_uid::text like 'fa200000-%')<>3 then raise exception 'QB local ids incorrectly merged';end if;
 if (select count(*) from cri_question_private.course_question_revisions where version_id::text like 'fa300000-%')<>4 then raise exception 'QB version pins missing';end if;
 if (select count(*) from cri_question_private.lesson_questions where version_id::text like 'fa300000-%')<>8 then raise exception 'QB reference pins missing';end if;
 select question_id,revision_id into a,r1 from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000001';
 select revision_id into r2 from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000002' and question_id=a;
 if r1 is null or r2 is null or r1=r2 then raise exception 'QB historical revision not pinned';end if;
 if (select answer_key->>'correct' from cri_question_private.question_solutions where revision_id=r1)<>'0' or (select answer_key->>'correct' from cri_question_private.question_solutions where revision_id=r2)<>'1' then raise exception 'QB historical solution changed';end if;
 if cri_question_private.text_hash('  QUAL È L’ETÀ?  ')<>cri_question_private.text_hash('qual è l''età!') or cri_question_private.text_hash('1,5')=cri_question_private.text_hash('15') then raise exception 'QB normalization incorrect';end if;
 begin update cri_question_private.question_revisions set content=content where id=r1;raise exception 'QB revision mutable';exception when insufficient_privilege then null;end;
 begin update cri_question_private.question_solutions set answer_key=answer_key where revision_id=r1;raise exception 'QB answer history mutable';exception when insufficient_privilege then null;end;
 begin
  update public.cri_course_units set questions=jsonb_set(questions,'{0,correct}','1') where version_id='fa300000-0000-4000-8000-000000000001';
  perform cri_question_private.import_version('fa300000-0000-4000-8000-000000000001');
  raise exception 'QB drift accepted';
 exception when serialization_failure then null;end;
 select question_id,revision_id into b,r2 from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000003';
 begin
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by) values (b,r2,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000005');
  raise exception 'QB cross-org approval accepted';exception when insufficient_privilege then null;end;
 begin
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by) values (b,r2,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002');
  raise exception 'QB self approval accepted';exception when insufficient_privilege or check_violation then null;end;
 insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by) values (b,r2,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000003');
 insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by)
 select question_id,revision_id,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000003' from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000004';
 select objective_id into obj from cri_question_private.question_revisions where id=r2;
 insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,author_id,purpose) values ('opem','fa200000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','reserved') returning id into reserved;
 insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref)
 select reserved,'opem',1,'legacy-single',content,obj,source_ref from cri_question_private.question_revisions where id=r2 returning id into reserved_rev;
 insert into cri_question_private.question_solutions(revision_id,answer_key) values(reserved_rev,'{"correct":0}');
 begin
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by) values(reserved,reserved_rev,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000003');
  raise exception 'QB reserved sharing accepted';exception when insufficient_privilege then null;end;
 perform set_config('qbqa.shared_question',b::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare rows jsonb;begin
 rows:=public.cri_qb_course_bank('fa200000-0000-4000-8000-000000000001');
 if jsonb_array_length(rows)<>1 or rows->0->>'revision'<>'2' or rows->0->'payload'->>'correct'<>'1' then raise exception 'QB owner cannot read latest';end if;
 begin perform public.cri_qb_course_bank('fa200000-0000-4000-8000-000000000002');raise exception 'QB cross-course teacher leak';exception when insufficient_privilege then null;end;
 begin perform public.cri_qb_import_version('fa300000-0000-4000-8000-000000000001');raise exception 'QB browser import allowed';exception when insufficient_privilege then null;end;
 begin perform * from cri_question_private.question_solutions;raise exception 'QB direct solution access';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_course_bank('fa200000-0000-4000-8000-000000000001');raise exception 'QB same organization unrelated admin leak';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare rows jsonb;begin
 begin perform public.cri_qb_course_bank('fa200000-0000-4000-8000-000000000001');raise exception 'QB learner private bank leak';exception when insufficient_privilege then null;end;
 rows:=public.cri_qb_practice_pool('fa400000-0000-4000-8000-000000000001');
 if jsonb_array_length(rows)<>1 or rows->0->>'id'<>current_setting('qbqa.shared_question') then raise exception 'QB shared pool scope';end if;
 if rows->0 ?| array['correct','answer_key','explanation','payload','authorId','courseUid','source'] then raise exception 'QB shared solution or identity leak';end if;
 if exists(select 1 from public.cri_course_versions where id='fa300000-0000-4000-8000-000000000003') then raise exception 'QB sharing granted access to other course';end if;
 begin perform public.cri_qb_practice_pool('fa400000-0000-4000-8000-000000000002');raise exception 'QB unrelated edition accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}',true);
do $$ begin
 begin perform public.cri_qb_practice_pool('fa400000-0000-4000-8000-000000000001');raise exception 'QB anonymous JWT accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.cri_qb_course_bank('fa200000-0000-4000-8000-000000000001');raise exception 'QB anon private bank allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Exercise real owner/reviewer RPCs with the same rolled-back fixture.
select set_config('qbqa.b_revision',(select revision_id::text from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000003'),true);
set local role authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare q uuid:=current_setting('qbqa.shared_question')::uuid;r uuid:=current_setting('qbqa.b_revision')::uuid;s uuid;begin
 if not public.cri_qb_revoke_share(q,r) then raise exception 'QB revoke failed';end if;
 begin perform public.cri_qb_share_direct(q,r,false);raise exception 'QB share without consent';exception when insufficient_privilege then null;end;
 s:=public.cri_qb_share_direct(q,r,true);
 if s is null or public.cri_qb_share_direct(q,r,true)<>s then raise exception 'QB share replay';end if;
 perform set_config('qbqa.direct_share',s::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_share_direct(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,true);raise exception 'QB other org share allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_share_direct(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,true);raise exception 'QB reviewer share allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare rows jsonb;begin
 begin perform public.cri_qb_share_direct(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,true);raise exception 'QB learner share allowed';exception when insufficient_privilege then null;end;
 rows:=public.cri_qb_practice_pool('fa400000-0000-4000-8000-000000000001');
 if jsonb_array_length(rows)<>1 or rows->0->>'id'<>current_setting('qbqa.shared_question') then raise exception 'QB direct share not in pool';end if;
 if rows->0 ?| array['correct','answer_key','explanation','payload','authorId','courseUid','source'] then raise exception 'QB shared solution or identity leak';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from cri_question_private.question_shares where question_id=current_setting('qbqa.shared_question')::uuid)<>2 then raise exception 'QB old share audit lost';end if;
 if not exists(select 1 from cri_question_private.question_shares where id=current_setting('qbqa.direct_share')::uuid and approved_by=authorized_by) then raise exception 'QB direct authorization missing';end if;
 if not exists(select 1 from cri_question_private.question_share_requests where share_id=current_setting('qbqa.direct_share')::uuid and status='approved' and decided_by=requested_by) then raise exception 'QB direct audit missing';end if;
end $$;

-- Cross-course links are confirmed only by the owner of the source revision.
select set_config('qbqa.a_revision',(select revision_id::text from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000002'),true);
select set_config('qbqa.a_question',(select question_id::text from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000002'),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare a uuid:=current_setting('qbqa.a_revision')::uuid;b uuid:=current_setting('qbqa.b_revision')::uuid;c uuid:='fa200000-0000-4000-8000-000000000001';rows jsonb;begin
 rows:=public.cri_qb_equivalence_candidates(c,a,'Domanda');
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'revisionId'=b::text and not (x->>'own')::boolean and not (x->>'linked')::boolean) then raise exception 'QB cross-course candidate missing';end if;
 if exists(select 1 from jsonb_array_elements(rows) x where x ?| array['correct','answer_key','explanation','payload','source']) then raise exception 'QB equivalence leaked solution';end if;
 if not public.cri_qb_set_equivalence(c,a,b,true) or not public.cri_qb_set_equivalence(c,a,b,true) then raise exception 'QB link failed';end if;
 perform public.cri_qb_share_direct(current_setting('qbqa.a_question')::uuid,a,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_set_equivalence('fa200000-0000-4000-8000-000000000001',current_setting('qbqa.a_revision')::uuid,current_setting('qbqa.b_revision')::uuid,false);raise exception 'QB foreign unlink';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;begin
 a:=public.cri_qb_start_filtered_practice('fa400000-0000-4000-8000-000000000001',gen_random_uuid(),'exam',2,'{}');
 if (a->>'itemCount')::int<>1 or (a->>'shortfall')::int<>1 then raise exception 'QB cross-course dedup failed: %',a;end if;
 perform public.cri_qb_finish_practice((a->>'id')::uuid);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select public.cri_qb_set_equivalence('fa200000-0000-4000-8000-000000000001',current_setting('qbqa.a_revision')::uuid,current_setting('qbqa.b_revision')::uuid,false);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;begin
 a:=public.cri_qb_start_filtered_practice('fa400000-0000-4000-8000-000000000001',gen_random_uuid(),'exam',2,'{}');
 if (a->>'itemCount')::int<>2 then raise exception 'QB unlink did not restore candidates: %',a;end if;
end $$;
reset role;
do $$ begin if (select count(*) from cri_question_private.question_equivalence_events)<>2 then raise exception 'QB equivalence audit/idempotency';end if;end $$;


-- Existing fixture ends with a learner's second active attempt and one completed attempt.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';rows jsonb;begin
 rows:=public.cri_qb_search_course_bank(c,'revisionata',null,50);
 if jsonb_array_length(rows)<>1 or rows->0->>'revisionId'<>current_setting('qbqa.a_revision') then raise exception 'search missed latest question';end if;
 if jsonb_array_length(public.cri_qb_search_course_bank(c,'impossible xyz',null,50))<>0 then raise exception 'search unmatched';end if;
 begin perform public.cri_qb_search_course_bank('fa200000-0000-4000-8000-000000000002','',null,50);raise exception 'foreign search';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare e uuid:='fa400000-0000-4000-8000-000000000001';rows jsonb;begin
 rows:=public.cri_qb_practice_history(e,null,null,1);
 if jsonb_array_length(rows)<>1 or (rows->0->>'itemCount')::int<>1 or (rows->0->>'correctCount')::int<>0 or rows->0 ? 'items' then raise exception 'history projection %',rows;end if;
 if jsonb_array_length(public.cri_qb_practice_history(e,(rows->0->>'finishedAt')::timestamptz,(rows->0->>'id')::uuid,1))<>0 then raise exception 'history pagination';end if;
 begin perform public.cri_qb_practice_history('fa400000-0000-4000-8000-000000000002',null,null,20);raise exception 'foreign history';exception when insufficient_privilege then null;end;
end $$;
reset role;

-- Replace a currently shared revision, not the immutable attempt that used it.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';q uuid:=current_setting('qbqa.a_question')::uuid;old uuid:=current_setting('qbqa.a_revision')::uuid;row jsonb;newrow jsonb;sid uuid;begin
 row:=public.cri_qb_search_course_bank(c,'revisionata',null,50)->0;
 newrow:=public.cri_qb_save_question(c,q,old,jsonb_build_object('prompt',jsonb_build_object('it','Nuovo testo QA','en','New QA text'),'options',row->'payload'->'options','correct',row->'payload'->'correct','explanation',row->'payload'->'explanation'),(row->>'objectiveId')::uuid,null,'Fixture QA',3);
 begin perform public.cri_qb_share_direct(q,(newrow->>'revisionId')::uuid,false);raise exception 'share without rights';exception when insufficient_privilege then null;end;
 sid:=public.cri_qb_share_direct(q,(newrow->>'revisionId')::uuid,true);
 if sid<>public.cri_qb_share_direct(q,(newrow->>'revisionId')::uuid,true) then raise exception 'replacement not idempotent';end if;
 row:=public.cri_qb_search_course_bank(c,'Nuovo testo QA',null,50)->0;
 if row->>'sharedRevisionId'<>newrow->>'revisionId' or row->>'visibility'<>'shared' then raise exception 'replacement visibility';end if;
 perform set_config('qbqa.new_revision',newrow->>'revisionId',true);
end $$;
reset role;
do $$ declare q uuid:=current_setting('qbqa.a_question')::uuid;begin
 if (select count(*) from cri_question_private.question_shares where question_id=q and revoked_at is null)<>1 or not exists(select 1 from cri_question_private.question_shares where question_id=q and revision_id=current_setting('qbqa.a_revision')::uuid and revoked_at is not null) then raise exception 'replacement active/share audit';end if;
 if not exists(select 1 from cri_question_private.quiz_attempt_items where question_id=q and revision_id=current_setting('qbqa.a_revision')::uuid) then raise exception 'historical attempt pin changed';end if;
end $$;

rollback;
select 'QB SEARCH, HISTORY AND SHARE REPLACEMENT PASS' result;
