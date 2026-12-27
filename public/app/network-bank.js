/**
 * network-bank.js — the Network page's view "Bank against books" and the view picker of a firm's client list (requirement 23, 27 Dec).
 *
 * OWNER     cb-network
 * RISK      ui (screen only; computes no figure)
 * ID        BKP675
 * OWNS      the picker (All clients · Bank against books · Client admin), the choice in the address (#bank), the view's read, and the row's two buttons (Requests n · Add a client)
 * CALLED BY app/network-app.js (paintMine: paint · clientsHead: picker); network.html (script tag, after books-practice-bank.js)
 * FLOW      #bank and a firm → GET /api/books-grants/practice?bank_books=1 (every page) → CBPracticeBank.draw in its row form; GET /api/network/asks → "Requests n" (the owner only) → the asks page
 *           (#asks); Add a client only when addclient's script gives window.CBAddClient.open(); "Client admin" → the work list on Home, unchanged
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * ⚠️ The figures and counts are the server's and are drawn by the ONE view, app/books-practice-bank.js: nothing is summed here.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var PRACTICE_ENDPOINT = { practice: { m: 'GET', p: '/api/books-grants/practice' } };
  var VIEWS = [['all', 'All clients'], ['bank', 'Bank against books'], ['admin', 'Client admin']];
  var kept = { token: null, data: null, asks: null }, again = null;

  function tr(words) {
    return typeof root.tx === 'function' ? root.tx(words) : words;
  }
  /** → the picker's markup with `chosen` selected */
  function picker(chosen) {
    var style = 'font:600 14px inherit;min-height:36px;padding:6px 8px;border:1px solid var(--green,#17694A);border-radius:9px;background:var(--card,#fff);color:inherit';
    return '<select data-nwview="1" data-testid="nw-view" aria-label="' + root.esc(tr('View')) + '" style="' + style + '">' +
      VIEWS.map(function (v) { return '<option value="' + v[0] + '"' + (v[0] === chosen ? ' selected' : '') + '>' + root.esc(tr(v[1])) + '</option>'; }).join('') + '</select>';
  }
  /** a choice in the picker: client admin is its own page; the two views stay here, named in the address */
  function choose(value) {
    if (value === 'admin') return (root.location.href = '/index.html#clients');
    root.history.replaceState(null, '', value === 'bank' ? '#bank' : root.location.pathname + root.location.search);
    if (value === 'bank') kept.data = null; /* chosen afresh: read afresh */
    if (again) again();
  }
  function readPage(app, query) {
    return root.fetch(app.base + PRACTICE_ENDPOINT.practice.p + '?bank_books=1' + query.replace('?', '&'), { headers: { Authorization: 'Bearer ' + app.token } }).then(function (reply) {
      return reply.ok ? reply.json() : { failed: true, status: reply.status };
    });
  }
  /** how many businesses wait for this firm's answer; null = not the owner's to answer, or not read: then no button, never a 0 */
  function readAsks(app) {
    return root.fetch(app.base + '/api/network/asks', { headers: { Authorization: 'Bearer ' + app.token } }).then(function (reply) {
      return reply.ok ? reply.json().then(function (body) { return ((body && body.to_me) || []).length; }) : null;
    }).catch(function (failure) {
      if (root.cbQuiet) root.cbQuiet('network:asks', failure);
      return null;
    });
  }
  /** the row's own buttons, each only when it can do its job */
  function buttons() {
    var add = root.CBAddClient && typeof root.CBAddClient.open === 'function';
    return (kept.asks === null ? '' : '<button type="button" class="nw-act" data-nwasks="1" data-testid="nw-requests">' + root.esc(tr('Requests')) + ' ' + Number(kept.asks) + '</button>') +
      (add ? '<button type="button" class="nw-act" data-nwadd="1" data-testid="nw-add-client">' + root.esc(tr('Add a client')) + '</button>' : '');
  }
  /** every client, with what the bank words add; a failure is an answer too */
  function readAll(app) {
    return readPage(app, '').then(function (answer) {
      return root.CBBooksGrantApi.restOfClients(answer, Number(answer && answer.page) + 1, Number(answer && answer.limit), function (query) { return readPage(app, query); });
    }).catch(function (failure) {
      if (root.cbQuiet) root.cbQuiet('network:bank', failure);
      return { failed: true, status: 0 };
    });
  }
  function drawFailed(host, app, status, retry) {
    if (status === 401 && app.onEnded) return app.onEnded();
    host.innerHTML = picker('bank') + '<div data-testid="nw-bank-failed"></div>';
    root.CBShell.readFailed(host.lastChild, { what: tr('Bank against books'), status: status, retry: retry });
  }
  /** → true when this view is the one chosen (it paints `host`); false leaves the client list as it is */
  function paint(host, state, redraw) {
    again = redraw;
    if (root.location.hash !== '#bank' || !Object.keys(state.held || {}).length) return false;
    var app = state.o;
    var draw = function () {
      if (!root.CBPracticeBank.draw(host, draw, { data: kept.data, lead: picker('bank'), tail: buttons() })) drawFailed(host, app, 0, redraw);
    };
    if (kept.data && kept.token === app.token) {
      draw();
      return true;
    }
    host.innerHTML = picker('bank') + '<p class="sub" role="status">' + root.esc(tr('Loading')) + '</p>';
    Promise.all([readAll(app), readAsks(app)]).then(function (both) {
      var answer = both[0];
      if (!host.isConnected || root.location.hash !== '#bank') return; /* the person has moved on */
      if (!answer || answer.failed) return drawFailed(host, app, answer ? answer.status : 0, redraw);
      kept = { token: app.token, data: answer, asks: both[1] };
      draw();
    });
    return true;
  }
  doc.addEventListener('change', function (event) {
    if (event.target && event.target.hasAttribute && event.target.hasAttribute('data-nwview')) choose(event.target.value);
  });
  doc.addEventListener('click', function (event) {
    var at = event.target && event.target.closest && event.target.closest('[data-nwasks],[data-nwadd]');
    if (!at) return;
    if (at.hasAttribute('data-nwadd')) return root.CBAddClient.open();
    root.location.hash = '#asks'; /* the asks page that exists; the page reads its place from the address when it mounts */
    root.location.reload();
  });
  root.CBNetworkBank = { picker: picker, paint: paint };
})(typeof window !== 'undefined' ? window : this);
