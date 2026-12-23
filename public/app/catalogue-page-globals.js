/* catalogue-page-globals.js — THE CATALOGUE PAGE'S HOST GLOBALS: what the workshop's own files expect to find.
 * ID        CTG001
 * OWNER     cb-catalogue
 * RISK      plain
 * OWNS      CFG (the api base) · SESSION · EP (the endpoint rows) · UI · val (a field read) · window.go (the 401 hook core.js api() calls)
 * CALLED BY catalogue.html (<script src>, before the engines and the cap files, which read EP and CFG when they load)
 * FLOW      load → CFG/SESSION/EP/UI declared → a 401 inside api() → go() → CBFrame.ended()
 * CARD      storefront-and-catalogue/catalogue
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ── the host globals the workshop's own files expect (app.html declares these with let/const; so does this page — as settings.html does) ── */
const CFG = { API_BASE: (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || window.CB_API }; /* HX1: the deploy's api address from /config.js */
let SESSION = { token: null, role: null, name: null, entity: null, bridgeId: null };
const EP = {}; /* CB_SHOP_EP (accounts-shell.js) + CB_DEFS_EP (core.js) + CB_CATALOGUE_EP (cap-catalogue.js) */
let UI = {
  vp: 'lap',
  lw: 340,
  mdetail: false,
  prods: null
}; /* cap-categories.js reads UI.vp; the declared columns live on UI._catFields, as in the workshop */
/** the trimmed text of the field with this id, '' when it is not on screen */
function fieldText(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}
window.val = fieldText; /* the catalogue files read a field by the name `val` (as the workshop does) */
/** the session ended: the page's one sign-in window shows (page-frame.js) */
function signedOutHere() {
  if (window.CBFrame) CBFrame.ended();
}
window.go = signedOutHere; /* api()'s 401 → core.js calls the page's `go` hook by that name */
