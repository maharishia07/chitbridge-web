/* page-more-nav.js — the two reading modes of the shared pager: SCROLL and PAGE BY PAGE, over the same pages (REQ-1133b, Athi 2 Dec)
 * ID        CMP037-PN
 * OWNER     cb-speed
 * RISK      plain
 * OWNS      CBPageMore.navOf(pager, spec) → the navigation MODEL of a paged list: mode (scroll | page, remembered per list, default scroll) · the first visible row · the current page · the page buttons · the indicator text · goTo / next / prev / first / last · the keys PgUp PgDn Home End.
 * CALLED BY page-more.js (pager.nav()); the screen draws the indicator and the buttons from this model with the shared library (CBList.pager for the Previous / Next pair; element codes from the register).
 * FLOW      pager (rows read so far, the server's total) ──▶ firstIndex (the first visible row, 0-based) ──▶ current page = floor(firstIndex / size) + 1 ──▶ the indicator "Page 3 of 12 · rows 201–300 of 1,150" ──▶ goTo(n) reads up to page n (a keyset route has no random access: the pages before it are walked) and puts the first visible row at its start
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * ⚠️ the total is the SERVER'S (pager.total()): never the count of loaded rows. Both modes read the same pages, so switching keeps the first visible row.
 * NOT HERE: the markup (the screen draws it from the shared library) and the browser proof of the highlight and the space under the last record.
 */
(function (root) {
  'use strict';
  var STORE_PREFIX = 'cbpm:';

  /** a store that cannot be read or written is recorded in the error ring when the page has it; the list then reads in scroll mode */
  function logFailure(where, failure) { if (typeof cbQuiet === 'function') cbQuiet('page-more-nav:' + where, failure); }

  /** the mode remembered for this list (scroll when nothing is kept or the store cannot be read) */
  function savedMode(spec) {
    try { return (spec.store && spec.listKey && spec.store.getItem(STORE_PREFIX + spec.listKey)) === 'page' ? 'page' : 'scroll'; } catch (unreadable) { logFailure('savedMode', unreadable); return 'scroll'; }
  }
  function keepMode(spec, mode) {
    try { if (spec.store && spec.listKey) spec.store.setItem(STORE_PREFIX + spec.listKey, mode); } catch (unwritable) { logFailure('keepMode', unwritable); return false; }
    return true;
  }

  /** the numbers shown in the indicator: thousands separated, the way the screen reads */
  function withThousands(number) { return String(number).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /** the page buttons for 12 pages at page 3: [1, 2, 3, 4, 5, '…', 12] (always the first, the last, and two either side of the current one) */
  function buttonsOf(current, pages) {
    var out = [], last = 0;
    for (var n = 1; n <= pages; n++) {
      if (n === 1 || n === pages || Math.abs(n - current) <= 2) { if (n - last > 1) out.push('…'); out.push(n); last = n; }
    }
    return out;
  }

  function navOf(pager, spec) {
    var size = spec.pageSize || 100, first = 0, mode = savedMode(spec);
    var reading = {
      size: function () { return size; },
      mode: function () { return mode; },
      /** switch the reading mode: the first visible row stays, so the reader keeps their place; the choice is remembered for this list */
      setMode: function (next) { mode = next === 'page' ? 'page' : 'scroll'; keepMode(spec, mode); return { mode: mode, first: first }; },
      /** the screen says which row is first in view (scroll mode: from the scroll position; page mode: the first row of the page shown) */
      setFirst: function (index) { first = Math.max(0, Math.min(index, Math.max(0, (pager.total() || 1) - 1))); return first; },
      first: function () { return first; },
      pages: function () { return Math.max(1, Math.ceil((pager.total() || 0) / size)); },
      current: function () { return Math.floor(first / size) + 1; },
      /** the rows of page n among the rows read (page mode draws these) */
      pageRows: function (n) { return pager.rows().slice((n - 1) * size, n * size); },
      buttons: function () { return buttonsOf(reading.current(), reading.pages()); },
      /** "Page 3 of 12 · rows 201–300 of 1,150": the total is the server's */
      indicator: function () {
        var total = pager.total() || 0, page = reading.current(), from = total ? (page - 1) * size + 1 : 0, to = Math.min(total, page * size);
        return { page: page, pages: reading.pages(), from: from, to: to, total: total, text: 'Page ' + page + ' of ' + reading.pages() + ' · rows ' + withThousands(from) + '–' + withThousands(to) + ' of ' + withThousands(total) };
      },
      /** read up to page n (every page before it too on a keyset route), put the first visible row at its start; resolves to the rows of that page */
      goTo: function (n) {
        var page = Math.max(1, Math.min(Number(n) || 1, reading.pages())), need = Math.min(page * size, pager.total() || 0);
        return (function fill() { return pager.rows().length < need && pager.hasMore() && !pager.failed() ? pager.more().then(function (got) { return got.length ? fill() : null; }) : null; })()
          .then(function () { reading.setFirst((page - 1) * size); return reading.pageRows(page); });
      },
      next: function () { return reading.goTo(reading.current() + 1); },
      prev: function () { return reading.goTo(reading.current() - 1); },
      firstPage: function () { return reading.goTo(1); },
      lastPage: function () { return reading.goTo(reading.pages()); },
      /** PgUp PgDn Home End: in page mode they turn the page; in scroll mode End reads every page (no invisible fence) and Home goes to the top */
      key: function (name) {
        var turn = { PageDown: reading.next, PageUp: reading.prev, Home: reading.firstPage, End: reading.lastPage };
        if (!turn[name]) return Promise.resolve(null);
        if (mode === 'page') return turn[name]();
        return name === 'End' ? pager.all().then(function () { reading.setFirst(Math.max(0, (pager.total() || 1) - 1)); return pager.rows(); }) : name === 'Home' ? Promise.resolve(reading.setFirst(0)) : Promise.resolve(null);
      }
    };
    return reading;
  }

  root.CBPageMore = root.CBPageMore || {};
  root.CBPageMore.navOf = navOf;
})(typeof window !== 'undefined' ? window : globalThis);
