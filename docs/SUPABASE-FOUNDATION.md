# Supabase DEV foundation — SB-01 (partial), SB-02 / SB-07 (schema only)

Reference: issue #33. Baseline main v0.5.44 bf8148aa4527566d6f59efde1473e40b9daf64c0.

## Operator step
1. Open Learning CRI DEV in the Supabase Dashboard, SQL Editor, New query.
2. Copy the complete SQL from `supabase/migrations/202611300001_foundation.sql`. Run once on the newly created DEV project. No pre-existing cri_* tables are assumed. The transaction creates four tables with explicit grants, RLS and a constant public readiness RPC. It aborts on unexpected privilege invariants. Expected final row: learning_cri_foundation_version = 1. Do not retry blindly on error.
3. Before enabling any user onboarding, verify RLS and Auth configuration (no open signups for initial private pilot, email confirmation, no anonymous Auth initially). Real cross-user and cross-organization RLS tests remain a separate required gate, using authorized synthetic accounts.
4. Record the SQL application in issue #33; manual dashboard execution does not automatically establish a Supabase CLI migration-history entry. Reconcile the migration ledger before the first CLI db push; do not blindly reapply the SQL.

## Connection
The isolated `supabase-check.html` page uses the public project URL and publishable key only. Build copies it and its CSS into dist. The main app keeps its original CSP and local demo behavior; no Auth or remote persistence is activated. Once deployed, click Verify connection. A successful response from cri_foundation_version confirms Data API reachability and migration version only, not RLS behavior or institutional readiness. The public RPC returns integer 1, no data, and uses security invoker.

## QA
Node 22.16.0: targeted test:supabase 6/6 PASS, exact published blobs verified for config, transport and tests. Mocked HTTP; tested validation, bounded requests, HTTP status, wrong schema, parse/network and abort handling. Full repository build, browser-to-cloud, PostgreSQL execution and authenticated isolation tests NOT_RUN. Local environment cannot reach npm registry and has no PostgreSQL runtime. SDK install/lockfile and Auth UI deferred to SB-02. No main merge or deployment. No elevated key, no real CRI records, no live Classroom yet. The four-table model intentionally avoids lessons/questions/assessment schema; role codes and preference envelope are initial extensible proposals. Membership writes are operator-only until administrative authorization RPCs are implemented.
