/* app/cap-entry-lines.js — ＋ ENTRY, the JOURNAL LINES capability: the journal's own lines (the accountant's door): ledger · Debit · Credit, add and remove a line. Split out of cap-entry.js, code moved verbatim; the server says whether the lines balance, nothing is added up here.
 * OWNS      enLinesHTML (Account · Debit · Credit, and by how much one side is short) · enSideBox · enShortText · enLine · enLineAdd · enLineDel · enBankNew (a bank account added from the entry)
 * CALLED BY public/accounts.html and public/finance.html (script tag, before cap-entry.js); cap-entry.js (enFormHTML, the journal step) calls it at run time; its functions are global
 * FLOW      the Journal step → enLinesHTML → enLine / enLineAdd / enLineDel (EN.lines) → enPaint (cap-entry.js) → the server's preview says whether it balances
 * CARD      16-finance/cb-finance
 * ID        SCR022
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
/* ── the journal's own lines (the CA's door): account · debit · credit. The server says whether they balance. ── */
function enLinesHTML() {
  return (
    '<div class="en-sec">' +
    esc(tx('Lines')) +
    '</div>' +
    '<div class="en-ln en-head" aria-hidden="true"><span>' + esc(tx('Account')) + '</span><span>' + esc(tx('Debit')) + '</span><span>' + esc(tx('Credit')) + '</span><span></span></div>' +
    EN.lines
      .map(function (item, index) {
        return (
          '<div class="en-ln" data-testid="en-line-' +
          index +
          '">' +
          enLedgerSelect('en_lc' + index, item.code, 'enLine(' + index + ",'code',this.value)", undefined, 'en-line-code-' + index) +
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
          (EN.lines.length <= 2 ? ' disabled' : '') +
          '>✕</button></div>'
        );
      })
      .join('') +
    '<button data-cbsid="SCR022-B03" type="button" class="en-btn" data-testid="en-line-add" onclick="enLineAdd()">＋ ' +
    esc(tx('Add a line')) +
    '</button>' +
    '<div id="en_short" class="en-why" role="status" data-testid="en-short" style="border:0">' + esc(enShortText()) + '</div>'
  );
}
/** one of a line's two boxes; the line still holds ONE side and ONE amount, the box says which side */
function enSideBox(item, index, side) {
  var mine = (item.side || 'dr') === side;
  return bkMoneyInput({ id: 'en-line-' + side + '-' + index, text: !mine || item.amt == null ? '' : String(item.amt), on: 'enLine(' + index + ",'" + side + "',this.value)", extra: 'aria-label="' + esc(tx(side === 'dr' ? 'Debit' : 'Credit')) + '"' });
}
/** how much one side is short of the other, from what is typed; '' when they agree or a box cannot be read. The server's preview still decides whether it balances. */
function enShortText() {
  if (typeof CBUiMoney === 'undefined') return '';
  var currency = bkCur();
  var side = function (want) {
    return CBUiMoney.sumMinor(EN.lines.filter(function (line) { return line.side === want && line.amt; }).map(function (line) { return bkMoneyMinor(line.amt); }), currency);
  };
  var debit = side('dr'), credit = side('cr');
  if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit)) return '';
  var order = CBUiMoney.amountOrder({ currency: currency, amount_minor: debit }, { currency: currency, amount_minor: credit }); /* the one comparison of two amounts: its sign says which side is short */
  if (!order) return '';
  var debitShort = order < 0; /* sum-ok: the sign of the shared comparison */
  var short = CBUiMoney.wholeOp('diffWhole', debitShort ? credit : debit, debitShort ? debit : credit, currency);
  return short === null ? '' : txf(debitShort ? 'Debit is short by {amount}' : 'Credit is short by {amount}', { amount: bkMoney(short, currency) });
}
/** k: 'code', 'side', 'amt', or 'dr' / 'cr' = what is typed in that box: it sets the side and the amount, and empties the other box */
function enLine(i, k, value) {
  var line = EN.lines[i];
  if (k === 'dr' || k === 'cr') {
    if (!value && line.side !== k) return;
    line.side = k;
    line.amt = value;
    var other = document.getElementById('en-line-' + (k === 'dr' ? 'cr' : 'dr') + '-' + i);
    if (value && other) other.value = '';
  } else line[k] = value;
  EN.pv = null;
  var short = document.getElementById('en_short');
  if (short) short.textContent = enShortText();
  var node = document.getElementById('en_next');
  if (node) node.disabled = !enStepReady(EN.step);
}
function enLineAdd() {
  EN.lines.push({ code: '', side: 'dr', amt: '' });
  enPaint();
}
function enLineDel(i) {
  if (EN.lines.length > 2) EN.lines.splice(i, 1);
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
      EN.accounts = (again && again.accounts) || EN.accounts;
      EN.v[k] = code;
      EN.pv = null;
    } catch (failure) {
      toast(cbRefusalSaid(failure, enAccountsUnread()));
    }
    enPaint();
  });
}
