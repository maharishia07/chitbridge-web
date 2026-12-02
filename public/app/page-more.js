/* page-more.js — ONE "more rows as you scroll" pager for every server-paged screen that draws its own rows (REQ-1133b)
 * ID        CMP037-PM
 * OWNER     cb-speed
 * RISK      plain
 * OWNS      window.CBPageMore: create(spec) → a pager that holds the rows read so far, the server's total, the page to ask next, the ticked rows (kept across pages) and the "Selected only" view; keepScroll(box, repaint) puts the scroll position back after a repaint; nearEnd(box) says the reader is within one screen of the last drawn row.
 * CALLED BY app/books-suspense-list.js (the first screen on it); the next screens to page follow by calling create(): ledger lines, bank log, party bills.
 * FLOW      spec.fetch(page) → { rows, total } (the api's page; the TOTAL is the server's, never summed here) ──▶ more() appends the next page ──▶ the screen repaints through keepScroll ──▶ a scroll near the end asks for the next page
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * LIFTED    from the till's own pattern (till.html showAgain / showMore / hitsScrolled: SHOWN, HAS_MORE, one screen ahead, position put back). The till keeps its copy until the kit master is re-vendored (Athi 2 Dec: not tonight).
 * ⚠️ one pager per list: reset() when the QUESTION changes (a filter, a day, a search), never when the answer merely repaints.
 */
(function (root) {
  'use strict';
  var AHEAD = 1; /* screens of rows to hold below the reader before the next page is asked */

  /** the reader is within AHEAD screens of the end of what is drawn (box = the scrolling element) */
  function nearEnd(box) {
    if (!box) return false;
    return box.scrollHeight - box.scrollTop - box.clientHeight <= box.clientHeight * AHEAD;
  }

  /** run a repaint and put the scroll position back: replacing rows resets scrollTop, which would throw the reader to the top */
  function keepScroll(box, repaint) {
    var top = box ? box.scrollTop : 0;
    var result = repaint();
    if (box) box.scrollTop = top;
    return result;
  }

  /** spec: { fetch(page) → Promise<{ rows, total }>, keyOf(row) → string, pageSize, first: { rows, total } (page 1 when the screen already read it) } */
  function create(spec) {
    var state, selected, picked, only;
    function reset(first) {
      state = { rows: first ? first.rows.slice() : [], total: first ? Number(first.total) || first.rows.length : null, page: first ? 1 : 0, loading: null, failed: false };
    }
    reset(spec.first || null);
    selected = {};
    picked = {};
    only = false;
    var pager = {
      /** every row read so far, in the api's order */
      rows: function () { return state.rows.slice(); },
      total: function () { return state.total; },
      hasMore: function () { return state.total == null ? state.page === 0 : state.rows.length < state.total; },
      failed: function () { return state.failed; },
      loading: function () { return !!state.loading; },
      /** the next page, appended; resolves to the rows just added ([] at the true end or while one is already coming) */
      more: function () {
        if (state.loading) return state.loading.then(function () { return []; });
        if (!pager.hasMore()) return Promise.resolve([]);
        var asked = state.page + 1;
        state.loading = Promise.resolve(spec.fetch(asked)).then(function (reply) {
          var seen = {}, added = [];
          state.rows.forEach(function (row) { seen[spec.keyOf(row)] = 1; });
          ((reply && reply.rows) || []).forEach(function (row) { if (!seen[spec.keyOf(row)]) { seen[spec.keyOf(row)] = 1; added.push(row); } });
          state.rows = state.rows.concat(added);
          if (reply && reply.total != null) state.total = Number(reply.total);
          if (!added.length) state.total = state.rows.length; /* a page that adds nothing is the end: never ask again */
          state.page = asked;
          state.failed = false;
          state.loading = null;
          return added;
        }, function () { state.failed = true; state.loading = null; return []; });
        return state.loading;
      },
      /** back to page 1 when the question changes; `first` is the new page 1 when the screen already read it */
      reset: function (first) { reset(first || null); },
      /** a ticked row stays ticked on pages not loaded now: the row itself is kept */
      toggle: function (row) {
        var key = spec.keyOf(row);
        if (selected[key]) { delete selected[key]; delete picked[key]; } else { selected[key] = 1; picked[key] = row; }
        return !!selected[key];
      },
      isOn: function (row) { return !!selected[spec.keyOf(row)]; },
      selectedCount: function () { return Object.keys(selected).length; },
      selectedOnly: function (on) { if (on !== undefined) only = !!on; return only; },
      /** what to draw: every row read so far, or only the ticked ones (each once, in the api's order, then any ticked row whose page is not loaded) */
      visible: function () {
        if (!only) return pager.rows();
        var loaded = {}, out = state.rows.filter(function (row) { loaded[spec.keyOf(row)] = 1; return selected[spec.keyOf(row)]; });
        Object.keys(picked).forEach(function (key) { if (!loaded[key]) out.push(picked[key]); });
        return out;
      },
      /** a scroll box: when the reader nears the end, ask for the next page and hand the rows added to `draw` (which appends them or repaints through keepScroll) */
      watch: function (box, draw) {
        if (!box || !box.addEventListener) return;
        box.addEventListener('scroll', function () {
          if (nearEnd(box) && pager.hasMore() && !state.loading) pager.more().then(function (added) { if (added.length) draw(added); });
        });
      }
    };
    return pager;
  }

  root.CBPageMore = { create: create, keepScroll: keepScroll, nearEnd: nearEnd };
})(typeof window !== 'undefined' ? window : globalThis);
