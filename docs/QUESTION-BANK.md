# Question Bank — TW-06

## Scope and compatibility

The central bank is stored in the private Supabase schema `cri_question_private`. Question identities are scoped to the owning course, with immutable revisions, separate answer keys, objectives, equivalence groups, explicit sharing receipts and course-release pins. Existing course JSON remains authoritative for legacy lesson delivery during the transition. No legacy data is removed.

## DEV deployment receipt

Project: Learning CRI DEV. Applied and versioned migrations:
- 20261130214332_question_bank_foundation.sql
- 20261130214743_question_bank_share_review.sql
- 20261130215124_question_bank_practice_attempts.sql
- 20261130215252_question_bank_attempt_resume.sql
- 20261130215543_question_bank_release_pin.sql

OPEM Ravenna 2026 release 3: 164 questions reconstructed exactly, 164 immutable revisions/solutions/release pins, 82 objectives, 328 lesson-reference pins. The Italian normalized prompt index identifies one candidate duplicate group; English identifies none. Candidates are retained, not automatically merged. No real question has been approved for sharing. Historical authorship is unresolved; the course owner is custodian, not an asserted author.

## Authorization and lifecycle

A course owner requests sharing of an exact practice revision, affirming rights. An independent authorized reviewer from the originating organization approves or rejects. The owner may withdraw/revoke. An approved revision is visible to an authenticated learner's eligible shared-practice pool only for the same course type; this does not grant access to another teacher's course. Reserved material is excluded. No direct grants on private solution tables to anonymous/authenticated roles. Managed release receipts import/pin revisions atomically.

## Selection and delivery

Existing client assessment generation uses question identity, confirmed equivalence groups, normalized bilingual prompts and context-aware keys for visual/order/matching tasks. Quota assignment uses augmenting paths. Server shared-practice selection handles single-choice legacy practice, takes at most one member of a connected duplicate component, randomizes options and pins revisions. It returns explicit shortages, never silently falls back to private questions, and grades at finish. Start and finish are idempotent; only the caller's authorized edition may resume. Current provisional safeguards: one active attempt per user/edition, two-hour expiry, 30 starts/day, maximum candidate pool 5,000. Shared practice uses 10 questions for training and 30 for simulation. No eligible questions is an expected initial state until approved sharing.

## Teacher workspace and learner routing

The teacher bank tab provides paginated own-course questions, options, keys, explanations, source, sharing requests, review and revocation. Central question creation/editing and manual equivalence group management are not yet exposed. Unscoped cloud practice-level training/exam routes with an active edition use server receipts and no local persistence; lesson-specific routes remain unchanged. Other advanced/topic/recovery routes remain legacy. The central server path does not yet implement all assessment types, difficulty/quotas or official exams/assigned tests. The legacy assessment history has not been migrated.

## QA

- V8 test harness, actual JavaScript sources with node:test/assert shims: Question Bank 12/12, Assessment 33/33, Shared Practice 9/9 (54/54).
- Real DEV SQL: question_bank_foundation.sql and extended teacher_workspace_review_release.sql PASS, including role isolation, immutable revision pins, idempotent migration, independent sharing, revocation, deduplication, server grading, resume, and two managed releases. Synthetic fixtures rolled back.
- Syntax checked changed modules. Real browser, authenticated HTTP smoke, native Node/full regression and UI visual verification remain pending.
- No real publication, sharing or learner attempt performed; no main merge by this work, no Actions invoked/enabled, no paid resources created.
- Existing Supabase auth leaked-password-protection warning remains.

## Remaining work

Central authoring/editing, group-review UI, shared teacher discovery/adoption into Lesson Studio, broader metadata/topic/difficulty filters and server quotas, all question types, official exam/assigned-test flow, canonical cutover and historical-attempt migration, Classroom/Homework integration, optional trigram/semantic candidates and aggregate analytics. Keep branch as draft until acceptance and authenticated browser smoke. Main was integrated at 079c09d143b492a5a61753382835b339b8ad47ff; later changes must be reconciled before merging.

## Cycle 2 — teacher authoring and Lesson Studio adoption

Applied three additional DEV migrations (exact versions recorded under supabase/migrations):
- `20261130220710_question_bank_authoring.sql`: private practice creation, append-only edits with expected revision, bilingual validation, source/objective/difficulty, audited own-course group assignment and exact duplicate candidates.
- `20261130221123_question_bank_adoption.sql`: scoped personal/shared discovery, immutable adoption receipts with stable local aliases, exact source revision release pins, identical legacy revision reuse.
- `20261130221727_question_bank_revision_review_independence.sql`: independence includes the author of the precise revision (including collaborator/admin), not only the original author.

The teacher bank UI now supports creation/editing, source preservation or explicit replacement, learning objectives, difficulty, 2–8 choices, answer explanations, exact duplicate search and group assignment. Lesson Studio can discover authorized current own revisions and independently approved shared practice revisions of the same type, map an item to a local concept/module, and adopt the exact revision. Adopted items are read-only; explicit duplication creates an independent local item. Publication pins the source revision, rejects tampered adopted aliases, and reuses identical legacy revisions instead of manufacturing new history. Revocation prevents new adoptions but does not invalidate already-authorized adoption receipts. Reserved questions remain outside shared practice and adoption.

Local grouping is intentionally scoped to the owning course pending cross-organization moderation. Authored questions are not automatically inserted into lesson packages; adoption is explicit. No historical authors, shares, or real adoption data fabricated. The imported archive still contains 164 identities and 164 revisions; zero shares, requests, adoptions, group events, attempts and synthetic users after SQL rollback.

QA: extended transactional SQL fixture passes on actual DEV, including stale revision rejection, malformed choices, group audit, private duplicate discovery, cross-course authorized adoption, revoked share handling, altered answer rejection, exact source revision pins, collaborator self-review rejection. Extended managed release fixture passes including identical revision reuse. Added native service contract tests and a dedicated Chromium mock-service smoke in the existing QA workflow. Native regression and browser logs must be inspected for the exact final commit; no claim of a fully green pipeline until all jobs pass.

Concurrent main changes through `5d6eb250395e638b5d8638d630f2b6f3ea43a95d` reconciled (Classroom V2, portal command buttons, personal course tests). Remaining: global equivalence moderation, fuzzy/semantic candidates, all additional assessment formats, reserved/assigned assessment service, topic-based cloud quiz selection, full canonical cutover and historical migration, Homework/Classroom bank adoption, authenticated HTTP acceptance and publishing. The public repo uses standard GitHub-hosted CI; no external AI/API resources added.
