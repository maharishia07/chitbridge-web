/**
 * start-page.js — CBStartPage: one landing page for everybody, and each login's own start page (requirement 23, 27 Dec).
 *
 * ID        CMP103
 * OWNER     cb-network
 * RISK      ui (where a sign-in lands; opens nothing the server would refuse, the pages keep their own gates)
 * OWNS      the closed list of start pages (id → address), Home among them, the header button "Start here next time" / "My start page", following the choice after a sign-in, the sentence when it is not open
 * CALLED BY app/shell.js (offer, beside Home) · index.html (afterSignIn, told) · app.html (enter) · app/network-bank.js (repaint, when the view changes)
 * FLOW      a press → PATCH /api/entities/me/prefs/ui { start } (the login's OWN row) · sign-in at the index → GET /api/entities/me → ui_prefs.start → that page, or the index with one sentence · on Home the button reads the choice from avatar.js's one /me read (cb:me), never its own
 * CARD      28-platform-and-operations/settings
 * ⚠️ No address is ever stored or read from a store: the saved value is an id of the list below, and it is read fresh from the server at sign-in.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var PAGES = Object.freeze({
    home: '/', sell: '/till.html', accounts: '/accounts.html', bank: '/accounts.html#bank', finance: '/finance.html', crm: '/crm.html', catalogue: '/catalogue.html', stock: '/operations.html#/stock',
    employees: '/employees.html', tasks: '/tasks.html', network: '/network.html', 'network-bank': '/network.html#bank'
  });
  var FIRM_FIRST = 'network-bank'; /* an accountant's first start page until they choose another (requirements 1, 2 and 23): Home stays the same for everyone, one press away */
  var MONEY = ['accounts', 'bank', 'finance']; /* the pages the server's seat keeps to a money reader */
  var ME_PATH = '/api/entities/me';
  var MINE = '/api/entities/me/prefs/ui';
  var held = { token: null, base: '', start: null };
  var heard = false; /* cb:me has said the login's choice */

  /* an address with a place of its own: a query, or a hash that is not the app's own front, its sign-in window or a provider's return */
  var placed = !!(root.location && root.location.search) || !/^(#(\/(app|login)?)?|#[hekc]=.*)?$/.test(String((root.location && root.location.hash) || ''));
  var KEPT = 'cb_start_closed';
  function isListed(id) {
    return Object.prototype.hasOwnProperty.call(PAGES, id);
  }
  function tr(words) {
    return typeof root.tx === 'function' ? root.tx(words) : words;
  }
  /** Home answers at both of its addresses */
  function pageOf(pathname) {
    return pathname === '/index.html' ? '/' : pathname;
  }
  /** → the id of the page this address is, or null; a tab with its own id (#bank, #/stock) is named before its page */
  function idOf(place) {
    var found = null;
    Object.keys(PAGES).forEach(function (id) {
      var parts = PAGES[id].split('#');
      if (parts[0] !== pageOf(place.pathname) || id === 'sell') return;
      if (parts[1] && String(place.hash || '').indexOf('#' + parts[1]) !== 0) return;
      if (!found || parts[1]) found = id;
    });
    return found;
  }
  /** may this login open it? The server's own answers: what the seat may open, and whether the shop is a practice */
  function mayOpen(id, me) {
    var seat = me.seat || {};
    if (id === 'home') return true; /* everybody's landing page */
    if (id === 'network-bank') return me.is_practice === true;
    if (Array.isArray(seat.entries)) return seat.entries.indexOf(id === 'sell' ? 'till' : id) >= 0;
    if (MONEY.indexOf(id) >= 0) return seat.money !== false;
    return true;
  }
  function send(method, path, body) {
    return root.fetch(held.base + path, { method: method, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + held.token }, body: body ? JSON.stringify(body) : undefined }).then(function (reply) {
      return reply.json().then(function (answer) {
        if (!reply.ok) throw root.cbRefusalError ? root.cbRefusalError(reply, answer) : new Error(answer.message || 'API ' + reply.status);
        return answer;
      });
    });
  }
  /** → the login's own row as the server says it, now */
  function read(token, base) {
    held.token = token;
    held.base = base || (root.CBApiBase ? root.CBApiBase.get() : '');
    return send('GET', ME_PATH).then(function (answer) {
      var me = (answer && answer.entity) || {};
      held.start = (me.ui_prefs && me.ui_prefs.start) || null;
      return me;
    });
  }
  function quiet(what, failure) {
    if (root.cbQuiet) root.cbQuiet(what, failure);
  }

  /* ── the button in the header ── */
  function paint() {
    var button = doc.querySelector('[data-testid="start-here"]');
    if (!button) return;
    var id = idOf(root.location);
    var mine = !!id && held.start === id;
    button.hidden = !id;
    button.setAttribute('aria-pressed', String(mine));
    var words = tr(mine ? 'My start page' : 'Start here next time');
    button.textContent = mine ? '★' : '☆';
    var said = button.appendChild(doc.createElement('span'));
    said.className = 'cbsp-words'; /* a phone shows the star alone */
    said.textContent = ' ' + words;
    button.setAttribute('aria-label', words);
    button.title = mine ? tr('Press again to go back to the usual first page') : '';
  }
  function press(button) {
    var id = idOf(root.location);
    var next = held.start === id ? '' : id;
    var save = function () { return send('PATCH', MINE, { start: next }); };
    var done = function () { held.start = next || null; paint(); };
    if (root.CBAction && root.CBAction.run) return root.CBAction.run(button, save, { key: 'start-page', failed: tr('Your start page was not saved'), outcome: done });
    return save().then(done, function (failure) { quiet('start-page:save', failure); });
  }
  /** offer(bar, token, base) → the button beside Home, on a page that can be a start page; none while working in a client's books */
  function offer(bar, token, base) {
    if (!bar || !token || /[?&](acting|open)=/.test(root.location.search) || !Object.keys(PAGES).some(function (id) { return PAGES[id].split('#')[0] === pageOf(root.location.pathname); })) return;
    var button = doc.createElement('button');
    button.type = 'button';
    button.setAttribute('data-cbsid', 'CMP103-B01');
    button.setAttribute('data-testid', 'start-here');
    button.className = 'cbsh-tohome'; /* Home's own look beside it: one button, one type (app/shell.js) */
    button.hidden = true;
    button.onclick = function () { press(button); };
    if (!doc.getElementById('cbsp_css')) {
      var sheet = doc.head.appendChild(doc.createElement('style'));
      sheet.id = 'cbsp_css';
      sheet.textContent = '@media(max-width:700px){[data-testid="start-here"]{min-width:44px;justify-content:center}[data-testid="start-here"] .cbsp-words{display:none}}';
    }
    var before = bar.querySelector('.cbsh-tohome, [data-testid="shell-home"], .cbsh-av');
    bar.insertBefore(button, before);
    if (pageOf(root.location.pathname) !== '/') return read(token, base).then(paint, function (failure) { quiet('start-page:read', failure); }); /* not read: no button, nothing false said */
    /* Home asks nothing of its own (its call budget): the avatar's one /me read says the choice (cb:me) */
    held.token = token;
    held.base = base || (root.CBApiBase ? root.CBApiBase.get() : '');
    if (heard) paint();
  }

  /* ── after a sign-in ── */
  /** afterSignIn(token, base) → a promise of true when the start page is being opened. A failed read, no choice (a firm: its Bank against books) or an address with a place of its own: false */
  function afterSignIn(token, base) {
    if (placed) return Promise.resolve(false); /* a typed or sent link wins */
    var store = session();
    if (store) store.removeItem(KEPT); /* this sign-in's own answer, never an earlier one's */
    return read(token, base).then(function (me) {
      var id = held.start || (me.is_practice === true ? FIRM_FIRST : null);
      if (!id) return false;
      if (!isListed(id) || !mayOpen(id, me)) return keepClosed();
      if (id === 'home' && idOf(root.location) === 'home') return false; /* already there: no second load */
      root.location.assign(PAGES[id]);
      return true;
    }).catch(function (failure) { quiet('start-page:after-sign-in', failure); return false; });
  }
  function session() {
    try { return root.sessionStorage; } catch (failure) { quiet('start-page:storage', failure); return null; }
  }
  /** → 'closed', and the index is left the word: the sentence is shown there, whichever page the person signed in on */
  function keepClosed() {
    var store = session();
    if (store) store.setItem(KEPT, '1');
    return 'closed';
  }
  /** enter(token, base, usual) → after a sign-in on the app's own page: the start page; not open = the index; anything else = usual() */
  function enter(token, base, usual) {
    return afterSignIn(token, base).then(function (went) {
      if (went === 'closed') return root.location.assign('/');
      if (went !== true) return usual();
    });
  }
  /** told(shell, token, base) → the one sentence above Home's areas (inside the shell, under its header), with the way back to the usual first page */
  function told(shell, token, base) {
    if (token) { held.token = token; held.base = base || ''; }
    var before = doc.querySelector('[data-testid="shell-areas"]') || shell;
    var store = session();
    if (!store || !store.getItem(KEPT) || !held.token || !before || doc.querySelector('[data-testid="start-closed"]')) return;
    var line = doc.createElement('div');
    line.setAttribute('role', 'status');
    line.setAttribute('data-testid', 'start-closed');
    line.style.cssText = 'margin:0 0 12px';
    line.textContent = tr('Your start page is not open to you now.') + ' ';
    var remove = doc.createElement('button');
    remove.type = 'button';
    remove.setAttribute('data-cbsid', 'CMP103-B02');
    remove.setAttribute('data-testid', 'start-remove');
    remove.textContent = tr('Remove it');
    remove.onclick = function () {
      send('PATCH', MINE, { start: '' }).then(function () { held.start = null; store.removeItem(KEPT); line.remove(); }, function (failure) { quiet('start-page:remove', failure); });
    };
    line.appendChild(remove);
    before.parentNode.insertBefore(line, before);
  }
  if (root.addEventListener) root.addEventListener('hashchange', paint);
  if (doc && doc.addEventListener) doc.addEventListener('cb:me', function (event) {
    var said = event && event.detail;
    if (!said || said.start === undefined) return;
    held.start = said.start;
    heard = true;
    paint();
  });
  root.CBStartPage = { PAGES: PAGES, idOf: idOf, mayOpen: mayOpen, offer: offer, repaint: paint, afterSignIn: afterSignIn, enter: enter, told: told };
})(typeof window !== 'undefined' ? window : this);
