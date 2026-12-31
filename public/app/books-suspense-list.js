/* books-suspense-list.js — the ONE list of what is in Suspense, on the Suspense ledger: what was parked from a bank line, what is cleared, what is still open and for how long
 * ID        BKS004-P03
 * OWNER     cb-finance
 * RISK      money
 * OWNS      bkSuspenseAged(ledgerReply, ledger) · CBSuspenseList.html(answer, options) → the panel · bkSuspenseOpen() (the ledger, from To do and the old address #bank/suspense) · bkSuspenseEnter(item) (the journal form, filled) · bsuParkRule (a rule that is a PARK is never kept as an answer)
 * CALLED BY cap-books.js (bkLtLoad, after a ledger's lines load) · accounts-page-views.js todoGo · bank-hub-tabs.js (the old address) · cap-bank.js bkbRules (bsuParkRule)
 * FLOW      GET /ledger/:account (the chart's role of the open ledger = suspense) → GET /suspense/items (its `parked` page) → panel above the ledger's lines. NOTHING is summed or recomputed here: the api's items, its total, and the ledger balance it reads the other way.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * WORDS     "Parked in Suspense" · one row per item: day · the statement line · money in/out · amount · state (Open · Part cleared · Cleared) · days open · "Open total A$X = Suspense balance A$X ✓"
 * The words of a row are the note written on it, else the entry number: never the bank reference the server carries in `line` (25 Dec)
 * A list is paginated by the api (open first, 100 by default): "and n more" when there are more than the page. Clearing is a journal on the Day book that names the item (clears_suspense = its entry number): the entry number is shown on every row.
 */
(function (root) {
  'use strict';
  var STATE = { open: 'Open', partly_cleared: 'Part cleared', cleared: 'Cleared' };
  function plain(text) { return String(text); }
  /** "Enter what it was", only for an open item and a reader who may clear it */
  function enterButton(item, options) {
    if (!item.open_minor || !options.mayClear) return '';
    var escapeHtml = options.esc || plain, number = escapeHtml(item.entry_no);
    return ' <button data-cbsid="BKS004-B06" type="button" class="act" data-clear="' + number + '" data-testid="suspense-enter-' + number + '">' + escapeHtml(options.tx('Enter what it was')) + '</button>';
  }
  /** one item's row: the day, the statement line it came from, money in or out and the amount, then its state, what is left, its age and its entry number */
  function rowHtml(item, currency, options) {
    var escapeHtml = options.esc || plain, say = options.tx, fillIn = options.txf || options.tx;
    var side = item.side === 'cr' ? say('Money in') : say('Money out');
    var clear = enterButton(item, options);
    var left = item.open_minor ? ' · ' + fillIn('{amount} left', { amount: options.money(item.open_minor, currency) }) : '';
    var age = item.state === 'cleared' ? '' : ' · ' + fillIn('{n} days', { n: item.days_open });
    return '<div class="pe-row" data-testid="suspense-item-' + escapeHtml(item.entry_no) + '" data-state="' + escapeHtml(item.state) + '"><span>' + escapeHtml(options.day(item.date)) + ' · ' + escapeHtml(item.narration || item.entry_no) + ' · ' + escapeHtml(side) + ' ' + escapeHtml(options.money(item.amount_minor, currency)) +
      '</span><span class="mono">' + escapeHtml(say(STATE[item.state] || item.state)) + left + age + ' · ' + escapeHtml(item.entry_no) + '</span>' + clear + '</div>';
  }
  /** the line under the rows: the open total beside the ledger's own balance, a tick when they agree, words when they do not */
  function totalHtml(answer, options) {
    var escapeHtml = options.esc || plain, fillIn = options.txf || options.tx, currency = answer.currency;
    var figures = { a: options.money(Math.abs(answer.total_minor), currency), b: options.money(Math.abs(answer.balance_minor), currency) };
    if (answer.balanced) return '<div class="pe-ok" data-testid="suspense-total">✓ ' + escapeHtml(fillIn('Open total {a} = Suspense balance {b}', figures)) + '</div>';
    return '<div class="pe-warn" data-testid="suspense-total">' + escapeHtml(fillIn('Open total {a} does not equal the Suspense balance {b}', figures)) + '</div>';
  }
  /** the line under the rows: how many are still to come (the panel asks for them as the reader scrolls; this says so until they are here) */
  function noteHtml(answer, options) {
    var left = answer.items_total - answer.parked.length; /* sum-ok: a count of parked items, no money */
    return left > 0 ? '<div class="pe-note" data-testid="suspense-rest">' + (options.esc || plain)((options.txf || options.tx)('and {n} more', { n: left })) + '</div>' : '<div data-testid="suspense-rest"></div>';
  }
  /** the rows of a later page, in the same look (appended to the panel by the pager) */
  function rowsHtml(items, currency, options) {
    var rows = function (list) { return list.map(function (item) { return rowHtml(item, currency, options); }).join(''); };
    var groups = options.groups || [], escapeHtml = options.esc || plain;
    if (groups.length < 2) return rows(items);
    /* a heading per group with the sum the api gives: the ledger stays one line, the groups sit behind it */
    return groups.map(function (one) {
      var mine = items.filter(function (item) { return item.group === one.group; });
      return mine.length ? '<h4 data-testid="suspense-group">' + escapeHtml(one.group) + ' · ' + escapeHtml(options.money(one.open_minor, currency)) + '</h4>' + rows(mine) : '';
    }).join('');
  }
  /** the panel for one api answer; '' when nothing was ever parked */
  function html(answer, options) {
    if (!answer || !(answer.parked || []).length) return '';
    var escapeHtml = options.esc || plain, fillIn = options.txf || options.tx;
    var rows = rowsHtml(answer.parked, answer.currency, Object.assign({ groups: answer.groups }, options));
    return '<div class="pe-note" data-cbsid="' + escapeHtml(options.code) + '" data-testid="suspense-aged"><b>' + escapeHtml(options.tx('Parked in Suspense')) + '</b><div class="pe-rows" data-testid="suspense-rows" style="max-height:24em;overflow:auto">' + rows + '</div>' + noteHtml(answer, options) + totalHtml(answer, options) + '</div>';
  }
  root.CBSuspenseList = { html: html, rowsHtml: rowsHtml, noteHtml: noteHtml };
  /** the page's own helpers the panel is drawn with (escape, words, money, day), looked up when asked */
  function pageOptions() {
    return { esc: esc, tx: tx, txf: typeof txf === 'function' ? txf : tx, money: bkMoney, day: typeof shopDay === 'function' ? shopDay : plain, code: 'BKS004-P03' };
  }
  /** the pack role of the ledger with this code, from the chart the Ledgers tab already holds (the api's GET /accounts carries each role); null when none or unknown */
  function roleOfCode(code) {
    var model = (typeof BK !== 'undefined' && BK.lt && BK.lt.model) || [], found = null;
    model.forEach(function (item) {
      item.ctrl.concat(item.groups.reduce(function (all, entry) { return all.concat(entry.accts); }, [])).forEach(function (account) { if (String(account.code) === String(code)) found = account.role || null; });
    });
    return found;
  }
  /** the server's word for THIS person and client; absent = not offered. A read-only seat of a client's books is offered nothing, as the form itself would refuse it */
  function mayClearNow(answer) {
    var seat = root.CBBooksActing && root.CBBooksActing.seatRefusal ? root.CBBooksActing.seatRefusal() : '';
    return answer.may_clear === true && !seat;
  }
  /** the route's address, said once, when first asked */
  function routeSaid() {
    if (typeof EP !== 'undefined' && !EP.booksSuspenseItems) EP.booksSuspenseItems = { m: 'GET', p: '/api/books/suspense/items' };
  }
  var last = null; /* what Try again reads */
  /** the refusal of a person who may not see costs */
  function mayNotSee(failure) { return !!failure && failure.status === 403 && (failure.code === 'COST_BLIND' || (typeof bksCostBlind === 'function' && bksCostBlind(failure))); }
  /** a read that failed: the ONE failure card (data-cb-error-code), with Try again; a person who may not see costs is shown nothing */
  function cardOfFailure(failure, subject) { return mayNotSee(failure) ? '' : scrErr(failure, subject, 'bkSuspenseRetry()'); }
  function bkSuspenseRetry() { return last ? bkSuspenseAged(last.reply, last.selected) : null; }
  /** after a ledger loads: the Suspense ledger (role suspense) shows its aged list above its lines; any other ledger removes it */
  /** the drawn Ledgers page stands the list above its T account, the older view above its lines */
  function agedHost() {
    return (document.querySelector && document.querySelector('[data-testid="lgd-body"]')) || document.getElementById('lg_out');
  }
  /** a press on Clear opens the entry for that item */
  function clearPresses(panel, context) {
    panel.onclick = function (press) {
      var button = press.target.closest('[data-clear]');
      if (button) bkSuspenseEnter(seen[button.getAttribute('data-clear')], context);
    };
  }
  async function bkSuspenseAged(reply, selected, again) {
    routeSaid();
    last = { reply: reply, selected: selected };
    var host = agedHost(), old = document.getElementById('lt_suspense');
    if (old) old.remove();
    if (!host || !selected || roleOfCode(selected.code) !== 'suspense') return;
    var panel = document.createElement('div');
    panel.id = 'lt_suspense';
    var answer;
    try {
      answer = await api('booksSuspenseItems', { query: { as_at: reply.to } });
    } catch (failure) {
      panel.innerHTML = cardOfFailure(failure, tx('the aged list')); /* the ledger's lines stay, the list says why it is missing */
      if (panel.innerHTML) host.parentNode.insertBefore(panel, host);
      return;
    }
    var options = Object.assign(pageOptions(), { mayClear: mayClearNow(answer) });
    panel.innerHTML = html(answer, options);
    if (options.mayClear) clearPresses(panel, { currency: answer.currency, ledger: selected, reply: reply });
    answer.parked.forEach(keep);
    if (panel.innerHTML) host.parentNode.insertBefore(panel, host);
    if (answer.items_total > answer.parked.length) pageMore(panel, answer, reply.to, options, again);
  }
  /** the list's own store for the reading mode (the browser's localStorage when it can be used, none otherwise) */
  function modeStore() {
    try { return root.localStorage || null; } catch (blocked) { if (typeof cbQuiet === 'function') cbQuiet('suspense-list:store', blocked); return null; }
  }
  /** one repaint of the panel: the bar, and the rows of the mode (every row read so far in scroll mode, the page shown in page mode); the scroll position is kept */
  function paintList(view) {
    var reading = view.reading, paged = reading.mode() === 'page', rows = paged ? reading.pageRows(reading.current()) : view.pager.rows();
    var top = view.box.scrollTop;
    view.bar.innerHTML = root.CBPageUI.html(reading);
    view.box.innerHTML = root.CBSuspenseList.rowsHtml(rows, view.answer.currency, view.options);
    view.box.scrollTop = paged ? 0 : (view.justSwitched ? reading.first() * (view.box.scrollHeight / Math.max(1, rows.length)) : top);
    view.justSwitched = false;
    view.note.outerHTML = root.CBSuspenseList.noteHtml({ items_total: view.pager.total(), parked: view.pager.rows() }, view.options);
    view.note = view.panel.querySelector('[data-testid="suspense-rest"]');
  }
  /** scroll mode: the first row in view moves the indicator; near the end the next page is read (the same pages page mode reads) */
  function followScroll(view) {
    view.box.addEventListener('scroll', function () {
      if (view.reading.mode() !== 'scroll') return;
      var rowHeight = view.box.scrollHeight / Math.max(1, view.pager.rows().length);
      view.reading.setFirst(Math.floor(view.box.scrollTop / Math.max(1, rowHeight)));
      view.bar.innerHTML = root.CBPageUI.html(view.reading);
    });
    view.pager.watch(view.box, function () { paintList(view); });
  }
  /** the rest of the list: ONE pager (page-more.js), two reading modes (page-more-nav.js, page-more-ui.js); the open total and the balance stay the api's first answer: nothing is summed here */
  /** a later page that could not be read: the ONE failure card under the rows, replaced by the next failure, never a second one */
  function moreFailed(panel, failure) {
    var slot = panel.querySelector('[data-testid="suspense-more-failed"]');
    if (!slot) { slot = root.document.createElement('div'); slot.setAttribute('data-testid', 'suspense-more-failed'); panel.appendChild(slot); }
    slot.innerHTML = cardOfFailure(failure, tx('the next page of the aged list'));
  }
  /** a later page of a list that moved since its first: another total, or a line already held */
  function movedSince(reply, total, held) {
    var have = {};
    held.forEach(function (item) { have[item.entry_no] = 1; });
    return reply.items_total !== total || (reply.parked || []).some(function (item) { return have[item.entry_no]; }); /* sum-ok: two counts of parked lines, no money */
  }
  /** a list that moved is read once more from the start; a second move is said, a part is never shown as the whole */
  function readOnceMore(again, total) {
    if (again) throw Object.assign(new Error(tx('The parked lines changed while they were read. Try again.')), { status: 409, code: 'LIST_MOVED' });
    return Promise.resolve(bkSuspenseAged(last.reply, last.selected, true)).then(function () { return { rows: [], total: total }; });
  }
  function pageMore(panel, answer, asAt, options, again) {
    if (!root.CBPageMore || !root.CBPageUI || !panel.querySelector) return;
    var box = panel.querySelector('[data-testid="suspense-rows"]'), bar = root.document.createElement('div');
    box.parentNode.insertBefore(bar, box);
    var pager = root.CBPageMore.create({
      keyOf: function (item) { return String(item.entry_no); }, first: { rows: answer.parked, total: answer.items_total }, pageSize: answer.limit, store: modeStore(), listKey: 'books-suspense',
      fetch: function (page) { return api('booksSuspenseItems', { query: { as_at: asAt, page: page, limit: answer.limit } }).then(function (reply) { if (movedSince(reply, answer.items_total, pager.rows())) return readOnceMore(again, answer.items_total); (reply.parked || []).forEach(keep); return { rows: reply.parked || [], total: reply.items_total }; }).catch(function (failure) { moreFailed(panel, failure); throw failure; /* painted in place first, then handed to the pager so it knows the page failed */ }); }
    });
    var view = { panel: panel, box: box, bar: bar, note: panel.querySelector('[data-testid="suspense-rest"]'), pager: pager, reading: pager.nav(), answer: answer, options: Object.assign({ groups: answer.groups }, options), justSwitched: false };
    root.CBPageUI.bind(panel, view.reading, function () { view.justSwitched = true; paintList(view); });
    followScroll(view);
    paintList(view);
  }
  var seen = {}; /* the items drawn, by entry number: what a press on a row's button reads */
  function keep(item) { seen[item.entry_no] = item; }
  /** the Suspense ledger of the chart opens, its list above its lines */
  async function bkSuspenseOpen() {
    try {
      var reply = await api('booksAccounts');
      var ledger = ((reply && reply.accounts) || []).filter(function (one) { return one.role === 'suspense' && !one.is_group; })[0];
      if (!ledger) return void toast(tx('Could not be read'));
      if (typeof BANK_HUB !== 'undefined') BANK_HUB.acct = null; /* the bank account is left first: a statement read still running for it must not draw over the ledger */
      bkOpenLedger(ledger.code);
    } catch (failure) { toast(cbRefusalSaid(failure, tx('Could not be read'))); }
  }
  /** the same place in the list after the form: the panel is read again, the page and the list stay scrolled where they were */
  async function backToList(context) {
    var box = document.querySelector('[data-testid="suspense-rows"]'), at = box ? box.scrollTop : 0, down = root.scrollY;
    await bkSuspenseAged(context.reply, context.ledger);
    box = document.querySelector('[data-testid="suspense-rows"]');
    if (box) box.scrollTop = at;
    root.scrollTo(0, down);
  }
  /** the journal form, filled: the Suspense line the other way with what is left, today, the item's words; the other line is empty with the cursor on its account. The form sends, keeps, asks approval and guards the press as ever; the item's number travels with it (cap-entry-journal.js) */
  async function bkSuspenseEnter(item, context) {
    if (!item) return;
    await enOpen({ kind: 'journal', v: { date: bkToday(), narration: item.narration || item.entry_no }, ref: bkRef(), after: function () { backToList(context).catch(function (failure) { cbQuiet('suspense-list:back', failure); }); } });
    if (root.ENTRY_SHEET.denied) return;
    if (!root.ENTRY_SHEET.ev || root.ENTRY_SHEET.ev.kind !== 'journal') enPick('journal');
    var moneyIn = item.side === 'cr'; /* parked money in sits as a credit, so it leaves by a debit; money out the reverse */
    root.ENTRY_SHEET.clears = { ref: root.ENTRY_SHEET.ref, no: item.entry_no };
    var line = { code: String(context.ledger.code) };
    line[moneyIn ? 'dr_minor' : 'cr_minor'] = item.open_minor;
    CBJournalMore.fill({ narration: root.ENTRY_SHEET.v.narration, date: root.ENTRY_SHEET.v.date, lines: [line] }, context.currency); /* the one filler drafts use; it adds the empty other line */
    var account = document.querySelector('[data-testid="en-line-code-1"]');
    if (account) account.focus();
  }
  /** a learned rule whose answer is a PARK (a contra into the suspense ledger) is never kept or proposed as an answer: parking is "I do not know yet", not a fact about the payee. `suspenseCodes` = the codes of the chart's suspense-role ledgers */
  function bsuParkRule(rule, suspenseCodes) {
    var event = rule && rule.event;
    if (!event || event.type !== 'contra') return false;
    var names = ['suspense'].concat((suspenseCodes || []).map(function (code) { return String(code).toLowerCase(); }));
    return [event.to, event.from, event.account, event.ledger].some(function (one) { return one != null && names.indexOf(String(one).toLowerCase()) >= 0; });
  }
  root.bkSuspenseAged = bkSuspenseAged;
  root.bkSuspenseOpen = bkSuspenseOpen;
  root.bkSuspenseRetry = bkSuspenseRetry;
  root.bkSuspenseEnter = bkSuspenseEnter;
  root.bsuParkRule = bsuParkRule;
})(typeof window !== 'undefined' ? window : globalThis);
