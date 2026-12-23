/* app/bank-keys.js — the keyboard of the group board: Esc closes the open group, A presses Accept (which only opens the confirm, it never posts), P moves the picked lines to Personal (when the shop takes drawings)
 * OWNS      bkyActionOf (what a key press means, pure) · the one delegated keydown listener
 * CALLED BY loaded with bank-group-board.js on the accounts page; tests e2e/bank-group-board.test.cjs
 * FLOW      keydown on the page ──▶ bkyActionOf (ignores inputs, selects, textareas, modifier keys and key repeat) ──▶ the same functions the buttons call (bgbToggle, bgbAccept, bgbSet)
 * ⭐ A key never posts: Accept opens the confirm with the review line; the owner presses Yes there.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (a key must not post by accident)
 */
'use strict';
const BKY_TYPING = ['INPUT', 'SELECT', 'TEXTAREA'];
/** the press is in a box the person is typing or choosing in */
const bkyTyping = (target) => BKY_TYPING.indexOf(String(target.tagName || '').toUpperCase()) >= 0 || !!target.isContentEditable;
/** a held key or a key with Ctrl, Meta or Alt (Ctrl+A is select all) */
const bkyModified = (event) => !!(event.repeat || event.ctrlKey || event.metaKey || event.altKey);
/** what a key press means: 'close' | 'accept' | 'personal' | '' (nothing); nothing without an open group */
function bkyActionOf(event, groupOpen) {
  if (!groupOpen || bkyTyping(event.target || {}) || bkyModified(event)) return '';
  return { Escape: 'close', a: 'accept', A: 'accept', p: 'personal', P: 'personal' }[event.key] || '';
}
/** the press does what the button does */
function bkyKeydown(event) {
  const action = bkyActionOf(event, typeof GROUP_BOARD !== 'undefined' && !!GROUP_BOARD.open);
  if (!action) return;
  event.preventDefault();
  if (action === 'close') bgbToggle(GROUP_BOARD.open);
  else if (action === 'accept') bgbAccept(GROUP_BOARD.open);
  else if (Object.keys(GROUP_BOARD.odd).length && bgbPersonalOk(bgbBasis())) bgbSet('move', 'personal');
}
if (typeof document !== 'undefined') document.addEventListener('keydown', bkyKeydown);
if (typeof module !== 'undefined') module.exports = { bkyActionOf };
