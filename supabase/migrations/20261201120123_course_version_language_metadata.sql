-- Immutable metadata follows the published course version, not the current teacher draft.
alter table public.cri_course_versions add column course_info jsonb;
alter table public.cri_course_versions add constraint cri_course_versions_info_shape check(course_info is null or (jsonb_typeof(course_info)='object' and octet_length(course_info::text)<=400000 and jsonb_typeof(course_info->'languages')='array' and jsonb_array_length(course_info->'languages') between 1 and 2 and course_info->'languages' <@ '["it","en"]'::jsonb and course_info->'languages' ? (course_info->>'primaryLanguage')));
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
 if count_units not between 1 and 500 or p_bundle->'title' is distinct from r.payload->'title' or p_bundle->'description' is distinct from r.payload->'description' or p_bundle->'modules' is distinct from r.payload->'modules' or p_bundle->'courseInfo' is distinct from r.payload->'courseInfo' then raise exception 'projection_mismatch' using errcode='22023';end if;
 -- The trusted validator provides exactly the normalized canonical package split into units.
 -- SQL independently verifies all lesson/reader identities, ordering, counts and source coverage.
 if jsonb_typeof(r.payload->'lessons') is distinct from 'array' or jsonb_array_length(r.payload->'lessons')<>count_units then raise exception 'projection_mismatch' using errcode='22023';end if;
 insert into public.cri_course_versions(organization_id,course_id,course_version,title,description,modules,unit_count,status,course_info)
 values(r.organization_id,r.course_id,n,p_bundle->'title',p_bundle->'description',p_bundle->'modules',count_units,'published',p_bundle->'courseInfo') returning id into new_id;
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
end $function$
;
-- Keep trusted publisher capability unchanged.
revoke all on function public.cri_teacher_publish_direct(uuid,uuid,integer,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.cri_teacher_publish_direct(uuid,uuid,integer,jsonb,jsonb,text) to service_role;
