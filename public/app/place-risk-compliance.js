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
  var PAPER_WORDS = { expired: 'Expired', renew_soon: 'Renew soon', valid: 'Valid', no_end: 'No end date given', declared: 'Declared, no document' };
  /** where a row is put right, by its screen; a privacy request has no screen yet */
  var STEPS = { gstclose: 'Open returns', payables: 'Open Payables', readiness: 'Renew', daybook: 'Open the Day book' };

  var STATE_WORDS = { in_order: 'In order', not_in_order: 'Late', not_looked: 'Not looked at yet', coming: 'Coming' };
  /** the words for a row that is a count: entries with no receipt, supplier bills without a tax invoice; null for any other */
  function countedWords(one, says) {
    if (one.check === 'receipts') return says.txf(one.count === 1 ? '{n} entry' : '{n} entries', { n: one.count });
    return one.check === 'tax_invoices' && one.count ? says.txf('{n} without one', { n: one.count }) : null;
  }
  /** whether the books closed a return, for a return that is in order or late; null for any other row */
  function returnWords(one) {
    if (one.check !== 'returns' || (one.state !== 'in_order' && one.state !== 'not_in_order')) return null;
    return one.state === 'in_order' ? 'Closed in the books' : 'Not closed in the books';
  }
  /** the state of a row in words, from what the server said */
  function stateWords(one, says) {
    if (one.paper) return says.tx(PAPER_WORDS[one.paper]);
    return countedWords(one, says) || says.tx(returnWords(one) || STATE_WORDS[one.state] || STATE_WORDS.not_looked);
  }
  /** how long a late return has been late */
  function lateWords(one, says) {
    var late = one.check === 'returns' && one.state === 'not_in_order' && one.days;
    return late ? ' · ' + says.txf(one.days === 1 ? '{n} day late' : '{n} days late', { n: one.days }) : '';
  }
  /** the last day a paper is valid, with the days left when it is to be renewed soon */
  function validWords(one, says) {
    var soon = one.paper === 'renew_soon' ? ' · ' + says.txf(one.days_left === 1 ? '{n} day left' : '{n} days left', { n: one.days_left }) : '';
    return says.txf('valid until {date}', { date: says.date(one.valid_until) }) + soon;
  }
  /** the day a row is about: its due day, or how long its paper is valid; and what the paper said before the last save (CMP-62) */
  function dueWords(one, says) {
    var before = one.earlier_until ? ' · ' + says.txf('earlier: valid until {date}', { date: says.date(one.earlier_until) }) : '';
    if (one.valid_until) return validWords(one, says) + before;
    return (one.due ? says.date(one.due) + lateWords(one, says) : '') + before;
  }
  /** what the server holds that says so: what, when, by whom */
  function proofWords(one, says) {
    var proof = one.proof;
    if (!proof) return '';
    return [says.tx(proof.what), proof.at ? says.date(proof.at) : '', proof.by || ''].filter(Boolean).join(' · ');
  }
  /** whether a row has a next step: not one in order with nothing to renew or to date, nor one still coming (the returns screen apart) */
  function hasStep(one) {
    if (!STEPS[one.screen]) return false;
    if (one.state === 'in_order') return one.paper === 'renew_soon' || one.paper === 'no_end';
    return one.state !== 'coming' || one.screen === 'gstclose';
  }
  /** the accounts page's own screen, with the period of a late return */
  function screenHref(one) {
    var period = one.period_key && one.state === 'not_in_order' ? '?period=' + encodeURIComponent(one.period_key) : '';
    return '/accounts.html' + period + '#' + one.screen;
  }
  /** the next step's words; adding = a paper with no standing, where a day or the shop's own word may be on record with nothing held */
  function stepWords(one, adding) {
    if (adding) return one.valid_until || one.paper === 'declared' ? 'Add the document or its number' : 'Add this paper';
    return one.paper === 'no_end' ? 'Add the date' : STEPS[one.screen];
  }
  /** the next step's link; Renew is off until a paper's earlier record is kept (CMP-62, switch "renew") */
  function stepLink(one, says) {
    if (!hasStep(one)) return '';
    var paper = one.screen === 'readiness' ? one.key.split('|').slice(1).concat(one.what) : null;
    var adding = paper && one.state === 'not_looked';
    if (paper && !adding && !(typeof bookForm === 'function' && bookForm('renew'))) return '';
    var href = paper ? '/app.html?renew=' + encodeURIComponent(paper.join('|')) + '#/app/readiness' /* without it a signed-in owner is sent to Home and the box never opens */ : screenHref(one);
    return '<a data-cbsid="BKS031-B14" href="' + says.esc(href) + '" target="_blank" rel="noopener">' + says.esc(says.tx(stepWords(one, adding))) + '</a>';
  }
  /** a paper saved by mistake: the record before the last save can be made current again (the one replaced is kept too) */
  function putBackButton(one, says) {
    return one.earlier ? ' <button type="button" class="btn" data-cbsid="BKS031-B16" data-rk-putback="' + says.esc(one.key) + '" data-rk-seen="' + says.esc(one.earlier_at || '') + '">' + says.esc(says.tx('Put the earlier one back')) + '</button>' : '';
  }
  /** what happened is said in the server's words, and the page is read again */
  function putBackDone(reply) {
    if (reply && reply.message && typeof toast === 'function') toast(reply.message);
    if (typeof rkLoad === 'function') rkLoad();
  }
  /** pressed once it asks, pressed again it does it */
  function putBack(button) {
    var says = view.say, paper = button.dataset.rkPutback.split('|');
    if (!button.dataset.sure) {
      button.dataset.sure = '1';
      button.textContent = says.tx('Press again to put it back');
      return;
    }
    button.disabled = true;
    api('paperPutBack', { body: { standard_key: paper[1], doc_key: paper[2], replaced_at: button.dataset.rkSeen } }).then(
      putBackDone,
      function (failure) {
        button.disabled = false;
        button.textContent = typeof cbRefusalSaid === 'function' ? cbRefusalSaid(failure, says.tx('Not put back')) : says.tx('Not put back');
      }
    );
  }
  /** a month written by the server's locale in three letters, as every list writes it (app/date-forms.js): "Sept" is "Sep" */
  var shortMonths = function (text) { return typeof root.dateFormAligned === 'function' ? root.dateFormAligned(String(text), '') : String(text); };
  /** a return named by its month needs no year mark: "BAS FY27 Jul 2026" is "BAS Jul 2026"; a quarter keeps it */
  var monthNamed = function (text) { return shortMonths(text).replace(/\bFY\d\d (?=(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{4})/g, ''); };
  /** the list's six columns; the paper, when it is due, the state and the next step (the only way to renew from here) are never left out for width; with little room the proof goes first */
  function columns(says) {
    var column = function (key, label, prio, width, words) { return { key: key, label: says.tx(label), prio: prio, w: width, html: true, cell: function (one) { return words(one); } }; };
    var kept = function (made) { return Object.assign(made, { keep: true }); };
    return [
      kept(column('what', 'What', 1, 240, function (one) { return says.esc(monthNamed(says.tx(one.what))); })),
      column('period', 'Period', 3, 120, function (one) { return says.esc(monthNamed(one.period || '')); }),
      kept(column('due', 'Due', 2, 190, function (one) { return says.esc(dueWords(one, says)); })),
      kept(column('state', 'State', 1, 140, function (one) { return '<span' + (one.state === 'not_in_order' ? ' class="rk-neg"' : '') + '>' + says.esc(stateWords(one, says)) + '</span>'; })),
      column('proof', 'Proof', 4, 240, function (one) { return says.esc(proofWords(one, says)) || '—'; }),
      kept(column('step', 'Next step', 3, 150, function (one) { return stepLink(one, says) + putBackButton(one, says); }))
    ];
  }
  /** the rows of the pressed count, or all; a paper that neither applies to the shop nor is on record stands apart (server's word `other`) */
  var chosenRows = function () { return view.rows.filter(function (one) { return !one.other && (view.show ? one.state === view.show : one.state !== 'coming'); }); }; /* what is coming has its own line */
  /** the other papers, closed under one line, each with its own way to add it; in no count */
  function othersHtml(says) {
    var others = view.rows.filter(function (one) { return one.other; });
    if (!others.length) return '';
    return '<details class="rk-other" data-testid="rk-other"><summary>' + says.esc(says.txf('Other papers you can add: {n}', { n: others.length })) + '</summary><ul>' +
      others.map(function (one) { return '<li>' + says.esc(says.tx(one.what)) + ' · ' + stepLink(one, says) + '</li>'; }).join('') + '</ul></details>';
  }
  /** a count's words; "In order" says so too when it takes in a return closed in the books, which is not a return lodged */
  function countWords(one) {
    var closed = one[0] === 'in_order' && view.rows.some(function (row) { return row.check === 'returns' && row.state === 'in_order'; });
    return closed ? 'In order or closed in the books' : one[1];
  }
  /** the three counts, each the server's own and each a filter; a nought is not shown */
  function countsHtml(counts, says) {
    return '<div class="rk-counts" data-testid="rk-counts">' + COUNTS.filter(function (one) { return counts[one[0]]; }).map(function (one) {
      return '<button type="button" class="btn" data-cbsid="BKS031-B13" data-rk-show="' + one[0] + '" aria-pressed="' + (view.show === one[0]) + '">' + says.esc(says.tx(countWords(one))) + ' <b>' + says.esc(String(counts[one[0]])) + '</b></button>';
    }).join(' ') + '</div>';
  }
  /** the list is put on the page after the part's words stand there */
  function mountList() {
    var host = typeof document === 'undefined' ? null : document.querySelector('[data-rk-reg-list]');
    if (!host || typeof CBList === 'undefined') return;
    var says = view.say;
    CBList.reset('rk-compliance');
    view.list = CBList.mount(host, {
      key: 'rk-compliance', t: says.tx, tools: { bar: false }, fill: false, store: { get: function () { return null; }, set: function () {} },
      rows: chosenRows, id: function (one) { return one.key; }, rowTid: function (one) { return 'rk-reg-' + one.check; },
      columns: columns(says), defaultCols: ['what', 'due', 'state', 'proof', 'step'] /* the list's own default is three columns: the next step would be hidden, with no chooser to bring it back */, empty: { title: says.tx('Nothing to list') }
    });
  }
  /** a press on a count filters the list; on "put the earlier one back" it restores */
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
    var says = ctx.say, kind = ctx.kind, missing = notRead(kind);
    if (missing) return { big: says.tx(missing), under: '', bad: false };
    var late = kind.groups.find(function (group) { return group.rule === 'return_overdue'; });
    var next = ctx.answer && ctx.answer.summary && ctx.answer.summary.next;
    var under = next ? says.txf('next due {date}', { date: says.date(next.date) }) : '';
    if (!late) return { big: says.tx('No return late'), under: under, bad: false };
    return { big: says.txf(late.count === 1 ? '{n} return late' : '{n} returns late', { n: late.count }), under: under, bad: true };
  }
  /** the sum owed (or due back) off the tax line; null when nothing is */
  function taxSum(line) {
    var earlier = root.ovOwesEarlier(line), refund = root.ovRefundMinor(line);
    var minor = earlier ? line.owed_total_minor : refund === null ? line.payable_minor : refund;
    return minor ? { minor: minor, earlier: earlier, back: !earlier && refund !== null } : null;
  }
  /** what stands under the sum: each earlier return's part, or the return's due day */
  function taxUnder(line, earlier, says) {
    if (earlier) return root.ovOwedParts(line);
    var when = line.due_date ? says.esc(says.txf('return due {date}', { date: says.date(line.due_date) })) : says.esc(line.why || '');
    return [when, root.ovTaxLineNote(line)].filter(Boolean).join(' · ');
  }
  /** the tax the books owe, from the cash read's own tax line, in How we are doing's words and parts (cap-books-overview.js); '' when nothing is owed */
  function taxOwed(ctx) {
    var says = ctx.say, line = ctx.data && ctx.data.gst;
    if (typeof root.ovOwedParts !== 'function') return '';
    if (ctx.data && ctx.data.failed) return '<p class="hint">' + says.esc(says.tx('The tax owed could not be read')) + '</p>';
    var sum = line && typeof line.payable_minor === 'number' ? taxSum(line) : null;
    if (!sum) return '';
    var word = says.tx(line.short || 'Tax') + ' ' + says.tx(sum.back ? 'refund due' : 'owed');
    return '<p class="rk-tax" data-testid="rk-tax"><b>' + says.esc(word + ' ' + says.money(sum.minor)) + '</b><br>' + taxUnder(line, sum.earlier, says) + '</p>';
  }
  /** what comes next: its name (the period once) and its day */
  function comingWords(next, says) {
    var name = monthNamed(says.tx(next.what)), period = monthNamed(next.period || '');
    var when = !next.valid_until && next.due ? says.txf('due {date}', { date: says.date(next.due) }) : dueWords(next, says);
    return says.txf('Coming: {what}', { what: [name, name.indexOf(period) < 0 ? period : '', when].filter(Boolean).join(', ') });
  }
  /** what comes next, one plain line with a link that shows its rows; '' when nothing is coming */
  function comingLine(says) {
    var coming = view.rows.filter(function (one) { return one.state === 'coming'; });
    if (!coming.length) return '';
    return '<p class="rk-coming">' + says.esc(comingWords(coming[0], says)) + ' <button type="button" class="rk-link" data-cbsid="BKS031-B13" data-rk-show="coming" aria-pressed="' + (view.show === 'coming') + '">' + says.esc(says.tx('Show')) + '</button></p>';
  }
  /** the three counts, the one list and what is coming; a server without the list leaves the page's own words standing. What is late shows first */
  function body(ctx) {
    var kind = ctx.kind, says = ctx.say;
    if (!kind.register || !kind.register.length) return '';
    if (view.rows !== kind.register) view.show = kind.counts && kind.counts.not_in_order ? 'not_in_order' : '';
    view.rows = kind.register;
    view.say = says;
    setTimeout(mountList, 0);
    return taxOwed(ctx) + '<p class="hint">' + says.esc(says.tx('Checked here: tax returns, supplier tax invoices, privacy requests and the papers you hold.')) + '</p>' + countsHtml(kind.counts, says) +
      '<div data-rk-reg-list data-testid="rk-register"></div>' + comingLine(says) + othersHtml(says) + (kind.more_older ? '<p class="hint">' + says.esc(says.tx('Returns closed more than 12 months ago are not listed.')) + '</p>' : '');
  }

  root.CBRiskParts.add({ key: 'compliance', order: 5, title: 'Compliance', tile: tile, head: function (ctx) { return { title: ctx.say.tx('Returns and papers') }; }, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
