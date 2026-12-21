/* tasks-page-globals.js — THE TASKS PAGE'S HOST GLOBALS: what core.js and the cap files expect to find.
 * ID        TKG001
 * OWNER     cb-orders
 * RISK      plain
 * OWNS      CFG (the api base) · SESSION · EP (the endpoint registry) · go (the 401 hook core.js api() calls)
 * CALLED BY tasks.html (<script src>, after one-person.js and before core.js)
 * FLOW      load → CFG/SESSION/EP declared → a 401 inside api() → go() → CB_TASKS_ENDED (tasks-page.js)
 * CARD      01-rail-core-the-chit/tasks-page
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ── the host globals core.js expects (as crm.html declares them): the API base, the session api() signs with, the endpoint registry, the 401 door ── */
const CFG = { API_BASE: window.CB_API };
let SESSION = { token: null, role: null, name: null, entity: null, bridgeId: null };
const EP = {};
/** api()'s 401 → core.js calls the page's go hook; the page says the session ended through CB_TASKS_ENDED (tasks-page.js) */
function sessionEnded() {
  if (typeof CB_TASKS_ENDED === 'function') CB_TASKS_ENDED();
}
window.go = sessionEnded;
