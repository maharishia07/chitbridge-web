/* cap-rewards.js — (global CBRewardsPane, NOT CBRewards: that name is the vendored engine /engine/rewards.js, CRM-255) THE REWARDS PANE, ONE COPY (T3-P2-CRM, 2026-10-14): what a customer holds in points, what it is worth, how it was earned,
 * what is next, when it expires, and where it came from — painted from GET /api/relationships/customers/:id/rewards (chitbridge-api
 * routes/relationships.js: the engine's own worthOf · describeEarn over reward-store.balance → rewards.balanceOf).
 * LIFTED from app.html custRewardsLoad (the workshop's Customers pane) so CB CRM's record paints the SAME pane; app.html now calls this.
 * ⭐ ONE CALCULATION: nothing is added up here — the balance, the worth, the expiry are the server's (the engine's) figures and SENTENCES.
 *   The money is formatted by the host (o.money) in the shop's own locale: the engine returns a bare figure on purpose.
 * ⚠️ Not a programme → the one plain line the server sends (says). Could not read → words, never "nothing here".
 *   CBRewardsPane.html(r, o)        → the pane's HTML for a server answer r;  o = { money(n), t(english) }
 *   CBRewardsPane.load(host, o)     → reads and paints into host (an element or an id); o = { id, api(name, opts) | fetch(), money, t }
 
 * CARD 08-rewards-and-loyalty/customer-s-rewards-view
 * CALLED BY (loaded by) public/app.html, public/crm.html · 1 test
 * OWNS      CBRewardsPane.html(r, o) and .load(host, o): the customer rewards pane, painted from the server answer; adds nothing up
 * FLOW      load(host, o) -> GET customers/:id/rewards -> html(r, o) -> host.innerHTML
 */
(function (root) {
  'use strict';
  var worded = function (o, s) {
    return o && typeof o.t === 'function' ? o.t(s) : s;
  };
  var safe = function (s) {
    return root.esc(s);
  }; /* the ONE escaper (app/helpers.js esc), loaded by every host before this file — never a copy */
  function row(l, v, tid) {
    return '<div class="kv"' + (tid ? ' data-testid="' + tid + '"' : '') + '><b>' + safe(l) + '</b><span>' + v + '</span></div>';
  }
  function fmtOf(o, n) {
    try {
      return o && typeof o.money === 'function' ? o.money(n) : String(n);
    } catch (_) {
      return String(n);
    }
  } /* the host's formatter (CBLocale.money) — the figure is the server's */

  /** the pane for a server answer: a programme → balance · worth · earned by · next · expires · just expired · the last movements; none → its one line */
  function html(answer, options) {
    options = options || {};
    if (!answer || !answer.programme)
      return row(
        worded(options, 'Programme'),
        '<span class="sub" data-testid="rw-none">' + safe((answer && answer.says) || worded(options, 'This shop does not run a points programme.')) + '</span>'
      );
    var pane = balanceRows(answer, options);
    /* where they came from, on the same screen: a balance with no history is a number nobody can argue with */
    var recent = Array.isArray(answer.recent) ? answer.recent.slice(0, 8) : [];
    return recent.length ? pane + historyHtml(recent) : pane;
  }
  /** balance · worth · earned by · next reward · expiry · just expired, one row each */
  function balanceRows(answer, options) {
    return (
      pointsRow(answer, options) +
      row(worded(options, 'Worth'), safe(answer.says || '—'), 'rw-says') +
      row(worded(options, 'Earned by'), safe(answer.earns || '—')) +
      nextRow(answer, options) +
      expiresRow(answer, options) +
      (answer.expired_now
        ? row(worded(options, 'Just expired'), '<span class="late">' + safe(String(answer.expired_now)) + ' ' + safe(worded(options, 'points')) + '</span>', 'rw-expired')
        : '')
    );
  }
  /** the balance in points, what the shop owes for it (only when the server says the money is known) and a below-zero flag */
  function pointsRow(answer, options) {
    return row(
      worded(options, 'Balance'),
      '<b data-testid="rw-points">' +
        safe(String(answer.points || 0)) +
        '</b> ' +
        safe(worded(options, 'points')) +
        (answer.money_known ? ' <span class="sub">· ' + safe(worded(options, 'the shop owes')) + ' ' + safe(fmtOf(options, answer.worth || 0)) + '</span>' : '') +
        (answer.negative ? ' <span class="tag red">' + safe(worded(options, 'below zero — check the ledger')) + '</span>' : '')
    );
  }
  /** the next reward and how many points away it is, when there is one */
  function nextRow(r, o) {
    if (!r.next) return '';
    return row(worded(o, 'Next'), safe(r.next.name) + ' <span class="sub">· ' + safe(String(r.next.short || '')) + ' ' + safe(worded(o, 'more')) + '</span>', 'rw-next');
  }
  /** when points expire: months after they are earned, or the words for "never" */
  function expiresRow(r, o) {
    return row(
      worded(o, 'Expires'),
      r.expires_months
        ? safe(String(r.expires_months) + ' ' + worded(o, 'months after they are earned'))
        : '<span class="sub">' + safe(worded(o, 'never — this shop has not set an expiry')) + '</span>',
      'rw-expires'
    );
  }
  /** the newest movements, a gain carrying "+" */
  function historyHtml(recent) {
    return (
      '<div class="rw-hist" data-testid="rw-history">' +
      recent
        .map(function (e) {
          return (
            '<div class="rw-e"><span class="sub">' +
            safe(String(e.at || '').slice(0, 10)) +
            ' · ' +
            safe(e.why || '') +
            (e.ref ? ' · ' + safe(e.ref) : '') +
            '</span><b>' +
            (Number(e.points) > 0 ? '+' : '') +
            safe(String(e.points)) +
            '</b></div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** read, then paint — the host may have been left while the read was out (the element is looked up again) */
  function load(host, options) {
    options = options || {};
    var el = typeof host === 'string' ? root.document.getElementById(host) : host;
    if (!el) return Promise.resolve();
    var hostId = el.id;
    var again = function () {
      return hostId ? root.document.getElementById(hostId) : el;
    };
    el.innerHTML = '<div class="kv"><span class="sub">' + safe(worded(options, 'Reading…')) + '</span></div>';
    var read = typeof options.read === 'function' ? options.read() : options.api('custRewards', { params: { id: options.id } });
    return Promise.resolve(read).then(
      function (reply) {
        var node = again();
        if (!node) return;
        node.innerHTML = html(reply, options);
      },
      function (e) {
        var node = again();
        if (!node) return;
        if (typeof root.cblog === 'function') root.cblog('error', 'rewards pane: ' + ((e && e.message) || e));
        node.innerHTML = row(worded(options, 'Points'), '<span class="sub" data-testid="rw-error">' + safe(worded(options, 'Could not read the points. Try again later.')) + '</span>');
      }
    );
  }

  var api = { html: html, load: load };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CBRewardsPane = api;
})(typeof window !== 'undefined' ? window : globalThis);
