# Live Classroom — S17 local pilot

A separate presentation host, independent of Supabase, AI, and the private assessment server. Public GitHub Pages retains its existing offline demo and never enables the Live API. No account data, results or lesson content are sent to the phone. This is a demonstration candidate, not an institutional release.

## Start a demonstration

1. Download or check out feature/live-classroom-qa in a private local working copy. Node.js is required. The host serves the repository's existing static preview; npm install/build is not required for this local preview.
2. On the PC run npm run serve:live (or node server/live-server.js). The default is loopback-only, at http://127.0.0.1:8781.
3. For phone control, stop the host and enable LAN explicitly:
   - PowerShell: $env:CRI_LIVE_LAN='1'; npm run serve:live
   - Command Prompt: set CRI_LIVE_LAN=1 && npm run serve:live
   - macOS/Linux: CRI_LIVE_LAN=1 npm run serve:live
   - Optional CRI_LIVE_PORT overrides 8781.
4. Open http://127.0.0.1:8781 on the PC (use this exact origin consistently). Import the authorised local course again if needed; browser storage is origin-specific and not shared with GitHub Pages. Use original fictional/demo content for the first demonstration.
5. Open Corsi, choose a lesson, click Aula dal vivo and Avvia sessione. Click Apri proiezione, move the new window to the projector/second display, then use Schermo intero or F.
6. In the presenter view, generate a pairing code. Connect the phone to the same trusted Wi-Fi, scan the displayed QR or type the companion URL, enter the six-digit PIN and confirm the request on the PC. The code is valid for two minutes and single-use; the PC must approve the connection. The approval ticket is also single-use. Cancel a pending association on the phone or revoke it on the PC. Choose the correct Wi-Fi address if multiple network adapters are shown.
7. Navigate, reveal/hide a question answer, blank/restore the screen, start/pause/reset the elapsed timer, and drag on the phone touchpad to move a laser overlay. The teacher also has next/current preview, direct frame selector, arrow keys and private temporary notes. End the session and stop the host with Ctrl+C. The PC continues without a phone.

## Security / design boundaries

- One ephemeral session and one remote controller; no account login or persistent server data. Session is pinned to course identity, version, language and a deterministic content fingerprint for accidental-mismatch detection (not a cryptographic authorization mechanism). The projector is a second local window of the same browser profile and origin, not a separate LAN client.
- Localhost-only is the default. LAN mode serves only the companion page, script and styles to non-loopback clients. No course or answer payload is exposed by the remote API. The phone receives only frame index/count, elapsed time, blank/reveal flags and session/revision metadata. Pairing code and bearer token are in memory; no token in the QR URL. The pending ticket and controller are tied to the requesting IP; an IP change requires pairing again. The controller expires after 30 minutes idle or eight hours absolute lifetime. The online indicator becomes stale after eight seconds without a request. Remote commands are allowlisted, validated and revision-checked. Pair attempts are rate limited and remote controller can be revoked. Localhost/Host and Origin checks block ordinary cross-origin browser requests.
- HTTP is not encrypted. Use a trusted private network only, no WAN exposure or port forwarding; never send account credentials, confidential information or learner records over this host. Windows firewall may require permission on private networks; client isolation may prevent connection. Stop the host immediately after use. This is not a production threat-model audit.
- Transport is HTTP state polling (250 ms PC / 350 ms phone), not WebSocket. Pointer updates are throttled, sequenced and expire; they clear on frame change, blank, disconnect, revoke and session end. A late move cannot restore a pointer after a later hide. Pairing controls require session identity and pairing revision. Reconnection uses current authoritative snapshot while the companion remains open; a page reload needs a new pairing. Presenter notes are in memory and disappear on reload; no persistence or sync is promised.
- Projection reuses current Reader block renderer. It renders existing lesson steps rather than a separate slide editor. Multiple final questions are split into one frame per question; matching and ordering exercises are static prompts until reveal. Long steps can scroll: a dedicated presentation compiler and projector readability audit are pending. Interactive visual exercises are rendered as their existing components, not a complete group response system. This does not create learner grades, attendance, or individual assessment results.
- Pairing QR is fixed version 3-L, mask 0, byte mode, ASCII URL, generated offline with a reference vector test.
- No audience polling/QR participation, advanced annotations, PDF/PPTX slide export, secure TLS LAN host, desktop installer or cloud relay in this pilot.

## Verification

Run npm run check and npm run test:live. For full-app browser smoke, install dependencies and Chromium, then run npm run smoke:live. Enable the optional real LAN path with CRI_LIVE_SMOKE_LAN=1 only on a trusted network. The test suite contains deterministic state/QR tests and real HTTP integration tests (loopback and LAN if a non-loopback IPv4 interface is available). Run npm test and npm run build/smoke when dependencies and Chromium are installed. Manual acceptance: Windows PC with a projector and one Android/iOS device; test Wi-Fi pairing, rejection/revoke, stale/repeated commands, pointer bounds and timeout, disconnect/reconnect, blank/reveal, long content, keyboard and accessibility. Verify the public preview remains unchanged. Do not mark the feature verified without the physical test.

## Candidate verification receipt — 2026-11-30

- Exact published domain and host blobs were reconstructed in an isolated runtime and matched against Git blob SHA-1: live-core.js `c478bf356614c4deaa5dbbf47109eda0e34688ef`; live-server.js `2c56ad692bbe991dd84c511e56c2a8d72fb24c86`.
- Node.js 22.16.0 syntax check passed for both exact files. Seven domain cases passed in a separate V8 harness against the committed domain source. The offline QR matrix matched an independent Python QR implementation, all 841 modules (version 3-L, mask 0).
- Real Node HTTP service checks passed on loopback and an actual non-loopback container IPv4 interface. Checked capability/CSP injection (synthetic HTML fixture), header and origin rejection, local start/navigation, LAN opt-in, remote source rejection, unauthenticated rejection, one-use PIN, explicit approval, redacted remote state, navigation, stale revision, forbidden remote end, remote disconnect and teacher revoke. The host processes terminated after checks.
- This was a targeted HTTP harness using synthetic static fixtures, not the complete repository's npm test/build/smoke or a physical Android/projector test. Direct repository cloning was unavailable in the test runtime. The full browser integration and physical acceptance remain NOT_RUN; do not merge on the basis of this receipt alone.

## Hardening QA — 2026-11-30

Candidate baseline: main v0.5.37 (f4ad7d3e374bb6952707b814ed781527c4d21add). The earlier candidate and PR #29 remain intact. Main advanced concurrently to v0.5.39 during QA; integrate against the latest main only after resolving concurrent changes and running the full acceptance gate.

### Fixes

- Strict session/paired-request guards, one-time claim, explicit pending cancellation, bounded bearer lifetime, remote heartbeat, timing-safe bearer comparison, exact IP binding, monotonic server timer, restricted MIME/body/connection limits and remote path allowlist. Shared client helper contains no material or account data.
- Pointer sequence ordering, stale frame protection, clearing on revocation and cancel, and separate non-scrolling overlay over the visible projection stage. Screen state excludes pairing/timer churn from unnecessary redraws.
- Deterministic content fingerprint, one question per projection frame, non-interactive pre-reveal matching/ordering prompts. Presenter and phone ignore invalidated responses, time out stalled reads, keep conflict messages until action, preserve focus and note/PIN values where applicable, disable controls on connection loss, and recover from authoritative snapshots. Session notes remain private and ephemeral.
- Companion input, keyboard/touch laser controls and narrow viewport layout. CSS values are based on shared design tokens. No Supabase, new runtime dependencies, restricted course data or Actions dispatch.

### Evidence and limitations

- **Node targeted suite: 18/18 PASS**, including 15 domain/transport/QR/plan tests and 3 real HTTP integration tests (loopback and non-loopback IPv4). Includes a deterministic 2,000-command stress run, concurrent duplicate commands, rejection of spoofed Host, invalid MIME, oversized body, replay and pairing cancellation/rate limiting. Exact committed test blobs matched the executed local copies.
- **Additional HTTP harness: 76/76 assertions PASS** on a real Node.js server using synthetic static fixtures. This overlaps the Node HTTP suite and is not additive unique coverage.
- **Isolated Chromium UI harness: 60/60 assertions PASS**, using exact presenter, companion, helper, QR and live CSS blobs, a synthetic lesson/DOM adapter and simulated API responses. Two desktop views and a mobile viewport exercised focus/caret, pairing/approval/cancel/revoke, answer reveal/hide, timer, keyboard and emulated touch drag/release, network error/reconnect, stale-command recovery, mismatched course identity, long-content scroll and mobile layout at 320 CSS px with 200% text. No page errors in this harness. This is not a full application E2E or real browser network test.
- **NOT_RUN:** full repository npm test/build/check/smoke; browser-to-host end-to-end using the actual app (repository clone blocked by DNS in test environment and browser navigation to local host blocked by administrative policy); physical Windows/projector/Android/iOS acceptance; complete WCAG and production security audit. The new scripts/smoke-live.mjs makes actual app smoke reproducible when the local environment permits it. The presenter and audience use the same local origin/profile; imported courses must be loaded on that origin. Re-pair after phone reload or an IP change. HTTP LAN remains suitable only for trusted demonstration networks.

Verified local and published Git blob identities: live-core.js b9d69e93d706dfa39169aa2aaf27304f1dbed7ec; live-server.js 46963c665147da979e59f3d398f67b4d7f86d529; live-client-core.js 9218e6c3666b9c4009277127d94aba884206730a; live-ui.js 5d2cad5f69267a2bcdddea55f6711e71495a5d99; live-companion.js 5a794c9540f91df07cfd1df254b3801def3e0702; live-qr.js 84be08a919e63280208f4915f8d82b1b55bc5e3d; live.css f0d40e08d5e1f2caf06260b520434483ace22d7d; live-frames.js eb82b91dea9cfb8e976330482c4def63c68d21c7; live.test.js 790253fe8876ad10b1cfaaa8e6b440d5fb3f1ae2; live-http.test.js 38d82efcc69576c50bcf708ec02566da62b4ebd0. The complete app integration and shared token file were statically reviewed, not executed in this harness.
