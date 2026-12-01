# Presentation theme architecture

The Classroom planner and element renderer are the single source of truth. A theme is a validated identifier (not arbitrary CSS, HTML, external URL or user code), applied via data-presentation-theme on the generated slide. Geometry, fonts, line heights, pagination, content, source order, reveal and visibility remain identical. Semantic colors for warnings, answers, and authored diagram categories remain distinguishable. CSS paint may change backgrounds, accents, contrast, fills, and rules without changing occupied space.

Initial themes:
- Editorial (existing): white and strong CRI red; light exercises.
- Essential: white, restrained accents, fine lines, and light exercises.
- Night: graphite canvas throughout and bright accents.

Classroom setup loads the actual teacher's saved device-local theme. Classroom starts directly with the remembered style when there is one eligible committee. The teacher changes style from Tools → Slide style during the session. The slide index, reveal state, and geometry remain invariant. Teacher caches include theme; an opaque server preview version invalidates the smartphone preview only when the stored frames change. The projector and smartphone use the same inert sanitized slide markup, with the same versioned theme stylesheet. In Studio and local presentation preview, style can be chosen independently, without changing the source lesson.

New themes: register a unique stable ID and localized name/description in src/presentation-themes.js; implement scoped paint rules in styles/presentation-themes.css; add the palette swatch; extend browser acceptance to all supported elements, both languages, reveal states, and plan invariance. Do not fork the renderer/planner or change geometry. Unknown IDs fall back to Editorial. Local browser storage is scoped by authenticated user (no cross-device sync). No theme value is written to course data or Supabase.

## Graphic hygiene
Theme palette applies to the whole presentation, including quiz and exercise states. Shared timeline tracks use aligned grid rows and a common axis above dates; horizontal variants retain full words and measured fallback uses vertical layout or pagination. Header has a 15 px eyebrow gap, 22 px bottom padding, 26 px gap before content. Short prose uses a bounded measure and vertical balance. Browser regressions reconstruct the reported four-event timeline, quiz and sparse prose, validate geometry and computed colors inside the actual sandboxed preview, and capture screenshots. Source wording is not rewritten.

## Dense content and continuation rules
Both hidden and revealed exercises are measured before pagination. Text uses sentence/paragraph boundaries where possible; source formatting remains intact. Dense charts paginate labels without altering their original quantitative scale, colors or numbering; line and pie charts retain the entire chart on each continuation. Dense site plans keep the original map and highlight the legend entries on the current page. Dense graphs use a readable overview where possible, followed by readable node/connection pages. If the overview fails the fit gate, it is omitted and an explicit diagnostic records the graph-detail fallback. No graph edges are discarded. Overviews are navigation aids; extremely dense graph topology is not guaranteed to fit a single slide. Truly indivisible oversized content remains diagnostic.
