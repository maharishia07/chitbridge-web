/* app/place-risk-compliance.js — the Compliance part of Risk & Compliance as a table: What, Period, Due, Days, State, Next step, from the points GET /api/books/risk answers.
 * ID        LIB016
 * OWNER     cb-compliance
 * OWNS      the registration 'compliance' (switch word "risk-compliance"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ the server's compliance points, then the return that comes next, as rows
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; no day is counted here: the coming return shows its days when the server sends days_left)
 */
'use strict';
(function (root) {
  /** where a row is put right, by its rule; a privacy request has no screen yet */
  var NEXT = { return_overdue: ['gstclose', 'Close {period} first'], no_tax_invoice: ['payables', 'Open Payables'] };
  var cell = function (words, classes) { return '<td' + (classes ? ' class="' + classes + '"' : '') + '>' + words + '</td>'; };

  /** the next step of a row: its link, or that there is nothing to do yet */
  function step(rule, say, period, label) {
    var next = NEXT[rule];
    if (rule === 'next') return say.esc(say.tx('Nothing to do yet'));
    /* the books close a return's period before anything else; a late return opens on its own period */
    var ask = period ? '?period=' + encodeURIComponent(period) : '';
    return next ? '<a href="/accounts.html' + ask + '#' + next[0] + '" target="_blank" rel="noopener">' + say.esc(label ? say.txf(next[1], { period: label }) : say.tx(next[1])) + '</a>' : '';
  }
  /** one row of the table */
  function row(one, say) {
    return '<tr>' + cell(say.esc(one.what)) + cell(say.esc(one.period || '')) + cell(say.esc(one.due ? say.date(one.due) : '')) +
      cell(say.esc(one.days || ''), one.late ? 'num rk-neg' : 'num') + cell(say.esc(one.state || '')) + cell(step(one.rule, say, one.opens, one.rule === 'return_overdue' ? one.period : '')) + '</tr>';
  }
  /** a named point as a row */
  function pointRow(point, say) {
    if (point.rule === 'return_overdue' && point.label) {
      var days = point.days_late ? say.txf('{n} late', { n: point.days_late }) : '';
      return { rule: point.rule, what: point.form || say.tx('Return'), period: point.label, opens: point.period, due: point.date, days: days, late: true, state: say.tx('Not closed in the books') };
    }
    if (point.rule === 'privacy_request' && point.date) return { rule: point.rule, what: say.tx('Privacy request'), due: point.date, late: point.late, state: say.tx(point.late ? 'Late' : 'Open') };
    return { rule: point.rule, what: say.tx(point.words || point.rule), state: point.count ? say.txf('{n} open', { n: point.count }) : '' };
  }
  /** the points, else (too many to name) the groups with their counts; then the return that comes next */
  function rowsOf(ctx) {
    var kind = ctx.kind, say = ctx.say;
    var named = kind.items.length ? kind.items : kind.groups;
    /* late returns on top, the oldest first: the server's own due days, put in order */
    var rank = function (point) { return point.rule === 'return_overdue' ? '0' + (point.date || '') : '1'; };
    var rows = named.slice().sort(function (first, second) { return rank(first).localeCompare(rank(second)); }).map(function (point) { return pointRow(point, say); });
    var next = ctx.answer && ctx.answer.summary && ctx.answer.summary.next;
    if (next) rows.push({ rule: 'next', what: next.form || say.tx('Return'), period: next.label, due: next.date, days: next.days_left ? say.txf('in {n}', { n: next.days_left }) : '', state: say.tx('Coming') });
    return rows;
  }

  /** why the tile can give no return figure: the whole kind, or the returns check, did not run; null when both did */
  function notRead(kind) {
    if (kind.state !== 'looked') return kind.state === 'failed' ? 'Could not be read' : 'Not looked at';
    var returns = (kind.checks || []).find(function (check) { return check.key === 'returns'; });
    if (!returns || returns.state === 'looked') return null;
    return returns.state === 'failed' ? 'Returns could not be read' : 'Returns not looked at';
  }
  /** how many returns are late, and when the next one is due */
  function tile(ctx) {
    var say = ctx.say, kind = ctx.kind, missing = notRead(kind);
    if (missing) return { big: say.tx(missing), under: '', bad: false };
    var late = kind.groups.find(function (group) { return group.rule === 'return_overdue'; });
    var next = ctx.answer && ctx.answer.summary && ctx.answer.summary.next;
    var under = next ? say.txf('next due {date}', { date: say.date(next.date) }) : '';
    if (!late) return { big: say.tx('No return late'), under: under, bad: false };
    return { big: say.txf(late.count === 1 ? '{n} return late' : '{n} returns late', { n: late.count }), under: under, bad: true };
  }
  /** the tax the books owe, from the cash read's own tax line, in How we are doing's words and parts (cap-books-overview.js); '' when nothing is owed */
  function taxOwed(ctx) {
    var say = ctx.say, line = ctx.data && ctx.data.gst;
    if (typeof root.ovOwedParts !== 'function') return '';
    if (ctx.data && ctx.data.failed) return '<p class="hint">' + say.esc(say.tx('The tax owed could not be read')) + '</p>';
    if (!line || typeof line.payable_minor !== 'number') return '';
    var earlier = root.ovOwesEarlier(line), refund = root.ovRefundMinor(line);
    var minor = earlier ? line.owed_total_minor : refund === null ? line.payable_minor : refund;
    if (!minor) return '';
    var word = say.tx(line.short || 'Tax') + ' ' + say.tx(!earlier && refund !== null ? 'refund due' : 'owed');
    var parts = earlier ? root.ovOwedParts(line) : [line.due_date ? say.esc(say.txf('return due {date}', { date: say.date(line.due_date) })) : say.esc(line.why || ''), root.ovTaxLineNote(line)].filter(Boolean).join(' · ');
    return '<p class="rk-tax" data-testid="rk-tax"><b>' + say.esc(word + ' ' + say.money(minor)) + '</b><br>' + parts + '</p>';
  }
  /** nothing to list, or a check that was not made: the page's own words stand */
  function body(ctx) {
    var rows = ctx.kind.state === 'not_looked' ? [] : rowsOf(ctx);
    if (!rows.length) return '';
    var say = ctx.say, unseen = root.CBRiskWords ? root.CBRiskWords.gaps(ctx.kind, say) : '';
    var head = [['What', ''], ['Period', ''], ['Due', ''], ['Days', 'num'], ['State', ''], ['Next step', '']].map(function (col) { return '<th class="' + col[1] + '">' + say.esc(say.tx(col[0])) + '</th>'; }).join('');
    return taxOwed(ctx) + '<div class="rk-cash-wrap"><table class="rk-cash"><thead><tr>' + head + '</tr></thead><tbody>' + rows.map(function (one) { return row(one, say); }).join('') + '</tbody></table></div>' + (unseen ? '<p class="hint">' + say.esc(unseen) + '</p>' : '');
  }

  root.CBRiskParts.add({ key: 'compliance', order: 5, title: 'Compliance', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
