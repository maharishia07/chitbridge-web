/* app/cap-shop-autosave.js — YOUR BUSINESS SAVES ITSELF: split out of cap-shop.js (25 Dec, UX-270); a changed field is sent after a pause, and leaving sends what waits.
 * ID        ACC002
 * OWNER     cb-settings
 * CARD      28-platform-and-operations/settings
 * RISK      plain
 * OWNS      the autosave queue (shopAutosave) · shopOnChange · the leave guard's four answers (shopHasPending · shopFlushPending · shopDiscard · shopUnsavedWords) · "✓ Saved" · one pass of saving
 * CALLED BY cap-shop.js (CBShop.mount wires shopOnChange; vaultCardHTML registers the guard), at run time; loaded by a script tag on settings.html and by app.html's lazy list for 'shop'
 * FLOW      a change → queued → 500 ms → one PATCH and one vault save → "✓ Saved"; refused, emptied or invalid stays "not saved" and leaving asks
 * Host globals: api · UI · val · tx · CBAction · CBShell · CBOffline, and cap-shop.js SHOP_FIELDS · shopCardState · isActorSeat · vaultSaveQuiet · vaultSaveFailed · _vaultPaint.
 */
'use strict';
/* ── WALK-REG 2026-10-16 R19: the fields save themselves (the pattern of Print setup, cap-print.js saveSoon): a changed field saves after a short pause,
   saves never overlap (one waits for the one in flight), and "✓ Saved" stands beside the field that was saved. The two Save buttons stay in the page,
   hidden, for the walks and the keyboard-less tests that press them. A person who may not write (an actor) has no Save and no autosave. ── */
var shopAutosave = { timer: null, saving: null, dirty: [], failed: [] };
/** the fields refused (or not valid) that still stand on the page */
function shopFailed() {
  return shopAutosave.failed.filter(function (el) { return el.isConnected !== false; });
}
/** the leave guard's question: something is not saved yet, is on its way, or could not be saved */
function shopHasPending() {
  return shopAutosave.dirty.length > 0 || !!shopAutosave.saving || !!shopCardState.typed || shopFailed().length > 0; /* typed: words in a box that has not lost focus yet (no change event, so nothing is queued) */
}
/** send what is queued, one save at a time; a value the box itself calls invalid is not sent, and it stays "not saved" with what the server refused */
function shopRun() {
  if (shopAutosave.saving) return shopAutosave.saving.then(shopRun);
  var moved = shopAutosave.dirty.splice(0);
  if (!moved.length) return Promise.resolve();
  var valid = function (el) { return !el.checkValidity || el.checkValidity(); };
  var good = moved.filter(valid);
  shopAutosave.failed = shopAutosave.failed.concat(moved.filter(function (el) { return !valid(el); }));
  var done = function (refused) {
    shopAutosave.saving = null;
    shopAutosave.failed = shopAutosave.failed.concat(refused || []);
  };
  shopAutosave.saving = shopSaveNow(good).then(done, function () { done(good); });
  return shopAutosave.saving;
}
/** leaving: send now, without the pause, the box that still has the focus included */
function shopFlushPending() {
  if (shopCardState.typed) shopOnChange({ target: document.activeElement });
  shopCardState.typed = false;
  clearTimeout(shopAutosave.timer); /* no pause on the way out */
  return shopRun();
}
/** Discard: only what is not saved goes: the timer stops, the queue empties, the old words come back and the device draft is dropped */
function shopDiscard() {
  clearTimeout(shopAutosave.timer);
  var lost = shopAutosave.dirty.concat(shopFailed());
  shopAutosave.dirty = [];
  shopAutosave.failed = [];
  shopCardState.typed = false;
  var rows = lost.filter(function (el) { return !SHOP_FIELDS.some(function (pair) { return pair[0] === el.id; }); });
  lost.forEach(function (el) { if (rows.indexOf(el) < 0) el.value = el.defaultValue; });
  if (!rows.length) return;
  UI._vault.sections = JSON.parse(JSON.stringify(UI._vaultBase || []));
  _vaultPaint();
  if (typeof CBOffline !== 'undefined') CBOffline.clearDraft('app.vault');
}
/** the label a person reads beside a box */
function shopFieldName(el) {
  var row = el.closest && el.closest('[data-testid="vault-field"]');
  var label = row ? row.querySelector('[data-testid="vault-label"]') : document.querySelector('label[for="' + el.id + '"]');
  return label ? label.textContent.trim() : tx('Value');
}
/** the question names the field that could not be saved; '' leaves the helper's own words */
function shopUnsavedWords() {
  var names = shopFailed().map(shopFieldName);
  return names.length ? names.join(', ') + ' ' + tx(names.length > 1 ? 'are not saved.' : 'is not saved.') : '';
}
/** a field changed: a shop field or a vault row is queued for the next autosave; a seat that may not write is ignored */
function shopOnChange(event) {
  var target = event.target;
  if (!target || !target.closest || isActorSeat()) return;
  var shopField = SHOP_FIELDS.some(function (pair) {
    return pair[0] === target.id;
  });
  if (!shopField && !target.closest('#vaulthost')) return;
  var old = target.nextElementSibling;
  if (old && old.getAttribute('data-saved')) old.remove();
  shopCardState.typed = false; shopAutosave.failed = shopAutosave.failed.filter(function (el) { return el !== target; }); /* changed again: it gets another try */
  if (shopAutosave.dirty.indexOf(target) < 0) shopAutosave.dirty.push(target); /* typed → queued */
  shopSaveSoon();
}
/** save after a short pause; a change made while a save is on its way saves again after it */
function shopSaveSoon() {
  clearTimeout(shopAutosave.timer);
  shopAutosave.timer = setTimeout(function () {
    shopRun().then(function () { if (shopAutosave.dirty.length) shopSaveSoon(); });
  }, 500);
}
/** "✓ Saved" beside the field that was saved */
function shopSaid(el) {
  if (!el || !el.parentNode) return;
  var badge = document.createElement('span');
  badge.setAttribute('data-saved', '1');
  badge.setAttribute('data-testid', 'saved-' + (el.id || 'field'));
  badge.setAttribute('role', 'status');
  badge.style.cssText = 'margin-inline-start:8px;font-size:var(--fs-1);color:var(--ok-2)';
  badge.textContent = '✓ ' + tx('Saved');
  el.parentNode.insertBefore(badge, el.nextSibling);
}
/** the shop fields that moved: one PATCH of just those; the header re-reads (SET-REG-26) and each field says Saved */
async function saveShopFields(shopEls, profileErr) {
  var body = {};
  shopEls.forEach(function (el) {
    var pair = SHOP_FIELDS.filter(function (candidate) { return candidate[0] === el.id; })[0], value = val(el.id);
    if (value !== '') body[pair[1]] = value;
  });
  var emptied = shopEls.filter(function (el) { return val(el.id) === '' && !!el.defaultValue; }); /* an emptied box is not sent: it is still not saved */
  if (!Object.keys(body).length) return emptied;
  if (profileErr) profileErr.textContent = '';
  try {
    await api('saveProfile', { body: body });
    if (typeof UI !== 'undefined') { UI._me = null; UI._party = undefined; }
    var saved = shopEls.filter(function (el) { return emptied.indexOf(el) < 0; });
    saved.forEach(function (el) { el.defaultValue = el.value; }); /* what stands is the saved value: Discard goes back to it */
    saved.forEach(shopSaid);
    if (typeof CBShell !== 'undefined' && CBShell.headerChanged) CBShell.headerChanged();
  } catch (failure) {
    if (profileErr) profileErr.textContent = CBAction.words(failure, tx('Could not save'));
    return shopEls; /* refused: handed on, never swallowed */
  }
  return emptied;
}
/** one pass: the shop fields that moved (one PATCH of just those), then the vault if any row moved; each outcome said beside its field */
async function shopSaveNow(moved) {
  var shopEls = moved.filter(function (el) {
      return SHOP_FIELDS.some(function (pair) {
        return pair[0] === el.id;
      });
    }),
    vaultEls = moved.filter(function (el) {
      return shopEls.indexOf(el) < 0;
    });
  var profileErr = document.getElementById('pf_err_profile'),
    vaultErr = document.getElementById('vault_err');
  var refused = [];
  if (shopEls.length) refused = (await saveShopFields(shopEls, profileErr)) || [];
  if (vaultEls.length) refused = refused.concat((await shopSaveVaultRows(vaultEls, vaultErr)) || []);
  return refused; /* the fields that are still not saved */
}
/** the vault half of a pass: one quiet save, then "Saved" beside each row that moved; a refusal is said under the vault card */
async function shopSaveVaultRows(vaultEls, vaultErr) {
  if (vaultErr) vaultErr.textContent = '';
  try {
    if (await vaultSaveQuiet()) vaultEls.forEach(shopSaid);
    /* one vault save sends every moved row: an earlier row that failed has gone with it (a shop field, or a value its box calls invalid, has not) */
    shopAutosave.failed = shopAutosave.failed.filter(function (el) { return SHOP_FIELDS.some(function (pair) { return pair[0] === el.id; }) || !!(el.checkValidity && !el.checkValidity()); });
  } catch (failure) {
    vaultSaveFailed(failure, vaultErr);
    return vaultEls;
  }
}
