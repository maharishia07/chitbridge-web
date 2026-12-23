/* books-suspense-list.js — the aged list on the Suspense ledger (2900): what was parked from a bank line, what is cleared, what is still open and for how long
 * ID        BKS004-P03
 * OWNER     cb-finance
 * RISK      money
 * OWNS      bkSuspenseAged(ledgerReply) · CBSuspenseList.html(answer, options) → the panel
 * CALLED BY cap-books.js (bkLtLoad, after a ledger's lines load: the ledger's reply names its role)
 * FLOW      GET /ledger/:account (the chart's role of the open ledger = suspense) → GET /suspense/items (its `parked` page) → panel above the ledger's lines. NOTHING is summed or recomputed here: the api's items, its total, and the ledger balance it reads the other way.
 * CARD      16-finance/README
 * WORDS     "Parked in Suspense" · one row per item: day · the statement line · money in/out · amount · state (Open · Part cleared · Cleared) · days open · "Open total A$X = Suspense balance A$X ✓"
 * A list is paginated by the api (open first, 100 by default): "and n more" when there are more than the page. Clearing is a journal on the Day book that names the item (clears_suspense = its entry number): the entry number is shown on every row.
 */
(function (root) {
  'use strict';
  var STATE = { open: 'Open', partly_cleared: 'Part cleared', cleared: 'Cleared' };
  function plain(text) { return String(text); }
  /** one item's row: the day, the statement line it came from, money in or out and the amount, then its state, what is left, its age and its entry number */
  function rowHtml(item, currency, options) {
    var escapeHtml = options.esc || plain, say = options.tx, fillIn = options.txf || options.tx;
    var side = item.side === 'cr' ? say('Money in') : say('Money out');
    var left = item.open_minor ? ' · ' + fillIn('{amount} left', { amount: options.money(item.open_minor, currency) }) : '';
    var age = item.state === 'cleared' ? '' : ' · ' + fillIn('{n} days', { n: item.days_open });
    return '<div class="pe-row" data-testid="suspense-item-' + escapeHtml(item.entry_no) + '" data-state="' + escapeHtml(item.state) + '"><span>' + escapeHtml(options.day(item.date)) + ' · ' + escapeHtml(item.line || item.entry_no) + ' · ' + escapeHtml(side) + ' ' + escapeHtml(options.money(item.amount_minor, currency)) +
      '</span><span class="mono">' + escapeHtml(say(STATE[item.state] || item.state)) + left + age + ' · ' + escapeHtml(item.entry_no) + '</span></div>';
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
    return items.map(function (item) { return rowHtml(item, currency, options); }).join('');
  }
  /** the panel for one api answer; '' when nothing was ever parked */
  function html(answer, options) {
    if (!answer || !(answer.parked || []).length) return '';
    var escapeHtml = options.esc || plain, fillIn = options.txf || options.tx;
    var rows = answer.parked.map(function (item) { return rowHtml(item, answer.currency, options); }).join('');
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
  /** after a ledger loads: the Suspense ledger (role suspense) shows its aged list above its lines; any other ledger removes it */
  async function bkSuspenseAged(reply, selected) {
    if (typeof EP !== 'undefined' && !EP.booksSuspenseItems) EP.booksSuspenseItems = { m: 'GET', p: '/api/books/suspense/items' }; /* the route's address, said once, when first asked */
    var host = document.getElementById('lg_out'), old = document.getElementById('lt_suspense');
    if (old) old.remove();
    if (!host || !selected || roleOfCode(selected.code) !== 'suspense') return;
    var panel = document.createElement('div');
    panel.id = 'lt_suspense';
    var answer;
    try {
      answer = await api('booksSuspenseItems', { query: { as_at: reply.to } });
    } catch (failure) {
      panel.innerHTML = scrErr(failure, tx('the aged list')); /* the ONE failure card (data-cb-error-code): the ledger's lines stay, the list says why it is missing */
      host.parentNode.insertBefore(panel, host);
      return;
    }
    panel.innerHTML = html(answer, pageOptions());
    if (panel.innerHTML) host.parentNode.insertBefore(panel, host);
    if (answer.items_total > answer.parked.length) pageMore(panel, answer, reply.to);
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
    slot.innerHTML = scrErr(failure, tx('the next page of the aged list'));
  }
  function pageMore(panel, answer, asAt) {
    if (!root.CBPageMore || !root.CBPageUI || !panel.querySelector) return;
    var box = panel.querySelector('[data-testid="suspense-rows"]'), bar = root.document.createElement('div');
    box.parentNode.insertBefore(bar, box);
    var pager = root.CBPageMore.create({
      keyOf: function (item) { return String(item.entry_no); }, first: { rows: answer.parked, total: answer.items_total }, pageSize: answer.limit, store: modeStore(), listKey: 'books-suspense',
      fetch: function (page) { return api('booksSuspenseItems', { query: { as_at: asAt, page: page, limit: answer.limit } }).then(function (reply) { return { rows: reply.parked || [], total: reply.items_total }; }).catch(function (failure) { moreFailed(panel, failure); throw failure; /* painted in place first, then handed to the pager so it knows the page failed */ }); }
    });
    var view = { panel: panel, box: box, bar: bar, note: panel.querySelector('[data-testid="suspense-rest"]'), pager: pager, reading: pager.nav(), answer: answer, options: pageOptions(), justSwitched: false };
    root.CBPageUI.bind(panel, view.reading, function () { view.justSwitched = true; paintList(view); });
    followScroll(view);
    paintList(view);
  }
  root.bkSuspenseAged = bkSuspenseAged;
})(typeof window !== 'undefined' ? window : globalThis);
