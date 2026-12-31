/**
 * network-bank.js — the Network page's view "Bank against books" and the view picker of a firm's client list (requirement 23, 27 Dec).
 *
 * OWNER     cb-network
 * RISK      ui (screen only; computes no figure)
 * ID        BKP675
 * OWNS      the picker (All clients · Bank against books · Client admin), the choice in the address (#bank), the view's read, and the row's two buttons (Requests n · Add a client)
 * CALLED BY app/network-app.js (paintMine: paint · clientsHead: picker); network.html (script tag, after books-practice-bank.js)
 * FLOW      #bank and a firm → GET /api/books-grants/practice?bank_books=1 (every page, by the page's own call: token, 401, refusal) → CBPracticeBank.draw in its row form; GET /api/network/asks → "Requests n" (the owner only) → the asks page
 *           (#asks); Add a client only when addclient's script gives window.CBAddClient.open(); "Client admin" → the work list on Home, unchanged; the view chosen is kept (netview) and comes back
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * ⚠️ The figures and counts are the server's and are drawn by the ONE view, app/books-practice-bank.js: nothing is summed here.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var PRACTICE = '/api/books-grants/practice?bank_books=1'; /* read by the page's call, not registered here: books-practice.js holds the endpoint's one name */
  var VIEWS = [['all', 'All clients'], ['work', 'Client work'], ['due', 'Returns due'], ['bank', 'Bank against books']];
  var SEEN = 'cb_netview'; /* the view of this tab, so Back from a client lands on it */
  root.CB_PRACTICE_IN = '#bp_anchor'; /* app/books-practice.js draws its client list here, not on Home */
  var kept = { token: null, data: null, asks: null }, again = null, pageCall = null, asked = false;
  var practiceSays; /* /me's is_practice, from the avatar's one read (cb:me); undefined until it has answered */
  var NAMED = /^#(bank|work|due)$/;

  function tr(words) {
    return typeof root.tx === 'function' ? root.tx(words) : words;
  }
  /** → the picker's markup with `chosen` selected */
  function picker(chosen) {
    var style = 'font:600 14px inherit;min-height:36px;padding:6px 8px;border:1px solid var(--green,#17694A);border-radius:9px;background:var(--card,#fff);color:inherit';
    return '<select data-cbsid="BKP675-S01" data-nwview="1" data-testid="nw-view" aria-label="' + root.esc(tr('View')) + '" style="' + style + '">' +
      VIEWS.map(function (v) { return '<option value="' + v[0] + '"' + (v[0] === chosen ? ' selected' : '') + '>' + root.esc(tr(v[1])) + '</option>'; }).join('') + '</select>';
  }
  /** the view last chosen, kept on the login's own row; not saved is only not remembered */
  function keep(value) {
    pageCall('PATCH', '/api/entities/me/prefs/ui', { netview: value }).catch(function (failure) { if (root.cbQuiet) root.cbQuiet('network:view-save', failure); });
  }
  /** opened with no place in the address: the view last chosen comes back, asked once */
  function remembered(redraw) {
    asked = true;
    pageCall('GET', '/api/entities/me').then(function (answer) {
      var prefs = (answer && answer.entity && answer.entity.ui_prefs) || {};
      var view = comeBackTo(prefs);
      if (!view) return;
      root.history.replaceState(null, '', '#' + view);
      if (root.CBStartPage) root.CBStartPage.repaint();
      redraw();
    }).catch(function (failure) { if (root.cbQuiet) root.cbQuiet('network:view-read', failure); });
  }
  /** this tab's last view; a browser that keeps nothing only loses that */
  function seen(value) {
    try {
      if (value === undefined) return root.cbStoreRead(SEEN, null, { session: true, where: 'network-view', root: root });
      root.sessionStorage.setItem(SEEN, value);
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('network:view-seen', failure);
    }
    return null;
  }
  /** → the view to open with, when the address names no place: this tab's last, else the login's; null = the client list as it stands */
  function comeBackTo(prefs) {
    if (root.location.hash || root.location.search) return null;
    var view = seen() || prefs.netview;
    return view === 'all' ? null : view || null;
  }
  /** a choice in the picker: the views stay on this page, named in the address */
  function choose(value) {
    root.history.replaceState(null, '', value === 'all' ? root.location.pathname + root.location.search : '#' + value);
    seen(value);
    if (pageCall) keep(value);
    if (root.CBStartPage) root.CBStartPage.repaint();
    if (value === 'bank') kept.data = null; /* chosen afresh: read afresh */
    if (again) again();
  }
  /** how many businesses wait for this firm's answer; null = not the owner's to answer, or not read: then no button, never a 0 */
  function readAsks(call) {
    return call('GET', '/api/network/asks').then(function (body) {
      return ((body && body.to_me) || []).length;
    }).catch(function (failure) {
      if (root.cbQuiet) root.cbQuiet('network:asks', failure);
      return null;
    });
  }
  /** the row's own buttons, each only when it can do its job */
  function buttons() {
    var add = root.CBAddClient && typeof root.CBAddClient.open === 'function';
    return (kept.asks === null ? '' : '<button data-cbsid="BKP675-B07" type="button" class="nw-act" data-nwasks="1" data-testid="nw-requests">' + root.esc(tr('Requests')) + ' ' + Number(kept.asks) + '</button>') +
      (add ? '<button data-cbsid="BKP675-B08" type="button" class="nw-act" data-nwadd="1" data-testid="nw-add-client">' + root.esc(tr('Add a client')) + '</button>' : '');
  }
  /** every client, with what the bank words add; a failure is an answer too */
  function readAll(call) {
    return call('GET', PRACTICE).then(function (answer) {
      return root.CBBooksGrantApi.restOfClients(answer, Number(answer && answer.page) + 1, Number(answer && answer.limit), function (query) { return call('GET', PRACTICE + query.replace('?', '&')); });
    }).catch(function (failure) {
      if (root.cbQuiet) root.cbQuiet('network:bank', failure);
      return { failed: true, status: (failure && failure.status) || 0 };
    });
  }
  function drawFailed(host, app, status, retry) {
    if (status === 401 && app.onEnded) return; /* the page's call has already told it */
    host.innerHTML = picker('bank') + '<div data-testid="nw-bank-failed"></div>';
    root.CBShell.readFailed(host.lastChild, { what: tr('Bank against books'), status: status, retry: retry });
  }
  /** Client work and Returns due: the client list of the practice (app/books-practice.js), all of it, drawn into this box */
  function paintWork(host) {
    var practice = root.CBPracticeKit;
    practice.practiceState.returns = root.location.hash === '#due';
    if (!practice.practiceState.data && !practice.practiceState.pending) practice.practiceState.token = null; /* nothing held from the last read (failed, or empty before /me said "a practice"): read again */
    seen(root.location.hash.slice(1));
    /* until the list has its answer the picker stands alone; the drawn list carries it in its head and takes this one away */
    host.innerHTML = '<div data-nwwait="1">' + picker(practice.practiceState.returns ? 'due' : 'work') + '</div><div id="bp_anchor"></div>';
    if (practice.redraw && practice.practiceState.data) practice.redraw();
    return true;
  }
  /** a view that is not the bank's: the client list's two, or the list as it stands (the view last chosen is then asked for, once) */
  function otherView(host, redraw, call) {
    if (root.location.hash === '#work' || root.location.hash === '#due') return paintWork(host);
    if (!asked && call && !root.location.hash && !root.location.search) remembered(redraw);
    return false;
  }
  /** an ordinary shop with no client has nothing on the client views: it is shown My network, and the address says so */
  function shopWithoutClients(state) {
    if (Object.keys(state.held || {}).length || practiceSays === true) return false;
    if (!NAMED.test(root.location.hash)) return true;
    if (practiceSays !== false) return false; /* not said yet: the named view waits */
    root.history.replaceState(null, '', root.location.pathname + root.location.search);
    if (root.CBStartPage) root.CBStartPage.repaint();
    return true;
  }
  /** → true when this view is the one chosen (it paints `host`); false leaves the client list as it is */
  function paint(host, state, redraw, call) {
    again = redraw;
    pageCall = call;
    if (shopWithoutClients(state)) return false; /* a practice with no client yet keeps its named view: it adds its first one there */
    if (root.location.hash !== '#bank') return otherView(host, redraw, call);
    var app = state.o;
    var draw = function () {
      if (!root.CBPracticeBank.draw(host, draw, { data: kept.data, lead: picker('bank'), tail: buttons() })) drawFailed(host, app, 0, redraw);
    };
    if (kept.data && kept.token === app.token) {
      draw();
      return true;
    }
    host.innerHTML = picker('bank') + '<p class="sub" role="status">' + root.esc(tr('Loading')) + '</p>';
    Promise.all([readAll(call), readAsks(call)]).then(function (both) {
      var answer = both[0];
      if (!host.isConnected || root.location.hash !== '#bank') return; /* the person has moved on */
      if (!answer || answer.failed) return drawFailed(host, app, answer ? answer.status : 0, redraw);
      kept = { token: app.token, data: answer, asks: both[1] };
      draw();
    });
    return true;
  }
  doc.addEventListener('cb:me', function (event) {
    var said = event && event.detail && event.detail.is_practice;
    if (typeof said !== 'boolean' || said === practiceSays) return;
    practiceSays = said;
    if (again && NAMED.test(root.location.hash) && !(said && root.location.hash === '#bank')) again(); /* a practice's bank view is already right: not read twice */
  });
  doc.addEventListener('change', function (event) {
    if (event.target && event.target.hasAttribute && event.target.hasAttribute('data-nwview')) choose(event.target.value);
  });
  doc.addEventListener('click', function (event) {
    var at = event.target && event.target.closest && event.target.closest('[data-nwasks],[data-nwadd],[data-testid="practice-add-client"]');
    if (!at) return;
    if (at.hasAttribute('data-testid') && at.getAttribute('data-testid') === 'practice-add-client') event.preventDefault(); /* the list's own "Add a client": the same sheet, here */
    if (!at.hasAttribute('data-nwasks')) return root.CBAddClient.open();
    root.location.hash = '#asks'; /* the asks page that exists; the page reads its place from the address when it mounts */
    root.location.reload();
  });
  root.CBNetworkBank = { picker: picker, paint: paint };
})(typeof window !== 'undefined' ? window : this);
