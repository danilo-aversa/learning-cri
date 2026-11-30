
create table public.cri_course_types(code text primary key check(code ~ '^[a-z][a-z0-9-]{0,40}$'),label text not null);
insert into public.cri_course_types values ('opem','OPEM'),('tssa','TSSA'),('accesso-cri','Accesso CRI'),('other','Altro');
create table public.cri_courses(
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.cri_organizations(id) on delete cascade,
 course_id text not null check(course_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),owner_id uuid not null references auth.users(id),
 type_code text not null default 'other' references public.cri_course_types(code),created_at timestamptz not null default now(),unique(organization_id,course_id));
create table public.cri_course_collaborators(course_uid uuid not null references public.cri_courses(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,created_at timestamptz not null default now(),primary key(course_uid,user_id));
do $$ declare k record; owner uuid; n integer;
begin
 for k in select organization_id,course_id from public.cri_course_versions union select organization_id,course_id from public.cri_course_drafts union select organization_id,course_id from public.cri_course_editions loop
  select created_by into owner from public.cri_course_drafts where organization_id=k.organization_id and course_id=k.course_id;
  if owner is null then
   select count(*) into n from public.cri_memberships where organization_id=k.organization_id and active and role='admin';
   if n<>1 then raise exception 'ambiguous legacy course owner: %',k.course_id;end if;
   select user_id into owner from public.cri_memberships where organization_id=k.organization_id and active and role='admin';
  end if;
  insert into public.cri_courses(organization_id,course_id,owner_id,type_code) values(k.organization_id,k.course_id,owner,case when k.course_id like 'opem-%' then 'opem' else 'other' end);
 end loop;
end $$;
alter table public.cri_course_versions add constraint course_version_registry_fk foreign key(organization_id,course_id) references public.cri_courses(organization_id,course_id);
alter table public.cri_course_editions add constraint course_edition_registry_fk foreign key(organization_id,course_id) references public.cri_courses(organization_id,course_id);
alter table public.cri_course_editions add constraint course_edition_release_fk foreign key(organization_id,course_id,course_version) references public.cri_course_versions(organization_id,course_id,course_version);
alter table public.cri_course_drafts add constraint course_draft_registry_fk foreign key(organization_id,course_id) references public.cri_courses(organization_id,course_id);
create index if not exists cri_courses_owner_idx on public.cri_courses(owner_id);
create index if not exists cri_course_collaborators_user_idx on public.cri_course_collaborators(user_id);
create index if not exists cri_course_editions_release_idx on public.cri_course_editions(organization_id,course_id,course_version);
create index if not exists cri_course_enrollments_user_idx on public.cri_course_enrollments(user_id);
create function cri_schedule_private.staff_for(org uuid,key text,usr uuid,owner_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select usr is not null and exists(select 1 from public.cri_courses c where c.organization_id=org and c.course_id=key
 and exists(select 1 from public.cri_memberships m where m.organization_id=org and m.user_id=usr and m.active and m.role in ('admin','teacher'))
 and (c.owner_id=usr or (not owner_only and exists(select 1 from public.cri_course_collaborators a where a.course_uid=c.id and a.user_id=usr))))
$$;
revoke all on function cri_schedule_private.staff_for(uuid,text,uuid,boolean) from public,anon,authenticated;
create function cri_schedule_private.course_staff(org uuid,key text,owner_only boolean default false) returns boolean language sql security definer set search_path='' as $$
 select cri_schedule_private.member(org,array['admin','teacher']) and cri_schedule_private.staff_for(org,key,auth.uid(),owner_only)
$$;
create or replace function cri_schedule_private.edition_access(ed uuid,staff_only boolean default false,admin_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.cri_course_editions e where e.id=ed and (
 cri_schedule_private.course_staff(e.organization_id,e.course_id,admin_only)
 or (not staff_only and not admin_only and cri_schedule_private.member(e.organization_id)
 and exists(select 1 from public.cri_course_enrollments n where n.edition_id=e.id and n.user_id=auth.uid())
 and exists(select 1 from public.cri_course_versions v where v.organization_id=e.organization_id and v.course_id=e.course_id and v.course_version=e.course_version and v.status='published'))))
$$;
create function cri_schedule_private.version_access(ver uuid,ed uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.cri_course_versions v where v.id=ver and v.status<>'archived' and (
 (ed is null and cri_schedule_private.course_staff(v.organization_id,v.course_id))
 or (v.status='published' and exists(select 1 from public.cri_course_editions e where e.organization_id=v.organization_id and e.course_id=v.course_id and e.course_version=v.course_version
 and (ed is null or e.id=ed) and cri_schedule_private.edition_access(e.id)))))
$$;
create function cri_schedule_private.progress_access(ver uuid,ed uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case when ed is null then exists(select 1 from public.cri_course_versions v where v.id=ver and v.status<>'archived' and cri_schedule_private.course_staff(v.organization_id,v.course_id))
 else cri_schedule_private.version_access(ver,ed) end
$$;
revoke all on function cri_schedule_private.course_staff(uuid,text,boolean),cri_schedule_private.version_access(uuid,uuid),cri_schedule_private.progress_access(uuid,uuid) from public,anon;
grant execute on function cri_schedule_private.course_staff(uuid,text,boolean),cri_schedule_private.version_access(uuid,uuid),cri_schedule_private.progress_access(uuid,uuid) to authenticated;
alter table public.cri_course_types enable row level security;
alter table public.cri_courses enable row level security;
alter table public.cri_course_collaborators enable row level security;
revoke all on public.cri_course_types,public.cri_courses,public.cri_course_collaborators from public,anon,authenticated;
grant select on public.cri_course_types,public.cri_courses,public.cri_course_collaborators to authenticated;
create policy course_types_read on public.cri_course_types for select to authenticated using (auth.uid() is not null and (auth.jwt()->>'is_anonymous')='false');
create policy personal_course_read on public.cri_courses for select to authenticated using (cri_schedule_private.course_staff(organization_id,course_id) or exists(select 1 from public.cri_course_versions v where v.organization_id=cri_courses.organization_id and v.course_id=cri_courses.course_id and cri_schedule_private.version_access(v.id)));
create policy course_collaborators_read on public.cri_course_collaborators for select to authenticated using (exists(select 1 from public.cri_courses c where c.id=course_uid and cri_schedule_private.course_staff(c.organization_id,c.course_id,true)) or (user_id=auth.uid() and (auth.jwt()->>'is_anonymous')='false'));
drop policy course_version_read on public.cri_course_versions;
create policy course_version_read on public.cri_course_versions for select to authenticated using(cri_schedule_private.version_access(id));
drop policy edition_insert on public.cri_course_editions;
create policy edition_insert on public.cri_course_editions for insert to authenticated with check(cri_schedule_private.course_staff(organization_id,course_id) and exists(select 1 from public.cri_course_versions v where v.organization_id=cri_course_editions.organization_id and v.course_id=cri_course_editions.course_id and v.course_version=cri_course_editions.course_version and v.status='published'));
drop policy edition_update on public.cri_course_editions;
create policy edition_update on public.cri_course_editions for update to authenticated using(cri_schedule_private.edition_access(id,true)) with check(cri_schedule_private.course_staff(organization_id,course_id));
drop policy enrollment_insert on public.cri_course_enrollments;
revoke insert on public.cri_course_enrollments from authenticated,anon;
revoke insert(edition_id,user_id) on public.cri_course_enrollments from authenticated,anon;
create or replace function cri_schedule_private.enrollable(ed uuid,usr uuid) returns boolean language sql stable security definer set search_path='' as $$ select false $$;
create or replace function cri_schedule_private.roster(ed uuid) returns table(user_id uuid,display_name text,enrolled boolean) language sql stable security definer set search_path='' as $$
 select n.user_id,coalesce(nullif(p.display_name,''),n.user_id::text),true from public.cri_course_enrollments n left join public.cri_profiles p on p.user_id=n.user_id where n.edition_id=ed and cri_schedule_private.edition_access(ed,true,true) order by 2,1
$$;
create function cri_schedule_private.register_draft() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or new.created_by is distinct from auth.uid() or not cri_schedule_private.member(new.organization_id,array['admin','teacher']) then raise exception 'course_forbidden' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.organization_id::text||':'||new.course_id,0));
 if not exists(select 1 from public.cri_courses c where c.organization_id=new.organization_id and c.course_id=new.course_id) then
  if new.base_version_id is not null then raise exception 'course_forbidden' using errcode='42501';end if;
  insert into public.cri_courses(organization_id,course_id,owner_id,type_code) values(new.organization_id,new.course_id,auth.uid(),case upper(btrim(coalesce(new.payload->'title'->>'it',''))) when 'OPEM' then 'opem' when 'TSSA' then 'tssa' else 'other' end);
 elsif not cri_schedule_private.course_staff(new.organization_id,new.course_id) then raise exception 'course_forbidden' using errcode='42501';end if;
 return new;
end $$;
revoke all on function cri_schedule_private.register_draft() from public,anon,authenticated;
create trigger register_personal_draft before insert on public.cri_course_drafts for each row execute function cri_schedule_private.register_draft();
drop policy course_draft_create on public.cri_course_drafts;
drop policy course_draft_read on public.cri_course_drafts;
drop policy course_draft_update on public.cri_course_drafts;
create policy course_draft_create on public.cri_course_drafts for insert to authenticated with check(created_by=auth.uid() and revision=1 and cri_schedule_private.course_staff(organization_id,course_id) and ((base_version_id is null and not exists(select 1 from public.cri_course_versions v where v.organization_id=cri_course_drafts.organization_id and v.course_id=cri_course_drafts.course_id)) or (base_version_id is not null and exists(select 1 from public.cri_course_versions v where v.id=cri_course_drafts.base_version_id and v.organization_id=cri_course_drafts.organization_id and v.course_id=cri_course_drafts.course_id and v.status in ('published','draft')))));
create policy course_draft_read on public.cri_course_drafts for select to authenticated using(cri_schedule_private.course_staff(organization_id,course_id));
create policy course_draft_update on public.cri_course_drafts for update to authenticated using(cri_schedule_private.course_staff(organization_id,course_id)) with check(cri_schedule_private.course_staff(organization_id,course_id));
drop policy course_review_author_read on public.cri_course_reviews;
drop policy course_review_read on public.cri_course_reviews;
drop policy course_review_insert on public.cri_course_reviews;
drop policy course_review_update on public.cri_course_reviews;
create policy course_review_read on public.cri_course_reviews for select to authenticated using(cri_schedule_private.course_staff(organization_id,course_id) or cri_schedule_private.member(organization_id,array['admin','reviewer']));
create policy course_review_insert on public.cri_course_reviews for insert to authenticated with check(status='submitted' and submitted_by=auth.uid() and cri_schedule_private.course_staff(organization_id,course_id));
create policy course_review_update on public.cri_course_reviews for update to authenticated using(cri_schedule_private.course_staff(organization_id,course_id) or cri_schedule_private.member(organization_id,array['admin','reviewer'])) with check(cri_schedule_private.course_staff(organization_id,course_id) or cri_schedule_private.member(organization_id,array['admin','reviewer']));
drop policy wiki_refs_read on public.cri_wiki_course_refs;
create policy wiki_refs_read on public.cri_wiki_course_refs for select to authenticated using(exists(select 1 from public.cri_course_versions v where v.organization_id=cri_wiki_course_refs.organization_id and v.course_id=cri_wiki_course_refs.course_id and v.course_version=cri_wiki_course_refs.course_version and cri_schedule_private.version_access(v.id)) and (cri_schedule_private.course_staff(organization_id,course_id) or exists(select 1 from public.cri_wiki_revisions r where r.entry_id=cri_wiki_course_refs.entry_id and r.status='published')));
drop policy wiki_refs_create on public.cri_wiki_course_refs;
create policy wiki_refs_create on public.cri_wiki_course_refs for insert to authenticated with check(cri_schedule_private.course_staff(organization_id,course_id) and pinned_revision_id is null and exists(select 1 from public.cri_course_versions v join public.cri_course_units u on u.version_id=v.id cross join lateral jsonb_array_elements(u.concepts)c where v.organization_id=cri_wiki_course_refs.organization_id and v.course_id=cri_wiki_course_refs.course_id and v.course_version=cri_wiki_course_refs.course_version and v.status<>'archived' and c->>'id'=cri_wiki_course_refs.concept_id));
alter table public.cri_course_progress add column edition_id uuid references public.cri_course_editions(id) on delete cascade;
alter table public.cri_course_progress add column scope_id uuid generated always as (coalesce(edition_id,version_id)) stored;
alter table public.cri_course_progress drop constraint cri_course_progress_pkey;
alter table public.cri_course_progress add primary key(version_id,user_id,scope_id,kind);
grant insert(edition_id) on public.cri_course_progress to authenticated;
drop policy course_progress_read on public.cri_course_progress;
drop policy course_progress_insert on public.cri_course_progress;
drop policy course_progress_update on public.cri_course_progress;
create policy course_progress_read on public.cri_course_progress for select to authenticated using(user_id=auth.uid() and cri_schedule_private.progress_access(version_id,edition_id));
create policy course_progress_insert on public.cri_course_progress for insert to authenticated with check(user_id=auth.uid() and revision=1 and cri_schedule_private.progress_access(version_id,edition_id));
create policy course_progress_update on public.cri_course_progress for update to authenticated using(user_id=auth.uid() and cri_schedule_private.progress_access(version_id,edition_id)) with check(user_id=auth.uid() and cri_schedule_private.progress_access(version_id,edition_id));

create table public.cri_course_invitations (
 id uuid primary key default gen_random_uuid(),course_uid uuid not null references public.cri_courses(id) on delete cascade,
 edition_id uuid references public.cri_course_editions(id) on delete cascade,kind text not null check(kind in ('learner','collaborator')),
 recipient_email text not null check(length(recipient_email) between 3 and 254 and recipient_email=lower(btrim(recipient_email))),invited_by uuid not null references auth.users(id),
 course_label text not null,edition_label text,organization_label text not null,teacher_label text not null,
 status text not null default 'pending' check(status in ('pending','accepted','revoked')),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '7 days',accepted_by uuid references auth.users(id),accepted_at timestamptz,
 check ((kind='learner')=(edition_id is not null)),check ((status='accepted')=(accepted_by is not null and accepted_at is not null)));
create unique index cri_course_invite_pending_key on public.cri_course_invitations(course_uid,coalesce(edition_id,course_uid),kind,recipient_email) where status='pending';
create index cri_course_invite_email_idx on public.cri_course_invitations(recipient_email,status);
create index cri_course_invite_edition_idx on public.cri_course_invitations(edition_id);
alter table public.cri_course_invitations enable row level security;
revoke all on public.cri_course_invitations from public,anon,authenticated;
grant select on public.cri_course_invitations to authenticated;
create function cri_schedule_private.verified_email() returns text language sql stable security definer set search_path='' as $$
 select lower(btrim(u.email)) from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and (auth.jwt()->>'is_anonymous')='false'
$$;
revoke all on function cri_schedule_private.verified_email() from public,anon;
grant execute on function cri_schedule_private.verified_email() to authenticated;
create policy course_invite_read on public.cri_course_invitations for select to authenticated using(recipient_email=cri_schedule_private.verified_email() or exists(select 1 from public.cri_courses c where c.id=course_uid and cri_schedule_private.course_staff(c.organization_id,c.course_id,true)));
create function cri_schedule_private.invite_course(p_course uuid,p_edition uuid,p_email text,p_kind text) returns uuid language plpgsql security definer set search_path='' as $$
declare c public.cri_courses; e public.cri_course_editions; v public.cri_course_versions; label text; orgname text; teachername text; invite uuid; target text:=lower(btrim(p_email));
begin
 select * into c from public.cri_courses where id=p_course;
 if not found or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) or cri_schedule_private.verified_email() is null then raise exception 'invite_forbidden' using errcode='42501';end if;
 if target is null or length(target)>254 or target !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or p_kind is null or p_kind not in ('learner','collaborator') or ((p_kind='learner')<>(p_edition is not null)) or target=cri_schedule_private.verified_email() then raise exception 'invite_invalid' using errcode='22023';end if;
 if p_kind='learner' then
  select * into e from public.cri_course_editions where id=p_edition and organization_id=c.organization_id and course_id=c.course_id;
  if not found then raise exception 'invite_forbidden' using errcode='42501';end if;
  select * into v from public.cri_course_versions where organization_id=c.organization_id and course_id=c.course_id and course_version=e.course_version and status='published';
  if not found then raise exception 'invite_forbidden' using errcode='42501';end if;
 else
  select * into v from public.cri_course_versions where organization_id=c.organization_id and course_id=c.course_id and status<>'archived' order by course_version desc limit 1;
 end if;
 select coalesce(nullif(v.title->>'it',''),nullif(d.payload->'title'->>'it',''),c.course_id) into label from public.cri_courses x left join public.cri_course_drafts d on d.organization_id=x.organization_id and d.course_id=x.course_id where x.id=c.id;
 select name into orgname from public.cri_organizations where id=c.organization_id;
 select coalesce(nullif(p.display_name,''),'Docente') into teachername from auth.users u left join public.cri_profiles p on p.user_id=u.id where u.id=c.owner_id;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(c.id::text,0));
 update public.cri_course_invitations set status='revoked' where course_uid=c.id and edition_id is not distinct from p_edition and kind=p_kind and recipient_email=target and status='pending';
 insert into public.cri_course_invitations(course_uid,edition_id,kind,recipient_email,invited_by,course_label,edition_label,organization_label,teacher_label)
 values(c.id,p_edition,p_kind,target,auth.uid(),left(label,250),e.title,left(orgname,250),left(teachername,250)) returning id into invite;
 return invite;
end $$;
create function cri_schedule_private.accept_course_invite(p_invite uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare i public.cri_course_invitations; c public.cri_courses; e public.cri_course_editions; u uuid:=auth.uid();
begin
 select * into i from public.cri_course_invitations where id=p_invite for update;
 if not found or cri_schedule_private.verified_email() is distinct from i.recipient_email or i.status<>'pending' or i.expires_at<=now() then raise exception 'invite_unavailable' using errcode='42501';end if;
 select * into c from public.cri_courses where id=i.course_uid;
 if not found or not cri_schedule_private.staff_for(c.organization_id,c.course_id,c.owner_id,true) or i.invited_by<>c.owner_id then raise exception 'invite_unavailable' using errcode='42501';end if;
 if i.kind='learner' then
  if not cri_schedule_private.member(c.organization_id,array['learner']) then raise exception 'committee_membership_required' using errcode='42501';end if;
  select * into e from public.cri_course_editions where id=i.edition_id and organization_id=c.organization_id and course_id=c.course_id;
  if not found or not exists(select 1 from public.cri_course_versions v where v.organization_id=c.organization_id and v.course_id=c.course_id and v.course_version=e.course_version and v.status='published') then raise exception 'invite_unavailable' using errcode='42501';end if;
  insert into public.cri_course_enrollments(edition_id,user_id) values(e.id,u) on conflict do nothing;
 else
  if not cri_schedule_private.member(c.organization_id,array['teacher','admin']) or u=c.owner_id then raise exception 'committee_membership_required' using errcode='42501';end if;
  insert into public.cri_course_collaborators(course_uid,user_id) values(c.id,u) on conflict do nothing;
 end if;
 update public.cri_course_invitations set status='accepted',accepted_by=u,accepted_at=now() where id=i.id;
 return c.id;
end $$;
create function cri_schedule_private.revoke_course_invite(p_invite uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare i public.cri_course_invitations; c public.cri_courses;
begin
 select * into i from public.cri_course_invitations where id=p_invite for update;
 if not found or i.status<>'pending' then raise exception 'invite_unavailable' using errcode='42501';end if;
 select * into c from public.cri_courses where id=i.course_uid;
 if not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) and cri_schedule_private.verified_email() is distinct from i.recipient_email then raise exception 'invite_forbidden' using errcode='42501';end if;
 update public.cri_course_invitations set status='revoked' where id=i.id;return true;
end $$;
create function cri_schedule_private.remove_course_collaborator(p_course uuid,p_user uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;
begin
 select * into c from public.cri_courses where id=p_course;
 if not found or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'course_forbidden' using errcode='42501';end if;
 delete from public.cri_course_collaborators where course_uid=c.id and user_id=p_user;return found;
end $$;
create function cri_schedule_private.set_course_type(p_course uuid,p_type text) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;
begin
 select * into c from public.cri_courses where id=p_course;
 if not found or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'course_forbidden' using errcode='42501';end if;
 update public.cri_courses set type_code=p_type where id=c.id;return true;
end $$;
create function public.cri_course_invite(p_course uuid,p_edition uuid,p_email text,p_kind text) returns uuid language sql set search_path='' as $$ select cri_schedule_private.invite_course(p_course,p_edition,p_email,p_kind) $$;
create function public.cri_course_invite_accept(p_invite uuid) returns uuid language sql set search_path='' as $$ select cri_schedule_private.accept_course_invite(p_invite) $$;
create function public.cri_course_invite_revoke(p_invite uuid) returns boolean language sql set search_path='' as $$ select cri_schedule_private.revoke_course_invite(p_invite) $$;
create function public.cri_course_collaborator_remove(p_course uuid,p_user uuid) returns boolean language sql set search_path='' as $$ select cri_schedule_private.remove_course_collaborator(p_course,p_user) $$;
create function public.cri_course_set_type(p_course uuid,p_type text) returns boolean language sql set search_path='' as $$ select cri_schedule_private.set_course_type(p_course,p_type) $$;
revoke all on function cri_schedule_private.invite_course(uuid,uuid,text,text),cri_schedule_private.accept_course_invite(uuid),cri_schedule_private.revoke_course_invite(uuid),cri_schedule_private.remove_course_collaborator(uuid,uuid),cri_schedule_private.set_course_type(uuid,text),public.cri_course_invite(uuid,uuid,text,text),public.cri_course_invite_accept(uuid),public.cri_course_invite_revoke(uuid),public.cri_course_collaborator_remove(uuid,uuid),public.cri_course_set_type(uuid,text) from public,anon;
grant execute on function cri_schedule_private.invite_course(uuid,uuid,text,text),cri_schedule_private.accept_course_invite(uuid),cri_schedule_private.revoke_course_invite(uuid),cri_schedule_private.remove_course_collaborator(uuid,uuid),cri_schedule_private.set_course_type(uuid,text),public.cri_course_invite(uuid,uuid,text,text),public.cri_course_invite_accept(uuid),public.cri_course_invite_revoke(uuid),public.cri_course_collaborator_remove(uuid,uuid),public.cri_course_set_type(uuid,text) to authenticated;
comment on table public.cri_courses is 'Teacher-owned identity; the type label is not an authorization key. Administrative review access is limited to submitted review snapshots.';
comment on table public.cri_course_invitations is 'In-app email-bound invitations. No email delivery or committee enrollment is implied.';
