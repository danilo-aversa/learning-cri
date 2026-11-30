# Personal course ownership — 0.5.115

A course is an independent identity owned by an active teacher/admin in a committee. Course type (OPEM, TSSA, etc.) is metadata, not a shared identity. Versions and editions refer to the course registry. A collaborator is explicitly invited per course; committee membership alone never grants another teacher's content. Reviewers retain only explicit review access.

## Enrollment and access
- The owner invites a verified email to a specific published edition or to collaborate on a course. Invitations expire after seven days and can be revoked. They appear in the signed-in recipient's inbox; automatic email delivery is not configured. Active committee membership is required.
- Learners cannot self-enroll or browse other teachers' content. The roster contains enrolled students only. Owner removal revokes access.
- Progress is scoped to edition and user; teacher preview has a separate null-edition scope. Existing OPEM Ravenna progress is preserved in preview.
- Archiving revokes pending invitations, blocks new editions/authoring and Classroom, and preserves previously enrolled learners' access. Courses under pending review cannot be archived.
- Calendar, Classroom and course Wiki references respect course authorization. Shared Wiki entries retain their own publication/review model.

## UI
I miei corsi: personal catalogue, invitations, new draft, duplication, archive, roster and edition management. Teacher Workspace integration supports editing and review. New publication through the portal is gated pending deployment and authenticated verification of the publisher Edge Function. Existing published courses remain accessible.

## Remaining integration
Homework PR #70 remains a separate candidate, not deployed. Its staff authorization must use the active course owner/collaborator and exact edition, not committee-wide teacher/admin rights; learner access must require exact enrollment. Do not deploy independently before reconciling and testing that contract. No automatic invitation email delivery. Browser E2E and deployment verification remain outstanding. No GitHub Actions used.

## QA
Database transactional suites: personal ownership, content, progress, calendar, Wiki, Teacher Workspace baseline/drafts/review-release and live protocol. Regression fixtures updated for registry ownership; OPEM Ravenna remains published with 40 units and two existing progress rows. JS targeted simulated tests: 23/23 for catalogue, calendar and review services. Full native browser/runtime test not performed.
