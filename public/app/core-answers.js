/* app/core-answers.js — small readers of an api answer, split out of core.js (file-size ratchet, batch 1128), code moved verbatim; apiEveryPage (PG finish) was written here.
 * OWNS      the error card's fix handlers (cb-fix: ask-owner · open-blocker · fix-field · refresh · retry · retry-after · signin; ERROR ROUND) and three steps of core.js's answer handling: apiEveryPage (a list read page by page) · noteShopZone (the shop's zone from /me) · keepIncluded (the answer's `included` rides on the entity) · errorFacts (what a failed call's error carries)
 * CALLED BY core.js (unwrap and apiOnce call them when an answer lands, so load order is free); loaded by every page that loads core.js, after it
 * FLOW      api(key) → fetch → unwrap → noteShopZone / keepIncluded → the caller; a refused answer → errorFacts → the error the one card and toast read
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/api-client
 * ID        LIB004
 * OWNER     cb-ux-locale
 * RISK      plain
 */
'use strict';
/** the shop's own time zone from the /me answer, handed to the one owner of window.CB_SHOP_TZ (shopZoneSet) */
function noteShopZone(j, key) {
  if (key === 'me' && j.entity.timezone && typeof shopZoneSet === 'function') shopZoneSet(j.entity.timezone);
}
/** the answer's `included` rides on the flattened entity (a frozen entity just keeps going without it) */
function keepIncluded(j) {
  if (j.included && j.entity && typeof j.entity === 'object') {
    try {
      j.entity.included = j.included;
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('api: the answer is frozen, its included list is not kept on the entity', failure);
    }
  }
}
/** the facts a failed call's error carries: the status, the answer's own body (e.data), how long to wait after a 429 (M-F-07: the body's own, else the Retry-After header), then the register code, hint and request id (B7) */
function errorFacts(er, res, j, requestId) {
  er.status = res.status;
  er.data = j;
  er.retryAfter = Math.ceil(Number(j && j.params && j.params.retry_after_seconds) || Number(res.headers && res.headers.get && res.headers.get('Retry-After')) || 0);
  refusalFacts(er, j, requestId);
  er.fix = (j && j.fix) || null; /* ERROR ROUND: the register's {action | link | none, label}, drawn by scrErr (helpers.js); absent when the api sends none */
}
/** apiEveryPage(key, rowsKey, opts): a list the screen needs WHOLE (a picker, a party list) read page by page, ?page=&limit= until the server's total (CBList.every, the one follower);
 *  answers the first page's envelope (count, groups_migrated, …) with every row under rowsKey. The server answers ONE default page when nothing is asked, so a whole-list reader must come through here. */
var API_EVERY_PAGE = 200; /* the server's own page max (lib/bounds LIMIT_MAX) */
function apiEveryPage(key, rowsKey, opts) {
  var base = opts || {};
  var head = null;
  return CBList.every(function (page) {
    return api(key, Object.assign({}, base, { query: Object.assign({}, base.query, { page: page, limit: API_EVERY_PAGE }) })).then(function (answer) {
      if (!head) head = answer || {};
      return answer;
    });
  }, rowsKey).then(function (rows) {
    if (!Array.isArray(head)) {
      var out = Object.assign({}, head);
      out[rowsKey] = rows;
      return out;
    }
    /* unwrap() hands a list under chits, messages, connections, suppliers, items or results back AS the array, its other keys (count, actor_health, total) riding on it unseen: keep that shape */
    Object.getOwnPropertyNames(head).forEach(function (name) {
      if (name !== 'length' && !/^\d+$/.test(name)) Object.defineProperty(rows, name, { value: head[name], enumerable: false, configurable: true, writable: true });
    });
    return rows;
  });
}
/** errWhy(e) → the card's sentence in the shop's language: the tx key err.<CODE>.why when the pack has it (RTL wrapped for Arabic), else the api's own English sentence: never blank (ERROR ROUND language) */
function errWhy(e) {
  var english = (e && e.message) || '';
  return e && e.code ? bidiWrap(tx(english, { key: 'err.' + e.code + '.why' })) : english;
}
/** errLabel(e, fix) → the fix button's label in the shop's language: tx key err.<CODE>.fix, else the register's English label */
function errLabel(e, fix) {
  return e && e.code ? tx(fix.label, { key: 'err.' + e.code + '.fix' }) : fix.label;
}
/** errFix(e) → the card's ONE fix (register row CMP068-B01), its label in the shop's language (errLabel): a button (the page hears the 'cb-fix' event with {action, code}) or a same-site link; a fix with neither (the register's `none`) is the label as ONE plain line (err-fix-text), never beside a button; '' when no fix, no label, or an unsafe link */
function errFix(e) {
  var fix = (e && e.fix) || {}, word = function (v) { return String(v || '').replace(/[^\w.:-]/g, ''); };
  if (!fix.label) return '';
  if (fix.action) return !/^(ask-owner|open-blocker|fix-field|refresh|retry|retry-after|signin)$/.test(fix.action) ? '' : '<button class="btn" data-cbsid="CMP068-B01" data-testid="err-fix" data-cb-fix="' + word(fix.action) + '" data-cb-code="' + word(e.code) + '" data-cb-wait="' + (Number(e.retryAfter) || 0) + '" onclick="this.dispatchEvent(new CustomEvent(&quot;cb-fix&quot;,{bubbles:true,detail:{action:this.dataset.cbFix,code:this.dataset.cbCode}}))" style="margin-top:4px">' + esc(errLabel(e, fix)) + '</button>';
  if (!fix.link) return '<div class="sub" data-testid="err-fix-text">' + esc(errLabel(e, fix)) + '</div>';
  return /^[/#]/.test(fix.link || '') ? '<a class="btn" data-cbsid="CMP068-B01" data-testid="err-fix" href="' + esc(fix.link) + '" style="margin-top:4px">' + esc(errLabel(e, fix)) + '</a>' : '';
}
/* ── the error card's ONE fix button (helpers.js errFix, CMP068-B01): it bubbles 'cb-fix' {action, code}; the seven register ids each do one move. Decides nothing: label, id and code are the register's.
   A page that owns a blocker (an entry, a reversal, a payment) hears 'cb-open-blocker'; the owner's seat hears 'cb-ask-owner'. A page without core.js (network, employees) draws no handler: its card has no fix button until it loads this file. ── */
/** the card's own Try again, pressed; the page is read again when the card has none */
function fixAgain(card) {
  var retry = card && card.querySelector('[data-testid="err-retry"]');
  if (retry) retry.click();
  else window.location.reload();
}
/** the first field of the sheet or screen the card sits in takes the cursor */
function fixFocusField(card) {
  var host = (card && card.closest('dialog, [aria-modal], form, [data-cb-screen]')) || document;
  var field = host.querySelector('[aria-invalid="true"], input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
  if (field) field.focus();
}
/** the move of each fix action id; an id not listed does nothing (errFix never draws a button for it) */
var FIX_MOVES = {
  retry: fixAgain,
  refresh: fixAgain,
  'retry-after': function (card, button) {
    if (button) button.disabled = true;
    setTimeout(function () { if (button) button.disabled = false; fixAgain(card); }, Math.max(0, Number(button && button.getAttribute('data-cb-wait')) || 0) * 1000);
  },
  'fix-field': fixFocusField,
  signin: function () { window.location.reload(); }, /* a signed-out page draws its own sign-in window (shell.js) */
  'ask-owner': function (card, button, detail) { document.dispatchEvent(new CustomEvent('cb-ask-owner', { detail: detail })); },
  'open-blocker': function (card, button, detail) { document.dispatchEvent(new CustomEvent('cb-open-blocker', { detail: detail })); }
};
if (typeof document !== 'undefined') {
  document.addEventListener('cb-fix', function (event) {
    var detail = event.detail || {}, button = event.target && event.target.closest ? event.target.closest('[data-cb-fix]') : null;
    if (FIX_MOVES[detail.action]) FIX_MOVES[detail.action](button && button.closest('[data-cbsid="CMP068"]'), button, detail);
  });
}
/** IN-new-5: where an answer carries the server's left-out note — GET /api/tax/ledger at the top level, GET /api/tax/gstr inside _cb → the note, or null (an older api sends none) */
function taxLeftOutOf(reply) {
  var body = reply || {};
  return body.typed_not_in_return || (body._cb && body._cb.typed_not_in_return) || null;
}
/** IN-new-5: the warning a GST screen shows above its figures and downloads when some entries typed with tax are not in the return: the server's `words` exactly as sent, checked false or true alike; '' when there is no note. Nothing is counted here. */
function taxLeftOutHtml(left) {
  var words = left && typeof left === 'object' ? String(left.words || '').trim() : '';
  if (!words) return '';
  return '<div class="miswarn" role="status" data-testid="tax-left-out" data-checked="' + (left.checked === false ? 'no' : 'yes') + '" style="font-size:var(--fs-2,13px);border:1px solid var(--amber-b,var(--gold-line,#EFD39A));background:var(--amber-t,var(--gold-soft,#FDF3DC));color:var(--amber-i,var(--warn-2,#7A5205));border-radius:9px;padding:6px 9px;margin:9px 0">' + esc(words) + '</div>';
}
