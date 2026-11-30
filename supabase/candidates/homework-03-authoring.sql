-- HW-04 candidate authorization, editorial lifecycle and assignment materialization.
alter table cri_homework_private.documents add column review_note text not null default '' check(length(review_note)<=2000);

create function cri_homework_private.deny() returns void language plpgsql set search_path='' as $$
begin raise exception using errcode='42501',message='not-authorized';end $$;
create function cri_homework_private.conflict() returns void language plpgsql set search_path='' as $$
begin raise exception using errcode='40001',message='revision-conflict';end $$;
create function cri_homework_private.is_staff(p_edition uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from cri_homework_private.staff s join public.cri_course_editions e on e.id=s.edition_id
 where s.edition_id=p_edition and s.user_id=(select auth.uid()) and s.active and cri_schedule_private.member(e.organization_id,array['teacher']))
$$;
create function cri_homework_private.is_learner(p_edition uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.uid())=p_user and exists(select 1 from public.cri_course_editions e join public.cri_course_enrollments n on n.edition_id=e.id
 where e.id=p_edition and n.user_id=p_user and cri_schedule_private.member(e.organization_id,array['learner']))
$$;
create function cri_homework_private.can_author(p_doc cri_homework_private.documents) returns boolean language sql stable security definer set search_path='' as $$
 select p_doc.owner_id=(select auth.uid()) and exists(select 1 from public.cri_course_editions e
 where e.organization_id=p_doc.organization_id and e.course_id=p_doc.course_id and e.course_version=p_doc.course_version and cri_homework_private.is_staff(e.id))
$$;
create function cri_homework_private.record_audit(p_action text,p_object uuid,p_details jsonb default '{}') returns void language sql set search_path='' as $$
 insert into cri_homework_private.audit(actor_id,action,object_id,details) values((select auth.uid()),p_action,p_object,p_details)
$$;
create function cri_homework_private.staff_set(p_edition uuid,p_user uuid,p_active boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.cri_course_editions%rowtype;
begin
 select * into e from public.cri_course_editions where id=p_edition;
 if not found or cri_schedule_private.member(e.organization_id,array['admin']) is distinct from true then perform cri_homework_private.deny();end if;
 perform cri_homework_private.require(p_user is not null and p_active is not null,'invalid-staff');
 if p_active and not exists(select 1 from public.cri_memberships m where m.organization_id=e.organization_id and m.user_id=p_user and m.role='teacher' and m.active) then perform cri_homework_private.deny();end if;
 if not p_active and not exists(select 1 from cri_homework_private.staff where edition_id=p_edition and user_id=p_user) then perform cri_homework_private.deny();end if;
 insert into cri_homework_private.staff(edition_id,user_id,active,granted_by) values(p_edition,p_user,p_active,(select auth.uid()))
 on conflict(edition_id,user_id) do update set active=excluded.active,granted_by=excluded.granted_by,changed_at=clock_timestamp();
 perform cri_homework_private.record_audit(case when p_active then 'staff-granted' else 'staff-revoked' end,p_edition,jsonb_build_object('target',p_user));
 return jsonb_build_object('editionId',p_edition,'userId',p_user,'active',p_active);
end $$;
create function cri_homework_private.staff_editions(p_course text,p_course_version integer) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'organizationId',e.organization_id) order by e.title,e.id),'[]'::jsonb)
 from public.cri_course_editions e where e.course_id=p_course and e.course_version=p_course_version and cri_homework_private.is_staff(e.id)
$$;
create function cri_homework_private.document_create(p_edition uuid,p_draft jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.cri_course_editions%rowtype;d cri_homework_private.documents%rowtype;clean jsonb;
begin
 if not cri_homework_private.is_staff(p_edition) then perform cri_homework_private.deny();end if;
 select * into strict e from public.cri_course_editions where id=p_edition;
 clean:=cri_homework_private.canonical_draft(p_draft,e.course_id);
 insert into cri_homework_private.documents(organization_id,course_id,course_version,owner_id,draft) values(e.organization_id,e.course_id,e.course_version,(select auth.uid()),clean) on conflict do nothing returning * into d;
 if not found then
  select * into d from cri_homework_private.documents where organization_id=e.organization_id and course_id=e.course_id and course_version=e.course_version and owner_id=(select auth.uid()) and draft->>'id'=clean->>'id';
  if not found or d.state<>'DRAFT' or d.draft is distinct from clean then perform cri_homework_private.conflict();end if;
  return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);
 end if;
 perform cri_homework_private.record_audit('document-created',d.id);
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);
end $$;
create function cri_homework_private.document_save(p_document uuid,p_expected integer,p_draft jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare d cri_homework_private.documents%rowtype;clean jsonb;
begin
 select * into d from cri_homework_private.documents where id=p_document for update;
 if not found or cri_homework_private.can_author(d) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is null or p_expected<1 then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(p_draft->>'id'=d.draft->>'id','document-identity');
 clean:=cri_homework_private.canonical_draft(p_draft,d.course_id);
 if d.state='DRAFT' and p_expected=d.revision-1 and d.draft=clean then return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);end if;
 if p_expected is distinct from d.revision or d.state not in ('DRAFT','PUBLISHED') then perform cri_homework_private.conflict();end if;
 update cri_homework_private.documents set draft=clean,state='DRAFT',revision=revision+1,review_note='',updated_at=clock_timestamp() where id=p_document returning * into d;
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);
end $$;
create function cri_homework_private.document_get(p_document uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d cri_homework_private.documents%rowtype;
begin
 select * into d from cri_homework_private.documents where id=p_document;
 if not found or (cri_homework_private.can_author(d) or (d.state='IN_REVIEW' and d.owner_id<>(select auth.uid()) and cri_schedule_private.member(d.organization_id,array['reviewer']))) is distinct from true then perform cri_homework_private.deny();end if;
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state,'draft',d.draft,'reviewNote',d.review_note,'canEdit',cri_homework_private.can_author(d),'canReview',d.state='IN_REVIEW' and d.owner_id<>(select auth.uid()) and cri_schedule_private.member(d.organization_id,array['reviewer']));
end $$;
create function cri_homework_private.document_list(p_course text,p_course_version integer) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'title',d.draft->>'title','revision',d.revision,'state',d.state,'organizationId',d.organization_id,'canEdit',cri_homework_private.can_author(d)) order by d.updated_at desc,d.id),'[]'::jsonb)
 from (select d0.* from cri_homework_private.documents d0 where d0.course_id=p_course and d0.course_version=p_course_version and (cri_homework_private.can_author(d0) or (d0.state='IN_REVIEW' and d0.owner_id<>(select auth.uid()) and cri_schedule_private.member(d0.organization_id,array['reviewer']))) order by d0.updated_at desc,d0.id limit 500) d
$$;
create function cri_homework_private.document_request_review(p_document uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare d cri_homework_private.documents%rowtype;
begin
 select * into d from cri_homework_private.documents where id=p_document for update;
 if not found or cri_homework_private.can_author(d) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from d.revision or d.state<>'DRAFT' then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.project_document(d.draft,d.course_id);
 update cri_homework_private.documents set state='IN_REVIEW',revision=revision+1,updated_at=clock_timestamp() where id=p_document returning * into d;
 perform cri_homework_private.record_audit('review-requested',d.id);
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);
end $$;
create function cri_homework_private.document_decide(p_document uuid,p_expected integer,p_approve boolean,p_note text) returns jsonb language plpgsql security definer set search_path='' as $$
declare d cri_homework_private.documents%rowtype;v cri_homework_private.versions%rowtype;learner jsonb;next_version integer;
begin
 select * into d from cri_homework_private.documents where id=p_document for update;
 if not found or d.owner_id=(select auth.uid()) or cri_schedule_private.member(d.organization_id,array['reviewer']) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from d.revision or d.state<>'IN_REVIEW' then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(p_approve is not null and p_note is not null and length(p_note)<=2000 and (p_approve or length(btrim(p_note))>0),'invalid-review');
 if p_approve then
  learner:=cri_homework_private.project_document(d.draft,d.course_id);
  select coalesce(max(version),0)+1 into next_version from cri_homework_private.versions where document_id=d.id;
  insert into cri_homework_private.versions(document_id,version,learner_document,approved_by) values(d.id,next_version,learner,(select auth.uid())) returning * into v;
  insert into cri_homework_private.version_secrets(version_id,authored_document) values(v.id,d.draft);
 end if;
 update cri_homework_private.documents set state=case when p_approve then 'PUBLISHED' else 'DRAFT' end,revision=revision+1,review_note=p_note,updated_at=clock_timestamp() where id=p_document returning * into d;
 perform cri_homework_private.record_audit(case when p_approve then 'version-published' else 'review-rejected' end,d.id,jsonb_build_object('versionId',v.id));
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state,'versionId',v.id,'version',v.version);
end $$;
create function cri_homework_private.versions_list(p_edition uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not cri_homework_private.is_staff(p_edition) then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'documentId',d.id,'version',v.version,'title',v.learner_document->>'title','publishedAt',v.published_at) order by v.published_at desc,v.id),'[]'::jsonb) into result
 from cri_homework_private.versions v join cri_homework_private.documents d on d.id=v.document_id join public.cri_course_editions e on e.id=p_edition and e.organization_id=d.organization_id and e.course_id=d.course_id and e.course_version=d.course_version
 where not v.withdrawn and d.state<>'ARCHIVED';
 return result;
end $$;
create function cri_homework_private.assignment_create(p_edition uuid,p_version uuid,p_event uuid,p_recipients uuid[],p_available timestamptz,p_due timestamptz,p_allow_late boolean,p_late_until timestamptz,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.cri_course_editions%rowtype;a cri_homework_private.assignments%rowtype;req jsonb;avail timestamptz;targets uuid[];n integer;
begin
 if not cri_homework_private.is_staff(p_edition) then perform cri_homework_private.deny();end if;
 select * into strict e from public.cri_course_editions where id=p_edition;
 if not exists(select 1 from cri_homework_private.versions v join cri_homework_private.documents d on d.id=v.document_id where v.id=p_version and not v.withdrawn and d.state<>'ARCHIVED' and d.organization_id=e.organization_id and d.course_id=e.course_id and d.course_version=e.course_version) then perform cri_homework_private.deny();end if;
 if p_event is not null and not exists(select 1 from public.cri_calendar_events where id=p_event and edition_id=p_edition) then perform cri_homework_private.deny();end if;
 perform cri_homework_private.require(p_request is not null and p_allow_late is not null,'invalid-assignment');
 req:=jsonb_build_object('edition',p_edition,'version',p_version,'event',p_event,'recipients',p_recipients,'available',p_available,'due',p_due,'allowLate',p_allow_late,'lateUntil',p_late_until);
 select * into a from cri_homework_private.assignments where created_by=(select auth.uid()) and request_id=p_request;
 if found then
  if a.request_payload is distinct from req then perform cri_homework_private.conflict();end if;
  return jsonb_build_object('id',a.id,'revision',a.revision,'recipients',(select count(*) from cri_homework_private.recipients r where r.assignment_id=a.id));
 end if;
 avail:=coalesce(p_available,clock_timestamp());
 perform cri_homework_private.require(isfinite(avail) and (p_due is null or isfinite(p_due) and p_due>=avail) and (p_late_until is null or p_allow_late and p_due is not null and isfinite(p_late_until) and p_late_until>=p_due),'invalid-dates');
 if p_recipients is not null then
  perform cri_homework_private.require(cardinality(p_recipients) between 1 and 500 and array_position(p_recipients,null) is null and cardinality(p_recipients)=(select count(distinct x) from unnest(p_recipients) x),'invalid-recipients');
 end if;
 select array_agg(n.user_id order by n.user_id) into targets
 from public.cri_course_enrollments n join public.cri_memberships m on m.user_id=n.user_id and m.organization_id=e.organization_id and m.role='learner' and m.active
 where n.edition_id=p_edition and (p_recipients is null or n.user_id=any(p_recipients));
 perform cri_homework_private.require(coalesce(cardinality(targets),0) between 1 and 500 and (p_recipients is null or cardinality(targets)=cardinality(p_recipients)),'invalid-recipients');
 insert into cri_homework_private.assignments(edition_id,version_id,event_id,created_by,request_id,request_payload,available_at,due_at,allow_late,late_until)
 values(p_edition,p_version,p_event,(select auth.uid()),p_request,req,avail,p_due,p_allow_late,p_late_until)
 on conflict(created_by,request_id) do nothing returning * into a;
 if not found then
  select * into strict a from cri_homework_private.assignments where created_by=(select auth.uid()) and request_id=p_request;
  if a.request_payload is distinct from req then perform cri_homework_private.conflict();end if;
  return jsonb_build_object('id',a.id,'revision',a.revision,'recipients',(select count(*) from cri_homework_private.recipients r where r.assignment_id=a.id));
 end if;
 insert into cri_homework_private.recipients(assignment_id,learner_id) select a.id,x from unnest(targets) x;
 get diagnostics n=row_count;
 perform cri_homework_private.record_audit('assignment-created',a.id,jsonb_build_object('recipientCount',n,'versionId',p_version));
 return jsonb_build_object('id',a.id,'revision',a.revision,'recipients',n);
end $$;

create function cri_homework_private.staff_candidates(p_edition uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.cri_course_editions%rowtype;result jsonb;
begin
 select * into e from public.cri_course_editions where id=p_edition;
 if not found or cri_schedule_private.member(e.organization_id,array['admin']) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id,'displayName',coalesce(nullif(p.display_name,''),m.user_id::text),'active',coalesce(s.active,false)) order by coalesce(p.display_name,''),m.user_id),'[]'::jsonb) into result
 from public.cri_memberships m left join public.cri_profiles p on p.user_id=m.user_id left join cri_homework_private.staff s on s.edition_id=e.id and s.user_id=m.user_id
 where m.organization_id=e.organization_id and m.role='teacher' and m.active;
 return result;
end $$;
