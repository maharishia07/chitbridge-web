/* app/modal-leave.js — a popup drawn by modal() into #modalhost (app.html) asks before it throws away what the person typed or chose in it.
 * ID        CMP075
 * OWNS      CBModalLeave (moved · askDiscard): the question on the corner X, the dimmed area, a Cancel / Close button, Escape, the browser Back and a reload or closed tab, only while the person has touched a field of the popup and a field differs from what was painted
 * CALLED BY app.html (one script tag, after accounts-shell-unsaved.js, cb-words.js and modal-dialog.js); no other page draws popups into #modalhost
 * FLOW      a click or key on a way out of #modalhost ──▶ CBModalLeave.moved() (touched by a person AND CBUnsaved.domDirty, search boxes left out) ──▶ no: the page's own close runs as before ──▶ yes: CBConfirm "Unsaved changes" (Discard · Stay), Discard calls closeModal()
 * WHY       sheet-dialog.js gives this to a native <dialog>; the popups of app.html are divs, so none of its listeners reach them (UNSAVED-LEAVE-2, the owner 2026-08-20 and 17 Dec 2026). The test, the words and the question are CBUnsaved's (domDirty, askDiscard), drawn by CBConfirm (a native dialog of its own, so it does not replace the popup the way confirmAsk would).
 *           A close that the page makes itself after a Save (closeModal() from code) is not a way out and is never asked about.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * OWNER     cb-ux-locale
 * RISK      plain
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var CLOSE_BUTTON = '.mx,[aria-label="Close"],[data-testid$="-close"],[data-close]';
  var JUST_CLOSE = /^\s*closeModal\(\)\s*;?\s*$/;
  var SEARCH_LIKE = /search|filter|find|query|(^|[-_])q($|[-_])/i;
  var touched = false;

  function host() {
    return document.getElementById('modalhost');
  }
  /** a search or filter box is not work to save */
  function isSearchBox(input) {
    return input.type === 'search' || SEARCH_LIKE.test((input.id || '') + ' ' + (input.getAttribute('data-testid') || '') + ' ' + (input.name || ''));
  }
  /** does the open popup hold something a person typed or chose and has not saved? A value the page's own script filled in after painting is not "touched". */
  function moved() {
    var node = host();
    return touched && !!node && !!node.querySelector('.modal') && !!root.CBUnsaved && root.CBUnsaved.domDirty(node, isSearchBox);
  }
  /** the question: the one of CBUnsaved (Discard goes on, Stay keeps the popup); not while a question is already on screen */
  function askDiscard(goOn, stay) {
    if (!document.getElementById('cb_confirm')) root.CBUnsaved.askDiscard(function () { touched = false; goOn(); }, stay);
  }
  function discardPopup() {
    if (typeof root.closeModal === 'function') root.closeModal();
  }
  /** a person (not the page's own script) typed or chose inside the popup */
  function onType(event) {
    var node = host();
    if (event.isTrusted && node && node.contains(event.target)) touched = true;
  }
  /** which control of the popup is a way out: the X, a Close button, or a Cancel that only closes */
  function isWayOut(target) {
    var node = target;
    while (node && node !== host() && node.nodeType === 1) {
      if (node.matches(CLOSE_BUTTON) || JUST_CLOSE.test(node.getAttribute('onclick') || '-')) return true;
      node = node.parentElement;
    }
    return false;
  }
  function onPress(event) {
    var node = host();
    if (!node || !node.querySelector('.modal') || !moved()) return;
    var backdrop = event.target.classList && event.target.classList.contains('mover') && node.contains(event.target);
    if (!backdrop && !isWayOut(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    askDiscard(discardPopup);
  }
  /** a native dialog (a sheet, a price question, a confirm) is open over the popup: its own Escape answer wins */
  function anotherDialogOpen() {
    return !!document.querySelector('dialog[open]');
  }
  function onKey(event) {
    if (event.key !== 'Escape' || !moved() || document.getElementById('cb_confirm') || anotherDialogOpen()) return; /* a question or sheet drawn over the popup answers Escape itself */
    event.preventDefault();
    event.stopImmediatePropagation();
    askDiscard(discardPopup);
  }
  function onLeavePage(event) {
    if (!moved()) return;
    event.preventDefault();
    event.returnValue = '';
  }
  document.addEventListener('input', onType, true);
  document.addEventListener('change', onType, true);
  document.addEventListener('click', onPress, true);
  document.addEventListener('keydown', onKey, true);
  root.addEventListener('beforeunload', onLeavePage);
  if (root.CBUnsaved && root.CBUnsaved.backWhen) root.CBUnsaved.backWhen(moved, function (goOn, stay) { askDiscard(function () { discardPopup(); goOn(); }, stay); }, true); /* Back: Discard closes the popup and the page stays */
  /** a popup drawn or taken away by the page (its direct children change; typing does not) starts clean */
  function watchHost() {
    var shell = host();
    if (shell && typeof MutationObserver === 'function')
      new MutationObserver(function () {
        touched = false;
      }).observe(shell, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchHost);
  else watchHost();
  root.CBModalLeave = { moved: moved, askDiscard: askDiscard };
})(typeof window !== 'undefined' ? window : this);
