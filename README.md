# Learning CRI

Unofficial training support prototype; no certification or institutional approval. Use synthetic or expressly authorised training content and accounts. No patient data. No dependency on AI for normal use.

## Current baseline — 2026-12-02

The 0.7.2 lesson canvas follow-up preserves MAIN 0.7.1 (`4b1c7517b3fdbdca7a51bf5796ab6629b71c2043`), including the ordinary expandable command changes. The earlier MAIN 0.5.132 (`3a07c0db78dd508f617a9ac21396751fbdafac37`) integrated the cloud teacher workspace, personal courses and editions, Reader, Wiki, question bank, static Homework and Classroom. Supabase DEV is the shared authority. Course materials are practice-only; published course versions are pinned by editions, and the authorised teacher can publish directly. Legacy independent editorial review steps are historical. The public Pages deployment is a development preview, not acceptance for real students. UI languages IT/EN; additional locales are not implemented. Do not upload restricted course material to the public repository.

For the historical audit consolidation, see [Consolidation and QA](docs/CONSOLIDATION.md) for changes, evidence, limitations and the local release gate. That audit is not a separate release. Older sections below describe historical milestones and do not override the current contract.

## Local verification without GitHub Actions

Install pinned direct dependencies with `npm install --no-audit --no-fund`; install Chromium using `npx playwright install chromium` (Linux may require system libraries). Run `npm run test:consolidation` for focused regressions, `npm run check` for all JavaScript source/test syntax, or `npm run qa:local` for the native suite, both builds and browser fixtures. The real authenticated local Supabase stack has a separate harness. Never point that harness at the hosted project. No GitHub Actions dispatch is required for local QA.

## Preview (historical MVP context)
GitHub Pages: Settings → Pages → Deploy from a branch → main / (root). Root preview uses Tailwind Play CDN (development only) and Lucide UMD with local CSS fallback. Local: `python -m http.server 8080`. Production candidate: `npm install`, `npm run check`, `npm test`, `npm run build`; serve dist/ via HTTP. Dependency installation, unit tests and static Tailwind build verified in GitHub Actions. Generate and commit a lockfile before release.

## Historical MVP scope
Italian/English UI and sample content; Arabic RTL metadata ready, Arabic translation not implemented. Adjustable text size, contrast, theme, reduced motion; keyboard-native controls. Demo storage local only; no real authentication. Public-source sample civil protection content, unreviewed. WCAG compliance not claimed. A4 uses browser print. Editor is a limited draft editor, not full rich text. First prototype uses native JS modules; TypeScript core and full tests remain planned.

## Architecture
`styles/tokens.css` centralizes design tokens. `styles/app.css` provides semantic components and print styles. Tailwind utilities in UI. `src/i18n.js` locale registry; `src/demo.js` canonical bilingual data; `src/core.js` deterministic operations; `src/app.js` browser UI. `tests/` unit tests.

## QA
The MVP QA workflow compiles Tailwind, vendors Lucide and runs core and Chromium smoke tests with screenshots and PDF output. Workflow results are authoritative; no full WCAG conformance claim. Pages branch-root remains the development preview; the static dist artifact is the candidate for a future production deployment.

## UI revision — Glass × Atelier
The home uses an asymmetric resume card and three contextual resources with live local progress/results and direct concept search. Other routes use shared surfaces, typography, navigation, rings and tokens; print strips decorative UI. No sample statistics are hardcoded. RTL layout metadata remains prepared, not a released Arabic translation.

## Lesson experience 0.7.0

The lesson Reader is the visual authority for didactic information. The Editor renders complete visual components and image figures through the actual Reader, retains direct rich text, comparison, list, table and diagram editing, and separates configuration, question selection, and authoring commands from the lesson scene. Reader session recovery preserves valid progress and authored question identities. The visual pass improves responsive hierarchy, chart readability, formulas and gallery density. See [Application UI contracts](docs/APPLICATION-UI.md) and run `npm run qa:lesson-canvas` after the offline build for visual parity evidence.

## Lesson experience 0.7.2

The final assessment uses a searchable question list with contextual Classroom visibility, restored focus and scroll, and mobile-sized controls. Timeline icons use a viewport-bounded native popover. Directly edited list and table values use intrinsic text geometry and a didactic-surface boundary so management styling cannot change the scene. The canvas QA matrix includes 320, 390 and 1280 CSS pixels and live resize.

## Release identification
The footer displays the actual loaded app version. Update package.json, RELEASE in src/app.js, index.html application-version and local asset query strings (including app module imports) together for each published UI release. Smoke tests check the version metadata and loaded footer. This avoids mixing old cached CSS/JS with the latest HTML. Current release: 0.7.2 (Lesson canvas follow-up).

## Local course packs — v0.3.0
The public Pages demo stays free of restricted training material. Open #import and select a schema-v1 bilingual JSON course package from your device. It is parsed and validated locally, replaces the demo within that browser, and uses a separate course/version progress key. Reload restores it. Remove the course from the same screen. The content is not encrypted in browser storage; only load files you are authorised to consult, preferably in a private local/offline installation for confidential material. No external runtime scripts, CDN calls or upload endpoint; restrictive CSP. Source references in imported packages are text only. Practice samples up to 10 questions from all modules or a selected module; exams sample up to 30 unique questions across modules. Public build remains independent of private data. The branch-root preview uses a local Tailwind utility snapshot and local Lucide subset, while npm run build compiles Tailwind afresh. Do not commit training packages to this public repository.

## Reader 2.0 pilot (v0.4.0)
Optional validated readerPilot overlay (schemaVersion 2) on a v1 local package; original lesson blocks remain available. The pilot supports typed steps, structured inline concept references, comparison/example/key-point blocks, checkpoint recovery and final checks. Session data remains local. Full v2 authoring, projection parity and editorial migration are not yet complete.

## Reader UI v0.4.1
Document-anchored concept popovers with pin, drag and keyboard repositioning, frosted category surfaces, icon-only connected stepper, reusable native accordion and sticky margin navigation on wide desktop; narrow or enlarged-text layouts use labelled controls below content to prevent obstruction. No OPEM data changes.

## Reader UI v0.4.2
Centred connected stepper with independent connectors, transition animations respecting reduced motion, matching-width hover accordion, more translucent concept cards with floating non-interactive category labels and circular controls, unpin retains position until pointer exit, faster hover timings, configurable inline term background/border (both off by default). No course data changes.

## Reader UI v0.4.3
Solid category title bar, compact integrated pin/close controls, translucent content, source disclosure and discreet encyclopaedia link in the footer. No course data changes.

## Reader UI v0.4.4
Header-only pinned card drag, selectable content; larger animated active step, wider connectors and icon-only stepper. Committed formative answers fade behind an outcome icon, followed by streamlined explanations and shared compact source disclosure. Incorrect checkpoints show feedback before recovery; final checks retain delayed grading. No course data changes.

## Reader UI v0.4.5
Larger solid success/failure indicators with external coloured glow and two finite pulse rings on fresh confirmation only; reduced-motion and high-contrast variants; final assessment confirmations remain neutral. No course data changes.

## Reader UI v0.4.6
Atelier learning blocks use semantic translucent gradients, dedicated icon tiles and glass blur (solid high-contrast and print variants). Quiz explanations have no nested frame; visible localized outcome labels appear below the existing animated badge. Final checks remain neutral. No course data changes.

## Reader UI v0.4.7
Atelier icons are white on solid semantic circles, including theme-safe dark and high-contrast variants. Interactive term labels align with the surrounding text baseline in all four background/border combinations. No course data changes.

## Reader UI v0.4.8
Separate selection-ring animation; primary step and glyph interpolate between their normal and selected dimensions in both directions. No zero-scale glyph or primary step. Reduced motion retained. No course data changes.

## Reader UI v0.4.9
Fixed-width centred step slots reserve the selected diameter; neighbouring steps and track width remain stationary throughout size and selection-ring animation. Connector extensions bridge the reserved space. No course data changes.

## Reader UI v0.4.10
Removed the learner More actions accordion. Course list exposes complete lesson print preview, all steps including recovery and references, no progress changes. Legacy author tools remain separate. Reader native printing uses the same full lesson renderer. Fixed prior stepper measurement to use track-relative coordinates instead of viewport coordinates across page scroll reset.

## Reader UI v0.4.11
Final assessment confirmation advances automatically with no outcome symbol, including final result on last answer; legacy partially confirmed final sessions resume at first unanswered question. Step changes use opacity-only fade-out/fade-in; no vertical translation. Reduced motion bypasses fading. Corrected smoke locator for hidden print recovery content.

## Reader UI v0.4.12
Reader fades target the inner content only, leaving the lesson panel background, border and shadow fully visible throughout outgoing and incoming transitions. Regression tests assert panel opacity and lack of panel animations.

## Reader UI v0.4.13
Solid stepper: current step uses a filled red circle and white glyph, completed steps use semantic tint with accent glyph, no decorative ring or glow. Fixed slots, size interpolation and keyboard focus remain intact.

## Reader UI v0.4.14
Compact result cards and summary shared by final lesson and quiz reviews; display stored selected answers with green check/red X, actual correct answer for errors, explanations and compact source disclosures. No invented timing data. Completed steps have visible accent borders. Mixed-answer regression and persistence checks added.

## Reader UI v0.4.17
Full-width shared reader header uses site navigation gradient. Step titles move into header, completed final has lesson result subtitle and right-aligned score; review cards omit source footers while checkpoint feedback and print references remain. Standalone result uses same header. Fades leave panel and titlebar backgrounds visible.

## Reader UI v0.4.19
Borderless stepper in every state, black 3px drop-shadow, fixed-centre hover expansion to selected dimensions and 1.75rem selected/hover glyph. Keyboard focus outline retained. Result-ring percentage typography adjusted following previous clearance regression.

## Reader UI v0.4.20
Multiple independently pinned concept cards, one transient card, stacking on interaction and Escape closes topmost only. Pinned cards survive same-lesson step redraws, clear on route change. Navigation hover expansion held through click/redraw while pointer remains inside. Ring enlarged after previous clearance test failure.

## Reader UI v0.4.21
Centred lesson title. Persisted random permutations for final question sequence and answer options, standalone quiz options, and adjacent legacy question groups. Canonical answer indices and historical final positions retained. Checkpoints stay attached to their teaching content.

## Teaching Studio — v0.5.0 (local authoring candidate)
The course page opens Teaching Studio and per-lesson editing. Local isolated drafts migrate legacy lesson blocks without modifying originals, preserve existing step-based lessons, add multiple lesson overlays, author bilingual text/marks/terms, structured blocks and local small images, manage concept/question/source drafts, checkpoints/recovery/finals, guided flow, presets, undo/redo, validation with navigation, isolated interactive Reader preview, JSON draft/course export. Export creates a new course and lesson revision; import is explicit. No institutional publishing, cloud synchronization or AI. Existing published/loaded course remains unchanged.
The current browser prototype uses native ES modules; full strict TypeScript conversion, shared canonical v2 package replacing the compatibility envelope, backend review authorization and Gate P human testing remain open. No INTERNAL course assets in repository or CI.

## v0.5.1
Heading/list/table blocks, drag reorder with keyboard alternatives, restore of incomplete draft backups, first guided stage opens metadata, preserve pilot metadata and image print references. Course edits remain in Teaching Studio rather than adding author controls to every student row. Expanded browser tests for new authoring and backup recovery.

## v0.5.2 — hardening
Validate imported identifiers, base lesson/course version, resource collisions, duplicate answer options and missing solutions. Reject stale asynchronous imports, bound history memory, preserve visible save errors and refuse stale localStorage snapshots rather than silently overwrite another tab. Save failure does not discard the in-memory draft; export the backup before reload. localStorage is not transactional across tabs; no absolute concurrency guarantee. Tests exercise quota and stale-write failures.

## v0.5.3 — OPEM content-branch integration
The content branch's `readerPilots` array is accepted and normalized to the Teaching Studio's `readerLessons` map, alongside legacy `readerPilot`. Duplicate overlays across representations are rejected; import/export and editing one lesson preserve the other overlays. The restricted OPEM package and PDFs remain outside GitHub. All UI/hardening changes from main are preserved.

## v0.5.4 — Reader component gallery
Open `#reader-gallery` from the home page. All examples are original fictional data, not official OPEM procedures. Reader imports accept nine additional block types: `timeline`, `hierarchy`, `flowchart`, `site-plan`, `formula`, `bar-chart`, `gallery`, `matching`, `ordering`; existing tables and images are reused, images have a modal zoom. The exact data contract is in `src/reader-visual-schema.js` and bilingual fixtures in `src/reader-visual-demo.js`. Formula operations are fixed, no expression evaluation. Plan zones use bounded grid cells; no overlaps. Flowcharts support explicit branches and cycles. All interactions are local, keyboard accessible by native controls; formative exercises do not affect graded lesson scores. Print uses static solutions and full paths. Studio preserves validated visual blocks as read-only content (move, duplicate and delete remain available). Dedicated authoring controls are deferred to the Editor team. Run `npm run dev` and open `http://localhost:8080/#reader-gallery`. No public Pages deployment is changed.

## v0.5.5 — Studio chrome
Editable lesson title, compact icon controls and save feedback, native language selector, grouped actions dropdown, Reader-style horizontal stepper with an add menu and drag reordering, left/right property controls. Existing final remains last when inserting a new teaching step; explicit reorder can still be validated. No changes to persisted draft format.

## v0.5.7 — Atelier inspector
Editor capped at 1280px, inspector 340px at standard text size; shared Reader gradient, selected step identity, type icon, grouped icon-only commands and responsive stacking. Existing draft format and actions unchanged.

## v0.5.9 — compact authoring
Full-width stepper, aligned inspector, collapsed reorderable blocks, circular icon controls, continuous rich-text editing and selection tools, contextual existing/new concept card flow. The catalogue currently comprises the loaded course and draft resources, not a server-wide database. No Actions re-enabled or dispatched during prototyping.

## v0.5.11 — Studio interaction polish
Mirrored inspector gradient, clickable block headers, compact circular block picker, frosted contextual tools and matching toolbar/inspector buttons. Destructive Studio controls use a shared two-click confirmation with a minimum 300 ms interval and four-second expiry; Escape and focus loss cancel the armed state. The Preview control and data format are unchanged. GitHub Actions remain disabled during manual prototyping.

## v0.5.12 — stable Reader width and accordion chevrons
Reader width follows available viewport space up to the existing reading cap, independent of step content. Reserved scrollbar space prevents horizontal jumps. Studio block chevrons point right when collapsed and down when expanded. Actions were not dispatched or re-enabled.

## v0.5.13 — Complete Reader block gallery

The Reader gallery now contains 21 validated specimens covering all 20 Reader v2 block types, including both ordered and unordered lists. Five bilingual categories separate content, study aids, diagrams, media/data and interactive exercises. Screen and print use the same category model and production block renderers. Category navigation moves keyboard focus; previews do not write learning progress. The gallery coverage test compares the specimen types with the Studio block registry and visual schema registry.

## v0.5.14 — Reader gallery print corrections

Restores list markers removed by Tailwind preflight, loads print images eagerly, removes duplicate specimen headings, and uses block-flow pagination for the printed gallery. Compact sample tables and images stay together; printed comparison uses two columns, sequence uses numbered steps, and formulas show substituted values. Browser smoke now asserts list markers, print heading uniqueness and image decoding. The visual redesign of the underlying diagrams is separate.

## v0.5.15 — Reader table, attention and timeline polish

Tables use rounded frames, stronger headers, alternating row surfaces only when there are more than three data rows, and full-row hover. Attention uses a continuous double-beat animation disabled by reduced-motion preferences and in print. Timeline items accept an optional `icon` string validated against the local Lucide registry (`iconNames` / `hasIcon` in `src/icons.js`); older items use `history`. The gallery shows three different icons. A Studio icon picker is not included; imported data and draft roundtrips preserve the optional field. Comparison remains unchanged pending design selection.

## v0.5.16 — Split comparison

Comparison blocks use a full-width header with a localized introduction and an unboxed side-by-side pair divided by ≠. Narrow screens and large-text settings stack the concepts; larger groups also stack. Print keeps a two-column pair. Concepts accept optional registered icons; Studio draft recovery preserves them. Existing concepts use a neutral book icon until explicitly configured.

## v0.5.17 — Compact comparison header

Removes the redundant introductory sentence; the title is vertically centered beside the icon and the comparison retains its full-width layout.

## v0.5.18 — Standalone serpentine sequence

Sequences render as ordered, slightly separated chevron puzzle pieces without an enclosing callout. The measured container width determines the number of columns; row turns alternate and connect downward. The first inlet and last outlet are closed; single-column layouts use vertical connections. DOM order is unchanged, and RTL geometry mirrors horizontal connections. Print uses the same component. The gallery demonstrates seven steps.

## v0.5.19 — Equal-gap sequence geometry

Sequence tips use a shallower 5:12 slope. Receiving notches use a parallel-offset profile, widening and deepening slightly so the perpendicular gap along diagonal edges matches the flat-edge spacing. All four connection directions share the same semantic geometry tokens; the serpentine layout and gap setting are unchanged.

## v0.5.20 — More prominent sequence arrows

Increases the chevron half-span from 0.9rem to 1.65rem, retaining the 5:12 slope and parallel-offset notch geometry. At a 16px root font size the tip is 11px deep and 52.8px wide, with the original 5.6px perpendicular gap along straight and diagonal edges.

## v0.5.21 — Timeline marker styling

Timeline icons share the selected step tile size, glyph size and palette, with a fixed circular silhouette and no border, box shadow or drop shadow on screen. High contrast and monochrome print retain separate accessible treatments.

## v0.5.22 — Inline comparison authoring
The Reader and Teaching Studio share the comparison renderer. Edit the bilingual title and explanation in place, pick an icon from the existing Lucide catalogue, reorder using left/right buttons or a drag handle, and remove items using the shared protected deletion action. Hover/focus reveals controls; touch exposes them directly. The existing schema is unchanged, with a maximum of six items. The icon picker is a native popover. Actions were not dispatched or re-enabled.

## v0.5.23 — Focus appearance
Compact red keyboard-focus shadow is the default across the Reader and Studio. Accessibility settings expose a persistent high-visibility focus preference, retaining the original 3px outline and offset. High contrast and system forced-colors also use a strong outline. Existing drag and selection geometry is unchanged. Actions were not dispatched or re-enabled.

## v0.5.24 — Preview unfinished comparisons
Comparison blocks with up to six entries remain supported. Teacher preview projects unfinished comparison fields into a disposable snapshot using the available language or a labelled placeholder; it does not modify the original draft. Export still requires both translations. Validation links target the exact incomplete comparison field. Actions were not dispatched or re-enabled.

## v0.5.25 — Compact comparison fields
Comparison titles share the Reader heading size, weight and line-height. Title and explanation fields start at one line and grow or shrink with content, using native field-sizing with an intrinsic mirror fallback. No persisted data or validation changes. Actions were not dispatched or re-enabled.

## Diagram Studio (feature/diagram-studio)

Adds a `diagram` visual block without changing existing hierarchy and flowchart data. The Reader gallery demonstrates all six node kinds and four edge styles. Teaching Studio > Add block > Freeform diagram opens the interactive editor. Select nodes/edges, add types, drag nodes to a grid, drag ports to connect, or use keyboard arrows and the connection form. Change localized text, semantic kind, icon, edge type/label, and click Apply. Draft changes use existing history and persistence. Dimensions and orthogonal routes are derived, not stored; collision resolution uses a bounded logical grid. Failed routes are explicitly reported and retained in the text alternative. Print includes vector graphics plus the structured transcript. No dependencies or workflows added. Current limits: 24 nodes, 48 connections, 96-grid-unit origin range. Large diagrams use scroll and explicit zoom rather than automatically reducing font. Integrated with v0.5.26; concurrent comparison and focus changes preserved.

The editor additionally includes an optional breadth-first auto-arrange operation and language-stable geometry. For large or excessively dense diagrams, the Reader provides a complete textual representation. Browser execution is required before merge; grouping and advanced edge-label collision avoidance remain follow-up work.

## v0.5.27 — Diagram grab navigation

Drag the diagram background with the primary mouse button to pan in both axes; grab/grabbing cursors indicate the interaction. The same scroll container supports native scrollbars, keyboard navigation and zoom. Studio node dragging and port/edge interactions retain priority; panning never changes graph data. Native Reader touch scrolling remains available, and background touch dragging pans the editor.

## v0.5.28 — Direct document authoring
Removes block administration headers and accordion state. All blocks are visible; a separate command gutter contains drag handle and menu (move, duplicate, copy, protected delete). The step title is edited in its own document header. Text and teaching cards use Reader styling; specialized editing controls remain for complex blocks. Narrow screens and large text move commands below the block. The v0.5.27 diagram panning update is preserved. Actions were not dispatched or re-enabled.

## v0.5.29 — Reader-sized authoring canvas
Removes the Properties inspector and moves step operations to Actions. Validation remains available above the document. Each block has a single type-icon command trigger, also draggable, outside the content flow on desktop. The document shares the Reader width, header and body spacing; narrow and touch layouts move controls below each block. Example and warning text fields grow with content and use transparent Reader typography. Actions were not dispatched or re-enabled.

## v0.5.30 — Minimal Diagram Studio chrome

Diagram authoring reuses the Teaching Studio's circular icon buttons and compact tool styles. Node insertion and auto arrange share a single toolbar with zoom navigation. Grid dots are quieter in regular themes and remain visible in high contrast. Properties use tighter spacing; the optional non-drag connection form is collapsed by default and opens on keyboard activation of a port. Rendering, routing, gestures and draft schema are unchanged.

## v0.5.31 — Centred block type controls
Block command buttons use the stepper's red/white palette, circular geometry and regular step size. Desktop controls are vertically centred against the content block, independent of its height. Compact and touch layouts retain controls below the block to avoid clipping. Actions were not dispatched or re-enabled.

## v0.5.32 — Freeform diagram shapes and palette

Rectangle, diamond and ellipse are independent of six semantic palette choices. All shapes support a searchable visual Lucide picker. Existing semantic node records remain valid and map to the corresponding shape and default color. Selecting a connection focuses its bilingual arrow text field; labels appear above horizontal segments or beside vertical segments. Diagram layout and graph identities remain data-driven.

## v0.5.33 — Expandable block commands
Block icons expand on hover, keyboard focus or an open command menu, displaying the localized section type. The icon remains anchored and the document width does not change. Near the viewport edge the label expands inward instead of overflowing. Actions were not dispatched or re-enabled.

## v0.5.34 — Direct diagram authoring

Edit node titles and optional descriptions inside shapes. Contextual circular controls beside each selected node open the color palette, icon catalogue, shape selector and additional actions. Text persists immediately, grouped into one undo entry per focus session; the layout updates without replacing focused fields. Arrow labels are edited in a contextual field on the connection. Keyboard port activation still permits linking without dragging. Normal diagram property forms and Apply buttons have been removed.

## v0.5.35 — Diagram text measurement

The shared layout now calculates a single bilingual content envelope, a bounded font hierarchy and an exact inner width. Browser textarea measurements supplement the line-wrapping estimates; HTML and print use the same type sizes and shapes grow in grid increments. Editing reflows during typing, and blank optional descriptions reserve their own line. Long unbroken strings and multiline text are covered by geometry tests.


## Quiz and assessment feature branch

The assessment candidate adds a local quiz engine, authoring, mastery and classroom analytics plus an optional private Node classroom pilot. See [Assessment subsystem](docs/ASSESSMENT.md) for functionality, setup, test commands, security boundaries and outstanding validation. The public Pages build remains offline and does not enable the private service.

## v0.5.36 — Diagram node context menu

Node commands are now in a native context popover styled like the Studio Actions dropdown, opened by right-click or Shift+F10/ContextMenu; the toolbar provides a selected-node command button for touch and keyboard. Color, icon, shape, description and deletion remain available. No permanent node-side controls cover the ports, and ports are stacked above selected nodes. The browser smoke now exercises the context menu and a right-port connection.

## v0.5.37 — Modern freeform diagram palette

Five fresh diagram-specific gradient palettes plus the unchanged solid institutional CRI red. SVG shapes use scene-local diagonal gradients, softer outlines and larger rectangle corner radii; context swatches use the same palette. Dark mode has dedicated gradient tokens; high contrast and print use solid shapes. No changes to graph geometry, ports, authoring or data formats. Palette endpoint text contrast checked for both themes (minimum 4.5:1).


## v0.5.38 — Guided practice

Practice opens two simple cards (Practice / Exam simulation). Start opens five circular difficulty controls; selecting a level immediately creates a session in the existing assessment engine. Customize opens advanced configuration with the chosen mode and lesson scope retained. The question bank is accessible from the course page; the learner profile links to mastery and history. The guided flow never creates artificial distractors or invents question classifications; unclassified legacy banks may use available items with the chosen preset rules and an explicit notice. Existing sessions and legacy results remain accessible. Guided simulation Easy uses a 40% error allowance; practice Easy remains untimed with unrestricted errors. Domain suite: 35 passing cases in isolated JS; simulated UI: ten complete sessions, both modes/all levels, no intermediate confirmations, and Customize. Browser smoke updated but not executed; no CI dispatched. 

## v0.5.39 — Contextual diagram workspace

Right-click nodes for cascading color, icon and shape menus; right-click empty space for shape insertion at the snapped pointer location, zoom and auto arrangement. A native top-layer popover closes on outside interaction or selection. Submenus open on hover or keyboard/click and preserve the main menu. Alt-wheel zooms at the cursor and Ctrl-wheel scrolls horizontally in Reader and Studio. Desktop toolbar removed; focus/touch-only menu entry remains. Section rail buttons move 4px outward. Keyboard linking remains through the ports themselves, not a menu item.

## v0.5.40 — Connection context menus and stable cascades

Connections now use the same context-menu system as nodes, with inline text editing only when requested, connection type, both ports, and deletion. Hover switching has a 350ms grace period while a submenu is open; entering the child cancels the pending switch. Submenus join on the appropriate side with square inner corners and rounded outer corners. Icon choices use borderless buttons with hover/selection and keyboard focus feedback. Existing graph data remains unchanged.

## v0.5.42 — Dropdown elevation and dismissal

Custom dropdowns share a dedicated light/dark elevation token, with high contrast retaining visible borders instead of shadows. Diagram context menus use explicit dismissal on outside click, Escape or selection; wheel/scroll, focus changes and resizing no longer dismiss them. Internal menu scrolling is contained. Native Studio action and icon popovers continue to use browser light dismissal.

## v0.5.44 — Connector focus and menu sizing

SVG connectors no longer receive rectangular HTML focus outlines or shadows, including strong-focus and high-contrast modes; keyboard focus is shown on the actual connector stroke. Diagram action menus measure their full labels and values at intrinsic width, keeping rows on one line. The viewport limits the menu width and allows horizontal scrolling on very narrow screens; icon and color galleries keep their existing compact size. Added regression assertions for indirect-relation labels and SVG focus styling.

## v0.5.45 — Fit diagrams on initial display

Reader and Studio scenes start with the existing Fit-to-space zoom once their viewport has a measurable width, capped at 100%. Initial fitting waits for mounted layout, including hidden sections. Manual zoom and subsequent editing retain the current zoom rather than resetting it. Browser smoke now explicitly checks the initial fit and switches to 100% before pan tests.

## v0.5.47 — Native CRI scrollbars

Browser-native scrollbars inherit institutional red and theme-aware track colors through CSS scrollbar-color, with a WebKit pseudo-element fallback. Native dimensions, scrolling, keyboard and touch behavior remain unchanged. High contrast and forced colors prioritize system colors. No custom scrollbar markup or JavaScript is used.

## v0.5.52 — Continuous Sequence route

Replaces interlocking sequence pieces with a continuous red serpentine path, numbered circular markers and unboxed labels. The route uses actual marker positions, smooth row turns and direction indicators. Narrow layouts become vertical with labels beside the markers. Existing bilingual sequence data, reading order, RTL layout, print and contrast modes remain supported.

## v0.5.54 — Sequence turns outside labels

Reserved side gutters contain rounded U-turns outside the full label-cell bounds. Row capacity is balanced to avoid sparse final rows (for example 4+3 rather than 5+2). The single-column layout remains unchanged. Added geometric and browser overlap regressions.

## v0.5.57 — Reader visual component refresh

Every sequence transition has a directional midpoint arrow, including horizontal and single-column transitions. Timeline connectors use a rounded shared accent track. Organisation charts use genuine top-down branches with responsive nested layout and complete print content. Flow paths, site plans, formulas, quantitative bars, image galleries, matching and ordering share restrained surfaces and contextual controls; unnecessary area details, image zoom controls and exercise reset controls are hidden until relevant. Existing content schema and scoring are unchanged. Dedicated Studio authoring of previously read-only visual types is outside this visual revision.

## v0.5.59 — Teaching Studio component gallery

The gallery is available from Teaching Studio and lesson-editor Actions, not the learner home. Category routes show exactly one category; print explicitly retains all examples. The legacy learner gallery route opens the Studio hub. Navigation uses Studio tabs and icon controls. Freeform diagram specimens use explicit modern shape/color records, the same versioned module graph as the editor, compact Reader zoom controls and an isolated live authoring sandbox (no course persistence). The demo does not enforce teacher authentication; navigation is not an authorization boundary.

## v0.5.63 — Reader-accurate component gallery

Screen gallery specimens now use the same Reader document and stage constructors as live lessons, including the shared reader2 width, rail grid, content padding, typography and responsive/accessibility rules. Removed the undefined gallery width token, duplicate specimen padding and gallery-only diagram surface overrides. Category and print navigation remain unchanged. Smoke tests compare measured Reader and gallery panel/content widths at desktop, tablet and phone sizes, including 200% text scaling.

## v0.5.64 — Minimal gallery category navigation

Removed the gallery toolbar, redundant teaching-tool description, duplicate Settings shortcut and test-only print button. Category filters reuse the Reader stepper's track, slots and circular icon buttons, with no links or disabled categories; the selected category is red, others use the available-step palette. Accessible names and hover titles identify each icon. The selected category header contains only its title. Reader geometry and browser-native print output remain unchanged.

## v0.5.66 — In-place gallery transitions

Category navigation keeps the page, topbar, Back button, title, stepper, and Reader panel mounted. Only the category header content and specimen body fade out and in, using the existing Reader fade duration. Category hash history is preserved without resetting page scroll or moving focus away from filters. Rapid category changes cancel stale animations; reduced motion swaps content immediately. Added DOM identity assertions to the browser smoke.

## Home Atelier v0.5.96
Four-panel home retains the shared theme and stable navigation. The study panel prioritizes the current lesson and reader step; course navigation no longer duplicates progress. Practice prioritizes an unfinished session, then available targeted recovery, then exam simulation after course completion. Encyclopedia suggestions use authored lesson references with live local filtering. No account data or course content leaves the browser.

## Minimal Atelier v0.5.98
The home keeps four surfaces but reduces their content to course/lesson/progress, one navigation action per secondary card, and encyclopedia search. Search suggestions are anchored, hidden until interaction, and dismiss on Escape or focus leaving the search area. Practice keeps the existing adaptive action priorities. No duplicate progress, fixed hero height, or always-visible suggestions.

## Primary button hover v0.5.101
Primary buttons keep a constant gradient over an opaque background color and animate only that color and border. Dark and high-contrast variants retain solid fills. Browser smoke regression samples both hover directions.

## Wiki — candidate 0.5.102

Stable concept-ID articles, ranked bilingual search, topic/type/module/source filters, alphabetical navigation, personal bookmarks/recent entries, structured Reader blocks, sources, explicit relations and derived backlinks. Legacy packages retain their IDs and lesson-specific term metadata; conflicts are not silently merged. Optional strictly validated concept.wiki metadata is preserved by package import/export. Wiki editing is local and exports a new course version; it is not cloud publishing or institutional review. The editor can create or edit an entry, and reuses Studio rich text, visual and diagram editors plus compact forms for core blocks. The shared Reader renderer displays them. Only the loaded course is indexed. Private material must remain outside the public repository. Existing progress stays in its own versioned storage key. New cloud access rules, global catalogue, editorial revision history and actual private-course QA are separate work.

## Course Calendar v0.5.104
Personal calendar per course, stored on this browser only. Month and agenda, event categories, linked lessons, weekly recurrence, editing/deletion, upcoming home agenda, indicative exam pace, ICS export (floating local times). Shared official course editions, enrollment, permissions and cloud sync are not implemented in this release; personal events are not official announcements. No default fake appointments.

Shared calendar candidate: Supabase organization-scoped editions, active learner enrollments, official events and admin roster. Staff can create editions and maintain events; admins enroll active learners only. Official records stay in memory and require a verified account; local calendar remains distinct. Official times use Europe/Rome civil time; calendar export currently uses floating local times. DEV migration applied and synthetic role-policy test passed. HTTP/browser and cross-device acceptance not yet performed.

Shared calendar refinements: official times are evaluated in Europe/Rome; ICS includes its timezone component. Home cloud refresh replaces only the calendar section, not the learning controls. Event editor occupies the main workspace and official event creation requires explicit edition selection. Personal archives use compare-and-swap writes.

Calendar acceptance: targeted calendar core and DOM-harness checks, mock SDK transport, and real rollback-only PostgreSQL RLS role checks passed. Browser smoke regression added; full Chromium suite and real signed-in HTTP/browser flow remain unverified. Shared times are Rome times. Classroom opens the existing authorized presenter for a single linked lesson. No new accounts or real enrollments created.

Final DEV RLS regression includes revoked enrollment access, cross-organization enrollment denial and per-element lesson ID validation. Rollback-only synthetic test completed successfully.

## Course programme 0.5.108
The calendar now displays only authorized CRI course editions and their official sessions. No personal calendar, category filter, export, or study pacing controls in the student UI. Legacy local calendar data is not deleted or imported. Staff scheduling is separate; theory, practice and exams include delivery mode, physical venue or optional HTTPS meeting link, required equipment and instructions. Existing legacy records with unspecified format remain readable. The current course package determines which edition records are fetched. The offline build has no shared calendar access.

## Shared encyclopedia — 0.5.111

The organization-wide cloud Wiki uses `cri_wiki_entries`, immutable `cri_wiki_revisions`, course-version/concept bindings and per-account bookmarks. Each revision owns its bilingual content, Reader blocks, aliases, topics, relations and source snapshots in validated JSONB; this preserves an atomic historical version and avoids editing a published source indirectly. Staff use Teaching Studio → Shared encyclopedia → organization → Manage, while students can browse only published entries in organizations where they hold an active membership. Teachers create/edit/submit drafts; reviewers approve or return them; administrators publish or return approved revisions. Admins may also act as editor/reviewer. The direct SQL trigger protects workflow transitions and published revisions. The cloud catalogue is loaded once per selected organization, with local search and no persistent private content cache. A local course remains unchanged; matching course-reference rows attach lesson/module/quiz links. Offline library and JSON export still work. Import is incremental and never replaces an existing editorial revision; cross-course identity collisions must be resolved explicitly. Imported OPEM content stays in the hosted database as drafts; no private course content is committed. The initial import was completed after all 40 OPEM units were stored. Historical course snapshots are preserved; automatic version-pin management and cross-course identity reconciliation are follow-up capabilities.

### Application UI design system

See [Application UI contracts](docs/APPLICATION-UI.md). Run `npm run ui:sync` to regenerate management field boundaries after editing the single scope definition; `npm run check` detects drift. `npm run build`, then `npm run smoke:ui` exercise the standalone `design-system.html` technical gallery using actual production modules and styles. It is not linked from learner navigation and contains synthetic examples only. `npm run ui:inventory` records component usage and raw CSS values for audit, not a blanket lint prohibition.

## Lesson experience 0.7.4

Reader and Studio share the first didactic polish pass: native horizontal stepper, readable tables, adaptive sequences, static warnings, neutral comparisons, more directly labelled charts and response-specific formative practice feedback. See [Application UI contracts](docs/APPLICATION-UI.md). No course schema or database changes.

## Unified programme 0.7.5

Teachers view and edit their programme in a single course page using the header switch. Turning editing off saves the draft, without publishing. See [Application UI contracts](docs/APPLICATION-UI.md).
