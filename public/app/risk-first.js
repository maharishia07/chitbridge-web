/* app/risk-first.js — CBRiskFirst: the line on top of Risk & Compliance that names at most three things to do first, each a link to its place.
 * ID        LIB020
 * OWNER     cb-compliance
 * OWNS      CBRiskFirst.items(answer, say) → [{ words, href, pop }] in order · html(answer, say) · the press on its late-customers link
 * CALLED BY cap-books-risk.js (only when a part is switched on)
 * FLOW      GET /api/books/risk ──▶ late returns, then cash short, then late customers (the Dues list opens largest first) ──▶ links
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures and counts; no score, no percentage, no sum made here)
 */
'use strict';
(function (root) {
  var kindOf = function (answer, key) { return answer.kinds.find(function (kind) { return kind.key === key; }) || { groups: [], items: [] }; };
  /** the late returns: one is named with its period, more are counted; the link opens the oldest */
  function returnsDo(answer, say) {
    var kind = kindOf(answer, 'compliance');
    var group = kind.groups.find(function (one) { return one.rule === 'return_overdue'; });
    if (!group) return null;
    var late = kind.items.filter(function (one) { return one.rule === 'return_overdue'; }).sort(function (first, second) { return String(first.date).localeCompare(String(second.date)); });
    var oldest = late[0] || {};
    var words = group.count === 1 ? say.txf('Close the late return {period}', { period: typeof root.dateFormAligned === 'function' ? root.dateFormAligned(String(oldest.label || ''), '') : oldest.label || '' }) : say.txf('Close {n} late returns', { n: group.count });
    return { kind: 'compliance', words: words, href: '/accounts.html' + (oldest.period ? '?period=' + encodeURIComponent(oldest.period) : '') + '#gstclose' };
  }
  function cashDo(answer, say) {
    var short = answer.summary.short;
    return short ? { kind: 'cash', words: say.txf('Cash short on {date}', { date: say.date(short.date) }), href: '/accounts.html#overview' } : null;
  }
  function customersDo(answer, say) {
    var count = kindOf(answer, 'credit').late_count;
    return count ? { kind: 'credit', words: say.tx(count === 1 ? 'Call the late customer' : 'Call the largest late customer'), href: '/accounts.html#dues', pop: 'any' } : null;
  }
  function items(answer, say) {
    return [returnsDo(answer, say), cashDo(answer, say), customersDo(answer, say)].filter(Boolean);
  }
  function html(answer, say) {
    var links = items(answer, say).map(function (one) {
      var marks = ' data-testid="rk-do-' + one.kind + '" data-rk-pick="' + one.kind + '"' + (one.pop ? ' data-rk-first="' + one.pop + '"' : ' target="_blank" rel="noopener"');
      return '<a href="' + say.esc(one.href) + '"' + marks + '>' + say.esc(one.words) + '</a>';
    });
    return links.length ? '<p class="rk-first" data-testid="rk-first"><b>' + say.esc(say.tx('Do first')) + '</b> ' + links.join(' ') + '</p>' : '';
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', function (event) {
    var press = event.target.closest && event.target.closest('a[data-rk-pick]');
    if (!press || event.ctrlKey || event.metaKey) return;
    var picked = !!root.CBRiskForm && root.CBRiskForm.pick(press.dataset.rkPick);
    if (press.dataset.rkFirst) rkPop(press.dataset.rkFirst);
    if (picked || press.dataset.rkFirst) event.preventDefault(); /* a kind that is off: the link goes to its own screen */
  });

  root.CBRiskFirst = { items: items, html: html };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBRiskFirst;
})(typeof window !== 'undefined' ? window : globalThis);
