/* app/place-risk-compliance.js — the Compliance part of Risk & Compliance: three counts and one list (What, Period, Due, State, Proof, Next step), from the rows GET /api/books/risk answers.
 * ID        LIB016
 * OWNER     cb-compliance
 * OWNS      the registration 'compliance' (switch word "risk-compliance"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ the server's compliance rows in the shared list; a count filters them
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's rows, counts and days; nothing is counted here)
 */
'use strict';
(function (root) {
  var COUNTS = [['not_in_order', 'Not in order'], ['in_order', 'In order'], ['not_looked', 'Not looked at yet']];
  /** which of the three counts is pressed ('' = all), and the list on the page */
  var view = { show: '', rows: [], say: null, list: null };
  var PAPER_WORDS = { expired: 'Expired', renew_soon: 'Renew soon', valid: 'Valid', no_end: 'No end date given' };
  /** where a row is put right, by its screen; a privacy request has no screen yet */
  var STEPS = { gstclose: 'Open returns', payables: 'Open Payables', readiness: 'Renew', daybook: 'Open the Day book' };

  /** the state of a row in words, from what the server said */
  function stateWords(one, say) {
    if (one.paper) return say.tx(PAPER_WORDS[one.paper]);
    if (one.check === 'returns' && one.state !== 'coming' && one.state !== 'not_looked') return say.tx(one.state === 'in_order' ? 'Closed in the books' : 'Not closed in the books');
    if (one.state === 'coming') return say.tx('Coming');
    if (one.check === 'receipts') return say.txf(one.count === 1 ? '{n} entry' : '{n} entries', { n: one.count });
    if (one.check === 'tax_invoices' && one.count) return say.txf('{n} without one', { n: one.count });
    return say.tx(one.state === 'in_order' ? 'In order' : one.state === 'not_in_order' ? 'Late' : 'Not looked at yet');
  }
  /** the day a row is about: its due day, or the last day a paper is valid, with the days left when it is to be renewed soon */
  function dueWords(one, say) {
    var before = one.earlier_until ? ' · ' + say.txf('earlier: valid until {date}', { date: say.date(one.earlier_until) }) : ''; /* CMP-62: the record before the last save */
    if (one.valid_until) return say.txf('valid until {date}', { date: say.date(one.valid_until) }) + (one.paper === 'renew_soon' ? ' · ' + say.txf(one.days_left === 1 ? '{n} day left' : '{n} days left', { n: one.days_left }) : '') + before;
    var late = one.check === 'returns' && one.state === 'not_in_order' && one.days ? ' · ' + say.txf(one.days === 1 ? '{n} day late' : '{n} days late', { n: one.days }) : '';
    return (one.due ? say.date(one.due) + late : '') + before;
  }
  /** what the server holds that says so: what, when, by whom */
  function proofWords(one, say) {
    var proof = one.proof;
    if (!proof) return '';
    return [say.tx(proof.what), proof.at ? say.date(proof.at) : '', proof.by || ''].filter(Boolean).join(' · ');
  }
  /** the next step's link; nothing for a row in order with nothing to renew, or with no screen */
  function stepLink(one, say) {
    var words = STEPS[one.screen];
    if (!words || (one.state === 'in_order' && one.paper !== 'renew_soon') || (one.state === 'coming' && one.screen !== 'gstclose')) return '';
    var paper = one.screen === 'readiness' ? one.key.split('|').slice(1).concat(one.what) : null;
    if (paper && one.state === 'not_looked') words = 'Add this paper';
    else if (paper && !(typeof bookForm === 'function' && bookForm('renew'))) return ''; /* Renew is off until a paper's earlier record is kept (CMP-62) */
    var href = paper ? '/app.html?renew=' + encodeURIComponent(paper.join('|')) : '/accounts.html' + (one.period_key && one.state === 'not_in_order' ? '?period=' + encodeURIComponent(one.period_key) : '') + '#' + one.screen;
    return '<a data-cbsid="BKS031-B14" href="' + say.esc(href) + '" target="_blank" rel="noopener">' + say.esc(say.tx(words)) + '</a>';
  }
  /** a paper saved by mistake: the record before the last save can be made current again (the one replaced is kept too) */
  function putBackButton(one, say) {
    return one.earlier ? ' <button type="button" class="btn" data-cbsid="BKS031-B16" data-rk-putback="' + say.esc(one.key) + '">' + say.esc(say.tx('Put the earlier one back')) + '</button>' : '';
  }
  /** pressed once it asks, pressed again it does it; the page is then read again */
  function putBack(button) {
    var say = view.say, paper = button.dataset.rkPutback.split('|');
    if (!button.dataset.sure) {
      button.dataset.sure = '1';
      button.textContent = say.tx('Press again to put it back');
      return;
    }
    button.disabled = true;
    api('paperPutBack', { body: { standard_key: paper[1], doc_key: paper[2] } }).then(
      function () { if (typeof rkView === 'function') rkView(); },
      function (failure) {
        button.disabled = false;
        button.textContent = typeof cbRefusalSaid === 'function' ? cbRefusalSaid(failure, say.tx('Not put back')) : say.tx('Not put back');
      }
    );
  }
  function columns(say) {
    var column = function (key, label, prio, width, words) { return { key: key, label: say.tx(label), prio: prio, w: width, html: true, cell: function (one) { return words(one); } }; };
    return [
      column('what', 'What', 1, 280, function (one) { return say.esc(say.tx(one.what)); }),
      column('period', 'Period', 3, 120, function (one) { return say.esc(one.period || ''); }),
      column('due', 'Due', 2, 220, function (one) { return say.esc(dueWords(one, say)); }),
      column('state', 'State', 1, 180, function (one) { return '<span' + (one.state === 'not_in_order' ? ' class="rk-neg"' : '') + '>' + say.esc(stateWords(one, say)) + '</span>'; }),
      column('proof', 'Proof', 4, 240, function (one) { return say.esc(proofWords(one, say)); }),
      column('step', 'Next step', 2, 180, function (one) { return stepLink(one, say) + putBackButton(one, say); })
    ];
  }
  var chosenRows = function () { return view.rows.filter(function (one) { return !view.show || one.state === view.show; }); };
  /** the three counts, each the server's own and each a filter; a nought is not shown */
  function countsHtml(counts, say) {
    return '<div class="rk-counts" data-testid="rk-counts">' + COUNTS.filter(function (one) { return counts[one[0]]; }).map(function (one) {
      return '<button type="button" class="btn" data-cbsid="BKS031-B13" data-rk-show="' + one[0] + '" aria-pressed="' + (view.show === one[0]) + '">' + say.esc(say.tx(one[1])) + ' <b>' + say.esc(String(counts[one[0]])) + '</b></button>';
    }).join(' ') + '</div>';
  }
  /** the list is put on the page after the part's words stand there */
  function mountList() {
    var host = typeof document === 'undefined' ? null : document.querySelector('[data-rk-reg-list]');
    if (!host || typeof CBList === 'undefined') return;
    var say = view.say;
    CBList.reset('rk-compliance');
    view.list = CBList.mount(host, {
      key: 'rk-compliance', t: say.tx, tools: { bar: false }, fill: false, store: { get: function () { return null; }, set: function () {} },
      rows: chosenRows, id: function (one) { return one.key; }, rowTid: function (one) { return 'rk-reg-' + one.check; },
      columns: columns(say), empty: { title: say.tx('Nothing to list') }
    });
  }
  function press(event) {
    var restore = event.target.closest && event.target.closest('[data-rk-putback]');
    if (restore) return putBack(restore);
    var button = event.target.closest && event.target.closest('[data-rk-show]');
    if (!button) return;
    view.show = view.show === button.dataset.rkShow ? '' : button.dataset.rkShow;
    document.querySelectorAll('[data-rk-show]').forEach(function (one) { one.setAttribute('aria-pressed', String(view.show === one.dataset.rkShow)); });
    if (view.list) view.list.refresh(chosenRows());
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', press);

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
  /** the three counts and the one list; a server without the list leaves the page's own words standing */
  function body(ctx) {
    var kind = ctx.kind, say = ctx.say;
    if (!kind.register || !kind.register.length) return '';
    view.rows = kind.register;
    view.say = say;
    setTimeout(mountList, 0);
    return taxOwed(ctx) + '<p class="hint">' + say.esc(say.tx('Checked here: tax returns, supplier tax invoices, privacy requests and the papers you hold.')) + '</p>' + countsHtml(kind.counts, say) +
      '<div data-rk-reg-list data-testid="rk-register"></div>' + (kind.more_older ? '<p class="hint">' + say.esc(say.tx('Returns closed more than 12 months ago are not listed.')) + '</p>' : '');
  }

  root.CBRiskParts.add({ key: 'compliance', order: 5, title: 'Compliance', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
