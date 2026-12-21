# WX · Accounts page walk (e2e/cb-accounts.cjs), layout findings, 21 Dec 2026

Lane acc-layout-1221. Measured on sit-in (playwright 1.65.1) from the walk's own stand-in api; the numbers are the walk's printed lines.
The limits are unchanged: head <= 20% of the window on a laptop, <= 30% on a phone (docs/design/SYSTEM.md section 3a; docs/design/ledgers-page/BUILD-NOTES.md "Head budget").

| id | what the person sees | root cause (read in the code) | walk lines |
|---|---|---|---|
| AC-1 | The Ledgers head is 25-29% of a 1366x768 window (limit 20%): a long ledger name wraps to 3-4 lines and the figures chip to 3; on a party's ledger the title is squeezed to 0 px wide and the picker row overlaps its chips; at 390 px a party's head is 39% (limit 30%) because Back, picker, find and Statement/Receive stack as four 44 px rows | Since ACC-470 (6 Dec: number then whole name; period chip, year stepper and Chart in the head) and ACC-473 (party picker, find, Statement, Receive in the head's slot) the title row (cap-books.js LG_HEAD_CSS, one nowrap row at 621 px and over) needs about 1500 px at 1366 and holds 977: h1 380 + period 75 + figures chip 300 + notice 170 + stepper and Chart 200 + tools 380. No CSS tuning of that row brings it to one 49 px line; a head item has to leave the row. That is a design call for cb-accounting with Athi (for example the period group into View, or the figures into the tree row as FABLE-1130-11 already does for the balance). The party head on a phone needs the same call | the head stays within; narrow laptop (1080x768): the head is |
| AC-2 | none (the stand-in only) | The walk's contract check is red on GET /api/books/ledger/:code `parties_check`: the page reads it (the parties mismatch notice) and e2e/fixtures/web-api.contract.json does not list it. The contract also lists `lines[].made_by` / `recorded_at` and `bs.net_assets_minor` / `groups` / `groups_ok`, which the walk's stand-in answers do not send. A route's contract is signed by cb-api | every answer the stand-in served for a route in the API contract |

Fixed in the same PR (no longer known):

- the phone Menu: FW-08 / V-07 (app/phone-menu.css) made the 64 px rail one "Menu" button that costs no height, the list a sheet under the shell bar; the walk still expected the rail, and now proves the button, the closed list and the opened sheet;
- the page-two title: ACC-470 (BACKLOG-DONE, walk W6-16) says the number then the whole name, "1300 Customers (Sundry Debtors)"; the walk still expected "Customers";
- the walk stopping at `acc-grp-books`: at 390 px the Menu is closed, so the click goes to the nav button the way the menu does (the laptop path is unchanged);
- the phone Ledgers page one head 32%: the tree page's title row kept the roomy 14 px padding that every other list page drops at 700 px and under; now 30% (limit 30%);
- the stand-in's missing `/api/books/attention` answer (the tree showed "no stand-in for ..." as a notice).
