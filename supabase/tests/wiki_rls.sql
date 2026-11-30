begin;
insert into auth.users(id,email,encrypted_password,email_confirmed_at,created_at,updated_at) values
('d0000000-0000-4000-8000-000000000001','wiki-qa-1@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000002','wiki-qa-2@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000003','wiki-qa-3@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000004','wiki-qa-4@example.invalid','',now(),now(),now()),
('d0000000-0000-4000-8000-000000000005','wiki-qa-5@example.invalid','',now(),now(),now());
insert into public.cri_organizations(id,slug,name) values ('d1000000-0000-4000-8000-000000000001','wiki-qa-a','Wiki QA A'),('d1000000-0000-4000-8000-000000000002','wiki-qa-b','Wiki QA B');
insert into public.cri_memberships(organization_id,user_id,role) values
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','teacher'),
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002','reviewer'),
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000003','admin'),
('d1000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000004','learner'),
('d1000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000005','learner');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select public.cri_wiki_create_draft('d1000000-0000-4000-8000-000000000001','qa-entry',0,'{"title":{"it":"Voce QA","en":"QA entry"},"text":{"it":"Testo QA","en":"QA text"},"source":"s","sources":{"s":{"title":{"it":"Fonte","en":"Source"},"file":"qa.pdf","pages":"1"}},"wiki":{"type":"concept"}}'::jsonb);
do $$ begin
 if (select count(*) from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001')<>1 then raise exception 'draft create';end if;
 begin update public.cri_wiki_revisions set status='published' where organization_id='d1000000-0000-4000-8000-000000000001';raise exception 'unexpected publication';exception when raise_exception then if sqlerrm<>'wiki_transition' then raise;end if;end;
 begin perform public.cri_wiki_create_draft('d1000000-0000-4000-8000-000000000001','qa-entry',0,'{"title":{"it":"Voce QA","en":"QA entry"},"text":{"it":"Testo QA","en":"QA text"},"source":"s","sources":{"s":{"title":{"it":"Fonte","en":"Source"},"file":"qa.pdf","pages":"1"}},"wiki":{"type":"concept"}}'::jsonb);raise exception 'unexpected duplicate';exception when raise_exception then if sqlerrm<>'wiki_revision_conflict' then raise;end if;end;
 update public.cri_wiki_revisions set status='submitted' where organization_id='d1000000-0000-4000-8000-000000000001';
 begin update public.cri_wiki_revisions set payload=payload||'{"test":true}' where organization_id='d1000000-0000-4000-8000-000000000001';raise exception 'unexpected submitted edit';exception when raise_exception then if sqlerrm<>'wiki_content_locked' then raise;end if;end;
end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_wiki_entries where organization_id='d1000000-0000-4000-8000-000000000001') or exists(select 1 from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001') then raise exception 'draft leak';end if;end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 update public.cri_wiki_revisions set status='approved' where organization_id='d1000000-0000-4000-8000-000000000001';
 begin update public.cri_wiki_revisions set status='published' where organization_id='d1000000-0000-4000-8000-000000000001';raise exception 'unexpected reviewer publish';exception when raise_exception then if sqlerrm<>'wiki_transition' then raise;end if;end;
end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
update public.cri_wiki_revisions set status='published' where organization_id='d1000000-0000-4000-8000-000000000001';
do $$ begin
 if (select count(*) from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001' and status='published' and published_by='d0000000-0000-4000-8000-000000000003' and reviewed_by='d0000000-0000-4000-8000-000000000002')<>1 then raise exception 'publication audit';end if;
 begin update public.cri_wiki_revisions set payload=payload||'{"tamper":true}' where organization_id='d1000000-0000-4000-8000-000000000001';raise exception 'unexpected published edit';exception when raise_exception then if sqlerrm<>'wiki_immutable' then raise;end if;end;
end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ declare n integer;begin
 if (select count(*) from public.cri_wiki_entries where organization_id='d1000000-0000-4000-8000-000000000001')<>1 then raise exception 'learner entry read';end if;
 if (select count(*) from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001')<>1 then raise exception 'learner published read';end if;
 insert into public.cri_wiki_bookmarks(entry_id,organization_id) select id,organization_id from public.cri_wiki_entries where organization_id='d1000000-0000-4000-8000-000000000001';
 if (select count(*) from public.cri_wiki_bookmarks where organization_id='d1000000-0000-4000-8000-000000000001')<>1 then raise exception 'bookmark';end if;
 update public.cri_wiki_revisions set status='draft' where organization_id='d1000000-0000-4000-8000-000000000001';get diagnostics n=row_count;if n<>0 then raise exception 'learner update';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_wiki_entries where organization_id='d1000000-0000-4000-8000-000000000001') or exists(select 1 from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001') or exists(select 1 from public.cri_wiki_bookmarks where organization_id='d1000000-0000-4000-8000-000000000001') then raise exception 'cross organization leak';end if;end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
select public.cri_wiki_create_draft('d1000000-0000-4000-8000-000000000001','qa-entry',1,'{"title":{"it":"Voce QA","en":"QA entry"},"text":{"it":"Testo QA","en":"QA text"},"source":"s","sources":{"s":{"title":{"it":"Fonte","en":"Source"},"file":"qa.pdf","pages":"1"}},"wiki":{"type":"concept"}}'::jsonb);
do $$ begin if (select count(*) from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001')<>2 then raise exception 'revision history';end if;end $$;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if (select count(*) from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001')<>1 then raise exception 'new draft leak';end if;end $$;
reset role;
update public.cri_memberships set active=false where user_id='d0000000-0000-4000-8000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $$ begin if exists(select 1 from public.cri_wiki_entries where organization_id='d1000000-0000-4000-8000-000000000001') then raise exception 'revoked membership leak';end if;end $$;
reset role;
-- Reject unsafe links in the database itself.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 begin update public.cri_wiki_revisions set payload=jsonb_set(payload,'{wiki,blocks}','[{"id":"unsafe","type":"rich","content":{"it":[{"text":"x","href":"javascript:alert(1)"}],"en":[{"text":"x"}]}}]') where organization_id='d1000000-0000-4000-8000-000000000001' and status='draft';raise exception 'unexpected unsafe link';exception when raise_exception then if sqlerrm<>'wiki_link_invalid' then raise;end if;end;
end $$;
reset role;
insert into public.cri_courses(organization_id,course_id,owner_id) values ('d1000000-0000-4000-8000-000000000001','qa-course','d0000000-0000-4000-8000-000000000001');
insert into public.cri_course_versions(id,organization_id,course_id,course_version,title,description,modules,unit_count) values('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','qa-course',1,'{"it":"Corso","en":"Course"}','{"it":"Test","en":"Test"}','[{"id":"m","title":{"it":"M","en":"M"}}]',1);
insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources) values('d2000000-0000-4000-8000-000000000001',1,'l','{"id":"l"}','{"lessonId":"l","terms":{"qa-import":{"category":"acronym","fields":[]}}}','[{"id":"qa-import","title":{"it":"Import","en":"Import"},"text":{"it":"Testo","en":"Text"},"source":"s"}]','[{"id":"q"}]','{"s":{"title":{"it":"Fonte","en":"Source"},"file":"qa.pdf","pages":"1"}}');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.cri_wiki_import_course('d1000000-0000-4000-8000-000000000001','qa-course',1)<>1 then raise exception 'import expected one';end if;
 if public.cri_wiki_import_course('d1000000-0000-4000-8000-000000000001','qa-course',1)<>0 then raise exception 'import not idempotent';end if;
 if not exists(select 1 from public.cri_wiki_revisions where organization_id='d1000000-0000-4000-8000-000000000001' and payload->'wiki'->>'type'='acronym' and status='draft') then raise exception 'import metadata';end if;
 begin insert into public.cri_wiki_course_refs(organization_id,course_id,course_version,concept_id,entry_id) select organization_id,'qa-course',1,'missing',id from public.cri_wiki_entries where organization_id='d1000000-0000-4000-8000-000000000001' and entry_key='qa-import';raise exception 'unexpected missing course concept';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'wiki_rls_pass' as result;