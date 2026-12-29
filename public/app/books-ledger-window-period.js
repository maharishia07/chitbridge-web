/* app/books-ledger-window-period.js — which days of a ledger its window shows: the period it was opened with, the whole year, one month or From and to (the owner, 27 Dec), and the foot under them.
 * OWNS      CBLedgerPeriod: span() · inSpan() · pick() · need() · whenHtml() · words() · countHtml() · footHtml() · wholeMonth() · newestMonth() · openAtNewest()
 * CALLED BY books-ledger-window.js (it reads a wider period when need() asks for one)
 * RULE      it picks days; it adds no money. Brought forward, both totals and the balance are the server's figures for the period READ, and say which days they are when fewer are shown
 * FLOW      the window's state (from, to; '' = as opened) ──▶ span() ──▶ inSpan() of the lines read ──▶ need(): the wider period to read, or nothing
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  var wording = function (text) { return root.tx(text); };
  var fill = function (text, values) { return root.txf(text, values); };
  var escape = function (text) { return root.esc(String(text === null || text === undefined ? '' : text)); };

  var isoDay = function (date) { return date.toISOString().slice(0, 10); };
  var monthEnd = function (month) { return isoDay(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))); };
  var earlier = function (one, two) { return one < two ? one : two; };
  var later = function (one, two) { return one > two ? one : two; };

  /** the financial year the window was opened in, up to today (or the opened period's own end) */
  function yearOf(view) {
    var day = root.bkFyFrom().slice(4), year = Number(view.from.slice(0, 4));
    if (view.from < year + day) year -= 1;
    var end = new Date(Date.parse(year + 1 + day + 'T00:00:00Z') - 86400000);
    return { from: year + day, to: later(earlier(isoDay(end), root.bkToday()), view.to) };
  }

  /** the days shown */
  function span(view) {
    var state = view.state;
    return state.from ? { from: state.from, to: state.to } : { from: view.from, to: view.to };
  }

  function inSpan(entries, range) {
    return entries.filter(function (entry) { return entry.day >= range.from && entry.day <= range.to; });
  }

  /** what a press in When asks for: { from, to }, '' and '' for the period as opened. value = 'year', 'YYYY-MM', or { end: 'from'|'to', day } from a date box */
  function pick(view, value) {
    if (value === 'year') return yearOf(view);
    if (typeof value === 'string') return value ? { from: value + '-01', to: monthEnd(value) } : { from: '', to: '' };
    var range = span(view);
    range = { from: range.from, to: range.to };
    if (value.day) range[value.end] = value.day;
    return range.from > range.to ? { from: range.to, to: range.from } : range; /* sum-ok: puts the two days the person chose in order */
  }

  /** the period to read for these days, or null when what is read holds them: the whole year is read with it, so the next pick needs no read */
  function need(view, range) {
    var held = view.held, wanted = range.from ? range : { from: view.from, to: view.to };
    if (wanted.from >= held.from && wanted.to <= held.to) return null; /* sum-ok: is the period asked for already read */
    var year = yearOf(view);
    return { from: earlier(earlier(wanted.from, year.from), held.from), to: later(later(wanted.to, year.to), held.to) };
  }

  /** the months of the year, each with its first day */
  function monthsOf(year) {
    var out = [], month = year.from.slice(0, 7);
    while (month <= year.to.slice(0, 7) && out.length < 12) {
      out.push(month);
      month = isoDay(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1))).slice(0, 7);
    }
    return out;
  }

  var shortMonth = function (month) { return root.monthNames('short')[Number(month.slice(5, 7)) - 1].replace(/\b(Sept|June|July)\b/, function (word) { return word.slice(0, 3); }); };

  /** what the days chosen are called; '' for the period as opened */
  function words(view, dayWords) {
    var state = view.state;
    if (!state.from) return '';
    var year = yearOf(view), month = state.from.slice(0, 7);
    if (state.from === year.from && state.to === year.to) return wording('Whole year');
    if (state.from === month + '-01' && state.to === monthEnd(month)) return shortMonth(month) + ' ' + month.slice(0, 4);
    return fill('{from} to {to}', { from: dayWords(state.from, 'full'), to: dayWords(state.to, 'full') });
  }

  /** the month before and after, for the window's top line: from a longer period the earlier arrow takes the newest month of the year; at either end an arrow is off */
  function stepHtml(view) {
    var months = monthsOf(yearOf(view)), range = span(view), month = range.from.slice(0, 7);
    var one = range.from === month + '-01' && range.to >= earlier(monthEnd(month), view.to) && range.to <= monthEnd(month);
    var at = one && months.indexOf(month) >= 0 ? months.indexOf(month) : months.length;
    var arrow = function (end, mark, label, to) {
      return '<button data-cbsid="BKS014-C36" type="button" class="bks-btn lw-step" data-testid="ledger-window-month-' + end + '" data-what="when" data-value="' + (to || '') + '" aria-label="' + escape(wording(label)) + '"' + (to ? '' : ' disabled') + ' onclick="CBLedgerWindow.press(this.dataset)">' + mark + '</button>';
    };
    var name = at < months.length ? shortMonth(month) + ' ' + month.slice(0, 4) : wording('All months');
    return '<span class="lw-month">' + arrow('before', '‹', 'Month before', months[at - 1]) + '<span data-testid="ledger-window-month">' + escape(name) + '</span>' + arrow('after', '›', 'Month after', months[at + 1]) + '</span>';
  }

  /** When: the whole year, each month of it, and From and to in the house date box */
  function whenHtml(view) {
    var year = yearOf(view), state = view.state;
    var chip = function (value, label, on) {
      return '<button data-cbsid="BKS014-C36" type="button" class="cbdays-chip" data-testid="ledger-window-when-' + value + '" data-what="when" data-value="' + value + '" aria-pressed="' + on + '" onclick="CBLedgerWindow.press(this.dataset)">' + escape(label) + '</button>';
    };
    var months = monthsOf(year).map(function (month) { return chip(month, shortMonth(month), state.from === month + '-01' && state.to === monthEnd(month)); });
    var box = function (end, label) {
      var range = span(view);
      return '<label class="bulk-day">' + escape(wording(label)) + ' <input data-cbsid="BKS014-C37" type="date" data-cbdate data-testid="ledger-window-' + end + '" data-what="' + end + '" value="' + range[end] + '" min="' + earlier(year.from, view.held.from) + '" max="' + year.to + '" onchange="CBLedgerWindow.typed(this)"></label>';
    };
    return '<div class="lw-set">' + chip('year', wording('Whole year'), state.from === year.from && state.to === year.to) + months.join('') + '</div><div class="lw-set">' + box('from', 'From') + box('to', 'To') + '</div>';
  }

  /** what is shown of the entries read, and how much it adds up to; said = { total (words), why (the same-day rule, when it is on) } */
  function countHtml(shown, all, said) {
    var count = fill('Shown {shown} of {all} entries · {total}', { shown: shown.length, all: all.length, total: said.total });
    return '<span><b data-testid="ledger-window-count">' + escape(count) + '</b>' + (said.why ? ' <small class="bd-why">' + escape(said.why) + '</small>' : '') + '</span>';
  }

  /** REP-86: opened from a statement line: what its entries make (a Profit and loss line is the period's movement), and in one sentence the difference when the line said something else */
  function saidHtml(view) {
    if (!view.said) return '';
    var made = root.bkDrillFigure(view.first || view.reply, view.said.tab, view.currency), said = view.said.minor; /* the line pressed spoke of the period opened, whatever is read since */
    var amount = function (minor) { return root.bkMoney(minor, view.currency); };
    var gap = said === null ? 0 : root.CBMoney.diffMinor(Math.abs(said), Math.abs(Number(made.minor)), view.currency);
    var figure = view.said.tab === 'pl' ? '<span data-testid="ledger-window-movement">' + escape(wording('movement in the period')) + ' <b>' + escape(root.bkDrCr(made.minor, view.currency)) + '</b></span>' : '';
    return figure + (gap ? '<span class="pe-bad" data-testid="ledger-window-differs">' + escape(fill('The line you pressed says {line} and these entries make {entries}: a difference of {difference}.', { line: amount(Math.abs(said)), entries: amount(Math.abs(Number(made.minor))), difference: amount(Math.abs(gap)) })) + '</span>' : '');
  }

  /** the foot: what is shown of what was read, then the server's figures for the period read; parts = { count, opened, totals, cut, balance } as html */
  function footHtml(view, parts, dayWords) {
    var range = span(view), held = view.held;
    var fewer = range.from > held.from || range.to < held.to; /* sum-ok: is the period asked for narrower than the one read */
    var whose = fewer ? '<small data-testid="ledger-window-foot-days">' + escape(fill('Side counts, brought forward, totals and balance are for {from} to {to}.',{ from: dayWords(held.from, 'full'), to: dayWords(held.to, 'full') })) + '</small>' : '';
    return '<div class="bgw-foot">' + parts.count + parts.opened + parts.totals + saidHtml(view) + parts.cut + whose + parts.balance + '</div>';
  }

  /** a ledger's foot: what is shown of what was read, brought forward, both sides' totals and the balance, whatever side is shown or hidden by the boxes; tools = { amount, total, side(side) } */
  function ledgerFoot(view, shown, all, tools, dayWords) {
    var totals = view.sides.slice().sort(function (one) { return one.key === 'dr' ? -1 : 1; }).map(function (side) { return '<span data-testid="ledger-window-total-' + side.key + '">' + escape(wording(side.words)) + ' <b>' + escape(tools.amount(tools.side(side))) + '</b></span>'; }).join('');
    return footHtml(view, {
      count: countHtml(shown, all, { total: tools.amount(tools.total(shown)), why: view.state.only === 'twins' ? wording('Same day, same amount and the same words.') : '' }), totals: totals,
      opened: '<span data-testid="ledger-window-opening">' + escape(wording('Brought forward')) + ' <b>' + escape(root.bkDrCr(view.reply.opening_minor, view.currency)) + '</b></span>',
      cut: view.reply.next ? '<span class="bd-why">' + escape(wording('Only the first entries of the period are read here.')) + '</span>' : '',
      balance: '<span class="lw-balance" data-testid="ledger-window-balance">' + escape(wording('Balance')) + ' <b>' + escape(root.bkDrCr(view.reply.closing_minor, view.currency)) + '</b></span>'
    }, dayWords);
  }

  /** the calendar stands on the top of its month, so its title and every week show */
  function wholeMonth(node) {
    var calendar = node && node.querySelector('.bgc-cal');
    var month = calendar && root.CBMonthFollow.monthAtTop(calendar, '[data-cbcal-month]', function (table) { return table.dataset.cbcalMonth; });
    var table = month && calendar.querySelector('[data-cbcal-month="' + month + '"]');
    if (table) calendar.scrollTop += table.getBoundingClientRect().top - calendar.getBoundingClientRect().top;
  }

  /** the newest month among the lines, '' when there are none */
  function newestMonth(lines) {
    return lines.reduce(function (month, entry) { return entry.day.slice(0, 7) > month ? entry.day.slice(0, 7) : month; }, ''); /* sum-ok: a compare of days */
  }

  /** on opening, the calendar and the list both start at the newest month with entries (they stood months apart before: each at its own end) */
  function openAtNewest(node, lines) {
    var month = node && newestMonth(lines);
    if (!month) return;
    [['.bgc-list', '[data-day^="' + month + '"]'], ['.bgc-cal', '[data-cbcal-month="' + month + '"]']].forEach(function (pane) {
      var box = node.querySelector(pane[0]), first = box && box.querySelector(pane[1]);
      if (first) box.scrollTop += first.getBoundingClientRect().top - box.getBoundingClientRect().top;
    });
  }

  root.CBLedgerPeriod = { yearOf: yearOf, span: span, inSpan: inSpan, pick: pick, need: need, words: words, whenHtml: whenHtml, stepHtml: stepHtml, countHtml: countHtml, footHtml: footHtml, ledgerFoot: ledgerFoot, wholeMonth: wholeMonth, newestMonth: newestMonth, openAtNewest: openAtNewest };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBLedgerPeriod;
})(typeof window !== 'undefined' ? window : globalThis);
