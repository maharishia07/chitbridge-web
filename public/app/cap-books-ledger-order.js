/* app/cap-books-ledger-order.js — the order of one ledger's lines, and reading the rest of a paged ledger for it
 * ID        BKS003
 * OWNER     cb-accounting
 * RISK      money
 * OWNS      (cap-books-ledger-order.js) CBLedgerOrder · the orders of one ledger's lines: how Amount and Balance are ordered, which orders need every line, reading the rest of a paged ledger before such an order is shown,
 *           and the words the foot says about the order in force.
 * CALLED BY cap-books.js (bkLgSorts, bkLtRead, the list's sortWaits); cap-books-taccount.js (bkLgMore)
 * FLOW      a heading is pressed ──▶ waits() ──▶ readRest() page by page ──▶ the lines join the ones held ──▶ the list shows the order, the foot says it
 * CALLS     the page's own reader, handed in as page(next); nothing is added up here
 * RULE      a ledger arrives oldest first, a page at a time. Any other order of a part of it would name the wrong "biggest", so the rest is read first; above CAP lines the foot says the order holds for the lines read only.
 * RULE      Amount orders by size (the sign dropped). Balance orders by the amount on the ledger's own side: a balance that has crossed to the other side counts below zero.
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
(function (root) {
  'use strict';
  var LINE_CAP = 2000;
  var WORDS = { what: 'by details', party: 'by party', entry: 'by entry no.', bal: 'by balance', amount: 'by amount', spent: 'by amount spent', received: 'by amount received' };
  var CREDIT_SIDE = /^(liability|equity|income)$/;

  /** the size of a line's amount, whichever side it is on */
  function size(minor) {
    return Math.abs(Number(minor) || 0);
  }
  /** a running balance (debit positive) read on the ledger's own side */
  function ownSide(minor, nature) {
    return (CREDIT_SIDE.test(String(nature)) ? -1 : 1) * (Number(minor) || 0); /* sum-ok: the server's running balance with its sign turned for a credit-side ledger; nothing is added */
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
    var replies = [],
      next = host.held.next,
      count = (host.held.lines || []).length;
    while (next && count < LINE_CAP) {
      if (!host.alive()) return null;
      host.told(count, host.held.total);
      var reply = await host.page(next);
      replies.push(reply);
      next = reply.next;
      count += (reply.lines || []).length;
    }
    return host.alive() ? replies : null;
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
    if (!held || !held.next || !needsAll(sort) || (held.lines || []).length >= LINE_CAP) {
      if (held && held.next) page.painted(held, sort);
      return null;
    }
    return (async function () {
      var replies = null;
      try {
        await page.pending();
        replies = await readRest({ held: held, page: page.next, alive: wanted, told: page.told });
        if (replies) replies.forEach(function (reply) { page.join(held, reply); });
      } catch (failure) {
        if (wanted()) page.failed(failure);
      }
      if (wanted()) page.painted(held, replies ? sort : null);
      return !!replies;
    })();
  }
  var api = { CAP: LINE_CAP, size: size, ownSide: ownSide, needsAll: needsAll, words: words, readRest: readRest, waits: waits };
  root.CBLedgerOrder = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* ---- the Ledgers page's own reading of a paged ledger, moved from cap-books.js (its globals: BK, api, toast); the order rules above stay free of the page ---- */
/** the lines of one more page join the ones held, with their marks */
function bkLgTake(held, reply) {
  bkLgJoinPage(held, reply);
  bkMarksIngest(reply, reply.lines);
}
/** the foot under the ledger, in the words of the order in force (CBLedgerOrder.words) */
function bkLgFoot(held, sort) {
  bkPagerPaint('lg_pager', 'lg', held, 'Next', CBLedgerOrder.words(sort || (BK.lt.api && BK.lt.api.state().sort), !!held.next), bkLgMore);
}
/** "Next": the following page of this ledger (oldest first); its lines join the ones held, the running balance carries on from the server's own page opening */
async function bkLgMoreRead() {
  var held = BK.lt.r,
    chosen = BK.lt.sel;
  if (!held || !held.next || BK.lt.busy || !chosen || chosen.party) return;
  BK.lt.busy = true;
  try {
    var reply = await bkLgPage(chosen, held.next);
    if (BK.lt.r !== held) return;
    bkLgTake(held, reply);
    if (BK.lt.api) BK.lt.api.refresh();
    bkLgFoot(held);
  } catch (e) {
    if (typeof toast === 'function') toast(bkWhy(e));
  } finally {
    BK.lt.busy = false;
  }
}
function bkLgMore() {
  return (BK.lt.more = bkLgMoreRead());
}
/** the list asks before it shows another order: the rest of the ledger is read first when that order needs it (books-ledger-order.js) */
function bkLgSortWaits(sort) {
  var chosen = BK.lt.sel;
  if (!chosen || chosen.party) return null;
  return CBLedgerOrder.waits(
    {
      held: () => BK.lt.r,
      pending: () => BK.lt.more,
      /* a page the server refuses is said where it is read, with the api's code on the words */
      next: (after) => bkLgPage(chosen, after).catch((failure) => {
        if (typeof toast === 'function') toast(cbRefusalSaid(failure, tx('Not every entry could be read, so the order stays as it was.')));
        throw failure;
      }),
      join: bkLgTake,
      told: (read, total) => {
        var said = document.querySelector('#lg_pager [data-testid="lg-held"]');
        if (said) said.textContent = tx('Reading') + ' ' + read + ' ' + tx('of') + ' ' + total;
      },
      failed: (failure) => {
        if (!(failure && failure.status) && typeof toast === 'function') toast(tx('Not every entry could be read, so the order stays as it was.')); /* a refusal was already said above */
      },
      painted: (held, shown) => {
        if (BK.lt.api) BK.lt.api.refresh();
        bkLgFoot(held, shown);
      }
    },
    sort
  );
}
