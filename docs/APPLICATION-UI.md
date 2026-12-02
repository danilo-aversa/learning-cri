# Application UI — canonical contracts

## Purpose and boundaries

Keep the existing Learning CRI identity. This is a shared implementation, not a redesign, a new learner feature or a replacement for the didactic registry. `styles/tokens.css` is the canonical token source. `styles/app.css` remains the canonical cascade for base/compound controls; moving established rules across stylesheets without computed-style evidence is prohibited. Reader and Classroom maintain their own layout, didactic components and presentation themes. Only the neutral frame is shared with management sections.

## Sources of truth

- `src/ui-dom.js`: safe text nodes, native events and attributes, existing semantic icon decorator. No state/network.
- `src/application-ui.js`: button/link/command, containers, heading, toolbar, accordion, field variants, native choice, search, explicit notice, icon-only commands, tags, native progress, catalogue/teacher row and section. Use these constructors in new management views; do not copy their markup. Existing domain-specific class overrides remain compatible, but new variants must have a documented semantic purpose.
- `src/reader-frame.js`: existing Reader document/header/stage geometry, consumed by Reader and management section adapters without moving didactic rendering into the application UI.
- `src/category-stepper.js`, `src/course-type-picker.js`, `src/page-back.js`, `src/page-heading-band.js`, `src/loading-ui.js`: actual shared behavior, not reimplemented in the gallery.
- `src/management-scope.js` + `styles/text-entry.css.in`: authored scope and field rules. Run `npm run ui:sync` after changing either. The generated CSS and classic geometry selector remain checked in for direct GitHub Pages builds; `npm run check` rejects drift. No scope applies to Reader exercises, slides, visual previews or diagram inline editors.
- `src/reorder-grip.js`: common pointer lifecycle, movement threshold, capture/cancellation and drop cleanup for course modules/lessons and Studio comparison entries; domain targets/mutations and keyboard move commands remain with their views.
- `src/application-ui-registry.js`: explicit family, owner, CSS, variants and status. Shared means canonical constructor/behavior; style means common native/CSS treatment; specialized means not yet unified. Do not equate catalogue membership with migration completion.

## Component rules

Preserve current pill geometry, registered icons, left-side command icons except forward/continue, native disabled/keyboard semantics, and existing page-back behavior. Field variants are standard, wrapped, linked, builder, builder-plain and Homework; use the actual label and native control, retain error/disabled/focus and dynamic radius. Contextual search has one visual border; native select remains native, large reference catalogues use the shared searchable picker. Use explicit page/inline loading scope only while pending, never on an error. Empty states describe the next available action, not extra decorative cards. Keep hierarchy/permissions/async operations in their domain modules.

## Migration and QA

First pass migrates app shell/common constructors, I miei corsi, course builder, question bank, calendar, cloud Homework, wiki-cloud and account invitation controls. Static Account/Companion markup and specialized context menu/tooltip/dialog/tab behaviors remain inventoried, not rewritten. Existing application CSS cascade, didactic component CSS and Classroom themes are deliberately not changed wholesale. No new dependencies, backend tables or migrations.

`design-system.html` is an unlinked, synthetic-only technical gallery, with the production modules and styles. Language, theme, scale, contrast and motion are local ephemeral controls; no real user data, account, external requests or storage. Open locally after build (or directly by URL when published). `npm run smoke:ui` checks registry coverage, keyboard navigation, states, real CSS, isolation and mobile/large text; screenshots and `npm run ui:inventory` lexical census are stored under qa/design-system/. Inventory is advisory, not a false compliance score. Native unit tests enforce canonical ownership in migrated modules; avoid blanket raw-CSS or icon rules on didactic/specialized code.

Remaining work: review actual screenshots, extend the shared contracts to specialized families where patterns genuinely recur, progressively remove redundant rules only with before/after geometry and full regression QA. No institutional release or physical device acceptance implied by this gallery.

## Specialized interaction contracts (phase two)

- `src/application-overlays.js`: shared viewport clamping, command rows/groups, native anchored popover, keyboard navigation and native modal open/close policy. Studio command menus and icon picker use the anchored controller. Diagram Editor uses the same placement and command primitives, while its manual two-panel submenu and canvas interactions remain local. Studio step dialog and Companion connection dialog use the native modal controller; session revocation and destructive-action confirmation remain domain responsibilities. No global click handler or synthetic focus trap.
- `src/application-selection.js`: native section-switch controls and synchronized pressed/hidden state. Legacy teacher workspace uses it; role permissions, unsaved edits and busy guards remain local. Do not claim ARIA tablist semantics for these native section buttons.
- Gallery now covers command popover (keyboard, disabled, Escape/focus return), native modal (Escape and explicit action), and section selection (active and hidden panels). Existing Reader concept cards, Classroom hold-preview, native confirmations and specialized static Account/Companion layout are deliberately not replaced. Tooltip and standalone shell families remain inventoried as specialized; no claim of complete migration.

## Standalone and command-hint contracts (phase three)

- `src/application-shell.js` owns the portal header structure and native command names/hints. The browser title is supplementary; no essential instruction depends on hover, and the accessible name remains explicit. Account and Companion update localized names through the same helper as the portal and Classroom tools. Interactive concept cards and long-press slide previews are not ordinary tooltips and retain their domain controllers.
- Account remains static at load time. `scripts/sync-account-header.mjs` generates its common shell around its own navigation and checks drift in `npm run check`; use `npm run ui:sync` to regenerate. The existing hrefs, labels, auth forms and script order remain local and intact. Companion uses shared command naming and native modal behavior, but its touch-specific shell and gestures intentionally remain local.
- All 19 inventoried families now have gallery specimens; standalone is a style/native contract, not a claim that the two standalone pages are one shared layout. The registry explicitly records specialized exceptions. Visual manual and physical-device verification remain separate release activities.

## Large-text reflow

At narrow viewports with the application's enlarged text preference, page titles with command slots span the full row beneath the commands. Do not retain symmetric side gutters that force ordinary words to fragment. The responsive gallery asserts title width and word integrity in addition to document overflow at 320 CSS px / 200% text. Normal-density headers and didactic step layouts are unchanged. Synthetic fields show localized example values or placeholders while retaining the quiet border contract.

## Active view adoption (phase four)

Studio field wrappers and native selects, Wiki native filters/search/commands, and shared practice status messages consume the shared constructors. The choice constructor accepts native attributes/events; domain values and mutation policy remain in the caller. Contextual search retains its existing class variant without duplicating markup. No exercise renderer, grading, diagram gesture, Reader content, or retired offline Homework route is migrated. The inventory includes retained domain exceptions separately from the family backlog to avoid implying every occurrence is unified.

## Settings and Wiki editing (phase five)

The settings rows, their native checkbox tracks and Wiki filters share the `settingRow` / `settingToggle` constructors with existing CSS and accessible labels. The Wiki editor uses the same standard wrapped field, native choice and command constructors as the other management views; content editors, domain confirmation, persistence and source/tag selection policy remain local. The gallery exercises settings choice and checkbox events with no actual preference persistence. Preserve the existing didactic boundary; do not migrate quiz response controls or retired sandbox routes for the sake of coverage.

## Management CSS source consolidation (phase six)

Repeated selector fragments are expanded verbatim by `scripts/sync-management-ui.mjs`. The checked-in `styles/text-entry.css` is byte-identical to the accepted v0.6.6 stylesheet; no cascade, specificity or geometry changes are intended. Native select affordances, borderless text fields, neutral hover/focus fills, strong keyboard focus, invalid states, touch and didactic exclusions are preserved. `npm run check` rejects unexpanded fragments and generated drift. Do not remove legacy declarations in a separate pass without computed-style and visual evidence.

## Command ownership and course action placement

Use `createApplicationUI().command` for standard management actions. Secondary actions (Preview, Edit, Publish) share the same control and visual rules; the header presentation uses `headerCommand`, which delegates to the same constructor and adds a shared contrast/expandable affordance, not a route-specific style. Primary actions use the same command with the primary variant; native submit actions use `submitCommand`. Use `endActions` for right-aligned action groups (logical inline-end, responsive wrapping), not per-button positioning. Course edit actions and save feedback belong after the programme content. Programme preview and edition creation share the same end-aligned group. Do not define new route-specific primary/secondary button geometry. Retain specialist didactic/gesture controls and standalone native forms where their semantics differ.

The repository-wide inventory includes direct button markup, local factories and CSS button rules with source line numbers. Treat these as review candidates, not an automatic count of defects; native choices, gestures, content editors, static entry points and contextual layout rules are not equivalent to duplicated ordinary commands.

The extended audit covers every top-level source/style/HTML entry (123 files in the 0.6.11 candidate). Direct ordinary command construction in Studio rich/visual controls, diagram toolbar, Wiki pagination/practice, and Classroom dialog icon tools was migrated to the shared factory. Keep specialized content controls (formula keys, selection chips, drag/resize handles, diagram ports, quiz steps, slide controls and static standalone entry markup) on their own semantic contracts; do not make those ordinary CTA buttons. The module-add command uses the shared non-expanding header contrast variant. The inventory is a review list, not a claim that every specialist layout has identical geometry.

## Stable global page chrome

Use one canonical page heading throughout loading, content refreshes and sub-section navigation. A managed course updates the existing heading label and return action rather than hiding it and inserting a new nested heading. The shared header-band controller anchors eligible heading geometry to the topbar and a symmetric viewport frame, independent of local wrapper padding; only its decorative gradient silhouette morphs. The return-command enhancement runs before paint. Multi-line titles and enlarged text retain a readable layout. The authenticated regression samples actual animation frames from the personal catalogue to the managed programme.

Page titles use a fixed-height shared row and remain on a single line. The header controller measures the actual inline title at the available width, chooses the largest fitting font down to 1.25rem (relative to user text scaling), and applies native ellipsis below that threshold. The original heading text is never rewritten or abbreviated, and truncated titles expose their full text through the native title hint. Preview notices and mode controls follow the page heading, not precede it. Regression tests exercise short, fitting medium and truncated long titles across desktop and phone widths, ensuring the back slot and header height do not move.

Header commands have one constructor and one pill geometry: the permanent text version delegates to the expandable version with data-expand-command=false. Shared size, type, icon spacing, tail spacing and state styles apply to both. The fixed slot only changes width and label visibility; it must not introduce a separate visual style. Main toolbar order is Account, Teacher workspace (when authorized), Settings. Programme classification precedes the title in the same grid row. Shared module highlights meet the lower section with square bottom corners.

Empty text fields in management UI always have a visible placeholder. Explicit authored hints take precedence, followed by accessible labels or native label text, with a localized generic hint as fallback. The delegated enhancement handles dynamic forms and label changes and never writes a field value. Native control types and embedded didactic surfaces remain excluded. Placeholder text uses the shared muted text token at full opacity.

## Lesson canvas and contextual editing

The Reader is the visual authority for didactic content. Present concise authored information in its simplest readable form; diagrams, charts, interactive exercises and progressive disclosure communicate structure, not decoration. Preserve authored line breaks, legible typography and equivalent information across screen, Classroom and print.

For the Editor, distinguish the lesson scene from authoring chrome. Rich text, comparison, simple lists and tables remain directly editable. Add row/column/item and list style belong to the block command menu; Classroom visibility also belongs to this menu. Fine-pointer item controls are overlays and must not affect content dimensions; keyboard focus reveals them. Coarse-pointer devices reveal contextual item overlays on focus, with larger touch targets. Structured visual blocks (except the dedicated diagram editor) use the actual Reader renderer in the current authoring language, with configuration in an accessible native dialog outside the scene. The preview is read-only with respect to the draft; interactive trials must not write learner progress. Missing or invalid content has an explicit configure affordance; partial translation does not silently substitute another language. Closing configuration preserves the draft but is not a publication receipt.

Acceptance: identical structured component DOM and geometry at a common viewport, contextual controls that do not resize the scene, bilingual edit/preview round-trip, keyboard dismissal, and validation of source references. Image hotspot and assessment configuration use contextual dialogs, while diagram authoring remains a dedicated direct-manipulation workspace.

### Reader session integrity

Reader resume normalizes the persisted snapshot against the actual lesson and questions. Preserve the contiguous completed prefix, valid canonical answer indices, recovery status and valid question/option permutations. Reject impossible future progress and answer indices, recover the first unanswered final question, and never reinterpret a final positional answer using a corrupt question permutation. Legacy snapshots without an explicit permutation retain authored order. This is local state repair, not a change to server grading, course completion history or the database schema.

The modular `qa:lesson-canvas` browser suite imports a complete synthetic lesson through the actual Editor UI, compares all structured renderer variants at desktop and mobile widths, verifies equivalent visible matching answers and isolated formula trials, and records side-by-side screenshots for visual review. It does not publish or write production data.

Image upload, caption/source/alt and hotspot configuration now use the same separate dialog as structured visuals; completed images use the actual Reader figure. Checkpoint and final scenes reuse the real Reader question fieldset, with selection and Classroom visibility in a separate configuration dialog. Final selection is bounded at 10 questions. The dedicated diagram workspace remains direct-manipulation. On narrow/touch viewports, block controls and focused item controls are overlays, not additional content rows. Trial selections do not submit or grade a lesson.

Visual review of the real 1280/390 screenshots found narrow mobile hierarchy nodes, gallery whitespace, excessively precise pie labels and irregular line-chart ticks. The shared renderer now uses responsive full-width nested hierarchy nodes, compact figure source controls, more readable plot ticks and localized one-decimal percentages. Formula variables use available width rather than a fixed single column. Diagram controls/status overlay the scene; checkpoint recovery is inspectable via its menu; question configuration preserves focused selection on redraw. The matrix also checks the two image types and an actual final-question scene.

Release identification: 0.7.0 is the first release of the lesson-canvas redesign, with no database or course content schema migration. The dedicated diagram editor retains its authoring surface and controls; it is not claimed to be pixel-identical to the Reader because editing handles and grid affordances remain intentional.

Final question configuration uses one searchable row per question. Classroom visibility is a separate switch on the selected row, rather than a duplicate list. Preserve the search, both dialog and inner question-list scroll positions, and exact row/control focus through selection and Classroom visibility updates. Search ignores diacritics and surrounding whitespace and displays a localized empty state without changing the selected questions. Coarse-pointer rows and Classroom toggles have a minimum touch target; the question bank remains compact and scrollable. The timeline icon selector is a fixed-position native top-layer popover, bounded to the viewport with keyboard dismissal and filtering.

Directly editable list, sequence and table cells use an aria-hidden, normal-flow text mirror to determine the same intrinsic line and column geometry as the Reader. The textarea is an absolute editing layer inside the existing didactic-surface exclusion, so management styles cannot introduce borders or change the text geometry; no fixed JS-calculated height, no resize observer per field, and no content clipping on responsive reflow. Empty drafts retain visible placeholders. Sequence labels preserve authored line breaks in the Reader and print; ordinary heading line height and tracking match the Editor. The browser matrix now also covers ordinary list, table, sequence and recap items and a live viewport resize at 1280, 390 and 320 CSS pixels.


### Expandable ordinary commands (0.7.1)

The secondary command is the sole source of appearance. Header commands use the same class and constructor as the footer command; only data-expand-command enables a fixed compact slot. The regular button's target, color, surface, font, border, padding and gap are inherited, not duplicated. Actual Programme Edit/Preview are compared at rest and on hover in authenticated Chromium; the gallery also compares identical labels. Real page-back controls retain their existing specialized topbar geometry and are not used to implement expandable ordinary commands.

### Fixed management section headers (0.7.3)

Standard management Reader frames with a single title have one fixed height per viewport and text scale. The height includes the normal command target and standard vertical padding, regardless of whether a command is present. The same measured title fitter used for page chrome selects the largest fitting font down to 1.25rem, with native ellipsis and full text retained. Meaningful subtitles and didactic score/metric headers remain composite. Programme and Questions share this geometry; the latter restores the previously tested single Manage command and lightweight question rows, now reconciled onto 0.7.2 without reverting lesson-canvas changes.

### Reader didactic polish (0.7.4 candidate)

The lesson stepper remains a native horizontal scroll region with a single row. It preserves manual scrolling across ordinary rerenders and reveals the newly selected step. No wheel interception, alternate step menu or wrapping. Step names are available in accessible button labels. Table columns have a minimum readable width rather than allowing short headers to split into individual letters; wider tables scroll within their region. Sequence arrangement considers the authored label lengths and uses ordinary body weight for text. Warning icons remain static. Comparison uses a neutral relation separator rather than implying inequality. Charts normalize fractional bars to the actual maximum, label sparse line charts directly, retain numbered keys for dense labels and give larger sectors numbered keys when the palette repeats. Inline exercises mark individual responses after submission without disclosing solutions or writing learner progress; reset or a new answer clears feedback. Completion renders within the sentence. No change to content schema or assessment scoring. See the lesson-canvas browser test for the native long-stepper, table, chart and feedback regressions.

### Unified teacher Programme (0.7.5)

Programme has one canonical route, `teacher/course/<courseUid>`, and one stable course heading, category stepper and Programme header. The native Modifica switch mounts the existing programme editor in the same content region; read mode never creates a draft. Turning editing off saves pending draft fields and classification (where authorized), then returns to the updated read-only programme without publishing or leaving the page. A failed save keeps the switch on and retains typed values; module disclosures are preserved across the switch. Preview and edition creation remain read-only actions, and publication retains its explicit confirmation. Lesson Studio returns to the originating Programme with edit mode enabled. Legacy `teacher/editor` bookmarks redirect to the selected programme or course list. Server permissions, draft CAS revisions and publication semantics are unchanged.

### Course-owned questions (0.7.6)

The Questions tab owns the entire authoring flow: clickable questions, New question, Import question. Course content is saved with the existing draft revision guard. Published lesson pins remain unchanged until publication. The common bank is a private server-side derived index; valid saved course questions become available automatically. Imports create a new editable local question, with an immutable source revision receipt; no standalone bank UI or teacher sharing workflow. Search prioritizes the same CRI classification, hides exact/strongly similar/equivalence-linked questions already in the destination course, with an override. The current course package supports single-answer questions; the separate legacy typed practice data remains readable by the assessment engine but cannot be copied into an incompatible course package.

Course classification changes re-index under the new category without invalidating historical revision pins. The same conservative similarity rule (normalized prompts, high textual similarity with matching numbers/negation, existing equivalence links) suppresses near duplicates in the import list and independent attempts. Lesson Studio's optional Import question control consumes the same catalog and copies rather than pinning a foreign question.

### Programme mode command (0.7.7)

The 0.7.5 checkbox is replaced by the canonical expandable circular command: Modifica (notebook-pen) becomes Salva (save) in the same button and fixed slot. While the pointer remains over the pill, the measured width is retained when the label shortens; the asynchronous save uses guarded aria-disabled rather than disabling the native button and collapsing its hover state. Leaving the pointer restores the standard compact geometry. Add module uses the same expandable command. Save-and-lock, permissions and failure recovery are unchanged.

### Programme and question management polish (0.7.8)

Module recaps are only visible while expanded. Pending lessons have a right-aligned error-coloured status. Programme overview keeps the classification, title and description visible and folds additional metadata into a native disclosure. Course question lists use the personal catalogue row style and their creation/import commands sit above the list. The question editor uses a fixed dialog header/footer, independently scrollable content, shared builder fields and an explicit selected correct answer. No question schema or server changes.

### Visual didactic refinement (0.7.9)

Diagram routing penalizes crossings and shared segments without changing authored ports or node coordinates; measured multiline arrow labels prefer collision-free positions and contribute to scene bounds. Dense hierarchy trees use the existing nested layout instead of forcing wide scrolling; compact hierarchies keep the conventional organisation chart. Hotspot coordinates remain unchanged, but a numbered, horizontally scrollable index makes even coincident markers individually accessible. Selected details appear immediately below the image rather than obscuring it. Formula controls show the authored range/step, mark invalid entries, distinguish undefined results from zero and offer a reset to the authored defaults. Small nonzero and very large results use scientific notation. These Reader renderers are also used in Studio previews. No schema or database changes. Complex diagram layout is still bounded and cannot guarantee a crossing-free embedding for arbitrary graphs.

The canvas regression now includes formatted text, headings, comparisons, examples, warnings and direct diagram scenes in addition to the prior matrix. Direct diagram parity is measured in logical node/edge geometry, not viewport height, because Studio and Reader intentionally expose different interaction tools. Comparison and callout editors use intrinsic text mirrors with zero-padding overlay controls.

### 0.7.11: compact course questions

Course questions use the same native module disclosure constructor as Programme. Each module displays its question count and opens to dense lesson-style rows; search expands matching groups. Search and disclosure state survive saves within the course view. The editor uses shared red section headers, adaptive-height textareas, a two-column desktop layout and a single-column mobile fallback. All question content and programme mapping remain available in the same modal.


### Didactic continuity (0.7.12)
Site-plan area index selects the same zone as the spatial grid and exposes every area even when its label is hidden in compact layouts. Print retains the authored column count and includes the legend. Concept cards expose the controlling dialog ID and do not steal focus on an outside pointer press. Source details re-clamp a visible card when expansion exceeds the viewport; print source citations include file and pages. Feedback displays the learner's response and correction only at the existing reveal boundary. Recovery availability uses the same eligible closed-question pool as generation; missing pools offer linked lesson review instead of a dead-end action. No changes to content schema, grading or cloud RPC contracts.


### Editor hardening (0.7.14)
Compatible step conversion preserves authored blocks, identifiers and projection visibility; a new final step is moved to the end and ordinary reordering cannot displace a valid final step. Shared field lengths match draft parser bounds. Editing callbacks check active document and save state; stale file reads cannot replace a newer selection. Cloud Studio reconciles uncertain writes only against an exact authoritative identity/revision/payload receipt, and retains edits on genuine conflicts. No schema or RPC change.

### 0.7.15: question tags and adaptive question editor

Course question editing uses a keyboard-accessible tag input, existing visible course and shared-bank topic suggestions, and free text tags saved as a bounded canonical array. Legacy question concept/source references remain intact; new questions can be tag-only. Shared topic links are revision-bound and included in practice facets. Source is not displayed in the question editor. The four editor headers use equal block sizes; all textareas grow with content within viewport-relative caps, and the answer list is independently scrollable when necessary.


### Reader hardening (0.7.16)
A complete sequential final answer set with a completed prerequisite prefix restores lesson completion even when its navigation receipt is absent; the learner's saved viewing position and question order are preserved. Reader commands validate active route, session and connected controls; invalid legacy answer indices are not treated as confirmed. Confirmed checkpoint feedback receives focus without resetting the viewport, and completed recovery exposes the initial answer in a collapsed disclosure. Step transitions return to the beginning of the new content. No course schema or RPC change.

Integration note: the concurrent 0.7.15 question-tag release is preserved; local course validation and final review also support tag-only questions.

### Question editor content-first layout (0.7.17)

Question, answers and explanation form one ordered content column; module and tags form a narrower classification column. All four headers have the same size, with a compact add-answer command. The tag pills and input share one surface; editable text remains adaptive without manual resize handles. Authenticated Chromium checks verify geometry, semantic order and field affordances. No change to the question schema or database.


### Assessment hardening (0.7.18)
Local timed assessments preserve confirmed answers at overall expiry and do not reopen timed-out items; invalid response shapes are not scored. Local topic filters and recovery use all authored tags, with normalized exact matches, retaining existing deduplication. Cloud receipts are checked against the requested attempt, recorded response and terminal status; uncertain acknowledgements reconcile by reading rather than repeating writes. Resuming active shared practice opens the first unanswered item and displays recorded-answer progress without revealing correctness. No schema or RPC change.

### Rendered visual audit

`npm run build && npm run qa:visual` opens offline route families in desktop, mobile and dark desktop views. Each checkpoint produces a screenshot and a JSON inventory of computed styles, geometry and review findings under `qa/visual-audit/`. Stateful authenticated screens are captured within existing real-auth smoke paths with disposable synthetic data. Reports are advisory: a route fallback, square command or overflow is a review finding, not a claim that the page is aesthetically wrong. Existing targeted functional and visual assertions remain hard gates. The screenshot corpus requires visual review; unvisited routes and additional state variants must not be reported as checked.

### Visual audit and empty personal library (0.7.19)

The Playwright route audit captures rendered pages, computed UI metrics, full-page evidence where useful, and authenticated flows using synthetic data. Reports are CI artifacts; findings are advisory except for explicitly asserted regression tests. Empty bookmarks and recent views now use the same search options as their result lists and are tested from fresh browser contexts.

The Studio file chooser is hidden until its explicit import command opens it; this avoids the management field width rules expanding a visually hidden input. Studio and its Reader Gallery alias are checked for horizontal overflow in all three audit configurations.
