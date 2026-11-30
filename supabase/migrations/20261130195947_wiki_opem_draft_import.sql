begin;
drop policy wiki_entry_read on public.cri_wiki_entries;
create policy wiki_entry_read on public.cri_wiki_entries for select to authenticated using(
 cri_schedule_private.member(organization_id,array['admin','teacher','reviewer']) or
 (cri_schedule_private.member(organization_id,null) and exists(select 1 from public.cri_wiki_revisions r where r.entry_id=cri_wiki_entries.id and r.organization_id=cri_wiki_entries.organization_id and r.status='published')));
-- The migration imports the known course as unpublished content. No learner-visible publication.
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
 'sources',jsonb_build_object(c.data->>'source',c.sources->(c.data->>'source')),
 'wiki',jsonb_strip_nulls(jsonb_build_object('type',coalesce(c.term->>'category','concept'),'topics','[]'::jsonb,
 'aliases','{"it":[],"en":[]}'::jsonb,'fields',coalesce(c.term->'fields','[]'::jsonb),'expanded',c.term->'expanded',
 'relations','[]'::jsonb,'citations','[]'::jsonb,'blocks','[]'::jsonb)))
from concepts c join public.cri_wiki_entries e on e.organization_id=c.organization_id and e.entry_key=c.data->>'id'
where not exists(select 1 from public.cri_wiki_revisions r where r.entry_id=e.id);
insert into public.cri_wiki_course_refs(organization_id,course_id,course_version,concept_id,entry_id)
select distinct v.organization_id,v.course_id,v.course_version,c->>'id',e.id
from public.cri_course_versions v join public.cri_course_units u on u.version_id=v.id cross join lateral jsonb_array_elements(u.concepts)c
join public.cri_wiki_entries e on e.organization_id=v.organization_id and e.entry_key=c->>'id'
where v.course_id='opem-ravenna-2026' and v.course_version=3
on conflict do nothing;
commit;