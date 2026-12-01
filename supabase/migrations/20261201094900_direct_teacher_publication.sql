-- DEC-023: direct publication. Historical review rows are receipts, not an approval gate.
-- No data is published by this migration. Apply only with the matching Edge/client candidate.
-- Service-role-only helper: verify actor membership and email without granting auth.users SELECT.
create function cri_schedule_private.direct_publication_actor(org uuid,key text,actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select cri_schedule_private.staff_for(org,key,actor)
   and exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null and u.email is not null)
   and exists(select 1 from public.cri_courses c where c.organization_id=org and c.course_id=key and c.archived_at is null)
$$;
revoke all on function cri_schedule_private.direct_publication_actor(uuid,text,uuid) from public,anon,authenticated;
grant execute on function cri_schedule_private.direct_publication_actor(uuid,text,uuid) to service_role;
CREATE OR REPLACE FUNCTION cri_schedule_private.course_review_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d public.cri_course_drafts; caller uuid:=auth.uid();
begin
 if tg_op='INSERT' then
  select * into d from public.cri_course_drafts where id=new.draft_id for update;
  if current_user='service_role' then caller:=new.submitted_by; end if;
  if not found or caller is null then raise exception 'review_forbidden' using errcode='42501';end if;
  if current_user='service_role' then
   if cri_schedule_private.direct_publication_actor(d.organization_id,d.course_id,caller) is distinct from true then raise exception 'review_forbidden' using errcode='42501';end if;
  elsif cri_schedule_private.active_course_staff(d.organization_id,d.course_id) is distinct from true then
   raise exception 'review_forbidden' using errcode='42501';
  end if;
  if d.revision is distinct from new.draft_revision then raise exception 'draft_revision_conflict' using errcode='40001';end if;
  new.organization_id:=d.organization_id;new.course_id:=d.course_id;new.payload:=d.payload;new.author_id:=d.created_by;new.submitted_by:=caller;
  new.status:='submitted';new.submitted_at:=now();
  return new;
 end if;
 if new.id is distinct from old.id or new.draft_id is distinct from old.draft_id or new.organization_id is distinct from old.organization_id or new.course_id is distinct from old.course_id or new.draft_revision is distinct from old.draft_revision or new.publication_scope is distinct from old.publication_scope or new.payload is distinct from old.payload or new.author_id is distinct from old.author_id or new.submitted_by is distinct from old.submitted_by or new.submitted_at is distinct from old.submitted_at then
  raise exception 'review_snapshot_immutable' using errcode='42501';
 end if;
 -- Promotion is possible only from the checked private publication function, not via a column update.
 if new.status='published' and old.status in ('submitted','approved') and current_user='service_role' then
  if new.release_id is null or new.published_by is null or new.published_at is null then raise exception 'publication_invalid' using errcode='42501';end if;
  return new;
 end if;
 if new.release_id is distinct from old.release_id or new.published_by is distinct from old.published_by or new.published_at is distinct from old.published_at then raise exception 'publication_forbidden' using errcode='42501';end if;
 if old.status='submitted' and new.status in ('approved','rejected') and caller is not null and caller<>old.submitted_by and caller<>old.author_id and cri_schedule_private.member(old.organization_id,array['admin','reviewer']) then
  new.reviewed_by:=caller;new.reviewed_at:=now();
 elsif old.status in ('submitted','approved') and new.status='withdrawn' and caller is not null and (caller=old.submitted_by or cri_schedule_private.member(old.organization_id,array['admin'])) then
  new.review_note:=old.review_note;
 else
  raise exception 'review_transition_forbidden' using errcode='42501';
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION cri_schedule_private.course_draft_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.id is distinct from old.id or new.organization_id is distinct from old.organization_id
 or new.course_id is distinct from old.course_id or new.base_version_id is distinct from old.base_version_id
 or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
 then raise exception 'draft_identity_immutable' using errcode='42501'; end if;
 if new.revision::bigint<>old.revision::bigint+1 then raise exception 'draft_revision_conflict' using errcode='40001';end if;
 -- Pending legacy snapshots are immutable but must no longer lock the working draft.
 -- Publication rechecks revision and exact payload under lock.
 new.updated_at:=pg_catalog.now();return new;
end $function$;

CREATE OR REPLACE FUNCTION public.cri_teacher_publish_direct(p_actor uuid, p_draft uuid, p_expected_revision integer, p_source jsonb, p_bundle jsonb, p_validator text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r public.cri_course_reviews; d public.cri_course_drafts; latest uuid; expected uuid; n integer; new_id uuid; u jsonb; pos integer:=0; count_units integer;
begin
 -- This grant is the capability boundary. No user JWT may execute it directly.
 if current_user<>'service_role' then raise exception 'trusted_publisher_required' using errcode='42501';end if;
 -- Only the trusted Edge validator can supply the release bundle. Scope the actor to this course.
 select * into d from public.cri_course_drafts where id=p_draft;
 if not found or cri_schedule_private.direct_publication_actor(d.organization_id,d.course_id,p_actor) is distinct from true
 then raise exception 'publication_forbidden' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(d.organization_id::text||':'||d.course_id,0));
 select * into d from public.cri_course_drafts where id=p_draft for update;
 if not found or cri_schedule_private.direct_publication_actor(d.organization_id,d.course_id,p_actor) is distinct from true
 then raise exception 'publication_forbidden' using errcode='42501';end if;
 if d.revision is distinct from p_expected_revision or d.payload is distinct from p_source then raise exception 'review_conflict' using errcode='40001';end if;
 select * into r from public.cri_course_reviews where draft_id=d.id and draft_revision=d.revision for update;
 if found then
  if r.payload is distinct from p_source or r.publication_scope<>'practice-only' then raise exception 'review_conflict' using errcode='40001';end if;
  if r.status='published' then return r.release_id;end if;
  if r.status not in ('submitted','approved') then raise exception 'review_conflict' using errcode='40001';end if;
 else
  insert into public.cri_course_reviews(draft_id,draft_revision,publication_scope,submitted_by)
    values(d.id,d.revision,'practice-only',p_actor) returning * into r;
 end if;
 if p_validator is null or length(p_validator) not between 1 and 120 or jsonb_typeof(p_bundle) is distinct from 'object' or octet_length(p_bundle::text)>4000000 or p_bundle->>'classification' is distinct from r.publication_scope or jsonb_typeof(p_bundle->'units') is distinct from 'array' then raise exception 'validation_required' using errcode='22023';end if;
 -- All visible releases are new versions; do not rewrite imported or historical rows.
 select v.id,v.course_version into latest,n from public.cri_course_versions v where v.organization_id=r.organization_id and v.course_id=r.course_id order by v.course_version desc limit 1;
 select cr.release_id into expected from public.cri_course_reviews cr where cr.draft_id=d.id and cr.status='published' order by cr.draft_revision desc limit 1;
 expected:=coalesce(expected,d.base_version_id);
 if latest is distinct from expected then raise exception 'base_version_conflict' using errcode='40001';end if;
 if coalesce(n,0)>=2147483647 then raise exception 'version_capacity' using errcode='22023';end if;
 n:=coalesce(n,0)+1;
 count_units:=jsonb_array_length(p_bundle->'units');
 if count_units not between 1 and 500 or p_bundle->'title' is distinct from r.payload->'title' or p_bundle->'description' is distinct from r.payload->'description' or p_bundle->'modules' is distinct from r.payload->'modules' then raise exception 'projection_mismatch' using errcode='22023';end if;
 -- The trusted validator provides exactly the normalized canonical package split into units.
 -- SQL independently verifies all lesson/reader identities, ordering, counts and source coverage.
 if jsonb_typeof(r.payload->'lessons') is distinct from 'array' or jsonb_array_length(r.payload->'lessons')<>count_units then raise exception 'projection_mismatch' using errcode='22023';end if;
 insert into public.cri_course_versions(organization_id,course_id,course_version,title,description,modules,unit_count,status)
 values(r.organization_id,r.course_id,n,p_bundle->'title',p_bundle->'description',p_bundle->'modules',count_units,'published') returning id into new_id;
 for u in select value from jsonb_array_elements(p_bundle->'units') loop
  pos:=pos+1;
  if u->>'lesson_id' is distinct from r.payload->'lessons'->(pos-1)->>'id'
   or u->'lesson'->>'id' is distinct from u->>'lesson_id'
   or u->'reader'->>'lessonId' is distinct from u->>'lesson_id'
   or u->'lesson' is distinct from r.payload->'lessons'->(pos-1)
   or u->'reader' is distinct from (case when r.payload ? 'readerLessons' then r.payload->'readerLessons'->(u->>'lesson_id') when r.payload ? 'readerPilots' then (select x from jsonb_array_elements(r.payload->'readerPilots') x where x->>'lessonId'=u->>'lesson_id') else r.payload->'readerPilot' end) then raise exception 'projection_mismatch' using errcode='22023';end if;
  insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources)
  values(new_id,pos,u->>'lesson_id',u->'lesson',u->'reader',u->'concepts',u->'questions',u->'sources');
 end loop;
 -- Compare all pool IDs with the reviewed snapshot. Require exact reviewed canonical objects, not just IDs; normalize before submitting a review.
 if (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from public.cri_course_units cu cross join lateral jsonb_array_elements(cu.questions) x where cu.version_id=new_id)
  is distinct from (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(r.payload->'questions') x)
 or (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from public.cri_course_units cu cross join lateral jsonb_array_elements(cu.concepts) x where cu.version_id=new_id)
  is distinct from (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(r.payload->'concepts') x)
 or (select coalesce(jsonb_agg(jsonb_build_array(x.key,x.value) order by x.key),'[]') from public.cri_course_units cu cross join lateral jsonb_each(cu.sources) x where cu.version_id=new_id)
  is distinct from (select coalesce(jsonb_agg(jsonb_build_array(x.key,x.value) order by x.key),'[]') from jsonb_each(r.payload->'sources') x)
 then raise exception 'projection_mismatch' using errcode='22023';end if;
 insert into cri_schedule_private.course_release_receipts(review_id,version_id,validator_version) values(r.id,new_id,p_validator);
 update public.cri_course_reviews set status='published',release_id=new_id,published_by=p_actor,published_at=now() where id=r.id;
 return new_id;
end $function$;

revoke all on function public.cri_teacher_publish_direct(uuid,uuid,integer,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.cri_teacher_publish_direct(uuid,uuid,integer,jsonb,jsonb,text) to service_role;
CREATE OR REPLACE FUNCTION cri_schedule_private.wiki_revision_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare editor boolean; reviewer boolean; administrator boolean; latest integer;
begin
 if tg_op='INSERT' then
  -- Serialize revisions of a canonical entry. No branch or overwrite of a published revision.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.entry_id::text,0));
  select coalesce(max(r.revision),0) into latest from public.cri_wiki_revisions r where r.entry_id=new.entry_id;
  if new.revision<>latest+1 or new.status<>'draft' then raise exception 'wiki_revision_conflict'; end if;
  return new;
 end if;
 -- Organization-level Wiki editors are the existing explicit authorization boundary.
 if new.id is distinct from old.id or new.entry_id is distinct from old.entry_id or new.organization_id is distinct from old.organization_id or new.revision is distinct from old.revision or new.created_by is distinct from old.created_by then raise exception 'wiki_immutable';end if;
 editor:=cri_schedule_private.member(old.organization_id,array['admin','teacher']);
 reviewer:=cri_schedule_private.member(old.organization_id,array['admin','reviewer']);
 administrator:=cri_schedule_private.member(old.organization_id,array['admin']);
 if old.status='published' then raise exception 'wiki_immutable'; end if;
 if new.payload is distinct from old.payload and not (old.status='draft' and new.status='draft' and editor) then raise exception 'wiki_content_locked'; end if;
 if new.status=old.status then
  if old.status<>'draft' or not editor then raise exception 'wiki_transition'; end if;
 elsif old.status in ('draft','submitted','approved') and new.status='published' and editor then
  new.published_by:=auth.uid();new.published_at:=now();
 elsif old.status in ('submitted','approved') and new.status='draft' and editor then
  new.reviewed_by:=null;new.reviewed_at:=null;
 else raise exception 'wiki_transition';
 end if;
 new.updated_at:=now();
 return new;
end $function$;

CREATE OR REPLACE FUNCTION cri_homework_private.document_publish(p_document uuid, p_expected integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d cri_homework_private.documents%rowtype;v cri_homework_private.versions%rowtype;learner jsonb;next_version integer;
begin
 select * into d from cri_homework_private.documents where id=p_document for update;
 if not found or cri_homework_private.can_author(d) is distinct from true then perform cri_homework_private.deny();end if;
 if d.state='PUBLISHED' and p_expected=d.revision-1 then
  select * into v from cri_homework_private.versions where document_id=d.id order by version desc limit 1;
  if not found then perform cri_homework_private.conflict();end if;
  return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state,'versionId',v.id,'version',v.version);
 end if;
 if p_expected is distinct from d.revision or d.state not in ('DRAFT','IN_REVIEW') then perform cri_homework_private.conflict();end if;

  learner:=cri_homework_private.project_document(d.draft,d.course_id);
  select coalesce(max(version),0)+1 into next_version from cri_homework_private.versions where document_id=d.id;
  insert into cri_homework_private.versions(document_id,version,learner_document,approved_by) values(d.id,next_version,learner,(select auth.uid())) returning * into v;
  insert into cri_homework_private.version_secrets(version_id,authored_document) values(v.id,d.draft);
 update cri_homework_private.documents set state='PUBLISHED',revision=revision+1,updated_at=clock_timestamp() where id=p_document returning * into d;
 perform cri_homework_private.record_audit('version-published',d.id,jsonb_build_object('versionId',v.id));
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state,'versionId',v.id,'version',v.version);
end $function$;

CREATE OR REPLACE FUNCTION cri_homework_private.document_save(p_document uuid, p_expected integer, p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d cri_homework_private.documents%rowtype;clean jsonb;
begin
 select * into d from cri_homework_private.documents where id=p_document for update;
 if not found or cri_homework_private.can_author(d) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is null or p_expected<1 then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(p_draft->>'id'=d.draft->>'id','document-identity');
 clean:=cri_homework_private.canonical_draft(p_draft,d.course_id);
 if d.state='DRAFT' and p_expected=d.revision-1 and d.draft=clean then return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);end if;
 if p_expected is distinct from d.revision or d.state not in ('DRAFT','PUBLISHED','IN_REVIEW') then perform cri_homework_private.conflict();end if;
 update cri_homework_private.documents set draft=clean,state='DRAFT',revision=revision+1,review_note='',updated_at=clock_timestamp() where id=p_document returning * into d;
 return jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state);
end $function$;

create function public.cri_homework_document_publish(p_document uuid,p_expected integer) returns jsonb language sql set search_path='' as $$ select cri_homework_private.document_publish(p_document,p_expected) $$;
revoke all on function cri_homework_private.document_publish(uuid,integer),public.cri_homework_document_publish(uuid,integer) from public,anon;
grant execute on function cri_homework_private.document_publish(uuid,integer),public.cri_homework_document_publish(uuid,integer) to authenticated;
