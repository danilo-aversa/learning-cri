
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
