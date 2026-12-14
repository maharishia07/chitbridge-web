/**
 * cap-tasks-read.js — the work list's read: every page of a folder, one after another (lanePagedCircle1214, 14 Dec 2026).
 *
 * OWNS      CBTasksRead.everyPage(call, view, limit): the folder's rows from page 1 to the last, through the shared pager
 * CALLED BY cap-tasks.js (load); loaded before it, after page-more.js, by tasks.html
 * FLOW      everyPage → CBPageMore.readAllPages(fetch page n) → the first answer (counts, total, truncated) with the rows of every page joined
 * ID        TSK003
 * CARD      05-orders-and-workflow/tasks-and-orders
 * OWNER     cb-orders
 * RISK      plain
 *
 * The api names no `next` for work/list: a bridge, page + 1 while the rows seen are fewer than the folder's total (a truncated shop has no total and stays one page);
 * 50 pages at most, past that the screen's bar still says "first N shown".
 */
(function (root) {
  'use strict';
  /** every page of the folder `view`, rows joined under `rows`; call(key, { query }) is the screen's own api call */
  function everyPage(call, view, limit) {
    return root.CBPageMore.readAllPages(
      function (next) {
        var page = next || 1;
        return call('workList', { query: { view: view, limit: limit, page: page } }).then(function (reply) {
          var held = reply && Array.isArray(reply.rows) ? reply.rows.length : 0;
          var more = reply && !reply.truncated && reply.total != null && held > 0 && (page - 1) * limit + held < Number(reply.total);
          return Object.assign({}, reply, { next: more ? page + 1 : null });
        });
      },
      'rows',
      50
    );
  }
  root.CBTasksRead = { everyPage: everyPage };
})(typeof window !== 'undefined' ? window : globalThis);
