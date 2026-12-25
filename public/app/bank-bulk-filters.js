/* app/bank-bulk-filters.js — the filter boxes above the Needs you lines (the auditor demo, 23 Dec 2026: money sign for a cost, a date control for a date, partial search)
 * OWNS      bulkFiltersHtml (the boxes: words, under-amount with the currency sign, from and to dates) · bulkAmountBoxHtml and bulkAmountWords (the At least / Under box and its words, shared with the open group) · bulkChipsHtml (what is filtered, in words)
 * CALLED BY bank-bulk.js bulkBarHtml, bank-group-board.js bgbToolsHtml; the match itself is bank-bulk.js bulkShown (words match any part of the narration, any case, over the WHOLE list)
 * FLOW      a box changes → bulkFilter(field, value) (bank-bulk.js) → the shown lines are drawn again
 * ⭐ NOTHING IS CALCULATED HERE: the amount boxes (At least, Under) are the shared money field (CBUiMoney.input: sign, decimal keypad); the date boxes are the shared date control (data-cbdate).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      low (reads what the boxes hold)
 */
'use strict';
/** one amount box (At least, Under): the shared money field with the statement currency's sign */
function bulkAmountBoxHtml(box) {
  return '<label class="bulk-day">' + bkstE(tx(box.label)) + ' ' + CBUiMoney.input({ id: box.id, tid: box.tid, text: box.text, cur: bulkCurrency(), ph: tx(box.label), extra: box.extra }) + '</label>';
}
/** the amount limits of a { over, limit } in words: [] when neither box cuts */
function bulkAmountWords(box) {
  const floor = bulkLimitMinor(box.over), limit = bulkLimitMinor(box.limit), parts = [];
  if (floor !== null) parts.push(txf('at least {amount}', { amount: bkMoney(floor, bulkCurrency()) }));
  if (limit !== null) parts.push(txf('under {amount}', { amount: bkMoney(limit, bulkCurrency()) }));
  return parts;
}
/** the boxes: words · under {sign}{amount} · from date · to date */
function bulkFiltersHtml() {
  const say = bkstE, amount = (field, tid, label) => bulkAmountBoxHtml({ id: 'bulk_' + field, tid, label, text: BULK[field], extra: 'data-field="' + field + '" onchange="bulkFilter(this.dataset.field,this.value)"' });
  const day = (field, code, label) => '<label class="bulk-day">' + say(tx(label)) + ' <input data-cbsid="' + code + '" type="date" data-cbdate class="inp" data-testid="bank-bulk-' + field + '" value="' + say(BULK[field]) + '" data-field="' + field + '" onchange="bulkFilter(this.dataset.field,this.value)"></label>';
  return '<input data-cbsid="BKS014-C02" type="search" data-testid="bank-bulk-words" aria-label="' + say(tx('Words')) + '" placeholder="' + say(tx('Words, e.g. petrol')) + '" value="' + say(BULK.words) + '" onchange="bulkFilter(\'words\',this.value)"> ' +
    amount('over', 'bank-bulk-over', 'At least') + ' ' + amount('limit', 'bank-bulk-limit', 'Under') + ' ' + day('from', 'BKS014-C11', 'From') + ' ' + day('to', 'BKS014-C12', 'To');
}
/** one line of words for what is filtered: 'petrol' · under A$60.00 · from 1 Oct 2026 */
function bulkChipsHtml() {
  const parts = [];
  if (BULK.words.trim()) parts.push('"' + BULK.words.trim() + '"');
  parts.push(...bulkAmountWords(BULK));
  if (BULK.from) parts.push(txf('from {day}', { day: bkDate(BULK.from) }));
  if (BULK.to) parts.push(txf('to {day}', { day: bkDate(BULK.to) }));
  return parts.length ? '<div class="bulk-chips" data-testid="bank-bulk-chip">' + bkstE(parts.join(' · ')) + '</div>' : '';
}
