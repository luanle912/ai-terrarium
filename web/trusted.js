// The page's one Trusted Types policy. The hub serves the page with `require-trusted-types-for 'script'` and
// `trusted-types default` (hub/csp.js), so every string written to an HTML or script sink (innerHTML, a script's
// src, eval...) passes through this policy first. The page writes no HTML of its own: React renders text as text, and
// anything that came from the hub (island names, notices, labels) is shown through React or textContent. So the
// policy lets through only the static HTML listed here and refuses everything else (null: the browser throws).
// Imported first by both entry modules (web/main.js, web/assets-main.js), before any other module runs.

// HTML the page itself may write: an empty string clears a node.
const STATIC_HTML = new Set(['']);

const rules = {
  createHTML: s => (STATIC_HTML.has(s) ? s : null),
  createScript: () => null,
  createScriptURL: () => null,
};

if (globalThis.trustedTypes && typeof globalThis.trustedTypes.createPolicy === 'function') {
  try {
    globalThis.trustedTypes.createPolicy('default', rules);
  } catch {
    // Already created (a second load of this module): the first policy stays.
  }
}

export const TrustedRules = rules;
