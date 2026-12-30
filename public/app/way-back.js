/* app/way-back.js — ONE WAY BACK (26 Dec 2026): a single one, to where the person came from.
 * ID        BKS001
 * OWNER     cb-ux-locale
 * RISK      ui
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * OWNS      CBBack: the stamp on every history entry · a page chosen from the menu opens at its top (CBBack.top) · "Back to <page>" after a press INSIDE a page, nothing after the menu, an address or the first page · the place in the list on the way back
 * OUT       a sheet opened from ANOTHER page of ours names that page: CBBack.out(page, press) is the same button, and the press is the sheet's own close
 * CALLED BY cap-entry-journal.js (out) · accounts.html (<script src>, straight after accounts-shell-unsaved.js, whose Back guard must hear the press first) · the pages whose title row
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
  var pressed = ''; /* HOW the next page is being opened: 'inside' (a press in the page), 'menu' (the menu or the top bar), '' (by itself: an address, a reload, the first paint) */
  var MENU = '#side, #shell, .cbsh-head, .cbsh-nav'; /* everything else on the screen is the page, its sheets and popups included */

  /** an account, adding one and the parked lines are their own pages; anything else under bank is the lines */
  function bankPageOf(part) {
    return part === 'acct' || part === 'add' || part === 'parked' ? 'bank/' + part : 'bank/lines';
  }
  /** the PAGE an address names: a bank account's tabs and months are one page, the lines another; one open ledger is its own page */
  function pageOf(address) {
    var hash = String(address == null ? location.hash : address);
    var parts = (hash.indexOf('#') < 0 ? '' : hash.slice(hash.indexOf('#') + 1)).replace(/^\//, '').split('?')[0].split('/');
    if (parts[0] === 'bank' && parts[1]) return bankPageOf(parts[1]);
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

  /* a new entry: stamped with its number and where "Back to" points; a second step of one arrival replaces instead */
  history.pushState = function (state, title, url) {
    var current = stampOf(history.state) || { n: here.n, from: here.from };
    var leaving = pageOf(location.hash);
    var page = url == null ? leaving : pageOf(url);
    if (untouched && url != null) return history.replaceState(state, title, url);
    var stamp = { n: current.n + 1, from: pressed === 'menu' ? null : page === leaving ? current.from : pressed === 'inside' ? { page: leaving, n: current.n } : null };
    push(stamped(state, stamp), title, url);
    pressed = '';
    note(stamp, page);
    untouched = true;
    if (page !== leaving) top(true); /* another page opened by a press starts at its top; a period, a filter or a tab keeps the address's page and the place */
  };
  history.replaceState = function (state, title, url) {
    var current = stampOf(history.state) || { n: here.n, from: here.from };
    var page = url == null ? pageOf(location.hash) : pageOf(url);
    var moved = page !== pageOf(location.hash);
    var stamp = { n: current.n, from: (moved && pressed === 'menu') || (current.from && current.from.page === page) ? null : current.from };
    replace(stamped(state, stamp), title, url);
    if (moved) pressed = '';
    note(stamp, page);
  };
  /** an entry just arrived at: a stamped one was visited before (Back, Forward, reload); a bare one is new (a typed #, a link) */
  function arrive() {
    var page = pageOf(location.hash), stamp = stampOf(history.state);
    if (stamp) {
      var returning = stamp.n !== here.n;
      untouched = false;
      if (returning) pressed = '';
      note(stamp, page);
      if (returning) restore(stamp.n);
      return;
    }
    var another = page !== here.page;
    stamp = { n: here.n + 1, from: pressed === 'menu' ? null : page === here.page ? here.from : pressed === 'inside' ? { page: here.page, n: here.n } : null };
    replace(stamped(history.state, stamp), '');
    pressed = '';
    note(stamp, page);
    if (another) top(true);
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
  function restore(stampNo) {
    var wanted = places[stampNo], tries = 0;
    if (!wanted) return;
    settling = Date.now() + 3000;
    /* sets each box to its place; tried again while any has not held */
    (function again() {
      var left = Object.keys(wanted).filter(function (key) {
        if (!key) { root.scrollTo(0, wanted[key]); return Math.abs(root.scrollY - wanted[key]) > 2; }
        var box = document.querySelector(key);
        if (!box) return true;
        box.scrollTop = wanted[key];
        return Math.abs(box.scrollTop - wanted[key]) > 2;
      });
      /* Back arrives before the page is painted: the place can "hold" on the page being left and be lost when its own content comes, so it is set again for a moment, until a press */
      if (root.setTimeout && (left.length || tries < 8) && ++tries < 20 && here.n === stampNo && !pressed) root.setTimeout(again, 150);
      else settling = 0;
    })();
  }

  /** a page chosen from the menu opens at its top: the window and every box that had been scrolled go back to 0, now and once the page has painted. Only "Back to <page>" returns to the old place (restore) */
  function top(pageOnly) {
    var opened = here.n;
    function reset() {
      if (here.n !== opened) return;
      if (root.scrollTo) root.scrollTo(0, 0);
      if (document.querySelectorAll) Array.prototype.forEach.call(document.querySelectorAll(pageOnly ? '.main, .content' : '.main, .main *, .content, .content *'), function (box) { if (box.scrollTop) box.scrollTop = 0; }); /* accounts.html scrolls <main class="main">, above .content; after a press in the page its inner panes (a ledger tree) keep their place */
      (places[opened] = {});
    }
    settling = Date.now() + 500;
    reset();
    soon(function () { opened = here.n; reset(); });
  }

  /* ── the button ── */
  /** the page's own name: the title the menu gives it (never stored text) */
  function nameOf(page) {
    var id = page.indexOf('bank') === 0 ? 'bank' : page === 'ledger' ? 'ledgers' : page;
    var row = typeof MENU_VIEWS !== 'undefined' && MENU_VIEWS.filter(function (item) { return item[0] === id; })[0];
    var title = typeof TITLES !== 'undefined' && TITLES[id];
    return title || (row && row[1]) || '';
  }
  /** '' = no way back here: the page was opened from the menu, by its address, or first */
  /** the menu's own page is never a way back from itself: coming off the Bank lines to the Bank page says no "Back to Bank" (cut 1) */
  function itself(name) { return here.page === here.page.split('/')[0] && name === nameOf(here.page); }
  function words() {
    var name = here.from ? nameOf(here.from.page) : '';
    if (name && itself(name)) return '';
    return name ? txf('Back to {page}', { page: name }) : '';
  }
  /** a firm in a client's books has its band's own way out (books-acting.js): not two */
  function banded() { return !!(root.CBBooksActing && root.CBBooksActing.isFirm()); }
  /* the bank pages' way back keeps its register codes */
  var CODES = { 'bank/lines': 'BKS014-B46', 'bank/acct': 'BKS014-B92', 'bank/add': 'BKS014-B92' };
  function html() {
    if (banded()) return '';
    var said = words(); /* with nothing to go back to the button is still here, out of sight: draw() shows it when the page it sits on gets one */
    return '<button type="button" class="act ghost cb-way" data-cbway data-cbsid="' + (CODES[here.page] || 'CMP006-B01') + '" data-testid="way-back"' + (said ? '' : ' hidden') + ' style="height:32px;padding:0 12px;font-size:13px;white-space:nowrap' + (said ? '' : ';display:none') + '">‹ ' + esc(said) + '</button>';
  }
  /** a way back to another page of ours (this document has no history entry of it): press = the sheet's own close, which asks first and then goes there */
  function out(page, press) {
    return '<button type="button" class="en-btn cb-way" data-close data-cbsid="CMP006-B01" data-testid="way-back" data-press="' + press + '" onclick="window[this.dataset.press]()">‹ ' + esc(txf('Back to {page}', { page: page })) + '</button>';
  }
  function forget() {
    pressed = '';
    here.from = null;
    replace(stamped(history.state, { n: here.n, from: null }), '');
  }
  /** the title row's copy, and the words of every other copy on the page */
  function draw() {
    if (pressed === 'menu') forget(); /* the menu press that stayed on this page */
    if (!document.querySelector) return;
    var said = words();
    Array.prototype.forEach.call(document.querySelectorAll('[data-cbway]'), function (button) {
      button.textContent = '‹ ' + said;
      button.hidden = !said;
      button.style.display = said ? '' : 'none';
    });
    var row = document.querySelector('.titlebar');
    if (!row) return;
    var slot = document.getElementById('cb_way');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'cb_way';
      row.insertBefore(slot, row.firstChild); /* the first line of the heading, on every page that has one: never under the title */
    }
    fill(slot);
  }
  function fill(slot) {
    slot.innerHTML = html();
    if (slot.style) slot.style.display = words() && !banded() ? '' : 'none';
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
    fill(slot);
  }
  function goBack() {
    var from = here.from;
    if (from && from.n < here.n) history.go(from.n - here.n);
  }

  var first = stampOf(history.state) || { n: 0, from: null };
  if (!stampOf(history.state)) replace(stamped(history.state, first), '');
  here = { page: pageOf(location.hash), n: first.n, from: first.from };
  if (root.addEventListener) {
    root.addEventListener('blur', function () { pressed = ''; }); /* the address bar takes the window's focus: what is typed there was not a press in the page */
    root.addEventListener('popstate', arrive);
    root.addEventListener('hashchange', arrive);
  }
  if (document.addEventListener) {
    document.addEventListener('scroll', remember, true);
    var touched = function () { untouched = false; };
    document.addEventListener('pointerdown', touched, true);
    document.addEventListener('keydown', touched, true);
    var opener = function (event) {
      var at = event.target;
      untouched = false;
      pressed = at && at.closest && at.closest(MENU) ? 'menu' : 'inside';
    };
    document.addEventListener('click', opener, true);
    document.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') opener(event); }, true);
    document.addEventListener('click', function (event) { if (event.target.closest && event.target.closest('[data-cbway]')) goBack(); });
    document.addEventListener('DOMContentLoaded', draw);
  }
  root.CBBack = { html: html, out: out, place: place, draw: draw, pageOf: pageOf, go: goBack, top: top, words: words };
})(typeof window !== 'undefined' ? window : globalThis);
