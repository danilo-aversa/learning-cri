# S19 Homework — gated cloud candidate + local demo

Design: [Core Specification v0.13, S19](https://docs.google.com/document/d/1V5aFbzON5LPHCd1gnk6QNxOglq1ldTxWdu7q0FhxYDM/edit).

Branch feature/homework, PR #70 (draft). Reconciled with main snapshot af3d18b (v0.5.110). No merge, deployment, Actions execution or persistent database change.

## Implemented

- Static authored documents, shared Builder and Reader, immutable published versions, preview, import/export, independent editorial review. No procedural generation, adaptive assessment, mastery or assessment-history writes.
- Text, single/multiple choice, true/false, matching, ordering, completion, open response, numeric tolerance/unit and table completion. Local demo uses synthetic labels and an inspectable browser archive; never use real learner data in the demo.
- Cloud candidate: explicit per-edition teacher authorization, admin permission management, enrollment-based selection, session linkage, deadlines, idempotent assignment and atomic submission, deterministic grading, manual grading, release, correction and resubmission cycles, protected answer keys and immutable receipts/history.
- Shared cloud Builder saves structurally valid incomplete drafts. Full validation is required for review/publication. No cloud-to-local fallback or persistent browser answer cache. Explicit saves, retry with original operation ID, account revalidation, navigation warning, private preview.
- Authorized cloud homework deadlines are read-only course calendar items, not personal appointments or duplicate events. Live Classroom includes a gated link to Homework Studio in a separate tab.
- Teacher UI supports selected enrolled recipients and linked course session. Date/time inputs use the device timezone explicitly; deadline display uses Europe/Rome. Server supports individual extensions and cancellation; these management actions remain to be wired into cloud views.

## Gating and operation

Cloud routes require cloud-account availability and explicit meta[name=homework-cloud] content=enabled; the branch does not enable this flag in normal builds. The seven SQL files in supabase/candidates/homework-01-schema.sql through homework-07-review-api.sql are candidate files, not deployed migrations. They expose 27 scoped RPCs. Do not apply persistently until governance, security and acceptance are approved. Run synthetic fixture supabase/tests/homework_candidate.sql only in the same disposable BEGIN/ROLLBACK transaction on DEV, never production.

## QA — 30 November 2026

- 49/49 targeted test cases passed in isolated V8 harness: 44 core/archive/local UI/cloud adapter/calendar tests, plus 5 cloud UI tests. Fetched exact sources; injected deterministic UUIDs, platform mocks (including URL test double for the calendar validator), assertion equivalents and DOM-shaped UI test doubles. Not a real browser, native Node runner or integration load-test receipt.
- Seven candidate SQL files + expanded synthetic fixture passed on Learning CRI DEV PostgreSQL in a rollback transaction. Assertions include admin and teacher scope, enrolled recipients, forbidden cross-edition access, canonical drafts, editorial publication, replay, stale revision, whitespace-only final answers, private answer keys, grading, explicit release, correction, return, resubmission and immutable history.
- Post-rollback verification: candidate schema absent, zero fixture users and zero fixture organizations.
- No GitHub Actions used. Native full test/build and Chromium/Playwright smoke remain unverified in this environment; direct checkout unavailable. Local commands: npm run check; npm run test:homework; node --test tests/homework-cloud-ui.test.js; npm test; npm run build; npm run smoke:homework; npm run smoke. Existing Playwright smoke covers the synthetic local flow, not authenticated cloud browser integration.

## Remaining acceptance

Authenticated end-to-end browser tests, complete regressions, accessibility and responsive visual QA, cloud extension/cancellation/withdrawal UI, live session context preselection, deployment and operational provisioning, approved retention/security policy, concurrency/load QA. Cloud explicit save is intentional in this candidate; automatic saving and cross-device conflict UX require further work. Keep PR draft and feature gate off pending acceptance.
