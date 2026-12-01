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


## Cycle 3 — Homework, Classroom and cloud routing

Two more migrations are applied to DEV and versioned (ten total):
- `20261130224901_question_bank_homework_adoption.sql`: immutable course-version/document/owner-bound adoption receipts and Homework version pins. Adoption is explicitly Italian or English; a pinned single-choice item keeps its prompt, choices and solution. The author may change required status and points, move or remove the block. Foreign receipts, altered source content and duplicate adopted identities/group snapshots/normalized prompts are rejected. Revoking a share stops future adoption; valid existing receipts remain valid. Learner projections omit solutions and existing server grading is reused.
- `20261130225218_question_bank_classroom_manifest.sql`: staff-only integrity preflight for the published lesson version; compares the actual lesson references and stored package contents to immutable question revisions and adopted mappings. Returns identifiers and revision metadata only. Managed release mismatch blocks Classroom start. Unmanaged legacy releases are explicitly identified; local/demo paths are unchanged. Classroom does not randomly draw from the shared pool.

Homework Builder now offers paginated authorized discovery and exact revision adoption into the selected section. New autonomous cloud attempts cannot silently use the course's local legacy bank or overrides: lesson-scoped assessment uses its published course content, while autonomous requests route to shared practice. Topic/recovery filters are explicitly unavailable in shared practice until server support exists; historical in-progress attempts are preserved.

QA: actual DEV rollback suites `question_bank_foundation.sql`, `homework_personal_course.sql` and `teacher_workspace_review_release.sql` PASS. DEV remains 164 imported identities and 164 revisions, zero real shares, adoptions, Homework pins, attempts or synthetic QA users. Existing security-advisor warnings remain (auth leaked-password protection and private-schema policy informational notices).

Reconciled upstream main `aa299788c7b22d89ace228daa944f7ef4a780153` including Classroom 2.1 and authenticated local-stack QA. Full native 396/396 and all three CI workflows passed on `38f4cd04e85f668129b0023fec38d2185160534f`; the later routing guard `42f0fd808d7afcce37394501d0de3e0db2a305c3` also passed all three workflows. Extended code/test head `3cfc13e00d03754b2c5a70fda9ae9b0777aa899e`: calendar QA and Chromium authoring/Lesson Studio/Homework adoption smoke PASS; real Auth/PostgREST bank lifecycle and final full CI status must be checked in [MVP QA](https://github.com/danilo-aversa/learning-cri/actions/runs/46532202916) and [Authenticated local-stack QA](https://github.com/danilo-aversa/learning-cri/actions/runs/46532202957). Disposable local-stack credentials only; no live account login or real publication.

Remaining: advanced server selection (topics, difficulty, quotas, recovery), additional question formats, reserved/assigned examinations, moderated cross-course equivalence, complete historical-attempt migration and aggregate analytics. Keep PR #84 draft; no merge or production rollout. No external AI/API resources created.


## Cycle 4 — filtered shared practice, recovery and revision-bound topics

Two additional migrations applied to DEV (twelve total):
- `20261130231750_question_bank_filtered_practice.sql`: canonical immutable attempt filters, same-type approved-only facets (objective/topic labels and raw counts, difficulty including unclassified), 1–100 questions, strict objective/topic/difficulty intersection with OR within each multi-selection, targeted recovery from a caller-owned finished attempt in the same edition. Recovery selects missed question identity, group, bilingual hash or exact pinned objective; no cross-teacher equivalence is inferred from titles. An entirely empty result is explicit; shortfall is preserved after deduplication. The duplicate connected-component graph remains the entire eligible pool, so an excluded bridge still prevents duplicates. Old start RPC remains compatible. Source courses whose type changed or were archived are excluded from new filtered attempts. Attempt configuration is returned with the server receipt. No new solution access before finish.
- `20261130232414_question_bank_topic_classification.sql`: bilingual course-scoped topic creation/reuse, classification on new immutable revisions, authoring metadata scoped to own or approved/curated topics, independent reviewer sees exact topic labels. Existing unclassified questions retain their metadata; there is no fabricated national taxonomy. Prior approved revision classification remains unchanged when an author removes or adds tags on a new revision. Direct browser table access denied; link mutation and post-review/release insert rejected. Previous save API preserves existing tags.

Shared-practice UI includes custom count, difficulty bounds, unclassified toggle, searchable objective/topic selection, and targeted recovery from the latest completed attempt with mistakes. Selection counts are pre-deduplication; no fallback to private/local questions. Authorization-change errors immediately clear displayed attempts. Teacher Question Bank editor supports new bilingual tags, reuse, removal and immutable revision save. Personal course bank access and the independent review queue are integrated with the redesigned teacher area; all upstream changes through `f1e28e77c21d53330f7bff0cb17ed2b7f7bc45ea` reconciled, including the Classroom theme selection before session start.

Real DEV SQL: extended Question Bank fixture, Homework personal-course fixture and managed release fixture PASS after both migrations. QA fixtures include unauthorized facet/recovery access, malformed and empty filters, canonical retry, full-graph dedup with filtered bridge, exact recovery, private topic non-disclosure, independent approval, tag reuse and historical revision immutability. Actual data remains 164 identities, 164 revisions, 82 objectives, no approved shares, no topic links, no attempts; all QA data rolled back. Existing historical difficulties are NULL. No actual user content edited, shared or published.

CI: native/full MVP QA 407/407 on `a9e5bd72715ce792178525a0b15ae77ba57bc97b`; MVP and Calendar QA also passed on `3fbc7e70b0e4a94313372de7cb9abe58837aad11` (theme integration). Extended Chromium smoke including tag creation, filtered selection and recovery passed on `810b4440623b4f1a852725c211978fbccd36317f`. Inspect the exact final code head's Actions before release; full real HTTP acceptance extended for filtered attempt and topic classification. No production login or merge.

Remaining: advanced per-objective minimum quotas, cross-course moderated equivalence and semantic candidate discovery, additional assessment formats, reserved/assigned examinations, historical shared-attempt list and analytics, canonical migration of legacy attempts. Topic-route navigation opens the approved objective/topic selector rather than asserting local concept identity equals another teacher's objective. Recovery only uses finished shared attempts, not old Reader or local history. Keep draft until final acceptance.


## Cycle 5 — typed practice and typed Homework adoption

Two additional versioned migrations applied to DEV (fourteen total):
- `20261130234143_question_bank_advanced_types.sql`: five typed assessment-v1 formats (multiple, boolean, matching, ordering, completion) plus legacy single choice. Strict whitelisted bilingual payloads, bounded unique option indices, no nested answer-bearing labels, immutable revision format/type, separate key. Multiple requires at least two correct and at least one incorrect choice; matching is a bijection; ordering is a full permutation; completion requires 1–10 accepted variants in each language. Completion grading normalizes NFKC, case and whitespace; accents and punctuation remain meaningful. No AI or fuzzy grading. All items are all-or-nothing. The public typed response endpoint stores only the caller's answer, not any asserted score. A fixed per-attempt permutation is used for options/right-column items, and server grading converts keys to display indices. Before finish, no correct response, accepted variants or explanation is returned. Legacy single-choice APIs remain valid; old callers without a type filter generate single-choice attempts only. Current UI explicitly requests all supported types or a chosen subset. An old client cannot display a mixed attempt created by a newer client; it fails closed and must reload the current app version.
- `20261130235046_question_bank_typed_homework.sql`: dedicated compatibility-scoped Homework catalog and conversion into native block IDs, options, correct ordering, matching pairs and bilingual accepted variants. The document-bound adoption receipt and version pins remain immutable. Homework retains its separate independent review, assignment, learner projection and grading. Existing length limits of Homework are enforced (1000-character choice/pair labels, 500-character completion variants); incompatible revisions do not appear in the catalog. Completion prompt and options in Homework use the selected language; accepted variants are retained in both languages and evaluated by its existing submission-language rule. Lesson Studio and Classroom still use their existing legacy-single adoption/manifest contract; typed Reader adoption is not implemented in this cycle.

Teacher authoring supports structured controls for all six types. Type changes require a new identity, not rewriting history. The reviewer sees exact typed solutions. The learner can filter by question type and complete mixed attempts, with explicit server-save for multi-part answers and navigation/finish protection against unsaved edits. Homework Builder validates exact typed adoption receipts and displays pinned solutions without exposing them to the learner. No private fallback or official exam support is added.

QA: actual DEV Question Bank, Homework personal-course, and managed course release suites PASS after both migrations. The typed transactional fixture creates, independently approves, extracts, answers and grades all five formats, rejects invalid/nested answer content, checks shuffled display indices, backward compatibility, and executes a typed Homework document through independent approval, assignment, private submission, five automatic grades and five immutable version pins. All fixture data rolled back: 164 real identities/revisions, 0 typed real revisions, shares, attempts, adoptions, pins, topics and synthetic users. Security advisor: existing 28 private-schema RLS-without-policy INFO and one Auth leaked-password-protection WARN; no new warning class.

Native CI 418/418, Calendar 18/18 and real HTTP mixed-format practice PASS on `cc488b4dcc974201361fb5972cb8e5dbc089b678`: [MVP](https://github.com/danilo-aversa/learning-cri/actions/runs/46539625091), [authenticated stack](https://github.com/danilo-aversa/learning-cri/actions/runs/46539624995). Extended candidate `fcba42c9b19cae0cf4981bec89dec72e89a3dc6c` adds typed Homework API validation and Chromium typed teacher authoring plus real HTTP typed Homework assignment/grades; verify [MVP](https://github.com/danilo-aversa/learning-cri/actions/runs/46540507090), [Calendar](https://github.com/danilo-aversa/learning-cri/actions/runs/46540507214) and [authenticated stack](https://github.com/danilo-aversa/learning-cri/actions/runs/46540507064) before acceptance. Main reconciled through `7ad68a793db6eb06e95283f7382a7ff7b36de890` with teacher area polish. No production merge, real content edit or publication.

Remaining: typed adoption into Reader/Lesson Studio/Classroom, cross-course moderated semantic equivalence, objective quotas, reserved/assigned examination pathway, historical attempts and analytics. No auto-classification or auto-sharing of imported content.

## Cycle 6 — coordinated DEC-023 candidate

The direct-publication branches supersede mandatory independent editorial approval. Teachers explicitly share their latest validated practice revision; private/reserved items stay private. Historic receipts remain audit records, not an ordinary approval workflow. Course and Homework publishing retain immutable Question Bank pins. Combined DEV rollback suites passed: direct course release with four pins across two releases, direct question sharing, direct Homework publication and complete legacy Question Bank SQL regression. The authenticated smoke is updated to use direct share and direct Homework publication; combined native/browser/HTTP gates remain required before release. No migration or Edge deployment has been persisted by this integration checkpoint.

## Cycle 6 — cross-course equivalence

Applied DEV migration 20261201104104_question_bank_cross_course_equivalence. Authorized course owners may explicitly link their latest practice revision to a visible own/shared revision of the same course type. Links are revision-bound, independently revocable by the source course owner, and audited. Trigram similarity and keyword search suggest candidates; no AI calls, automatic semantic merging or reviewer gate. The generator expands confirmed links together with exact hashes/local groups across the complete eligible pool before filtering and selection. DEV transactional cross-course fixture passed: explicit link and retry, foreign denial, no solution leakage, one of two paraphrases extracted, unlink restores both, and audit records. No real links created. The current unclassified imports and empty shared pool remain unchanged. Authenticated browser QA still required.

## Cycle 7 — focus on everyday teacher and learner workflow

v0.5.122: server-side search across the complete course bank (not just one page), one-action replacement of a shared question's latest revision without modifying historical attempts, optional advanced row actions, a single editing language with retained translations, collapsed classification/duplicate controls, and a focused editor hiding the bank list. Completed practice history is privately scoped to the enrolled learner and edition, with bounded keyset pagination and on-demand immutable results. No teacher dashboard or manual quota configuration added. No automatic semantic merging: lexical matches still require teacher confirmation. No changes to the immutable legacy lesson question format; six question types remain supported in autonomous practice and Homework. Reserved/official exams and advanced analytics are outside this everyday-practice scope pending a concrete use case.

DEV applied migration 20261201105836_question_bank_workflow; transactional search, history, atomic share replacement and immutable attempt pin fixture PASS; no actual question shared, modified or deleted.
