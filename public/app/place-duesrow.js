/* app/place-duesrow.js — DUES ON ONE LINE, switch word "duesrow": who owes you and whom you owe, four figures, one list; a press on a line opens its bills with what can be done.
 * OWNS      window.CBDuesRow { paint } and the page under .duesrow (app/place-duesrow.css). It stands where Dues, Receivables and Payables stand; off, nothing here is fetched.
 * CALLED BY app/books-places.js (fetched only when the word is on; CBPlaces.add('duesrow', ...) below)
 * FLOW      GET /api/books/dues?list=1&pattern=1 (every page) ──▶ app/duesrow-rows.js ──▶ the one top (CBPageTop) · figures · list | calendar | how they pay
 *           a line opened ──▶ GET /api/books/party/:id/bills ──▶ its bills. Receive / Pay, Remind and Open the bill are the old pages' own (payOpen, bkRemind, openChitSheet).
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (what a shop sees it is owed and owes)
 */
'use strict';
(function (root) {
  var rowsUnit = function () { return root.CBDuesRowRows; };
  var state = null; /* the page on show: { body, side, view, tile, filter, words, sort, month, reply, data, bills, shownAhead } */
  var FILTERS = [['', 'Everybody'], ['bills', 'Needs you'], ['disputed', 'In dispute'], ['query', 'Open question'], ['held', 'On hold'], ['overridden', 'Waits for the auditor'], ['no_tax_invoice', 'No tax invoice'], ['no_terms', 'No terms'], ['overdue', 'Late']];
  var SUPPLIER_ONLY_NOT = { query: 1 };
  var AGE_BANDS = { not_due: ['not_due'], d0_30: ['d0_30'], d31_60: ['d31_60'], over60: ['d61_90', 'd90_plus'] };

  function moneyCell(minor) { return minor == null ? '—' : esc(bkMoney(minor, state.data.currency)); }
  function dayWords(value) { return value ? esc(shopDay(value, 'short')) : '—'; }
  function onSuppliers() { return state.side === 'pay'; }
  /** the views a side has: the calendar needs each bill's due day (the server sends it for suppliers only); how they pay is the customers' */
  function views() { return onSuppliers() ? [['list', 'List'], ['calendar', 'Calendar']] : [['list', 'List'], ['pattern', 'How they pay']]; }
  /** a seat the server gives no supplier list (hidden amounts, or customers only) is not offered that side; its Payables address shows today's page */
  function sides() {
    var own = [['rcv', 'Customers owe you']];
    return state.data.payList ? own.concat([['pay', 'You owe suppliers']]) : own;
  }
  /* ── the one top (CBPageTop): whose, filter and view left; Find; Download, Enlarge and the new-document button right ── */
  function menu(key, label, list, value, more) {
    var options = list.map(function (one) { return [one[0], tx(one[1])]; });
    return Object.assign({ key: key, label: tx(label), value: value, options: options, testid: 'duesrow-' + key, plain: true }, more);
  }
  /** the add button: the door of a new sales invoice, or of a new bill on the suppliers' side */
  function addDoor() {
    if (typeof CBBooksStart === 'undefined') return null;
    var kind = onSuppliers() ? 'supplier_bill' : 'sale_invoice', tab = onSuppliers() ? 'payables' : 'receivables';
    return { words: '+ ' + tx(onSuppliers() ? 'New bill' : 'New sales invoice'), testid: 'en-door-' + kind, press: function () { CBBooksStart.docOpen(kind, tab); } };
  }
  function headSpec() {
    var filters = FILTERS.filter(function (one) { return !(onSuppliers() && SUPPLIER_ONLY_NOT[one[0]]); });
    var said = sides().filter(function (one) { return one[0] === state.side; })[0];
    return {
      id: 'duesrow', pick: picked, large: tx('Dues'), add: addDoor(),
      menus: [menu('side', 'Whose', sides(), state.side, { said: tx(said[1]) }), menu('filter', 'Filter', filters, state.filter, { code: 'BKS001-S01' }), menu('view', 'View', views(), state.view)],
      find: { said: tx('Search'), value: state.words, testid: 'duesrow-search', code: 'BKS001-I02', typed: function (words) { state.words = words; paintList(); } },
      menusRight: [{ key: 'get', label: tx('Download'), value: '', said: tx('Download'), options: [['csv', tx('CSV file (Excel opens it)')], ['print', tx('Print')]], testid: 'duesrow-down', plain: true }]
    };
  }
  /** the line stands on the title's own line, as on every list page (a phone: + New top right, the rest wraps under) */
  function drawHead() {
    var page = state.body.querySelector('.duesrow');
    var place = bkTitleMore() || page.querySelector('.dr-here');
    root.CBPageTop.head(place, state.body, headSpec());
  }
  function picked(key, value) {
    if (key === 'get') return download(value);
    if (key === 'side') { setSide(value); return paintPage(); }
    state[key] = value;
    drawHead();
    paintList();
  }
  function rowsOnScreen() {
    return rowsUnit().shown(state.data[state.side], { side: state.side, tile: state.tile, filter: state.filter, words: state.words, sort: state.sort }, state.data.currency, state.data.payList);
  }
  function tileList() {
    var totals = onSuppliers() ? (state.data.payList || {}).tiles : state.data.totals;
    return rowsUnit().tiles(state.side, state.data[state.side], totals, state.data.currency, state.data.payList);
  }
  function tilesHTML() {
    var who = onSuppliers() ? ['{n} supplier', '{n} suppliers'] : ['{n} customer', '{n} customers'];
    var tiles = tileList(); if (!tiles.some(function (tile) { return tile.count || Number(tile.minor); })) return ''; /* nothing owed: the list says so once, no row of empty tiles */
    return root.CBTileList.tilesHTML(tiles.map(function (tile) {
      return { key: tile.key, label: tx(tile.words), amount: Number(tile.minor) ? bkMoney(tile.minor, state.data.currency) : '–', count: tile.count ? txn(who[0], who[1], tile.count, { n: tile.count }) : Number(tile.minor) ? '' : tx('nothing') };
    }), state.tile);
  }
  function lateWords(row) {
    if (row.unaged) return esc(tx('not known'));
    if (state.tile === 'not_due') return esc(tx('not due'));
    if (row.days) return '<b class="dr-late">' + esc(String(row.days)) + '</b>';
    return row.due ? esc(txf('due {day}', { day: shopDay(row.due, 'short') })) : '—';
  }
  /** what stands beside a name, the old list's own: a foreign balance, and that this party is also on the other side */
  function besideName(id) {
    var party = root.BK.dues && root.BK.dues[id];
    if (!party) return '';
    return bkDuesForeign(party) + (party.side === 'both' ? ' <span class="dr-note">· ' + esc(tx(onSuppliers() ? 'also customer' : 'also supplier')) + '</span>' : '');
  }
  /** a line's name: what it is called, a foreign balance, and whether the party is on the other side too */
  function nameWords(row) { return esc(bkPartyLabel(row.id, row.name) || tx('Unnamed party')) + besideName(row.id); }
  /** one column of the shared list; the total line fills only its name and amount */
  function column(key, words, more, cell) {
    return Object.assign({ key: key, label: tx(words), html: true, sort: true, value: function (row) { return row[key]; }, cell: function (row) { return row._total && !more.totalled ? '' : cell(row); } }, more);
  }
  function amountOwed(row) { return row._total ? '<span data-testid="duesrow-total">' + moneyCell(row.owed) + '</span>' : moneyCell(row.owed); }
  function leftCell(row) { var short = row.after != null && row.after < 0; /* sum-ok: a sign only */ return short ? '<span class="dr-late">' + moneyCell(row.after) + '</span> <span class="dr-flag">' + esc(tx('More than you have')) + '</span>' : moneyCell(row.after); }
  function columns() {
    var name = column('name', onSuppliers() ? 'Supplier' : 'Customer', { prio: 1, w: 220, stretch: true, totalled: true }, function (row) { return row._total ? esc(row.name) : nameWords(row); });
    var owed = column('owed', onSuppliers() ? 'You owe' : 'Owed', { prio: 2, num: true, w: 130, totalled: true }, amountOwed);
    if (!onSuppliers()) return [name, owed, column('days', 'Days late', { prio: 3, num: true, w: 110, tid: function (row) { return 'duesrow-days-' + row.id; } }, lateWords)];
    return [name, owed, column('due', 'Due', { prio: 3, num: true, w: 110 }, function (row) { return dayWords(row.due); }), column('after', 'Left after it', { prio: 4, num: true, w: 200, keep: true /* the warning stands in it: never left out for width */ }, leftCell)];
  }
  /** the suppliers side whose paid amounts this login may not see */
  function costHidden() { return !!(onSuppliers() && state.data.payList && state.data.payList.cost_hidden); }
  function listHTML(rows) {
    if (costHidden()) return '<p class="dr-empty" data-testid="duesrow-empty">' + esc(root.CBPlaces.paidHiddenWords()) + '</p>';
    var narrowed = state.tile || state.filter || state.words, note = '';
    if (!narrowed && rowsUnit().apart(state.data[state.side], tileList(), state.data.currency)) note = '<p class="dr-note" data-testid="duesrow-apart">' + esc(tx('The lines do not add up to the figures above.')) + '</p>';
    if (!rows.length) return note || '<p class="dr-empty" data-testid="duesrow-empty">' + esc(tx(narrowed ? 'Nothing matches' : onSuppliers() ? 'You owe nobody' : 'Nobody owes you money')) + '</p>';
    return note + '<div data-testid="duesrow-list"></div>';
  }
  /** the lines are the shared list's: its own sort heads, column widths and opening; the total stands last */
  function mountList(host, rows) {
    if (!host || !root.CBList) return;
    if (root.CBOpenBox) { root.CBOpenBox.injectCss(); host.classList.add('cbo-list'); } /* W2-57: an opened line is THE one open box of Accounts */
    var who = onSuppliers() ? ['{n} supplier', '{n} suppliers'] : ['{n} customer', '{n} customers'];
    var total = { _total: true, id: '_total', name: txn(who[0], who[1], rows.length, { n: rows.length }), owed: rowsUnit().totalOf(rows, tileList(), state, state.data.currency) };
    root.CBList.mount(host, { key: 'duesrow-' + state.side, t: tx, rows: rows.concat(total), id: function (row) { return row.id; }, rowTid: function (row) { return 'dues-' + row.id; },
      tools: { search: false, csv: false } /* the page's head has the one search (name, number, bill, amount, day) and the one Download */, sortMark: root.CBPageTop.sortMark,
      columns: columns(), defaultCols: columns().map(function (c) { return c.key; }) /* every column of this short list: the shared default is the first three */, next: function (row) { return row._total ? '' : openHTML(row); } });
  }
  /* ── an opened line: its bills, then what can be done ── */
  function actionsHTML(row) {
    var kind = onSuppliers() ? 'supplier' : 'customer', said = '<button type="button" class="act" data-cbsid="CMP042-B01"' + bkMountAttribute('CMP042') + ' data-pay="' + kind + '" data-id="' + esc(row.id) + '" data-testid="dues-pay-' + esc(row.id) + '">' + esc(tx(row.verb || (onSuppliers() ? 'Pay' : 'Receive'))) + '</button>';
    var late = !onSuppliers() && row.days && (typeof bkMayRemind !== 'function' || bkMayRemind());
    var ledger = '<button data-cbsid="BKS001-B16" type="button" data-ledger="' + esc(row.id) + '" data-testid="duesrow-ledger-' + esc(row.id) + '">' + esc(tx('All entries')) + '</button>';
    if (late) said += '<button type="button" data-cbsid="CMP042-B03"' + bkMountAttribute('CMP042') + ' data-remind="' + esc(row.id) + '" data-testid="dues-remind-' + esc(row.id) + '">' + esc(tx('Remind')) + '</button>';
    return '<div class="dr-acts">' + said + ledger + '</div>';
  }
  function billDoor(bill, partyId) {
    if (bill.chit_id && typeof openChitSheet === 'function') return '<button data-cbsid="BKS001-B17" type="button" data-bill="' + esc(bill.chit_id) + '" data-testid="bill-open-' + esc(bill.ref) + '">' + esc(tx('Open the bill')) + '</button>';
    return '<button data-cbsid="BKS001-B18" type="button" data-ledger="' + esc(partyId) + '" data-testid="bill-ledger-' + esc(bill.ref) + '">' + esc(tx('Open in Ledgers')) + '</button>';
  }
  /** why a bill needs a person, its one fix, and the reviewer's mark: the old bills table's own words and buttons */
  function billExtras(bill, partyId) {
    var said = bill.why && BK_NEED[bill.why] ? ' <span class="dr-flag"' + bkNeedRule(bill.why) + '>' + esc(tx(BK_NEED[bill.why][0])) + '</span>' : '';
    if (bill.why && bill.action !== 'pay') said += ' ' + bkNeedAction(partyId, bill, onSuppliers() ? 'supplier' : 'customer');
    var marks = bkMarkControl();
    return said + (marks && bill.entry_id && marks.row(bill.entry_id) ? ' ' + marks.chip(bill.entry_id) : '');
  }
  function nextWords(next) {
    if (next.step === 'wait') return txf('Next: wait until {day}', { day: shopDay(next.day, 'short') });
    return tx(next.step === 'call' ? 'Next: call' : 'Next: remind');
  }
  /** the last word with a customer, what they promised and the next step (none is sent to an auditor or a firm) */
  function followWords(row) {
    var said = [];
    if (row.contact) said.push(txf({ call: 'Called {day}', message: 'Message sent {day}', visit: 'Visited {day}' }[row.contact.kind] || '{day}', { day: shopDay(row.contact.day, 'short') }));
    if (row.promise) said.push(txf('Promised {amount} by {day}', { amount: bkMoney(row.promise.amount_minor, state.data.currency), day: shopDay(row.promise.day, 'short') }));
    if (row.next && row.next.step) said.push(nextWords(row.next));
    var notes = root.BK.dues && root.BK.dues[row.id] ? bkDuesNotes(root.BK.dues[row.id], state.data.currency) : '';
    return (said.length ? '<p class="dr-note" data-testid="duesrow-follow">' + esc(said.join(' · ')) + '</p>' : '') + (notes ? '<div class="cbl-nstrip">' + notes + '</div>' : '');
  }
  /** two bills under one number: the same press as on the party's page, which opens the pair; after an answer the line's bills are read again */
  function twinPress(bill, partyId) {
    var page = { ans: state.bills[partyId], reread: function () { delete state.bills[partyId]; paintList(); } };
    return typeof bkTwinCell === 'function' ? bkTwinCell(partyId, bill, page, state.data.currency) : '';
  }
  function billHTML(bill, partyId) {
    var shown = bkMarkedNo(bill), number = shown && !cbIsRawId(shown) ? shown : '';
    var said = (number ? txf('Bill {no}', { no: number }) : tx('Bill')) + (bill.date ? ' · ' + shopDay(bill.date, 'short') : '') + (bill.due_date ? ' · ' + txf('due {day}', { day: shopDay(bill.due_date, 'short') }) : '') + (bill.no_terms ? ', ' + tx('no terms set') : '');
    var late = bill.no_terms ? '' : bill.days_overdue > 0 ? bkLateWords(bill) : bill.days_overdue === 0 ? tx('due today') : tx('not due'); /* sum-ok: a count of days, the server's */
    return '<li><span>' + esc(said) + twinPress(bill, partyId) + '</span><span class="dr-n">' + moneyCell(bill.owed_minor) + bkFromAccountHTML(bill.from_account_minor, state.data.currency) + '</span><span>' + esc(late) + '</span><span>' + billDoor(bill, partyId) + billExtras(bill, partyId) + '</span></li>';
  }
  function openHTML(row) {
    var held = state.bills[row.id];
    if (!held) { readBills(row.id); return '<p role="status">' + esc(tx('Reading the bills…')) + '</p>' + actionsHTML(row); }
    if (held.failure) return scrErr(held.failure, tx('the open bills'), 'CBDuesRow.retry()') + actionsHTML(row);
    var wanted = !onSuppliers() && state.tile ? AGE_BANDS[state.tile] : null;
    var bills = held.bills.filter(function (bill) { return !wanted || wanted.indexOf(bill.band) >= 0; });
    var more = held.total > held.bills.length ? '<p class="dr-note">' + esc(txf('Showing {n} of {m} bills', { n: held.bills.length, m: held.total })) + '</p>' : '';
    return followWords(row) + '<ul class="dr-bills" data-testid="duesrow-bills">' + bills.map(function (bill) { return billHTML(bill, row.id); }).join('') + '</ul>' + more + actionsHTML(row);
  }
  /** one party's open bills, read once while its line is open */
  async function readBills(id) {
    var mine = state;
    if (mine.reading[id]) return;
    mine.reading[id] = true;
    try {
      var reply = await api('booksPartyBills', { params: { id: id }, query: { side: onSuppliers() ? 'supplier' : 'customer', tab: 'open', sort: 'due', dir: 'asc', limit: 100 } });
      mine.bills[id] = { bills: reply.bills || [], total: Number(reply.total) || 0 };
      bkPbIngestMarks(reply);
      bkPbOf(id).ans = reply; /* the old bill buttons (Attach · Release · Answer) find their bill here */
    } catch (failure) {
      /* a seat that may not read bills (the auditor's) is not told something broke: the line opens to its actions */
      mine.bills[id] = { bills: [], total: 0, failure: failure && failure.status !== 403 ? failure : null };
      console.warn('duesrow: the bills of one line were not read', failure);
    }
    mine.reading[id] = false;
    if (state === mine) paintList();
  }
  /* ── the two other views ── */
  function calendarHTML() {
    var month = state.month, first = new Date(month + '-01T00:00:00Z'), found = rowsUnit().days(state.data.payList, month, state.data.currency);
    var lead = (first.getUTCDay() + 6) % 7, last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    var names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (name) { return '<b>' + esc(tx(name)) + '</b>'; }).join('');
    var cells = '';
    for (var n = 1; n <= last; n++) {
      var key = month + '-' + String(n).padStart(2, '0'), dayDue = found[key];
      cells += '<div class="dr-day' + (dayDue ? ' dr-has' : '') + '" data-testid="duesrow-day-' + key + '"><span>' + n + '</span>' + (dayDue ? '<strong>' + moneyCell(dayDue.minor) + '</strong><small>' + esc(txn('{n} bill', '{n} bills', dayDue.count, { n: dayDue.count })) + '</small>' : '') + '</div>';
    }
    return '<div class="dr-month"><button data-cbsid="BKS001-B19" type="button" data-month="-1" title="' + esc(tx('Previous')) + '" aria-label="' + esc(tx('Previous')) + '">‹</button><h3>' + esc(shopDay(month + '-01', 'full').replace(/^0?1 /, '')) + '</h3><button data-cbsid="BKS001-B20" type="button" data-month="1" title="' + esc(tx('Next')) + '" aria-label="' + esc(tx('Next')) + '">›</button></div>' +
      '<div class="dr-cal">' + names + '<i></i>'.repeat(lead) + cells + '</div>';
  }
  /** how they pay is one row per customer: the shared list, with the columns the Receivables page already gives it (payPatternCols) */
  function patternHTML() { return '<div data-testid="duesrow-pattern"></div>'; }
  function mountPattern(host, rows) {
    if (!host || !root.CBList) return;
    var shaped = rows.map(function (row) { return { party_id: row.id, name: row.name, balance_minor: row.owed, pattern: row.pattern || {} }; });
    root.CBList.mount(host, { key: 'duesrow-pattern', t: tx, rows: shaped, id: function (row) { return row.party_id; }, rowTid: function (row) { return 'duesrow-pattern-' + row.party_id; },
      sortMark: root.CBPageTop.sortMark, columns: payPatternCols(state.data.currency), defaultCols: payPatternCols(state.data.currency).map(function (c) { return c.key; }), empty: payPatternEmpty() });
  }
  /* ── the lines under the list: what is not in the figures, said ── */
  function aheadHTML() {
    var ahead = state.data.aheads[state.side];
    if (!ahead) return '';
    var said = txf(onSuppliers() ? 'Paid ahead to a supplier: {amount}, not taken off here.' : 'Paid ahead by a customer: {amount}, not taken off here.', { amount: bkMoney(ahead.minor, state.data.currency) });
    var list = !state.shownAhead ? '' : '<ul class="dr-bills">' + ahead.parties.map(function (row) {
      return '<li><span>' + esc(row.name || tx('Unnamed party')) + '</span><span class="dr-n">' + moneyCell(Math.abs(Number(row.balance_minor))) + '</span><span></span><span><button data-cbsid="BKS001-B22" type="button" data-pay="' + (bkDuesAdvance(row) ? 'supplier' : 'customer') + '" data-id="' + esc(row.party_id) + '">' + esc(tx(bkDuesAdvance(row) ? 'Get back' : 'Adjust')) + '</button></span></li>';
    }).join('') + '</ul>';
    return '<p class="dr-note" data-testid="duesrow-ahead">' + esc(said) + ' <button data-cbsid="BKS001-B23" type="button" class="dr-name" data-ahead aria-expanded="' + !!state.shownAhead + '">' + esc(tx('Show')) + '</button></p>' + list;
  }
  /** what "Left after it" takes off and what it does not, said only where that column stands (the list) */
  function leftOutWords(list) { return state.view === 'list' && list.cheques_counted === true ? ' ' + CBPlaces.leftAfterWords() : ''; }
  function footHTML() {
    var list = state.data.payList, said = [];
    if (!onSuppliers()) return aheadHTML();
    if (list && list.money_minor != null) said.push(txf('Money today {amount}.', { amount: bkMoney(list.money_minor, state.data.currency) }) + leftOutWords(list) + (list.overdraft_words ? ' ' + list.overdraft_words : ''));
    (list && list.held || []).forEach(function (bill) { said.push(txf('{name} {bill} {amount} is in dispute, not counted above', { name: bill.name, bill: bill.bill_no || '', amount: bkMoney(bill.amount_minor, state.data.currency) })); });
    (list && list.rows || []).forEach(function (row) { if (row.kind === 'cheque') said.push(txf('Cheque {no} to {name}, {amount}, not yet paid by the bank', { no: row.cheque_no || '', name: row.name, amount: bkMoney(row.amount_minor, state.data.currency) })); });
    return said.map(function (words) { return '<p class="dr-note">' + esc(words) + '</p>'; }).join('') + aheadHTML();
  }
  function paneHTML() {
    if (state.view === 'calendar') return calendarHTML();
    var rows = rowsOnScreen();
    return state.view === 'pattern' ? patternHTML(rows) : listHTML(rows);
  }
  /** the figures above the list: none on the suppliers side before its list is read, or when this login may not see what was paid */
  function tilesNow() { return (onSuppliers() && !state.data.payList) || costHidden() ? '' : tilesHTML(); }
  /** the list, the figures and the foot again; the header line stays, so a word being typed keeps its place */
  function paintList() {
    var page = state.body.querySelector('.duesrow');
    if (!page) return;
    var pane = page.querySelector('.dr-pane'), top = pane.scrollTop, held = document.activeElement;
    var again = held && page.contains(held) && held.getAttribute && (held.getAttribute('data-tile'));
    page.querySelector('.dr-tiles').innerHTML = tilesNow();
    pane.innerHTML = paneHTML();
    mountList(pane.querySelector('[data-testid="duesrow-list"]'), rowsOnScreen());
    if (state.view === 'pattern') mountPattern(pane.querySelector('[data-testid="duesrow-pattern"]'), rowsOnScreen());
    page.querySelector('.dr-foot').innerHTML = footHTML();
    pane.scrollTop = top;
    var back = again && page.querySelector('[data-tile="' + again + '"]');
    if (back) back.focus({ preventScroll: true });
  }
  /** the top line and the empty places once; the presses are heard on the page */
  function paintPage() {
    var old = bkTitleMore();
    if (old) old.innerHTML = ''; /* another page's words must not stand beside this title */
    state.body.innerHTML = '<div class="duesrow" data-testid="duesrow-page"><div class="dr-here"></div><div class="dr-tiles cbtl-tiles" data-testid="duesrow-tiles"></div><div class="dr-pane"></div><div class="dr-foot"></div></div>';
    hear(state.body.querySelector('.duesrow'));
    drawHead();
    paintList();
    fitHeight();
  }
  /* the paid-ahead list opens under its line: Escape shuts it, through the one helper every box uses */
  var aheadExit = null;
  function offerAheadExit() {
    if (aheadExit || typeof root.CBSheetKeys === 'undefined') return;
    aheadExit = root.CBSheetKeys.exit(null, {
      open: function () { return !!(state && state.shownAhead && state.body.isConnected); },
      close: function () { state.shownAhead = false; paintList(); },
      opener: function () { return state.body.querySelector('[data-ahead]'); }
    });
  }
  function hear(box) {
    box.addEventListener('click', pressed);
  }
  /** the box that would scroll the page: the nearest one that scrolls its own content, else the window */
  function scrollerOf(node) {
    for (var at = node.parentElement; at; at = at.parentElement) if (/auto|scroll/.test(root.getComputedStyle(at).overflowY)) return at;
    return document.scrollingElement;
  }
  /** only the list scrolls: the page takes what is left of the window, less whatever still stands below it (a phone scrolls as a whole) */
  function fitHeight() {
    var page = state && state.body.querySelector('.duesrow');
    if (!page) return;
    page.style.height = '';
    if (root.innerWidth <= 700) return;
    var scroller = scrollerOf(page), height = root.innerHeight - page.getBoundingClientRect().top - 8;
    page.style.height = Math.max(240, height) + 'px';
    var over = scroller.scrollHeight - scroller.clientHeight; /* sum-ok: pixels */
    if (over > 0) page.style.height = Math.max(240, height - over) + 'px';
  }
  function download(kind) {
    if (kind === 'print') return root.print();
    if (kind !== 'csv') return;
    var heads = [tx(onSuppliers() ? 'Supplier' : 'Customer'), tx(onSuppliers() ? 'You owe' : 'Owed')].concat(onSuppliers() ? [tx('Due'), tx('Left after it')] : [tx('Days late'), tx('Due')]);
    bkSaveCsv('dues-' + (onSuppliers() ? 'suppliers' : 'customers') + '.csv', rowsUnit().asCsv(rowsOnScreen(), state.side, heads, bkCsvCell, function (minor) { return bkPlainMinor(minor, state.data.currency); }));
  }
  function payPress(button) {
    var id = button.getAttribute('data-id'), party = root.BK.dues && root.BK.dues[id];
    payOpen(button.getAttribute('data-pay'), id, String((party && party.name) || ''));
  }
  function monthStep(month, step) {
    var date = new Date(month + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + step);
    return date.toISOString().slice(0, 7);
  }
  /** one row per thing a press can be: [the attribute it carries, what it does] */
  var PRESS = [
    ['data-tile', function (el) { var key = el.getAttribute('data-tile'); state.tile = state.tile === key ? '' : key; if (state.view === 'calendar') state.view = 'list'; }],
    ['data-month', function (el) { state.month = monthStep(state.month, Number(el.getAttribute('data-month'))); }],
    ['data-ahead', function () { state.shownAhead = !state.shownAhead; offerAheadExit(); }]
  ];
  /** presses that leave the list as it is: the old pages' own doors */
  var DOORS = [
    ['data-pay', payPress],
    ['data-remind', function (el) { bkRemind(el.getAttribute('data-remind'), el); }],
    ['data-bill', function (el) { openChitSheet(el.getAttribute('data-bill')); }],
    ['data-ledger', function (el) { bkPayPatternOpen(el.getAttribute('data-ledger'), state.side); }]
  ];
  /** a press: an old page's door, or a change of what the list shows */
  function pressed(event) {
    var target = event.target.closest('button');
    var carries = function (one) { return target && target.hasAttribute(one[0]); };
    var door = DOORS.filter(carries)[0];
    if (door) return door[1](target);
    var change = PRESS.filter(carries)[0];
    if (!change) return;
    var view = state.view;
    change[1](target);
    if (state.view !== view) drawHead(); /* a figure pressed on the calendar goes back to the list */
    paintList();
  }
  function setSide(side) {
    Object.assign(state, { side: side, view: 'list', tile: '', filter: '', words: '', sort: side === 'pay' ? 'due' : 'owed', shownAhead: false, bills: {}, reading: {} });
    root.BK.duesSide = side;
  }
  /** the server sends the supplier bills in pages (pay_after = its own next): every row, so a supplier's figures are whole */
  async function restOfBills(list) {
    var rows = list.rows, next = list.next;
    while (next) {
      var part = (await api('booksDues', { query: { list: '1', limit: 1, pay_limit: 200, pay_after: next } })).pay_list;
      rows = rows.concat(part.rows);
      next = part.next;
    }
    return Object.assign({}, list, { rows: rows, next: null });
  }
  /* this page's own answer is not news to it: two reads side by side would else start each other again for ever */
  var storingOwn = false;
  function storeOwn(reply) {
    storingOwn = true;
    try { root.bkDuesStore(reply); } finally { storingOwn = false; }
  }
  /** the page still stands in the window: one that was left reads nothing more */
  function onScreen(mine) { return mine.body.isConnected && !!mine.body.querySelector('.duesrow'); }
  /** asks for one more read; asked again while one runs, exactly one follows it */
  function readAgain(mine) {
    mine.wanted = true;
    if (!mine.again) mine.again = setTimeout(function () { refresh(mine); }, 0);
  }
  /** the one dues answer as this page holds it */
  async function read() {
    var reply = await bkDuesPages(function (more) { return api('booksDues', { query: Object.assign({ list: '1', pattern: '1' }, more) }); });
    if (!reply.band_totals) throw new Error('duesrow: the server does not send the figures of this page yet'); /* the old page is shown */
    var currency = reply.currency, payList = reply.pay_list ? await restOfBills(reply.pay_list) : null;
    storeOwn(reply);
    var all = reply.parties || [], needsOf = {};
    /* every party, not only those with a balance: one whose advance cancels the bills still has bills in the four figures */
    all.map(function (row) { return bkSideHalf(row, 'supplier'); }).forEach(function (row) { needsOf[String(row.party_id)] = row.needs || {}; });
    var customerHalves = all.map(function (row) { return bkSideHalf(row, 'customer'); }).filter(function (row) { return row.side !== 'supplier'; });
    return {
      reply: reply, currency: currency, totals: reply.band_totals, payList: payList,
      rcv: rowsUnit().customers(customerHalves, currency),
      pay: rowsUnit().suppliers(payList, needsOf, currency),
      aheads: { rcv: rowsUnit().aheads(reply, 'rcv', customerHalves.filter(bkDuesCustomerCredit)), pay: rowsUnit().aheads(reply, 'pay', all.filter(bkDuesAdvance)) }
    };
  }
  /** a newer dues answer (money taken, a bill saved) reads the page again, keeping what is chosen */
  function watchBooks() {
    var store = root.bkDuesStore;
    if (store.duesRow) return;
    root.bkDuesStore = function (answer) {
      var kept = store(answer);
      if (!storingOwn && state && state.data && answer !== state.data.reply && onScreen(state)) readAgain(state);
      return kept;
    };
    root.bkDuesStore.duesRow = true;
    root.addEventListener('resize', fitHeight);
  }
  /** the same page with the newer answer; a read that fails leaves the figures as they were, and says so */
  async function refresh(mine) {
    if (state !== mine) return; /* the page was drawn anew meanwhile: that one has its own answer */
    mine.wanted = false;
    try {
      var data = await read();
      if (state !== mine || !onScreen(mine)) { mine.again = null; return; }
      mine.data = data;
      mine.bills = {};
      paintList();
    } catch (failure) {
      bkFailedRead('duesrow', failure, tx('The dues could not be read again'), {});
    }
    mine.again = null;
    if (mine.wanted && state === mine) readAgain(mine);
  }
  /** the suppliers' address of a seat the server gives no supplier list keeps the old page */
  function requireSide(data, view) {
    if (view === 'payables' && !data.payList) throw new Error('duesrow: no supplier list for this seat');
  }
  /** the page; the old addresses open their side: Payables the suppliers, Dues and Receivables the customers */
  async function paint(body, view) {
    if (!root.CBDuesRowRows || !root.CBTileList) throw new Error('duesrow: duesrow-rows.js and cb-tile-list.js are not loaded');
    body.innerHTML = '<div class="muted" role="status">' + esc(tx('Reading what is owed…')) + '</div>';
    try {
      var data = await read();
      if (!body.isConnected) return;
      requireSide(data, view);
      state = { body: body, data: data, month: String((data.reply.asOf || bkToday())).slice(0, 7) };
      setSide(view === 'payables' ? 'pay' : 'rcv');
      watchBooks();
      paintPage();
    } catch (failure) {
      if (failure && /^duesrow:/.test(failure.message || '')) throw failure;
      body.innerHTML = scrErr(failure, tx('what parties owe'), 'CBDuesRow.again()');
      root.CBDuesRow.again = function () { paint(body, view); };
    }
  }
  function retry() {
    state.bills = {};
    paintList();
  }
  root.CBDuesRow = { paint: paint, retry: retry };
  if (root.CBPlaces) root.CBPlaces.add('duesrow', paint);
})(typeof window !== 'undefined' ? window : globalThis);
