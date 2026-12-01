# Homework and course publishing

## Current operational contract — MAIN 0.5.132

- The authorised owner/collaborator creates and validates a static Homework document, publishes directly under DEC-023 and selects a published revision for an exact edition. No independent reviewer or administrator approval is an ordinary publication prerequisite.
- Course publishing uses the active JWT-protected Edge publisher (DEV v5 observed 2026-12-01); version/edition pins and server-side validation remain mandatory. The same teacher may publish without a second account.
- Homework assignment, learner response, immutable submission, correction and explicit release of grading are separate operations. Grading a learner submission is not editorial approval.
- Static question adoption from the private bank preserves pinned revisions; autonomous quiz extraction and Homework generation must not be conflated. The six bank formats are supported by the applicable typed Homework adapter; open responses are reviewed by the teacher.
- DEV contained no Homework documents, assignments or submissions at the audit snapshot. A full hosted lifecycle with authorised test accounts is still required. Use only synthetic QA materials; never publish real content as a test.

## Current acceptance path

Teacher creates and publishes a practice-only course directly; creates an edition and invites an authorised test learner. Teacher prepares and publishes a static Homework revision; assigns it to the edition. Learner resumes on another device, submits once, receives server acknowledgement; teacher corrects and releases; learner sees only their own released result. Verify calendar projection, revocation, cross-course denial, no pre-release solutions, revision conflicts and idempotent retry. Verify a later document revision does not alter existing assignments.

## Historical 0.5.117 receipt (superseded editorial workflow)

## Deployment
- Course publisher Edge Function v2 active, JWT required; approved practice-only snapshots are published atomically by the authorized administrator. Existing editions stay pinned to their original versions.
- Homework migrations 20261130213652 and 20261130213806 applied to DEV. Course owner/collaborator and exact edition enrollment govern access. Private answers, submissions and grading are exposed only via scoped RPCs.
- Homework is enabled in the portal. Calendar deadlines are read-only projections of assignments; no separate teacher membership is introduced.

## Verification
- 87 targeted JavaScript cases passed in a V8 test harness with mocked browser/service boundaries (48 Homework/calendar and 39 publication/review/course-cloud).
- Transactional SQL lifecycle fixtures passed on DEV and rolled back.
- Live unauthenticated publisher HTTP request returned 401.
- Authenticated live HTTP publication and real deployed-browser QA are not verified: the execution environment cannot access the site from Chromium and the Auth integration attempt was blocked. No synthetic users or organizations remain.
- No manual GitHub Actions run. PR #70 remains historical; its relevant implementation was integrated against current MAIN rather than merging the stale branch.

## Historical manual acceptance (obsolete editorial approval path; use the current path above)
At 0.5.117 the test required a teacher to prepare a practice revision, an independent reviewer to approve and an administrator to publish; create a test edition and enroll a test learner. Assign Homework, submit from learner, grade and release from teacher, verify learner feedback and calendar deadline. Confirm another course's learner cannot open the assignment. Check the browser console for errors. Do not use actual student data for acceptance tests.
