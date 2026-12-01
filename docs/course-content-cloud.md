# Course content in Supabase

## Current operational contract — MAIN 0.5.132 and audit candidate

The authorised course owner/collaborator prepares a canonical draft, validates and publishes directly through the JWT-protected publisher (DEC-023). Editions pin immutable versions. Learner progress is scoped to the verified account, exact version and edition; it is self-reported formative evidence, not an examination result. In the audit branch, teacher-only preview without an edition starts with disposable in-memory progress, does not read or write legacy preview progress, and preserves the actual enrolled learner's records. The candidate adds explicit retry and compare-and-swap readback for an ambiguous save acknowledgement. The candidate has not been merged or deployed. Earlier descriptions of privileged ingestion and independent review below document the original transition, not the current authoring path.

This change introduces versioned, organisation-scoped content, independent of course editions and enrolments.

- `cri_course_versions`: immutable-by-ingestion-convention identity, catalogue metadata, expected unit count, lifecycle status (draft/published/archived).
- `cri_course_units`: ordered lesson, native Reader structure, concepts, questions and references. JSONB stores typed content fields; no course package file needs to be downloaded, uploaded or committed.
- RLS: authenticated non-anonymous active staff of the owning organisation can preview drafts; active enrolled learners can read published matching editions. No direct client mutations.
- Content ingestion: privileged authoring process, not the browser; validate every unit and the full assembled version before changing publication status. Do not edit a published version in place. Create a new version instead.
- Reader route: Courses → Cloud courses → Open. Cloud previews reuse existing lesson, quiz and practice components. Reader and assessment state persist in `cri_course_progress`, scoped to the authenticated user and course version. Writes use revision compare-and-swap; pending or failed writes show a status and warn before closing. Study results are self-reported, not authenticated examination grades.
- No restricted course materials are committed to this repository. Do not publish course content without the appropriate permissions and instructor review.

## QA receipt — 2026-11-30

Development migration applied to the connected database. RLS tests executed in a rolled-back transaction (admin and teacher visibility, enrolled published access only, archived exclusion, cross-organisation/unenrolled/revoked/anonymous/missing-claim rejection, no client writes). PASS.

The 40-unit private draft in the development database passed the actual course and Reader parsers: 82 concepts, 164 questions, 257 steps, 40 source entries. Slide ranges cover the three supplied decks (213 pages); this does not certify every photographic or small-print detail. Instructor review and rights clearance remain necessary.

The seven course-cloud unit tests passed in a V8 harness using the fetched actual application modules and synthetic SDK fixtures. Syntax check of edited JS passed in that harness. No GitHub Actions dispatched, no actual browser/e2e test, no production deployment. Before merge: run node --test and browser smoke against the latest merged candidate, including an authorised staff account, unauthorised account, sign-out, local course round trip, quiz feedback and mobile/desktop layout.

## Publication checklist

1. Confirm instructional accuracy, source rights, and visual details (including map/diagram examples and differing numeric references).
2. Validate assembled database version with the real parser.
3. Test account/RLS, reading and navigation in a real browser.
4. Only then change the version to published and associate a matching course edition/enrolment. Publishing does not by itself create an edition or enrol users.
5. Persistent personal learning records are implemented; official exam evidence remains a separate feature.

## QA follow-up

Integrated latest main including cloud Wiki. Added progress RLS and transaction tests (own read/write, stale revisions, draft denied to learners, cross-user access denied even for staff, revoked membership denied); PASS. Adapter tests with synthetic SDK fixtures: 7/7 PASS. No Actions used. The owner authorised publication to the testing environment; course access remains authenticated and organisation-scoped. Browser E2E and full regression suite remain unverified in this environment.
