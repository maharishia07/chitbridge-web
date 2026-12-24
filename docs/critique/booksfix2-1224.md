# Critique · booksfix2-1224 (cb-accounting, 24 Dec 2026): five walk findings, one branch per repo (web, api, engines)

(a) What the brief assumes, checked against the code
- 1 "the original shows no reversed-by link": HALF TRUE. The api already sends it on both reads (`lib/books-store.js:447`, `:950`, `REVERSALS_SQL :401`; Day book `lib/books-daybook.js:271`, ledger `lib/books-ledger-lines.js:31`). The web draws it only in the Day book's Entry cell (`cap-books.js:2168`), a column the Table does not open (`cap-daybook-view.js` defaultCols) and the Journal, Words, List and Accounts views never draw; the ledger chip is words with no link (`cap-books.js:815`); the T-account draws none. No link from the reversal back.
- 2 "BAS shows 1 no receipt for a reversal": TRUE. `lib/books-evidence.js` kindsOf.nodoc and .none do not leave a reversal out (the no-tax-invoice flag already does, `:34`); the row chip has no reversal state.
- 3 "the T reads all pages and draws everything": TRUE (`cap-books-taccount.js` bkTPaint → `bkDrillReadAll`, up to 100 pages; the totals are added from the lines on the page). The paged ledger read already carries the range's sums (`lib/books-ledger-read.js:113` `totals`), its opening and closing: the frozen totals need no new route.
- 4 "period=2026-12&frequency=quarterly answers 2026-Q1": TRUE (`lib/books-period.js` choosePeriod falls to the default; pinned by `tests/at0204-default-period.test.cjs:21` "an unknown name falls to the default"). The page already reads 422 RETURN_PERIOD_UNKNOWN and re-reads once (`cap-period-stock.js:279`), then says nothing.
- 5 "W1/W2 from 1 Oct 2026": TRUE (`engines src/reg-au-v107.js:28`); the sentence is in `src/gst-returns.js` fromBas_, which may not hold a country date.

(b) Conflicts with standing rules
- One store: the link is read from `journal_entry.reverses_entry_id` only; no new column, no key added to the answers for it. One pager: `CBPageMore` (page-more.js); the T keeps no paging of its own, and `bkDrillReadAll` stays for the drill (its own caller).
- Law from the pack: the W1/W2 day is read from `pack.returns.payg.rows[0].from`; the rule itself is not touched (the owner's money decision).
- File-size rows: `cap-period.js` (1297 of 1297) and `lib/books-period.js` may not grow: the changes there are line for line.
- Error register: no new code. RETURN_PERIOD_UNKNOWN (422, registered) is widened to "a named period the table does not list".

(c) Simpler way
- 1 web only (the api already answers). 3 web only. 4 the refusal sits in choosePeriod, the one chooser, not in the route. 2 one SQL fragment and one optional key (`evidence.reversal`, as `doc_held`).

(d) Risks
- 4 changes a pinned answer (an unknown period was the default): every reader of taxReturn that names a period now refuses instead of reading another period; the returns tests are run on a box before the push. periodDue (lib/books-remit-heads.js) names periods from the same table.
- 5 moves the golden answers of AU packs 1.0.7 and later for periods before 1 Oct 2026 (the note text only); goldens are regenerated and the diff must show that one sentence and nothing else. The api's vendored copy changes only when the coordinator adopts the engines release.
- 3 one cursor feeds both sides: a ledger whose lines all sit on one side fills that side; the totals never depend on what is loaded. The contra's "other side" reads on until its entry is held.
- Other lanes: basclose-1224 (api #2104) touches books-credit-waits and books-store-gstclass, not these files. bankfix2-1224 owns bank-line reversal: the chip of an entry posted from a bank line is not changed here.

(e) VERDICT: BUILD WITH CHANGES · 1 is a web fix (not an api one) · 4 refuses with the existing code instead of a new one · 5 says "earlier periods" (a monthly BAS has no quarters) and reads the day from the pack.
