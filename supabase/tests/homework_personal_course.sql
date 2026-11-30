begin;
-- Transactional course-owned homework regression; all rows are synthetic.
insert into auth.users(id,email,created_at,updated_at) select ('e0000000-0000-4000-8000-00000000000'||n)::uuid,'hw-qa-'||n||'@example.invalid',now(),now() from generate_series(1,7) n;
insert into public.cri_organizations(id,slug,name) values ('e1000000-0000-4000-8000-000000000001','hw-qa-a','Synthetic A'),('e1000000-0000-4000-8000-000000000002','hw-qa-b','Synthetic B');
insert into public.cri_memberships(organization_id,user_id,role) select 'e1000000-0000-4000-8000-000000000001'::uuid,('e0000000-0000-4000-8000-00000000000'||n)::uuid,r from (values (1,'admin'),(2,'teacher'),(3,'reviewer'),(4,'learner'),(5,'learner'),(6,'teacher'),(7,'learner')) t(n,r);
insert into public.cri_courses(organization_id,course_id,owner_id) values
('e1000000-0000-4000-8000-000000000001','hw-qa','e0000000-0000-4000-8000-000000000002'),
('e1000000-0000-4000-8000-000000000001','hw-qa-b','e0000000-0000-4000-8000-000000000006'),
('e1000000-0000-4000-8000-000000000002','hw-qa','e0000000-0000-4000-8000-000000000006');
insert into public.cri_course_versions(organization_id,course_id,course_version,title,description,modules,unit_count,status)
select organization_id,course_id,1,'{"it":"QA","en":"QA"}','{"it":"QA","en":"QA"}','[{"id":"m1"}]',1,'published' from public.cri_courses where course_id in ('hw-qa','hw-qa-b');
insert into public.cri_course_editions(id,organization_id,course_id,course_version,title) values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','hw-qa',1,'Synthetic edition A'),('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000001','hw-qa-b',1,'Synthetic edition B'),('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000002','hw-qa',1,'Synthetic edition C');
insert into public.cri_course_enrollments(edition_id,user_id) select 'e2000000-0000-4000-8000-000000000001'::uuid,('e0000000-0000-4000-8000-00000000000'||n)::uuid from generate_series(4,5) n;
do $$ begin
 if has_function_privilege('anon','public.cri_homework_learner_list(text,integer,uuid,uuid)','EXECUTE') then raise exception 'anon execute';end if;
 if has_table_privilege('authenticated','cri_homework_private.version_secrets','SELECT') then raise exception 'direct secrets privilege';end if;
 if has_function_privilege('authenticated','cri_homework_private.project_document(jsonb,text)','EXECUTE') then raise exception 'helper execute';end if;
end $$;
set local role authenticated;
do $qa$
declare
 admin uuid:='e0000000-0000-4000-8000-000000000001';teacher uuid:='e0000000-0000-4000-8000-000000000002';reviewer uuid:='e0000000-0000-4000-8000-000000000003';learner_a uuid:='e0000000-0000-4000-8000-000000000004';learner_b uuid:='e0000000-0000-4000-8000-000000000005';teacher_b uuid:='e0000000-0000-4000-8000-000000000006';unenrolled uuid:='e0000000-0000-4000-8000-000000000007';
 ed uuid:='e2000000-0000-4000-8000-000000000001';ed_b uuid:='e2000000-0000-4000-8000-000000000002';ed_c uuid:='e2000000-0000-4000-8000-000000000003';
 doc jsonb:='{"schema":1,"id":"doc-1","courseId":"hw-qa","title":"Synthetic homework","instructions":"Read","minutes":10,"scored":true,"modules":["m1"],"steps":[{"id":"s1","title":"Section","blocks":[{"id":"b1","type":"single","prompt":"Choose","required":true,"points":1,"options":[{"id":"o1","text":"One"},{"id":"o2","text":"Two"}],"correct":["o1"],"answerKey":"SECRET"},{"id":"b2","type":"open","prompt":"Explain","required":true,"points":2,"rubric":"SECRET-RUBRIC"},{"id":"b3","type":"numeric","prompt":"Calculate","required":true,"points":1,"expected":2.5,"tolerance":0.1,"unit":"m"},{"id":"b4","type":"table-completion","prompt":"Complete","required":true,"points":2,"columns":["Item","Value"],"rows":[{"id":"r1","prompt":"A","accepted":{"it":["SECRET-A"],"en":["SECRET-A"]}},{"id":"r2","prompt":"B","accepted":{"it":["SECRET-B"],"en":["SECRET-B"]}}],"partialCredit":true}]}]}';
 resp jsonb:='{"b1":"o1","b2":"Synthetic answer","b3":"2,5","b4":{"r1":"A","r2":"B"}}';
 x jsonb;y jsonb;rv jsonb;items jsonb;sid uuid;rid uuid;old_rid uuid;second_op uuid:=gen_random_uuid();doc_id uuid;ver uuid;ver2 uuid;assignment uuid;ra uuid;rb uuid;op uuid:=gen_random_uuid();request uuid:=gen_random_uuid();due timestamptz:=clock_timestamp()+interval '1 day';avail timestamptz:=clock_timestamp()-interval '1 day';
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin,'role','authenticated')::text,true);
 begin perform public.cri_homework_document_create(ed,doc);raise exception 'missing anonymous claim allowed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin,'role','authenticated','is_anonymous',false)::text,true);
 if jsonb_array_length(public.cri_homework_staff_editions('hw-qa',1))<>0 then raise exception 'admin must not browse private courses';end if;
 begin perform public.cri_homework_document_create(ed,doc);raise exception 'admin bypass';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 if jsonb_array_length(public.cri_homework_staff_editions('hw-qa',1))<>1 then raise exception 'staff isolation';end if;
 begin perform public.cri_homework_document_create(ed_b,doc);raise exception 'other edition author';exception when insufficient_privilege then null;end;
 x:=public.cri_homework_document_create(ed,doc);doc_id:=(x->>'id')::uuid;
 y:=public.cri_homework_document_create(ed,doc);if x<>y then raise exception 'duplicate draft retry';end if;
 if jsonb_array_length(public.cri_homework_document_list('hw-qa',1))<>1 then raise exception 'author list';end if;
 y:=public.cri_homework_document_create(ed,'{"schema":1,"id":"empty-draft","courseId":"hw-qa","title":"","instructions":"","minutes":30,"scored":true,"modules":[],"steps":[{"id":"blank-step","title":"","blocks":[]}]}');
 begin perform public.cri_homework_document_request_review((y->>'id')::uuid,1);raise exception 'incomplete draft submitted for review';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_document_save(doc_id,0,doc);raise exception 'stale draft';exception when serialization_failure then null;end;
 begin perform public.cri_homework_document_save(doc_id,1,jsonb_set(doc,'{steps,0,blocks,0,correct}','["bad"]'));raise exception 'invalid key';exception when invalid_parameter_value then null;end;
 perform public.cri_homework_document_request_review(doc_id,1);
 begin perform public.cri_homework_document_decide(doc_id,2,true,'');raise exception 'self approval';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_document_get(doc_id);if x->'draft'<>(doc #- '{steps,0,blocks,0,answerKey}') then raise exception 'reviewer draft';end if;
 x:=public.cri_homework_document_decide(doc_id,2,true,'');ver:=(x->>'versionId')::uuid;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 if jsonb_array_length(public.cri_homework_versions_list(ed))<>1 then raise exception 'versions list';end if;

 x:=public.cri_homework_assignment_options(ed);if jsonb_array_length(x->'roster')<>2 or x->'roster' @> jsonb_build_array(jsonb_build_object('id',unenrolled)) then raise exception 'roster scope';end if;
 begin perform public.cri_homework_assignment_options(ed_b);raise exception 'other edition options';exception when insufficient_privilege then null;end;
 begin perform public.cri_homework_assignment_create(ed,ver,null,array[learner_a,unenrolled],avail,due,false,null,gen_random_uuid());raise exception 'unenrolled assigned';exception when invalid_parameter_value then null;end;
 x:=public.cri_homework_assignment_create(ed,ver,null,null,avail,due,false,null,request);assignment:=(x->>'id')::uuid;
 if (x->>'recipients')::int<>2 then raise exception 'recipient materialization';end if;
 y:=public.cri_homework_assignment_create(ed,ver,null,null,avail,due,false,null,request);if x<>y then raise exception 'assignment replay';end if;
 begin perform public.cri_homework_assignment_create(ed,ver,null,null,avail,due,true,null,request);raise exception 'assignment replay payload';exception when serialization_failure then null;end;
 perform public.cri_homework_document_save(doc_id,3,jsonb_set(doc,'{title}','"Changed"'));perform public.cri_homework_document_request_review(doc_id,4);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_document_decide(doc_id,5,true,'');ver2:=(x->>'versionId')::uuid;if ver=ver2 then raise exception 'version reused';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher_b,'role','authenticated','is_anonymous',false)::text,true);
 begin perform public.cri_homework_staff_assignments(ed);raise exception 'other staff read';exception when insufficient_privilege then null;end;
 begin perform public.cri_homework_document_get(doc_id);raise exception 'other author read';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_list('hw-qa',1);if jsonb_array_length(x)<>1 then raise exception 'learner list';end if;ra:=(x->0->>'id')::uuid; if public.cri_homework_learner_list('hw-qa',1,null,ed_b)<>'[]'::jsonb or jsonb_array_length(public.cri_homework_learner_list(null,null,null,ed))<>1 then raise exception 'exact edition calendar scope';end if;
 x:=public.cri_homework_learner_get(ra);if x->'document'->>'title'<>'Synthetic homework' or x::text like '%SECRET%' or x::text like '%"correct"%' or x::text like '%"expected"%' then raise exception 'projection/version leak';end if;
 begin perform public.cri_homework_document_get(doc_id);raise exception 'learner author read';exception when insufficient_privilege then null;end;
 begin perform public.cri_homework_submission_create(ra,0,op,'it');raise exception 'missing required';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_responses_save(ra,0,'{"unknown":"x"}',op);raise exception 'unknown response';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_responses_save(ra,0,'{"b1":"bad"}',op);raise exception 'invalid option';exception when invalid_parameter_value then null;end;
 begin perform public.cri_homework_responses_save(ra,0,jsonb_set(resp,'{b2}',to_jsonb(E' \t\n'::text)),gen_random_uuid());perform public.cri_homework_submission_create(ra,1,gen_random_uuid(),'it');raise exception 'whitespace final answer';exception when invalid_parameter_value then null;end;
 x:=public.cri_homework_responses_save(ra,0,resp,op);if (x->>'revision')::int<>1 then raise exception 'save revision';end if;
 y:=public.cri_homework_responses_save(ra,0,resp,op);if x<>y then raise exception 'save replay';end if;
 begin perform public.cri_homework_responses_save(ra,0,resp,gen_random_uuid());raise exception 'stale response';exception when serialization_failure then null;end;
 x:=public.cri_homework_submission_create(ra,1,op,'it');y:=public.cri_homework_submission_create(ra,1,op,'it');if x<>y or x->>'state'<>'SUBMITTED' then raise exception 'receipt replay';end if;
 begin perform public.cri_homework_submission_create(ra,1,gen_random_uuid(),'it');raise exception 'double submission';exception when serialization_failure then null;end;
 begin perform public.cri_homework_responses_save(ra,2,resp,gen_random_uuid());raise exception 'immutable submission';exception when serialization_failure then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_b,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_list('hw-qa',1);rb:=(x->0->>'id')::uuid;if ra=rb then raise exception 'shared recipient';end if;
 begin perform public.cri_homework_learner_get(ra);raise exception 'peer read';exception when insufficient_privilege then null;end;
 begin
 -- Teacher review; no learner feedback before explicit release.
 x:=public.cri_homework_staff_recipients(assignment);if jsonb_array_length(x)<>2 then raise exception 'staff recipient roster';end if;
 x:=public.cri_homework_review_start(ra,2,null);rv:=x->'review';rid:=(rv->>'id')::uuid;old_rid:=rid;sid:=(x->'submission'->>'id')::uuid;items:=rv->'items';
 if (items->0->>'points')::numeric<>1 or items->1->'points'<>'null'::jsonb or (items->2->>'points')::numeric<>1 or (items->3->>'points')::numeric<>0 then raise exception 'automatic grading %',items;end if;
 begin perform public.cri_homework_review_release(ra,rid,1);raise exception 'incomplete release';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_history(ra);if x->0->'review'<>'null'::jsonb or x::text like '%SECRET%' then raise exception 'unreleased review leak';end if;
 begin perform public.cri_homework_staff_recipient(ra);raise exception 'learner access to grade key';exception when insufficient_privilege then null;end;
 begin perform public.cri_homework_review_save(ra,rid,1,items,'bad');raise exception 'learner grading';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 items:=jsonb_set(items,'{1,points}','2');
 begin perform public.cri_homework_review_save(ra,rid,1,jsonb_set(items,'{0,points}','0'),'');raise exception 'unjustified override';exception when invalid_parameter_value then null;end;
 x:=public.cri_homework_review_save(ra,rid,1,items,'Synthetic feedback');
 if (x->'review'->>'revision')::int<>2 then raise exception 'review revision';end if;
 begin perform public.cri_homework_review_save(ra,rid,1,items,'');raise exception 'stale review';exception when serialization_failure then null;end;
 x:=public.cri_homework_review_release(ra,rid,2);if x->>'state'<>'GRADED' then raise exception 'release state';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_history(ra);if x->0->'review'->>'feedback'<>'Synthetic feedback' or x::text like '%SECRET%' or x::text like '%autoPoints%' then raise exception 'review projection';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher_b,'role','authenticated','is_anonymous',false)::text,true);
 begin perform public.cri_homework_staff_recipient(ra);raise exception 'other edition grade read';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 begin perform public.cri_homework_review_start(ra,4,'');raise exception 'correction reason missing';exception when invalid_parameter_value then null;end;
 x:=public.cri_homework_review_start(ra,4,'Rectify feedback');rid:=(x->'review'->>'id')::uuid;if rid=old_rid then raise exception 'released review overwritten';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_history(ra);if (x->0->'review'->>'id')::uuid<>old_rid then raise exception 'draft correction leaked';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_review_release(ra,rid,1);
 x:=public.cri_homework_recipient_return(ra,6,'Improve explanation',due+interval '1 day');
 if x->>'state'<>'RETURNED_FOR_REVISION' or (x->>'cycle')::int<>2 then raise exception 'return state';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_get(ra);if x->'responses'<>resp or x->>'revisionReason'<>'Improve explanation' or (x->>'cycle')::int<>2 then raise exception 'return draft';end if;
 begin perform public.cri_homework_submission_create(ra,1,op,'it');raise exception 'old cycle replay';exception when serialization_failure then null;end;
 x:=public.cri_homework_responses_save(ra,7,jsonb_set(resp,'{b2}','"Improved"'),second_op);
 x:=public.cri_homework_submission_create(ra,8,second_op,'it');
 if (x->>'cycle')::int<>2 or (x->>'id')::uuid=sid then raise exception 'new receipt';end if;
 x:=public.cri_homework_learner_history(ra);if jsonb_array_length(x)<>2 or x->0->'responses'<>resp or x->1->'review'<>'null'::jsonb then raise exception 'immutable history';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 perform public.cri_homework_recipient_extend(rb,0,due+interval '1 day');raise exception 'learner extend';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_staff_assignments(ed);if (x->0->>'submittedCount')::int<>1 then raise exception 'staff summary';end if;
 perform public.cri_homework_recipient_extend(rb,0,due+interval '1 day');
 perform public.cri_homework_assignment_cancel(assignment,1);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',false)::text,true);
 x:=public.cri_homework_learner_get(ra);if x->>'state'<>'CANCELLED' or x?'document' or x->'receipt' is null then raise exception 'cancel receipt';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_b,'role','authenticated','is_anonymous',false)::text,true);
 begin perform public.cri_homework_responses_save(rb,1,resp,gen_random_uuid());raise exception 'cancelled write';exception when serialization_failure then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated','is_anonymous',true)::text,true);
 if public.cri_homework_learner_list('hw-qa',1)<>'[]'::jsonb then raise exception 'anonymous learner list';end if;
 begin perform public.cri_homework_learner_get(ra);raise exception 'anonymous read';exception when insufficient_privilege then null;end;
end $qa$;
reset role;

rollback;
select 'HOMEWORK PERSONAL COURSE PASS' as result;
