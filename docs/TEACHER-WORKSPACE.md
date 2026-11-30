# Teacher Workspace / Content Management — TW-01 to TW-04 candidate

Baseline main: af3d18b61ed6f4ab27efe54333a3b68b57a24d61. DEV schema inspected on 2026-11-30; Core Specification v0.14 §16 is a proposed governance matrix, not an institutional approval.

## Audit and coordination

| Subsystem | Baseline / integration |
|---|---|
| Router, UI, account | src/app.js, src/supabase-auth-service.js, src/supabase-auth-client.js, styles/tokens.css and existing DOM helpers. |
| Course catalogue | work/cloud-course-content, 48b1a06a7c0cff2d71c349318fb83bd8fa3b3b7f; course-cloud.js assembles canonical course packages; DEV course_content_storage migration 20261130193859 already present, not on baseline main. |
| Reader and Studio | reader.js, studio.js, studio-core.js, course-package.js, storage.js: local package, overlay and drafts. No automatic import of local/internal content. |
| Assessment | assessment-core.js / assessment-ui.js, docs/ASSESSMENT.md: local authoring; reserved exam keys must never be embedded in learner releases. |
| Wiki | feature/wiki-cloud-catalogue; DEV wiki_canonical_revision_store and subsequent import migrations exist; reuse canonical identities and lifecycle, do not create a second wiki store. |
| Homework | feature/homework, PR #70, 6ffb23df3f7066b3097e69778f9cf429815046aa at audit; reuse S19 candidates, not a second schema. |
| Calendar / editions | calendar-cloud.js, calendar-ui.js, existing schedule RLS and RPCs. Edition management and enrollment rights preserved. |
| Classroom / Presentation | classroom-ui.js, live-cloud-*; retain existing protocols, offline and projection adapters. |

## Contract

- Stable logical course identity = organization_id + course_id. A version is an immutable reader-facing snapshot identified by cri_course_versions.id; cri_course_units holds ordered content. Edition remains bound to course_id + course_version. Existing imported draft versions are not automatically adopted.
- New cri_course_drafts is an editable work-in-progress store, not a duplicate learner catalogue. One working draft per logical course; base_version_id is optional and immutable. Schema v1 JSONB preserves incomplete authoring state without requiring manual JSON interchange. Course metadata and module order are persisted together via CAS; full publication validation remains a separate gate.
- No direct mutation of version/unit tables by authenticated clients. Publication must use an atomic controlled backend that validates the entire canonical package, pins references and segregates reserved keys. Do not grant publication through the present draft RPCs.
- Course draft revision is a monotonic integer, not a published version number. Updates use explicit expected revision and current verified identity; immutable organization, creator, base version and course ID. No hard-delete grant. No archival or restoration UI yet. Reconciliation after a lost response: reopen the draft and compare revisions; do not retry blindly with a new ID.
- No new SECURITY DEFINER function. Existing cri_schedule_private.member enforces active membership and rejects anonymous auth. SECURITY INVOKER RPCs bind requests to expected auth.uid(), with RLS and minimal column grants. Teachers can create/edit their own drafts, admins can read/edit drafts in their organization, and only admins can explicitly adopt an existing visible version. This is a conservative provisional ownership rule; course-specific delegation and review/publication permissions need a separate approved contract.
- IDs are generated once per creation form; module IDs survive reorder/rename. Removing a module containing lessons or questions is refused. Empty draft modules allowed until complete metadata validation. No real content is seeded.
- The router checks authorization on direct access to #teacher; the topbar entry is created only after verified identity and active teacher/admin membership. Organization switch, sign-out and identity change invalidate pending UI and scopes. Existing public local Studio/Assessment sandbox remains local and does not receive cloud authority.
- All sections not connected to the shared contract remain unavailable in this candidate rather than presenting fake tools.

## DEV migration prerequisites / compatibility

Requires course_content_storage migration and cri_schedule_private.member, already verified on DEV. The new table/functions are additive and do not alter any existing table, data, RLS or grants. No data migration. On a clean install integrate the course-content branch migration before this migration. Reconcile Wiki and Homework branches separately; do not apply their candidate SQL blindly. Existing course draft/import versions remain untouched. Existing archive visibility excludes archived versions; course identity collision with archived content must be resolved at the eventual publication gate, before enabling publication.

Verification: existing course RLS rollback test passed against DEV (teacher, enrolled learner, non-enrolled learner, other organization, anonymous and revoked membership; direct course writes denied). Zero synthetic users/orgs/versions afterward. Migration 20261130201401_teacher_workspace_drafts.sql was applied successfully to DEV on 2026-11-30. Draft RLS and RPC rollback test (supabase/tests/teacher_workspace_drafts.sql) passed against DEV: ownership, admin access, peer and learner denial, cross-organization denial, revoked membership, anonymous denial, mismatched account, stale revision, immutable release. Post-rollback count: zero synthetic users, organizations, versions or drafts. Both RPCs verified SECURITY INVOKER, executable by authenticated and not anon. Security advisor reported one Auth-level warning: leaked password protection disabled; no new workspace-specific warning. Configuration unchanged.

JavaScript: 20 service scenarios with mock SDK and 11 course-model scenarios passed in an isolated V8 harness using the committed source (module declarations stripped, TextEncoder polyfilled). Reproducible Node test files are committed. Syntax checks of updated modules and router passed using V8; the native Node runner, full regression suite, build and real browser/Auth/HTTP QA have not been executed. Repository clone from the local environment failed due to network/DNS. The existing base build copies src recursively, so no change to the build manifest is required for these modules. Browser QA and real Auth/HTTP tests remain separate gates.

## Remaining integration gates

TW-03: publication, immutable release history, explicit publish grant, archival, recovery, canonical full validation and server-side reference checks; question confidentiality. TW-04: adopt existing course via course-cloud adapter; lesson ordering, creation, and moving via Studio; catalogue switching and pinned progress. TW-05: Studio/Reader/Presentation cloud adapter preserving all block types and preview isolation. TW-06/07: Assessment and Wiki adapters (reuse branch contracts). TW-08: Homework after PR #70 integration. TW-09/10: authorized class/calendar context and live session linking. TW-11: real browser/HTTP and accessibility tests, full existing regression suite, institutional approval and privacy gates. No deployment/merge until dependencies and QA are reconciled.

No GitHub Actions enabled or run, no paid resources, no real content mutation. No claims of institutional readiness.
