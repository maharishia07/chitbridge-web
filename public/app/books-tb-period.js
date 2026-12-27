/* app/books-tb-period.js — the Trial balance's "Opening to closing": the period box, the columns Opening · Debit · Credit · Closing and their file (the owner, 27 Dec).
 * ID        BKS004
 * OWNER     cb-accounting
 * OWNS      CBTbPeriod.list(asOf) · fit(from, asOf) · panel(from, asOf) · heads() · rows() · total() · changed(row) · csv(reply, rows)
 * CALLED BY app/books-tb-row.js; loaded by accounts.html; tests/tb-row-form.test.cjs
 * FLOW      days picked here ──▶ GET /trial-balance?asOf&from ──▶ the server's opening, period and closing figures ──▶ drawn as answered
 * ⭐ NOTHING IS ADDED UP HERE: every figure and every total is the server's; a nothing is a dash. Only days are worked out here, never money.
 * CARD      14-accounting/books
 * RISK      money
 */
'use strict';
(function (root) {
  var MONTHS_BACK = 24;

  function isoDate(year, month, day) {
    return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  }
  /** the year of the books a day is in, named by the year it starts */
  function bookYear(day) {
    var start = root.bkYearStart();
    return Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) >= start ? 0 : 1);
  }
  function monthOf(day) {
    return day.slice(0, 7) + '-01';
  }
  /** the quarter of the books' year holding a month (0-based): its first day and its last */
  function quarter(year, month) {
    var into = (month - (root.bkYearStart() - 1) + 12) % 3;
    return { from: isoDate(year, month - into, 1), to: isoDate(year, month - into + 3, 0) };
  }
  /** the periods offered: each month back to the books' start, this quarter, last quarter, this year to date */
  function list(today) {
    var first = root.bkBooksStartMonth() || '', year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)) - 1, out = [];
    for (var back = 0; back < MONTHS_BACK; back++) {
      var from = isoDate(year, month - back, 1), end = isoDate(year, month - back + 1, 0);
      if (first && from.slice(0, 7) < first) break;
      out.push({ from: from, to: end > today ? today : end, words: root.bkDate(from) + ' – ' + root.bkDate(end > today ? today : end) });
    }
    var now = quarter(year, month), prior = quarter(year, month - 3);
    out.push({ from: now.from, to: now.to > today ? today : now.to, words: root.tx('This quarter') }); /* sum-ok: a quarter not yet ended stops today; dates only */
    out.push({ from: prior.from, to: prior.to, words: root.tx('Last quarter') });
    out.push({ from: root.bkFyFrom(), to: today, words: root.tx('This year to date') });
    return out;
  }
  /** the first day the read may carry with this last day: the one picked, else the month's first (never after it, never another year) */
  function fitFrom(from, asOf) {
    return from && from <= asOf && bookYear(from) === bookYear(asOf) ? from : monthOf(asOf);
  }
  /** what is wrong with two typed days, '' when they can be read */
  function refusal(from, to, today) {
    if (!/^(19|20)\d\d-\d\d-\d\d$/.test(from) || !/^(19|20)\d\d-\d\d-\d\d$/.test(to)) return root.tx('Pick both days');
    if (from > to || to > today) return root.tx('The first day must come before the last, and not after today'); /* sum-ok: checks the two days the person typed */
    return bookYear(from) === bookYear(to) ? '' : root.tx('Pick two days inside one financial year');
  }
  /** the box: the offered periods, then two other days */
  function panel(from, asOf) {
    var today = root.bkToday();
    var picks = list(today).map(function (item) {
      var on = item.from === from && item.to === asOf;
      return root.CBTopRow.pickButton({ key: 'period', value: item.from + '|' + item.to, words: item.words, chosen: on, code: 'BKS004-S01', testid: 'tbr-period-' + item.from + '-' + item.to });
    }).join('');
    var box = function (name, words, value) {
      return '<label style="display:flex;gap:8px;align-items:center;padding:4px 10px">' + root.esc(root.tx(words)) + ' <input type="date" data-cbdate data-cbsid="BKS004-S01" data-testid="tbr-' + name + '" data-tbr-' + name + ' max="' + today + '" value="' + root.esc(value) + '"></label>';
    };
    return picks + box('from', 'From', from) + box('to', 'To', asOf) +
      '<p data-testid="tbr-days-said" role="status" style="margin:0;padding:2px 10px"></p><button type="button" data-cbsid="BKS004-B05" data-testid="tbr-days" data-tbr-days style="margin:4px 10px">' + root.esc(root.tx('Show these days')) + '</button>';
  }
  /** an opening or closing balance: the server's one side, said; a dash for nothing */
  function side(dr, cr, currency) {
    if (Number(dr) > 0) return root.esc(root.bkMoney(dr, currency)) + ' Dr';
    return Number(cr) > 0 ? root.esc(root.bkMoney(cr, currency)) + ' Cr' : '–';
  }
  function moved(minor, currency) {
    return Number(minor) > 0 ? root.esc(root.bkMoney(minor, currency)) : '–';
  }
  function changed(row) {
    return Number(row.period_dr_minor) > 0 || Number(row.period_cr_minor) > 0; /* sum-ok: a zero test: did the account move in the period */
  }
  /** what a column orders by: a balance on the credit side reads below nothing */
  var VALUES = {
    opening: function (row) { return Number(row.opening_dr_minor) > 0 ? Number(row.opening_dr_minor) : -Number(row.opening_cr_minor || 0); }, /* sum-ok: the server's debit or credit opening, whichever it sent, signed for sorting */
    debit: function (row) { return Number(row.period_dr_minor || 0); },
    credit: function (row) { return Number(row.period_cr_minor || 0); },
    closing: function (row) { return Number(row.dr_minor) > 0 ? Number(row.dr_minor) : -Number(row.cr_minor || 0); } /* sum-ok: the server's debit or credit closing, whichever it sent, signed for sorting */
  };
  var COLUMNS = [['code', 'Code'], ['ledger', 'Ledger'], ['opening', 'Opening {d}', 'from'], ['debit', 'Debit'], ['credit', 'Credit'], ['closing', 'Closing {d}', 'asOf']];
  function heads(read) {
    return COLUMNS.map(function (column) {
      var words = column[2] ? root.txf(column[1], { d: root.bkDate(read[column[2]]) }) : root.tx(column[1]);
      return { key: column[0], words: words, num: column[0] !== 'code' && column[0] !== 'ledger' ? 1 : 0 };
    });
  }
  function rowHtml(read, row) {
    var link = root.bkDrillLink(row.code, row.name, 'tb', read.from, read.asOf, 'tb', root.tx('Trial balance'), null, true, row.dr_minor || row.cr_minor);
    var unmatched = row.clearing_unmatched ? ' <span class="optchip" data-testid="tb-unmatched-' + root.esc(row.code) + '">' + root.esc(root.tx('not yet matched to sales')) + '</span>' : '';
    var cell = function (testid, words) { return '<td class="num" data-testid="' + testid + '">' + words + '</td>'; };
    var carried = row.carried ? root.bkCarriedWords(row.carried, read.currency) : ''; /* retained earnings: the computed roll, said in the page's one sentence */
    var said = carried ? '<small data-testid="tb-carried" style="display:block">' + root.esc(carried) + '</small>' : '';
    return '<tr><td class="mono">' + root.esc(row.code) + '</td><td>' + link + unmatched + said + '</td>' +
      cell('tb-opening', side(row.opening_dr_minor, row.opening_cr_minor, read.currency)) + cell('tb-period-dr', moved(row.period_dr_minor, read.currency)) +
      cell('tb-period-cr', moved(row.period_cr_minor, read.currency)) + cell('tb-closing', side(row.dr_minor, row.cr_minor, read.currency)) + '</tr>';
  }
  /** the server's six totals: a balance column says both its sides */
  function total(read, hidden) {
    var reply = read.reply, money = function (minor) { return root.esc(root.bkMoney(minor, read.currency)); };
    var both = function (dr, cr) { return money(dr) + ' Dr<br>' + money(cr) + ' Cr'; };
    return '<tr><td></td><td><b>' + root.esc(root.tx('Total')) + '</b>' + (hidden ? ' <small>' + root.esc(root.txf('{n} lines that did not move are hidden; the totals include them', { n: hidden })) + '</small>' : '') + '</td>' +
      '<td class="num"><b>' + both(reply.total_opening_dr_minor, reply.total_opening_cr_minor) + '</b></td><td class="num"><b>' + money(reply.total_period_dr_minor) + '</b></td><td class="num"><b>' + money(reply.total_period_cr_minor) + '</b></td>' +
      '<td class="num"><b><span data-testid="tb-dr">' + money(reply.total_dr_minor) + '</span> Dr<br><span data-testid="tb-cr">' + money(reply.total_cr_minor) + '</span> Cr</b></td></tr>';
  }
  /** the file: the same columns, a balance as a debit and a credit column so a spreadsheet reads numbers; the lines in the order given */
  function csvText(reply, rows, asOf) {
    var csvFigure = function (minor) { return root.bkTbCsvMoney(minor, reply.currency); };
    var opening = root.txf('Opening {d}', { d: root.bkDate(reply.from) }), closing = root.txf('Closing {d}', { d: root.bkDate(asOf) });
    var names = [root.tx('Code'), root.tx('Ledger'), opening + ' Dr', opening + ' Cr', root.tx('Debit'), root.tx('Credit'), closing + ' Dr', closing + ' Cr']; /* the screen's own headings */
    var lines = [names].concat(rows.map(function (row) {
      return [row.code, row.name].concat([row.opening_dr_minor, row.opening_cr_minor, row.period_dr_minor, row.period_cr_minor, row.dr_minor, row.cr_minor].map(csvFigure));
    }));
    lines.push(['', 'Total'].concat([reply.total_opening_dr_minor, reply.total_opening_cr_minor, reply.total_period_dr_minor, reply.total_period_cr_minor, reply.total_dr_minor, reply.total_cr_minor].map(csvFigure)));
    return lines.map(function (line) { return line.map(root.bkCsvCell).join(','); }).join('\r\n') + '\r\n';
  }

  root.CBTbPeriod = { list: list, fit: fitFrom, refusal: refusal, panel: panel, heads: heads, rowHtml: rowHtml, total: total, changed: changed, values: VALUES, csv: csvText };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBTbPeriod;
})(typeof window !== 'undefined' ? window : globalThis);
