# Live Classroom — S17 local pilot

A separate presentation host, independent of Supabase, AI, and the private assessment server. Public GitHub Pages retains its existing offline demo and never enables the Live API. No account data, results or lesson content are sent to the phone. This is a demonstration candidate, not an institutional release.

## Start a demonstration

1. Download or check out feature/live-classroom in a private local working copy. Node.js is required. The host serves the repository's existing static preview; npm install/build is not required for this local preview.
2. On the PC run npm run serve:live (or node server/live-server.js). The default is loopback-only, at http://127.0.0.1:8781.
3. For phone control, stop the host and enable LAN explicitly:
   - PowerShell: $env:CRI_LIVE_LAN='1'; npm run serve:live
   - Command Prompt: set CRI_LIVE_LAN=1 && npm run serve:live
   - macOS/Linux: CRI_LIVE_LAN=1 npm run serve:live
   - Optional CRI_LIVE_PORT overrides 8781.
4. Open http://127.0.0.1:8781 on the PC (use this exact origin consistently). Import the authorised local course again if needed; browser storage is origin-specific and not shared with GitHub Pages. Use original fictional/demo content for the first demonstration.
5. Open Corsi, choose a lesson, click Aula dal vivo and Avvia sessione. Click Apri proiezione, move the new window to the projector/second display, then use Schermo intero or F.
6. In the presenter view, generate a pairing code. Connect the phone to the same trusted Wi-Fi, scan the displayed QR or type the companion URL, enter the six-digit PIN and confirm the request on the PC. The code is valid for two minutes and single-use; the PC must approve the connection. Choose the correct Wi-Fi address if multiple network adapters are shown.
7. Navigate, reveal/hide a question answer, blank/restore the screen, start/pause/reset the elapsed timer, and drag on the phone touchpad to move a laser overlay. The teacher also has next/current preview, direct frame selector, arrow keys and private temporary notes. End the session and stop the host with Ctrl+C. The PC continues without a phone.

## Security / design boundaries

- One ephemeral session and one remote controller; no account login or persistent server data. Session is pinned to course identity, version and language. The projector is a second local window of the same browser profile and origin, not a separate LAN client.
- Localhost-only is the default. LAN mode serves only the companion page, script and styles to non-loopback clients. No course or answer payload is exposed by the remote API. The phone receives only frame index/count, elapsed time, blank/reveal flags and session/revision metadata. Pairing code and bearer token are in memory; no token in the QR URL. Remote commands are allowlisted, validated and revision-checked. Pair attempts are rate limited and remote controller can be revoked. Localhost/Host and Origin checks block ordinary cross-origin browser requests.
- HTTP is not encrypted. Use a trusted private network only, no WAN exposure or port forwarding; never send account credentials, confidential information or learner records over this host. Windows firewall may require permission on private networks; client isolation may prevent connection. Stop the host immediately after use. This is not a production threat-model audit.
- Transport is HTTP state polling (250 ms PC / 350 ms phone), not WebSocket. Pointer updates are throttled, expire and clear on frame change. Reconnection uses current authoritative snapshot while the companion remains open; a page reload needs a new pairing. Presenter notes are in memory and disappear on reload; no persistence or sync is promised.
- Projection reuses current Reader block renderer. It renders existing lesson steps rather than a separate slide editor. Long steps can scroll: a dedicated presentation compiler and projector readability audit are pending. Interactive visual exercises are rendered as their existing components, not a complete group response system. This does not create learner grades, attendance, or individual assessment results.
- Pairing QR is fixed version 3-L, mask 0, byte mode, ASCII URL, generated offline with a reference vector test.
- No audience polling/QR participation, advanced annotations, PDF/PPTX slide export, secure TLS LAN host, desktop installer or cloud relay in this pilot.

## Verification

Run npm run check and npm run test:live. The test suite contains deterministic state/QR tests and real HTTP integration tests (loopback and LAN if a non-loopback IPv4 interface is available). Run npm test and npm run build/smoke when dependencies and Chromium are installed. Manual acceptance: Windows PC with a projector and one Android/iOS device; test Wi-Fi pairing, rejection/revoke, stale/repeated commands, pointer bounds and timeout, disconnect/reconnect, blank/reveal, long content, keyboard and accessibility. Verify the public preview remains unchanged. Do not mark the feature verified without the physical test.

## Candidate verification receipt — 2026-11-30

- Exact published domain and host blobs were reconstructed in an isolated runtime and matched against Git blob SHA-1: live-core.js `c478bf356614c4deaa5dbbf47109eda0e34688ef`; live-server.js `2c56ad692bbe991dd84c511e56c2a8d72fb24c86`.
- Node.js 22.16.0 syntax check passed for both exact files. Seven domain cases passed in a separate V8 harness against the committed domain source. The offline QR matrix matched an independent Python QR implementation, all 841 modules (version 3-L, mask 0).
- Real Node HTTP service checks passed on loopback and an actual non-loopback container IPv4 interface. Checked capability/CSP injection (synthetic HTML fixture), header and origin rejection, local start/navigation, LAN opt-in, remote source rejection, unauthenticated rejection, one-use PIN, explicit approval, redacted remote state, navigation, stale revision, forbidden remote end, remote disconnect and teacher revoke. The host processes terminated after checks.
- This was a targeted HTTP harness using synthetic static fixtures, not the complete repository's npm test/build/smoke or a physical Android/projector test. Direct repository cloning was unavailable in the test runtime. The full browser integration and physical acceptance remain NOT_RUN; do not merge on the basis of this receipt alone.
