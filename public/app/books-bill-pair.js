/* app/books-bill-pair.js — TWO SUPPLIER BILLS UNDER ONE NUMBER, OPENED SIDE BY SIDE: what each says, whether its paper is held, "Both are real" and Reverse.
 * OWNER     cb-accounting
 * CARD      14-accounting/books
 * RISK      money (Reverse posts, through the page's one Reverse; "Both are real" is kept by the server with the person's name)
 * OWNS      bkTwinCell(pid, row, pbState) · bkTwinPress(button, key) · bkTwinAct(button)
 * CALLED BY cap-books.js (the Bill cell of a party's bills)
 * REUSE     CBOpenBox (the one look of an opened line) · confirmAsk · enReverse · bkMarkedNo / bkDate / bkMoney · the rows the list already read (no amount is asked for again)
 * FLOW      "Seems duplicated" pressed ──▶ the box under the row: one card a bill ──▶ Both are real (POST /party/:id/bills/both-real; a reason when a paper is missing) | Reverse ──▶ the bills are read again
 */
'use strict';
var BK_TWINS = {};
if (typeof EP !== 'undefined') Object.assign(EP, { booksBothReal: { m: 'POST', p: '/api/books/party/:id/bills/both-real' } });

/** what stands after the number in the Bill cell: the press that opens the pair, or the answer already given; '' for any other bill */
function bkTwinCell(pid, row, pbState, currency) {
  var said = row.duplicate && row.duplicate.answered;
  if (said) return ' <small data-testid="bills-both-real">' + esc(said) + '</small>';
  var words = bkDoubledWords(row);
  if (!words) return '';
  if (!row.duplicate.twins) return ' <small data-testid="bills-doubled">' + esc(words) + '</small>';
  var key = pid + '|' + row.ref;
  BK_TWINS[key] = { pid: pid, row: row, pbState: pbState, currency: currency };
  return ' <button type="button" class="btn" data-cbsid="CMP005" data-testid="bills-doubled" data-twin="' + esc(key) + '" onclick="event.stopPropagation(); bkTwinPress(this)">' + esc(words) + '</button>';
}
/** open or shut the pair under the pressed row */
function bkTwinPress(button) {
  var held = BK_TWINS[button.getAttribute('data-twin')];
  if (!held) return;
  CBOpenBox.toggle(button.closest('li, tr, .cbl-row') || button.parentNode, bkPairHTML(button.getAttribute('data-twin')));
}
/** one bill of the pair: the figures from its own row where the page has it */
function bkPairCard(twin, rows, currency) {
  var row = rows.filter(function (one) { return one.ref === twin.ref; })[0];
  var line = function (name, value) { return '<div><span style="color:var(--grey)">' + esc(tx(name)) + '</span> ' + value + '</div>'; };
  return '<div class="cbl-nstrip" data-testid="pair-card-' + esc(twin.label) + '" style="display:block;flex:1;min-width:220px"><b>' + esc(twin.label) + '</b>' +
    (row ? line('Printed number', esc(row.bill_no || '')) + line('Date', esc(bkDate(row.date))) + line('Amount', esc(bkMoney(row.amount_minor, currency))) : '') +
    line('Entry', esc(twin.entry_no || '')) + line('Evidence', esc(tx(twin.paper ? 'Paper held' : 'No paper'))) + '</div>';
}
function bkPairHTML(key) {
  var held = BK_TWINS[key], rows = (held.pbState.ans && held.pbState.ans.bills) || [], twins = held.row.duplicate.twins;
  var mine = twins.filter(function (twin) { return twin.ref === held.row.ref; })[0] || twins[0];
  var press = function (act, words) { return '<button type="button" class="btn" data-cbsid="CMP005" data-testid="pair-' + act + '" data-act="' + act + '" data-twin="' + esc(key) + '" onclick="event.stopPropagation(); bkTwinAct(this)">' + esc(words) + '</button>'; };
  return '<div data-testid="bills-pair"><div style="display:flex;gap:10px;flex-wrap:wrap">' + twins.map(function (twin) { return bkPairCard(twin, rows, held.currency); }).join('') + '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' + press('both-real', tx('Both are real')) + press('reverse', txf('Reverse {label}', { label: mine.label })) + '</div></div>';
}
/** one of the two presses of an opened pair */
function bkTwinAct(button) {
  if (button.getAttribute('data-act') === 'reverse') bkTwinReverse(button);
  else bkTwinReal(button);
}
/** the bills of the party are read again, so the marks and what is owed are the server's */
function bkTwinReread(held) {
  if (held.pbState.reread) return held.pbState.reread();
  held.pbState.ans = held.pbState.ans && Object.assign({}, held.pbState.ans, { stale: true });
  bkPbRead(held.pid);
}
function bkTwinReverse(button) {
  var held = BK_TWINS[button.getAttribute('data-twin')];
  if (!held) return;
  var mine = held.row.duplicate.twins.filter(function (twin) { return twin.ref === held.row.ref; })[0];
  if (mine) enReverse(mine.entry_id, mine.entry_no, false, function () { bkTwinReread(held); });
}
/** asks, then keeps the answer; a missing paper asks why in the same question */
function bkTwinReal(button) {
  /* unsaved-popup-in: public/accounts.html::modal (the question opens in the accounts page sheet, a native dialog that asks through sheet-dialog.js) */
  var held = BK_TWINS[button.getAttribute('data-twin')];
  if (!held) return;
  var missing = held.row.duplicate.twins.some(function (twin) { return !twin.paper; });
  var body = esc(tx('The question ends for these bills. Your name is kept with the answer.')) +
    (missing ? '<div style="margin-top:10px"><label for="tw_reason">' + esc(tx('A paper is missing. Say why.')) + '</label><input data-cbsid="CMP005-I01" id="tw_reason" class="inp" maxlength="300" data-testid="pair-reason"></div>' : '');
  confirmAsk(tx('Both are real'), body, tx('Both are real'), function (values) {
    var why = String((values && values.tw_reason) || '').trim();
    if (missing && !why) return toast(tx('Say why a paper is missing.'));
    bkOnce('both-real-' + held.row.ref, null, async function () {
      try {
        var reply = await api('booksBothReal', { params: { id: held.pid }, body: why ? { against_ref: held.row.ref, reason: why } : { against_ref: held.row.ref } });
        toast(reply.words);
        bkTwinReread(held);
      } catch (failure) {
        toast(bkWhy(failure, tx('Could not keep this answer')));
      }
    });
  });
}
