// One authoritative boundary for quiet management controls; never applies to lesson content.
export const MANAGEMENT_SCOPE="body[data-management-ui=true],#app [data-management-ui=true]";
export const DIDACTIC_SURFACES=Object.freeze([
  ".reader-stage",
  ".inline-quiz",
  ".live-preview",
  ".live-hold-preview",
  ".live-mobile-preview",
  ".studio-slide-preview-frame",
  "[data-didactic-surface]",
  ".lesson-view:not(.wiki-index,.wiki-article,.wiki-editor) .lesson-document",
  ".lesson-print-preview .lesson-document",
  ".reader-visual:not(.studio-visual-editor)",
  ".gallery-specimen-preview",
  ".live-slide",
  ".live-slide-measure",
  ".live-preview-body",
  ".live-screen-body"
]);
export const GEOMETRY_EXCLUSIONS=Object.freeze(['.studio-step-title-input','.diagram-inline-text','.diagram-edge-input']);
