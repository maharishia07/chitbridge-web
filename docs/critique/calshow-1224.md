# Critique · calshow-1224 (cb-finance, 24 Dec 2026) · written from a timed run on a box, before the fix

Round: the bank group calendar (web #1473, behind cb_bank_calendar) timed on sit-in at develop with a 181-line and a 300-line made-up statement.

(a) What the brief assumed, checked
- "cb_bank_calendar is a governance switch per shop": FALSE. It is a device key (public/app/bank-group-calendar.js:19, cbStoreRead). Not changed here; a per-shop switch is a settings key (G-CORE), said to the coordinator.
- "Accept posts through the batch door": HALF. POST /events/batch is called, then every line is posted AGAIN one by one. core.js api() hands a list answer as the array (the collapse at core.js:158); cap-bank-post.js post.many read `out.results`, found nothing, and reported the batch unusable. Measured: 26 lines = 1 batch + 26 single replays; 300 lines = 3 + 300.
- "The calendar stays open after Accept": FALSE on a real page. The books' read after a run (bkshAfterPost → bankRun → bankPaint) paints the reader's summary over the account page and writes #bank/<acct>/<month>. The row add already handles this (bank-guess-row.js bgrAdd: bghReadSettled + bgrBackToPage); the bulk run did not.
- "Every picked line is added": FALSE for a GST-registered shop. A taxable line over the pack's tax-invoice limit carries the engine blocker tax_invoice; the board counted it in the confirm (count, total, tax) and then left it with the reason of its guess.

(b) Conflicts: none with DECISIONS. One post path kept (bulkRun → bghRunYes → bkshPostLine). No figure is computed: the confirm sums the lines' own amounts and the engine's tax for fewer lines.

(c) Simpler way: a tick "I hold a tax invoice" in the board's confirm would finish those lines in one place, but it is a new control (ui code + register row in the docs repo). Not before the freeze: the confirm names the bar under the board, which has that box already. Queued.

(d) Risks: core.js is shared and not touched (the caller reads both shapes). The quiet read is the hub's own construct (bankHubQuiet, as bghReadFile). Money: the confirm's figures change only by leaving out lines that are not added.

(e) VERDICT: BUILD WITH CHANGES (no new control; words and the two wiring faults only).
