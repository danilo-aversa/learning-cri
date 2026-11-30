
alter table public.cri_courses add column archived_at timestamptz;
alter table cri_live_private.sessions add column course_version_id uuid references public.cri_course_versions(id) on delete cascade;
create index cri_live_sessions_course_version_idx on cri_live_private.sessions(course_version_id);
create function cri_schedule_private.active_course_staff(org uuid,key text) returns boolean language sql security definer set search_path='' as $$
 select cri_schedule_private.course_staff(org,key) and exists(select 1 from public.cri_courses c where c.organization_id=org and c.course_id=key and c.archived_at is null)
$$;
revoke all on function cri_schedule_private.active_course_staff(uuid,text) from public,anon;
grant execute on function cri_schedule_private.active_course_staff(uuid,text) to authenticated;
drop policy edition_insert on public.cri_course_editions;
create policy edition_insert on public.cri_course_editions for insert to authenticated with check(cri_schedule_private.active_course_staff(organization_id,course_id) and exists(select 1 from public.cri_course_versions v where v.organization_id=cri_course_editions.organization_id and v.course_id=cri_course_editions.course_id and v.course_version=cri_course_editions.course_version and v.status='published'));
drop policy course_draft_update on public.cri_course_drafts;
create policy course_draft_update on public.cri_course_drafts for update to authenticated using(cri_schedule_private.active_course_staff(organization_id,course_id)) with check(cri_schedule_private.active_course_staff(organization_id,course_id));
drop policy course_review_insert on public.cri_course_reviews;
create policy course_review_insert on public.cri_course_reviews for insert to authenticated with check(status='submitted' and submitted_by=auth.uid() and cri_schedule_private.active_course_staff(organization_id,course_id));
create function cri_schedule_private.archive_course(p_course uuid,p_archive boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.cri_courses;
begin
 select * into c from public.cri_courses where id=p_course for update;
 if not found or p_archive is null or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) then raise exception 'course_forbidden' using errcode='42501';end if;
 if p_archive and exists(select 1 from public.cri_course_reviews r where r.organization_id=c.organization_id and r.course_id=c.course_id and r.status in ('submitted','approved')) then raise exception 'course_under_review' using errcode='55000';end if;
 update public.cri_courses set archived_at=case when p_archive then coalesce(archived_at,now()) else null end where id=c.id;
 if p_archive then update public.cri_course_invitations set status='revoked' where course_uid=c.id and status='pending';end if;
 return true;
end $$;
create function cri_schedule_private.personal_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'organization_id',c.organization_id,'course_id',c.course_id,'type_code',c.type_code,'archived',c.archived_at is not null,'staff',cri_schedule_private.course_staff(c.organization_id,c.course_id),'owner',cri_schedule_private.course_staff(c.organization_id,c.course_id,true),'teacher_name',coalesce(nullif(p.display_name,''),'Docente '||left(c.owner_id::text,8)),'organization_name',o.name) order by c.created_at desc,c.id),'[]'::jsonb)
 from public.cri_courses c join public.cri_organizations o on o.id=c.organization_id left join public.cri_profiles p on p.user_id=c.owner_id
 where cri_schedule_private.verified_email() is not null and (cri_schedule_private.course_staff(c.organization_id,c.course_id) or exists(select 1 from public.cri_course_versions v where v.organization_id=c.organization_id and v.course_id=c.course_id and cri_schedule_private.version_access(v.id)))
$$;
create function cri_schedule_private.course_scope(p_version uuid,p_edition uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('course_uid',c.id,'organization',c.organization_id,'status',v.status,'staff',c.archived_at is null and cri_schedule_private.course_staff(c.organization_id,c.course_id),'owner',cri_schedule_private.course_staff(c.organization_id,c.course_id,true),'archived',c.archived_at is not null,'edition',p_edition,'edition_title',e.title)
 from public.cri_course_versions v join public.cri_courses c on c.organization_id=v.organization_id and c.course_id=v.course_id left join public.cri_course_editions e on e.id=p_edition
 where v.id=p_version and cri_schedule_private.verified_email() is not null and cri_schedule_private.progress_access(p_version,p_edition)
$$;
create function public.cri_course_personal_catalog() returns jsonb language sql set search_path='' as $$select cri_schedule_private.personal_catalog()$$;
create function public.cri_course_access_scope(p_version uuid,p_edition uuid default null) returns jsonb language sql set search_path='' as $$select cri_schedule_private.course_scope(p_version,p_edition)$$;
create function public.cri_course_archive(p_course uuid,p_archive boolean) returns boolean language sql set search_path='' as $$select cri_schedule_private.archive_course(p_course,p_archive)$$;
revoke all on function cri_schedule_private.archive_course(uuid,boolean),cri_schedule_private.personal_catalog(),cri_schedule_private.course_scope(uuid,uuid),public.cri_course_personal_catalog(),public.cri_course_access_scope(uuid,uuid),public.cri_course_archive(uuid,boolean) from public,anon;
grant execute on function cri_schedule_private.archive_course(uuid,boolean),cri_schedule_private.personal_catalog(),cri_schedule_private.course_scope(uuid,uuid),public.cri_course_personal_catalog(),public.cri_course_access_scope(uuid,uuid),public.cri_course_archive(uuid,boolean) to authenticated;
CREATE OR REPLACE FUNCTION cri_schedule_private.invite_course(p_course uuid, p_edition uuid, p_email text, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.cri_courses; e public.cri_course_editions; v public.cri_course_versions; label text; orgname text; teachername text; invite uuid; target text:=lower(btrim(p_email));
begin
 select * into c from public.cri_courses where id=p_course for update;
 if not found or c.archived_at is not null or not cri_schedule_private.course_staff(c.organization_id,c.course_id,true) or cri_schedule_private.verified_email() is null then raise exception 'invite_forbidden' using errcode='42501';end if;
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
end $function$
;
CREATE OR REPLACE FUNCTION cri_schedule_private.accept_course_invite(p_invite uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i public.cri_course_invitations; c public.cri_courses; e public.cri_course_editions; u uuid:=auth.uid();
begin
 select * into i from public.cri_course_invitations where id=p_invite for update;
 if not found or cri_schedule_private.verified_email() is distinct from i.recipient_email or i.status<>'pending' or i.expires_at<=now() then raise exception 'invite_unavailable' using errcode='42501';end if;
 select * into c from public.cri_courses where id=i.course_uid;
 if not found or c.archived_at is not null or not cri_schedule_private.staff_for(c.organization_id,c.course_id,c.owner_id,true) or i.invited_by<>c.owner_id then raise exception 'invite_unavailable' using errcode='42501';end if;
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
end $function$
;
CREATE OR REPLACE FUNCTION cri_live_private.teacher(a text, sid uuid, d jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); asid uuid; oid uuid; s cri_live_private.sessions; h bytea; n integer; course_version uuid;
begin
 if u is null or ((select auth.jwt())->>'is_anonymous') is distinct from 'false' then raise exception 'forbidden' using errcode='42501';end if;
 asid:=((select auth.jwt())->>'session_id')::uuid;
 if not exists(select 1 from auth.sessions where id=asid and user_id=u and (not_after is null or not_after>now())) then raise exception 'forbidden' using errcode='42501';end if;
 if d is null or jsonb_typeof(d)<>'object' or pg_column_size(d)>2048 then raise exception 'invalid data';end if;
 if a='organizations' then return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name) order by o.name) from public.cri_organizations o where exists(select 1 from public.cri_memberships m where m.organization_id=o.id and m.user_id=u and m.active and m.role in ('admin','teacher'))),'[]'::jsonb);end if;
 if a='start' then
   oid:=(d->>'organization')::uuid;n:=(d->>'count')::integer;
   if not exists(select 1 from public.cri_memberships where user_id=u and organization_id=oid and active and role in ('admin','teacher')) then raise exception 'forbidden' using errcode='42501';end if;
   course_version:=nullif(d->>'course_version_id','')::uuid;
   if course_version is not null and not exists(select 1 from public.cri_course_versions v join public.cri_courses c on c.organization_id=v.organization_id and c.course_id=v.course_id where v.id=course_version and v.organization_id=oid and v.status<>'archived' and c.archived_at is null and cri_schedule_private.course_staff(v.organization_id,v.course_id)) then raise exception 'course_forbidden' using errcode='42501';end if;
   if n is null or n<1 or n>1000 then raise exception 'invalid frame count';end if;
   perform pg_advisory_xact_lock(hashtextextended(u::text,0));
   if exists(select 1 from cri_live_private.sessions where owner_id=u and cri_live_private.valid_session(sessions)) and coalesce(d->'replace','false'::jsonb) <> 'true'::jsonb then raise exception 'session already active' using errcode='23505';end if;
   delete from cri_live_private.sessions where owner_id=u;
   insert into cri_live_private.sessions(owner_id,auth_session,organization_id,frame_count,course_version_id) values(u,asid,oid,n,course_version) returning * into s;
   return cri_live_private.snapshot(s);
 end if;
 select * into s from cri_live_private.sessions where id=sid and owner_id=u and auth_session=asid for update;
 if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
 if a='state' then
   -- Keep the phone usable during short reconnects, but never let it prolong an abandoned teacher session.
   if s.teacher_seen_at<clock_timestamp()-interval '10 seconds' then update cri_live_private.sessions set teacher_seen_at=clock_timestamp() where id=s.id returning * into s;end if;
   return cri_live_private.snapshot(s);
 end if;
 if a='pair' then h:=cri_live_private.token_hash(d->>'token');if h is null then raise exception 'invalid token';end if;s.pair_hash:=h;s.pair_expires:=clock_timestamp()+interval '2 minutes';s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 elsif a='approve' then if s.phone_status<>'pending' or s.pair_expires is null or s.pair_expires<=clock_timestamp() or (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale pairing' using errcode='40001';end if;s.phone_status:='approved';s.pair_expires:=null;s.revision:=s.revision+1;
 elsif a='revoke' then s.pair_hash:=null;s.pair_expires:=null;s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 elsif a='end' then s.closed:=true;s.pair_hash:=null;s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 else s:=cri_live_private.transition(s,a,d);
 end if;
 update cri_live_private.sessions set frame_index=s.frame_index,revision=s.revision,revealed=s.revealed,blank=s.blank,pause_until=s.pause_until,pause_minutes=s.pause_minutes,timer_started=s.timer_started,timer_seconds=s.timer_seconds,closed=s.closed,pair_hash=s.pair_hash,pair_expires=s.pair_expires,phone_hash=s.phone_hash,phone_status=s.phone_status,pointer_x=s.pointer_x,pointer_y=s.pointer_y,pointer_until=s.pointer_until,last_pointer=s.last_pointer where id=s.id;
 return cri_live_private.snapshot(s);
end $function$
;
CREATE OR REPLACE FUNCTION cri_live_private.valid_session(s cri_live_private.sessions)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select not s.closed and s.expires_at>now() and s.teacher_seen_at>now()-interval '60 seconds'
 and exists(select 1 from auth.sessions a where a.id=s.auth_session and a.user_id=s.owner_id and (a.not_after is null or a.not_after>now()))
 and exists(select 1 from public.cri_memberships m where m.user_id=s.owner_id and m.organization_id=s.organization_id and m.active and m.role in ('admin','teacher'))
 and (s.course_version_id is null or exists(select 1 from public.cri_course_versions v join public.cri_courses c on c.organization_id=v.organization_id and c.course_id=v.course_id where v.id=s.course_version_id and v.organization_id=s.organization_id and v.status<>'archived' and c.archived_at is null and cri_schedule_private.staff_for(v.organization_id,v.course_id,s.owner_id,false)))
$function$
;

-- Prevent creating a new draft for an archived existing course.
drop policy course_draft_create on public.cri_course_drafts;
create policy course_draft_create on public.cri_course_drafts for insert to authenticated with check(created_by=auth.uid() and revision=1 and cri_schedule_private.active_course_staff(organization_id,course_id) and ((base_version_id is null and not exists(select 1 from public.cri_course_versions v where v.organization_id=cri_course_drafts.organization_id and v.course_id=cri_course_drafts.course_id)) or (base_version_id is not null and exists(select 1 from public.cri_course_versions v where v.id=cri_course_drafts.base_version_id and v.organization_id=cri_course_drafts.organization_id and v.course_id=cri_course_drafts.course_id and v.status in ('published','draft')))));
