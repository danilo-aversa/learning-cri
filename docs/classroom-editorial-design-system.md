# Classroom editorial element system (2.2)

Scope: projection only. The authoring registry has 24 insertable types. Historical flowchart/classification and legacy text/concept/question are explicitly supported. No Reader widget is used as a generic projection renderer. All source content, order, relationships, values, units and visibility metadata are retained. The renderer does not summarize or generate teaching content.

| Authoring element | Projection representation |
|---|---|
| rich | Open typesetting; bold/italic and authored references retained |
| heading | Dominant heading and semantic boundary |
| list | Numbered or bullet editorial rows; two columns for short unordered lists |
| table | Red header, subtle pink alternating rows, repeated headings on pagination |
| reference | Open source line, title, quotation and source |
| checklist | Empty outlined checkboxes and aligned operational rows |
| key-points | Strong type, red markers, open rhythm |
| comparison | Balanced red/pink split for two; modular typographic columns otherwise |
| example | Open text and editorial accent with icon |
| warning | Amber semantic band and icon |
| recap | Emphasized concept list |
| flashcards | Dark exercise, term dominant, answer on reveal |
| sequence | Large step numerals and directional progression; vertical for long sequences |
| timeline | Actual connected axis, date labels; horizontal for short sets, vertical for dense sets |
| hierarchy | Connected tree with root emphasis, parent-child relationships retained |
| diagram | Authored coordinates, node shape/color and edges; vector projection using shared geometry |
| site-plan | Original grid and spans, numbered zone map and coordinated legend |
| image | Contain, never crop; original caption and source |
| image with hotspots | Original image-relative positions, numbered markers and side index; split index if needed |
| gallery | One or several images as space and payload allow; no cropping |
| bar-chart | Horizontal bars with exact proportional lengths and direct labels |
| bar-chart / line | Zero-based numeric axis, category indices and exact data legend |
| bar-chart / pie | Proportional sectors, coordinated color/number and value legend |
| formula | Mathematical expression, authored default variables, computed result and units |
| matching | Dark two-column exercise; stable permutation, matched numbering on reveal |
| ordering | Dark numbered list; stable permutation before reveal |
| completion | Dark typographic blanks and options; answer and feedback on reveal |
| flowchart (legacy) | Connected directional SVG for compact acyclic graphs; explicit node/edge map for dense/cyclic cases |
| classification (legacy) | Unassigned mixed terms and categories; grouped answers only on reveal |
| text/concept (legacy) | Open text, definition and attribution |
| question / checkpoint / final | Dark MCQ with lettered options; answer revealed on command |

## Visual tokens
1280×720. White / graphite / institutional red #B51D35 / deep red #79152A / soft red #FCE8EC. Content font 30 px, titles 46 px, cover 70 px; secondary annotations generally 19–26 px. Semantic amber and green; distinct data colors only when meaningful. No generic gray cards. Borders only as editorial rules or structural nodes. Exercise background graphite. All CSS scoped to projection, independent of Reader controls.

## Safety and layout
Fit measured on actual projected markup. Timeline and sequence try vertical variant before subdivision. Tables/lists/sequence/comparison/spot legends paginate at item boundaries, with offsets. Galleries group only small images and keep a conservative preview payload budget. Do not divide charts or graph topology. Very dense indivisible components can still require reduction; diagnose rather than silently omit information. No inferred chronological spacing or added graph edges. Diagram routing fallback is an explicit connection list, not invented links. Formula markup including superscripts survives sanitization. No change to database, authored content, or public UI outside projection.

## QA
Registry coverage test and browser smoke render all available Gallery samples, extra registered/legacy types, both languages, reveal states, sanitized projection frames, and screenshots. This is a component acceptance test, not physical projector validation.
