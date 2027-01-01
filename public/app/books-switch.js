/* app/books-switch.js — THE BOOKS SWITCH (CBLedger): the question, the start day asked again when it is refused, the call (moved as one piece from accounts-shell.js, 1 Jan 2027).
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      books
 * OWNS      CBLedger.words · call · run
 * CALLED BY accounts.html (accounts-page-states.js switchOnRun)
 * FLOW      press ──▶ the page's confirm (with the start day box, app/books-start.js) ──▶ POST /api/books/enable ──▶ done, or the refusal at the day field
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
'use strict';

/**
 * ⭐ THE LEDGER'S SWITCH (the owner, 2026-10-01: "add the switch-on control in settings"; "bring the subscribe button there
 * itself" — CB Accounts). ONE definition of what the owner is asked, what is sent, and what happens after; the three
 * places that offer the switch differ only in the box they paint and the dialog they own, so each hands those in:
 *   page.ask(title, bodyHtml, okLabel, onOk, danger)   the page's own confirm (confirmAsk / CBConfirm, which hold the way out by key; this file draws nothing)
 *   page.working()                                      paint "Working…" where the switch was
 *   page.call(on)                                       the transport: POST /api/books/enable, or /setting {enabled:false}
 *   page.done(on) / page.failed(e)                        what the page does next
 * The server refuses anyone but the owner; the pages only offer the button to the owner.
 */
var CBLedger = (function () {
  function words(on, held) {
    var what = on ? tx('From the day you pick, every bill, payment and expense is recorded. Before it, what people owed goes in as opening balances.') : tx('Nothing is deleted. Recording stops until it is switched on again.');
    return {
      title: on ? tx('Switch the books on?') : tx('Switch the books off?'),
      body: esc(what) + (on && typeof CBBooksStart !== 'undefined' ? CBBooksStart.fieldHTML(held) : ''), /* W-05: the day the books start (app/books-start.js) */
      ok: on ? tx('Switch on') : tx('Switch off')
    };
  }
  /** the one call, over the host's api() ({ api: api }): on → POST enable · off → POST setting { enabled:false } */
  function ledgerCall(host, on) {
    var start = on && typeof CBBooksStart !== 'undefined' ? CBBooksStart.take() : ''; /* W-05: a past day chosen in the dialog; none = today */
    return on ? host.api('booksEnable', { body: start ? { start_date: start } : {} }) : host.api('booksSetting', { body: { enabled: false } });
  }
  /** asks the switch question in the page's own dialog, then works, calls, and hands on; a second confirm while the first is out is dropped */
  function runSwitch(on, page, held) {
    var said = words(on, held),
      busy = false,
      typed = null;
    /* a refused start day is asked again: the sentence at the day field, what was typed still in it */
    var again = function (why) {
      runSwitch(on, page, { day: typed && typed.day, bad: typed && typed.bad, error: why });
    };
    /* what the owner's yes does: remember the start day, show working, call, hand on; one at a time */
    var confirmed = async function () {
      if (busy) return;
      if (on && typeof CBBooksStart !== 'undefined') typed = CBBooksStart.remember(); /* W-05: read before the dialog closes */
      if (typed && typed.bad) return again(tx('That is not a day. Pick one, or empty the box to start today.'));
      busy = true; /* one tap, one call — a second confirm while the first is out is dropped */
      try {
        page.working();
        await page.call(on);
        await page.done(on);
      } catch (err) {
        page.failed(err);
        if (err && err.data && err.data.code === 'BOOKS_START_DATE') again(err.message);
      } finally {
        busy = false;
      }
    };
    page.ask(said.title, said.body, said.ok, confirmed, !on);
  }
  return {
    words: words,
    call: ledgerCall,
    run: runSwitch
  }; /* a distinct inner name: e2e/screen-reads matches functions by NAME, and a bare call() matched "call(s)" in another screen's text */
})();
