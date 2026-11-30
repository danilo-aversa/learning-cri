-- Run in DEV; all synthetic fixtures are rolled back.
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
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare r uuid;rows jsonb;begin
 if not public.cri_qb_revoke_share(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid) then raise exception 'QB revoke failed';end if;
 begin perform public.cri_qb_request_share(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,false);raise exception 'QB share without consent';exception when insufficient_privilege then null;end;
 r:=public.cri_qb_request_share(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,true);
 perform set_config('qbqa.share_request',r::text,true);
 rows:=public.cri_qb_course_bank('fa200000-0000-4000-8000-000000000002');
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'pendingRequestId'=r::text and x->>'visibility'='private') then raise exception 'QB owner request missing';end if;
 begin perform public.cri_qb_request_share(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,true);raise exception 'QB duplicate request accepted';exception when unique_violation then null;end;
 begin perform public.cri_qb_review_share(r,'approved','self');raise exception 'QB self approval allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_share_review_queue('fa100000-0000-4000-8000-000000000002');raise exception 'QB other org queue leaked';exception when insufficient_privilege then null;end;
 begin perform public.cri_qb_review_share(current_setting('qbqa.share_request')::uuid,'approved','other org');raise exception 'QB other org decision allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ declare r uuid:=current_setting('qbqa.share_request')::uuid;rows jsonb;begin
 rows:=public.cri_qb_share_review_queue('fa100000-0000-4000-8000-000000000002');
 if jsonb_array_length(rows)<>1 or rows->0->>'id'<>r::text or rows->0->>'canDecide'<>'true' then raise exception 'QB review queue';end if;
 if public.cri_qb_review_share(r,'approved','QA approval')<>r then raise exception 'QB approval receipt missing';end if;
 begin perform public.cri_qb_review_share(r,'rejected','late');raise exception 'QB repeated decision accepted';exception when serialization_failure then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare rows jsonb;begin
 rows:=public.cri_qb_practice_pool('fa400000-0000-4000-8000-000000000001');
 if jsonb_array_length(rows)<>1 or rows->0->>'id'<>current_setting('qbqa.shared_question') then raise exception 'QB approved share not in pool';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from cri_question_private.question_shares where question_id=current_setting('qbqa.shared_question')::uuid)<>2 then raise exception 'QB old share audit lost';end if;
 if (select status from cri_question_private.question_share_requests where id=current_setting('qbqa.share_request')::uuid)<>'approved' then raise exception 'QB approval history missing';end if;
end $$;
-- Shared practice server: overlapping exact text and explicit equivalence
-- produce one transitive cluster, and no secret is returned before finish.
do $$ declare r cri_question_private.question_revisions;q uuid;rid uuid;g uuid;i int;payload jsonb;begin
 select * into r from cri_question_private.question_revisions where id=current_setting('qbqa.b_revision')::uuid;
 insert into cri_question_private.question_groups(course_type,label,created_by) values('opem','QB QA equivalent','fa000000-0000-4000-8000-000000000003') returning id into g;
 update cri_question_private.questions set group_id=g where id=r.question_id;
 for i in 1..2 loop
  insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,author_id,purpose,group_id)
  values('opem','fa200000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','practice',case when i=2 then g else null end) returning id into q;
  payload:=jsonb_set(r.content,'{id}',to_jsonb('qa-variant-'||i));
  if i=2 then payload:=jsonb_set(payload,'{prompt}','{"it":"Formulazione equivalente","en":"Equivalent wording"}');end if;
  insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref)
  values(q,'opem',1,'legacy-single',payload,r.objective_id,r.source_ref) returning id into rid;
  insert into cri_question_private.question_solutions(revision_id,answer_key) values(rid,'{"correct":0,"explanation":{"it":"QA","en":"QA"}}');
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by) values(q,rid,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000003');
 end loop;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;aid uuid;correct_index int;begin
 begin perform public.cri_qb_start_practice('fa400000-0000-4000-8000-000000000002','fa500000-0000-4000-8000-000000000001','training',10);raise exception 'QB unauthorized edition attempt';exception when insufficient_privilege then null;end;
 a:=public.cri_qb_start_practice('fa400000-0000-4000-8000-000000000001','fa500000-0000-4000-8000-000000000001','training',10);
 aid:=(a->>'id')::uuid;
 if public.cri_qb_latest_practice('fa400000-0000-4000-8000-000000000001') is distinct from a then raise exception 'QB active resume mismatch';end if;
 if a->>'itemCount'<>'1' or a->>'shortfall'<>'9' or a->>'status'<>'active' or jsonb_array_length(a->'items')<>1 then raise exception 'QB dedup server selection: %',a;end if;
 if a ? 'correctCount' or a->'items'->0 ?| array['correct','correctIndex','isCorrect','explanation','answer_key'] then raise exception 'QB answer leaked before finish';end if;
 if public.cri_qb_start_practice('fa400000-0000-4000-8000-000000000001','fa500000-0000-4000-8000-000000000001','training',10) is distinct from a then raise exception 'QB start retry not idempotent';end if;
 begin perform public.cri_qb_start_practice('fa400000-0000-4000-8000-000000000001','fa500000-0000-4000-8000-000000000001','exam',10);raise exception 'QB mismatched retry accepted';exception when serialization_failure then null;end;
 begin perform public.cri_qb_start_practice('fa400000-0000-4000-8000-000000000001','fa500000-0000-4000-8000-000000000002','training',10);raise exception 'QB parallel attempt accepted';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.cri_qb_answer_practice(aid,1,7);raise exception 'QB invalid choice accepted';exception when invalid_parameter_value then null;end;
 select ord-1 into strict correct_index from jsonb_array_elements(a->'items'->0->'options') with ordinality x(value,ord) where value->>'it'='A';
 if not public.cri_qb_answer_practice(aid,1,correct_index) then raise exception 'QB answer not recorded';end if;
 a:=public.cri_qb_attempt(aid);
 if (a->'items'->0->>'selectedIndex')::int<>correct_index or a->'items'->0 ? 'isCorrect' then raise exception 'QB answer state or early grading';end if;
 perform set_config('qbqa.attempt',aid::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_attempt(current_setting('qbqa.attempt')::uuid);raise exception 'QB other user attempt leak';exception when insufficient_privilege then null;end;
 begin perform public.cri_qb_finish_practice(current_setting('qbqa.attempt')::uuid);raise exception 'QB other user finish';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Revocation only affects future attempts, not the pinned revision in progress.
update cri_question_private.question_shares set revoked_at=now() where question_id in (select id from cri_question_private.questions where origin_course_uid='fa200000-0000-4000-8000-000000000002') and revoked_at is null;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;aid uuid:=current_setting('qbqa.attempt')::uuid;begin
 a:=public.cri_qb_finish_practice(aid);
 if a->>'status'<>'finished' or a->>'correctCount'<>'1' or a->'items'->0->>'isCorrect'<>'true' then raise exception 'QB server grading failed: %',a;end if;
 if public.cri_qb_latest_practice('fa400000-0000-4000-8000-000000000001') is distinct from a then raise exception 'QB finished resume mismatch';end if;
 if public.cri_qb_finish_practice(aid) is distinct from a then raise exception 'QB finish retry mismatch';end if;
 begin perform public.cri_qb_answer_practice(aid,1,0);raise exception 'QB finished answer changed';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.cri_qb_start_practice('fa400000-0000-4000-8000-000000000001','fa500000-0000-4000-8000-000000000002','exam',10);raise exception 'QB revoked items selected';exception when invalid_parameter_value then null;end;
end $$;
reset role;
-- Central authoring: explicit metadata, compare-and-swap and private group audit.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';a jsonb;b jsonb;m jsonb;q uuid;r uuid;obj uuid;g uuid;p jsonb:='{"prompt":{"it":"Nuova domanda?","en":"New question?"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"explanation":{"it":"Spiegazione","en":"Explanation"}}';begin
 m:=public.cri_qb_authoring_metadata(c);
 if jsonb_array_length(m->'objectives')<>1 then raise exception 'QB missing authoring metadata';end if;
 a:=public.cri_qb_save_question(c,null,null,p,null,'{"it":"Nuovo obiettivo","en":"New objective"}','QA source',3);
 q:=(a->>'id')::uuid;r:=(a->>'revisionId')::uuid;
 if a->>'revision'<>'1' then raise exception 'QB creation revision';end if;
 perform set_config('qbqa.authored',q::text,true);
 perform set_config('qbqa.authored_revision',r::text,true);
 if not exists(select 1 from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text and x->>'visibility'='private' and x->>'difficulty'='3' and x->'source'->>'reference'='QA source') then raise exception 'QB created private item missing';end if;
 select (x->>'objectiveId')::uuid into obj from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text;
 begin perform public.cri_qb_save_question(c,q,gen_random_uuid(),p,obj,null,null,3);raise exception 'QB stale save accepted';exception when serialization_failure then null;end;
 begin perform public.cri_qb_save_question(c,q,r,jsonb_set(p,'{correct}','9'),obj,null,null,3);raise exception 'QB invalid answer accepted';exception when invalid_parameter_value then null;end;
 begin perform public.cri_qb_save_question(c,q,r,jsonb_set(p,'{options,1}','{"it":"a!","en":"A"}'),obj,null,null,3);raise exception 'QB duplicate option accepted';exception when invalid_parameter_value then null;end;
 begin perform public.cri_qb_save_question(c,q,r,p||'{"purpose":"reserved"}',obj,null,null,3);raise exception 'QB unknown field accepted';exception when invalid_parameter_value then null;end;
 b:=public.cri_qb_save_question(c,q,r,jsonb_set(p,'{correct}','1'),obj,null,null,4);
 if b->>'id'<>q::text or b->>'revision'<>'2' or b->>'revisionId'=r::text then raise exception 'QB edit did not append';end if;
 g:=public.cri_qb_set_group(c,q,null,null,'QA equivalent concept');
 if g is null then raise exception 'QB group creation';end if;
 begin perform public.cri_qb_set_group(c,q,null,null,null);raise exception 'QB stale group overwrite';exception when serialization_failure then null;end;
 if public.cri_qb_set_group(c,q,g,null,null) is not null then raise exception 'QB group clear';end if;
 if public.cri_qb_set_group(c,q,null,g,null)<>g then raise exception 'QB group reassignment';end if;
 a:=public.cri_qb_duplicate_candidates(c,'{"it":" NUOVA DOMANDA! ","en":"Another wording"}',null);
 if jsonb_array_length(a)<>1 or a->0->>'id'<>q::text or a->0->>'matchIt'<>'true' then raise exception 'QB exact candidate';end if;
 if jsonb_array_length(public.cri_qb_duplicate_candidates(c,p->'prompt',q))<>0 then raise exception 'QB candidate self-exclusion';end if;
 begin perform public.cri_qb_save_question('fa200000-0000-4000-8000-000000000002',null,null,p,null,'{"it":"O","en":"O"}','S',1);raise exception 'QB other course write';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if jsonb_array_length(public.cri_qb_duplicate_candidates('fa200000-0000-4000-8000-000000000002','{"it":"Nuova domanda?","en":"New question?"}',null))<>0 then raise exception 'QB private duplicate discovery leak';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_authoring_metadata('fa200000-0000-4000-8000-000000000001');raise exception 'QB learner metadata leak';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ declare q uuid:=current_setting('qbqa.authored')::uuid;r uuid:=current_setting('qbqa.authored_revision')::uuid;begin
 if (select count(*) from cri_question_private.question_revisions where question_id=q)<>2 then raise exception 'QB append count';end if;
 if (select answer_key->>'correct' from cri_question_private.question_solutions where revision_id=r)<>'0' then raise exception 'QB original key rewritten';end if;
 if (select count(*) from cri_question_private.question_group_events where question_id=q)<>3 then raise exception 'QB missing group audit';end if;
 if exists(select 1 from cri_question_private.question_shares where question_id=q) then raise exception 'QB auto sharing';end if;
end $$;
-- Explicit adoption of an approved external revision into the teacher's own
-- working course. The local alias binds source revision, module and concept.
select set_config('qbqa.authored_latest',(select id::text from cri_question_private.question_revisions where question_id=current_setting('qbqa.authored')::uuid order by revision desc limit 1),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare d public.cri_course_drafts;rows jsonb;begin
 select * into d from public.cri_teacher_create_draft(auth.uid(),'fa100000-0000-4000-8000-000000000002','qb-qa-b','fa300000-0000-4000-8000-000000000003','{"schemaVersion":1,"id":"qb-qa-b","version":1,"title":{"it":"QA","en":"QA"},"description":{"it":"QA","en":"QA"},"modules":[{"id":"m1","title":{"it":"QA","en":"QA"}}],"concepts":[],"questions":[],"lessons":[],"sources":{}}');
 if d.id is null then raise exception 'QB destination draft unavailable';end if;
 rows:=public.cri_qb_adoption_catalog('fa200000-0000-4000-8000-000000000002','Nuova domanda');
 if jsonb_array_length(rows)<>0 then raise exception 'QB unshared catalog leak';end if;
 begin perform public.cri_qb_adopt_revision('fa200000-0000-4000-8000-000000000002',current_setting('qbqa.authored')::uuid,current_setting('qbqa.authored_latest')::uuid,'c1','m1');raise exception 'QB unauthorized adoption';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select set_config('qbqa.adopt_share_request',public.cri_qb_request_share(current_setting('qbqa.authored')::uuid,current_setting('qbqa.authored_latest')::uuid,true)::text,true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
select public.cri_qb_review_share(current_setting('qbqa.adopt_share_request')::uuid,'approved','QA adoption');
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;b jsonb;c uuid:='fa200000-0000-4000-8000-000000000002';qid uuid:=current_setting('qbqa.authored')::uuid;rid uuid:=current_setting('qbqa.authored_latest')::uuid;begin
 a:=public.cri_qb_adoption_catalog(c,'Nuova domanda');
 if jsonb_array_length(a)<>1 or a->0->>'id'<>qid::text or a->0->>'own'<>'false' or a->0 ? 'correct' or a->0->'source' ? 'concept' then raise exception 'QB shared discovery scope';end if;
 begin perform public.cri_qb_adopt_revision(c,qid,rid,'c1','missing');raise exception 'QB invalid destination module';exception when invalid_parameter_value then null;end;
 a:=public.cri_qb_adopt_revision(c,qid,rid,'c1','m1');b:=public.cri_qb_adopt_revision(c,qid,rid,'c1','m1');
 if a is distinct from b or a->>'revisionId'<>rid::text or a->'payload'->>'correct'<>'1' or a->'payload'->>'concept'<>'c1' then raise exception 'QB immutable adoption receipt';end if;
 perform set_config('qbqa.adoption_payload',(a->'payload')::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select public.cri_qb_revoke_share(current_setting('qbqa.authored')::uuid,current_setting('qbqa.authored_latest')::uuid);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if jsonb_array_length(public.cri_qb_adoption_catalog('fa200000-0000-4000-8000-000000000002','Nuova domanda'))<>0 then raise exception 'QB revoked item still discoverable';end if;
 begin perform public.cri_qb_adopt_revision('fa200000-0000-4000-8000-000000000002',current_setting('qbqa.authored')::uuid,current_setting('qbqa.authored_latest')::uuid,'c1','m1');raise exception 'QB revoked adoption issued anew';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Previously authorized adoption pins exact source revision even after revocation.
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count,status)
select 'fa300000-0000-4000-8000-000000000005',organization_id,course_id,2,title,description,modules,unit_count,status from public.cri_course_versions where id='fa300000-0000-4000-8000-000000000003';
insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
select 'fa300000-0000-4000-8000-000000000005',position,lesson_id,
jsonb_set(lesson,'{blocks,0,ref}',current_setting('qbqa.adoption_payload')::jsonb->'id'),
jsonb_set(reader,'{steps,1,questions,0}',current_setting('qbqa.adoption_payload')::jsonb->'id'),
concepts,jsonb_build_array(current_setting('qbqa.adoption_payload')::jsonb),sources
from public.cri_course_units where version_id='fa300000-0000-4000-8000-000000000003';
do $$ begin
 begin
  update public.cri_course_units set questions=jsonb_set(questions,'{0,correct}','0') where version_id='fa300000-0000-4000-8000-000000000005';
  perform cri_question_private.import_version('fa300000-0000-4000-8000-000000000005');
  raise exception 'QB modified adopted content accepted';
 exception when invalid_parameter_value then null;end;
end $$;
set local role service_role;
do $$ begin
 if public.cri_qb_import_version('fa300000-0000-4000-8000-000000000005')<>1 then raise exception 'QB adoption release import';end if;
 if not exists(select 1 from cri_question_private.course_question_revisions where version_id='fa300000-0000-4000-8000-000000000005' and question_id=current_setting('qbqa.authored')::uuid and revision_id=current_setting('qbqa.authored_latest')::uuid and legacy_id=current_setting('qbqa.adoption_payload')::jsonb->>'id') then raise exception 'QB adoption pinned wrong revision';end if;
end $$;
reset role;
-- A collaborator with admin role cannot review their own authored revision.
insert into public.cri_course_collaborators(course_uid,user_id) values ('fa200000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000005');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';q uuid:=current_setting('qbqa.authored')::uuid;row jsonb;out jsonb;begin
 select x into strict row from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text;
 out:=public.cri_qb_save_question(c,q,(row->>'revisionId')::uuid,(row->'payload')-'id'-'concept'-'moduleId',(row->>'objectiveId')::uuid,null,null,3);
 perform set_config('qbqa.collaborator_revision',out->>'revisionId',true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select set_config('qbqa.collaborator_request',public.cri_qb_request_share(current_setting('qbqa.authored')::uuid,current_setting('qbqa.collaborator_revision')::uuid,true)::text,true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ declare r uuid:=current_setting('qbqa.collaborator_request')::uuid;rows jsonb;begin
 rows:=public.cri_qb_share_review_queue('fa100000-0000-4000-8000-000000000001');
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'id'=r::text and x->>'canDecide'='false') then raise exception 'QB revision author allowed in review UI';end if;
 begin perform public.cri_qb_review_share(r,'approved','self revision');raise exception 'QB collaborator self-approval accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- QB-10: adopt into Homework using authoritative edition/document scope.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
select set_config('qbqa.hw_share',public.cri_qb_request_share(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,true)::text,true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
select public.cri_qb_review_share(current_setting('qbqa.hw_share')::uuid,'approved','QA homework');
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare ed uuid:='fa400000-0000-4000-8000-000000000001';a jsonb;b jsonb;c jsonb;doc jsonb;d uuid;rows jsonb;q uuid:=current_setting('qbqa.shared_question')::uuid;r uuid:=current_setting('qbqa.b_revision')::uuid;begin
 rows:=public.cri_qb_homework_catalog(ed,null,'qa-hw-doc','Domanda',null);
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'id'=q::text and x->>'own'='false') or rows::text like '%"correct"%' then raise exception 'QB Homework discovery scope';end if;
 begin perform public.cri_qb_homework_catalog('fa400000-0000-4000-8000-000000000002',null,'qa-hw-doc','',null);raise exception 'QB foreign edition catalog';exception when insufficient_privilege then null;end;
 a:=public.cri_qb_adopt_homework(ed,null,'qa-hw-doc',q,r,'it');
 b:=public.cri_qb_adopt_homework(ed,null,'qa-hw-doc',q,r,'it');
 if a is distinct from b or a->>'revisionId'<>r::text or a->'block'->>'type'<>'single' then raise exception 'QB homework adoption not exact/idempotent';end if;
 c:=public.cri_qb_adopt_homework(ed,null,'qa-hw-doc',q,r,'en');
 doc:=jsonb_build_object('schema',1,'id','qa-hw-doc','courseId','qb-qa-a','title','QB homework','instructions','','modules',jsonb_build_array('m1'),'minutes',10,'scored',true,'steps',jsonb_build_array(jsonb_build_object('id','s1','title','QA section','blocks',jsonb_build_array(a->'block'))));
 begin perform public.cri_homework_document_create(ed,jsonb_set(doc,'{steps,0,blocks,0,prompt}','"Tampered"'));raise exception 'QB tampered prompt';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_document_create(ed,jsonb_set(doc,'{id}','"other-doc"'));raise exception 'QB adoption copied to another document';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_document_create(ed,jsonb_set(doc,'{steps,0,blocks}',jsonb_build_array(a->'block',c->'block')));raise exception 'QB duplicate bilingual adoption';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_document_create(ed,jsonb_set(doc,'{steps,0,blocks,0,correct}',jsonb_build_array(a->'block'->'options'->1->>'id')));raise exception 'QB tampered key';exception when invalid_parameter_value then null;end;
 d:=(public.cri_homework_document_create(ed,doc)->>'id')::uuid;
 if public.cri_qb_adopt_homework(null,d,'qa-hw-doc',q,r,'it') is distinct from a then raise exception 'QB existing document receipt mismatch';end if;
 perform set_config('qbqa.hw_doc',d::text,true);
 perform set_config('qbqa.hw_payload',doc::text,true);
 perform set_config('qbqa.hw_adoption',a->>'adoptionId',true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
select public.cri_qb_revoke_share(current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare d uuid:=current_setting('qbqa.hw_doc')::uuid;doc jsonb:=current_setting('qbqa.hw_payload')::jsonb;begin
 begin perform public.cri_qb_adopt_homework(null,d,'qa-hw-doc',current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,'it');raise exception 'QB revoked new adoption';exception when insufficient_privilege then null;end;
 perform public.cri_homework_document_save(d,1,jsonb_set(doc,'{steps,0,blocks,0,points}','2'));
 perform public.cri_homework_document_request_review(d,2);
end $$;
reset role;
-- Homework reviewers are distinct from the owner. Use a real reviewer membership.
update public.cri_memberships set role='reviewer' where organization_id='fa100000-0000-4000-8000-000000000001' and user_id='fa000000-0000-4000-8000-000000000005';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
select set_config('qbqa.hw_version',public.cri_homework_document_decide(current_setting('qbqa.hw_doc')::uuid,3,true,'QA approval')->>'versionId',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select public.cri_homework_assignment_create('fa400000-0000-4000-8000-000000000001',current_setting('qbqa.hw_version')::uuid,null,null,now()-interval '1 minute',now()+interval '1 day',false,null,gen_random_uuid());
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare x jsonb;rid uuid;begin
 begin perform public.cri_qb_homework_catalog('fa400000-0000-4000-8000-000000000001',null,'qa-hw-doc','',null);raise exception 'QB learner catalog';exception when insufficient_privilege then null;end;
 begin perform public.cri_qb_adopt_homework('fa400000-0000-4000-8000-000000000001',null,'qa-hw-doc',current_setting('qbqa.shared_question')::uuid,current_setting('qbqa.b_revision')::uuid,'it');raise exception 'QB learner adoption';exception when insufficient_privilege then null;end;
 x:=public.cri_homework_learner_list(null,null,null,'fa400000-0000-4000-8000-000000000001');rid:=(x->0->>'id')::uuid;
 x:=public.cri_homework_learner_get(rid);
 if x->'document'->'steps'->0->'blocks'->0 ? 'correct' or x::text like '%"sourceRevisionId"%' then raise exception 'QB Homework answer or internal pin leaked';end if;
 if x->'document'->'steps'->0->'blocks'->0->>'prompt' is distinct from current_setting('qbqa.hw_payload')::jsonb->'steps'->0->'blocks'->0->>'prompt' then raise exception 'QB Homework learner prompt mismatch';end if;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from cri_question_private.homework_version_pins p join cri_question_private.homework_adoptions a on a.id=p.adoption_id where p.version_id=current_setting('qbqa.hw_version')::uuid and a.id=current_setting('qbqa.hw_adoption')::uuid and a.source_revision_id=current_setting('qbqa.b_revision')::uuid) then raise exception 'QB Homework historical pin missing';end if;
end $$;
-- Classroom reads the lesson's published version, not the current/global bank.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;b jsonb;begin
 a:=public.cri_qb_classroom_manifest('fa300000-0000-4000-8000-000000000001','l1');
 b:=public.cri_qb_classroom_manifest('fa300000-0000-4000-8000-000000000002','l1');
 if a->>'status'<>'pinned' or jsonb_array_length(a->'items')<>2 or jsonb_array_length(b->'items')<>2 or a->'items'->0->>'revisionId'=b->'items'->0->>'revisionId' or a->'items'->0->>'questionId'<>b->'items'->0->>'questionId' then raise exception 'QB Classroom historical pin';end if;
 if a::text like '%"correct"%' or a::text like '%"prompt"%' then raise exception 'QB Classroom manifest contains content';end if;
 begin perform public.cri_qb_classroom_manifest('fa300000-0000-4000-8000-000000000003','l1');raise exception 'QB Classroom cross-course';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;begin
 a:=public.cri_qb_classroom_manifest('fa300000-0000-4000-8000-000000000005','l1');
 if a->>'status'<>'pinned' or not exists(select 1 from jsonb_array_elements(a->'items') i where i->>'revisionId'=current_setting('qbqa.authored_latest') and i->>'legacyId'=current_setting('qbqa.adoption_payload')::jsonb->>'id') then raise exception 'QB Classroom adopted revision not pinned';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_classroom_manifest('fa300000-0000-4000-8000-000000000001','l1');raise exception 'QB Classroom learner manifest';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 begin
  update public.cri_course_units set questions=jsonb_set(questions,'{0,correct}','1') where version_id='fa300000-0000-4000-8000-000000000001';
  perform set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
  perform public.cri_qb_classroom_manifest('fa300000-0000-4000-8000-000000000001','l1');
  raise exception 'QB Classroom tampered source accepted';
 exception when serialization_failure then null;end;
end $$;
-- QB-11: advanced selection using approved metadata only. Bridge duplicates
-- through excluded candidates, and recover from authoritative missed items.
do $$ declare r cri_question_private.question_revisions;q uuid;rid uuid;g uuid;t uuid;other_obj uuid;obj uuid;i int;payload jsonb;begin
 select * into r from cri_question_private.question_revisions where id=current_setting('qbqa.b_revision')::uuid;
 obj:=r.objective_id;
 insert into cri_question_private.question_objectives(course_type,origin_course_uid,legacy_key,title) values('opem','fa200000-0000-4000-8000-000000000002','qa-filter-other','{"it":"Obiettivo distinto","en":"Distinct objective"}') returning id into other_obj;
 insert into cri_question_private.question_topics(course_type,code,title) values('opem','qa-topic','{"it":"Argomento QA","en":"QA topic"}') returning id into t;
 insert into cri_question_private.question_groups(course_type,label,created_by) values('opem','QA filtered bridge','fa000000-0000-4000-8000-000000000002') returning id into g;
 for i in 1..5 loop
  insert into cri_question_private.questions(course_type,origin_course_uid,custodian_id,author_id,purpose,group_id)
  values('opem','fa200000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000002','practice',case when i in (2,3) then g else null end) returning id into q;
  payload:=jsonb_set(jsonb_set(r.content,'{id}',to_jsonb('qa-filter-'||i)),'{prompt}',jsonb_build_object('it','QA filtro '||case when i=2 then 1 else i end,'en','QA filter '||case when i=2 then 1 else i end));
  insert into cri_question_private.question_revisions(question_id,course_type,revision,format,content,objective_id,source_ref,difficulty)
  values(q,'opem',1,'legacy-single',payload,case when i=5 then other_obj else obj end,r.source_ref,case when i=2 then 1 when i=4 then null else 3 end) returning id into rid;
  insert into cri_question_private.question_solutions(revision_id,answer_key) values(rid,'{"correct":0,"explanation":{"it":"QA","en":"QA"}}');
  if i in (1,3,5) then insert into cri_question_private.question_topic_links(revision_id,topic_id,course_type) values(rid,t,'opem');end if;
  insert into cri_question_private.question_shares(question_id,revision_id,authorized_by,approved_by) values(q,rid,'fa000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000003');
 end loop;
 perform set_config('qbqa.filter_objective',obj::text,true);
 perform set_config('qbqa.filter_other',other_obj::text,true);
 perform set_config('qbqa.filter_topic',t::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare ed uuid:='fa400000-0000-4000-8000-000000000001';a jsonb;b jsonb;c jsonb;f jsonb;aid uuid;req uuid:=gen_random_uuid();obj uuid:=current_setting('qbqa.filter_objective')::uuid;t uuid:=current_setting('qbqa.filter_topic')::uuid;begin
 f:=public.cri_qb_practice_facets(ed);
 if (f->>'total')::int<>5 or jsonb_array_length(f->'objectives')<>2 or jsonb_array_length(f->'topics')<>1 or (f->'topics'->0->>'count')::int<>3 or not (f->'difficulty' @> '[{"level":null,"count":1}]') or f::text like '%"correct"%' then raise exception 'QB filter facets invalid: %',f;end if;
 begin perform public.cri_qb_practice_facets('fa400000-0000-4000-8000-000000000002');raise exception 'QB unauthorized facets';exception when insufficient_privilege then null;end;
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,'{"minDifficulty":4,"maxDifficulty":2}');raise exception 'QB invalid bounds';exception when invalid_parameter_value then null;end;
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,'{"includeUnclassified":"true"}');raise exception 'QB invalid boolean';exception when invalid_parameter_value then null;end;
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,jsonb_build_object('objectives',jsonb_build_array(gen_random_uuid())));raise exception 'QB unauthorized objective';exception when invalid_parameter_value then null;end;
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,'{"minDifficulty":5,"maxDifficulty":5,"includeUnclassified":false}');raise exception 'QB empty filter fallback';exception when invalid_parameter_value then null;end;
 f:=jsonb_build_object('minDifficulty',3,'maxDifficulty',3,'includeUnclassified',false,'objectives',jsonb_build_array(obj,obj),'topics',jsonb_build_array(t));
 a:=public.cri_qb_start_filtered_practice(ed,req,'training',10,f);
 if a->>'itemCount'<>'1' or a->>'shortfall'<>'9' or a->'filters'->'objectives'<>jsonb_build_array(obj) or a->'items'->0->'prompt'->>'it' not in ('QA filtro 1','QA filtro 3') then raise exception 'QB filtered bridge or scope failed: %',a;end if;
 if a is distinct from public.cri_qb_start_filtered_practice(ed,req,'training',10,jsonb_set(f,'{objectives}',jsonb_build_array(obj))) then raise exception 'QB canonical retry mismatch';end if;
 begin perform public.cri_qb_start_practice(ed,req,'training',10);raise exception 'QB different filter retry';exception when serialization_failure then null;end;
 aid:=(a->>'id')::uuid;
 -- Leave the selected item unanswered: the server records it as missed.
 a:=public.cri_qb_finish_practice(aid);
 if a->>'correctCount'<>'0' then raise exception 'QB missed evidence absent';end if;
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'exam',10,jsonb_build_object('recoveryFrom',aid));raise exception 'QB recovery allowed in exam';exception when invalid_parameter_value then null;end;
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,jsonb_build_object('recoveryFrom',current_setting('qbqa.attempt')::uuid));raise exception 'QB perfect attempt recovery';exception when invalid_parameter_value then null;end;
 b:=public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,jsonb_build_object('recoveryFrom',aid));
 if b->>'itemCount'<>'2' or exists(select 1 from jsonb_array_elements(b->'items') x where x->'prompt'->>'it'='QA filtro 5') or b->'filters'->>'recoveryFrom'<>aid::text then raise exception 'QB recovery selected unrelated objective or duplicate: %',b;end if;
 perform public.cri_qb_finish_practice((b->>'id')::uuid);
 c:=public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,'{"minDifficulty":3,"maxDifficulty":3,"includeUnclassified":true}');
 if c->>'itemCount'<>'3' then raise exception 'QB unclassified inclusion or full graph failed: %',c;end if;
 perform public.cri_qb_finish_practice((c->>'id')::uuid);
 perform set_config('qbqa.filtered_attempt',aid::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin perform public.cri_qb_start_filtered_practice('fa400000-0000-4000-8000-000000000001',gen_random_uuid(),'training',10,jsonb_build_object('recoveryFrom',current_setting('qbqa.filtered_attempt')::uuid));raise exception 'QB recovery other learner';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- QB-12: authors classify new immutable revisions; private topic names stay
-- private until the exact revision has independent sharing approval.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';a jsonb;b jsonb;row jsonb;tag uuid;q uuid;r uuid;obj uuid;payload jsonb:='{"prompt":{"it":"QA classificazione","en":"QA classification"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"explanation":{"it":"QA","en":"QA"}}';begin
 a:=public.cri_qb_save_classified_question(c,null,null,payload,null,'{"it":"QA obiettivo tag","en":"QA tag objective"}','QA',2,array[]::uuid[],'[{"it":"Tag privato QA","en":"Private QA tag"},{"it":"TAG PRIVATO QA!","en":"PRIVATE QA TAG!"}]');
 q:=(a->>'id')::uuid;r:=(a->>'revisionId')::uuid;
 select x into strict row from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text;
 if jsonb_array_length(row->'topics')<>1 then raise exception 'QB exact own topic duplicate: %',row;end if;
 tag:=(row->'topics'->0->>'id')::uuid;obj:=(row->>'objectiveId')::uuid;
 if not exists(select 1 from jsonb_array_elements(public.cri_qb_authoring_metadata(c)->'topics') x where x->>'id'=tag::text) then raise exception 'QB own topic missing';end if;
 b:=public.cri_qb_save_question(c,q,r,payload,obj,null,null,3);
 select x into strict row from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text;
 if row->'topics'->0->>'id'<>tag::text or b->>'revision'<>'2' then raise exception 'QB legacy update lost tags';end if;
 begin perform public.cri_qb_save_classified_question(c,q,r,payload,obj,null,null,3,array[tag],'[]');raise exception 'QB stale topic revision';exception when serialization_failure then null;end;
 perform set_config('qbqa.tag_id',tag::text,true);
 perform set_config('qbqa.tag_question',q::text,true);
 perform set_config('qbqa.tag_first_revision',r::text,true);
 perform set_config('qbqa.tag_revision',b->>'revisionId',true);
 perform set_config('qbqa.tag_objective',obj::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000002';tag uuid:=current_setting('qbqa.tag_id')::uuid;p jsonb:='{"prompt":{"it":"QA B","en":"QA B"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0,"explanation":{"it":"QA","en":"QA"}}';begin
 if exists(select 1 from jsonb_array_elements(public.cri_qb_authoring_metadata(c)->'topics') x where x->>'id'=tag::text) then raise exception 'QB private topic leaked';end if;
 begin perform public.cri_qb_save_classified_question(c,null,null,p,null,'{"it":"QA","en":"QA"}','QA',2,array[tag],'[]');raise exception 'QB foreign private tag accepted';exception when invalid_parameter_value then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select set_config('qbqa.tag_request',public.cri_qb_request_share(current_setting('qbqa.tag_question')::uuid,current_setting('qbqa.tag_revision')::uuid,true)::text,true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ declare row jsonb;begin
 select x into strict row from jsonb_array_elements(public.cri_qb_share_review_queue('fa100000-0000-4000-8000-000000000001')) x where x->>'id'=current_setting('qbqa.tag_request');
 if row->'topics'->0->>'id'<>current_setting('qbqa.tag_id') then raise exception 'QB reviewer cannot inspect exact tags';end if;
 perform public.cri_qb_review_share(current_setting('qbqa.tag_request')::uuid,'approved','QA tag review');
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare f jsonb;a jsonb;tag uuid:=current_setting('qbqa.tag_id')::uuid;ed uuid:='fa400000-0000-4000-8000-000000000001';begin
 f:=public.cri_qb_practice_facets(ed);
 if not exists(select 1 from jsonb_array_elements(f->'topics') x where x->>'id'=tag::text) then raise exception 'QB approved tag not discoverable';end if;
 a:=public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,jsonb_build_object('topics',jsonb_build_array(tag)));
 if a->>'itemCount'<>'1' or a->'items'->0->>'revisionId'<>current_setting('qbqa.tag_revision') then raise exception 'QB tag filtered wrong revision';end if;
 perform public.cri_qb_finish_practice((a->>'id')::uuid);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000002';tag uuid:=current_setting('qbqa.tag_id')::uuid;begin
 if not exists(select 1 from jsonb_array_elements(public.cri_qb_authoring_metadata(c)->'topics') x where x->>'id'=tag::text) then raise exception 'QB approved topic not reusable';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';q uuid:=current_setting('qbqa.tag_question')::uuid;row jsonb;a jsonb;begin
 select x into strict row from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text;
 a:=public.cri_qb_save_classified_question(c,q,(row->>'revisionId')::uuid,(row->'payload')-'id'-'concept'-'moduleId',(row->>'objectiveId')::uuid,null,null,3,array[]::uuid[],'[]');
 select x into strict row from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=q::text;
 if jsonb_array_length(row->'topics')<>0 or row->>'sharedRevisionId'<>current_setting('qbqa.tag_revision') then raise exception 'QB historical shared tags altered';end if;
end $$;
reset role;
do $$ declare r uuid:=current_setting('qbqa.tag_revision')::uuid;tag uuid:=current_setting('qbqa.tag_id')::uuid;begin
 if not exists(select 1 from cri_question_private.question_topic_links where revision_id=r and topic_id=tag) then raise exception 'QB historical tag link lost';end if;
 begin delete from cri_question_private.question_topic_links where revision_id=r;raise exception 'QB tag history mutable';exception when insufficient_privilege then null;end;
 begin insert into cri_question_private.question_topic_links(revision_id,topic_id,course_type) values(r,current_setting('qbqa.filter_topic')::uuid,'opem');raise exception 'QB post-review tag mutation accepted';exception when insufficient_privilege then null;end;
end $$;
-- QB-13: each advanced format has strict answer separation, explicit shuffled
-- presentation mapping, independent approval and exact server grading.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare c uuid:='fa200000-0000-4000-8000-000000000001';a jsonb;payload jsonb;kind text;keys jsonb:='{}';obj uuid;row jsonb;opts jsonb:='[{"it":"A","en":"A"},{"it":"B","en":"B"},{"it":"C","en":"C"}]';base jsonb:='{"explanation":{"it":"QA","en":"QA"}}';begin
 foreach kind in array array['multiple','boolean','matching','ordering','completion'] loop
  payload:=base||jsonb_build_object('type',kind,'prompt',jsonb_build_object('it','QA tipo '||kind,'en','QA type '||kind));
  payload:=payload||case kind when 'multiple' then jsonb_build_object('options',opts,'correct','[0,2]'::jsonb) when 'boolean' then '{"options":[{"it":"Vero","en":"True"},{"it":"Falso","en":"False"}],"correct":1}'::jsonb when 'matching' then jsonb_build_object('options',opts,'left','[{"it":"Uno","en":"One"},{"it":"Due","en":"Two"},{"it":"Tre","en":"Three"}]'::jsonb,'correct','[2,0,1]'::jsonb) when 'ordering' then jsonb_build_object('options',opts,'correct','[1,2,0]'::jsonb) else '{"accepted":{"it":["Croce Rossa","CRI"],"en":["Red Cross"]}}'::jsonb end;
  begin perform public.cri_qb_save_classified_question(c,null,null,payload||'{"answer_key":"hidden"}',null,'{"it":"QA","en":"QA"}','QA',2,array[]::uuid[],'[]');raise exception 'QB extra key accepted %',kind;exception when invalid_parameter_value then null;end;
  if kind='matching' then
   begin perform public.cri_qb_save_classified_question(c,null,null,jsonb_set(payload,'{left,0,answer}','0'),null,'{"it":"QA","en":"QA"}','QA',2,array[]::uuid[],'[]');raise exception 'QB nested answer accepted';exception when invalid_parameter_value then null;end;
  elsif kind='multiple' then
   begin perform public.cri_qb_save_classified_question(c,null,null,jsonb_set(payload,'{correct}','[0,0]'),null,'{"it":"QA","en":"QA"}','QA',2,array[]::uuid[],'[]');raise exception 'QB duplicate correct index';exception when invalid_parameter_value then null;end;
  end if;
  a:=public.cri_qb_save_classified_question(c,null,null,payload,null,'{"it":"QA typed objective","en":"QA typed objective"}','QA',2,array[]::uuid[],'[]');
  select x into strict row from jsonb_array_elements(public.cri_qb_course_bank(c)) x where x->>'id'=a->>'id';
  if row->>'format'<>'assessment-v1' or row->'payload'->>'type'<>kind then raise exception 'QB typed authoring failure: %',row;end if;
  -- A type change is not a revision of the same identity.
  if kind='boolean' then
   begin perform public.cri_qb_save_classified_question(c,(a->>'id')::uuid,(a->>'revisionId')::uuid,base||'{"prompt":{"it":"Other","en":"Other"},"options":[{"it":"A","en":"A"},{"it":"B","en":"B"}],"correct":0}',(row->>'objectiveId')::uuid,null,null,2,array[]::uuid[],'[]');raise exception 'QB type change accepted';exception when serialization_failure then null;end;
  end if;
  keys:=keys||jsonb_build_object(kind,jsonb_build_object('id',a->>'id','revisionId',a->>'revisionId','request',public.cri_qb_request_share((a->>'id')::uuid,(a->>'revisionId')::uuid,true)));
 end loop;
 perform set_config('qbqa.typed',keys::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ declare x record;begin
 for x in select * from jsonb_each(current_setting('qbqa.typed')::jsonb) loop
  perform public.cri_qb_review_share((x.value->>'request')::uuid,'approved','QA typed review');
 end loop;
end $$;
reset role;
do $$ declare x record;begin
 for x in select * from jsonb_each(current_setting('qbqa.typed')::jsonb) loop
  if exists(select 1 from cri_question_private.question_revisions where id=(x.value->>'revisionId')::uuid and content ?| array['correct','accepted','explanation','solution']) then raise exception 'QB solution in revision content';end if;
 end loop;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare ed uuid:='fa400000-0000-4000-8000-000000000001';a jsonb;b jsonb;i jsonb;kind text;v jsonb;aid uuid;position int;idx_a int;idx_b int;idx_c int;keys jsonb:=current_setting('qbqa.typed')::jsonb;req uuid:=gen_random_uuid();begin
 begin perform public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',10,'{"types":["unknown"]}');raise exception 'QB unsupported type accepted';exception when invalid_parameter_value then null;end;
 a:=public.cri_qb_start_filtered_practice(ed,req,'training',10,'{"types":["ordering","completion","boolean","multiple","matching"]}');
 aid:=(a->>'id')::uuid;
 if a->>'itemCount'<>'5' or a->>'shortfall'<>'5' or a->'filters'->'types'<>'["boolean","completion","matching","multiple","ordering"]'::jsonb then raise exception 'QB typed selection failed %',a;end if;
 if a is distinct from public.cri_qb_start_filtered_practice(ed,req,'training',10,'{"types":["matching","boolean","multiple","ordering","completion"]}') then raise exception 'QB type replay mismatch';end if;
 for i in select value from jsonb_array_elements(a->'items') loop
  kind:=i->>'type';position:=(i->>'position')::int;
  if i ?| array['correct','accepted','correctResponse','correctIndex','isCorrect','explanation','solution'] or i->>'revisionId'<>keys->kind->>'revisionId' or i->'response'<>'null'::jsonb then raise exception 'QB typed prefinish leak or wrong revision %',i;end if;
  begin perform public.cri_qb_answer_practice(aid,position,0);raise exception 'QB legacy answer endpoint accepted typed item';exception when invalid_parameter_value then null;end;
  if kind='completion' then
   begin perform public.cri_qb_answer_typed_practice(aid,position,'{"language":"it","text":"CRI","correct":true}');raise exception 'QB unknown response key';exception when invalid_parameter_value then null;end;
   v:='{"language":"it","text":"  CROCE   ROSSA  "}';
  elsif kind='boolean' then
   select ord-1 into strict idx_a from jsonb_array_elements(i->'options') with ordinality x(value,ord) where value->>'it'='Falso';
   v:=to_jsonb(idx_a);
  else
   select ord-1 into strict idx_a from jsonb_array_elements(i->'options') with ordinality x(value,ord) where value->>'it'='A';
   select ord-1 into strict idx_b from jsonb_array_elements(i->'options') with ordinality x(value,ord) where value->>'it'='B';
   select ord-1 into strict idx_c from jsonb_array_elements(i->'options') with ordinality x(value,ord) where value->>'it'='C';
   begin perform public.cri_qb_answer_typed_practice(aid,position,'[0,0]');raise exception 'QB duplicate typed response';exception when invalid_parameter_value then null;end;
   v:=case kind when 'multiple' then jsonb_build_array(idx_c,idx_a) when 'matching' then jsonb_build_array(idx_c,idx_a,idx_b) else jsonb_build_array(idx_b,idx_c,idx_a) end;
  end if;
  if not public.cri_qb_answer_typed_practice(aid,position,v) then raise exception 'QB typed answer receipt';end if;
 end loop;
 b:=public.cri_qb_attempt(aid);
 if exists(select 1 from jsonb_array_elements(b->'items') q where q ? 'correctResponse' or q->'response'='null'::jsonb) then raise exception 'QB typed response not persisted';end if;
 b:=public.cri_qb_finish_practice(aid);
 if b->>'correctCount'<>'5' or exists(select 1 from jsonb_array_elements(b->'items') q where q->>'isCorrect'<>'true' or not q ? 'correctResponse') then raise exception 'QB typed grading failed %',b;end if;
 begin perform public.cri_qb_answer_typed_practice(aid,1,'0');raise exception 'QB typed finished mutation';exception when object_not_in_prerequisite_state then null;end;
 -- Old callers still receive only legacy single-choice records.
 a:=public.cri_qb_start_practice(ed,gen_random_uuid(),'training',10);
 if exists(select 1 from jsonb_array_elements(a->'items') q where q ? 'type') then raise exception 'QB legacy caller received typed item';end if;
 perform public.cri_qb_finish_practice((a->>'id')::uuid);
 -- Wrong completion, wrong language, punctuation are not approximate matches.
 a:=public.cri_qb_start_filtered_practice(ed,gen_random_uuid(),'training',1,'{"types":["completion"]}');
 perform public.cri_qb_answer_typed_practice((a->>'id')::uuid,1,'{"language":"en","text":"CRI"}');
 b:=public.cri_qb_finish_practice((a->>'id')::uuid);
 if b->>'correctCount'<>'0' then raise exception 'QB cross-language approximate grading';end if;
end $$;
reset role;
-- QB-14: exact typed Homework adoption, review, immutable pins and grading.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare ed uuid:='fa400000-0000-4000-8000-000000000001';a jsonb;doc jsonb;blocks jsonb:='[]';x record;d uuid;rows jsonb;responses jsonb:='{}';v jsonb;b jsonb;
begin
 rows:=public.cri_qb_homework_catalog(ed,null,'qa-hw-typed','QA tipo',null);
 if jsonb_array_length(rows)<>5 or exists(select 1 from jsonb_array_elements(rows) as entries(entry) where entries.entry ?| array['correct','accepted','solution','options']) then raise exception 'QB typed Homework catalog: %',rows;end if;
 for x in select * from jsonb_each(current_setting('qbqa.typed')::jsonb) loop
  a:=public.cri_qb_adopt_homework(ed,null,'qa-hw-typed',(x.value->>'id')::uuid,(x.value->>'revisionId')::uuid,'it');
  if a->'block'->>'type'<>x.key or a->>'revisionId'<>x.value->>'revisionId' then raise exception 'QB wrong typed Homework receipt';end if;
  b:=a->'block';blocks:=blocks||jsonb_build_array(b);
  v:=case x.key when 'boolean' then b->'correct'->0 when 'completion' then to_jsonb('  CROCE   ROSSA '::text) when 'matching' then (select jsonb_object_agg(p->>'id',p->>'answer') from jsonb_array_elements(b->'pairs') p) else b->'correct' end;
  responses:=responses||jsonb_build_object(b->>'id',v);
 end loop;
 doc:=jsonb_build_object('schema',1,'id','qa-hw-typed','courseId','qb-qa-a','title','QB typed homework','instructions','','modules',jsonb_build_array('m1'),'minutes',10,'scored',true,'steps',jsonb_build_array(jsonb_build_object('id','s-typed','title','QA section','blocks',blocks)));
 begin perform public.cri_homework_document_create(ed,jsonb_set(doc,'{steps,0,blocks,0,prompt}','"Tampered"'));raise exception 'QB typed Homework source mutable';exception when invalid_parameter_value then null;end;
 d:=(public.cri_homework_document_create(ed,doc)->>'id')::uuid;
 perform public.cri_homework_document_request_review(d,1);
 perform set_config('qbqa.typed_hw_doc',d::text,true);
 perform set_config('qbqa.typed_hw_responses',responses::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
select set_config('qbqa.typed_hw_version',public.cri_homework_document_decide(current_setting('qbqa.typed_hw_doc')::uuid,2,true,'QA typed Homework approval')->>'versionId',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select public.cri_homework_assignment_create('fa400000-0000-4000-8000-000000000001',current_setting('qbqa.typed_hw_version')::uuid,null,null,now()-interval '1 minute',now()+interval '1 day',false,null,gen_random_uuid());
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;rid uuid;begin
 select (x->>'id')::uuid into strict rid from jsonb_array_elements(public.cri_homework_learner_list(null,null,null,'fa400000-0000-4000-8000-000000000001')) x where x->>'title'='QB typed homework';
 a:=public.cri_homework_learner_get(rid);
 if jsonb_array_length(a->'document'->'steps'->0->'blocks')<>5 or exists(select 1 from jsonb_array_elements(a->'document'->'steps'->0->'blocks') b where b ?| array['correct','accepted'] or exists(select 1 from jsonb_array_elements(coalesce(b->'pairs','[]')) p where p ? 'answer')) then raise exception 'QB typed Homework key leak';end if;
 perform public.cri_homework_responses_save(rid,0,current_setting('qbqa.typed_hw_responses')::jsonb,gen_random_uuid());
 perform public.cri_homework_submission_create(rid,1,gen_random_uuid(),'it');
 perform set_config('qbqa.typed_hw_recipient',rid::text,true);
end $$;
select set_config('request.jwt.claims','{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ declare a jsonb;begin
 a:=public.cri_homework_review_start(current_setting('qbqa.typed_hw_recipient')::uuid,2,null);
 if jsonb_array_length(a->'review'->'items')<>5 or exists(select 1 from jsonb_array_elements(a->'review'->'items') x where x->>'points' is distinct from '1') then raise exception 'QB typed Homework grade: %',a->'review'->'items';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from cri_question_private.homework_version_pins where version_id=current_setting('qbqa.typed_hw_version')::uuid)<>5 then raise exception 'QB typed Homework version pins missing';end if;
end $$;
rollback;
