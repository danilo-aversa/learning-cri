create table public.cri_course_versions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.cri_organizations(id) on delete cascade,
 course_id text not null check(course_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),
 course_version integer not null check(course_version>0),
 title jsonb not null check(jsonb_typeof(title)='object' and title ?& array['it','en']),
 description jsonb not null check(jsonb_typeof(description)='object' and description ?& array['it','en']),
 modules jsonb not null check(jsonb_typeof(modules)='array' and jsonb_array_length(modules) between 1 and 100),
 unit_count integer not null check(unit_count between 1 and 500),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 created_at timestamptz not null default now(),
 unique(organization_id,course_id,course_version)
);
create table public.cri_course_units (
 version_id uuid not null references public.cri_course_versions(id) on delete cascade,
 position integer not null check(position between 1 and 500),
 lesson_id text not null check(lesson_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),
 lesson jsonb not null check(jsonb_typeof(lesson)='object' and lesson ? 'id' and lesson->>'id'=lesson_id),
 reader jsonb not null check(jsonb_typeof(reader)='object' and reader ? 'lessonId' and reader->>'lessonId'=lesson_id),
 concepts jsonb not null check(jsonb_typeof(concepts)='array' and jsonb_array_length(concepts) between 1 and 100),
 questions jsonb not null check(jsonb_typeof(questions)='array' and jsonb_array_length(questions) between 1 and 100),
 sources jsonb not null check(jsonb_typeof(sources)='object'),
 primary key(version_id,position),
 unique(version_id,lesson_id)
);
alter table public.cri_course_versions enable row level security;
alter table public.cri_course_units enable row level security;
revoke all on public.cri_course_versions,public.cri_course_units from public,anon,authenticated;
grant select on public.cri_course_versions,public.cri_course_units to authenticated;
create policy course_version_read on public.cri_course_versions for select to authenticated using (
 status <> 'archived' and (
 cri_schedule_private.member(organization_id,array['admin','teacher','reviewer'])
 or (status='published' and exists(
 select 1 from public.cri_course_editions e where e.organization_id=cri_course_versions.organization_id
 and e.course_id=cri_course_versions.course_id and e.course_version=cri_course_versions.course_version
 and cri_schedule_private.edition_access(e.id)
 ))
 )
);
create policy course_unit_read on public.cri_course_units for select to authenticated using (
 exists(select 1 from public.cri_course_versions v where v.id=version_id)
);
comment on table public.cri_course_versions is 'Versioned organization-owned course catalog; staff drafts, published enrolled learners. Content writes through privileged controlled ingestion only.';
comment on table public.cri_course_units is 'One ordered Reader unit per row; JSONB fields preserve typed component schemas, not client-side package files.';
