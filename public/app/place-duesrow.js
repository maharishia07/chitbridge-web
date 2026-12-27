/* app/place-duesrow.js — DUES ON ONE LINE, switch word "duesrow": who owes you and whom you owe, four figures, one list; a press on a line opens its bills with what can be done.
 * OWNS      window.CBDuesRow { paint } and the page under .duesrow (app/place-duesrow.css). It stands where Dues, Receivables and Payables stand; off, nothing here is fetched.
 * CALLED BY app/books-places.js (fetched only when the word is on; CBPlaces.add('duesrow', ...) below)
 * FLOW      GET /api/books/dues?list=1&pattern=1 (every page) ──▶ app/duesrow-rows.js ──▶ header line · figures · list | calendar | how they pay
 *           a line opened ──▶ GET /api/books/party/:id/bills ──▶ its bills. Receive / Pay, Remind and Open the bill are the old pages' own (payOpen, bkRemind, openChitSheet).
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (what a shop sees it is owed and owes)
 */
'use strict';
(function (root) {
  var rowsUnit = function () { return root.CBDuesRowRows; };
  var state = null; /* the page on show: { body, side, view, tile, filter, words, sort, open, month, reply, data, bills, shownAhead } */
  var FILTERS = [['', 'Everybody'], ['bills', 'Needs you'], ['disputed', 'In dispute'], ['query', 'Open question'], ['held', 'On hold'], ['no_tax_invoice', 'No tax invoice'], ['no_terms', 'No terms'], ['overdue', 'Late']];
  var SUPPLIER_ONLY_NOT = { query: 1 };
  var AGE_BANDS = { not_due: ['not_due'], d0_30: ['d0_30'], d31_60: ['d31_60'], over60: ['d61_90', 'd90_plus'] };

  function money(minor) { return minor == null ? '—' : esc(bkMoney(minor, state.data.currency)); }
  function dayWords(value) { return value ? esc(shopDay(value, 'short')) : '—'; }
  function onSuppliers() { return state.side === 'pay'; }
  function option(value, words, chosen) { return '<option value="' + esc(value) + '"' + (value === chosen ? ' selected' : '') + '>' + esc(tx(words)) + '</option>'; }
  function select(id, label, list, chosen) {
    return '<select class="inp" data-dr="' + id + '" data-testid="duesrow-' + id + '" aria-label="' + esc(tx(label)) + '">' + list.map(function (one) { return option(one[0], one[1], chosen); }).join('') + '</select>';
  }
  /** the views a side has: the calendar needs each bill's due day (the server sends it for suppliers only); how they pay is the customers' */
  function views() { return onSuppliers() ? [['list', 'List'], ['calendar', 'Calendar']] : [['list', 'List'], ['pattern', 'How they pay']]; }
  /** a seat the server gives no supplier list (hidden amounts, or customers only) is not offered that side; its Payables address shows today's page */
  function sides() {
    var own = [['rcv', 'Customers owe you']];
    return state.data.payList ? own.concat([['pay', 'You owe suppliers']]) : own;
  }
  function headerHTML() {
    var door = typeof CBBooksStart !== 'undefined' ? CBBooksStart.docDoor(onSuppliers() ? 'supplier_bill' : 'sale_invoice', onSuppliers() ? 'payables' : 'receivables') : '';
    return '<div class="dr-head">' +
      select('side', 'Whose', sides(), state.side) + '<span class="dr-gap"></span>' +
      '<input class="inp" type="search" data-dr="words" data-testid="duesrow-search" aria-label="' + esc(tx('Search')) + '" placeholder="' + esc(tx('Search')) + '" value="' + esc(state.words) + '">' +
      select('filter', 'Filter', FILTERS.filter(function (one) { return !(onSuppliers() && SUPPLIER_ONLY_NOT[one[0]]); }), state.filter) +
      select('view', 'View', views(), state.view) +
      select('down', 'Download', [['', 'Download'], ['csv', 'CSV'], ['print', 'Print']], '') + door + '</div>';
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
    return root.CBTileList.tilesHTML(tileList().map(function (tile) {
      return { key: tile.key, label: tx(tile.words), amount: Number(tile.minor) ? bkMoney(tile.minor, state.data.currency) : '–', count: tile.count ? txn(who[0], who[1], tile.count, { n: tile.count }) : tx('nothing') };
    }), state.tile);
  }
  function headCell(key, words, num) {
    var on = state.sort === key;
    return '<th scope="col"' + (num ? ' class="dr-n"' : '') + (on ? ' aria-sort="' + (key === 'name' || key === 'due' ? 'ascending' : 'descending') + '"' : '') + '><button type="button" class="dr-th" data-sort="' + key + '">' + esc(tx(words)) + (on ? ' ▾' : '') + '</button></th>';
  }
  function lateWords(row) {
    if (state.tile === 'not_due') return esc(tx('not due'));
    if (row.unread) return '…';
    if (row.days) return '<b class="dr-late">' + esc(String(row.days)) + '</b>';
    return row.due ? esc(txf('due {day}', { day: shopDay(row.due, 'short') })) : '—';
  }
  function lastCells(row) {
    if (!onSuppliers()) return '<td class="dr-n">' + lateWords(row) + '</td>';
    var short = row.after != null && row.after < 0; /* sum-ok: a sign only */
    return '<td class="dr-n">' + dayWords(row.due) + '</td><td class="dr-n' + (short ? ' dr-late' : '') + '">' + money(row.after) + '</td><td>' + (short ? '<span class="dr-flag">' + esc(tx('More than you have')) + '</span>' : '') + '</td>';
  }
  function lineHTML(row) {
    var open = state.open === row.id;
    return '<tr class="dr-row" data-party="' + esc(row.id) + '" data-testid="dues-' + esc(row.id) + '"><td><button type="button" class="dr-name" data-open="' + esc(row.id) + '" aria-expanded="' + open + '">' + esc(bkPartyLabel(row.id, row.name) || tx('Unnamed party')) + '</button>' + besideName(row.id) + '</td>' +
      '<td class="dr-n">' + money(row.owed) + '</td>' + lastCells(row) + '</tr>' + (open ? '<tr class="dr-open"><td colspan="' + (onSuppliers() ? 5 : 3) + '">' + openHTML(row) + '</td></tr>' : '');
  }
  /** what stands beside a name, the old list's own: a foreign balance, and that this party is also on the other side */
  function besideName(id) {
    var party = BK.dues && BK.dues[id];
    if (!party) return '';
    return bkDuesForeign(party) + (party.side === 'both' ? ' <span class="dr-note">· ' + esc(tx(onSuppliers() ? 'also customer' : 'also supplier')) + '</span>' : '');
  }
  function headsHTML() {
    if (!onSuppliers()) return headCell('name', 'Customer') + headCell('owed', 'Owed', true) + headCell('days', 'Days late', true);
    return headCell('name', 'Supplier') + headCell('owed', 'You owe', true) + headCell('due', 'Due', true) + '<th scope="col" class="dr-n">' + esc(tx('Left after it')) + '</th><th></th>';
  }
  function listHTML(rows) {
    if (!rows.length) return '<p class="dr-empty" data-testid="duesrow-empty">' + esc(tx(state.tile || state.filter || state.words ? 'Nothing matches' : onSuppliers() ? 'You owe nobody' : 'Nobody owes you money')) + '</p>';
    var heads = headsHTML();
    var who = onSuppliers() ? ['{n} supplier', '{n} suppliers'] : ['{n} customer', '{n} customers'];
    var total = rowsUnit().totalOf(rows, tileList(), state, state.data.currency);
    return '<table class="dr-table" data-testid="duesrow-list"><thead><tr>' + heads + '</tr></thead><tbody>' + rows.map(lineHTML).join('') + '</tbody><tfoot><tr><td>' + esc(txn(who[0], who[1], rows.length, { n: rows.length })) + '</td><td class="dr-n" data-testid="duesrow-total">' + money(total) + '</td><td colspan="' + (onSuppliers() ? 3 : 1) + '"></td></tr></tfoot></table>';
  }
  /* ── an opened line: its bills, then what can be done ── */
  function actionsHTML(row) {
    var kind = onSuppliers() ? 'supplier' : 'customer', said = '<button type="button" class="act" data-cbsid="CMP042-B01"' + bkMountAttribute('CMP042') + ' data-pay="' + kind + '" data-id="' + esc(row.id) + '" data-testid="dues-pay-' + esc(row.id) + '">' + esc(tx(row.verb || (onSuppliers() ? 'Pay' : 'Receive'))) + '</button>';
    var late = !onSuppliers() && row.days && (typeof bkMayRemind !== 'function' || bkMayRemind());
    var ledger = '<button type="button" data-ledger="' + esc(row.id) + '" data-testid="duesrow-ledger-' + esc(row.id) + '">' + esc(tx('All entries')) + '</button>';
    if (late) said += '<button type="button" data-cbsid="CMP042-B03"' + bkMountAttribute('CMP042') + ' data-remind="' + esc(row.id) + '" data-testid="dues-remind-' + esc(row.id) + '">' + esc(tx('Remind')) + '</button>';
    return '<div class="dr-acts">' + said + ledger + '</div>';
  }
  function billDoor(bill, partyId) {
    if (bill.chit_id && typeof openChitSheet === 'function') return '<button type="button" data-bill="' + esc(bill.chit_id) + '" data-testid="bill-open-' + esc(bill.ref) + '">' + esc(tx('Open the bill')) + '</button>';
    return '<button type="button" data-ledger="' + esc(partyId) + '" data-testid="bill-ledger-' + esc(bill.ref) + '">' + esc(tx('Open in Ledgers')) + '</button>';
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
    var notes = BK.dues && BK.dues[row.id] ? bkDuesNotes(BK.dues[row.id], state.data.currency) : '';
    return (said.length ? '<p class="dr-note" data-testid="duesrow-follow">' + esc(said.join(' · ')) + '</p>' : '') + (notes ? '<div class="cbl-nstrip">' + notes + '</div>' : '');
  }
  function billHTML(bill, partyId) {
    var number = bill.bill_no || (bill.ref && !cbIsRawId(bill.ref) ? bill.ref : '');
    var said = (number ? txf('Bill {no}', { no: number }) : tx('Bill')) + (bill.date ? ' · ' + shopDay(bill.date, 'short') : '') + (bill.due_date ? ' · ' + txf('due {day}', { day: shopDay(bill.due_date, 'short') }) : '');
    var late = bill.days_overdue > 0 ? txn('{n} day late', '{n} days late', bill.days_overdue, { n: bill.days_overdue }) : bill.days_overdue === 0 ? tx('due today') : tx('not due'); /* sum-ok: a count of days, the server's */
    return '<li><span>' + esc(said) + '</span><span class="dr-n">' + money(bill.owed_minor) + '</span><span>' + esc(late) + '</span><span>' + billDoor(bill, partyId) + billExtras(bill, partyId) + '</span></li>';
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
  /** under a box, a customer who also has an older bill: the days of the oldest bill of THIS box, the server's own count, a few reads at a time */
  async function readBoxDays() {
    var mine = state, tile = mine.tile;
    if (onSuppliers() || !tile || mine.daysBusy) return;
    var wanted = rowsOnScreen().filter(function (row) { return row.unread; }).slice(0, 6);
    if (!wanted.length) return;
    mine.daysBusy = true;
    await Promise.all(wanted.map(function (row) { return readDaysOf(row.id, tile); }));
    mine.daysBusy = false;
    if (state === mine) paintList();
  }
  /** the days of one customer's oldest bill in one box, kept on the row so it is asked once */
  async function readDaysOf(id, tile) {
    var held = state.data.rcv.filter(function (one) { return one.id === id; })[0], days = null;
    try {
      var reply = await api('booksPartyBills', { params: { id: id }, query: { side: 'customer', tab: 'open', band: tile, sort: 'days', dir: 'desc', limit: 1 } });
      days = reply.bills && reply.bills[0] ? reply.bills[0].days_overdue : null;
    } catch (failure) {
      console.warn('duesrow: the days of one box were not read', failure);
    }
    held.boxDays = held.boxDays || {};
    held.boxDays[tile] = days;
  }
  /* ── the two other views ── */
  function calendarHTML() {
    var month = state.month, first = new Date(month + '-01T00:00:00Z'), found = rowsUnit().days(state.data.payList, month, state.data.currency);
    var lead = (first.getUTCDay() + 6) % 7, last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    var names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (name) { return '<b>' + esc(tx(name)) + '</b>'; }).join('');
    var cells = '';
    for (var n = 1; n <= last; n++) {
      var key = month + '-' + String(n).padStart(2, '0'), dayDue = found[key];
      cells += '<div class="dr-day' + (dayDue ? ' dr-has' : '') + '" data-testid="duesrow-day-' + key + '"><span>' + n + '</span>' + (dayDue ? '<strong>' + money(dayDue.minor) + '</strong><small>' + esc(txn('{n} bill', '{n} bills', dayDue.count, { n: dayDue.count })) + '</small>' : '') + '</div>';
    }
    return '<div class="dr-month"><button type="button" data-month="-1" aria-label="' + esc(tx('Previous')) + '">‹</button><h3>' + esc(shopDay(month + '-01', 'full').replace(/^0?1 /, '')) + '</h3><button type="button" data-month="1" aria-label="' + esc(tx('Next')) + '">›</button></div>' +
      '<div class="dr-cal">' + names + '<i></i>'.repeat(lead) + cells + '</div>';
  }
  function patternHTML(rows) {
    var line = function (row) {
      var known = row.pattern && typeof payPatternWords === 'function';
      return '<tr><td><button type="button" class="dr-name" data-ledger="' + esc(row.id) + '">' + esc(bkPartyLabel(row.id, row.name)) + '</button></td><td class="dr-n">' + money(row.owed) + '</td><td>' + (known ? payPatternWords(row.pattern) : '—') + '</td><td>' + (known ? payPatternLine(row.pattern) : '') + '</td></tr>';
    };
    return '<table class="dr-table" data-testid="duesrow-pattern"><thead><tr><th scope="col">' + esc(tx('Customer')) + '</th><th scope="col" class="dr-n">' + esc(tx('Owed')) + '</th><th scope="col">' + esc(tx('Usually pays')) + '</th><th scope="col">' + esc(tx('Days late per invoice')) + '</th></tr></thead><tbody>' + rows.map(line).join('') + '</tbody></table>';
  }
  /* ── the lines under the list: what is not in the figures, said ── */
  function aheadHTML() {
    var ahead = state.data.aheads[state.side];
    if (!ahead) return '';
    var said = txf(onSuppliers() ? 'Paid ahead to a supplier: {amount}, not taken off here.' : 'Paid ahead by a customer: {amount}, not taken off here.', { amount: bkMoney(ahead.minor, state.data.currency) });
    var list = !state.shownAhead ? '' : '<ul class="dr-bills">' + ahead.parties.map(function (row) {
      return '<li><span>' + esc(row.name || tx('Unnamed party')) + '</span><span class="dr-n">' + money(Math.abs(Number(row.balance_minor))) + '</span><span></span><span><button type="button" data-pay="' + (bkDuesAdvance(row) ? 'supplier' : 'customer') + '" data-id="' + esc(row.party_id) + '">' + esc(tx(bkDuesAdvance(row) ? 'Get back' : 'Adjust')) + '</button></span></li>';
    }).join('') + '</ul>';
    return '<p class="dr-note" data-testid="duesrow-ahead">' + esc(said) + ' <button type="button" class="dr-name" data-ahead aria-expanded="' + !!state.shownAhead + '">' + esc(tx('Show')) + '</button></p>' + list;
  }
  function footHTML() {
    var list = state.data.payList, said = [];
    if (!onSuppliers()) return aheadHTML();
    if (list && list.money_minor != null) said.push(txf('Money today {amount}.', { amount: bkMoney(list.money_minor, state.data.currency) }) + (list.overdraft_words ? ' ' + list.overdraft_words : ''));
    (list && list.held || []).forEach(function (bill) { said.push(txf('{name} {bill} {amount} is in dispute, not counted above', { name: bill.name, bill: bill.bill_no || '', amount: bkMoney(bill.amount_minor, state.data.currency) })); });
    (list && list.rows || []).forEach(function (row) { if (row.kind === 'cheque') said.push(txf('Cheque {no} to {name}, {amount}, not yet paid by the bank', { no: row.cheque_no || '', name: row.name, amount: bkMoney(row.amount_minor, state.data.currency) })); });
    return said.map(function (words) { return '<p class="dr-note">' + esc(words) + '</p>'; }).join('') + aheadHTML();
  }
  function paneHTML() {
    if (state.view === 'calendar') return calendarHTML();
    var rows = rowsOnScreen();
    return state.view === 'pattern' ? patternHTML(rows) : listHTML(rows);
  }
  /** the list, the figures and the foot again; the header line stays, so a word being typed keeps its place */
  function paintList() {
    var page = state.body.querySelector('.duesrow');
    if (!page) return;
    var pane = page.querySelector('.dr-pane'), top = pane.scrollTop, held = document.activeElement;
    var again = held && page.contains(held) && held.getAttribute && (held.getAttribute('data-open') || held.getAttribute('data-tile'));
    page.querySelector('.dr-tiles').innerHTML = onSuppliers() && !state.data.payList ? '' : tilesHTML();
    pane.innerHTML = paneHTML();
    page.querySelector('.dr-foot').innerHTML = footHTML();
    pane.scrollTop = top;
    readBoxDays();
    var back = again && page.querySelector('[data-open="' + again + '"], [data-tile="' + again + '"]');
    if (back) back.focus({ preventScroll: true });
  }
  /** the header line and the empty places once; the presses are heard on the header and on the page. The controls stand on the title's own line when it has one (a phone: in the page) */
  function paintPage() {
    var more = root.innerWidth > 700 ? bkTitleMore() : null, old = bkTitleMore();
    if (old) old.innerHTML = ''; /* another page's words must not stand beside this title */
    state.body.innerHTML = '<div class="duesrow" data-testid="duesrow-page"><div class="dr-tiles cbtl-tiles" data-testid="duesrow-tiles"></div><div class="dr-pane"></div><div class="dr-foot"></div></div>';
    var page = state.body.querySelector('.duesrow');
    if (more) more.innerHTML = headerHTML();
    else page.insertAdjacentHTML('afterbegin', headerHTML());
    hear(page);
    if (more) hear(more.firstElementChild);
    paintList();
    fitHeight();
  }
  function hear(box) {
    box.addEventListener('click', pressed);
    box.addEventListener('change', chosen);
    box.addEventListener('input', typed);
    box.addEventListener('keydown', escaped);
  }
  function escaped(event) {
    if (event.key !== 'Escape' || !state.open) return;
    var was = state.open;
    state.open = null;
    paintList();
    var line = state.body.querySelector('[data-open="' + was + '"]');
    if (line) line.focus();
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
  function typed(event) {
    if (event.target.getAttribute('data-dr') !== 'words') return;
    state.words = event.target.value;
    paintList();
  }
  function download(kind) {
    if (kind === 'print') return root.print();
    if (kind !== 'csv') return;
    var heads = [tx(onSuppliers() ? 'Supplier' : 'Customer'), tx(onSuppliers() ? 'You owe' : 'Owed')].concat(onSuppliers() ? [tx('Due'), tx('Left after it')] : [tx('Days late'), tx('Due')]);
    bkSaveCsv('dues-' + (onSuppliers() ? 'suppliers' : 'customers') + '.csv', rowsUnit().asCsv(rowsOnScreen(), state.side, heads, bkCsvCell, function (minor) { return bkPlainMinor(minor, state.data.currency); }));
  }
  function chosen(event) {
    var which = event.target.getAttribute('data-dr'), value = event.target.value;
    if (which === 'side') { setSide(value); return paintPage(); }
    if (which === 'down') { event.target.value = ''; return download(value); }
    if (which === 'filter') state.filter = value;
    else if (which === 'view') state.view = value;
    else return;
    state.open = null;
    paintList();
  }
  function payPress(button) {
    var id = button.getAttribute('data-id'), party = BK.dues && BK.dues[id];
    payOpen(button.getAttribute('data-pay'), id, String((party && party.name) || ''));
  }
  function monthStep(month, step) {
    var date = new Date(month + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + step);
    return date.toISOString().slice(0, 7);
  }
  /** one row per thing a press can be: [the attribute it carries, what it does] */
  var PRESS = [
    ['data-tile', function (el) { var key = el.getAttribute('data-tile'); state.tile = state.tile === key ? '' : key; state.open = null; if (state.view === 'calendar') state.view = 'list'; }],
    ['data-sort', function (el) { state.sort = el.getAttribute('data-sort'); }],
    ['data-month', function (el) { state.month = monthStep(state.month, Number(el.getAttribute('data-month'))); }],
    ['data-ahead', function () { state.shownAhead = !state.shownAhead; }],
    ['data-open', function (el) { var id = el.getAttribute('data-open'); state.open = state.open === id ? null : id; }]
  ];
  /** presses that leave the list as it is: the old pages' own doors */
  var DOORS = [
    ['data-pay', payPress],
    ['data-remind', function (el) { bkRemind(el.getAttribute('data-remind'), el); }],
    ['data-bill', function (el) { openChitSheet(el.getAttribute('data-bill')); }],
    ['data-ledger', function (el) { bkPayPatternOpen(el.getAttribute('data-ledger')); }]
  ];
  /** a press: an old page's door, or a change of what the list shows */
  function pressed(event) {
    var target = event.target.closest('button');
    var carries = function (one) { return target && target.hasAttribute(one[0]); };
    var door = DOORS.filter(carries)[0];
    if (door) return door[1](target);
    var change = PRESS.filter(carries)[0];
    if (!change) {
      var line = !target && event.target.closest('tr[data-party]'); /* a press anywhere on the line opens it */
      if (!line) return;
      change = PRESS[PRESS.length - 1];
      target = line.querySelector('[data-open]');
    }
    change[1](target);
    paintList();
  }
  function setSide(side) {
    Object.assign(state, { side: side, view: 'list', tile: '', filter: '', words: '', sort: side === 'pay' ? 'due' : 'owed', open: null, shownAhead: false, bills: {}, reading: {} });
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
  /** the one dues answer as this page holds it */
  async function read() {
    var reply = await bkDuesPages(function (more) { return api('booksDues', { query: Object.assign({ list: '1', pattern: '1' }, more) }); });
    if (!reply.band_totals) throw new Error('duesrow: the server does not send the figures of this page yet'); /* the old page is shown */
    var currency = reply.currency, payList = reply.pay_list ? await restOfBills(reply.pay_list) : null;
    bkDuesStore(reply);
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
      if (state && state.data && answer !== state.data.reply && state.body.querySelector('.duesrow') && !state.again) {
        state.again = setTimeout(refresh, 0);
      }
      return kept;
    };
    root.bkDuesStore.duesRow = true;
    root.addEventListener('resize', fitHeight);
  }
  /** the same page with the newer answer; a read that fails leaves the figures as they were, and says so */
  async function refresh() {
    var mine = state;
    try {
      var data = await read();
      if (state !== mine || !mine.body.querySelector('.duesrow')) return;
      mine.data = data;
      mine.bills = {};
      paintList();
    } catch (failure) {
      bkFailedRead('duesrow', failure, tx('The dues could not be read again'), {});
    }
    mine.again = null;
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
    delete state.bills[state.open];
    paintList();
  }
  root.CBDuesRow = { paint: paint, retry: retry };
  if (root.CBPlaces) root.CBPlaces.add('duesrow', paint);
})(typeof window !== 'undefined' ? window : globalThis);
