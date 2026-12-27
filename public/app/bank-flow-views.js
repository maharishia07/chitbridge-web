/* app/bank-flow-views.js — step 2 of the Bank flow, the one choice above the list: To answer · For later · Answered, so a line put off or added by mistake is always found again.
 * ID        BKS014
 * OWNS      bflViews (the lines of each choice) · bflViewRows (the ones a tick and Accept reach) · bflViewSelect (the drop-down with the counts) · bflViewWithoutList · bflShow · bflAnsweredHtml (the lines already in the books: what did it, and Undo)
 * CALLED BY bank-flow-pick.js (bflPickHtml, bflTickAll, bflCommon, bflAccept)
 * FLOW      the page's ONE grouping (bghGroups) ──▶ open lines (bflPickRows), less or only the ones put off (bghLater) · 'done' lines ──▶ a table; Undo is the old page's own (bankMayUndo, bkbLineAct)
 * ⭐ NOTHING IS WORKED OUT OR POSTED HERE: every amount is the statement line's own, the account is the books entry's own words.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which lines the Accept can reach; the door to Undo)
 */
'use strict';
/** the month's lines the books already hold */
function bflDoneItems(month) {
  return [].concat(...(bghGroups().done || []).map((group) => group.items)).filter((item) => item && item.line && String(item.line.date || '').startsWith(month))
    .sort((a, b) => String(a.line.date).localeCompare(String(b.line.date)));
}
/** the month's lines by choice: { answer: rows, later: rows, answered: items } */
function bflViews(month) {
  const hub = typeof bhtAccount === 'function' ? bhtAccount() : null, later = hub && typeof bghLater === 'function' ? bghLater(hub) : new Set();
  const rows = bflPickRows(month);
  return { answer: rows.filter((row) => !later.has(row.item.ref)), later: rows.filter((row) => later.has(row.item.ref)), answered: bflDoneItems(month) };
}
/** the choice in force: the one pressed on this month, else To answer */
const bflViewNow = () => BFL_PICK.show || 'answer';
/** the lines a tick, "Select all" and Accept can reach: only those of the choice on screen, never a hidden one */
const bflViewRows = (month) => (bflViewNow() === 'answered' ? [] : bflViews(month)[bflViewNow()]);
function bflShow(which) {
  Object.assign(BFL_PICK, { show: which, on: {}, asked: false, find: '' });
  if (bankRowNow().key) bgrToggle(bankRowNow().key); /* an open card belongs to the list being left; the toggle paints */
  else bankStmtPaint();
}
const BFL_CHOICES = [['answer', 'To answer'], ['later', 'For later'], ['answered', 'Answered']];
function bflViewSelect(views) {
  return '<select data-cbsid="CMP005" class="inp bfl-sel" data-testid="bank-flow-show" aria-label="' + bkstE(tx('Show')) + '" onchange="bflShow(this.value)">' +
    BFL_CHOICES.map((choice) => '<option value="' + choice[0] + '"' + (bflViewNow() === choice[0] ? ' selected' : '') + '>' + bkstE(tx(choice[1]) + ' (' + views[choice[0]].length + ')') + '</option>').join('') + '</select>';
}
/** how the line came into the books: accepted here, added from the line, or matched to an entry made elsewhere; and the rule or payee words, when there are any */
function bflWhatDidIt(item, row) {
  const words = typeof bgtReasonOf === 'function' ? bgtReasonOf(item) : '';
  const made = bankLineEntries(row).some((entry) => bankEntryMadeHere(entry.entry_no) === true);
  const matched = row.how && typeof BKB_HOW !== 'undefined' && BKB_HOW[row.how] ? tx('Matched by') + ' ' + tx(BKB_HOW[row.how]) : tx('Already in your books');
  const how = row.status === 'accepted' ? tx('You accepted it') : made ? tx('Added from this line') : matched;
  return [how, words].filter(Boolean).join(' · ');
}
/** the account the line's entry went to, by the books' own words; '' when the page holds no entry of it */
function bflDoneAccount(row) {
  const entry = bankLineEntries(row)[0], line = entry ? bankLedgerRowOf(entry.entry_id) : null;
  if (!line) return '';
  return typeof bkLgOtherWords === 'function' ? bkLgOtherWords(line) : [line.other && line.other.name, line.party_name].filter(Boolean).join(' · ');
}
function bflDoneLineHtml(item, rows) {
  const row = rows.get(item), money = (minor) => (minor > 0 ? bkstE(bkMoney(minor, bulkCurrency())) : ''); /* sum-ok: a zero test on the line's own amount */
  const undo = row && bankMayUndo(row) && !bkbReadOnly() ? ' <button type="button" data-cbsid="BKS014-B37" class="bks-btn" data-testid="bank-line-undo" data-key="' + bkstE(item.key) + '" onclick="bkbLineAct(this.dataset.key,\'undo\')">↶ ' + bkstE(tx('Undo')) + '</button>' : '';
  const account = row ? bkstE(bflDoneAccount(row)) + '<small data-testid="bank-flow-did">' + bkstE(bflWhatDidIt(item, row)) + '</small>' : '';
  return '<tr data-testid="bank-flow-done"><td></td><td>' + bkstE(bkDate(item.line.date)) + '</td><td>' + bkstE(item.line.narration || '') + '</td><td class="num">' + money(item.line.credit_minor) + '</td><td class="num">' + money(item.line.debit_minor) + '</td><td>' + account + undo + '</td></tr>';
}
/** a signed or locked month says so before anything is taken back */
function bflMonthShut(account, month, items) {
  const said = [], lock = typeof CBBankLock !== 'undefined' && typeof bkshMonthRows === 'function' && items.length ? CBBankLock.lockedOf(bkshMonthRows(), items[0].line.date) : null;
  if (typeof bkcSigned === 'function' && bkcSigned(account, month)) said.push(tx('This month is signed off. Taking an entry back changes what was signed.'));
  if (lock) said.push(txf('{m} is locked in your books.', { m: bkhMonthLong(month) }));
  return said.length ? '<p class="pe-warn" role="status" data-testid="bank-flow-shut">' + bkstE(said.join(' ')) + '</p>' : '';
}
function bflAnsweredHtml(account, month, items) {
  if (!items.length) return '<p class="pe-note" data-testid="bank-flow-none-done">' + bkstE(tx('No line of this month is in your books yet.')) + '</p>';
  const rows = bghPageRows(), head = [['', ''], ['Date', ''], ['Bank transaction', ''], ['Money in', 'num'], ['Money out', 'num'], ['Account', '']];
  return bflMonthShut(account, month, items) + '<div class="bfl-scroll"><table class="bfl-table bfl-lines"><thead><tr>' + head.map((cell) => '<th class="' + cell[1] + '">' + (cell[0] ? bkstE(tx(cell[0])) : '') + '</th>').join('') + '</tr></thead><tbody>' + items.map((item) => bflDoneLineHtml(item, rows)).join('') + '</tbody></table></div>';
}
/** the choices with no tick list: Answered (the table), or a choice that has no line now */
function bflViewWithoutList(account, month, views, choice) {
  const note = (words, testid) => '<p class="pe-note" data-testid="' + testid + '">' + bkstE(tx(words)) + '</p>';
  const body = bflViewNow() === 'answered' ? bflAnsweredHtml(account, month, views.answered)
    : bflViewNow() === 'later' ? note('No line is put off for later.', 'bank-flow-none-later')
      : views.later.length ? note('Only lines put off for later are left.', 'bank-flow-only-later') : bflRestHtml(month);
  return '<section class="bfl-pick" data-testid="bank-flow-pick">' + bflFiguresHtml() + '<div class="bfl-tools">' + choice + '</div>' + body + '</section>';
}
if (typeof module !== 'undefined') module.exports = { bflViews, bflViewRows };
