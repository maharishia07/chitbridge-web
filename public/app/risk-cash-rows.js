/* app/risk-cash-rows.js — CBRiskCash: the Cash part of Risk & Compliance as a table: what moves, and what is left after it.
 * ID        LIB013
 * OWNER     cb-finance with cb-compliance
 * OWNS      CBRiskCash.table(cash) → { rows, more, short } from the server's own day series (GET /cashflow) · CBRiskCash.html(cash, say)
 * CALLED BY cap-books-risk.js (the cash band)
 * FLOW      up to 30 days: a day that pays out or crosses zero stands alone; days that only bring money in, one after another, are one row ──▶ at most RKC_MOST rows
 *           longer (60, 90): a row a week of the view; the day that crosses zero and the lowest day stand alone ──▶ at most RKC_LONG rows
 *           The only adding is of the days joined into one row; every balance and every total is the server's.
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (words and layout; no money is kept or sent)
 */
'use strict';
(function (root) {
  var RKC_MOST = 8, RKC_LONG = 18;

  /** did the day end on the other side of zero from where it began */
  var crossed = function (before, after) { return (before < 0) !== (after < 0); };
  /** one row for one day */
  function oneDay(day) {
    return { from: day.date, to: day.date, items: day.items.slice(), in_minor: day.in_minor, out_minor: day.out_minor, balance_minor: day.balance_minor, alone: false };
  }
  /** a later day that only brought money in, put into the row before it */
  function join(row, day) {
    row.to = day.date;
    row.items = row.items.concat(day.items);
    row.in_minor += day.in_minor; /* sum-ok: the server's day figures in minor units, joined into one row */
    row.out_minor += day.out_minor; /* sum-ok: the same */
    row.balance_minor = day.balance_minor;
  }
  /** does this day get a row of its own: it crosses zero; within a month it pays out; beyond a month it is the lowest day */
  function standsAlone(cash, day, before) {
    var apart = cash.days > 30 ? day.date === (cash.lowest || {}).date : day.out_minor > 0;
    return apart || crossed(before, day.balance_minor);
  }
  /** may this day go into the row before it */
  function joins(last, alone, week) {
    return !!last && !alone && !last.alone && last.week === week;
  }
  /** the days that move money, as rows: within a month by what they do, beyond it by the week of the view they fall in */
  function rowsOf(cash) {
    var rows = [], before = cash.opening_minor;
    (cash.series || []).forEach(function (day, position) {
      if (!day.in_minor && !day.out_minor) return;
      var alone = standsAlone(cash, day, before), last = rows[rows.length - 1], week = cash.days > 30 ? Math.floor(position / 7) : 0;
      if (joins(last, alone, week)) join(last, day);
      else rows.push(Object.assign(oneDay(day), { alone: alone, week: week }));
      before = day.balance_minor;
    });
    return rows;
  }
  /** the first spell below zero → { from, to, open } (open: still below on the last day of the view), or null */
  function spellOf(cash) {
    var series = cash.series || [];
    var start = series.findIndex(function (day) { return day.balance_minor < 0; });
    if (start < 0) return null;
    var back = series.findIndex(function (day, at) { return at > start && day.balance_minor >= 0; });
    var end = back < 0 ? series.length - 1 : back - 1;
    return { from: series[start].date, to: series[end].date, open: back < 0 };
  }
  function table(cash) {
    var rows = rowsOf(cash), most = cash.days > 30 ? RKC_LONG : RKC_MOST;
    return { rows: rows.slice(0, most), more: rows.length > most, short: spellOf(cash) };
  }

  /** the head line: how long and how deep the money is short, else the lowest it goes */
  function headWords(cash, short, say) {
    var lowest = cash.lowest || {};
    if (!short) return say.txf('Nothing short. The lowest is {amount} on {date}', { amount: say.money(lowest.balance_minor), date: say.date(lowest.date) });
    var most = say.money(Math.abs(lowest.balance_minor));
    if (short.open) return say.txf('Short from {from}, still short on {to}, at most {amount}', { from: say.date(short.from), to: say.date(short.to), amount: most });
    if (short.from === short.to) return say.txf('Short on {date}, at most {amount}', { date: say.date(short.from), amount: most });
    return say.txf('Short from {from} to {to}, at most {amount}', { from: say.date(short.from), to: say.date(short.to), amount: most });
  }
  /** what one item is, beside its name */
  var KINDS = { due_in: 'bill due', due_out: 'bill due', cheque_in: 'cheque', cheque_out: 'cheque', recurring_in: 'comes round', recurring_out: 'comes round' };
  /** the tax row says where its figure stands: late returns are owed now; a coming return is an estimate until it is closed */
  function taxWords(item, others, say) {
    var words = item.overdue ? '{form} to pay from late returns' : '{form} to pay, estimated until closed';
    var said = say.txf(words, { form: item.name || say.tx('Tax') });
    return others > 0 ? said + ' · ' + say.txf('and {count} more', { count: others }) : said;
  }
  /** why the coming return's tax is in no row: the server's own line for it, never a figure worked here */
  function missingTax(cash, say) {
    var tax = cash.gst;
    if (!tax || tax.counted) return '';
    var form = tax.short || tax.form || say.tx('Tax');
    if (!tax.due_date) return say.txf('{form} to pay is not counted: {why}', { form: form, why: tax.why || say.tx('no due date is known') });
    if (!tax.payable_minor) return say.txf('No {form} to pay in the books for the return due {date}', { form: form, date: say.date(tax.due_date) });
    return say.txf('Not counted: {form} due {date}, after these {count} days', { form: form, date: say.date(tax.due_date), count: cash.days });
  }
  /** several days joined in one row: how many are due */
  function manyDays(row, say) {
    var bills = row.items.every(function (item) { return item.kind === 'due_in'; });
    return say.txf(bills ? '{count} bills due' : '{count} amounts due', { count: row.items.length });
  }
  /** the What cell: one item by name; several on one day, the largest and how many more; several days, how many are due */
  function whatWords(row, say) {
    var first = row.items[0] || {}, others = row.items.length - 1;
    if (row.from !== row.to) return manyDays(row, say);
    if (first.kind === 'gst') return taxWords(first, others, say);
    if (others > 0) return say.txf('{name} {amount} and {count} more', { name: first.name || '', amount: say.money(first.amount_minor), count: others });
    return (first.name || '') + (KINDS[first.kind] ? ' · ' + say.tx(KINDS[first.kind]) : '');
  }
  var cell = function (words, classes) { return '<td' + (classes ? ' class="' + classes + '"' : '') + '>' + words + '</td>'; };
  /** an amount, nothing for none; red only below zero */
  function moneyCell(minor, say, keep) {
    if (!minor && !keep) return cell('', 'num');
    return cell(say.esc(say.money(minor)), minor < 0 ? 'num rk-neg' : 'num');
  }
  /** say.link, when given, makes a row's words press through; `below` marks the first row under zero in words */
  function whatCell(row, at, say, below) {
    var words = say.esc(whatWords(row, say));
    var shown = say.link ? say.link(row, at, words) : words;
    return cell(below ? shown + ' <b class="rk-neg">' + say.esc(say.tx('first below zero')) + '</b>' : shown);
  }
  function rowHtml(row, say, at, below) {
    var when = row.from === row.to ? say.date(row.from) : say.txf('{from} to {to}', { from: say.date(row.from), to: say.date(row.to) });
    return '<tr>' + cell(say.esc(when), 'rk-when') + whatCell(row, at, say, below) + moneyCell(row.in_minor, say) + moneyCell(row.out_minor, say) + moneyCell(row.balance_minor, say, true) + '</tr>';
  }
  /** the tax due days inside the view that no figure can be put on yet */
  function laterHtml(cash, say) {
    var tax = cash.gst || {};
    return (tax.later_due || []).map(function (day) {
      return '<p class="hint">' + say.esc(say.txf('Not counted: {form} due {date}, sales not yet made', { form: tax.short || tax.form || say.tx('Tax'), date: say.date(day) })) + '</p>';
    }).join('');
  }
  var taxHtml = function (cash, say) { var words = missingTax(cash, say); return words ? '<p class="hint">' + say.esc(words) + '</p>' : ''; };
  /** say = { tx, txf, esc, money(minor), date(day) } are the page's own writers */
  function html(cash, say) {
    var view = table(cash), esc = say.esc;
    var head = [['When', ''], ['What', ''], ['In', 'num'], ['Out', 'num'], ['Left', 'num']].map(function (col) { return '<th class="' + col[1] + '">' + esc(say.tx(col[0])) + '</th>'; }).join('');
    var today = '<tr>' + cell(esc(say.tx('Today')), 'rk-when') + cell(esc(say.tx('Cash and bank'))) + cell('', 'num') + cell('', 'num') + moneyCell(cash.opening_minor, say, true) + '</tr>';
    var foot = '<tr><td colspan="2">' + esc(say.txf('Next {n} days', { n: cash.days })) + '</td>' + moneyCell(cash.in_minor, say, true) + moneyCell(cash.out_minor, say, true) + moneyCell(cash.closing_minor, say, true) + '</tr>';
    return '<p class="rk-cash-head"><b>' + esc(headWords(cash, view.short, say)) + '</b></p>' +
      '<div class="rk-cash-wrap"><table class="rk-cash"><thead><tr>' + head + '</tr></thead><tbody>' + today + view.rows.map(function (row, at) { return rowHtml(row, say, at, at === view.rows.findIndex(function (one) { return one.balance_minor < 0; })); }).join('') + '</tbody><tfoot>' + foot + '</tfoot></table></div>' +
      (view.more ? '<p class="hint">' + esc(say.tx('There are more days: see Open cash.')) + '</p>' : '') + taxHtml(cash, say) + laterHtml(cash, say);
  }

  root.CBRiskCash = { table: table, html: html };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBRiskCash;
})(typeof window !== 'undefined' ? window : globalThis);
