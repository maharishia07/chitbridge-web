# Critique: bankfix2-1224 (cb-finance, 24 Dec 2026)

Four findings on the money path: Day book Reverse vs its bank line, the bank row Undo (A15), the "1 disputed" chip on Payables, All lines rows with no actions.
Written after the first box runs, not before any code as rule 00 asks: the box runs changed what item 1 is, so the order is said here plainly.

## (a) What the brief assumes, checked against the code and a box (sit-x3, fresh AU shop, web develop 5f10aae9d, api 7347ac2d0)
1. "A Day book Reverse leaves its bank line saying Already in your books": FALSE on develop for the walked path. e2e/bank-reverse-frees-line-live.cjs on unfixed code: after the Day book reversal the line reads Likely, Still to explain moves A$44.00 to A$59.00 (run red2). demo5/reversal-r5.json says the same (its 3 Day book checks are true; its 2 false checks are the Undo ones). The Bank page reads the books again when it is opened.
   TRUE part: there are two paths. Undo has its own tail (cap-bank-line-undo.js:36-48: accept taken back, ledger, Add flow, figures); the Day book has none, so the line keeps its accept mark for an entry that is reversed.
2. A15 "Undo is not offered": TRUE. cap-bank-rows.js:137 offers Undo only when `status === 'accepted'`. demo5 posted two lines from bank refs and never accepted them: status `matched`, so no Undo. Its "Still to explain does not move" check is false only because the Undo could not be pressed.
3. "Pressing 1 disputed leaves the party on its overdue bill": TRUE, two causes. Web: bkNeedsHeadPress (cap-books-needs.js:112) narrows the party list only; an open party keeps its own question. Api: GET /party/:id/bills?why=disputed answers 0 on the cafe while /dues counts 1: Dues reads through books-side-items (rail dispute, read-only), the bill list reads the store. Two readers. That half is the api PR.
4. "All lines rows have no actions": TRUE for the account page's All lines tab (bank-guess-tabs.js bghAllHtml draws the tier word only). The month's own list (cap-bank-rows) has actions in the opened row.

## (b) Conflicts with standing rules
One logic (the brief's rule): met by ONE function after every reversal, called by the one reverse (cap-entry.js enReversed), not by a second tail. No money is computed on the page. No new button: Answer and Undo are the existing ones; "open entry" has no existing action on bank rows (no Day book link to one entry exists), so the row names the entry number in words, as the reconciliation row does.

## (c) Simpler way
For 1 and 2: move the Undo's tail into `bankEntryFreed`, let enReversed call it, delete the Undo's callback. For 4: the tab calls the row's own bankUndo and the Needs you tab's own Answer button. For 3: the press sets each party's `why`; the server already filters.

## (d) Risks
Money: Undo reverses an entry. Offered without an accept only when the Bank page itself added that entry (the shared posted record), never for a receipt typed elsewhere that merely matches. The reversal, its reason and its guards stay the api's.
cap-entry.js is the accounting side's file (same group): one line added. chequerev-1224 is api only (lib/books.js, books-cheque-return.js): no shared file. calsplit-1224 / calendar-1224 touch bank-groups.js and the board, not these functions.
A reversal of an entry dated outside the statement's window (posted into the next open month) is not seen by the page's ledger: unchanged here, listed for the backlog.

## (e) VERDICT: BUILD WITH CHANGES
- Item 1 is built as "one function", with its true red (the accept left behind); the brief's headline symptom is reported as not reproduced on develop.
- Item 3 needs the api PR (land api first); the guard list of the rail's seam is widened by one reader on the coordinator's ruling of 24 Dec.
