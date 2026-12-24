# Critique round: ledgerwrap-1224 · ledger tree names break inside words · 24 Dec 2026 · cb-ux-locale

Finding: sit-x3 (web 6c471322), Accounts → Ledgers at 1366: "1300 Custom / ers / (Trade / debtors / )". Picture: C:/dev/backups/uat-x3-20261224/taccount.png.

## (a) What the brief assumes, checked against the code
- "#1462 made the figure column reserve too much": HALF TRUE. #1462 added two tree rules to the T-account sheet (public/app/cap-books-taccount.css:13 and :28). The reservation itself is older: cap-books-tree.js:298/307 counts the WIDEST figure text, and since W15-104 (cap-books-tree.js:83) that text carries the word "overdrawn", so ONE overdrawn bank row ("A$15,000.00 Cr overdrawn", 24 characters) sets `--am-w` to 25ch for EVERY row.
- "the figure keeps its reserved width, names wrap by word": FALSE on this data. `max-width:16ch` (taccount.css:28) never applies: `min-width:var(--am-w)` (cap-books.js:266) wins over max-width (CSS 2.1 §10.4), so the figure column is 25ch of a 320 px tree and the name track `minmax(0,1fr)` (cap-books.js:256) is left about 50 px.
- "overflow-wrap breaks inside words": TRUE. cap-books.js:259 `overflow-wrap:anywhere` (min-content = one letter) and taccount.css:13 `break-word` both allow a break inside a word once the track is narrower than the word; neither gives the name a floor.
- "r5/r6 pictures wrapped fine": TRUE, their shops had no overdrawn bank, so `--am-w` stayed near 15ch.
- The walk's "a long name WRAPS" check (e2e/cb-accounts.cjs:236) passes on a letter-by-letter wrap too: it measures height only. The stand-in has no overdrawn bank and no long name beside a wide figure (e2e/lib/cb-accounts-standin.cjs:49-65).

## (b) Conflicts with rules and constructs
- One place per thing: the tree base rules live in bkCssLedgersTree (cap-books.js); #1462 put two overrides in the T-account sheet. cap-books.js cannot be touched here: the readability touch rule needs its score to fall (was 1, the global name BK) and this finding has no FW-/W- id for the waiver (ledger lesson 23 Dec). So the row rule set stays in ONE block of the sheet accounts.html loads, replacing both #1462 overrides; moving it into bkCssLedgersTree (so the workshop app.html gets it too) is queued for the cap-books owner.

## (c) Simpler way
CSS only, no markup or script change: the row becomes a wrapping flex line. The name's floor is its longest word (flex automatic minimum, `overflow-wrap:break-word` leaves min-content at word width: CSS Text 3 §5.5; `anywhere` does not), its preferred width 10ch; a figure that cannot fit beside that moves under the name, right-aligned. The reservation is capped (`min(var(--am-w),16ch)`) so one wide figure cannot take every row's width.

## (d) Risks
- Figures must still end on one right edge (walk line 237) and short names stay one line (235); a word longer than the row still breaks (last resort, never clipped).
- Head-height budgets (20% / 30%) are the pane's, not the tree's: untouched, re-measured by the same walk.
- No money, data, api, migration or engine change. Web only, no twin.

## (e) Test strategy
Stored check in e2e/cb-accounts.cjs (cream · dark · terminal × 1366 · 390): the stand-in gains long names and an overdrawn bank; every word of every tree name must sit on ONE line box (Range rects), figures on one right edge, no figure over a name, no sideways scroll. Red on develop's CSS first, green on the fix, on a booked box. Standard: CSS Text Level 3 §5.5 (overflow-wrap), CSS Flexbox 1 §4.5 (automatic minimum size), WCAG 2.2 SC 1.4.10 Reflow and 1.4.4 Resize text.

VERDICT: BUILD WITH CHANGES (one row rule block in the loaded sheet, cap-books.js untouched; the reservation is capped; the fixture carries the case; two break rows added).
