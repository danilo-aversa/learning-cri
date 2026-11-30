-- HW-04/05 candidate ONLY. Not a migration. Run all candidate files in a transaction;
-- do not commit in DEV until governance, acceptance and deployment are approved.
create schema cri_homework_private;
revoke all on schema cri_homework_private from public, anon, authenticated;
grant usage on schema cri_homework_private to authenticated;

create table cri_homework_private.staff (
 edition_id uuid not null references public.cri_course_editions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete restrict,
 active boolean not null default true,
 granted_by uuid not null references auth.users(id) on delete restrict,
 changed_at timestamptz not null default clock_timestamp(),
 primary key(edition_id,user_id)
);
create index hw_staff_user on cri_homework_private.staff(user_id,edition_id) where active;
create table cri_homework_private.documents (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.cri_organizations(id) on delete restrict,
 course_id text not null check(length(course_id) between 1 and 100),
 course_version integer not null check(course_version>0),
 owner_id uuid not null references auth.users(id) on delete restrict,
 draft jsonb not null check(jsonb_typeof(draft)='object' and octet_length(draft::text)<=1000000),
 state text not null default 'DRAFT' check(state in ('DRAFT','IN_REVIEW','PUBLISHED','ARCHIVED')),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create unique index hw_document_identity on cri_homework_private.documents(organization_id,course_id,course_version,owner_id,(draft->>'id'));
create index hw_documents_owner on cri_homework_private.documents(owner_id,organization_id,course_id,course_version);
create index hw_documents_review on cri_homework_private.documents(organization_id,state) where state='IN_REVIEW';
create table cri_homework_private.versions (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references cri_homework_private.documents(id) on delete restrict,
 version integer not null check(version>0),
 learner_document jsonb not null check(jsonb_typeof(learner_document)='object' and octet_length(learner_document::text)<=1000000),
 approved_by uuid not null references auth.users(id) on delete restrict,
 published_at timestamptz not null default clock_timestamp(),
 withdrawn boolean not null default false,
 unique(document_id,version)
);
-- Full authored snapshot including solutions; separate relation, no learner endpoint.
create table cri_homework_private.version_secrets (
 version_id uuid primary key references cri_homework_private.versions(id) on delete restrict,
 authored_document jsonb not null check(jsonb_typeof(authored_document)='object' and octet_length(authored_document::text)<=1000000)
);
create table cri_homework_private.assignments (
 id uuid primary key default gen_random_uuid(),
 edition_id uuid not null references public.cri_course_editions(id) on delete restrict,
 version_id uuid not null references cri_homework_private.versions(id) on delete restrict,
 event_id uuid references public.cri_calendar_events(id) on delete set null,
 created_by uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 request_payload jsonb not null,
 available_at timestamptz not null,
 due_at timestamptz,
 allow_late boolean not null default false,
 late_until timestamptz,
 cancelled boolean not null default false,
 revision integer not null default 1,
 created_at timestamptz not null default clock_timestamp(),
 unique(created_by,request_id),
 check(isfinite(available_at) and (due_at is null or isfinite(due_at) and due_at>=available_at)),
 check(late_until is null or allow_late and due_at is not null and isfinite(late_until) and late_until>=due_at)
);
create index hw_assignments_edition on cri_homework_private.assignments(edition_id,available_at);
create table cri_homework_private.recipients (
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references cri_homework_private.assignments(id) on delete restrict,
 learner_id uuid not null references auth.users(id) on delete restrict,
 due_override timestamptz,
 cycle integer not null default 1 check(cycle between 1 and 1000),
 revision_reason text check(length(revision_reason)<=12000),
 reopened_at timestamptz,
 state text not null default 'ASSIGNED' check(state in ('ASSIGNED','IN_PROGRESS','SUBMITTED','IN_REVIEW','GRADED','RETURNED_FOR_REVISION','REVOKED')),
 revision integer not null default 0 check(revision>=0),
 responses jsonb not null default '{}' check(jsonb_typeof(responses)='object' and octet_length(responses::text)<=500000),
 last_save_op uuid,
 last_save_expected integer,
 assigned_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 unique(assignment_id,learner_id),
 check(due_override is null or isfinite(due_override))
);
create index hw_recipients_learner on cri_homework_private.recipients(learner_id,assignment_id);
create table cri_homework_private.submissions (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references cri_homework_private.recipients(id) on delete restrict,
 version_id uuid not null references cri_homework_private.versions(id) on delete restrict,
 op_id uuid not null,
 expected_revision integer not null,
 response_snapshot jsonb not null check(jsonb_typeof(response_snapshot)='object' and octet_length(response_snapshot::text)<=500000),
 policy_snapshot jsonb not null,
 language text not null check(language in ('it','en')),
 submitted_at timestamptz not null,
 late boolean not null,
 cycle integer not null check(cycle between 1 and 1000),
 unique(recipient_id,cycle),unique(recipient_id,op_id)
);
create table cri_homework_private.audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null references auth.users(id) on delete restrict,
 action text not null check(length(action)<=80),
 object_id uuid not null,
 details jsonb not null default '{}' check(jsonb_typeof(details)='object' and octet_length(details::text)<=4000),
 happened_at timestamptz not null default clock_timestamp()
);
create index hw_audit_object on cri_homework_private.audit(object_id,happened_at);

alter table cri_homework_private.staff enable row level security;
alter table cri_homework_private.documents enable row level security;
alter table cri_homework_private.versions enable row level security;
alter table cri_homework_private.version_secrets enable row level security;
alter table cri_homework_private.assignments enable row level security;
alter table cri_homework_private.recipients enable row level security;
alter table cri_homework_private.submissions enable row level security;
alter table cri_homework_private.audit enable row level security;
revoke all on all tables in schema cri_homework_private from public,anon,authenticated;
revoke all on all sequences in schema cri_homework_private from public,anon,authenticated;

-- Candidate validation and allowlisted learner projection. No client-supplied keys/score trusted.
create function cri_homework_private.require(p_ok boolean,p_code text)
returns void language plpgsql immutable set search_path='' as $$
begin if p_ok is distinct from true then raise exception using errcode='22023',message=p_code;end if;end $$;
create function cri_homework_private.safe_id(p text)
returns boolean language sql immutable set search_path='' as $$select p~'^[A-Za-z0-9_-]{1,100}$' and p not in ('__proto__','constructor','prototype')$$;
create function cri_homework_private.txt(p jsonb,maxlen integer,nonempty boolean default true)
returns boolean language sql immutable set search_path='' as $$select jsonb_typeof(p)='string' and length(p#>>'{}')<=maxlen and (not nonempty or length(btrim(regexp_replace(normalize(p#>>'{}',NFKC),'[[:space:]]+',' ','g')))>0)$$;
create function cri_homework_private.int_between(p jsonb,lo integer,hi integer)
returns boolean language plpgsql immutable set search_path='' as $$
declare n numeric;begin if jsonb_typeof(p) is distinct from 'number' then return false;end if;n:=(p#>>'{}')::numeric;return n=trunc(n) and n between lo and hi;end $$;
create function cri_homework_private.number_between(p jsonb,lo numeric,hi numeric)
returns boolean language plpgsql immutable set search_path='' as $$
begin if jsonb_typeof(p) is distinct from 'number' then return false;end if;return (p#>>'{}')::numeric between lo and hi;end $$;
create function cri_homework_private.accepted(p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare l text;x jsonb;
begin
 if jsonb_typeof(p) is distinct from 'object' then return false;end if;
 foreach l in array array['it','en'] loop
  if jsonb_typeof(p->l) is distinct from 'array' then return false;end if;
  if jsonb_array_length(p->l) not between 1 and 30 then return false;end if;
  for x in select value from jsonb_array_elements(p->l) loop if cri_homework_private.txt(x,500) is distinct from true then return false;end if;end loop;
 end loop;return true;
end $$;

create function cri_homework_private.project_document(p jsonb,p_course text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 s jsonb;b jsonb;o jsonb;r jsonb;v jsonb;pub jsonb;steps jsonb:='[]';blocks jsonb;opts jsonb;rows jsonb;
 ids text[]:='{}';module_ids text[]:='{}';option_ids text[];option_text text[];correct_ids text[];
 k text;typ text;n integer:=0;points integer:=0;normalized text;
begin
 perform cri_homework_private.require(jsonb_typeof(p)='object' and octet_length(p::text)<=1000000,'invalid-document');
 perform cri_homework_private.require(p->'schema'='1'::jsonb and cri_homework_private.safe_id(p->>'id') and p->>'courseId'=p_course,'invalid-course');
 perform cri_homework_private.require(cri_homework_private.txt(p->'title',200) and cri_homework_private.txt(p->'instructions',12000,false) and cri_homework_private.int_between(p->'minutes',1,600) and jsonb_typeof(p->'scored')='boolean','invalid-metadata');
 perform cri_homework_private.require(jsonb_typeof(p->'modules')='array','invalid-modules');
 perform cri_homework_private.require(jsonb_array_length(p->'modules')<=100,'invalid-modules');
 for v in select value from jsonb_array_elements(p->'modules') loop
  k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and cri_homework_private.safe_id(k) and not k=any(module_ids),'invalid-module');module_ids:=array_append(module_ids,k);
 end loop;
 perform cri_homework_private.require(jsonb_typeof(p->'steps')='array','invalid-steps');
 perform cri_homework_private.require(jsonb_array_length(p->'steps') between 1 and 50,'invalid-steps');
 for s in select value from jsonb_array_elements(p->'steps') loop
  k:=s->>'id';
  perform cri_homework_private.require(jsonb_typeof(s)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(s->'title',200) and jsonb_typeof(s->'blocks')='array','invalid-step');
  ids:=array_append(ids,k);blocks:='[]';
  perform cri_homework_private.require(jsonb_array_length(s->'blocks') between 1 and 100,'invalid-block-count');
  for b in select value from jsonb_array_elements(s->'blocks') loop
   k:=b->>'id';typ:=b->>'type';
   perform cri_homework_private.require(jsonb_typeof(b)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and typ in ('text','single','multiple','boolean','matching','ordering','completion','open','numeric','table-completion') and cri_homework_private.txt(b->'prompt',12000) and jsonb_typeof(b->'required')='boolean' and cri_homework_private.int_between(b->'points',0,100),'invalid-block');
   ids:=array_append(ids,k);
   pub:=jsonb_build_object('id',k,'type',typ,'prompt',b->'prompt','required',b->'required','points',b->'points');
   if typ='text' then perform cri_homework_private.require(b->'required'='false'::jsonb and b->'points'='0'::jsonb,'invalid-text');
   else n:=n+1;points:=points+(b->>'points')::integer;end if;
   if typ in ('single','multiple','boolean','matching','ordering') then
    perform cri_homework_private.require(jsonb_typeof(b->'options')='array','invalid-options');
    perform cri_homework_private.require(jsonb_array_length(b->'options') between 2 and 30 and (typ<>'boolean' or jsonb_array_length(b->'options')=2),'invalid-options');
    option_ids:='{}';option_text:='{}';opts:='[]';
    for o in select value from jsonb_array_elements(b->'options') loop
     k:=o->>'id';normalized:=lower(normalize(btrim(o->>'text'),NFKC));
     perform cri_homework_private.require(jsonb_typeof(o)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(o->'text',1000) and not normalized=any(option_text),'invalid-option');
     ids:=array_append(ids,k);option_ids:=array_append(option_ids,k);option_text:=array_append(option_text,normalized);
     opts:=opts||jsonb_build_array(jsonb_build_object('id',k,'text',o->'text'));
    end loop;
    pub:=pub||jsonb_build_object('options',opts);
    if typ='matching' then
     perform cri_homework_private.require(jsonb_typeof(b->'pairs')='array','invalid-pairs');
     perform cri_homework_private.require(jsonb_array_length(b->'pairs') between 2 and 30,'invalid-pairs');
     rows:='[]';
     for r in select value from jsonb_array_elements(b->'pairs') loop
      k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000) and r->>'answer'=any(option_ids),'invalid-pair');ids:=array_append(ids,k);
      rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt'));
     end loop;
     pub:=pub||jsonb_build_object('pairs',rows);
    else
     perform cri_homework_private.require(jsonb_typeof(b->'correct')='array','invalid-key');
     correct_ids:='{}';
     for v in select value from jsonb_array_elements(b->'correct') loop
      k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and k=any(option_ids) and not k=any(correct_ids),'invalid-key');correct_ids:=array_append(correct_ids,k);
     end loop;
     perform cri_homework_private.require(cardinality(correct_ids)>0 and (typ not in ('single','boolean') or cardinality(correct_ids)=1) and (typ<>'ordering' or cardinality(correct_ids)=cardinality(option_ids)),'invalid-key');
    end if;
   elsif typ='completion' then perform cri_homework_private.require(cri_homework_private.accepted(b->'accepted'),'invalid-accepted');
   elsif typ='open' then perform cri_homework_private.require(cri_homework_private.txt(b->'rubric',12000),'invalid-rubric');
   elsif typ='numeric' then
    perform cri_homework_private.require(cri_homework_private.number_between(b->'expected',-1000000000000,1000000000000) and cri_homework_private.number_between(b->'tolerance',0,1000000000000) and cri_homework_private.txt(b->'unit',80,false),'invalid-numeric');
    pub:=pub||jsonb_build_object('unit',b->'unit');
   elsif typ='table-completion' then
    perform cri_homework_private.require(jsonb_typeof(b->'columns')='array' and jsonb_typeof(b->'rows')='array' and jsonb_typeof(b->'partialCredit')='boolean','invalid-table');
    perform cri_homework_private.require(jsonb_array_length(b->'columns')=2 and jsonb_array_length(b->'rows') between 2 and 20,'invalid-table');
    for v in select value from jsonb_array_elements(b->'columns') loop perform cri_homework_private.require(cri_homework_private.txt(v,120),'invalid-column');end loop;
    rows:='[]';
    for r in select value from jsonb_array_elements(b->'rows') loop
     k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000) and cri_homework_private.accepted(r->'accepted'),'invalid-row');ids:=array_append(ids,k);
     rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt'));
    end loop;
    pub:=pub||jsonb_build_object('columns',b->'columns','rows',rows,'partialCredit',b->'partialCredit');
   end if;
   blocks:=blocks||jsonb_build_array(pub);
  end loop;
  steps:=steps||jsonb_build_array(jsonb_build_object('id',s->'id','title',s->'title','blocks',blocks));
 end loop;
 perform cri_homework_private.require(n>0 and (p->'scored'='false'::jsonb or points>0),'no-assessable-exercises');
 return jsonb_build_object('schema',1,'id',p->'id','courseId',p->'courseId','title',p->'title','instructions',p->'instructions','modules',p->'modules','minutes',p->'minutes','scored',p->'scored','steps',steps);
end $$;

create function cri_homework_private.validate_responses(p_doc jsonb,p_responses jsonb,p_final boolean)
returns void language plpgsql immutable set search_path='' as $$
declare b jsonb;v jsonb;entry record;typ text;k text;allowed text[];seen text[];slots text[];complete boolean;numval numeric;
begin
 perform cri_homework_private.require(jsonb_typeof(p_responses)='object' and octet_length(p_responses::text)<=500000,'invalid-responses');
 for entry in select key,value from jsonb_each(p_responses) loop
  select x.block into b from jsonb_array_elements(p_doc->'steps') s cross join lateral jsonb_array_elements(s.value->'blocks') x(block) where x.block->>'id'=entry.key and x.block->>'type'<>'text';
  perform cri_homework_private.require(b is not null,'unknown-response');
  v:=entry.value;typ:=b->>'type';
  if typ in ('single','multiple','boolean','ordering','matching') then
   select array_agg(value->>'id') into allowed from jsonb_array_elements(b->'options');
  end if;
  if typ in ('single','boolean') then perform cri_homework_private.require(jsonb_typeof(v)='string' and (v#>>'{}')=any(allowed),'invalid-choice');
  elsif typ in ('multiple','ordering') then
   perform cri_homework_private.require(jsonb_typeof(v)='array','invalid-selection');seen:='{}';
   for k in select value#>>'{}' from jsonb_array_elements(v) loop perform cri_homework_private.require(k=any(allowed) and not k=any(seen),'invalid-selection');seen:=array_append(seen,k);end loop;
   perform cri_homework_private.require(not exists(select 1 from jsonb_array_elements(v) z where jsonb_typeof(z.value)<>'string'),'invalid-selection');
  elsif typ in ('open','completion') then perform cri_homework_private.require(cri_homework_private.txt(v,12000,false),'invalid-text-response');
  elsif typ='numeric' then perform cri_homework_private.require(cri_homework_private.txt(v,64,false),'invalid-number-response');
  elsif typ in ('matching','table-completion') then
   perform cri_homework_private.require(jsonb_typeof(v)='object','invalid-slots');
   select array_agg(value->>'id') into slots from jsonb_array_elements(case when typ='matching' then b->'pairs' else b->'rows' end);
   perform cri_homework_private.require(not exists(select 1 from jsonb_each(v) z where not z.key=any(slots) or (case when typ='matching' then jsonb_typeof(z.value)='string' and (z.value#>>'{}')=any(allowed) else cri_homework_private.txt(z.value,500,false) end) is distinct from true),'invalid-slot');
  else raise exception using errcode='22023',message='unknown-exercise';end if;
 end loop;
 if p_final then
  for b in select x.block from jsonb_array_elements(p_doc->'steps') s cross join lateral jsonb_array_elements(s.value->'blocks') x(block) where x.block->>'type'<>'text' and x.block->'required'='true'::jsonb loop
   v:=p_responses->(b->>'id');typ:=b->>'type';complete:=v is not null;
   if complete then
    if typ='multiple' then complete:=jsonb_array_length(v)>0;
    elsif typ='ordering' then complete:=jsonb_array_length(v)=jsonb_array_length(b->'options');
    elsif typ in ('open','completion') then complete:=length(btrim(regexp_replace(normalize(v#>>'{}',NFKC),'[[:space:]]+',' ','g')))>0;
    elsif typ='numeric' then
     complete:=btrim(v#>>'{}')~'^[+-]?([0-9]+([.,][0-9]+)?|[.,][0-9]+)$';
     if complete then numval:=replace(btrim(v#>>'{}'),',','.')::numeric;complete:=abs(numval)<=1000000000000;end if;
    elsif typ in ('matching','table-completion') then
     complete:=not exists(select 1 from jsonb_array_elements(case when typ='matching' then b->'pairs' else b->'rows' end) z where not v ? (z.value->>'id') or (typ='table-completion' and length(btrim(regexp_replace(normalize(v->>(z.value->>'id'),NFKC),'[[:space:]]+',' ','g')))=0));
    end if;
   end if;
   perform cri_homework_private.require(complete,'required-missing');
  end loop;
 end if;
end $$;

-- Separate draft completeness policy: empty fields are permitted, malformed values are not.
create function cri_homework_private.draft_accepted(p jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare l text;v jsonb;
begin
 perform cri_homework_private.require(jsonb_typeof(p)='object','invalid-accepted');
 foreach l in array array['it','en'] loop
  perform cri_homework_private.require(jsonb_typeof(p->l)='array','invalid-accepted');
  perform cri_homework_private.require(jsonb_array_length(p->l)<=30,'invalid-accepted');
  for v in select value from jsonb_array_elements(p->l) loop perform cri_homework_private.require(cri_homework_private.txt(v,500,false),'invalid-accepted');end loop;
 end loop;
 return jsonb_build_object('it',p->'it','en',p->'en');
end $$;
create function cri_homework_private.canonical_draft(p jsonb,p_course text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 s jsonb;b jsonb;o jsonb;r jsonb;v jsonb;pub jsonb;steps jsonb:='[]';blocks jsonb;opts jsonb;rows jsonb;
 ids text[]:='{}';module_ids text[]:='{}';option_ids text[];option_text text[];correct_ids text[];
 k text;typ text;n integer:=0;points integer:=0;normalized text;
begin
 perform cri_homework_private.require(jsonb_typeof(p)='object' and octet_length(p::text)<=1000000,'invalid-document');
 perform cri_homework_private.require(p->'schema'='1'::jsonb and cri_homework_private.safe_id(p->>'id') and p->>'courseId'=p_course,'invalid-course');
 perform cri_homework_private.require(cri_homework_private.txt(p->'title',200,false) and cri_homework_private.txt(p->'instructions',12000,false) and cri_homework_private.int_between(p->'minutes',0,600) and jsonb_typeof(p->'scored')='boolean','invalid-metadata');
 perform cri_homework_private.require(jsonb_typeof(p->'modules')='array','invalid-modules');
 perform cri_homework_private.require(jsonb_array_length(p->'modules')<=100,'invalid-modules');
 for v in select value from jsonb_array_elements(p->'modules') loop
  k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and cri_homework_private.safe_id(k) and not k=any(module_ids),'invalid-module');module_ids:=array_append(module_ids,k);
 end loop;
 perform cri_homework_private.require(jsonb_typeof(p->'steps')='array','invalid-steps');
 perform cri_homework_private.require(jsonb_array_length(p->'steps')<=50,'invalid-steps');
 for s in select value from jsonb_array_elements(p->'steps') loop
  k:=s->>'id';
  perform cri_homework_private.require(jsonb_typeof(s)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(s->'title',200,false) and jsonb_typeof(s->'blocks')='array','invalid-step');
  ids:=array_append(ids,k);blocks:='[]';
  perform cri_homework_private.require(jsonb_array_length(s->'blocks')<=100,'invalid-block-count');
  for b in select value from jsonb_array_elements(s->'blocks') loop
   k:=b->>'id';typ:=b->>'type';
   perform cri_homework_private.require(jsonb_typeof(b)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and typ in ('text','single','multiple','boolean','matching','ordering','completion','open','numeric','table-completion') and cri_homework_private.txt(b->'prompt',12000,false) and jsonb_typeof(b->'required')='boolean' and cri_homework_private.int_between(b->'points',0,100),'invalid-block');
   ids:=array_append(ids,k);
   pub:=jsonb_build_object('id',k,'type',typ,'prompt',b->'prompt','required',b->'required','points',b->'points');
   if typ='text' then perform cri_homework_private.require(b->'required'='false'::jsonb and b->'points'='0'::jsonb,'invalid-text');
   else n:=n+1;points:=points+(b->>'points')::integer;end if;
   if typ in ('single','multiple','boolean','matching','ordering') then
    perform cri_homework_private.require(jsonb_typeof(b->'options')='array','invalid-options');
    perform cri_homework_private.require(jsonb_array_length(b->'options')<=30,'invalid-options');
    option_ids:='{}';option_text:='{}';opts:='[]';
    for o in select value from jsonb_array_elements(b->'options') loop
     k:=o->>'id';normalized:=lower(normalize(btrim(o->>'text'),NFKC));
     perform cri_homework_private.require(jsonb_typeof(o)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(o->'text',1000,false),'invalid-option');
     ids:=array_append(ids,k);option_ids:=array_append(option_ids,k);option_text:=array_append(option_text,normalized);
     opts:=opts||jsonb_build_array(jsonb_build_object('id',k,'text',o->'text'));
    end loop;
    pub:=pub||jsonb_build_object('options',opts,'correct','[]'::jsonb);
    if typ='matching' then
     perform cri_homework_private.require(jsonb_typeof(b->'pairs')='array','invalid-pairs');
     perform cri_homework_private.require(jsonb_array_length(b->'pairs')<=30,'invalid-pairs');
     rows:='[]';
     for r in select value from jsonb_array_elements(b->'pairs') loop
      k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000,false) and (r->>'answer'='' or r->>'answer'=any(option_ids)),'invalid-pair');ids:=array_append(ids,k);
      rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt','answer',r->'answer'));
     end loop;
     pub:=pub||jsonb_build_object('pairs',rows);
    else
     perform cri_homework_private.require(jsonb_typeof(b->'correct')='array','invalid-key');
     correct_ids:='{}';
     for v in select value from jsonb_array_elements(b->'correct') loop
      k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and k=any(option_ids) and not k=any(correct_ids),'invalid-key');correct_ids:=array_append(correct_ids,k);
     end loop;
     pub:=pub||jsonb_build_object('correct',b->'correct');
    end if;
   elsif typ='completion' then pub:=pub||jsonb_build_object('accepted',cri_homework_private.draft_accepted(b->'accepted'));
   elsif typ='open' then perform cri_homework_private.require(cri_homework_private.txt(b->'rubric',12000,false),'invalid-rubric');pub:=pub||jsonb_build_object('rubric',b->'rubric');
   elsif typ='numeric' then
    perform cri_homework_private.require(cri_homework_private.number_between(b->'expected',-1000000000000,1000000000000) and cri_homework_private.number_between(b->'tolerance',0,1000000000000) and cri_homework_private.txt(b->'unit',80,false),'invalid-numeric');
    pub:=pub||jsonb_build_object('unit',b->'unit','expected',b->'expected','tolerance',b->'tolerance');
   elsif typ='table-completion' then
    perform cri_homework_private.require(jsonb_typeof(b->'columns')='array' and jsonb_typeof(b->'rows')='array' and jsonb_typeof(b->'partialCredit')='boolean','invalid-table');
    perform cri_homework_private.require(jsonb_array_length(b->'columns')=2 and jsonb_array_length(b->'rows')<=20,'invalid-table');
    for v in select value from jsonb_array_elements(b->'columns') loop perform cri_homework_private.require(cri_homework_private.txt(v,120,false),'invalid-column');end loop;
    rows:='[]';
    for r in select value from jsonb_array_elements(b->'rows') loop
     k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000,false),'invalid-row');ids:=array_append(ids,k);
     rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt','accepted',cri_homework_private.draft_accepted(r->'accepted')));
    end loop;
    pub:=pub||jsonb_build_object('columns',b->'columns','rows',rows,'partialCredit',b->'partialCredit');
   end if;
   blocks:=blocks||jsonb_build_array(pub);
  end loop;
  steps:=steps||jsonb_build_array(jsonb_build_object('id',s->'id','title',s->'title','blocks',blocks));
 end loop;
 return jsonb_build_object('schema',1,'id',p->'id','courseId',p->'courseId','title',p->'title','instructions',p->'instructions','modules',p->'modules','minutes',p->'minutes','scored',p->'scored','steps',steps);
end $$;


-- HW-04 candidate authorization, editorial lifecycle and assignment materialization.
alter table cri_homework_private.documents add column review_note text not null default '' check(length(review_note)<=2000);

create function cri_homework_private.deny() returns void language plpgsql set search_path='' as $$
begin raise exception using errcode='42501',message='not-authorized';end $$;
create function cri_homework_private.conflict() returns void language plpgsql set search_path='' as $$
begin raise exception using errcode='40001',message='revision-conflict';end $$;
create function cri_homework_private.is_staff(p_edition uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.cri_course_editions e join public.cri_course_versions v on v.organization_id=e.organization_id and v.course_id=e.course_id and v.course_version=e.course_version
 where e.id=p_edition and v.status='published' and cri_schedule_private.active_course_staff(e.organization_id,e.course_id))
$$;
create function cri_homework_private.is_learner(p_edition uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.uid())=p_user and exists(select 1 from public.cri_course_editions e join public.cri_course_enrollments n on n.edition_id=e.id
 where e.id=p_edition and n.user_id=p_user and cri_schedule_private.member(e.organization_id,array['learner']) and cri_schedule_private.edition_access(e.id))
$$;
create function cri_homework_private.can_author(p_doc cri_homework_private.documents) returns boolean language sql stable security definer set search_path='' as $$
 select p_doc.owner_id=(select auth.uid()) and exists(select 1 from public.cri_course_editions e
 where e.organization_id=p_doc.organization_id and e.course_id=p_doc.course_id and e.course_version=p_doc.course_version and cri_homework_private.is_staff(e.id))
$$;
create function cri_homework_private.record_audit(p_action text,p_object uuid,p_details jsonb default '{}') returns void language sql set search_path='' as $$
 insert into cri_homework_private.audit(actor_id,action,object_id,details) values((select auth.uid()),p_action,p_object,p_details)
$$;
-- There is no separate staff grant: invite collaborators in the personal course roster.
create function cri_homework_private.staff_set(p_edition uuid,p_user uuid,p_active boolean) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform cri_homework_private.deny();return null;end $$;
create function cri_homework_private.staff_editions(p_course text,p_course_version integer,p_organization uuid default null,p_edition uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'organizationId',e.organization_id) order by e.title,e.id),'[]'::jsonb)
 from public.cri_course_editions e where (p_course is null or e.course_id=p_course) and (p_course_version is null or e.course_version=p_course_version) and (p_organization is null or e.organization_id=p_organization) and (p_edition is null or e.id=p_edition) and cri_homework_private.is_staff(e.id)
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
create function cri_homework_private.document_list(p_course text,p_course_version integer,p_organization uuid default null,p_edition uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'title',d.draft->>'title','revision',d.revision,'state',d.state,'organizationId',d.organization_id,'canEdit',cri_homework_private.can_author(d)) order by d.updated_at desc,d.id),'[]'::jsonb)
 from (select d0.* from cri_homework_private.documents d0 where d0.course_id=p_course and d0.course_version=p_course_version and (p_organization is null or d0.organization_id=p_organization) and (p_edition is null or exists(select 1 from public.cri_course_editions e where e.id=p_edition and e.organization_id=d0.organization_id and e.course_id=d0.course_id and e.course_version=d0.course_version)) and (cri_homework_private.can_author(d0) or (d0.state='IN_REVIEW' and d0.owner_id<>(select auth.uid()) and cri_schedule_private.member(d0.organization_id,array['reviewer']))) order by d0.updated_at desc,d0.id limit 500) d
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
begin perform cri_homework_private.deny();return null;end $$;

-- HW-05 candidate: authoritative response persistence and immutable submissions; no real learner onboarding.
create function cri_homework_private.effective_due(a cri_homework_private.assignments,r cri_homework_private.recipients)
returns timestamptz language sql immutable set search_path='' as $$select coalesce(r.due_override,a.due_at)$$;
create function cri_homework_private.effective_late(a cri_homework_private.assignments,r cri_homework_private.recipients)
returns timestamptz language sql immutable set search_path='' as $$select case when r.cycle>1 then cri_homework_private.effective_due(a,r) when a.late_until is null then null else greatest(a.late_until,cri_homework_private.effective_due(a,r)) end$$;
create function cri_homework_private.receipt(s cri_homework_private.submissions)
returns jsonb language sql immutable set search_path='' as $$select jsonb_build_object('id',s.id,'versionId',s.version_id,'cycle',s.cycle,'submittedAt',s.submitted_at,'late',s.late,'state','SUBMITTED')$$;
create function cri_homework_private.check_window(a cri_homework_private.assignments,r cri_homework_private.recipients,p_now timestamptz)
returns void language plpgsql set search_path='' as $$
declare due timestamptz;late_until timestamptz;
begin
 if a.cancelled or r.state not in ('ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION') or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 if p_now<greatest(a.available_at,coalesce(r.reopened_at,a.available_at)) then raise exception using errcode='22023',message='not-available';end if;
 due:=cri_homework_private.effective_due(a,r);late_until:=cri_homework_private.effective_late(a,r);
 if due is not null and p_now>due and (r.cycle>1 or not a.allow_late or (late_until is not null and p_now>late_until)) then raise exception using errcode='22023',message='deadline-passed';end if;
end $$;

create function cri_homework_private.learner_list(p_course text,p_course_version integer,p_organization uuid default null,p_edition uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'assignmentId',a.id,'versionId',v.id,'version',v.version,'title',case when v.withdrawn then 'Withdrawn' else v.learner_document->>'title' end,'editionId',e.id,'editionTitle',e.title,'eventId',a.event_id,'availableAt',greatest(a.available_at,coalesce(r.reopened_at,a.available_at)),'dueAt',cri_homework_private.effective_due(a,r),'allowLate',(a.allow_late and r.cycle=1),'lateUntil',cri_homework_private.effective_late(a,r),'state',case when v.withdrawn then 'WITHDRAWN' when a.cancelled then 'CANCELLED' else r.state end,'revision',r.revision) order by cri_homework_private.effective_due(a,r) nulls last,r.id),'[]'::jsonb)
 from cri_homework_private.recipients r join cri_homework_private.assignments a on a.id=r.assignment_id
 join cri_homework_private.versions v on v.id=a.version_id join public.cri_course_editions e on e.id=a.edition_id
 where r.learner_id=(select auth.uid()) and r.state<>'REVOKED' and (p_course is null or e.course_id=p_course) and (p_course_version is null or e.course_version=p_course_version) and (p_organization is null or e.organization_id=p_organization) and (p_edition is null or e.id=p_edition) and cri_homework_private.is_learner(e.id,r.learner_id)
$$;
create function cri_homework_private.learner_get(p_recipient uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;s cri_homework_private.submissions%rowtype;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id;
 select * into s from cri_homework_private.submissions where recipient_id=r.id order by cycle desc limit 1;
 if a.cancelled or v.withdrawn then
  return jsonb_build_object('id',r.id,'assignmentId',a.id,'state',case when v.withdrawn then 'WITHDRAWN' else 'CANCELLED' end,'receipt',case when s.id is null then null else cri_homework_private.receipt(s) end);
 end if;
 if statement_timestamp()<greatest(a.available_at,coalesce(r.reopened_at,a.available_at)) then raise exception using errcode='22023',message='not-available';end if;
 return jsonb_build_object('id',r.id,'assignmentId',a.id,'versionId',v.id,'document',v.learner_document,'state',r.state,'revision',r.revision,'responses',r.responses,'serverNow',statement_timestamp(),'cycle',r.cycle,'revisionReason',r.revision_reason,'availableAt',greatest(a.available_at,coalesce(r.reopened_at,a.available_at)),'dueAt',cri_homework_private.effective_due(a,r),'allowLate',(a.allow_late and r.cycle=1),'lateUntil',cri_homework_private.effective_late(a,r),'receipt',case when s.id is null then null else cri_homework_private.receipt(s) end);
end $$;
create function cri_homework_private.responses_save(p_recipient uuid,p_expected integer,p_responses jsonb,p_op uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;ts timestamptz;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id for share;
 perform cri_homework_private.require(p_op is not null and p_expected>=0,'invalid-request');
 if r.last_save_op=p_op then
  if r.state='IN_PROGRESS' and not a.cancelled and not v.withdrawn and r.last_save_expected=p_expected and r.responses=p_responses then return jsonb_build_object('id',r.id,'revision',r.revision,'state',r.state,'savedAt',r.updated_at);end if;
  perform cri_homework_private.conflict();
 end if;
 if r.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 ts:=clock_timestamp();perform cri_homework_private.check_window(a,r,ts);
 perform cri_homework_private.validate_responses(v.learner_document,p_responses,false);
 update cri_homework_private.recipients set responses=p_responses,state='IN_PROGRESS',revision=revision+1,last_save_op=p_op,last_save_expected=p_expected,updated_at=ts where id=p_recipient returning * into r;
 return jsonb_build_object('id',r.id,'revision',r.revision,'state',r.state,'savedAt',r.updated_at);
end $$;
create function cri_homework_private.submission_create(p_recipient uuid,p_expected integer,p_op uuid,p_language text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;s cri_homework_private.submissions%rowtype;ts timestamptz;due timestamptz;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 perform cri_homework_private.require(p_op is not null and p_expected>=0 and p_language in ('it','en'),'invalid-request');
 select * into s from cri_homework_private.submissions where recipient_id=r.id and op_id=p_op;
 if found then
  if s.cycle=r.cycle and s.expected_revision=p_expected and s.language=p_language then return cri_homework_private.receipt(s);end if;
  perform cri_homework_private.conflict();
 end if;
 if r.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id for share;
 ts:=clock_timestamp();perform cri_homework_private.check_window(a,r,ts);
 perform cri_homework_private.validate_responses(v.learner_document,r.responses,true);
 due:=cri_homework_private.effective_due(a,r);
 insert into cri_homework_private.submissions(recipient_id,version_id,op_id,expected_revision,response_snapshot,policy_snapshot,language,submitted_at,late,cycle)
 values(r.id,a.version_id,p_op,p_expected,r.responses,jsonb_build_object('availableAt',greatest(a.available_at,coalesce(r.reopened_at,a.available_at)),'dueAt',due,'allowLate',(a.allow_late and r.cycle=1),'lateUntil',cri_homework_private.effective_late(a,r)),p_language,ts,coalesce(ts>due,false),r.cycle) returning * into s;
 update cri_homework_private.recipients set state='SUBMITTED',revision=revision+1,updated_at=ts where id=r.id;
 perform cri_homework_private.record_audit('submission-created',s.id,jsonb_build_object('recipientId',r.id,'versionId',a.version_id));
 return cri_homework_private.receipt(s);
end $$;
create function cri_homework_private.recipient_extend(p_recipient uuid,p_expected integer,p_due timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;old_due timestamptz;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from r.revision or a.cancelled or r.state not in ('ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION') then perform cri_homework_private.conflict();end if;
 old_due:=cri_homework_private.effective_due(a,r);
 perform cri_homework_private.require(old_due is not null and p_due is not null and isfinite(p_due) and p_due>old_due and p_due>clock_timestamp(),'invalid-extension');
 update cri_homework_private.recipients set due_override=p_due,revision=revision+1,last_save_op=null,last_save_expected=null,updated_at=clock_timestamp() where id=r.id returning * into r;
 perform cri_homework_private.record_audit('recipient-extended',r.id,jsonb_build_object('previousDueAt',old_due,'dueAt',p_due));
 return jsonb_build_object('id',r.id,'revision',r.revision,'dueAt',p_due);
end $$;
create function cri_homework_private.assignment_cancel(p_assignment uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare a cri_homework_private.assignments%rowtype;
begin
 select * into a from cri_homework_private.assignments where id=p_assignment for update;
 if not found or cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from a.revision or a.cancelled then perform cri_homework_private.conflict();end if;
 update cri_homework_private.assignments set cancelled=true,revision=revision+1 where id=a.id returning * into a;
 perform cri_homework_private.record_audit('assignment-cancelled',a.id);
 return jsonb_build_object('id',a.id,'revision',a.revision,'cancelled',true);
end $$;
create function cri_homework_private.staff_assignments(p_edition uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if cri_homework_private.is_staff(p_edition) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'revision',a.revision,'title',case when v.withdrawn then 'Withdrawn' else v.learner_document->>'title' end,'versionId',v.id,'version',v.version,'availableAt',a.available_at,'dueAt',a.due_at,'cancelled',a.cancelled,'recipientCount',(select count(*) from cri_homework_private.recipients r where r.assignment_id=a.id),'submittedCount',(select count(*) from cri_homework_private.recipients r where r.assignment_id=a.id and r.state in ('SUBMITTED','IN_REVIEW','GRADED'))) order by a.created_at desc,a.id),'[]'::jsonb) into result
 from cri_homework_private.assignments a join cri_homework_private.versions v on v.id=a.version_id where a.edition_id=p_edition;
 return result;
end $$;

-- Explicit API allowlist. No direct table privileges; private helpers are not callable by clients.
revoke all on all functions in schema cri_homework_private from public,anon,authenticated;
grant execute on function cri_homework_private.staff_set(uuid,uuid,boolean) to authenticated;
create function public.cri_homework_staff_set(p_edition uuid,p_user uuid,p_active boolean) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.staff_set(p_edition,p_user,p_active)$$;
revoke all on function public.cri_homework_staff_set(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.cri_homework_staff_set(uuid,uuid,boolean) to authenticated;
grant execute on function cri_homework_private.staff_candidates(uuid) to authenticated;
create function public.cri_homework_staff_candidates(p_edition uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.staff_candidates(p_edition)$$;
revoke all on function public.cri_homework_staff_candidates(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_staff_candidates(uuid) to authenticated;
grant execute on function cri_homework_private.staff_editions(text,integer,uuid,uuid) to authenticated;
create function public.cri_homework_staff_editions(p_course text,p_course_version integer,p_organization uuid default null,p_edition uuid default null) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.staff_editions(p_course,p_course_version,p_organization,p_edition)$$;
revoke all on function public.cri_homework_staff_editions(text,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_staff_editions(text,integer,uuid,uuid) to authenticated;
grant execute on function cri_homework_private.document_create(uuid,jsonb) to authenticated;
create function public.cri_homework_document_create(p_edition uuid,p_draft jsonb) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.document_create(p_edition,p_draft)$$;
revoke all on function public.cri_homework_document_create(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cri_homework_document_create(uuid,jsonb) to authenticated;
grant execute on function cri_homework_private.document_save(uuid,integer,jsonb) to authenticated;
create function public.cri_homework_document_save(p_document uuid,p_expected integer,p_draft jsonb) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.document_save(p_document,p_expected,p_draft)$$;
revoke all on function public.cri_homework_document_save(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.cri_homework_document_save(uuid,integer,jsonb) to authenticated;
grant execute on function cri_homework_private.document_get(uuid) to authenticated;
create function public.cri_homework_document_get(p_document uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.document_get(p_document)$$;
revoke all on function public.cri_homework_document_get(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_document_get(uuid) to authenticated;
grant execute on function cri_homework_private.document_list(text,integer,uuid,uuid) to authenticated;
create function public.cri_homework_document_list(p_course text,p_course_version integer,p_organization uuid default null,p_edition uuid default null) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.document_list(p_course,p_course_version,p_organization,p_edition)$$;
revoke all on function public.cri_homework_document_list(text,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_document_list(text,integer,uuid,uuid) to authenticated;
grant execute on function cri_homework_private.document_request_review(uuid,integer) to authenticated;
create function public.cri_homework_document_request_review(p_document uuid,p_expected integer) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.document_request_review(p_document,p_expected)$$;
revoke all on function public.cri_homework_document_request_review(uuid,integer) from public,anon,authenticated;
grant execute on function public.cri_homework_document_request_review(uuid,integer) to authenticated;
grant execute on function cri_homework_private.document_decide(uuid,integer,boolean,text) to authenticated;
create function public.cri_homework_document_decide(p_document uuid,p_expected integer,p_approve boolean,p_note text) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.document_decide(p_document,p_expected,p_approve,p_note)$$;
revoke all on function public.cri_homework_document_decide(uuid,integer,boolean,text) from public,anon,authenticated;
grant execute on function public.cri_homework_document_decide(uuid,integer,boolean,text) to authenticated;
grant execute on function cri_homework_private.versions_list(uuid) to authenticated;
create function public.cri_homework_versions_list(p_edition uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.versions_list(p_edition)$$;
revoke all on function public.cri_homework_versions_list(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_versions_list(uuid) to authenticated;
grant execute on function cri_homework_private.assignment_create(uuid,uuid,uuid,uuid[],timestamptz,timestamptz,boolean,timestamptz,uuid) to authenticated;
create function public.cri_homework_assignment_create(p_edition uuid,p_version uuid,p_event uuid,p_recipients uuid[],p_available timestamptz,p_due timestamptz,p_allow_late boolean,p_late_until timestamptz,p_request uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.assignment_create(p_edition,p_version,p_event,p_recipients,p_available,p_due,p_allow_late,p_late_until,p_request)$$;
revoke all on function public.cri_homework_assignment_create(uuid,uuid,uuid,uuid[],timestamptz,timestamptz,boolean,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_assignment_create(uuid,uuid,uuid,uuid[],timestamptz,timestamptz,boolean,timestamptz,uuid) to authenticated;
grant execute on function cri_homework_private.learner_list(text,integer,uuid,uuid) to authenticated;
create function public.cri_homework_learner_list(p_course text,p_course_version integer,p_organization uuid default null,p_edition uuid default null) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.learner_list(p_course,p_course_version,p_organization,p_edition)$$;
revoke all on function public.cri_homework_learner_list(text,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_learner_list(text,integer,uuid,uuid) to authenticated;
grant execute on function cri_homework_private.learner_get(uuid) to authenticated;
create function public.cri_homework_learner_get(p_recipient uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.learner_get(p_recipient)$$;
revoke all on function public.cri_homework_learner_get(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_learner_get(uuid) to authenticated;
grant execute on function cri_homework_private.responses_save(uuid,integer,jsonb,uuid) to authenticated;
create function public.cri_homework_responses_save(p_recipient uuid,p_expected integer,p_responses jsonb,p_op uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.responses_save(p_recipient,p_expected,p_responses,p_op)$$;
revoke all on function public.cri_homework_responses_save(uuid,integer,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_responses_save(uuid,integer,jsonb,uuid) to authenticated;
grant execute on function cri_homework_private.submission_create(uuid,integer,uuid,text) to authenticated;
create function public.cri_homework_submission_create(p_recipient uuid,p_expected integer,p_op uuid,p_language text) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.submission_create(p_recipient,p_expected,p_op,p_language)$$;
revoke all on function public.cri_homework_submission_create(uuid,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.cri_homework_submission_create(uuid,integer,uuid,text) to authenticated;
grant execute on function cri_homework_private.recipient_extend(uuid,integer,timestamptz) to authenticated;
create function public.cri_homework_recipient_extend(p_recipient uuid,p_expected integer,p_due timestamptz) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.recipient_extend(p_recipient,p_expected,p_due)$$;
revoke all on function public.cri_homework_recipient_extend(uuid,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.cri_homework_recipient_extend(uuid,integer,timestamptz) to authenticated;
grant execute on function cri_homework_private.assignment_cancel(uuid,integer) to authenticated;
create function public.cri_homework_assignment_cancel(p_assignment uuid,p_expected integer) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.assignment_cancel(p_assignment,p_expected)$$;
revoke all on function public.cri_homework_assignment_cancel(uuid,integer) from public,anon,authenticated;
grant execute on function public.cri_homework_assignment_cancel(uuid,integer) to authenticated;
grant execute on function cri_homework_private.staff_assignments(uuid) to authenticated;
create function public.cri_homework_staff_assignments(p_edition uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.staff_assignments(p_edition)$$;
revoke all on function public.cri_homework_staff_assignments(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_staff_assignments(uuid) to authenticated;

-- HW-05 review, release and new immutable submission cycle. Candidate only.
create table cri_homework_private.reviews (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references cri_homework_private.submissions(id) on delete restrict,
 review_number integer not null default 1 check(review_number>0),
 grader_id uuid not null references auth.users(id) on delete restrict,
 revision integer not null default 1 check(revision>0),
 items jsonb not null check(jsonb_typeof(items)='array' and octet_length(items::text)<=1000000),
 feedback text not null default '' check(length(feedback)<=12000),
 correction_reason text check(length(correction_reason)<=12000),
 released_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 unique(submission_id,review_number)
);
alter table cri_homework_private.reviews enable row level security;
revoke all on cri_homework_private.reviews from public,anon,authenticated;
create function cri_homework_private.normalize_answer(t text) returns text language sql immutable set search_path='' as $$
 select lower(btrim(regexp_replace(normalize(t,NFKC),'[[:space:]]+',' ','g')))
$$;
create function cri_homework_private.accepted_credit(keys jsonb,v jsonb,l text) returns numeric language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='string' and length(cri_homework_private.normalize_answer(v#>>'{}'))>0 and exists(select 1 from jsonb_array_elements_text(keys->l) x where cri_homework_private.normalize_answer(x)=cri_homework_private.normalize_answer(v#>>'{}')) then 1 else 0 end
$$;
create function cri_homework_private.exercise_credit(b jsonb,v jsonb,l text) returns numeric language plpgsql immutable set search_path='' as $$
declare typ text:=b->>'type';hits integer;total integer;n numeric;expected numeric;tol numeric;eps numeric;
begin
 if v is null then return 0;end if;
 if typ='open' then return case when length(cri_homework_private.normalize_answer(v#>>'{}'))>0 then null else 0 end;
 elsif typ='completion' then return cri_homework_private.accepted_credit(b->'accepted',v,l);
 elsif typ in ('single','boolean') then return case when v=b->'correct'->0 then 1 else 0 end;
 elsif typ='multiple' then return case when jsonb_array_length(v)=jsonb_array_length(b->'correct') and v @> (b->'correct') then 1 else 0 end;
 elsif typ='ordering' then return case when v=b->'correct' then 1 else 0 end;
 elsif typ='matching' then return case when not exists(select 1 from jsonb_array_elements(b->'pairs') z where v->>(z.value->>'id') is distinct from z.value->>'answer') then 1 else 0 end;
 elsif typ='numeric' then
  if btrim(v#>>'{}') !~ '^[+-]?([0-9]+([.,][0-9]+)?|[.,][0-9]+)$' then return 0;end if;
  n:=replace(btrim(v#>>'{}'),',','.')::numeric;expected:=(b->>'expected')::numeric;tol:=(b->>'tolerance')::numeric;
  if abs(n)>1000000000000 then return 0;end if;
  -- Same boundary convention as the JS evaluator, including explicit zero tolerance.
  eps:=0.0000000000000004440892098500626*greatest(1,abs(n),abs(expected));
  return case when (tol=0 and n=expected) or (tol>0 and abs(n-expected)<=tol+eps) then 1 else 0 end;
 elsif typ='table-completion' then
  select count(*),count(*) filter(where cri_homework_private.accepted_credit(z.value->'accepted',v->(z.value->>'id'),l)=1) into total,hits from jsonb_array_elements(b->'rows') z;
  if exists(select 1 from jsonb_array_elements(b->'rows') z where not v ? (z.value->>'id') or length(cri_homework_private.normalize_answer(v->>(z.value->>'id')))=0) then return 0;end if;
  return case when b->'partialCredit'='true'::jsonb then hits::numeric/total when hits=total then 1 else 0 end;
 end if;
 raise exception using errcode='22023',message='unknown-exercise';
end $$;
create function cri_homework_private.staff_recipient(p_recipient uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;v cri_homework_private.versions%rowtype;s cri_homework_private.submissions%rowtype;rv cri_homework_private.reviews%rowtype;doc jsonb;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict v from cri_homework_private.versions where id=a.version_id;
 select * into s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 if s.id is not null then
  select * into rv from cri_homework_private.reviews where submission_id=s.id order by review_number desc limit 1;
  select authored_document into doc from cri_homework_private.version_secrets where version_id=v.id;
 end if;
 return jsonb_build_object('id',r.id,'learnerId',r.learner_id,'state',r.state,'cycle',r.cycle,'revision',r.revision,'cancelled',a.cancelled,'withdrawn',v.withdrawn,'dueAt',cri_homework_private.effective_due(a,r),'document',doc,'submission',case when s.id is null then null else jsonb_build_object('id',s.id,'responses',s.response_snapshot,'language',s.language,'submittedAt',s.submitted_at) end,'review',case when rv.id is null then null else jsonb_build_object('id',rv.id,'revision',rv.revision,'items',rv.items,'feedback',rv.feedback,'releasedAt',rv.released_at,'reviewNumber',rv.review_number) end);
end $$;
create function cri_homework_private.staff_recipients(p_assignment uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a cri_homework_private.assignments%rowtype;result jsonb;
begin
 select * into a from cri_homework_private.assignments where id=p_assignment;
 if not found or cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'learnerId',r.learner_id,'displayName',coalesce(nullif(p.display_name,''),r.learner_id::text),'state',r.state,'revision',r.revision,'cycle',r.cycle,'dueAt',cri_homework_private.effective_due(a,r)) order by coalesce(p.display_name,''),r.id),'[]') into result
 from cri_homework_private.recipients r left join public.cri_profiles p on p.user_id=r.learner_id where r.assignment_id=a.id;
 return result;
end $$;
create function cri_homework_private.review_start(p_recipient uuid,p_expected integer,p_correction_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;s cri_homework_private.submissions%rowtype;rv cri_homework_private.reviews%rowtype;doc jsonb;b jsonb;items jsonb:='[]';maxp numeric;c numeric;review_no integer:=1;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if p_expected is distinct from r.revision or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) or r.state not in ('SUBMITTED','GRADED') then perform cri_homework_private.conflict();end if;
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 if r.state='GRADED' then
  perform cri_homework_private.require(p_correction_reason is not null and length(btrim(p_correction_reason)) between 1 and 12000,'correction-reason-required');
  select * into strict rv from cri_homework_private.reviews where submission_id=s.id order by review_number desc limit 1;
  if rv.released_at is null then perform cri_homework_private.conflict();end if;
  review_no:=rv.review_number+1;items:=rv.items;
 else
  select authored_document into strict doc from cri_homework_private.version_secrets where version_id=s.version_id;
  for b in select x.block from jsonb_array_elements(doc->'steps') st cross join lateral jsonb_array_elements(st.value->'blocks') x(block) where x.block->>'type'<>'text' loop
   maxp:=case when doc->'scored'='true'::jsonb then (b->>'points')::numeric else 0 end;
   c:=cri_homework_private.exercise_credit(b,s.response_snapshot->(b->>'id'),s.language);
   items:=items||jsonb_build_array(jsonb_build_object('id',b->>'id','max',maxp,'points',c*maxp,'autoPoints',case when b->>'type'='open' then null else c*maxp end,'manual',b->>'type'='open','feedback','','overrideReason',''));
  end loop;
 end if;
 insert into cri_homework_private.reviews(submission_id,review_number,grader_id,items,feedback,correction_reason) values(s.id,review_no,(select auth.uid()),items,coalesce(rv.feedback,''),case when review_no>1 then p_correction_reason end) returning * into rv;
 update cri_homework_private.recipients set state='IN_REVIEW',revision=revision+1 where id=r.id;
 perform cri_homework_private.record_audit('review-started',rv.id,jsonb_build_object('submissionId',s.id,'reviewNumber',review_no));
 return cri_homework_private.staff_recipient(r.id);
end $$;
create function cri_homework_private.review_save(p_recipient uuid,p_review uuid,p_expected integer,p_items jsonb,p_feedback text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;rv cri_homework_private.reviews%rowtype;s cri_homework_private.submissions%rowtype;i jsonb;edit jsonb;result jsonb:='[]';pt numeric;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if r.state<>'IN_REVIEW' or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 select * into rv from cri_homework_private.reviews where id=p_review and submission_id=s.id for update;
 if not found or rv.released_at is not null or rv.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(jsonb_typeof(p_items)='array' and octet_length(p_items::text)<=1000000 and p_feedback is not null and length(p_feedback)<=12000,'invalid-review');
 perform cri_homework_private.require(jsonb_array_length(p_items)=jsonb_array_length(rv.items),'invalid-review-items');
 for i in select value from jsonb_array_elements(rv.items) loop
  perform cri_homework_private.require((select count(*) from jsonb_array_elements(p_items) z where z.value->>'id'=i->>'id')=1,'invalid-item');
  select value into edit from jsonb_array_elements(p_items) where value->>'id'=i->>'id';
  perform cri_homework_private.require(cri_homework_private.txt(edit->'feedback',12000,false) and cri_homework_private.txt(edit->'overrideReason',1000,false) and (edit->'points'='null'::jsonb and i->'manual'='true'::jsonb or cri_homework_private.number_between(edit->'points',0,(i->>'max')::numeric)),'invalid-grade');
  pt:=(edit->>'points')::numeric;
  if i->'manual'='false'::jsonb and pt is distinct from (i->>'autoPoints')::numeric then perform cri_homework_private.require(length(btrim(edit->>'overrideReason'))>0,'override-reason-required');end if;
  result:=result||jsonb_build_array(i||jsonb_build_object('points',pt,'feedback',edit->>'feedback','overrideReason',edit->>'overrideReason'));
 end loop;
 update cri_homework_private.reviews set items=result,feedback=p_feedback,revision=revision+1,grader_id=(select auth.uid()) where id=rv.id returning * into rv;
 perform cri_homework_private.record_audit('review-saved',rv.id,jsonb_build_object('revision',rv.revision));
 return cri_homework_private.staff_recipient(r.id);
end $$;
create function cri_homework_private.review_release(p_recipient uuid,p_review uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;s cri_homework_private.submissions%rowtype;rv cri_homework_private.reviews%rowtype;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if r.state<>'IN_REVIEW' or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 select * into rv from cri_homework_private.reviews where id=p_review and submission_id=s.id for update;
 if not found or rv.released_at is not null or rv.revision is distinct from p_expected then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(not exists(select 1 from jsonb_array_elements(rv.items) z where jsonb_typeof(z.value->'points') is distinct from 'number'),'incomplete-review');
 update cri_homework_private.reviews set released_at=clock_timestamp(),revision=revision+1,grader_id=(select auth.uid()) where id=rv.id;
 update cri_homework_private.recipients set state='GRADED',revision=revision+1 where id=r.id;
 perform cri_homework_private.record_audit('review-released',rv.id);
 return cri_homework_private.staff_recipient(r.id);
end $$;
create function cri_homework_private.recipient_return(p_recipient uuid,p_expected integer,p_reason text,p_due timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;s cri_homework_private.submissions%rowtype;ts timestamptz:=clock_timestamp();
begin
 select * into r from cri_homework_private.recipients where id=p_recipient for update;
 if not found then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id for share;
 if cri_homework_private.is_staff(a.edition_id) is distinct from true then perform cri_homework_private.deny();end if;
 if r.revision is distinct from p_expected or r.state not in ('SUBMITTED','IN_REVIEW','GRADED') or a.cancelled or not exists(select 1 from cri_homework_private.versions where id=a.version_id and not withdrawn) then perform cri_homework_private.conflict();end if;
 perform cri_homework_private.require(p_reason is not null and length(btrim(p_reason)) between 1 and 12000 and p_due is not null and isfinite(p_due) and p_due>ts and r.cycle<1000,'invalid-return');
 select * into strict s from cri_homework_private.submissions where recipient_id=r.id and cycle=r.cycle;
 update cri_homework_private.recipients set cycle=cycle+1,state='RETURNED_FOR_REVISION',revision=revision+1,responses=s.response_snapshot,due_override=p_due,revision_reason=p_reason,reopened_at=ts,last_save_op=null,last_save_expected=null,updated_at=ts where id=r.id returning * into r;
 perform cri_homework_private.record_audit('revision-requested',r.id,jsonb_build_object('priorSubmission',s.id,'cycle',r.cycle,'dueAt',p_due));
 return jsonb_build_object('id',r.id,'state',r.state,'revision',r.revision,'cycle',r.cycle,'dueAt',p_due);
end $$;
create function cri_homework_private.learner_history(p_recipient uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r cri_homework_private.recipients%rowtype;a cri_homework_private.assignments%rowtype;result jsonb;
begin
 select * into r from cri_homework_private.recipients where id=p_recipient;
 if not found or r.learner_id is distinct from (select auth.uid()) or r.state='REVOKED' then perform cri_homework_private.deny();end if;
 select * into strict a from cri_homework_private.assignments where id=r.assignment_id;
 if cri_homework_private.is_learner(a.edition_id,r.learner_id) is distinct from true then perform cri_homework_private.deny();end if;
 select coalesce(jsonb_agg(jsonb_build_object('receipt',cri_homework_private.receipt(s),'responses',case when a.cancelled or v.withdrawn then null else s.response_snapshot end,'review',case when a.cancelled or v.withdrawn or rv.id is null then null else jsonb_build_object('id',rv.id,'reviewNumber',rv.review_number,'releasedAt',rv.released_at,'feedback',rv.feedback,'items',(select jsonb_agg(jsonb_build_object('id',z.value->'id','points',z.value->'points','max',z.value->'max','feedback',z.value->'feedback')) from jsonb_array_elements(rv.items) z)) end) order by s.cycle),'[]') into result
 from cri_homework_private.submissions s join cri_homework_private.versions v on v.id=s.version_id
 left join lateral(select * from cri_homework_private.reviews where submission_id=s.id and released_at is not null order by review_number desc limit 1) rv on true where s.recipient_id=r.id;
 return result;
end $$;

-- Assignment selector: only active enrolled learners and course-event metadata, scoped by edition.
create function cri_homework_private.assignment_options(p_edition uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.cri_course_editions%rowtype;roster jsonb;events jsonb;
begin
 if cri_homework_private.is_staff(p_edition) is distinct from true then perform cri_homework_private.deny();end if;
 select * into strict e from public.cri_course_editions where id=p_edition;
 select coalesce(jsonb_agg(jsonb_build_object('id',n.user_id,'displayName',coalesce(nullif(p.display_name,''),n.user_id::text)) order by coalesce(p.display_name,''),n.user_id),'[]') into roster
 from public.cri_course_enrollments n join public.cri_memberships m on m.user_id=n.user_id and m.organization_id=e.organization_id and m.role='learner' and m.active left join public.cri_profiles p on p.user_id=n.user_id where n.edition_id=e.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'date',c.event_date,'start',c.start_time,'type',c.type) order by c.event_date desc,c.start_time desc,c.id),'[]') into events
 from (select * from public.cri_calendar_events where edition_id=e.id and type in ('lesson','practice','exam') order by event_date desc,start_time desc,id limit 500) c;
 return jsonb_build_object('roster',roster,'events',events);
end $$;
create function cri_homework_private.admin_editions(p_course text,p_course_version integer) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'organizationId',e.organization_id) order by e.title,e.id),'[]')
 from public.cri_course_editions e where e.course_id=p_course and e.course_version=p_course_version and false -- Legacy staff-management UI retired; use course collaborators.
$$;

-- Revoke all new private helpers, then allow only explicitly authorized endpoints.
revoke all on function cri_homework_private.normalize_answer(text) from public,anon,authenticated;
revoke all on function cri_homework_private.accepted_credit(jsonb,jsonb,text) from public,anon,authenticated;
revoke all on function cri_homework_private.exercise_credit(jsonb,jsonb,text) from public,anon,authenticated;
revoke all on function cri_homework_private.staff_recipient(uuid) from public,anon,authenticated;
grant execute on function cri_homework_private.staff_recipient(uuid) to authenticated;
create function public.cri_homework_staff_recipient(p_recipient uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.staff_recipient(p_recipient)$$;
revoke all on function public.cri_homework_staff_recipient(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_staff_recipient(uuid) to authenticated;
revoke all on function cri_homework_private.staff_recipients(uuid) from public,anon,authenticated;
grant execute on function cri_homework_private.staff_recipients(uuid) to authenticated;
create function public.cri_homework_staff_recipients(p_assignment uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.staff_recipients(p_assignment)$$;
revoke all on function public.cri_homework_staff_recipients(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_staff_recipients(uuid) to authenticated;
revoke all on function cri_homework_private.review_start(uuid,integer,text) from public,anon,authenticated;
grant execute on function cri_homework_private.review_start(uuid,integer,text) to authenticated;
create function public.cri_homework_review_start(p_recipient uuid,p_expected integer,p_correction_reason text) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.review_start(p_recipient,p_expected,p_correction_reason)$$;
revoke all on function public.cri_homework_review_start(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.cri_homework_review_start(uuid,integer,text) to authenticated;
revoke all on function cri_homework_private.review_save(uuid,uuid,integer,jsonb,text) from public,anon,authenticated;
grant execute on function cri_homework_private.review_save(uuid,uuid,integer,jsonb,text) to authenticated;
create function public.cri_homework_review_save(p_recipient uuid,p_review uuid,p_expected integer,p_items jsonb,p_feedback text) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.review_save(p_recipient,p_review,p_expected,p_items,p_feedback)$$;
revoke all on function public.cri_homework_review_save(uuid,uuid,integer,jsonb,text) from public,anon,authenticated;
grant execute on function public.cri_homework_review_save(uuid,uuid,integer,jsonb,text) to authenticated;
revoke all on function cri_homework_private.review_release(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function cri_homework_private.review_release(uuid,uuid,integer) to authenticated;
create function public.cri_homework_review_release(p_recipient uuid,p_review uuid,p_expected integer) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.review_release(p_recipient,p_review,p_expected)$$;
revoke all on function public.cri_homework_review_release(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.cri_homework_review_release(uuid,uuid,integer) to authenticated;
revoke all on function cri_homework_private.recipient_return(uuid,integer,text,timestamptz) from public,anon,authenticated;
grant execute on function cri_homework_private.recipient_return(uuid,integer,text,timestamptz) to authenticated;
create function public.cri_homework_recipient_return(p_recipient uuid,p_expected integer,p_reason text,p_due timestamptz) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.recipient_return(p_recipient,p_expected,p_reason,p_due)$$;
revoke all on function public.cri_homework_recipient_return(uuid,integer,text,timestamptz) from public,anon,authenticated;
grant execute on function public.cri_homework_recipient_return(uuid,integer,text,timestamptz) to authenticated;
revoke all on function cri_homework_private.learner_history(uuid) from public,anon,authenticated;
grant execute on function cri_homework_private.learner_history(uuid) to authenticated;
create function public.cri_homework_learner_history(p_recipient uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.learner_history(p_recipient)$$;
revoke all on function public.cri_homework_learner_history(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_learner_history(uuid) to authenticated;
revoke all on function cri_homework_private.assignment_options(uuid) from public,anon,authenticated;
grant execute on function cri_homework_private.assignment_options(uuid) to authenticated;
create function public.cri_homework_assignment_options(p_edition uuid) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.assignment_options(p_edition)$$;
revoke all on function public.cri_homework_assignment_options(uuid) from public,anon,authenticated;
grant execute on function public.cri_homework_assignment_options(uuid) to authenticated;
revoke all on function cri_homework_private.admin_editions(text,integer) from public,anon,authenticated;
grant execute on function cri_homework_private.admin_editions(text,integer) to authenticated;
create function public.cri_homework_admin_editions(p_course text,p_course_version integer) returns jsonb language sql security invoker set search_path='' as $$select cri_homework_private.admin_editions(p_course,p_course_version)$$;
revoke all on function public.cri_homework_admin_editions(text,integer) from public,anon,authenticated;
grant execute on function public.cri_homework_admin_editions(text,integer) to authenticated;

alter table cri_homework_private.documents add constraint homework_course_version_fk foreign key(organization_id,course_id,course_version) references public.cri_course_versions(organization_id,course_id,course_version);
-- no table or RPC may bypass the personal course collaborator system
drop function public.cri_homework_staff_set(uuid,uuid,boolean);
drop function public.cri_homework_staff_candidates(uuid);
drop function public.cri_homework_admin_editions(text,integer);
drop function cri_homework_private.staff_set(uuid,uuid,boolean);
drop function cri_homework_private.staff_candidates(uuid);
drop function cri_homework_private.admin_editions(text,integer);
drop table cri_homework_private.staff;
