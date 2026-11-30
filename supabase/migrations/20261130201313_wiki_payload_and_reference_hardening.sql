begin;
drop policy wiki_refs_create on public.cri_wiki_course_refs;
create policy wiki_refs_create on public.cri_wiki_course_refs for insert to authenticated with check(
 cri_schedule_private.member(organization_id,array['admin','teacher']) and pinned_revision_id is null and exists(
 select 1 from public.cri_course_versions v join public.cri_course_units u on u.version_id=v.id cross join lateral jsonb_array_elements(u.concepts)c
 where v.organization_id=cri_wiki_course_refs.organization_id and v.course_id=cri_wiki_course_refs.course_id and v.course_version=cri_wiki_course_refs.course_version and v.status<>'archived' and c->>'id'=cri_wiki_course_refs.concept_id));
-- Defense in depth: the browser performs the full Reader validation; PostgreSQL
-- independently checks structure, bounds, sources, unsafe links, and published references.
create function cri_schedule_private.wiki_payload_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare w jsonb; b jsonb; s jsonb; x jsonb; l text; k text; target text; own_key text;
begin
 if tg_op='UPDATE' and new.payload=old.payload and new.status<>'published' then return new;end if;
 w:=new.payload->'wiki';
 if jsonb_typeof(w)<>'object' then raise exception 'wiki_payload_invalid';end if;
 foreach k in array array['title','text'] loop
  foreach l in array array['it','en'] loop
   if jsonb_typeof(new.payload->k->l) is distinct from 'string' then raise exception 'wiki_payload_invalid';end if;
  end loop;
 end loop;
 foreach k in array array['topics','fields','relations','citations','blocks'] loop
  if w ? k and jsonb_typeof(w->k)<>'array' then raise exception 'wiki_payload_invalid';end if;
 end loop;
 if jsonb_array_length(coalesce(w->'topics','[]'))>30 or jsonb_array_length(coalesce(w->'fields','[]'))>30 or jsonb_array_length(coalesce(w->'relations','[]'))>100 or jsonb_array_length(coalesce(w->'citations','[]'))>100 or jsonb_array_length(coalesce(w->'blocks','[]'))>200 then raise exception 'wiki_payload_invalid';end if;
 if w ? 'aliases' then
  if jsonb_typeof(w->'aliases')<>'object' then raise exception 'wiki_payload_invalid';end if;
  foreach l in array array['it','en'] loop
   if w->'aliases' ? l then
    if jsonb_typeof(w->'aliases'->l)<>'array' or jsonb_array_length(w->'aliases'->l)>40 then raise exception 'wiki_payload_invalid';end if;
   end if;
  end loop;
 end if;
 for x in select value from jsonb_each(new.payload->'sources') loop
  if jsonb_typeof(x->'title'->'it') is distinct from 'string' or jsonb_typeof(x->'title'->'en') is distinct from 'string' or jsonb_typeof(x->'file') is distinct from 'string' or jsonb_typeof(x->'pages') is distinct from 'string' then raise exception 'wiki_source_invalid';end if;
 end loop;
 for x in select value from jsonb_array_elements(coalesce(w->'citations','[]')) loop
  if not coalesce((new.payload->'sources') ? (x->>'sourceId'),false) then raise exception 'wiki_source_invalid';end if;
 end loop;
 for b in select value from jsonb_array_elements(coalesce(w->'blocks','[]')) loop
  if not coalesce(b->>'id' ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$',false) or not coalesce(b->>'type' in ('rich','heading','list','table','image','reference','key-points','comparison','example','warning','recap','sequence','timeline','hierarchy','diagram','flowchart','site-plan','gallery','bar-chart','formula','checklist','flashcards'),false) then raise exception 'wiki_payload_invalid';end if;
  if b->>'type' in ('image','reference') and not coalesce((new.payload->'sources') ? (b->>'source'),false) then raise exception 'wiki_source_invalid';end if;
  if b->>'type'='image' and not coalesce(length(b->>'src')<=350000 and b->>'src' ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$',false) then raise exception 'wiki_image_invalid';end if;
  if b->>'type'='gallery' then
   if jsonb_typeof(b->'items') is distinct from 'array' then raise exception 'wiki_payload_invalid';end if;
   for x in select value from jsonb_array_elements(b->'items') loop
    if not coalesce((new.payload->'sources') ? (x->>'source'),false) then raise exception 'wiki_source_invalid';end if;
    if not coalesce(length(x->>'src')<=350000 and x->>'src' ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$',false) then raise exception 'wiki_image_invalid';end if;
   end loop;
  end if;
  if b->>'type' in ('rich','heading') then
   foreach l in array array['it','en'] loop
    if jsonb_typeof(b->'content'->l) is distinct from 'array' then raise exception 'wiki_payload_invalid';end if;
    if jsonb_array_length(b->'content'->l) not between 1 and 100 then raise exception 'wiki_payload_invalid';end if;
    for s in select value from jsonb_array_elements(b->'content'->l) loop
     if s ? 'href' and not coalesce(jsonb_typeof(s->'href')='string' and length(s->>'href')<=2048 and s->>'href' ~* '^https://[^[:space:]]+$',false) then raise exception 'wiki_link_invalid';end if;
     if new.status='published' and s ? 'ref' and not exists(select 1 from public.cri_wiki_entries e where e.organization_id=new.organization_id and e.entry_key=s->>'ref' and (e.id=new.entry_id or exists(select 1 from public.cri_wiki_revisions r where r.entry_id=e.id and r.status='published'))) then raise exception 'wiki_unpublished_reference';end if;
    end loop;
   end loop;
  end if;
 end loop;
 if new.status='published' then
  for x in select value from jsonb_array_elements(coalesce(w->'relations','[]')) loop
   if not exists(select 1 from public.cri_wiki_entries e where e.organization_id=new.organization_id and e.entry_key=x->>'target' and e.id<>new.entry_id and exists(select 1 from public.cri_wiki_revisions r where r.entry_id=e.id and r.status='published')) then raise exception 'wiki_unpublished_reference';end if;
  end loop;
 end if;
 return new;
end $$;
revoke all on function cri_schedule_private.wiki_payload_guard() from public,anon,authenticated;
create trigger wiki_payload_guard before insert or update on public.cri_wiki_revisions for each row execute function cri_schedule_private.wiki_payload_guard();
commit;