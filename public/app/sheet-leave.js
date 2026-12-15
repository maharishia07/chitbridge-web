/* app/sheet-leave.js — EVERY WAY OUT OF A POPUP ASKS BEFORE IT THROWS AWAY WHAT WAS TYPED (UNSAVED-LEAVE-1, 15 Dec 2026)
 * OWNS      the ways out beyond Esc: the corner X (and any Close button), a click on the backdrop, the browser Back button and a refresh or closed tab, for a native dialog-element sheet or popup
 *           (dialog.sheet and dialog[data-pop], so the day-book entry sheet counts) whose fields moved from what was painted. One door: sheet-dialog.js askDiscard (Discard / Stay).
 * CALLED BY app/sheet-dialog.js (loads this file once, after itself); accounts.html loads sheet-dialog.js with one script tag
 * FLOW      press X / backdrop → a field of the open popup moved (CBUnsaved.domDirty) → the page's own close is held → "Unsaved changes — Discard / Stay" → Discard runs the page's own cancel
 *           Back → the same question, the page is put back where it was · refresh / close tab → the browser's own leave-page question
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ID        SCR022
 * OWNER     cb-ux-locale
 * RISK      plain
 * Red test: e2e/walk-leave-sweep.cjs (the leave sweep) — before this file it found "asked 0 of 18 ways out tried". A popup nobody typed in closes as before; nothing is asked.
 * A page can opt a field out with data-unsaved-ignore (CBUnsaved's own rule).
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || root.CBSheetLeave) return;
  var POPUP = 'dialog.sheet,dialog[data-pop]'; /* the same pair as sheet-dialog.js SHEET */
  var CLOSE_BUTTON = '.mx,[aria-label="Close"],[data-testid$="-close"],[data-close]';
  /** the open popup whose fields moved, or null: the one question every way out shares */
  function movedPopup() {
    var open = document.querySelectorAll('dialog[open]');
    for (var index = 0; index < open.length; index += 1) {
      if (open[index].matches(POPUP) && root.CBUnsaved && root.CBUnsaved.domDirty(open[index])) return open[index];
    }
    return null;
  }
  /** ask through the one door; false when there is nothing to ask or no door on this page */
  function ask(dialog) {
    if (!dialog || !root.CBSheetDialog || !root.CBSheetDialog.ask || typeof root.CBConfirm !== 'function') return false;
    root.CBSheetDialog.ask(dialog);
    return true;
  }
  /** the X or a Close button of a popup that moved: hold the page's own close and ask */
  function onClosePress(event) {
    var target = event.target && event.target.closest ? event.target : null;
    var button = target && target.closest(CLOSE_BUTTON);
    var dialog = button && button.closest('dialog[open]');
    if (!dialog || !dialog.matches(POPUP) || button.closest('#cb_confirm')) return;
    if (!root.CBUnsaved || !root.CBUnsaved.domDirty(dialog) || !ask(dialog)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  /** a click on the dimmed area (the dialog element itself, outside its box) */
  function onBackdropPress(event) {
    var dialog = event.target;
    if (!dialog || dialog.tagName !== 'DIALOG' || !dialog.open || !dialog.matches(POPUP) || dialog.id === 'cb_confirm') return;
    if (!root.CBUnsaved || !root.CBUnsaved.domDirty(dialog) || !ask(dialog)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  /** a refresh or a closed tab: the browser's own question, only while a popup holds typed words */
  function onLeavePage(event) {
    if (!movedPopup()) return;
    event.preventDefault();
    event.returnValue = '';
  }
  /** the browser Back: put the page back where it was and ask once */
  function onBack() {
    var dialog = movedPopup();
    if (!dialog) return;
    root.history.pushState(root.history.state, '', root.location.href);
    ask(dialog);
  }
  document.addEventListener('click', onClosePress, true);
  document.addEventListener('click', onBackdropPress, true);
  root.addEventListener('beforeunload', onLeavePage);
  root.addEventListener('popstate', onBack);
  /** the one place a small page's modal(html, wide, {pop}) names its popup: the option when given, else the sheet's own code (kept once in data-pop-base) */
  function setPop(node, options) {
    if (!node.hasAttribute('data-pop-base')) node.setAttribute('data-pop-base', node.getAttribute('data-pop') || '');
    var code = (options && options.pop) || node.getAttribute('data-pop-base');
    if (code) node.setAttribute('data-pop', code);
  }
  root.CBSheetPop = { set: setPop };
  root.CBSheetLeave = { movedPopup: movedPopup };
})(typeof window !== 'undefined' ? window : this);
