/**
 * books-journal-choose.js — the firm's journal list: which client and month are shown, and the Debit and Credit totals under it.
 * OWNS      the two choosers, the choice they hold, and the total lines.
 * DECIDES   nothing about a journal: rows and amounts are the server's. A total is added per currency, never across two.
 * OWNER     cb-accounting
 * CARD      16-finance/cb-finance
 * RISK      money (a read)
 * ID        SCR022
 * CALLED BY books-journals-all.js (paint: html · wire · chosen; drawList: totals)
 * FLOW      a choice → the page paints again → chosen(rows) feeds the cards and the list → totals(rows) appends one "Total" line per currency (the list unit keeps a `_total` line at the foot).
 *           The list's own search hides the total lines: they are of the chosen rows, not of the found ones.
 * REUSE     CBUiMoney.sumMinor (the one adder of minor figures) · CBLocale.date.
 */
(function (root) {
  'use strict';
  var held = { client: '', month: '' };
  /* the look of a field on this page, in the theme's own colours: the choosers and the two reason boxes */
  var FIELD = 'box-sizing:border-box;min-height:44px;padding:0 10px;border:1px solid var(--line,#DDD6C6);border-radius:9px;background:var(--card,#fff);color:var(--ink,#1D1B16);font:inherit';

  function words(s) { return typeof root.tx === 'function' ? root.tx(s) : s; }
  function reset() { held.client = ''; held.month = ''; }

  /** the debit and the credit of a row: a draft may not balance yet, so it carries its credit of its own */
  function debit(row) { return row.total_minor; }
  function credit(row) { return row.state === 'draft' || row._total ? row.credit_minor : row.total_minor; }

  function monthOf(row) { return String(row.date || '').slice(0, 7); }
  /** a choice that no row read now carries is let go: the chooser would show "All" while the list stayed filtered to nothing */
  function prune(rows) {
    if (!rows.length) return; /* nothing listed (nothing read yet, or a tab with no journal) hides nothing: the choice is kept */
    if (held.client && !rows.some(function (row) { return row.client.entity_id === held.client; })) held.client = '';
    if (held.month && !rows.some(function (row) { return monthOf(row) === held.month; })) held.month = '';
  }

  function monthName(month) {
    var at = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15);
    return (root.CBLocale && root.CBLocale.date(at, { month: 'short', year: 'numeric', timeZone: 'UTC' })) || month;
  }

  function select(testid, label, all, options, value) {
    return '<select data-cbsid="' + (testid === 'jn-client' ? 'SCR022-S04' : 'SCR022-S05') + '" class="inp" data-testid="' + testid + '" aria-label="' + root.esc(label) + '" style="' + FIELD + ';max-width:min(100%,360px)"><option value="">' + root.esc(all) + '</option>' +
      options.map(function (option) { return '<option value="' + root.esc(option[0]) + '"' + (option[0] === value ? ' selected' : '') + '>' + root.esc(option[1]) + '</option>'; }).join('') + '</select>';
  }

  /** the choosers, from the rows read: a client or a month with no journal is not offered */
  function html(rows) {
    prune(rows);
    var clients = new Map(), months = new Set();
    rows.forEach(function (row) {
      clients.set(row.client.entity_id, row.client.name || '—');
      if (row.date) months.add(monthOf(row));
    });
    var byName = Array.from(clients).sort(function (one, two) { return String(one[1]).localeCompare(String(two[1])); });
    var newest = Array.from(months).sort().reverse().map(function (month) { return [month, monthName(month)]; });
    return '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0">' + select('jn-client', words('Client'), words('All clients'), byName, held.client) +
      select('jn-month', words('Month'), words('All months'), newest, held.month) + '</div>';
  }

  function wire(host, repaint) {
    [['jn-client', 'client'], ['jn-month', 'month']].forEach(function (pair) {
      var box = host.querySelector('[data-testid="' + pair[0] + '"]');
      if (box) box.onchange = function () { held[pair[1]] = box.value; repaint(); };
    });
  }

  function chosen(rows) {
    prune(rows);
    return rows.filter(function (row) { return (!held.client || row.client.entity_id === held.client) && (!held.month || monthOf(row) === held.month); });
  }

  /** one total line per currency over the rows given; a row with no amount or no currency adds nothing */
  function totals(rows) {
    var by = new Map();
    rows.forEach(function (row) {
      if (row.total_minor == null || !row.currency) return;
      if (!by.has(row.currency)) by.set(row.currency, []);
      by.get(row.currency).push(row);
    });
    return Array.from(by).map(function (pair) {
      var sum = function (side) { return root.CBUiMoney.sumMinor(pair[1].map(side), pair[0]); };
      return { _total: true, client: { entity_id: 'total', name: '' }, currency: pair[0], total_minor: sum(debit), credit_minor: sum(credit), state: '' };
    });
  }

  root.CBJournalChoose = { reset: reset, html: html, wire: wire, chosen: chosen, totals: totals, debit: debit, credit: credit, FIELD: FIELD };
})(typeof window !== 'undefined' ? window : globalThis);
