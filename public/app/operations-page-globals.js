/* operations-page-globals.js — THE OPERATIONS PAGE'S HOST GLOBALS: what the app's own files expect to find.
 * ID        OPS001
 * OWNER     cb-operations
 * RISK      plain
 * OWNS      CFG (the api base) · SESSION · EP (the endpoint rows) · go (the 401 hook core.js api() calls)
 * CALLED BY operations.html (<script src>, after helpers.js and before the cap files, which read EP and CFG)
 * FLOW      load → CFG/SESSION/EP declared → a 401 inside api() → go() → CBFrame.ended()
 * CARD      28-platform-and-operations/operations
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ── the host globals core.js and the modules expect (as tasks.html / settings.html declare them) ── */
const CFG = { API_BASE: window.CB_API };
let SESSION = { token: null, role: null, name: null, entity: null, bridgeId: null };
const EP = {};
/** the session ended: the page's one sign-in window shows (page-frame.js) */
function signedOutHere() {
  if (window.CBFrame) CBFrame.ended();
}
window.go = signedOutHere; /* api()'s 401 → core.js calls the page's `go` hook by that name */
