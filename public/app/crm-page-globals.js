/* crm-page-globals.js — THE CRM PAGE'S HOST GLOBALS: what the app's own files expect to find.
 * ID        CRM001
 * OWNER     cb-crm
 * RISK      personal-data
 * OWNS      CFG (the api base) · SESSION · EP (the endpoint rows) · UI · window.go (the 401 hook core.js api() calls)
 * CALLED BY crm.html (<script src>, after the vendored engines and before core.js: cap files read EP and CFG when they load)
 * FLOW      load → CFG/SESSION/EP/UI declared → a 401 inside api() → go('#/login') → signedOutHere → crm-page.js signedOut (the page's own sign-in card)
 * CARD      11-crm-and-marketing/cb-crm
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: the top-level let/const are the page's shared lexical globals, exactly as when they sat inline.
 */
'use strict';
/* ── the host globals the app's own files expect (app.html declares these with let/const; so does this page) ── */
const CFG = {
  API_BASE: (function () {
    return window.CBApiBase ? window.CBApiBase.get() : window.CB_API; /* app/api-base.js: the one reader */
  })()
};
let SESSION = { token: null, role: null, name: null, entity: null, bridgeId: null };
const EP = {}; /* the Ledger's boot rows come from accounts-shell.js, the CRM's from cap-crm.js */
let UI = { vp: 'lap', lw: 340, custs: [], sups: [] }; /* custs/sups: the rows cap-books.js's party editor reads (cap-crm.js fills them from the CRM list) */
function signedOutHere() {
  signedOut('Your session ended. Please sign in again.');
} window.go = signedOutHere; /* core.js api() calls the page's go('#/login') hook by that name on a 401; api()'s 401 → this page's own sign-in card (CBSignin), not the app's (R10) */
