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
