/* page-more.js — ONE "more rows as you scroll" pager for every server-paged screen that draws its own rows (REQ-1133b)
 * ID        CMP037-PM
 * OWNER     cb-speed
 * RISK      plain
 * OWNS      window.CBPageMore: create(spec) (+ pager.nav(): the scroll / page-by-page modes, page-more-nav.js) → a pager that holds the rows read so far, the server's total, the page to ask next, the ticked rows (kept across pages) and the "Selected only" view; keepScroll(box, repaint) puts the scroll position back after a repaint; nearEnd(box) says the reader is within one screen of the last drawn row.
 * CALLED BY app/books-suspense-list.js (the first screen on it); the next screens to page follow by calling create(): ledger lines, bank log, party bills.
 * FLOW      spec.fetch(page) → { rows, total } (the api's page; the TOTAL is the server's, never summed here) ──▶ more() appends the next page ──▶ the screen repaints through keepScroll ──▶ a scroll near the end asks for the next page
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * LIFTED    from the till's own pattern (till.html showAgain / showMore / hitsScrolled: SHOWN, HAS_MORE, one screen ahead, position put back). The till keeps its copy until the kit master is re-vendored (the owner 2 Dec: not tonight).
 * ⚠️ one pager per list: reset() when the QUESTION changes (a filter, a day, a search), never when the answer merely repaints.
 * LIST CONTROLS (REQ-1133 section 14, 4 Dec 2026): the QUESTION (q, sort, filter) lives in the pager (ask / sortBy / search): a new question resets the pages and keeps the selection; the selection is a set of row ids (tickPage,
 *           selectAllMatching = the ids from spec.fetchIds with a ceiling the server enforces, unselectAll, selectedIds, selectedCount). A list screen never keeps its own select-all, sort or search (guard: tools/paged-reads-web.cjs).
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

  /** a fresh read state: the rows so far, the server total, the last page read, the page coming (or null) */
  function freshState(first) {
    return { rows: first ? first.rows.slice() : [], total: first ? Number(first.total) || first.rows.length : null, more: first && typeof first.more === 'boolean' ? first.more : null, next: first && first.next != null ? first.next : null, page: first ? 1 : 0, loading: null, failed: false };
  }

  /** the rows of a reply that are not held yet (a page that repeats rows adds each once) */
  function newRowsOf(state, reply, keyOf) {
    var seen = {}, added = [];
    state.rows.forEach(function (row) { seen[keyOf(row)] = 1; });
    ((reply && reply.rows) || []).forEach(function (row) { if (!seen[keyOf(row)]) { seen[keyOf(row)] = 1; added.push(row); } });
    return added;
  }

  /** ask the next page: appended, resolves to the rows added ([] at the true end, on a failure, or while one is already coming) */
  function askNext(state, spec, question) {
    if (state.loading) return state.loading.then(function () { return []; });
    var asked = state.page + 1;
    state.loading = Promise.resolve(spec.fetch(asked, state.next, question)).then(function (reply) {
      var added = newRowsOf(state, reply, spec.keyOf);
      state.rows = state.rows.concat(added);
      if (reply && reply.total != null) state.total = Number(reply.total);
      if (reply && typeof reply.more === 'boolean') { state.more = reply.more; state.next = reply.next != null ? reply.next : null; } /* the till's shape (api lib/page-limit peek): more + next, no count asked */
      if (!added.length) { state.total = state.rows.length; state.more = false; } /* a page that adds nothing is the end: never ask again */
      state.page = asked; state.failed = false; state.loading = null;
      return added;
    }, function () { state.failed = true; state.loading = null; return []; });
    return state.loading;
  }

  /** the ticks: a ticked row stays ticked on pages not loaded now (the row itself is kept), and "Selected only" shows exactly them */
  function ticks(keyOf) {
    var on = {}, picked = {};
    return {
      /** ids ticked without a row (select all matching: the rows of other pages are not loaded) */
      addIds: function (ids) { (ids || []).forEach(function (id) { on[String(id)] = 1; }); },
      clear: function () { on = {}; picked = {}; },
      ids: function () { return Object.keys(on); },
      /** none | some | all of these rows ticked: the header box reads false, mixed or true (aria-checked) */
      stateOf: function (rows) { var n = rows.filter(function (row) { return on[keyOf(row)]; }).length; return !rows.length || !n ? 'none' : n === rows.length ? 'all' : 'some'; },
      tick: function (rows) { rows.forEach(function (row) { on[keyOf(row)] = 1; picked[keyOf(row)] = row; }); },
      untick: function (rows) { rows.forEach(function (row) { delete on[keyOf(row)]; delete picked[keyOf(row)]; }); },
      toggle: function (row) { var key = keyOf(row); if (on[key]) { delete on[key]; delete picked[key]; } else { on[key] = 1; picked[key] = row; } return !!on[key]; },
      isOn: function (row) { return !!on[keyOf(row)]; },
      count: function () { return Object.keys(on).length; },
      /** the ticked rows among the loaded ones (api order), then any ticked row whose page is not loaded */
      among: function (rows) {
        var loaded = {}, out = rows.filter(function (row) { loaded[keyOf(row)] = 1; return on[keyOf(row)]; });
        Object.keys(picked).forEach(function (key) { if (!loaded[key]) out.push(picked[key]); });
        return out;
      }
    };
  }

  /** the selection a list keeps (REQ-1133 section 14): the header box over the loaded rows, select all N matching (the ids from spec.fetchIds, a refusal handed back as a sentence), unselect all, the ids held */
  function selectionOf(mark, spec, rowsOf, questionOf, onClear) {
    return {
      tickPage: function () { var rows = rowsOf(); if (mark.stateOf(rows) === 'all') mark.untick(rows); else mark.tick(rows); return mark.stateOf(rows); },
      pageTickState: function () { return mark.stateOf(rowsOf()); },
      selectAllMatching: function () {
        return Promise.resolve(spec.fetchIds ? spec.fetchIds(questionOf()) : null).then(function (reply) {
          if (!reply || reply.code || !Array.isArray(reply.ids)) return { ok: false, code: reply && reply.code, message: (reply && reply.message) || '' };
          mark.addIds(reply.ids);
          return { ok: true, count: mark.count(), total: reply.total != null ? reply.total : reply.ids.length };
        });
      },
      unselectAll: function () { mark.clear(); onClear(); },
      selectedIds: mark.ids
    };
  }

  /** spec: { fetch(page, next) → Promise<{ rows, total } or { rows, more, next }> (the till's shape: more + the cursor to send back, no total needed), keyOf(row) → string, first: { rows, total } (page 1 when the screen already read it) } */
  function create(spec) {
    var state = freshState(spec.first || null), mark = ticks(spec.keyOf), only = false, navigation = null, question = {};
    var pager = {
      rows: function () { return state.rows.slice(); },
      total: function () { return state.total; },
      hasMore: function () { return state.more !== null ? state.more : state.total == null ? state.page === 0 : state.rows.length < state.total; }, /* the till's `more` (api peek) is the answer's own word and wins; the held rows are only compared with a total when the answer gave no `more` */
      failed: function () { return state.failed; },
      loading: function () { return !!state.loading; },
      more: function () { return pager.hasMore() ? askNext(state, spec, question) : Promise.resolve([]); },
      /** the End key (or a jump to the last record): every remaining page, one after another, so the key never stops at an invisible fence */
      all: function (limitPages) {
        var left = limitPages || 500;
        return (function step(added) { return pager.hasMore() && left-- > 0 && !state.failed ? pager.more().then(function (got) { return got.length ? step(added.concat(got)) : added; }) : Promise.resolve(added); })([]);
      },
      /** back to page 1 when the QUESTION changes (a filter, a search, a day): no stale rows, ticks kept */
      reset: function (first) { state = freshState(first || null); },
      /** the two reading modes (scroll · page by page): page-more-nav.js, one model per list */
      nav: function () { return navigation || (navigation = root.CBPageNav.navOf(pager, spec)); },
      toggle: mark.toggle, isOn: mark.isOn, selectedCount: mark.count,
      /** the question (q, sort, filter): a new one resets the pages (page 1 is asked again) and keeps the selection; sort is a whitelisted key or -key, q the server's search */
      question: function () { return Object.assign({}, question); },
      ask: function (patch) { question = Object.assign({}, question, patch || {}); state = freshState(null); return askNext(state, spec, question); },
      search: function (text) { return pager.ask({ q: String(text || '').trim() }); },
      sortBy: function (key) { return pager.ask({ sort: question.sort === key ? '-' + key : key }); },
      selectedOnly: function (value) { if (value !== undefined) only = !!value; return only; },
      visible: function () { return only ? mark.among(state.rows) : pager.rows(); },
      /** a scroll box: near the end, ask the next page and hand the rows added to draw (append, or repaint through keepScroll) */
      watch: function (box, draw) {
        if (!box || !box.addEventListener) return;
        box.addEventListener('scroll', function () {
          if (nearEnd(box) && pager.hasMore() && !state.loading) pager.more().then(function (added) { if (added.length) draw(added); });
        });
      }
    };
    return Object.assign(pager, selectionOf(mark, spec, function () { return state.rows; }, function () { return question; }, function () { only = false; }));
  }

  /**
   * readAllPages(fetchPage, rowsKey, maxPages): a caller that needs EVERY row of a window (the bank match, the stock count list) reads the pages one after another through the answer's `next`:
   * an EXPLICIT whole-range read with its reason at the call site, never one unbounded request (REQ-1133 s13.8). fetchPage(next, limit) → Promise<answer> (next = undefined for the first page; limit = the ONE page size this helper owns, PAGE_LIMIT: a caller never hard-codes its own, the api refuses one above its contract's max, 200).
   * Resolves to the FIRST answer (its opening, totals and closing are the range's) with the rows of every page joined under rowsKey and next null.
   */
  var PAGE_LIMIT = 100; /* rows a page of a whole-range read asks: the api's default page, inside its contract max (bounds.LIMIT_MAX) */
  function readAllPages(fetchPage, rowsKey, maxPages) {
    var key = rowsKey || 'lines', left = maxPages || 200, first = null, rows = [];
    function finish() { var out = Object.assign({}, first); out[key] = rows; out.next = null; out.more = false; return out; }
    function step(next) {
      return Promise.resolve(fetchPage(next, PAGE_LIMIT)).then(function (reply) {
        if (!reply) return first ? finish() : reply;
        if (!first) first = reply;
        rows = rows.concat(reply[key] || []);
        return reply.next && --left > 0 ? step(reply.next) : finish();
      });
    }
    return step(undefined);
  }

  /**
   * readAllChecked(readOne, rowsKey, opt): readAllPages for a list whose answer carries its own count (`total`): opt { size: the page size asked (default the helper's PAGE_LIMIT), carry: a first-answer field every later page must repeat (a day the rows are aged at), idKey: the row's id }.
   * readOne(more) → Promise<answer> where more = { limit, after?, <carry>? }. The join is CHECKED, never summed: no repeated id and as many rows as `total`. A list that moved between pages is read once more from page 1;
   * a second miss rejects with { status: 409, code: 'LIST_MOVED' } — a half list is never handed to a screen. An answer with no `total` (a stand-in) is taken as whole.
   */
  function readAllChecked(readOne, rowsKey, opt) {
    var options = opt || {}, key = rowsKey || 'rows', idKey = options.idKey || 'id';
    function once() {
      var carried = null;
      return readAllPages(function (next, limit) {
        var more = { limit: options.size || limit };
        if (next) { more.after = next; if (carried) more[options.carry] = carried; }
        return Promise.resolve(readOne(more)).then(function (answer) {
          if (answer && carried == null && options.carry && answer[options.carry]) carried = answer[options.carry];
          return answer;
        });
      }, key);
    }
    function whole(reply) {
      if (!reply || reply.total == null) return true;
      var seen = {}, rows = reply[key] || [];
      rows.forEach(function (row) { seen[row[idKey]] = 1; });
      return Object.keys(seen).length === Number(reply.total) && rows.length === Number(reply.total);
    }
    return once().then(function (reply) { return whole(reply) ? reply : once(); }).then(function (reply) {
      if (whole(reply)) return reply;
      var moved = new Error('The list changed while it was being read. Try again.');
      moved.status = 409; moved.code = 'LIST_MOVED';
      throw moved;
    });
  }

  /**
   * readAllByPage(readPage, rowsKey, totalKey, maxPages): a list paged by page NUMBER whose answer carries the WHOLE count (`totalKey`): readPage(page) → Promise<answer>, page 1 first with no page named.
   * The pages are read one after another while the rows held are fewer than the count (or the answer names its own `next` page number); an answer that already holds every row (an api that has not paged yet) is one read.
   * Resolves to the FIRST answer (its totals are the whole set's, never re-added) with every page's rows joined, next null; `cut` is true when the rows still fall short of the count
   * (the page limit, or an api that stopped answering rows), so a screen says "Showing N of M" and never presents a part as the whole.
   */
  function readAllByPage(readPage, rowsKey, totalKey, maxPages) {
    var seenFirst = {}, rows = [], first = null, left = maxPages || 50;
    function finish() {
      var out = Object.assign({}, first); out[rowsKey] = rows; out.next = null;
      out.cut = out[totalKey] != null && rows.length < Number(out[totalKey]);
      return out;
    }
    function step(page) {
      return Promise.resolve(readPage(page)).then(function (reply) {
        if (!reply) return first ? finish() : reply;
        var got = Array.isArray(reply[rowsKey]) ? reply[rowsKey] : [];
        if (repeatsAPage(seenFirst, got)) return finish();
        first = first || reply;
        rows = rows.concat(got);
        var onward = pageAfter(reply, page, got.length > 0 && rows.length < Number(reply[totalKey]));
        return onward && --left > 0 ? step(onward) : finish();
      });
    }
    return step(1);
  }

  /** repeatsAPage: true when this page opens with a row an earlier page opened with (an api that ignores `page`); a page's opening row is remembered in `seen`. */
  function repeatsAPage(seen, got) {
    if (!got.length) return false;
    var mark = JSON.stringify(got[0]), again = !!seen[mark];
    seen[mark] = true;
    return again;
  }

  /** pageAfter: the page to read next. An answer that carries the key `next` is believed (null = the last page); one without it goes on while rows are still short of the count. */
  function pageAfter(reply, page, shortOfCount) {
    if (Object.prototype.hasOwnProperty.call(reply, 'next')) return reply.next == null ? null : Number(reply.next);
    return shortOfCount ? page + 1 : null;
  }

  root.CBPageMore = { create: create, keepScroll: keepScroll, nearEnd: nearEnd, readAllPages: readAllPages, readAllChecked: readAllChecked, readAllByPage: readAllByPage, PAGE_LIMIT: PAGE_LIMIT };
})(typeof window !== 'undefined' ? window : globalThis);
