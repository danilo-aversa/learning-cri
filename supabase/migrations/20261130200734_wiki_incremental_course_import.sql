begin;
-- Repeatable organization-scoped import: existing editorial revisions are never overwritten.
-- A colliding canonical identity belonging to another course is not merged automatically.
grant insert(organization_id,course_id,course_version,concept_id,entry_id) on public.cri_wiki_course_refs to authenticated;
create policy wiki_refs_create on public.cri_wiki_course_refs for insert to authenticated with check(
 cri_schedule_private.member(organization_id,array['admin','teacher']) and pinned_revision_id is null and exists(
 select 1 from public.cri_course_versions v where v.organization_id=cri_wiki_course_refs.organization_id and v.course_id=cri_wiki_course_refs.course_id and v.course_version=cri_wiki_course_refs.course_version and v.status<>'archived'));
create function public.cri_wiki_import_course(p_organization uuid,p_course text,p_version integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare v_id uuid; imported integer; candidate record; entry_uuid uuid;
begin
 if not cri_schedule_private.member(p_organization,array['admin','teacher']) then raise exception 'wiki_forbidden'; end if;
 select id into v_id from public.cri_course_versions v where v.organization_id=p_organization and v.course_id=p_course and v.course_version=p_version and v.status<>'archived';
 if v_id is null then raise exception 'wiki_course_unavailable';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_organization::text||':'||p_course,0));
 if exists(select 1 from public.cri_course_units u cross join lateral jsonb_array_elements(u.concepts)c where u.version_id=v_id group by c->>'id' having count(distinct c)>1) then raise exception 'wiki_concept_conflict';end if;
 imported:=0;
 for candidate in select distinct on(c->>'id') c as data,u.sources,u.reader->'terms'->(c->>'id') as term
  from public.cri_course_units u cross join lateral jsonb_array_elements(u.concepts)c where u.version_id=v_id order by c->>'id',u.position
 loop
  if exists(select 1 from public.cri_wiki_course_refs r where r.organization_id=p_organization and r.course_id=p_course and r.course_version=p_version and r.concept_id=candidate.data->>'id') then continue;end if;
  select r.entry_id into entry_uuid from public.cri_wiki_course_refs r where r.organization_id=p_organization and r.course_id=p_course and r.concept_id=candidate.data->>'id' order by r.course_version desc limit 1;
  if entry_uuid is null then
   if exists(select 1 from public.cri_wiki_entries e where e.organization_id=p_organization and e.entry_key=candidate.data->>'id') then raise exception 'wiki_identity_conflict';end if;
   insert into public.cri_wiki_entries(organization_id,entry_key) values(p_organization,candidate.data->>'id') returning id into entry_uuid;
   insert into public.cri_wiki_revisions(entry_id,organization_id,revision,payload) values(entry_uuid,p_organization,1,
    jsonb_build_object('title',candidate.data->'title','text',candidate.data->'text','source',candidate.data->'source',
    'sources',case when candidate.data ? 'wiki' then candidate.sources else jsonb_build_object(candidate.data->>'source',candidate.sources->(candidate.data->>'source')) end,
    'wiki',coalesce(candidate.data->'wiki',jsonb_strip_nulls(jsonb_build_object('type',coalesce(candidate.term->>'category','concept'),'topics','[]'::jsonb,
    'aliases','{"it":[],"en":[]}'::jsonb,'fields',coalesce(candidate.term->'fields','[]'::jsonb),'expanded',candidate.term->'expanded',
    'relations','[]'::jsonb,'citations','[]'::jsonb,'blocks','[]'::jsonb)))));
   imported:=imported+1;
  end if;
  insert into public.cri_wiki_course_refs(organization_id,course_id,course_version,concept_id,entry_id) values(p_organization,p_course,p_version,candidate.data->>'id',entry_uuid);
 end loop;
 return imported;
end $$;
revoke all on function public.cri_wiki_import_course(uuid,text,integer) from public,anon;
grant execute on function public.cri_wiki_import_course(uuid,text,integer) to authenticated;
-- Complete the initial import from the currently available OPEM course units, as drafts.
with concepts as (
 select distinct on(v.organization_id,c->>'id') v.organization_id,c as data
 from public.cri_course_versions v join public.cri_course_units u on u.version_id=v.id cross join lateral jsonb_array_elements(u.concepts)c
 where v.course_id='opem-ravenna-2026' and v.course_version=3
 order by v.organization_id,c->>'id',u.position
)
insert into public.cri_wiki_entries(organization_id,entry_key) select organization_id,data->>'id' from concepts on conflict(organization_id,entry_key) do nothing;
with concepts as (
 select distinct on(v.organization_id,c->>'id') v.organization_id,c as data,u.sources,u.reader->'terms'->(c->>'id') as term
 from public.cri_course_versions v join public.cri_course_units u on u.version_id=v.id cross join lateral jsonb_array_elements(u.concepts)c
 where v.course_id='opem-ravenna-2026' and v.course_version=3
 order by v.organization_id,c->>'id',u.position
)
insert into public.cri_wiki_revisions(entry_id,organization_id,revision,payload)
select e.id,e.organization_id,1,jsonb_build_object('title',c.data->'title','text',c.data->'text','source',c.data->'source',
 'sources',case when c.data ? 'wiki' then c.sources else jsonb_build_object(c.data->>'source',c.sources->(c.data->>'source')) end,
 'wiki',coalesce(c.data->'wiki',jsonb_strip_nulls(jsonb_build_object('type',coalesce(c.term->>'category','concept'),'topics','[]'::jsonb,
 'aliases','{"it":[],"en":[]}'::jsonb,'fields',coalesce(c.term->'fields','[]'::jsonb),'expanded',c.term->'expanded',
 'relations','[]'::jsonb,'citations','[]'::jsonb,'blocks','[]'::jsonb))))
from concepts c join public.cri_wiki_entries e on e.organization_id=c.organization_id and e.entry_key=c.data->>'id'
where not exists(select 1 from public.cri_wiki_revisions r where r.entry_id=e.id);
insert into public.cri_wiki_course_refs(organization_id,course_id,course_version,concept_id,entry_id)
select distinct v.organization_id,v.course_id,v.course_version,c->>'id',e.id
from public.cri_course_versions v join public.cri_course_units u on u.version_id=v.id cross join lateral jsonb_array_elements(u.concepts)c
join public.cri_wiki_entries e on e.organization_id=v.organization_id and e.entry_key=c->>'id'
where v.course_id='opem-ravenna-2026' and v.course_version=3 on conflict do nothing;
commit;