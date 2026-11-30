begin;
-- Organization-wide canonical identities; immutable publication history.
create table public.cri_wiki_entries (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.cri_organizations(id),
 entry_key text not null check(entry_key ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$' and entry_key not in ('constructor','prototype')),
 created_at timestamptz not null default now(),
 created_by uuid default auth.uid(),
 unique(organization_id,entry_key), unique(id,organization_id)
);
create table public.cri_wiki_revisions (
 id uuid primary key default gen_random_uuid(),
 entry_id uuid not null,
 organization_id uuid not null,
 revision integer not null check(revision>0),
 status text not null default 'draft' check(status in ('draft','submitted','approved','published')),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2000000
  and payload ?& array['title','text','source','sources','wiki']
  and jsonb_typeof(payload->'title')='object' and jsonb_typeof(payload->'text')='object'
  and length(btrim(coalesce(payload->'title'->>'it',''))) between 1 and 12000
  and length(btrim(coalesce(payload->'title'->>'en',''))) between 1 and 12000
  and length(btrim(coalesce(payload->'text'->>'it',''))) between 1 and 12000
  and length(btrim(coalesce(payload->'text'->>'en',''))) between 1 and 12000
  and jsonb_typeof(payload->'sources')='object' and jsonb_typeof(payload->'wiki')='object'
  and jsonb_typeof(payload->'source')='string' and (payload->'sources') ? (payload->>'source')
  and coalesce(payload->'wiki'->>'type','concept') in ('acronym','medical','legal','organization','role','concept','procedure-term','event','equipment','document')),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reviewed_by uuid, reviewed_at timestamptz, published_by uuid, published_at timestamptz,
 foreign key(entry_id,organization_id) references public.cri_wiki_entries(id,organization_id),
 unique(entry_id,revision),unique(id,entry_id,organization_id)
);
create index cri_wiki_revision_org_status_idx on public.cri_wiki_revisions(organization_id,status,entry_id,revision desc);
create unique index cri_wiki_open_revision_idx on public.cri_wiki_revisions(entry_id) where status in ('draft','submitted','approved');
create table public.cri_wiki_course_refs (
 organization_id uuid not null references public.cri_organizations(id),
 course_id text not null check(length(course_id) between 1 and 100),
 course_version integer not null check(course_version>0),
 concept_id text not null check(concept_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$'),
 entry_id uuid not null,
 pinned_revision_id uuid,
 primary key(organization_id,course_id,course_version,concept_id),
 foreign key(entry_id,organization_id) references public.cri_wiki_entries(id,organization_id),
 foreign key(pinned_revision_id,entry_id,organization_id) references public.cri_wiki_revisions(id,entry_id,organization_id)
);
create index cri_wiki_refs_entry_idx on public.cri_wiki_course_refs(entry_id,organization_id);
create table public.cri_wiki_bookmarks (
 user_id uuid not null default auth.uid(),
 entry_id uuid not null,
 organization_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(user_id,entry_id),
 foreign key(entry_id,organization_id) references public.cri_wiki_entries(id,organization_id)
);
create index cri_wiki_bookmarks_entry_idx on public.cri_wiki_bookmarks(entry_id,organization_id);
alter table public.cri_wiki_entries enable row level security;
alter table public.cri_wiki_revisions enable row level security;
alter table public.cri_wiki_course_refs enable row level security;
alter table public.cri_wiki_bookmarks enable row level security;
revoke all on public.cri_wiki_entries,public.cri_wiki_revisions,public.cri_wiki_course_refs,public.cri_wiki_bookmarks from anon,authenticated;
grant select on public.cri_wiki_entries,public.cri_wiki_revisions,public.cri_wiki_course_refs,public.cri_wiki_bookmarks to authenticated;
grant insert(organization_id,entry_key) on public.cri_wiki_entries to authenticated;
grant insert(entry_id,organization_id,revision,payload),update(payload,status) on public.cri_wiki_revisions to authenticated;
grant insert(entry_id,organization_id),delete on public.cri_wiki_bookmarks to authenticated;
create policy wiki_revision_read on public.cri_wiki_revisions for select to authenticated using(
 cri_schedule_private.member(organization_id,array['admin','teacher','reviewer']) or (status='published' and cri_schedule_private.member(organization_id,null)));
create policy wiki_entry_read on public.cri_wiki_entries for select to authenticated using(
 cri_schedule_private.member(organization_id,array['admin','teacher','reviewer']) or
 (cri_schedule_private.member(organization_id,null) and exists(select 1 from public.cri_wiki_revisions r where r.entry_id=id and r.organization_id=cri_wiki_entries.organization_id and r.status='published')));
create policy wiki_entry_create on public.cri_wiki_entries for insert to authenticated with check(cri_schedule_private.member(organization_id,array['admin','teacher']) and created_by=(select auth.uid()));
create policy wiki_revision_create on public.cri_wiki_revisions for insert to authenticated with check(status='draft' and created_by=(select auth.uid()) and cri_schedule_private.member(organization_id,array['admin','teacher']));
create policy wiki_revision_update on public.cri_wiki_revisions for update to authenticated using(cri_schedule_private.member(organization_id,array['admin','teacher','reviewer'])) with check(cri_schedule_private.member(organization_id,array['admin','teacher','reviewer']));
create policy wiki_refs_read on public.cri_wiki_course_refs for select to authenticated using(
 cri_schedule_private.member(organization_id,array['admin','teacher','reviewer']) or
 (cri_schedule_private.member(organization_id,null) and exists(select 1 from public.cri_course_versions v where v.organization_id=cri_wiki_course_refs.organization_id and v.course_id=cri_wiki_course_refs.course_id and v.course_version=cri_wiki_course_refs.course_version and v.status='published') and exists(select 1 from public.cri_wiki_revisions r where r.entry_id=cri_wiki_course_refs.entry_id and r.status='published')));
create policy wiki_bookmark_read on public.cri_wiki_bookmarks for select to authenticated using(user_id=(select auth.uid()) and cri_schedule_private.member(organization_id,null));
create policy wiki_bookmark_create on public.cri_wiki_bookmarks for insert to authenticated with check(user_id=(select auth.uid()) and cri_schedule_private.member(organization_id,null) and exists(select 1 from public.cri_wiki_revisions r where r.entry_id=cri_wiki_bookmarks.entry_id and r.status='published'));
create policy wiki_bookmark_delete on public.cri_wiki_bookmarks for delete to authenticated using(user_id=(select auth.uid()) and cri_schedule_private.member(organization_id,null));

-- A trigger enforces the lifecycle even when a client bypasses the editor.
create function cri_schedule_private.wiki_revision_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare editor boolean; reviewer boolean; administrator boolean; latest integer;
begin
 if tg_op='INSERT' then
  -- Serialize revisions of a canonical entry. No branch or overwrite of a published revision.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.entry_id::text,0));
  select coalesce(max(r.revision),0) into latest from public.cri_wiki_revisions r where r.entry_id=new.entry_id;
  if new.revision<>latest+1 or new.status<>'draft' then raise exception 'wiki_revision_conflict'; end if;
  return new;
 end if;
 editor:=cri_schedule_private.member(old.organization_id,array['admin','teacher']);
 reviewer:=cri_schedule_private.member(old.organization_id,array['admin','reviewer']);
 administrator:=cri_schedule_private.member(old.organization_id,array['admin']);
 if old.status='published' then raise exception 'wiki_immutable'; end if;
 if new.payload is distinct from old.payload and not (old.status='draft' and new.status='draft' and editor) then raise exception 'wiki_content_locked'; end if;
 if new.status=old.status then
  if old.status<>'draft' or not editor then raise exception 'wiki_transition'; end if;
 elsif old.status='draft' and new.status='submitted' and editor then null;
 elsif old.status='submitted' and new.status='approved' and reviewer then
  new.reviewed_by:=auth.uid();new.reviewed_at:=now();
 elsif old.status='submitted' and new.status='draft' and reviewer then
  new.reviewed_by:=null;new.reviewed_at:=null;
 elsif old.status='approved' and new.status='published' and administrator then
  new.published_by:=auth.uid();new.published_at:=now();
 elsif old.status='approved' and new.status='draft' and administrator then
  new.reviewed_by:=null;new.reviewed_at:=null;
 else raise exception 'wiki_transition';
 end if;
 new.updated_at:=now();
 return new;
end $$;
revoke all on function cri_schedule_private.wiki_revision_guard() from public,anon,authenticated;
create trigger wiki_revision_guard before insert or update on public.cri_wiki_revisions for each row execute function cri_schedule_private.wiki_revision_guard();

-- Atomic creation of the entry and its first or subsequent revision.
create function public.cri_wiki_create_draft(p_organization uuid,p_entry_key text,p_expected_revision integer,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare e uuid; r uuid;
begin
 if not cri_schedule_private.member(p_organization,array['admin','teacher']) then raise exception 'wiki_forbidden'; end if;
 select id into e from public.cri_wiki_entries where organization_id=p_organization and entry_key=p_entry_key;
 if e is null then
  if p_expected_revision<>0 then raise exception 'wiki_revision_conflict'; end if;
  insert into public.cri_wiki_entries(organization_id,entry_key) values(p_organization,p_entry_key) returning id into e;
 end if;
 insert into public.cri_wiki_revisions(entry_id,organization_id,revision,payload) values(e,p_organization,p_expected_revision+1,p_payload) returning id into r;
 return r;
end $$;
revoke all on function public.cri_wiki_create_draft(uuid,text,integer,jsonb) from public,anon;
grant execute on function public.cri_wiki_create_draft(uuid,text,integer,jsonb) to authenticated;
commit;