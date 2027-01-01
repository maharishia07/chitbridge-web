/**
 * bank-waiting.js — ACC-447b: which bank lines the SERVER holds for the owner's OK (a held Add, state waiting_accept), read from the server and never kept on the device.
 *
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      low (a read of the server's open actions; nothing is posted or worked out)
 * OWNS      CBBankWaiting { load · holdsRef · state · reset · refsOf }: the set of bank client_refs (bank:fingerprint-n) of the actions still open (waiting for review or for the owner), and whether that read worked
 * CALLED BY cap-bank.js (bankLedger loads it with the ledger; the rows ask holdsRef(ref)) · cap-bank-opening.js (the status chip asks state())
 * FLOW      load() → GET /api/books-actions (the list the owner's To accept and the firm's queues read; no state word = the open actions; the seat's own headers) → client_ref that starts 'bank:' → a set · a failed read → state 'unknown', never an empty set
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 *
 * Decides nothing: whether a line waits is the server's list. A line in the list reads "Waiting for the owner" and is not "to answer" (it is sent, nothing is posted yet). A read that failed says "not known": the band never says Matched on a guess.
 * REUSE (named in the PR): CBBooksGrantApi actionsList (the one queue read) · CBBooksActing.headers() (the firm seat's headers) · every page of the list (a short list is never the whole) · the open-actions rule of the api (an accepted, returned or withdrawn action is no longer open, so its line is not waiting)
 */
(function (root) {
  'use strict';
  var PAGE = 100, MAX_PAGES = 20; /* 2,000 open actions at most; past that the state is unknown */
  var HOLD_MS = 20000; /* the list is read again after this long, and after every Add */
  var seen = { at: 0, refs: null, ok: null };
  /** the bank refs of the open actions: client_ref that starts 'bank:' */
  function refsOf(reply) {
    var out = {};
    ((reply && reply.actions) || []).forEach(function (action) {
      if (action && typeof action.client_ref === 'string' && action.client_ref.indexOf('bank:') === 0) out[action.client_ref] = true;
    });
    return out;
  }
  /** the whole list: every page until the server's own total is reached (HOLD up to MAX_PAGES); a list that cannot be completed says so (complete false), never a short list read as the whole */
  async function readPages(fetchPage) {
    var actions = [], total = 0, page = 1, reply;
    do {
      reply = await fetchPage(page);
      actions = actions.concat((reply && reply.actions) || []);
      total = Number((reply && reply.total) || 0);
      page++;
    } while (actions.length < total && reply && (reply.actions || []).length && page <= MAX_PAGES);
    return { actions: actions, total: total, complete: actions.length >= total };
  }
  /** the page's own read: the open actions of this seat's books (an owner, an adviser or a bookkeeper; the api decides what each may see), every page */
  function readOpen() {
    var config = typeof CFG !== 'undefined' ? CFG : null, seat = typeof SESS !== 'undefined' ? SESS : null; /* the pages declare CFG and SESS with const/let: they are in scope here, but never properties of the global object (FINDINGS row 17: reading them as properties threw, the list read as unknown, the tag said Not known for ever) */
    var call = root.CBBooksActing.grantCall(config.API_BASE, seat.token);
    return readPages(function (page) { return root.CBBooksGrantApi.run(call, 'actionsList', { headers: root.CBBooksActing.headers(), query: { limit: PAGE, page: page } }); });
  }
  /** read the waiting list (kept for HOLD_MS); a failure, or a list not read to its end, is remembered as unknown, never as "nothing waits" */
  async function load(read) {
    if (seen.ok !== null && Date.now() - seen.at < HOLD_MS) return seen.refs;
    try {
      var reply = await (read || readOpen)();
      seen = { at: Date.now(), refs: refsOf(reply), ok: !reply || (reply.complete !== false && !(Number(reply.total) > ((reply.actions || []).length))) };
    } catch (failure) {
      seen = { at: Date.now(), refs: {}, ok: false };
    }
    return seen.refs;
  }
  /** does the server hold this line's client_ref for the owner? */
  function holdsRef(ref) {
    return !!ref && !!seen.refs && seen.refs[ref] === true;
  }
  /** 'known' | 'unknown' | 'unread' (not read yet): the status chip never says Matched on 'unknown' */
  function state() {
    return seen.ok === null ? 'unread' : seen.ok ? 'known' : 'unknown';
  }
  /** forget what was read (after an Add, another shop, another seat) */
  function reset() {
    seen = { at: 0, refs: null, ok: null };
  }
  /** FIN-231: what a waiting line offers instead of Answer: the owner's own books lead to the To do, where Accept and Return are; a firm's seat only reads that it waits */
  function doorHtml() {
    if (root.CBBooksActing && root.CBBooksActing.current && root.CBBooksActing.current()) return '';
    return '<a class="bks-btn" data-cbsid="BKS014-B100" data-testid="bank-line-approve" href="#todo">' + tx('Approve or Return') + '</a>';
  }
  root.CBBankWaiting = { doorHtml: doorHtml, load: load, holdsRef: holdsRef, state: state, reset: reset, refsOf: refsOf, readPages: readPages };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankWaiting;
})(typeof window !== 'undefined' ? window : globalThis);
