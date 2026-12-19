/* page-more-ui.js — the bar of the shared pager: the indicator, the mode toggle and the page-by-page controls, drawn from the pager's navigation model (REQ-1133b, the owner 2 Dec)
 * ID        CMP037-PU
 * OWNER     cb-speed
 * RISK      plain
 * OWNS      window.CBPageUI: html(reading) → the bar's markup · bind(host, reading, redraw) → ONE delegated click / key listener on the host (no inline handler).
 * CALLED BY app/books-suspense-list.js (the first screen on it); every screen that enrols on CBPageMore draws the same bar.
 * FLOW      reading = pager.nav() (page-more-nav.js) ──▶ html(reading) ──▶ "Page 3 of 12 · rows 201–300 of 1,150" · [Pages | Scroll] · in page mode: First ‹ Prev [1 2 3 … 12] Next › Last and a jump-to-page box ──▶ a press or PgUp / PgDn / Home / End → the model moves → redraw()
 * SELECTION BAR (REQ-1133 section 14): selectionHtml(pager, note) → the tick-this-page box (CMP045-I03, aria-checked true / mixed / false), "N selected", [Select all N matching] and [Unselect all] (CMP037-B04, the list command), and the note
 *           (a refusal sentence such as "Too many to select at once (N). Narrow the search."); bind(host, reading, redraw, pager) handles their presses and calls redraw({ note }).
 * IDS       the shared library's element codes, none new on the markup side: CMP037-B06 Previous · CMP037-B07 Next · CMP037-B08 mode toggle · CMP037-B09 a page number · CMP037-B10 First / Last · CMP055-I01 the jump-to-page box.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * ⚠️ the total in the indicator is the server's (the pager's total), never the count of rows loaded. The current page is marked with aria-current and a class in the numbers, and in bold in the indicator (scroll mode).
 */
(function (root) {
  'use strict';

  /** the library's word for a label when the page has it, the English otherwise */
  function word(text) { return typeof root.tx === 'function' ? root.tx(text) : text; }

  /** one button of the bar: a code, what it does (data-pm), its words; `off` greys it */
  function button(code, action, label, extra) {
    var spec = extra || {};
    return '<button type="button" class="act quiet cbl-pgbtn' + (spec.on ? ' on' : '') + '" data-cbsid="' + code + '" data-pm="' + action + '"' + (spec.page ? ' data-page="' + spec.page + '"' : '') +
      (spec.on ? ' aria-current="page"' : '') + (spec.off ? ' disabled' : '') + ' data-testid="pm-' + action + (spec.page ? '-' + spec.page : '') + '">' + label + '</button>';
  }

  /** the page numbers: the current one marked, the gaps shown as … */
  function numbersHtml(reading) {
    var current = reading.current();
    return reading.buttons().map(function (item) { return item === '…' ? '<span class="cbl-gap">…</span>' : button('CMP037-B09', 'page', String(item), { page: item, on: item === current }); }).join('');
  }

  /** the page-by-page controls: First · Previous · numbers · Next · Last · a jump-to-page box */
  function pagesHtml(reading) {
    var atFirst = reading.current() <= 1, atLast = reading.current() >= reading.pages();
    return button('CMP037-B10', 'first', '« ' + word('First'), { off: atFirst }) + button('CMP037-B06', 'prev', '‹ ' + word('Previous'), { off: atFirst }) + numbersHtml(reading) +
      button('CMP037-B07', 'next', word('Next') + ' ›', { off: atLast }) + button('CMP037-B10', 'last', word('Last') + ' »', { off: atLast }) +
      '<input type="number" min="1" max="' + reading.pages() + '" inputmode="numeric" class="cbl-pgjump" data-cbsid="CMP055-I01" data-pm="jump" data-testid="pm-jump" aria-label="' + word('Go to page') + '">';
  }

  /** the bar: the indicator (the current page in bold in scroll mode), the mode toggle, and in page mode the controls */
  function html(reading) {
    var facts = reading.indicator(), paged = reading.mode() === 'page';
    var text = paged ? facts.text : facts.text.replace('Page ' + facts.page + ' ', 'Page <b>' + facts.page + '</b> ');
    return '<div class="cbl-pgbar" data-testid="pm-bar"><span data-testid="pm-indicator" role="status">' + text + '</span> ' +
      button('CMP037-B08', 'mode', paged ? word('Scroll') : word('Pages')) + (paged ? ' ' + pagesHtml(reading) : '') + '</div>';
  }

  /** the number with thousands separators, as the indicator shows it */
  function count(n) { return typeof root.CBLocale === 'object' && root.CBLocale && typeof root.CBLocale.number === 'function' ? root.CBLocale.number(n) : String(n); }

  /** the selection bar of a pager: tick this page · N selected · select all N matching · unselect all · the note of the last press (a refusal in words) */
  function selectionHtml(pager, note) {
    var state = pager.pageTickState(), picked = pager.selectedCount(), total = pager.total(), esc = typeof root.esc === 'function' ? root.esc : function (s) { return String(s); };
    var box = '<input type="checkbox" data-cbsid="CMP045-I03" data-pm="tickpage" data-testid="pm-tickpage" aria-label="' + word('Select the rows on this page') + '" aria-checked="' + (state === 'all' ? 'true' : state === 'some' ? 'mixed' : 'false') + '"' + (state === 'all' ? ' checked' : '') + '>';
    var all = total != null && total > 0 ? button('CMP037-B04', 'selectall', word('Select all') + ' ' + count(total) + ' ' + word('matching')) : '';
    var none = picked ? button('CMP037-B04', 'unselect', word('Unselect all')) : '';
    return '<div class="cbl-selbar" data-testid="pm-selbar">' + box + ' <span data-testid="pm-selected" role="status">' + count(picked) + ' ' + word('selected') + '</span> ' + all + ' ' + none +
      (note ? ' <span class="sub" role="alert" data-testid="pm-selnote">' + esc(note) + '</span>' : '') + '</div>';
  }

  /** what a press does: the model moves, then the screen redraws (a promise: a page may have to be read first) */
  function pressed(reading, node) {
    var action = node.getAttribute('data-pm'), moves = { first: reading.firstPage, prev: reading.prev, next: reading.next, last: reading.lastPage };
    if (action === 'mode') return Promise.resolve(reading.setMode(reading.mode() === 'page' ? 'scroll' : 'page'));
    if (action === 'page') return reading.goTo(Number(node.getAttribute('data-page')));
    return moves[action] ? moves[action]() : null;
  }

  /** a press of the selection bar: tick the page, select all matching (a refusal comes back as the note), unselect all; null for any other press */
  function selectionPress(pager, action) {
    if (action === 'tickpage') { pager.tickPage(); return ''; }
    if (action === 'unselect') { pager.unselectAll(); return ''; }
    if (action === 'selectall') return pager.selectAllMatching().then(function (result) { return result.ok ? '' : result.message; });
    return null;
  }

  /** ONE listener on the host: presses, the jump box (Enter), and PgUp PgDn Home End in page mode (never while typing in the jump box) */
  function bind(host, reading, redraw, pager) {
    host.addEventListener('click', function (event) {
      var node = event.target && event.target.closest ? event.target.closest('[data-pm]') : null;
      var chosen = node && pager ? selectionPress(pager, node.getAttribute('data-pm')) : null;
      if (chosen !== null) { Promise.resolve(chosen).then(function (note) { redraw({ note: note || '' }); }); return; }
      var result = node && node.getAttribute('data-pm') !== 'jump' ? pressed(reading, node) : null;
      if (result) Promise.resolve(result).then(redraw);
    });
    host.addEventListener('keydown', function (event) {
      var typing = event.target && event.target.getAttribute && event.target.getAttribute('data-pm') === 'jump';
      if (typing && event.key === 'Enter') return Promise.resolve(reading.goTo(Number(event.target.value))).then(redraw);
      if (!typing && reading.mode() === 'page' && /^(PageUp|PageDown|Home|End)$/.test(event.key)) { event.preventDefault(); return reading.key(event.key).then(redraw); }
      return null;
    });
  }

  root.CBPageUI = { html: html, selectionHtml: selectionHtml, bind: bind };
})(typeof window !== 'undefined' ? window : globalThis);
