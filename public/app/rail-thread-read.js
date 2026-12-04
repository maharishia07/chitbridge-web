/**
 * rail-thread-read.js — R03 part of rail-thread.js: the thread's READ, every message of a chit's thread, page by page.
 *
 * OWNS      CBThreadRead.readAll(single, filters, ask): the page loop of a thread read (?page=&limit= to the server's total, oldest first); a mark's thread (single) is not paged and is read once
 * CALLED BY rail-thread.js (load); loaded before it on every page that loads rail-thread.js, network.html included (that page has neither core.js nor list-ctl, so the loop cannot live there)
 * FLOW      load() ──▶ readAll(single, filters, ask) ──▶ ask({ ...filters, page, limit }) for page 1, 2, … ──▶ every row of the thread, until the answer's total is reached
 * CARD      01-rail-core-the-chit/rail-thread
 *
 * Decides nothing: the rows, their order and the total are the server's (GET /api/chits/:id/messages, one default page when nothing is asked).
 */
(function (root) {
  'use strict';
  var THREAD_PAGE = 200; /* the server's own page max for a thread (lib/chits-input LIST_MAX) */
  /** every message of a thread, oldest first: ask(query) is read page by page until the server's total; a mark's thread (single) is read once, unpaged */
  async function readAll(single, filters, ask) {
    var rows = [], page = 1;
    for (;;) {
      var reply = await ask(single ? filters : Object.assign({}, filters, { page: page, limit: THREAD_PAGE }));
      var onPage = (reply && (reply.messages || reply.items || (Array.isArray(reply) ? reply : []))) || [];
      rows = rows.concat(onPage);
      if (single || !onPage.length || reply.total == null || rows.length >= reply.total || onPage.length < THREAD_PAGE || page >= 200) return rows;
      page++;
    }
  }
  root.CBThreadRead = { readAll: readAll };
})(typeof window !== 'undefined' ? window : globalThis);
