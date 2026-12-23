/* cap-books-taccount.js — any ledger as a T-account (the auditor's "T table", 23 Dec 2026): debit lines on the left, credit lines on the right, the balance carried down and brought down.
 * ID        BKS030
 * OWNER     cb-accounting
 * RISK      none (display only: every figure is the server's; nothing is posted, no route is added)
 * CARD      14-accounting/books
 * OWNS      bkTSplit (a ledger read split into its two sides, pure) · bkTHTML (the T) · bkTPaint (read every page, draw) · bkTPair (a contra: the entry's other account beside it) · bkSwitchHTML (the one row-of-words switch) · bkTShow / bkTView (the Ledgers switch)
 * CALLED BY cap-books.js bkLgHeadSlot (the switch) and bkLtOpen (the host); cap-daybook-view.js (the same switch row); loaded by accounts-start.js
 * FLOW      switch to T-account → bkDrillReadAll(account, from, to) (the SAME read the Statement view makes, every page) → bkTSplit → bkTHTML; a line opens its entry (openChitSheet); a contra line offers "Show the other side"
 * ⭐ NOTHING IS RECOMPUTED: b/d is the read's opening_minor, c/d its closing_minor, each line its own dr_minor / cr_minor. The ONLY sums are the two side totals (CBMoney.sumMinor); when they differ the T says so in words and shows no made-up balancing figure.
 */
'use strict';
var BK_T_KEY = 'cb.lg.viewas';
/** the two sides of a ledger read: { debit: [{ line, minor }], credit: [...], opening: { side, minor }, closing: { side, minor }, totals: { debit, credit }, balanced }; a debit is never on the right */
function bkTSplit(reply, currency) {
  var money = window.CBMoney,
    lines = (reply && reply.lines) || [],
    opening = Number((reply && reply.opening_minor) || 0),
    closing = Number((reply && reply.closing_minor) || 0),
    debit = lines.filter(function (line) { return Number(line.dr_minor) > 0; }).map(function (line) { return { line: line, minor: Number(line.dr_minor) }; }), /* sum-ok: only the sign of the server's figure picks the side, nothing is added */
    credit = lines.filter(function (line) { return Number(line.cr_minor) > 0; }).map(function (line) { return { line: line, minor: Number(line.cr_minor) }; }); /* sum-ok: only the sign of the server's figure picks the side, nothing is added */
  var open = { side: opening >= 0 ? 'debit' : 'credit', minor: Math.abs(opening) }, /* sum-ok: only the sign of the server's figure picks the side, nothing is added */
    close = { side: closing >= 0 ? 'debit' : 'credit', minor: Math.abs(closing) }; /* sum-ok: the sign picks the side; c/d sits on the LIGHTER side, opposite the balance's own */
  var carriedDown = { side: close.side === 'debit' ? 'credit' : 'debit', minor: close.minor };
  var pick = function (item) { return item.minor; };
  var sideTotal = function (side, rows) {
    var extra = [];
    if (open.side === side && open.minor) extra.push({ minor: open.minor });
    if (carriedDown.side === side && carriedDown.minor) extra.push({ minor: carriedDown.minor });
    return money.sumMinor(rows.concat(extra), currency, pick); /* sum-ok: the side total of the T, the one sum here; the lines and b/d, c/d are the server's own figures */
  };
  /* sum-ok: the two side totals below are the only sums */
  var totals = { debit: sideTotal('debit', debit), credit: sideTotal('credit', credit) };
  return { debit: debit, credit: credit, opening: open, closing: close, carriedDown: carriedDown, totals: totals, balanced: money.compareMinor(totals.debit, totals.credit, currency) === 0 }; /* sum-ok: only the sign of the server's figure picks the side, nothing is added */
}
/** one line of a side: date, the other account (the ledger's own Details words) with its entry number, the amount; a press opens the entry */
function bkTLineHTML(item, index, side, mark) {
  var line = item.line, other = bkLgOtherWords(line) || bkEntryHeadWord(line), no = line.entry_no || line.ref || '',
    open = line.source_chit_id ? ' style="cursor:pointer" onclick="openChitSheet(\'' + escJs(line.source_chit_id) + '\')"' : '';
  return '<div class="tac-row' + (mark && mark === line.entry_id ? ' hit' : '') + '"' + open + ' data-testid="tac-' + side + '-' + index + '"><span class="tac-d">' + esc(bkDate(line.date)) + '</span><span class="tac-w">' + esc(other) + (no ? ' <small class="mono">' + esc(no) + '</small>' : '') + bkTContraHTML(line) + '</span><b class="num">' + esc(item.amount) + '</b></div>';
}
/** a line between two bank or cash accounts is a contra: it offers the other side beside it (a split has no single other account, so none is offered) */
function bkTContraHTML(line) {
  var other = line.other;
  if (!other || other.code == null || !BK_CASHBANK.test(String(other.code)) || !BK_CASHBANK.test(String((BK.lt.sel || {}).code || ''))) return '';
  return ' <span class="cbl-chip">' + esc(tx('contra')) + '</span> <a data-cbsid="SCR013-B01" href="#" role="button" class="tac-go" data-testid="tac-other" onclick="event.stopPropagation();bkTPair(\'' + escJs(other.code) + '\',\'' + escJs(line.entry_id) + '\');return false">' + esc(tx('Show the other side')) + '</a>';
}
/** the T for one split: the account's name over the two sides, the totals under a rule, the balance brought down under the double rule; a mismatch is said in words, never balanced with a made-up figure */
function bkTHTML(reply, split, currency, testId, mark) {
  var show = function (minor) { return bkMoney(minor, currency); },
    carried = function (side, word) { return split[word === 'bd' ? 'opening' : 'carriedDown'].side === side && split[word === 'bd' ? 'opening' : 'carriedDown'].minor; };
  var rows = function (side) {
    var list = split[side].map(function (item, index) { return bkTLineHTML(Object.assign({ amount: show(item.minor) }, item), index, side, mark); }).join('');
    var head = carried(side, 'bd') ? '<div class="tac-row" data-testid="tac-bd-' + side + '"><span class="tac-d">' + esc(bkDate(reply.from)) + '</span><span class="tac-w"><b>' + esc(tx('Balance b/d')) + '</b></span><b class="num">' + esc(show(split.opening.minor)) + '</b></div>' : '';
    var foot = carried(side, 'cd') ? '<div class="tac-row tac-carry" data-testid="tac-cd-' + side + '"><span class="tac-d">' + esc(bkDate(reply.to)) + '</span><span class="tac-w"><i>' + esc(tx('Balance c/d')) + '</i></span><b class="num">' + esc(show(split.carriedDown.minor)) + '</b></div>' : '';
    return head + list + foot;
  };
  var under = function (side) {
    return split.closing.side === side && split.closing.minor ? '<div class="tac-row" data-testid="tac-bd2-' + side + '"><span class="tac-d">' + esc(bkDate(reply.to)) + '</span><span class="tac-w"><b>' + esc(tx('Balance b/d')) + '</b></span><b class="num">' + esc(show(split.closing.minor)) + '</b></div>' : '';
  };
  var side = function (name, word) {
    return '<div class="tac-side"><div class="tac-cap">' + esc(tx(word)) + '</div>' + rows(name) + '<div class="tac-tot" data-testid="tac-total-' + name + '"><span>' + esc(tx('Total')) + '</span><b class="num">' + esc(show(split.totals[name])) + '</b></div>' + under(name) + '</div>';
  };
  var account = reply.account || {};
  return '<div class="tac" data-testid="' + testId + '"><div class="tac-head"><span>' + esc(tx('Dr')) + '</span><b>' + esc((account.code || '') + ' ' + (account.name || '')) + '</b><span>' + esc(tx('Cr')) + '</span></div><div class="tac-sides">' + side('debit', 'Debit · money in') + side('credit', 'Credit · money out') + '</div>' +
    (split.balanced ? '' : '<div class="tac-bad pe-bad" data-testid="tac-mismatch">' + esc(txf('The two sides do not agree: debit {dr}, credit {cr}. The books are not changed; tell your accountant.', { dr: show(split.totals.debit), cr: show(split.totals.credit) })) + '</div>') + '</div>';
}
/** read every page of the ledger for the period and draw the T in the host; a failed read says so in words */
async function bkTPaint(host, code, mark, testId) {
  host.innerHTML = '<span style="color:var(--grey)">' + esc(tx('Reading the entries…')) + '</span>';
  try {
    var range = bkRange('lg'), reply = await bkDrillReadAll(code, range.from, range.to), currency = reply.currency;
    reply.from = range.from; reply.to = range.to;
    host.innerHTML = bkTHTML(reply, bkTSplit(reply, currency), currency, testId || 'tac', mark);
    host.__tReply = reply;
  } catch (failure) {
    host.innerHTML = '<span class="pe-bad" data-testid="tac-failed">' + esc(bkErr(failure)) + '</span>';
  }
}
/** the contra: the entry's other account opens beside (stacked on a phone) with one sentence in words */
function bkTPair(code, entryId) {
  var host = document.getElementById('lg_t');
  if (!host) return;
  var pair = document.getElementById('lg_t2') || host.appendChild(Object.assign(document.createElement('div'), { id: 'lg_t2', className: 'tac-pair' }));
  pair.innerHTML = '<p class="tac-say" data-testid="tac-say">' + esc(tx('Money left one of your accounts and arrived in the other: one entry, two lines. Each side of the entry is shown on its own account.')) + '</p><div id="lg_t2b"></div>';
  bkTPaint(document.getElementById('lg_t2b'), code, entryId, 'tac-other');
}
/** the Ledgers head's switch, '' on a party's statement (which has no T) */
function bkTSlotHTML() {
  return bkSwitchHTML(BK_LG_VIEWS, bkTView(), 'bkTShow', 'lg-view');
}
/** the switch joins the ledger head's own slot (the title row), once: BK.slotWho is the hook the head calls after it fills its slot; a party's statement gets none */
function bkTWire() {
  if (bkTWire.done) return;
  bkTWire.done = true;
  var prior = BK.slotWho;
  BK.slotWho = function (slotNode) {
    if (typeof prior === 'function') prior(slotNode);
    if (BK.lt.sel && !BK.lt.sel.party) slotNode.insertAdjacentHTML('afterbegin', bkTSlotHTML());
  };
}
/** the one row-of-words switch (the bank hub's tab row look: .bht-tabs / .bht-tab in bank-hub.css); items [[key, words]], the press calls fnName(key) */
function bkSwitchHTML(items, current, fnName, testId) {
  return '<div class="bht-tabs vsw" role="tablist" data-testid="' + testId + '">' + items.map(function (one) {
    var on = current === one[0];
    return '<button data-cbsid="BKS014-B93" type="button" role="tab" aria-selected="' + on + '" class="bht-tab' + (on ? ' on' : '') + '" data-testid="' + testId + '-' + one[0] + '" data-key="' + esc(one[0]) + '" onclick="' + escJs(fnName) + '(this.dataset.key)">' + esc(tx(one[1])) + '</button>';
  }).join('') + '</div>';
}
var BK_LG_VIEWS = [['S', 'Statement'], ['T', 'T-account']];
/** the Ledgers view this person last chose (this device): S, the Statement, until they pick the T */
function bkTView() {
  return cbStoreRead(BK_T_KEY, 'S', { where: 't-account' }) === 'T' ? 'T' : 'S';
}
/** the Ledgers switch: the statement grid or the T; the T draws from the same read the statement makes */
function bkTShow(view) {
  try { window.localStorage.setItem(BK_T_KEY, view); } catch (failure) { if (window.cbQuiet) window.cbQuiet('t-account: the choice could not be saved', failure); }
  bkTApply();
  Array.prototype.forEach.call(document.querySelectorAll('[data-testid="lg-view"]'), function (row) { row.outerHTML = bkTSlotHTML(); });
}
/** show the host the view asks for (a party's statement never has a T) */
function bkTApply() {
  var grid = document.getElementById('lg_out'), pager = document.getElementById('lg_pager'), host = document.getElementById('lg_t'), selection = BK.lt.sel;
  if (!host || !selection || selection.party) return;
  var tview = bkTView() === 'T';
  if (grid) grid.style.display = tview ? 'none' : ''; /* not the hidden attribute: the list's own display rule would win over it */
  if (pager) pager.style.display = tview ? 'none' : '';
  host.hidden = !tview;
  if (!tview) return;
  document.getElementById('lg_t0').innerHTML = '<b class="tac-title">' + esc(bkLtTitle()) + '</b>' + bkTSlotHTML(); /* the T's own title row: the grid's head is hidden with the grid */
  bkTPaint(document.getElementById('lg_t1'), selection.code);
}
