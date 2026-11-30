# Homework and course publishing — 0.5.117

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

## Manual acceptance
Use authorized accounts in a designated test course: teacher prepares a practice revision; independent reviewer approves; administrator publishes; create a test edition and enroll a test learner. Assign Homework, submit from learner, grade and release from teacher, verify learner feedback and calendar deadline. Confirm another course's learner cannot open the assignment. Check the browser console for errors. Do not use actual student data for acceptance tests.
