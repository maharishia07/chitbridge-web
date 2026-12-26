/* app/way-back.js — ONE WAY BACK (26 Dec 2026): a single one, to where the person came from.
 * ID        BKS001
 * OWNER     cb-ux-locale
 * RISK      ui
 * OWNS      CBBack: the stamp on every history entry · "Back to <page>" / "Back to Home" · the place in the list on the way back
 * CALLED BY accounts.html (<script src>, straight after accounts-shell-unsaved.js, whose Back guard must hear the press first) · the pages whose title row
 *           is hidden (an open ledger, a bank account's lines) put CBBack.html() in their own row
 * FLOW      every pushState / replaceState / typed #address ──▶ the entry gets {n: its number, from: {page, n}} ──▶ the button says where from
 *           ──▶ press = history.go(from.n - n): the browser's own Back, so a question's entry or a tab's entry in between is stepped over
 * No page draws its own way back: tests/way-back.test.cjs counts them.
 */
(function (root) {
  'use strict';
  var history = root.history, location = root.location, document = root.document;
  var push = history.pushState.bind(history), replace = history.replaceState.bind(history);
  var places = {}; /* entry number -> { where the scrolled box is: how far } */
  var here = { page: '', n: 0, from: null };
  var settling = 0; /* until this time a scroll is the page painting itself, not the person */
  var untouched = false; /* no press or key since the last step: a second step now is the same arrival (the menu, then the page opening its first ledger) */

  /** the PAGE an address names: a bank account's tabs and months are one page, the lines another; one open ledger is its own page */
  function pageOf(address) {
    var hash = String(address == null ? location.hash : address);
    var parts = (hash.indexOf('#') < 0 ? '' : hash.slice(hash.indexOf('#') + 1)).replace(/^\//, '').split('?')[0].split('/');
    if (parts[0] === 'bank' && parts[1]) return parts[1] === 'acct' || parts[1] === 'add' || parts[1] === 'parked' ? 'bank/' + parts[1] : 'bank/lines';
    if (parts[0] === 'ledgers' && parts[1]) return 'ledger';
    return { bas: 'gstclose', gst: 'gstclose', vat: 'gstclose' }[parts[0]] || parts[0];
  }
  function stampOf(state) { return (state && state.cbWay) || null; }
  function stamped(state, stamp) {
    var next = Object.assign({}, state && typeof state === 'object' ? state : {});
    next.cbWay = stamp;
    return next;
  }
  function note(stamp, page) {
    here = { page: page, n: stamp.n, from: stamp.from };
    settling = Date.now() + 400;
    soon(draw);
  }
  function soon(work) { if (root.setTimeout) root.setTimeout(work, 0); else work(); }

  history.pushState = function (state, title, url) {
    var current = stampOf(history.state) || { n: here.n, from: here.from };
    var leaving = pageOf(location.hash);
    var page = url == null ? leaving : pageOf(url);
    if (untouched && current.from && url != null) return history.replaceState(state, title, url);
    var stamp = { n: current.n + 1, from: page === leaving ? current.from : { page: leaving, n: current.n } };
    push(stamped(state, stamp), title, url);
    note(stamp, page);
    untouched = true;
  };
  history.replaceState = function (state, title, url) {
    var current = stampOf(history.state) || { n: here.n, from: here.from };
    var page = url == null ? pageOf(location.hash) : pageOf(url);
    var stamp = { n: current.n, from: current.from && current.from.page === page ? null : current.from };
    replace(stamped(state, stamp), title, url);
    note(stamp, page);
  };
  /** an entry just arrived at: a stamped one was visited before (Back, Forward, reload); a bare one is new (a typed #, a link) */
  function arrive() {
    var page = pageOf(location.hash), stamp = stampOf(history.state);
    if (stamp) {
      var returning = stamp.n !== here.n;
      untouched = false;
      note(stamp, page);
      if (returning) restore(stamp.n);
      return;
    }
    stamp = { n: here.n + 1, from: page === here.page ? here.from : { page: here.page, n: here.n } };
    replace(stamped(history.state, stamp), '');
    note(stamp, page);
  }

  /* ── the place in the list ── */
  function boxKey(box) {
    if (box === document) return '';
    if (box.id) return '#' + box.id;
    var name = typeof box.className === 'string' && box.className.split(' ')[0];
    return name ? '.' + name : null;
  }
  function remember(event) {
    if (Date.now() < settling) return;
    var box = event.target, key = box && boxKey(box);
    if (key == null) return;
    (places[here.n] = places[here.n] || {})[key] = box === document ? root.scrollY : box.scrollTop;
  }
  /** the page paints after the address moved, and its list after the read: try until the place holds, three seconds at most */
  function restore(n) {
    var wanted = places[n], tries = 0;
    if (!wanted) return;
    settling = Date.now() + 3000;
    (function again() {
      var left = Object.keys(wanted).filter(function (key) {
        if (!key) { root.scrollTo(0, wanted[key]); return Math.abs(root.scrollY - wanted[key]) > 2; }
        var box = document.querySelector(key);
        if (!box) return true;
        box.scrollTop = wanted[key];
        return Math.abs(box.scrollTop - wanted[key]) > 2;
      });
      if (left.length && ++tries < 20 && here.n === n) root.setTimeout(again, 150);
      else settling = 0;
    })();
  }

  /* ── the button ── */
  /** the page's own name: the title the menu gives it (never stored text) */
  function nameOf(page) {
    var id = page.indexOf('bank') === 0 ? 'bank' : page === 'ledger' ? 'ledgers' : page;
    var row = typeof MENU_VIEWS !== 'undefined' && MENU_VIEWS.filter(function (item) { return item[0] === id; })[0];
    var title = typeof TITLES !== 'undefined' && TITLES[id];
    return title || (row && row[1]) || '';
  }
  /* opened by its address: the page it sits under; every other page sits under Home */
  var PARENT = { 'bank/lines': 'bank', 'bank/acct': 'bank', 'bank/add': 'bank', 'bank/parked': 'bank', ledger: 'ledgers' };
  function words() {
    var name = nameOf(here.from ? here.from.page : PARENT[here.page] || '');
    return name ? txf('Back to {page}', { page: name }) : tx('Back to Home');
  }
  /** a firm in a client's books has its band's own way out (books-acting.js): not two */
  function banded() { return !!(root.CBBooksActing && root.CBBooksActing.isFirm()); }
  /* the bank pages' way back keeps its register codes */
  var CODES = { 'bank/lines': 'BKS014-B46', 'bank/acct': 'BKS014-B92', 'bank/add': 'BKS014-B92' };
  function html() {
    if (banded()) return '';
    return '<button type="button" class="act ghost cb-way" data-cbway data-cbsid="' + (CODES[here.page] || 'CMP006-B01') + '" data-testid="way-back" style="height:32px;padding:0 12px;font-size:13px;white-space:nowrap">‹ ' + esc(words()) + '</button>';
  }
  /** the title row's copy, and the words of every other copy on the page */
  function draw() {
    if (!document.querySelector) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-cbway]'), function (button) { button.textContent = '‹ ' + words(); });
    var row = document.querySelector('.titlebar');
    if (!row) return;
    var slot = document.getElementById('cb_way');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'cb_way';
      row.insertBefore(slot, row.firstChild); /* the first line of the heading, on every page that has one: never under the title */
    }
    slot.innerHTML = html();
  }
  function goBack() {
    var from = here.from;
    if (from && nameOf(from.page) && from.n < here.n) return history.go(from.n - here.n);
    var parent = !from && PARENT[here.page];
    if (parent) {
      var up = function () {
        history.replaceState(null, '', '#' + parent);
        root.dispatchEvent(new root.Event('hashchange'));
      };
      return root.CBUnsaved ? root.CBUnsaved.leave(up) : up();
    }
    var home = function () { location.assign('index.html'); };
    return root.CBUnsaved ? root.CBUnsaved.leave(home) : home();
  }

  var first = stampOf(history.state) || { n: 0, from: null };
  if (!stampOf(history.state)) replace(stamped(history.state, first), '');
  here = { page: pageOf(location.hash), n: first.n, from: first.from };
  if (root.addEventListener) {
    root.addEventListener('popstate', arrive);
    root.addEventListener('hashchange', arrive);
  }
  if (document.addEventListener) {
    document.addEventListener('scroll', remember, true);
    var touched = function () { untouched = false; };
    document.addEventListener('pointerdown', touched, true);
    document.addEventListener('keydown', touched, true);
    document.addEventListener('click', function (event) { if (event.target.closest && event.target.closest('[data-cbway]')) goBack(); });
    document.addEventListener('DOMContentLoaded', draw);
  }
  /** a heading that is not the frame's (the ledger's own): the way back is its first line too, the same place as on every other page */
  function place(row) {
    var slot = row.querySelector('[data-cbway-slot]');
    if (!slot) {
      slot = document.createElement('div');
      slot.setAttribute('data-cbway-slot', '');
      slot.style.cssText = 'flex:0 0 100%;order:-2';
      row.insertBefore(slot, row.firstChild);
    }
    slot.innerHTML = html();
  }
  root.CBBack = { html: html, place: place, draw: draw, pageOf: pageOf, go: goBack, words: words };
})(typeof window !== 'undefined' ? window : globalThis);
