# Consolidation and acceptance — 2026-12-01

## Scope and baseline

MAIN 0.5.132: `3a07c0db78dd508f617a9ac21396751fbdafac37`. The branch `consolidation/2026-12-01-audit` is a candidate, not an accepted release. Preserve current Glass × Atelier identity, teacher/corsista separation, direct publication and existing product scope. No new UI framework, features, CI dispatch, hosted migrations, role changes or real course content edits.

The observed MAIN release had 448/451 native unit cases passing, three failing structural assertions (phone stylesheet order, obsolete catalogue toolbar, fixed stylesheet query version), and 18/18 calendar unit cases but a failed Calendar Cloud browser smoke at the previous catalogue preview action. Pages deployment succeeded despite these failures. Cloud-browser fixture job passed on the same baseline (Classroom three themes, 216 renderings, mock Auth/personal courses/Question Bank). These are historical GitHub receipts, not proof of the candidate.

- [MVP QA](https://github.com/danilo-aversa/learning-cri/actions/runs/46716007280)
- [Calendar Cloud QA](https://github.com/danilo-aversa/learning-cri/actions/runs/46716007295)
- [MAIN baseline](https://github.com/danilo-aversa/learning-cri/commit/3a07c0db78dd508f617a9ac21396751fbdafac37)

## Candidate changes

1. `dd6cce10079fa17494c69f2e1d9717025aa8f51c` — align the catalogue and phone/CSS test contracts with actual current UI; calendar smoke opens managed course before preview and retains the scoped calendar; legacy teacher entry keeps section navigation; omit redundant single-committee selector; remove stale sharing-request wording.
2. `9765e4b2ec545cd6eaffd131bc8583730634964a` — new session-scoped progress sync module, coalescing, acknowledgement, explicit retry, UTF-8 byte limit, conservative compare-and-swap readback and conflict refusal; no private persistent browser cache; distinguish network errors from explicit denial; clear queue at account/course exit.
3. `375ed14ddd6ec32e7b8e97d39e2de09488ce7aeb` — loading presentation uses explicit pending scope rather than message regex; account, course catalogue, calendar, teacher workspace and question bank set and clear the pending lifecycle; smoke asserts a loading-like text alone cannot start a spinner.
4. `c4e91e598ff0a5714a33e8a4f10db5231d1d4fe6` — no-edition teacher preview reads/writes no progress, exact edition required for service progress mutation/readback; genuine learner scope unchanged; preview status explicit; online revalidates access. Extend cloud adapter tests and calendar smoke with preview isolation.
5. Documentation reconciliation, deterministic discovery of all JS source/test files for syntax checks, local full QA commands and current Companion stylesheet fixture.

## Verified evidence

- Native Node v22.16.0: 8/8 progress-sync unit tests, exact Git blob hashes `f09a95c6847f3eb3cba77cc05514199e35c2d733` and `02c24468c6c3003883f9dc2da362721e12f538b0`. Cases cover coalescing, write failure, lost ACK, revision conflict, UTF-8 capacity, disposal, read failure and change back to acknowledged data.
- Isolated V8 harness: 7/7 structural regressions (phone, text-entry, catalogue) on `9765e4b`; 12/12 real-source course-cloud unit scenarios with mock SDK and assertion adapters on `c4e91e5`. Syntax parsed for changed modules with import declarations transformed for isolation; not the native full suite. Six structural loading invariants checked.
- The full repository could not be cloned in the execution container because GitHub DNS was unavailable. No full-application candidate browser, hosted Auth/HTTP or physical Classroom result is claimed. No Actions were triggered. No DEV data, secrets, migrations or permission settings changed by this candidate.

## Local release gate (all required before MAIN)

From a clean checkout of this branch: `npm install --no-audit --no-fund`, `npx playwright install chromium`, `npm run qa:local`. Install required Chromium system libraries on Linux if needed. The QA command runs native syntax and unit tests, offline build and smoke, cloud build and mock-browser fixtures, including Calendar Cloud. The authenticated local-stack script requires a disposable Supabase stack and publisher; never use hosted credentials. It is a separate gate for permission and real HTTP behavior. All receipts must name the exact commit and environment; investigate a failure rather than disabling a test. Keep deployment to MAIN separate from verification. Do not open a PR or push MAIN solely to run QA if the proponent requests no Actions consumption.

Manual checks: teacher entry from home vs Area docente; course preview without saving; normal learner progress with network interruption and retry; stale revision conflict; account change clears private state; calendar preview, programme and roster; mobile fields and navigation; Classroom PC/projection/phone across a real network. No production student data for acceptance.

## Remaining priorities (not resolved by this candidate)

- Full browser, real hosted identity and permission tests; no release while baseline regressions or candidate failures remain.
- Audit and consolidate UI component APIs and CSS overrides incrementally, not a wholesale redesign.
- Typed Reader/Classroom questions, legacy progress/assessment history, media Storage and safe assets, offline recovery, independent content/source verification and accessibility checks.
- DEV performance findings (50 missing covering foreign-key indexes, 7 RLS initplan warnings, 13 unused indexes, 1 duplicate index) need actual query plans and a separate validated migration, not bulk speculative changes. The leaked-password protection warning requires owner/plan review; 30 private no-policy INFO findings are not automatically vulnerabilities.
- Institution approval, verified course taxonomy, backup/restore, data retention and pilot with authorised participants remain separate gates. The 82 Wiki entries are draft; 164 questions remain private and unclassified, zero shared attempts and zero Homework assignments.

## Second consolidation pass — asynchronous lifecycle and shared controls

- `140051e6f006ed6043f28f71f8854f311cfdaa5e`: calendar identity recheck after requests, mutation receipts fenced by read generation, stale roster/edit results ignored after course/account/view change.
- `7de0acfaca60264c4ad2befef9a13cf8465cbe74`: course selection fenced by route and generation; verify access before switching away from unsynced progress; reject scope drift and duplicate/malformed progress records. Clear personal catalogue on failed access refresh; offer retry. Preserve new-course form after a failed write only when refresh still succeeds.
- `ba8113339e115e511e4956a4e04f82ed2846383c`: shared course type picker creates options on demand, deduplicates codes, announces selected value, uses one option tab stop with arrow/Home/End navigation, and closes on Escape or focus departure. Add focused native test and local Chromium fixture to QA commands.
- `af0567a3e3155206576cc239256ce9e830d48a82`: behavioral catalogue lifecycle regressions; add to focused test command.
- `831fec3c52ff185afbd431bef65652b9deb8a99f`: close privileged roster on permission refresh; fence course verification by active session. Final pass starts one calendar read before refreshing the view; prevents a second concurrent request.

Evidence for this pass:
- 24/24 calendar core, UI and service scenarios passed in an isolated V8 harness using actual repository sources and explicit adapters for Node assertions, UTF-8 length, URL and UUID. Includes six new race/revalidation cases. This is not a native full-suite receipt.
- 14/14 course-cloud cases on `7de0acf`, including role/archive/ownership drift, exact edition and invalid progress rows; isolated V8 harness with SDK/Node adapters. 3/3 behavioral catalogue tests on `af0567a` with deterministic DOM adapter.
- Native Node v22.16.0: 1/1 picker search test; exact Git blobs `a5083842bd701f8c07997350d3bdc9707c8bc042` and `ed38470ed01ca2a38b36c722bc407fa53fdb52b9` verified with git hash-object. Real Chromium/Python Playwright isolated fixture: six functional checkpoints passed using that exact picker, 302 unique synthetic options, one tab stop, keyboard selection, accessible label, Escape/focus, no page errors. Full production CSS, full-application build, hosted identity and physical device checks still NOT RUN. The committed Playwright fixture additionally uses production CSS and must pass on full checkout.
- No hosted migrations/data writes, CI dispatch or merge. MAIN and deployed Pages remain unchanged; repository clone unavailable due DNS. Candidate must pass native full suite/build/browser before release.

## Hosted CI consolidation — first full verification

Owner authorized standard GitHub-hosted Actions on this public repository. Draft PR [#100](https://github.com/danilo-aversa/learning-cri/pull/100), no deployment or hosted DB mutation. Baseline candidate f10c9f7: native suite 472/473, only obsolete compact-picker fixture (now lazy options); calendar native suite and cloud-browser job passed. Calendar browser failed on invalid mock UUIDs; authenticated local stack booted and real Auth, JWT Classroom, publication, invitation and logout passed, then obsolete seven-tab course-detail assertion stopped the run. The fixes exercise the current four-tab detail and edition-scoped results, settings version history and actual editor route. The next candidate additionally exercises real browser progress retry and lost acknowledgements on the disposable Supabase stack. Keep failed receipts; do not weaken behavior assertions or mark the candidate accepted until checks finish.

### CI-discovered navigation defect

The Homework studio previously treated a read-only initial fetch as an unsaved mutation. The hash guard asked for discard confirmation and blocked ordinary navigation. Separate read loading from protected writes; retain dirty/pending workspace protections and generation-based stale-response suppression. Unit tests cover leaving a pending read and refusing to leave unsaved edits; the real authenticated Chromium test holds a Homework RPC during navigation.
