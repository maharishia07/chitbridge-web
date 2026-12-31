/* books-view-door.js — CBViewDoor: one books page, two forms. The drawn page (new) or the page as it was ("Older view"), picked in the View
 * dropdown, same address, same answers. The door only chooses: it calls one painter or the other and mixes nothing into either.
 * ID        BKS036
 * OWNER     cb-reports
 * RISK      ui (screen only; posts nothing)
 * CARD      14-accounting/books
 * SWITCH    window.CB_BOOKS_DRAWN (a site's /config.js says it): true = the drawn page is the default and "Older view" can be chosen. Not set = nothing is registered: the page of
 *           today opens, with no View row.
 * OWNS      CBViewDoor.register(page, drawn) · menu(page) · pick(page, value) · isOlder(page); the person's choice per page, kept on this device
 * CALLED BY the drawn pages, each registering itself (books-*-drawn.js); accounts.html loads this after books-places.js
 * FLOW      bkTab → BK.views[page] (this door) → drawn(body, viewMenu) or the painter that stood there before (else cap-books.js's own) with the View row above it
 */
(function (root) {
  'use strict';
  /* cap-books.js's own painter for a page no file had put in BK.views, by name so that it is looked up when pressed */
  var OWN_VIEWS = { daybook: 'bkDaybook', ledgers: 'bkLedgers', tb: 'bkTB', pl: 'bkPL', bs: 'bkBS' };
  var KEY = 'cb.books.older.';

  function isOlder(page) {
    try { return root.cbStoreRead(KEY + page, '') === '1'; } catch (failure) { root.cbQuiet('the choice of view was not read', failure); return false; }
  }

  /** the View dropdown, for the drawn page's own row and for the row above the older page */
  function menu(page) {
    var older = isOlder(page);
    return { key: 'view-door', label: root.tx('View'), value: older ? 'older' : 'new', plain: !older, testid: 'view-door',
      options: [['new', root.tx('New view')], ['older', root.tx('Older view')]] };
  }

  /** a press in the View dropdown: kept, then the page is opened again through bkTab */
  function pick(page, value) {
    try { root.localStorage.setItem(KEY + page, value === 'older' ? '1' : '0'); } catch (failure) { root.cbQuiet('the choice of view was not kept', failure); }
    root.bkTab(page);
  }

  function olderPage(page, body, before) {
    var painter = before || root[OWN_VIEWS[page]];
    return Promise.resolve(painter(body)).then(function () {
      if (root.BK.tab !== page || !isOlder(page) || body.querySelector('[data-testid=view-door-row]')) return;
      body.insertAdjacentHTML('afterbegin', root.CBTopRow.html({ testid: 'view-door-row', menus: [menu(page)] }));
      root.CBTopRow.bind(body.firstElementChild, { pick: function (key, value) { pick(page, value); }, remove: function () {} });
    });
  }

  /** drawn(body, viewMenu) paints the new form; it puts viewMenu in its own row and sends that menu's picks to CBViewDoor.pick */
  function register(page, drawn) {
    if (!root.CB_BOOKS_DRAWN) return; /* the drawn pages are not switched on: what stood there stays */
    var views = root.BK.views || (root.BK.views = {});
    var before = views[page];
    views[page] = function (body) { return isOlder(page) ? olderPage(page, body, before) : drawn(body, menu(page)); };
  }

  root.CBViewDoor = { register: register, menu: menu, pick: pick, isOlder: isOlder };
})(typeof window !== 'undefined' ? window : globalThis);
