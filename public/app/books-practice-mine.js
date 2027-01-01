/* public/app/books-practice-mine.js — 'Your books today: <client> · <country>': the first line of a firm seat's Home
   ID        HOM001
   OWNER     cb-ux-locale
   OWNS      the Add a client door (UX-215), the one line, and the "Waiting for you" strip (W-22: a business that asked this firm to connect, with Accept); CBPracticeKit.mineLine() returns its markup ('' when the seat holds no client). Decides nothing: the held clients are the server's holders on GET /api/books-grants/practice; CBAssign.heldFilter is the one 'mine' matcher; the waiting asks are the server's GET /api/network/asks (the owner's read, refused to a staff seat: then nothing is drawn)
   FLOW      books-practice.js sectionHTML -> CBPracticeKit.mineLine -> practiceState.data.clients -> heldFilter mine -> the line · draw -> CBPracticeKit.paintWaiting -> GET /api/network/asks -> Accept -> POST /api/network/connections/:id/approve (the Requests view's own two calls) -> the bell reads again
   CARD      04-network/ACC-176-AUDITOR-GRANT
   RISK      plain
   CALLED BY network.html (script tag, before books-practice.js) · index.html (a new firm's first Start here step, home2-first: addClientRoute, mayAddClient)
*/
(function (root) {
  'use strict';
  var practiceKit = (root.CBPracticeKit = root.CBPracticeKit || {});
  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  /** UX-215 B2: the firm adds a client: the same find-and-ask sheet as the owner's, opened on the Network page (the firm is the parent of the edge) */
  practiceKit.addClient = function () {
    return '<p class="bp-addline"><a class="' + (root.CB_PRACTICE_IN ? 'act' : 'ix-door pri') + ' bp-add" data-cbsid="NET004-B29" href="/network.html#add" data-testid="practice-add-client">' + root.esc(words('Add a client')) + '</a></p>';
  };
  /** the same door for a head row: only for who may add, the firm's owner (isStaffSeat below; the server refuses anyone else: "Only the owner sends requests") */
  practiceKit.addClientForOwner = function () {
    return isStaffSeat() ? '' : practiceKit.addClient();
  };
  /** where the Add a client door leads (the Home step of a new firm reads the same address) and whether this seat may use it */
  practiceKit.addClientRoute = '/network.html#add';
  practiceKit.mayAddClient = function () { return !isStaffSeat(); };
  /** read the waiting requests again at the next draw (a request was sent or taken back) */
  practiceKit.forgetWaiting = function () { waiting = { rows: null, sent: [], why: false, loginTail: '' }; };
  /* ── W-22: the businesses that asked this firm to connect, waiting for its answer, on the firm's own Home ── */
  var waiting = { rows: null, sent: [], why: false, loginTail: '' }; /* kept for one login only: another sign-in asks again */
  function authHeaders() {
    var session = {};
    try { session = JSON.parse(root.localStorage.getItem('cb_sess') || 'null') || {}; } catch (failure) { if (root.cbQuiet) root.cbQuiet('mine:sess', failure); }
    return { Authorization: 'Bearer ' + session.token, 'Content-Type': 'application/json' };
  }
  /** only the owner answers a request to connect (the server refuses every other seat): true when the token names a person UNDER a business, so the page does not ask; an unreadable token still asks and the server decides */
  function isStaffSeat() {
    var token = authHeaders().Authorization.replace('Bearer ', '');
    var claims = (typeof root.jwtPayload === 'function' && root.jwtPayload(token)) || {};
    return !!claims.parent_entity_id;
  }
  function askCall(method, path) {
    var base = root.CBApiBase ? root.CBApiBase.get() : root.CB_API || '';
    return root.fetch(base + path, { method: method, cache: 'no-store', headers: authHeaders(), body: method === 'POST' ? '{}' : undefined }).then(function (reply) {
      return reply.json().catch(function (failure) { if (root.cbQuiet) root.cbQuiet('practice:asks-json', failure); return {}; }).then(function (body) {
        if (!reply.ok) { var failure = root.cbRefusalError ? root.cbRefusalError(reply, body) : Object.assign(new Error(body.message || 'API ' + reply.status), { status: reply.status, code: body.code }); throw root.CBBooksGrantAsks.refusal(failure); } /* the Requests view's own sentence for a known code */
        return body;
      });
    });
  }
  practiceKit.waitingHTML = function () {
    return '<div id="bp_waiting" data-testid="practice-waiting" role="status" hidden></div>';
  };
  function waitingRowHTML(request) {
    var who = [request.name, request.bridge_id, request.country].filter(Boolean).join(' \u00b7 ');
    return '<div class="bp-wait-row" data-testid="practice-waiting-row" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:6px 0"><span><b>' + root.esc(who) + '</b> ' + root.esc(words('wants to connect with you.')) + '</span>' +
      '<button type="button" class="act" data-cbsid="HOM001-B26" data-bp-accept="' + root.esc(request.edge_id) + '" data-testid="practice-accept" style="min-height:44px">' + root.esc(words('Accept')) + '</button>' +
      '<button type="button" class="act quiet" data-cbsid="HOM001-B27" data-bp-refuse="' + root.esc(request.edge_id) + '" data-testid="practice-refuse" style="min-height:44px">' + root.esc(words('Refuse')) + '</button></div>';
  }
  function askOf(id) {
    return (waiting.rows || []).filter(function (request) { return String(request.edge_id) === String(id); })[0];
  }
  /** one answer to one waiting request: a confirm that names who, the write, then the strip is read again */
  function answerAsk(button, id, key, text, host) {
    var request = askOf(id);
    if (!request || !root.CBAction) return;
    root.CBAction.run(button, function () { return askCall('POST', '/api/network/connections/' + encodeURIComponent(id) + '/' + key); }, {
      key: 'bp-' + key + '-' + id,
      confirm: { title: words(text.title), body: '<b>' + root.esc(request.name || '') + '</b><br>' + root.esc(words(root.CBBooksGrantAsks.answerBody(text, request))), yes: words(text.yes), danger: !!text.danger },
      failed: words(text.failed),
      done: words(text.done),
      outcome: function () {
        waiting.rows = null;
        if (root.CBBell && root.CBBell.refreshAll) root.CBBell.refreshAll(); /* the dot reads the waiting count again */
        practiceKit.paintWaiting(host.parentNode || host);
      }
    });
  }
  /** the requests this firm sent that have no answer yet, in one line ('' when none) */
  function sentLineHTML() {
    var names = waiting.sent.map(function (request) { return request.name || request.bridge_id; }).filter(Boolean);
    return names.length ? '<div data-testid="practice-sent">' + root.esc(words('Waiting for an answer') + ': ' + names.join(', ')) + '</div>' : '';
  }
  function paintWaitingRows(host) {
    var rows = waiting.rows || [];
    host.hidden = !rows.length && !waiting.sent.length;
    host.innerHTML = (rows.length ? '<b>' + root.esc(words('Waiting for you')) + '</b>' + rows.map(waitingRowHTML).join('') + '<div class="sub">' + root.esc(words('Connecting gives no access. They give access when they are ready.')) + '</div>' : '') + sentLineHTML();
    [].forEach.call(host.querySelectorAll('[data-bp-accept]'), function (button) {
      button.onclick = function () { answerAsk(button, button.getAttribute('data-bp-accept'), 'approve', root.CBBooksGrantAsks.answerText.netApprove, host); };
    });
    [].forEach.call(host.querySelectorAll('[data-bp-refuse]'), function (button) {
      button.onclick = function () { answerAsk(button, button.getAttribute('data-bp-refuse'), 'decline', root.CBBooksGrantAsks.answerText.netDecline, host); };
    });
  }
  /** fill the strip once the section is drawn: the owner's asks read once and kept; a refusal (a staff seat) or a failed read draws nothing, never a guess */
  practiceKit.paintWaiting = function (section) {
    var host = section && section.querySelector && section.querySelector('#bp_waiting');
    var loginTail = String(authHeaders().Authorization).slice(-12);
    if (waiting.loginTail !== loginTail) waiting = { rows: null, sent: [], why: false, loginTail: loginTail };
    if (!host || waiting.why || isStaffSeat()) return;
    if (waiting.rows) return paintWaitingRows(host);
    askCall('GET', '/api/network/asks').then(function (answer) {
      waiting.rows = (answer && answer.to_me) || [];
      waiting.sent = (answer && answer.by_me) || [];
      paintWaitingRows(host);
    }, function (failure) {
      if (failure && failure.status === 403) waiting.why = true; /* not the owner: the owner answers, this seat is not asked again */
      if (root.cbQuiet) root.cbQuiet('practice:asks', failure);
    });
  };
  practiceKit.mineLine = function () {
    var data = practiceKit.practiceState && practiceKit.practiceState.data, A = root.CBAssign;
    if (!data || !A || !A.meId()) return '';
    var mine = (data.clients || []).filter(function (r) { return A.heldFilter([r]).match(r, 'mine'); });
    if (!mine.length) return '';
    var named = mine.slice(0, 2).map(function (r) { return root.esc(r.name) + (r.country ? ' · ' + root.esc(r.country) : ''); }).join(', ');
    return '<p class="bp-mine" data-testid="practice-mine" style="margin:0 0 6px;font-size:15px"><b>' + root.esc(words('Your books today')) + ':</b> ' + named + (mine.length > 2 ? ' +' + (mine.length - 2) : '') + '</p>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
