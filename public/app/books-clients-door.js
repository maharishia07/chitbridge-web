/**
 * books-clients-door.js — ACC-176b: THE FIRM'S FRONT DOOR on Home.
 *
 * OWNS      one card on Home, "Your clients · N · Open ›", for a login that holds live received books grants; it links to the Network page's view "Client work" (the client list). Nothing is drawn for a login without a grant.
 * CALLED BY index.html · public/app.html (script tag, after books-grant-api.js)
 * FLOW      every second: a token not yet read → CBBooksGrantApi.held(call) → count; the Home shell present without the card → insert it before the areas (a login after page load, or a Home repaint, still gets it)
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 *
 * Decides nothing: the count is the server's live grants this seat may open (CBBooksGrantApi.doorsFor, the same may_use the practice list is gated by).
 */
(function (root) {
  'use strict';
  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function base() {
    return root.CBApiBase ? root.CBApiBase.get() : root.CB_API || ''; /* app/api-base.js: the one reader */
  }
  function token() {
    try {
      return (JSON.parse(root.localStorage.getItem('cb_sess') || 'null') || {}).token || null;
    } catch (failure) {
      root.console.warn('books-clients-door', failure);
      return null;
    }
  }
  /** a read the api turned away as busy (503 SERVER_BUSY, over its in-flight cap while Home loads) is asked again after its own Retry-After, up to 3 times: the card never vanishes for one shed answer (l16 home-fix) */
  function call(method, path, body, headers, left) {
    left = left === undefined ? 3 : left;
    return root.fetch(base() + path, { method: method, headers: { Authorization: 'Bearer ' + token() } }).then(function (r) {
      if (r.status === 503 && left > 0) {
        return new Promise(function (go) { root.setTimeout(go, (Math.min(10, Number(r.headers.get('Retry-After')) || 2)) * 1000); }).then(function () { return call(method, path, body, headers, left - 1); });
      }
      return r.json().then(function (j) {
        if (!r.ok) throw root.cbRefusalError ? root.cbRefusalError(r, j) : new Error(j.message || 'API ' + r.status); /* the server's words, code and hint ride on the error (accounts-shell.js) */
        return j;
      });
    });
  }
  function draw(count) {
    var areas = root.document.querySelector('[data-testid="shell-areas"]');
    if (!areas || root.document.getElementById('bcd_card')) return !!areas;
    var card = root.document.createElement('a');
    card.id = 'bcd_card';
    card.href = '/network.html#work';
    card.setAttribute('data-testid', 'home-your-clients');
    card.setAttribute('style', 'display:block;margin:0 0 16px;padding:14px 16px;border:1px solid var(--line,#DDD6C6);border-radius:10px;background:var(--card,#fff);color:inherit;text-decoration:none;font-weight:600');
    card.textContent = words('Your clients') + ' · ' + count + ' · ' + words('Open') + ' ›';
    areas.parentNode.insertBefore(card, areas);
    return true;
  }
  /** P1-4: the clients THIS seat may open, by the one seat rule (doorsFor: the server's may_use and seats), never the raw grants list: a seat that holds neither firm seat counts 0, as the practice list says */
  function usable(split) {
    var api = root.CBBooksGrantApi;
    return Object.keys((split && split.live) || {}).filter(function (id) { return api.doorsFor(split, id).doors.length > 0; }).length;
  }
  var seen = { token: null, count: 0 }, firstRead = null, counted = new root.Promise(function (done) { firstRead = done; });
  /** one beat: a new sign-in reads the grants once; while the Home shell exists without the card (Home repaints, a sign-in after load) the card is drawn again */
  function tick() {
    var tokenNow = token();
    if (!tokenNow || !root.CBBooksGrantApi) return;
    if (seen.token !== tokenNow) {
      seen.token = tokenNow;
      if (seen.read) { counted = new root.Promise(function (done) { firstRead = done; }); }
      seen.count = 0;
      seen.read = false;
      /* l16 firmhome: the practice read comes first; a firm's Home draws the practice section, not this card, so the grants list is not asked for it (one call less per Home load) */
      var practice = new root.Promise(function (go) { root.setTimeout(go, 0); }).then(function () { return root.CBPractice && root.CBPractice.settled ? root.CBPractice.settled() : true; });
      practice.then(function () {
        if (root.CBPractice && root.CBPractice.hasData()) return;
        return root.CBBooksGrantApi.heldSplit(call).then(function (split) { seen.count = usable(split); if (!split.unread) { seen.read = true; firstRead(seen.count); } tick(); });
      }).catch(function (failure) { root.console.warn('books-clients-door', failure); });
    } else if (seen.count && !(root.CBPractice && root.CBPractice.hasData())) draw(seen.count); /* the practice section is the firm's front door once it has answered */
  }
  function start() {
    tick();
    if (!seen.timer) seen.timer = root.setInterval(tick, 1000);
  }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start);
  else start();
  /* count(): how many clients this seat may open, null until the grants are read (Home's Start here step of a firm) · counted(): the promise of that first read */
  root.CBBooksClientsDoor = { start: start, count: function () { return seen.read ? seen.count : null; }, counted: function () { return counted; } };
})(typeof window !== 'undefined' ? window : globalThis);
