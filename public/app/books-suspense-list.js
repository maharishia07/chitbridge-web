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
    var left = answer.items_total - answer.parked.length;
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
    var answer = await api('booksSuspenseItems', { query: { as_at: reply.to } });
    panel.innerHTML = html(answer, pageOptions());
    if (panel.innerHTML) host.parentNode.insertBefore(panel, host);
    if (answer.items_total > answer.parked.length) pageMore(panel, answer, reply.to);
  }
  /** the rest of the list, a page at a time as the reader scrolls (the ONE pager, page-more.js); the open total and the balance stay the api's first answer: nothing is summed here */
  function pageMore(panel, answer, asAt) {
    if (!root.CBPageMore || !panel.querySelector) return;
    var box = panel.querySelector('[data-testid="suspense-rows"]'), note = panel.querySelector('[data-testid="suspense-rest"]'), options = pageOptions();
    var pager = root.CBPageMore.create({
      keyOf: function (item) { return String(item.entry_no); },
      first: { rows: answer.parked, total: answer.items_total },
      fetch: function (page) { return api('booksSuspenseItems', { query: { as_at: asAt, page: page, limit: answer.limit } }).then(function (reply) { return { rows: reply.parked || [], total: reply.items_total }; }); }
    });
    pager.watch(box, function (added) {
      box.insertAdjacentHTML('beforeend', root.CBSuspenseList.rowsHtml(added, answer.currency, options));
      if (note) note.outerHTML = root.CBSuspenseList.noteHtml({ items_total: pager.total(), parked: pager.rows() }, options);
      note = panel.querySelector('[data-testid="suspense-rest"]');
    });
  }
  root.bkSuspenseAged = bkSuspenseAged;
})(typeof window !== 'undefined' ? window : globalThis);
