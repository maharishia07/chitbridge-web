/* settings-page-globals.js — THE SETTINGS PAGE'S HOST GLOBALS (moved out of settings.html's inline script, 20 Dec 2026)
 * ID        SET001
 * OWNER     cb-settings
 * RISK      settings
 * OWNS      THE SETTINGS PAGE'S HOST GLOBALS: what the app's own files expect to find — CFG (the api base) · SESSION · EP (the endpoint rows) · UI · go (the 401 hook core.js api() calls)
 * CALLED BY settings.html (<script src>, before core.js: the cap files read EP and CFG when they load)
 * FLOW      load → CFG/SESSION/EP/UI declared → a 401 inside api() → go() → CBFrame.ended
 * CARD      28-platform-and-operations/settings
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: the top-level let/const are the page's shared lexical globals, exactly as when they sat inline.
 */
'use strict';
/* ── the host globals the workshop's own files expect (app.html declares these with let/const; so does this page — as accounts.html does) ── */
const CFG = {
  API_BASE: (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || window.CB_API
}; /* HX1: the deploy's api address from /config.js, never a host in the page */
let SESSION = { token: null, role: null, name: null, entity: null, bridgeId: null };
const EP = {}; /* CB_SHOP_EP from accounts-shell.js; cap-shop.js adds the vault's PUT */
let UI = { vp: 'lap', lw: 340 }; /* the vault's model lives on UI (UI._vault · UI._vaultEnc · UI._vaultOnly), as in the workshop */
const _CARD = 'border:1px solid var(--line);border-radius:12px;padding:13px;margin-bottom:9px'; /* the workshop's card frame (app.html) */
/** the trimmed text of the input named by id, or '' when the page has no such input */
function trimmedValue(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}
window.val = trimmedValue; /* the name the cap files and register-form.js call */
/** the 401 hook core.js api() calls: the session ended, so the one sign-in window shows */
function sessionEnded() {
  if (window.CBFrame) CBFrame.ended();
} window.go = sessionEnded; /* api()'s 401 → drop the session, the one sign-in window shows (page-frame.js) */
