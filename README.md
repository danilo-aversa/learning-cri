# Learning CRI — MVP 0.1

Unofficial prototype. No certification or institutional approval. No personal data collection, internal slides or AI.

## Preview
GitHub Pages: Settings → Pages → Deploy from a branch → main / (root). Root preview uses Tailwind Play CDN (development only) and Lucide UMD with local CSS fallback. Local: `python -m http.server 8080`. Production candidate: `npm install`, `npm run check`, `npm test`, `npm run build`; serve dist/ via HTTP. Dependency installation, unit tests and static Tailwind build verified in GitHub Actions. Generate and commit a lockfile before release.

## Scope
Italian/English UI and sample content; Arabic RTL metadata ready, Arabic translation not implemented. Adjustable text size, contrast, theme, reduced motion; keyboard-native controls. Demo storage local only; no real authentication. Public-source sample civil protection content, unreviewed. WCAG compliance not claimed. A4 uses browser print. Editor is a limited draft editor, not full rich text. First prototype uses native JS modules; TypeScript core and full tests remain planned.

## Architecture
`styles/tokens.css` centralizes design tokens. `styles/app.css` provides semantic components and print styles. Tailwind utilities in UI. `src/i18n.js` locale registry; `src/demo.js` canonical bilingual data; `src/core.js` deterministic operations; `src/app.js` browser UI. `tests/` unit tests.

## QA
The MVP QA workflow compiles Tailwind, vendors Lucide and runs core and Chromium smoke tests with screenshots and PDF output. Workflow results are authoritative; no full WCAG conformance claim. Pages branch-root remains the development preview; the static dist artifact is the candidate for a future production deployment.

## UI revision — Glass × Atelier
The home uses an asymmetric resume card and three contextual resources with live local progress/results and direct concept search. Other routes use shared surfaces, typography, navigation, rings and tokens; print strips decorative UI. No sample statistics are hardcoded. RTL layout metadata remains prepared, not a released Arabic translation.

## Release identification
The footer displays the actual loaded app version. Update package.json, RELEASE in src/app.js, index.html application-version and local asset query strings (including app module imports) together for each published UI release. Smoke tests check the version metadata and loaded footer. This avoids mixing old cached CSS/JS with the latest HTML. Current release: 0.2.1 (Glass × Atelier).
