/* app/cap-books-cheques.js — CB ACCOUNTS: the Cheques tab (the cheques still held, grouped by what happens next). Split out of cap-books.js, code moved verbatim; nothing is added up here — every figure is the server's.
 * OWNS      the cheque row repaint, the /health and cheques reads, the Cheques grid columns and the Cheques tab (bkChequeRepaint · bkHealthLoad · bkChequesLoad · bkChequeCols · bkChequesView) · bkChequeSend
 * CALLED BY public/accounts.html (script tag, after cap-books.js) · app.html CAP_WITH books; its functions are global and are called by cap-books.js at run time
 * FLOW      Cheques tab → bkChequesView → bkChequesLoad (GET /api/books/cheques) → bkChequeCols → a step button → bkChequeStep (cap-books.js) → bkChequeRepaint
 * CARD      16-finance/cb-finance
 */
'use strict';
/** flip the ROW (and the Receive form's line) — never the whole view */
function bkChequeRepaint(id) {
  var c = BK.cheques[id];
  if (!c) return;
  var cell = document.querySelector('[data-testid="chq-steps-' + id + '"]');
  if (cell) cell.innerHTML = bkChequeStepsHTML(c);
  var inForm = document.getElementById('pay_chq_steps');
  if (inForm && PAY_FORM && PAY_FORM.id === id) inForm.innerHTML = bkChequeStepsHTML(c);
}
/** ONE read of /health: what is waiting (each row's `reason` is the server's sentence) */
async function bkHealthLoad() {
  var reply = await apiEveryPage('booksHealth', 'waiting'); /* PG-2: the Waiting list is a server page (50); every page is read, the count is the server's */
  BK.waiting = ((reply && reply.waiting) || []).filter(function (item) {
    return !(BK.gone && BK.gone[item.chit_id] && bkWaitTodo(item) === 'accept');
  }); /* FX-F10W: an accepted bill stays gone (bkWaitGone) */
  BK.waitN = bkWaitN(reply); /* STD1: the one count, not this page's length */
  if (reply && reply.year) BK.year = reply.year; /* the shop's year (bkFyNow) */
  if (reply && reply.currency) BK.cur = reply.currency;
  bkWaitingCount();
  return reply;
}
/** the cheques still held, from any session or the counter — the server's row wins over what this session remembers */
async function bkChequesLoad() {
  var reply = await apiEveryPage('booksCheques', 'cheques'); /* PG: the cheques list is a server page (200); every page is read, so a shop with more held cheques loses none (pdc_reminders ride the first page) */
  ((reply && reply.cheques) || []).forEach(bkChequeKeep);
  return reply;
}
function bkWaitingCount() {
  var el = document.querySelector('[data-testid="bk-tab-waiting"] .code');
  if (!el) return;
  var n = BK.waitN ? BK.waitN.total : (BK.waiting || []).length;
  el.textContent = '🕗 ' + tx('Waiting') + (n ? ' · ' + n : '');
}
/**
 * the cheques held — the Task table too (Athi, 2026-10-02): Party · Cheque (number · bank) · Dated · Amount · Status, whose cell carries
 * the steps the SERVER offers next (Deposited · Cleared · Bounced) as buttons; bkChequeRepaint flips that cell, never the view.
 * Its next level is the party's bills (the statement route, read once on the first open).
 */
function bkChequeList() {
  return Object.keys(BK.cheques).map(function (item) {
    return BK.cheques[item];
  });
}
/* the column list of the cheques grid */
function bkChequeCols() {
  var dash = '<span style="color:var(--grey)">—</span>';
  return [
    { key: 'party', label: tx('Party'), prio: 1, sort: 'party', w: 220, html: true, cell: function (c) { return esc(c.name || '') || dash; } },
    { key: 'cheque', label: tx('Cheque'), prio: 4, sort: 'cheque', w: 200, html: true, cell: function (c) { return '<span class="mono">' + esc(c.cheque_no || '') + '</span>' + (c.cheque_bank ? ' · ' + esc(c.cheque_bank) : ''); } },
    { key: 'dated', label: tx('Dated'), prio: 5, sort: 'dated', w: 120, html: true, cell: function (c) { return c.cheque_date ? esc(bkDate(c.cheque_date)) : dash; } },
    { key: 'amount', label: tx('Amount'), prio: 3, sort: 'amount', num: true, w: 130, html: true, cell: function (c) { return esc(bkMoneyShown(c.amount_minor, c.currency)); } },
    { key: 'status', label: tx('Status'), prio: 2, sort: 'status', w: 320, minw: 290, wrap: true, html: true, /* room for the word and two steps: the cell is repainted in place after a press, its column is not measured again */ tid: function (c) { return 'chq-steps-' + c.payment_id; }, cell: function (c) { return bkChequeStepsHTML(c); } }
  ];
}
/* the sort choices of the cheques grid (dated, party, cheque no, amount, status) */
function bkChequeSorts() {
  var by = function (g) { return function (a, b) { return String(g(a)).localeCompare(String(g(b)), undefined, { numeric: true }); }; };
  return [
    { key: 'dated', label: tx('Dated'), cmp: by(function (c) { return c.cheque_date || ''; }) },
    { key: 'party', label: tx('Party'), cmp: by(function (c) { return c.name; }) },
    { key: 'cheque', label: tx('Cheque'), cmp: by(function (c) { return c.cheque_no; }) },
    { key: 'amount', label: tx('Amount'), cmp: function (first, second) { return CBMoney.compareMinor(first.amount_minor, second.amount_minor, bkCur(), { blank: 'zero' }); } },
    { key: 'status', label: tx('Status'), cmp: by(function (c) { return c.status; }) }
  ];
}
/* the status filter of the cheques grid: every status the cheque words name */
function bkChequeFilters() {
  return [{
    key: 'status', label: tx('Status'), all: tx('Every status'),
    options: Object.keys(BK_CHQ_WORD).map(function (item) { return { v: item, label: tx(BK_CHQ_WORD[item]) }; }),
    match: function (c, v) { return c.status === v; }
  }];
}
/* a cheque's next level: the party's bills (the statement route, read once on the first open) */
function bkChequeBillsNext(cheque) {
  return (
    '<div data-testid="chq-next-' + esc(cheque.payment_id) + '"><div style="color:var(--grey);font-size:var(--fs-1);text-transform:uppercase;padding:2px 0">' + esc(tx('Bills')) + '</div>' +
    (cheque.party_id ? bkPartyBillsHTML(cheque.party_id, 'cheques', cheque.currency || BK.duesCur) : '') + '</div>'
  );
}
/* the Cheques tab: held cheques grouped by what happens next */
async function bkChequesView(body) {
  try {
    await bkChequesLoad();
    body.innerHTML = '<div id="chq_out" data-testid="chq_out" style="color:var(--warn-2);font-size:var(--fs-1);margin-bottom:6px"></div><div id="bkl_cheques" data-testid="cheques-list"></div>';
    CBList.mount(document.getElementById('bkl_cheques'), {
      key: 'cheques',
      t: tx,
      rows: bkChequeList,
      id: function (c) { return c.payment_id; },
      defaultCols: 'top3', columns: bkChequeCols(),
      rowTid: function (c) { return 'chq-' + c.payment_id; },
      search: function (c) { return [c.name, c.cheque_no, c.cheque_bank, c.status, bkPlainMinor(c.amount_minor, c.currency)].join(' '); },
      sorts: bkChequeSorts(),
      filters: bkChequeFilters(),
      next: bkChequeBillsNext,
      empty: { title: tx('No cheques held'), actionLabel: txf('Open {name}', { name: tx('Dues') }), run: function () { bkTab('receivables', true); } } /* a cheque is recorded where money is received */
    });
  } catch (e) {
    body.innerHTML = bkErr(e);
  }
}

/** the cheque's next step sent; a clearing that settles a bill entered twice is asked first → false when the person says no */
async function bkChequeSend(id, to, acknowledge) {
  try {
    await api('booksChequeStep', { params: { id: id }, body: acknowledge ? { status: to, acknowledge: acknowledge } : { status: to } });
    return true;
  } catch (failure) {
    var asked = failure && failure.status === 409 && failure.data && failure.data.warnings;
    if (acknowledge || !asked || !asked.length) throw failure;
    var yes = await new Promise(function (resolve) {
      CBConfirm(tx('Seems duplicated'), esc(asked.map(function (one) { return one.words; }).join(' ')), tx('Pay anyway'), function () { resolve(true); }, false, function () { resolve(false); });
    });
    return yes ? bkChequeSend(id, to, asked.map(function (one) { return one.code; })) : false;
  }
}
