/* app/books-analytics.js — CBAnalytics: what the Analytics icon of a page opens: the ledger window (books-ledger-window.js), with its own control chart and calendar, for the page's area, and an Area menu to take another.
 * ID        BKS054
 * OWNER     cb-reports
 * RISK      money (display only: every amount is the server's line; the cost of one entry is its expense lines, added through CBMoney)
 * CARD      14-accounting/books
 * OWNS      CBAnalytics.open({ area, from, to }, opener) · the areas: 'daybook' (every entry) · 'cost' (every entry with a cost) · 'bank' (the first bank ledger) · 'ledger:<number>'
 * CALLED BY books-page-top.js (the icon)
 * FLOW      press ──▶ GET /accounts ──▶ a ledger: CBLedgerWindow.open · entries: GET /daybook page by page ──▶ CBLedgerWindow.list (a `plain` host: the ledger's own look)
 * RULE      no page of its own, no menu entry, no chart code: the window draws
 */
'use strict';
(function (root) {
  var asked = null;

  function bankCode(accounts) {
    var bank = accounts.filter(function (one) { return one.role === 'bank' && !one.is_group; })[0];
    return bank ? String(bank.code) : '1500';
  }

  /** the Area menu: the two lists of entries, then each ledger by number */
  function areas(accounts, value) {
    var ledgers = accounts.filter(function (one) { return !one.is_group && one.active !== false; }).map(function (one) { return ['ledger:' + one.code, one.code + ' · ' + one.name]; });
    var options = [['daybook', root.tx('Day book, all entries')], ['cost', root.tx('Costs, every entry')], { group: root.tx('Ledgers') }].concat(ledgers);
    return { menu: { key: 'area', testid: 'ledger-window-area', label: root.tx('Area'), value: value, options: options }, pick: function (next) { show(Object.assign({}, asked.want, { area: next }), accounts, asked.opener); } };
  }

  /** every entry of the dates, oldest first; `more` when the server still had some after the last page read */
  async function entriesOf(want) {
    var out = [], after = null, currency = '';
    for (var pages = 0; pages < root.BK_ALL_PAGES; pages++) {
      var query = Object.assign({ from: want.from, to: want.to, limit: root.BK_PAGE, order: 'desc' }, after ? { after: after } : {});
      var reply = await root.api('booksDaybook', { query: query });
      currency = reply.currency;
      out = out.concat(reply.entries || []);
      after = reply.next;
      if (!after) break;
    }
    return { entries: out.reverse(), currency: currency, more: !!after };
  }

  /** what one entry cost: its lines on cost ledgers, debit less credit; null where the person may not see the amounts */
  function costOf(entry, costs, currency) {
    var lines = (entry.lines || []).filter(function (line) { return costs[line.code]; });
    if (!lines.length || lines.some(function (line) { return line.dr_minor === null || line.cr_minor === null; })) return null;
    return root.CBMoney.sumMinor(lines, currency, function (line) { return line.dr_minor - line.cr_minor; }); /* sum-ok: the server's own lines of one entry */
  }

  /** the entries as the window's lines. Costs leave out an entry that was taken back and the one that took it back */
  function linesFor(area, read, accounts) {
    var costs = {};
    accounts.forEach(function (one) { if (one.nature === 'expense') costs[one.code] = true; });
    return read.entries.filter(function (entry) { return area !== 'cost' || (!entry.reversed_by && !entry.reverses_entry_id); }).map(function (entry) {
      var minor = area === 'cost' ? costOf(entry, costs, read.currency) : root.dayBookTotal(entry);
      var day = String(entry.posting_date).slice(0, 10);
      var line = { entry_id: entry.entry_id, entry_no: entry.entry_no, date: day, party_name: root.CBDaybookName(entry, read.entries), what: entry.narration || '', source_chit_id: entry.source_chit_id };
      return { key: entry.entry_id, day: day, minor: Number(minor) || 0, line: line };
    }).filter(function (one) { return one.minor > 0; }); /* sum-ok: a chart point needs an amount */
  }

  /** the foot: how many of them are shown, and their total */
  function footHtml(currency, more) {
    return function (shown, all) {
      var total = root.CBMoney.sumMinor(shown, currency, function (entry) { return entry.minor; }); /* sum-ok: the amounts of the lines shown */
      var said = root.txf('Shown {count} of {total}', { count: shown.length, total: all.length }) + ' · ' + root.bkMoney(total, currency);
      return '<div class="bgw-foot"><span data-testid="analytics-foot">' + root.esc(said) + '</span>' + (more ? '<span class="bd-why" role="status">' + root.esc(root.tx('Not every entry was read. Choose a shorter period.')) + '</span>' : '') + '</div>';
    };
  }

  /** every entry of the area in the window, as one list with its foot */
  async function showList(want, accounts, opener) {
    var title = want.area === 'cost' ? root.tx('Costs, every entry') : root.tx('Day book, all entries');
    var waits = root.CBLedgerWindow.reading(title, opener);
    var read = await entriesOf(want);
    if (!waits()) return; /* shut, or another area was taken */
    var entries = linesFor(want.area, read, accounts);
    var whose = root.txf('{from} to {to}', { from: root.bkDate(want.from), to: root.bkDate(want.to) }) + ' · ' + read.currency;
    var host = { plain: true, title: title, whose: whose, footHtml: footHtml(read.currency, read.more) };
    var reply = { entries: entries, lines: entries.map(function (one) { return one.line; }), currency: read.currency, account: {} };
    await root.CBLedgerWindow.list({ host: host, reply: reply, currency: read.currency, from: want.from, to: want.to, opener: opener, areas: areas(accounts, want.area) });
  }

  /** the area asked for: one ledger's window, or the list of entries; a failure is said */
  async function show(want, accounts, opener) {
    var area = want.area === 'bank' ? 'ledger:' + bankCode(accounts) : want.area;
    asked = { want: want, opener: opener };
    try {
      if (area.indexOf('ledger:') === 0) return await root.CBLedgerWindow.open(area.slice(7), want.from, want.to, opener, null, areas(accounts, area));
      await showList(Object.assign({}, want, { area: area }), accounts, opener);
    } catch (failure) {
      root.bkQuiet('analytics', failure);
      root.toast(root.cbWindowShutWords());
    }
  }

  /** the icon pressed: the window's file and the ledgers are read, then the page's area opens */
  async function open(want, opener) {
    try {
      var got = await Promise.all([root.api('booksAccounts'), root.CBLedgerWindow ? null : root.CBLate.file('books-ledger-window.js', 'CBLedgerWindow')]);
      await show(want, (got[0] && got[0].accounts) || [], opener);
    } catch (failure) {
      root.bkQuiet('analytics', failure);
      root.toast(root.cbWindowShutWords());
    }
  }

  root.CBAnalytics = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
