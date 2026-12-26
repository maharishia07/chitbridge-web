/**
 * OWNS      (cap-books-ledger-order.js) CBLedgerOrder · the orders of one ledger's lines: how Amount and Balance are ordered, which orders need every line, reading the rest of a paged ledger before such an order is shown,
 *           and the words the foot says about the order in force.
 * CALLED BY cap-books.js (bkLgSorts, bkLgSortWaits, bkLtRead, the pager's foot)
 * CALLS     the page's own reader, handed in as page(next); nothing is added up here
 * RULE      a ledger arrives oldest first, a page at a time. Any other order of a part of it would name the wrong "biggest", so the rest is read first; above CAP lines the foot says the order holds for the lines read only.
 * RULE      Amount orders by size (the sign dropped). Balance orders by the amount on the ledger's own side: a balance that has crossed to the other side counts below zero.
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
(function (root) {
  'use strict';
  var CAP = 2000;
  var WORDS = { what: 'by details', party: 'by party', entry: 'by entry no.', bal: 'by balance', amount: 'by amount', spent: 'by amount spent', received: 'by amount received' };
  var CREDIT_SIDE = /^(liability|equity|income)$/;

  /** the size of a line's amount, whichever side it is on */
  function size(minor) {
    return Math.abs(Number(minor) || 0);
  }
  /** a running balance (debit positive) read on the ledger's own side */
  function ownSide(minor, nature) {
    return (CREDIT_SIDE.test(String(nature)) ? -1 : 1) * (Number(minor) || 0);
  }
  /** does this order need every line? Oldest first, the order the pages arrive in, does not */
  function needsAll(sort) {
    return !!sort && !(sort.key === 'date' && sort.dir !== -1);
  }
  /** the foot's words for the order in force; `part` = not every line is read, so another order holds for those read only */
  function words(sort, part) {
    if (!needsAll(sort)) return ['oldest first'];
    var said = sort.key === 'date' ? 'newest first' : WORDS[sort.key] || 'oldest first';
    return part ? [said, 'of the entries read only'] : [said];
  }
  /**
   * The pages after the ones held, read one after another and kept aside, so that the rows on screen stay as they are until all are here.
   * host: { held: { lines, next, total }, page(next) -> reply, alive() -> still wanted, told(read, total) }. Answers the replies, or null when no longer wanted. A failed page throws.
   */
  async function readRest(host) {
    var got = [],
      next = host.held.next,
      count = (host.held.lines || []).length;
    while (next && count < CAP) {
      if (!host.alive()) return null;
      host.told(count, host.held.total);
      var reply = await host.page(next);
      got.push(reply);
      next = reply.next;
      count += (reply.lines || []).length;
    }
    return host.alive() ? got : null;
  }
  var asked = 0;
  /**
   * The list's sortWaits for a paged ledger. null = the order can be shown now; else a promise: true = every line it needs is here, show it; false = keep the old order.
   * page: { held() the ledger on screen, pending() a "Next" in flight, next(cursor) -> reply, join(held, reply), told(read, total), failed(error), painted(held, sortShown) }.
   * A press on another heading, and leaving the ledger, stop the reading.
   */
  function waits(page, sort) {
    var ticket = ++asked,
      held = page.held();
    var wanted = function () {
      return ticket === asked && page.held() === held;
    };
    if (!held || !held.next || !needsAll(sort) || (held.lines || []).length >= CAP) {
      if (held && held.next) page.painted(held, sort);
      return null;
    }
    return (async function () {
      var got = null;
      try {
        await page.pending();
        got = await readRest({ held: held, page: page.next, alive: wanted, told: page.told });
        if (got) got.forEach(function (reply) { page.join(held, reply); });
      } catch (failure) {
        if (wanted()) page.failed(failure);
      }
      if (wanted()) page.painted(held, got ? sort : null);
      return !!got;
    })();
  }
  var api = { CAP: CAP, size: size, ownSide: ownSide, needsAll: needsAll, words: words, readRest: readRest, waits: waits };
  root.CBLedgerOrder = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
