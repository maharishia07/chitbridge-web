/* app/cb-combo.js — the shared part of a combobox (WAI-ARIA): a box and the list of options under it. What is listed and what a take does stay with the caller.
 * OWNS      cbComboPaint (draw or take away the list) · cbComboMark (the highlighted option) · cbComboKey (arrows, Enter, Escape) · cbComboPresses (a press on an option)
 * CALLED BY cap-books-ledgerpick.js (the ledger box) · cap-bank-rules-suggest.js (names while a rule's word is typed)
 * FLOW      a key or a press on the box ──▶ cbComboKey / cbComboPresses ──▶ the caller changes what is listed ──▶ cbComboPaint and cbComboMark
 * ID        BKS032
 * CARD      14-accounting/books
 * OWNER     cb-accounting
 * RISK      ui (screen only)
 */
'use strict';

/** highlight option `at` (-1 = none) and say it on the box; answers the index kept inside the list */
function cbComboMark(box, list, at) {
  const rows = list.querySelectorAll('[role="option"]'), kept = Math.min(at, rows.length - 1), row = rows[kept];
  if (!row) { box.removeAttribute('aria-activedescendant'); return kept; }
  row.setAttribute('aria-selected', 'true');
  box.setAttribute('aria-activedescendant', row.id);
  row.scrollIntoView({ block: 'nearest' });
  return kept;
}

/** draw the list under the box (at its lower edge, at least as wide), or take it away when `html` is '' */
function cbComboPaint(box, list, html) {
  list.hidden = !html;
  box.setAttribute('aria-expanded', String(!!html));
  list.innerHTML = html;
  if (!html || !list.style) return;
  list.style.top = box.offsetTop + box.offsetHeight + 'px';
  list.style.insetInlineStart = box.offsetLeft + 'px';
  list.style.minWidth = box.offsetWidth + 'px';
}

/** the keys of the box. `does`: move(step) · take() · close(), take and close only when there is something to do; a key that was used goes no further */
function cbComboKey(event, open, does) {
  const key = event.key;
  if (key === 'ArrowDown' || key === 'ArrowUp') does.move(key === 'ArrowDown' ? 1 : -1);
  else if (key === 'Enter' && open) { if (does.take() === false) return false; }
  else if (key === 'Escape' && open) does.close();
  else return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

/** a press on an option takes it; the box keeps the keyboard, so the press is not lost to blur */
function cbComboPresses(list, take) {
  list.addEventListener('mousedown', function (event) { event.preventDefault(); });
  list.addEventListener('click', function (event) { take(event.target.closest('[role="option"]')); });
}
if (typeof module !== 'undefined') module.exports = { cbComboMark, cbComboPaint, cbComboKey, cbComboPresses };
