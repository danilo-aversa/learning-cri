# Teacher Workspace / Content Management

## Current operational contract — MAIN 0.5.132

The shared catalogue is reached from My courses or the teacher area. The teacher area retains its four section destinations (courses, Homework, calendar, encyclopaedia); course-specific operations remain scoped to the selected course and edition. Teacher-owned course, immutable version and delivery edition are distinct. Invites are specific to course/edition and accepted by a verified account. DEC-023 supersedes the mandatory independent review and administrator publishing flow described in the historical receipts below: the authorised teacher publishes directly with the same validation, transaction, audit and version pinning invariants. No second editor or new role is required. The audit candidate isolates teacher preview progress from cloud persistence; this change is not yet in MAIN. Product acceptance, hosted identity/HTTP QA, media management and human usability gates remain open.

## Historical TW-01 to TW-04 candidate receipts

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

## Second cycle — review, atomic publication and catalogue integration

Main reconciliation: merged 360e57e15cedf2154a3cafb3e316817ba2ea40e5 and e57cb1e2250ceabffa7dcf5c0b2d54bc8ea3ae4e into the feature branch only. Cloud catalogue, Wiki, course progress and Classroom changes retained. Earlier dependency on the course_content_storage migration is now satisfied by main. No change to main by this work.

### Review lifecycle and database contracts

DEV migration 20261130203642_teacher_workspace_review_release.sql applied successfully. Public cri_course_reviews holds exact immutable snapshots of each submitted draft revision, author/submitter/reviewer, state, note, publication actor and release ID. A single active review locks the working draft. An author or submitter cannot approve their own snapshot; a different reviewer/admin may approve or reject. Submitter/admin may withdraw. RLS isolates organizations and denies learners and anonymous users. Reviewers have review access, not editable draft access. Decisions require explicit membership; these are provisional governance choices.

The service-role-only SECURITY INVOKER RPC cri_teacher_commit_release requires a verified actor from the trusted publisher and an independent approved snapshot. It compares current draft and source, takes a per-course advisory lock and row locks, checks the base version, allocates a new version, inserts the full ordered projection into the existing cri_course_versions and cri_course_units, compares exact reviewed lesson/Reader/concept/question/source objects, writes a private course_release_receipts row, and changes review state in one transaction. Retry returns the same release ID. Triggers freeze managed versions and units. Existing imported versions are unaffected, and no existing edition is automatically moved. The receipt table has no grants for anon/authenticated and intentionally no permissive RLS policy.

Publication scope is explicitly practice-only: all questions must be authorized practice material. The existing Reader/course format contains client-visible correct choices, so reserved examination items are not supported by this path. The validator rejects unknown properties rather than silently stripping them; it cannot detect confidential content written in otherwise valid fields. Human rights and didactic review remain necessary.

### Shared validator and server adapter

src/course-release.js reuses parseCoursePackage and Reader validation, requires an exact canonical normalized snapshot with all lesson overlays, rejects unknown keys, missing references, unsafe links, incomplete courses and reserved scope, and partitions pools into the current per-unit capacity constraints (1–100 questions and concepts per unit). No different Reader schema or parallel catalogue. Legacy packages must be normalized explicitly before review. src/course-publisher.js verifies the user and admin membership twice, reads the review with the caller JWT/RLS, prepares the exact projection, invokes the trusted RPC and returns success only after the release UUID is acknowledged.

supabase/functions/course-publish/index.ts and scripts/build-course-publisher.mjs implement a server deployment candidate with a disabled-by-default enable flag, bounded command request, explicit rights acknowledgement, origin restriction and server-only credentials. The bundle is generated from the same source modules. The Edge Function has NOT been deployed, enabled or tested via actual Auth/HTTP. The portal does not pretend publication is available; approved review UI explains the remaining server activation. No service role key in the repository or browser.

### Workspace and Course Builder

Service and interface now include reviewer access, submission, review queue, decision controls, canonical adoption of an existing authorized cloud version by an admin, historic snapshot restoration to a new working revision, and reorder of lessons within modules while preserving IDs. Review preview uses the existing Reader in a memory-only sandbox, does not call student progress persistence, and invalidates on logout/account change. Access to the teacher workspace is blocked while a cloud study course is active, preserving its progress; latest Classroom cloud functionality otherwise unchanged. Full cloud Lesson Studio authoring, course archival/duplication, new lesson creation, and remaining domain adapters are not yet implemented.

### QA receipt

- JS 69 scenarios passed in V8 harness: 20 existing workspace, 14 course draft/module/lesson, 20 canonical release/publisher, 8 review service, 7 existing course cloud. Actual parser modules loaded from committed source; mock SDK/browser transport, TextEncoder harness shim, Node test assertion shim. Native Node runner, full suite, actual build and physical browser/Auth/HTTP QA NOT RUN (container GitHub DNS unavailable). Syntax parsed for the changed JS modules and router.
- SQL baseline, draft and review/release suites all PASS against DEV with rolled-back synthetic data. Review suite checks unauthorized scope, stale submit, draft lock, independent review, immutable snapshot, cross-organization and learner denial, direct publication denial, trusted admin requirement, exact projection mismatch rollback, idempotency, managed version/unit immutability, second release and old edition pinning.
- Post-rollback count verified zero synthetic users, organizations, versions, drafts and reviews.
- Supabase security advisor: existing warning leaked password protection disabled; informational RLS-enabled/no-policy for the deliberately private receipt table (no anon/authenticated grants). No change to Auth settings.
- No Actions invoked/enabled, no real content published, no main merge or site deployment, no paid resources created.

### Next gates

Complete archival lifecycle without breaking editions pinned to old releases; deploy and verify the publisher in a controlled DEV Auth/HTTP/browser test before enabling publication in the portal; integrate existing Lesson Studio with draft CAS and preview, create and reorder new lessons, resolve protected exam question storage and question bank, then connect Wiki, Homework, class/calendar and Classroom using their existing contracts. Verify actual mobile/desktop UI, full Node/build regression and clean migration replay before proposing merge. Institutional review, source rights and privacy remain separate gates.


## TW-05 — Cloud Lesson Studio (third implementation cycle)

Implemented on the feature branch. This supersedes the earlier outstanding cloud Studio integration gate.

- Create/edit lessons from a saved course draft, with module selection and stable lesson IDs.
- The existing Studio editor and component gallery are reused in a separate teacher session. Authoring remains in memory until explicit Save; Save writes an incomplete `studioWork` document through the existing authenticated course-draft CAS RPC.
- One pending Studio document per course draft is permitted for now. It can be resumed or explicitly discarded, with confirmation and revision checking. Other course lessons and release versions remain unchanged.
- Apply validates via the existing Studio compiler, merges the lesson into the canonical course draft, increments the lesson version as appropriate, and removes private authoring work. Empty modules may remain in an editable draft; the complete release validator still rejects incomplete courses.
- Reader preview uses isolated disposable state and suppresses learner progress writes. Teacher/editor navigation and pending asynchronous responses are scoped to the authenticated session; unsaved exits require confirmation.
- The client review flow and trusted release validator reject pending Studio work. Direct review RPC enforcement of this additional condition remains a server-side hardening gate before deployment.
- No new migration, publication, production change, or GitHub Actions run in this cycle.

QA: 18/18 new Studio-session scenarios, 14/14 course-draft scenarios and 15/15 existing Studio scenarios passed using the V8 source-loading harness (47/47 in this cycle). The harness executes actual JS source with test/assert adapters; it is not native Node, a browser or a live authenticated Supabase UI. Prior SQL receipts belong to the previous cycle. Native build, browser interaction and end-to-end account/HTTP QA remain outstanding.
