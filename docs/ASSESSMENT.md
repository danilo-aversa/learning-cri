# Quiz and assessment subsystem — feature branch

## Public / offline pilot

Open #assessment from Practice, or enter from a lesson. The quiz engine is deliberately independent of the legacy course format, and automatically adapts legacy question records. Existing Reader and quiz routes are retained. Data is scoped to the loaded course and version and is stored in this browser only.

- Eight modes: training, verification, exam simulation, recovery, review, adaptive, challenge and diagnostic.
- Five configurable profiles: easy, normal, hard, expert and extreme. Question difficulty, option count, per-question and total time, allowed errors, hints, skip, revisit, critical-item gate and optional confidence are independent parameters.
- Item authoring: bilingual prompt, item type, answer key, explanation, optional hint, objective/topic, module/lesson, difficulty, cognitive level, importance, weight, expected time, source, status, revision. Incomplete drafts are separate from published records; validation is required for publication. Bank import/export uses a versioned JSON envelope.
- Supported formats: single, multiple, true/false, ordering, matching, completion, decision scenario, visual recognition and open response. Decision scenarios are individual case questions, not a branching simulator. Visual items use a size-limited local image and alternative text; open responses require manual grading.
- Generation: scope and objective quotas, randomized items and answer options, strict optional option count, immutable item snapshots, explicit shortfall detection. Recovery/review/adaptive modes use available objective evidence; adaptation is heuristic, not psychometrically calibrated.
- Attempts: answer, status, duration, hints, changes and confidence; deadline and error handling; session resumption and history. Reader and legacy quiz submissions contribute evidence without fabricating historical timing.
- Mastery: latest eligible evidence for distinct current-revision items, first-attempt accuracy, retained evidence, due review and insufficient-evidence states. Dashboard exposes accuracy, autonomy, coverage, retention, time, confidence and cognitive/type breakdowns; item analytics separates revisions, modes and option counts.
- Offline classroom: optional pseudonymous result import and class matrix, explicitly **unauthenticated**. Do not treat imported files or local scores as trusted exams.
- Italian and English UI and native form controls; no Arabic translation or accessibility certification.

Public Pages remains a static site: it does not enable the private-classroom API or contact it. Do not place restricted item banks, real learner records or credentials in the repository. Browser storage is not encrypted, and a learner can inspect or alter local answers and scores.

## Optional private pilot

The branch also contains an independent Node HTTP service. It is an initial private-pilot implementation, not an institutional production deployment. It serves the compiled dist directory and enables the private classroom route only on that server. Use synthetic data for initial tests.

1. npm ci (or npm install if the lockfile is unavailable).
2. npm run check
3. npm run test:assessment
4. npm run build
5. Set CRI_DATA_DIR to an absolute, private directory outside the repository and outside its parents. Set CRI_TEACHER_CODE (default teacher) and a unique CRI_TEACHER_PASSWORD of at least 12 characters for the first run. Never commit secrets; do not use a real shared password in command history.
6. npm run serve:private
7. Open http://127.0.0.1:8780/#classroom.

The default bind is loopback. The server persists a JSON state file in the external data directory, with atomic replacement and a single-process lock. The initial teacher creates pseudonymous learner accounts, imports a question bank for the class's course/version, publishes assignments, reviews results, grades open responses and releases results. Students can only see their own class assignments and current question; solutions and scores are not transmitted during an assessment. Server-side clocks and scoring are authoritative. Private assignments are sequential: no hints, skip or revisit. The teacher can close an assignment; release makes its manual grades immutable. Password hashes use salted scrypt; session cookies are HttpOnly and SameSite=Strict, with expiry, login rate limiting and same-origin request checks. The service does not ship a default password or a private bank.

For a network deployment, review threat model, authorization, privacy, retention, backups, audit, accessibility, concurrency, observability and disaster recovery before use. Configure TLS through a trusted reverse proxy, CRI_ORIGIN and CRI_SECURE_COOKIE=1; do not expose the HTTP pilot directly. A single-process JSON store is deliberately not a production database. A stale process.lock after a crash must be removed only after verifying no process is running. Private sessions expire and are not preserved across server restarts; attempts remain in the data directory. One bootstrap teacher is supported; multi-tenant identity provisioning is not implemented. Learner result release currently exposes aggregate scores, not private item solutions. The private UI supports four supervised modes; all eight are available in the local engine.

## Verification and release

- tests/assessment.test.js: generation, formats, grading, timing, configuration, revision snapshots and evidence metrics.
- tests/classroom.test.js: class isolation, answer-key non-disclosure, idempotent starts, stale answers, server deadlines, grading and controlled release.
- The 31 domain cases were executed against the committed JavaScript in an isolated JS engine; a simulated UI flow covered 6 demo items, persistence, draft creation and 7 routes. These are not Node/Chromium or HTTP integration test results.
- Run the full npm test, npm run check, npm run build and npm run smoke locally or in an authorized CI environment before merge. Manually exercise the private server with two browsers/roles and synthetic data; confirm HTTP cookie/CSRF behavior, time expiry after reload, authorization and network response redaction. No Pages deployment or main merge is part of this branch.

This system is not validated for official exams or certification. Difficulty presets and mastery rules are provisional. The model does not infer a learner's readiness when evidence is insufficient. Advanced psychometric calibration, branching scenario graphs, institutional authentication, production deployment and real-user usability testing remain future work.
