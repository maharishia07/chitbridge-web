/* cap-books-where.js — "WHERE WAS I" for the books reports (ACC-497b): the one helper that remembers which lines were opened and how far the page was scrolled, and puts them back when Back returns to the report.
 * ID        BKS006
 * OWNER     cb-accounting
 * RISK      none (display only: it clicks the same buttons the person clicked; it computes nothing)
 * CARD      14-accounting/books-reports-drill
 * OWNS      remember(): the opened drill lines (by their place in the report: table, row, cell, button) and the scroll of every scrolled ancestor · restore(): after the report repaints, open the same lines again, then scroll back
 * CALLED BY a capture-phase click listener this file adds for a drill entry or "Open all" button (remember, on the way out: cap-books.js is untouched) · cap-books-ltree.js bkLtBackToTab (restore, on the way back). The period and filters live in BK_PL / BK_BS and survive the repaint on their own.
 * FLOW      a drill button is clicked → remember() → the ledger opens → Back → bkLtBackToTab repaints the report → restore() waits for the report, opens the same lines, scrolls
 * AUDITOR   the auditor's drill (books-grant-drill.js) opens over the report in a sheet, so the report underneath is never repainted: nothing to restore there. If ONEP-2 moves the auditor onto these screens it calls these two functions, never a second painter.
 * ⭐ NO FIGURE HERE: the lines come back by clicking the real buttons; every number is read again from the server.
 */
'use strict';
/** the one "where was I" of the books reports: remember() on the way out, restore() on the way back */
var CBBooksWhere = (function () {
  var saved = null; /* { tab, lines: [[table,row,cell,button]], scrolls: [top…] } — one spot, spent by restore */
  var WAIT_MS = 6000, STEP_MS = 120;
  /** the report's own body */
  function host() { return document.getElementById('bk_body') || document.body; }
  /** a table's rows without the opened-entries rows */
  function plainRows(table) { return Array.prototype.filter.call(table.rows, function (row) { return !row.hasAttribute('data-drill'); }); }
  /** the place of an opened line's button: table in the body · row among the plain rows · cell · button in the cell */
  function placeOf(row) {
    var button = row.previousElementSibling && row.previousElementSibling.querySelector('.bk-dl[aria-expanded="true"]');
    var table = row.closest('table');
    if (!button || !table) return null;
    var cell = button.closest('td');
    return [Array.prototype.indexOf.call(host().querySelectorAll('table'), table), plainRows(table).indexOf(button.closest('tr')), Array.prototype.indexOf.call(cell.parentNode.cells, cell), Array.prototype.indexOf.call(cell.querySelectorAll('.bk-dl'), button)];
  }
  /** the button at a remembered place, or null while the report is still painting */
  function buttonAt(place) {
    var table = host().querySelectorAll('table')[place[0]], row = table && plainRows(table)[place[1]], cell = row && row.cells[place[2]];
    return cell && cell.querySelectorAll('.bk-dl')[place[3]] || null;
  }
  /** the body, then every ancestor up to the window: the places that may be scrolled */
  function scrollChain() {
    var chain = [], node = host();
    while (node) { chain.push(node === document.documentElement ? window : node); node = node.parentElement; }
    return chain;
  }
  /** how far one place is scrolled */
  function topOf(node) { return node === window ? window.pageYOffset || document.documentElement.scrollTop || 0 : node.scrollTop; }
  /** the report the person is on (cap-books.js's BK.tab), '' when the page has none */
  function currentTab() { return typeof BK !== 'undefined' && BK.tab ? String(BK.tab) : ''; }
  /** LW25-06: the entries scroll in a box of their own, so its place is kept too: the box of the entry clicked, by its test id */
  function boxOf(link) {
    var box = link && link.closest ? link.closest('.bk-drill-lines') : null;
    var pane = box && box.closest('.bk-scroll');
    return box ? [box.getAttribute('data-testid'), box.scrollTop, pane ? pane.scrollTop : 0] : null;
  }
  /** on the way out: keep the opened lines and the scroll places of this report */
  function remember(link) {
    var lines = Array.prototype.map.call(host().querySelectorAll('tr[data-drill]'), placeOf).filter(Boolean);
    saved = { tab: currentTab(), lines: lines, scrolls: scrollChain().map(topOf), box: boxOf(link) };
  }
  /** on the way back: wait for the report to paint, open the same lines one after another (each reads its entries), then scroll back; once */
  function restore() {
    var spot = saved;
    saved = null;
    if (!spot) return Promise.resolve(false);
    var started = Date.now();
    return new Promise(function (done) {
      /** line number `at`: wait for its button, open it, then go on to the next */
      (function next(at) {
        var want = spot.lines[at];
        if (want === undefined) { scrollBack(spot); done(true); return; }
        var button = currentTab() === spot.tab ? buttonAt(want) : null; /* the hash may still be moving: the report is only ours once BK.tab is back on it */
        if (!button) {
          if (Date.now() - started > WAIT_MS) { scrollBack(spot); done(false); return; }
          setTimeout(function () { next(at); }, STEP_MS);
          return;
        }
        var row = button.closest('tr');
        if (button.getAttribute('aria-expanded') !== 'true') button.click();
        /** wait until the opened line's entries are painted */
        (function settled() {
          var open = row.nextElementSibling;
          var painted = open && open.hasAttribute('data-drill') && open.querySelector('[data-testid^="drill-"]'); /* bkDrillBody's own marks: the entries are in */
          if (!painted) {
            if (Date.now() - started > WAIT_MS) { scrollBack(spot); done(false); return; }
            setTimeout(settled, 60);
            return;
          }
          next(at + 1);
        })();
      })(0);
    });
  }
  /** put every scroll place back */
  function scrollBack(spot) {
    var box = spot.box && host().querySelector('[data-testid="' + spot.box[0] + '"]');
    if (box) box.scrollTop = spot.box[1];
    if (box && box.closest('.bk-scroll')) box.closest('.bk-scroll').scrollTop = spot.box[2]; /* the report's own pane stands UNDER the body, so the chain above never held it */
    scrollChain().forEach(function (node, at) {
      if (!spot.scrolls[at]) return;
      if (node === window) window.scrollTo(0, spot.scrolls[at]); else node.scrollTop = spot.scrolls[at];
    });
  }
  /** the way out: a click on a drill entry or "Open all" (capture phase, so it runs before the button's own handler opens the ledger) */
  function watchTheWayOut() {
    document.addEventListener('click', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('.bk-dl') : null;
      if (link && /^drill-(line|all)-/.test(link.getAttribute('data-testid') || '')) remember(link);
    }, true);
  }
  if (typeof document !== 'undefined' && document.addEventListener) watchTheWayOut();
  return { remember: remember, restore: restore, _saved: function () { return saved; } };
})();
if (typeof window !== 'undefined') window.CBBooksWhere = CBBooksWhere;
