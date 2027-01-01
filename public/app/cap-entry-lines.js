/* app/cap-entry-lines.js — ＋ ENTRY, the JOURNAL LINES capability: the journal's own lines (the accountant's door): ledger · Debit · Credit, add and remove a line. Split out of cap-entry.js, code moved verbatim; the server says whether the lines balance, nothing is added up here.
 * OWNS      enLinesHTML (Account · Debit · Credit, and by how much one side is short) · enSideBox · enSidesDiffer · enShortText · enLine · enLineAdd · enLineDel · enBankNew (a bank account added from the entry)
 * CALLED BY public/accounts.html and public/finance.html (script tag, before cap-entry.js); cap-entry.js (enFormHTML, the journal step) calls it at run time; its functions are global
 * FLOW      the Journal step → enLinesHTML → enLine / enLineAdd / enLineDel (ENTRY_SHEET.lines) → enPaint (cap-entry.js) → the server's preview says whether it balances
 * CARD      16-finance/cb-finance
 * ID        SCR022
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
/* ── the journal's own lines (the CA's door): account · debit · credit. The server says whether they balance. ── */
/** a description on each line: drawn where the server says it keeps one (line_note on the journal event), or a line already carries one */
function enNoted() {
  return !!(ENTRY_SHEET.ev && ENTRY_SHEET.ev.line_note === true) || ENTRY_SHEET.lines.some(function (line) { return !!line.note; });
}
/** the narrow description box on a line's own row, or its empty cell under a heading or a total */
function enNoteCell(item, index) {
  if (!enNoted()) return '';
  if (!item) return '<span class="en-note"></span>';
  return '<input class="en-note" data-cbsid="CMP005" maxlength="200" data-testid="en-line-note-' + index + '" aria-label="' + esc(tx('Description')) + '" value="' + esc(item.note || '') + '" oninput="enLine(' + index + ",'note',this.value)\">";
}
/** the journal's lines: heads, one row each, the totals and which side is short */
function enLinesHTML() {
  var row = enNoted() ? 'en-ln en-noted' : 'en-ln';
  return (
    '<div class="en-sec">' +
    esc(tx('Lines')) +
    '</div>' +
    '<div class="' + row + ' en-head" aria-hidden="true"><span>' + esc(tx('Account')) + '</span>' + (enNoted() ? '<span class="en-note">' + esc(tx('Description')) + '</span>' : '') + '<span>' + esc(tx('Debit')) + '</span><span>' + esc(tx('Credit')) + '</span><span></span></div>' +
    ENTRY_SHEET.lines
      .map(function (item, index) {
        return (
          '<div class="' + row + '" data-testid="en-line-' +
          index +
          '">' +
          enLedgerSelect('en_lc' + index, item.code, 'enLine(' + index + ",'code',this.value)", undefined, 'en-line-code-' + index) +
          enNoteCell(item, index) +
          '<span class="en-sides" data-cbsid="SCR022-S03" data-testid="en-line-sides-' +
          index +
          '">' +
          enSideBox(item, index, 'dr') +
          enSideBox(item, index, 'cr') +
          '</span><button data-cbsid="CMP008" type="button" class="en-btn" style="padding:0" aria-label="' +
          esc(tx('Remove')) +
          '" data-testid="en-line-del-' +
          index +
          '" onclick="enLineDel(' +
          index +
          ')"' +
          (ENTRY_SHEET.lines.length <= 2 ? ' disabled' : '') +
          '>✕</button></div>'
        );
      })
      .join('') +
    '<button data-cbsid="SCR022-B03" type="button" class="en-btn" data-testid="en-line-add" onclick="enLineAdd()">＋ ' +
    esc(tx('Add a line')) +
    '</button>' +
    '<div class="' + row + '" data-testid="en-totals"><span>' + esc(tx('Total')) + '</span>' + enNoteCell() + '<span id="en_total_dr">' + esc(enTotalText('dr')) + '</span><span id="en_total_cr">' + esc(enTotalText('cr')) + '</span><span></span></div>' +
    '<div id="en_short" class="en-why" role="status" data-testid="en-short" style="border:0">' + esc(enShortText()) + '</div>'
  );
}
/** one of a line's two boxes; the line still holds ONE side and ONE amount, the box says which side */
function enSideBox(item, index, side) {
  var mine = (item.side || 'dr') === side;
  return bkMoneyInput({ id: 'en-line-' + side + '-' + index, text: !mine || item.amt == null ? '' : String(item.amt), on: 'enLine(' + index + ",'" + side + "',this.value)", extra: 'aria-label="' + esc(tx(side === 'dr' ? 'Debit' : 'Credit')) + '"' });
}
/** one side's total of what is typed, in minor units */
function enSideMinor(want, currency) {
  return CBUiMoney.sumMinor(ENTRY_SHEET.lines.filter(function (line) { return line.side === want && line.amt; }).map(function (line) { return bkMoneyMinor(line.amt); }), currency);
}
/** the total under a column, as words; '' when it cannot be read */
function enTotalText(side) {
  if (typeof CBUiMoney === 'undefined') return '';
  var total = enSideMinor(side, bkCur());
  return Number.isSafeInteger(total) ? bkMoney(total, bkCur()) : '';
}
/** the two sides as typed do not agree (false when they do, or when a box cannot be read) */
function enSidesDiffer() {
  if (typeof CBUiMoney === 'undefined') return false;
  var debit = enSideMinor('dr', bkCur()), credit = enSideMinor('cr', bkCur());
  return Number.isSafeInteger(debit) && Number.isSafeInteger(credit) && debit !== credit; /* sum-ok: two whole totals, same or not */
}
/** how much one side is short of the other, or that they are equal; '' when nothing is typed or a box cannot be read. The server's preview still decides whether it balances. */
function enShortText() {
  if (typeof CBUiMoney === 'undefined') return '';
  var currency = bkCur();
  var debit = enSideMinor('dr', currency), credit = enSideMinor('cr', currency);
  if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit)) return '';
  var order = CBUiMoney.amountOrder({ currency: currency, amount_minor: debit }, { currency: currency, amount_minor: credit }); /* the one comparison of two amounts: its sign says which side is short */
  if (!order) return debit ? tx('Debit and credit are equal.') : '';
  var debitShort = order < 0; /* sum-ok: the sign of the shared comparison */
  var short = CBUiMoney.wholeOp('diffWhole', debitShort ? credit : debit, debitShort ? debit : credit, currency);
  return short === null ? '' : txf(debitShort ? 'Debit is short by {amount}' : 'Credit is short by {amount}', { amount: bkMoney(short, currency) });
}
/** k: 'code', 'note', 'side', 'amt', or 'dr' / 'cr' = what is typed in that box: it sets the side and the amount, and empties the other box */
function enLine(i, k, value) {
  var line = ENTRY_SHEET.lines[i];
  if (k === 'dr' || k === 'cr') {
    if (!value && line.side !== k) return;
    line.side = k;
    line.amt = value;
    var other = document.getElementById('en-line-' + (k === 'dr' ? 'cr' : 'dr') + '-' + i);
    if (value && other) other.value = '';
  } else line[k] = value;
  ENTRY_SHEET.pv = null;
  var short = document.getElementById('en_short');
  if (short) short.textContent = enShortText();
  ['dr', 'cr'].forEach(function (side) { var total = document.getElementById('en_total_' + side); if (total) total.textContent = enTotalText(side); });
  var node = document.getElementById('en_next');
  if (node) node.disabled = !enStepReady(ENTRY_SHEET.step);
}
function enLineAdd() {
  ENTRY_SHEET.lines.push({ code: '', side: 'dr', amt: '' });
  enPaint();
}
function enLineDel(i) {
  if (ENTRY_SHEET.lines.length > 2) ENTRY_SHEET.lines.splice(i, 1);
  enPaint();
}
/** the one sentence for a chart of accounts that was not read */
function enAccountsUnread() {
  return tx('Could not read your accounts.');
}
/** the new bank account is read in and put in the field that asked for it */
function enBankNew(k) {
  if (typeof bankNewOpen === 'function') bankNewOpen(async function (code) {
    try {
      var again = await api('booksAccounts', { fresh: true });
      ENTRY_SHEET.accounts = (again && again.accounts) || ENTRY_SHEET.accounts;
      ENTRY_SHEET.v[k] = code;
      ENTRY_SHEET.pv = null;
    } catch (failure) {
      toast(cbRefusalSaid(failure, enAccountsUnread()));
    }
    enPaint();
  });
}
