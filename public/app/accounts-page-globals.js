/* accounts-page-globals.js — THE ACCOUNTS PAGE'S HOST GLOBALS: what the app's own files expect to find.
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      money
 * OWNS      CFG (the api base) · SESSION · EP (the endpoint rows) · UI · window.go (the 401 hook core.js api() calls)
 * CALLED BY accounts.html (<script src>, in the order globals · chrome · the inline rest, until the rest moves too)
 * FLOW      load → CFG/SESSION/EP/UI declared → a 401 inside api() → go('#/login') → showSignInAgain → signedOut (the page's own sign-in card)
 * CARD      16-finance/cb-accounts
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ── the host globals the app's own files expect (app.html declares these with let/const; so does this page) ── */
/* the API base, decided the way app.html decides it (CFG.API_BASE) and the index page decides it (apiBase) */
const CFG = {
  API_BASE: (function () {
    return window.CBApiBase ? window.CBApiBase.get() : window.CB_API; /* app/api-base.js: the one reader */
  })()
};
let SESSION = { token: null, role: null, name: null, entity: null, bridgeId: null };
const EP = {}; /* the Ledger's boot rows come from accounts-shell.js; cap-folders.js and cap-books.js add the rest */
let UI = { vp: 'lap', lw: 340 }; /* the two fields cap-books.js reads */
/** work in hand (the entry sheet open, or something typed and not saved): the sign-in comes ABOVE the page and the words stay; else the page's sign-in card */
function showSignInAgain() {
  const sheet = document.getElementById('entrysheet');
  if (MINE && ((sheet && sheet.open) || (typeof CBUnsaved !== 'undefined' && CBUnsaved.isDirty()))) return signInOver();
  signedOut(cbSessionEndedWords());
}
window.go = showSignInAgain; /* api()'s 401 → this page's own sign-in card (CBSignin), not the app's (R10): core.js, cap-admin.js and cap-country.js call the page's `go` hook by that name */
