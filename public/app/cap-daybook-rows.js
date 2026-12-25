/* app/cap-daybook-rows.js — THE DAY BOOK, ONE ROW AN ENTRY (the owner, 25 Dec 2026): date · what · debit account · credit account · amount · evidence, under month headings with their count.
 * ID        BKS032
 * OWNER     cb-accounting
 * RISK      ui (screen form only; off leaves the Day book as it was)
 * CARD      14-accounting/books
 * OWNS      the columns, the month headings and the "shown of" figure of the Table view while the switch part 'daybook' is on: nothing else of the list, and no figure of its own
 * CALLED BY cap-books.js bkDvMount (CBDayRows.options over the list it declares); loaded by accounts-start.js; tests/books-daybook-rows.test.cjs
 * ⭐ OFF IS TODAY: no switch, a phone, or another "View as" leaves the declared list untouched. ⭐ NOTHING IS ADDED UP: the amount is the server's total of the entry, a month's count the server's own.
 * ⭐ NOTHING IS LOST: the entry opens as before (all lines, number, author, history); Mark, evidence, Saved and every chooser column stay.
 */
'use strict';
(function (root) {
  /** is the one-row form drawn now: the switch part is on, the Table is the view, and the screen is not a phone */
  function on() {
    return typeof root.bookForm === 'function' && root.bookForm('daybook') && !!root.CBDayView && root.CBDayView.mode() === 'A' && !(root.CBList && root.CBList.isPhone());
  }
  /** the account of one side of an entry: the first that is not tax (else the tax one), and how many more stand on that side */
  function side(entry, key) {
    var lines = (entry.lines || []).filter(function (line) { return Number(line[key]) > 0; }); /* sum-ok: which side the line stands on, nothing is added */
    var main = lines.filter(function (line) { return !root.dayBookIsTaxLine(line); })[0] || lines[0];
    return main ? { name: String(main.name || ''), more: lines.length - 1 } : { name: '', more: 0 };
  }
  /** "Motor vehicle expenses and 1 more", as markup, the whole of it on hover */
  function sideHTML(entry, key, testid) {
    var found = side(entry, key), words = found.more ? found.name + ' ' + root.txf('and {n} more', { n: found.more }) : found.name;
    return '<span class="dbr-acct" data-testid="' + testid + '-' + root.esc(entry.entry_no) + '" title="' + root.esc(words) + '">' + root.esc(words) + '</span>';
  }
  /** the three columns the form adds: both sides by name, then the one amount */
  function columns(currency) {
    var account = function (key, label, field, testid) {
      return { key: key, label: root.tx(label), prio: 1, keep: true, html: true, w: 200, maxw: 200, minw: 120, cell: function (entry) { return sideHTML(entry, field, testid); }, value: function (entry) { return side(entry, field).name; } };
    };
    var amount = { key: 'amount', label: root.tx('Amount'), prio: 1, num: true, keep: true, html: true, w: 92, sort: 'amount', cell: function (entry) { var total = root.dayBookTotal(entry); return '<span data-testid="db-amount-' + root.esc(entry.entry_no) + '">' + (total == null ? '' : root.CBDayView.plain(total, currency)) + '</span>'; } };
    return [account('dracc', 'Debit a/c', 'dr_minor', 'db-dracc'), account('cracc', 'Credit a/c', 'cr_minor', 'db-cracc'), amount];
  }
  /** the month's heading says how many entries it holds (the server's count); day and week keep their own figures */
  function group(declared) {
    var fig = function (rows, mode, key) {
      if (mode !== 'month') return declared.fig(rows, mode, key);
      var count = root.bkDvGroupEntries(mode, key);
      return count == null ? '' : root.txn('{count} entry', '{count} entries', count);
    };
    return Object.assign({}, declared, { default: 'month', fig: fig });
  }
  /** one column for what stands behind an entry: the evidence chip, then the Mark and Saved chips the page already draws, side by side */
  function proof(byKey) {
    var parts = ['evidence', 'mark', 'flag'].filter(function (key) { return byKey[key]; }).map(function (key) { return byKey[key]; });
    if (!parts.length) return [];
    var width = parts.length > 2 ? 150 : 126; /* three chips stand on one line */
    return [Object.assign({}, parts[0], { prio: 1, keep: true, w: width, maxw: width, minw: width, html: true, cell: function (entry) { return '<span class="dbr-proof">' + parts.map(function (part) { return part.cell(entry); }).join('') + '</span>'; } })];
  }
  /** the declared list, redrawn as one row an entry; its own saved columns and grouping (key 'daybook-rows'), so the old view's choices do not fold into it */
  function options(declared, currency) {
    var byKey = {}, what = { key: 'desc', label: root.tx('What'), prio: 1, stretch: true, minw: 150, html: true, cell: function (entry) { return '<span class="dbr-what">' + root.CBDayView.headLine(entry) + '</span>'; }, value: function (entry) { return root.CBDayView.reason(entry); } };
    declared.columns.forEach(function (column) { byKey[column.key] = column; });
    var date = Object.assign({}, byKey.date, { w: 104, maxw: 104, minw: 100, keep: true });
    var shown = [date, what].concat(columns(currency), proof(byKey));
    var taken = { date: 1, desc: 1, debit: 1, credit: 1, amount: 1, evidence: 1, mark: 1, flag: 1 };
    var total = root.BK && root.BK.dv && root.BK.dv.r ? root.BK.dv.r.total : null;
    var rest = declared.columns.filter(function (column) { return !taken[column.key]; });
    var list = Object.assign({}, declared, { key: 'daybook-rows', view: 'grid', columns: shown.concat(rest), defaultCols: shown.map(function (column) { return column.key; }), group: group(declared.group), total: total });
    delete list.gist;
    delete list.gistHtml;
    delete list.gistTid;
    return list;
  }
  root.CBDayRows = { on: on, side: side, options: options };
})(typeof window !== 'undefined' ? window : globalThis);
