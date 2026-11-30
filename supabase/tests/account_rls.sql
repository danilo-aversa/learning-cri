-- Run on DEV only. Synthetic Auth fixtures and all changes roll back.
begin;
insert into auth.users(id,email,is_anonymous) values ('95cc0000-0000-4000-8000-000000000001','qa-a@invalid.example',false),('95cc0000-0000-4000-8000-000000000002','qa-b@invalid.example',false),('95cc0000-0000-4000-8000-000000000003',null,true),('95cc0000-0000-4000-8000-000000000004','qa-d@invalid.example',false);
insert into public.cri_organizations(id,slug,name) values ('95cc0000-0000-4000-8000-000000000011','qa-a','QA A'),('95cc0000-0000-4000-8000-000000000012','qa-b','QA B');
insert into public.cri_memberships(organization_id,user_id,role,active) values ('95cc0000-0000-4000-8000-000000000011','95cc0000-0000-4000-8000-000000000001','teacher',true),('95cc0000-0000-4000-8000-000000000012','95cc0000-0000-4000-8000-000000000002','learner',true),('95cc0000-0000-4000-8000-000000000012','95cc0000-0000-4000-8000-000000000001','reviewer',false),('95cc0000-0000-4000-8000-000000000011','95cc0000-0000-4000-8000-000000000003','learner',true),('95cc0000-0000-4000-8000-000000000011','95cc0000-0000-4000-8000-000000000004','teacher',false);
insert into public.cri_profiles(user_id,display_name) values ('95cc0000-0000-4000-8000-000000000001','QA A'),('95cc0000-0000-4000-8000-000000000002','QA B'),('95cc0000-0000-4000-8000-000000000004','QA D');
insert into public.cri_user_preferences(user_id,preferences) values ('95cc0000-0000-4000-8000-000000000001','{"theme":"dark"}'),('95cc0000-0000-4000-8000-000000000002','{"theme":"light"}'),('95cc0000-0000-4000-8000-000000000004','{}');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"95cc0000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $qa$
declare n int;
begin
 if public.cri_account_access() is distinct from true then raise exception 'active access'; end if;
 if (select count(*) from public.cri_profiles) <> 1 then raise exception 'profile read'; end if;
 if exists(select 1 from public.cri_profiles where user_id='95cc0000-0000-4000-8000-000000000002') then raise exception 'cross-user profile'; end if;
 if (select count(*) from public.cri_user_preferences) <> 1 then raise exception 'preferences read'; end if;
 if exists(select 1 from public.cri_user_preferences where user_id='95cc0000-0000-4000-8000-000000000002') then raise exception 'cross-user preferences'; end if;
 if (select count(*) from public.cri_organizations) <> 1 or exists(select 1 from public.cri_organizations where id='95cc0000-0000-4000-8000-000000000012') then raise exception 'organization isolation'; end if;
 if (select count(*) from public.cri_memberships) <> 2 then raise exception 'membership isolation'; end if;
 update public.cri_profiles set display_name='Changed' where user_id='95cc0000-0000-4000-8000-000000000001'; get diagnostics n=row_count; if n<>1 then raise exception 'own update'; end if;
 update public.cri_profiles set display_name='Changed' where user_id='95cc0000-0000-4000-8000-000000000002'; get diagnostics n=row_count; if n<>0 then raise exception 'cross update'; end if;
 update public.cri_user_preferences set preferences='{"theme":"light","scale":175,"strongFocus":true}' where user_id='95cc0000-0000-4000-8000-000000000001' and revision=1; get diagnostics n=row_count; if n<>1 then raise exception 'own preference update'; end if;
 if (select revision from public.cri_user_preferences where user_id='95cc0000-0000-4000-8000-000000000001')<>2 then raise exception 'revision'; end if;
 update public.cri_user_preferences set preferences='{}' where user_id='95cc0000-0000-4000-8000-000000000001' and revision=1; get diagnostics n=row_count; if n<>0 then raise exception 'stale update'; end if;
 update public.cri_user_preferences set preferences='{}' where user_id='95cc0000-0000-4000-8000-000000000002'; get diagnostics n=row_count; if n<>0 then raise exception 'cross preference update'; end if;
 begin update public.cri_user_preferences set revision=1 where user_id='95cc0000-0000-4000-8000-000000000001'; raise exception 'revision tamper'; exception when insufficient_privilege then null; end;
 begin update public.cri_user_preferences set preferences='{"theme":"unknown"}' where user_id='95cc0000-0000-4000-8000-000000000001'; raise exception 'invalid enum'; exception when check_violation then null; end;
 begin update public.cri_user_preferences set preferences='{"contrast":"true"}' where user_id='95cc0000-0000-4000-8000-000000000001'; raise exception 'invalid bool'; exception when check_violation then null; end;
 begin update public.cri_user_preferences set preferences='{"progress":[]}' where user_id='95cc0000-0000-4000-8000-000000000001'; raise exception 'unknown field'; exception when check_violation then null; end;
 begin update public.cri_memberships set role='admin' where user_id='95cc0000-0000-4000-8000-000000000001'; raise exception 'role escalation'; exception when insufficient_privilege then null; end;
 begin insert into public.cri_memberships(organization_id,user_id,role) values ('95cc0000-0000-4000-8000-000000000012','95cc0000-0000-4000-8000-000000000001','admin'); raise exception 'self enrollment'; exception when insufficient_privilege then null; end;
 begin update public.cri_profiles set user_id='95cc0000-0000-4000-8000-000000000002' where user_id='95cc0000-0000-4000-8000-000000000001'; raise exception 'identity reassignment'; exception when insufficient_privilege then null; end;
 begin insert into public.cri_profiles(user_id,display_name) values ('95cc0000-0000-4000-8000-000000000003','Unauthorized'); raise exception 'cross insert'; exception when insufficient_privilege then null; end;
end $qa$;
select set_config('request.jwt.claims','{"sub":"95cc0000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $qa$ begin
 if public.cri_account_access() is distinct from true then raise exception 'B access'; end if;
 if (select count(*) from public.cri_organizations)<>1 or exists(select 1 from public.cri_organizations where id='95cc0000-0000-4000-8000-000000000011') then raise exception 'B organization isolation'; end if;
 if (select count(*) from public.cri_profiles)<>1 or exists(select 1 from public.cri_profiles where user_id='95cc0000-0000-4000-8000-000000000001') then raise exception 'B profile isolation'; end if;
end $qa$;
select set_config('request.jwt.claims','{"sub":"95cc0000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}',true);
do $qa$ begin
 if public.cri_account_access() is distinct from false then raise exception 'anonymous Auth access'; end if;
 if (select count(*) from public.cri_profiles)<>0 or (select count(*) from public.cri_user_preferences)<>0 or (select count(*) from public.cri_organizations)<>0 or (select count(*) from public.cri_memberships)<>0 then raise exception 'anonymous Auth leakage'; end if;
 begin insert into public.cri_profiles(user_id,display_name) values ('95cc0000-0000-4000-8000-000000000003','Anonymous'); raise exception 'anonymous Auth write'; exception when insufficient_privilege then null; end;
end $qa$;
select set_config('request.jwt.claims','{"sub":"95cc0000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":false}',true);
do $qa$
declare n int;
begin
 if public.cri_account_access() is distinct from false then raise exception 'inactive access'; end if;
 if (select count(*) from public.cri_profiles)<>0 or (select count(*) from public.cri_user_preferences)<>0 or (select count(*) from public.cri_organizations)<>0 then raise exception 'inactive data access'; end if;
 update public.cri_profiles set display_name='Changed' where user_id='95cc0000-0000-4000-8000-000000000004'; get diagnostics n=row_count; if n<>0 then raise exception 'inactive write'; end if;
end $qa$;
reset role;
set local role anon;
do $qa$ begin
 if public.cri_foundation_version()<>1 then raise exception 'readiness'; end if;
 begin perform public.cri_account_access(); raise exception 'anon access RPC'; exception when insufficient_privilege then null; end;
 begin perform * from public.cri_profiles; raise exception 'anon profile access'; exception when insufficient_privilege then null; end;
 begin perform * from public.cri_user_preferences; raise exception 'anon preferences access'; exception when insufficient_privilege then null; end;
 begin perform * from public.cri_memberships; raise exception 'anon memberships access'; exception when insufficient_privilege then null; end;
 begin perform * from public.cri_organizations; raise exception 'anon organizations access'; exception when insufficient_privilege then null; end;
end $qa$;
reset role;
rollback;
select 'PASS' as account_rls_gate, (select count(*) from auth.users) as remaining_users, (select count(*) from public.cri_memberships) as remaining_memberships;
