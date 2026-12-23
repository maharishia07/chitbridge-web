# S14 · web leave pages · plan v2, 23 Dec 2026, cb-people lane payroll-remote-1223
Branch people/s14-leave-1223 from origin/develop. Twin of api #2084 (S13a, now also answering `may`). Landing: #2084, #1455, then S14 (restacks on cap-employees.js, employees.html, ci.yml and the code register snapshot, which is regenerated, never hand-merged). Dark: nothing is drawn unless payroll_suite is on.
cb-critic on v1: CHANGE, findings 1-8 taken below. cb-ux-locale signs the length-of-time helper in shop-time.js.

## Job
A person sees their leave balance and requests, asks for leave and takes a request back. The owner sees what waits, approves or declines with a sentence, cancels approved leave, and adds or takes off time.

## Files
- public/app/cap-leave.js (CBLeave: the doors, My leave, Ask) and public/app/cap-leave-decide.js (Requests, a person's leave, Adjust). Each under 500 lines.
- public/app/shop-time.js: OWNS widened to "a length of time": minutes to words ("17 h 33 min", non-breaking spaces, minus kept, a missing value is a dash) and two boxes to minutes (or a refusal in words). No screen file multiplies or divides by 60.
- cap-employees.js: one call in paintBar, one in the person sheet. cap-pay-details.js: its access() probe is exported and reused. employees.html: two script tags.

## Doors
- `CBLeave.openMine()` stands alone; address /employees.html#leave opens it. The everyday door for staff (an avatar item "My leave") comes with S18: until then no claim that staff can find it.
- People bar: one "Leave" button, in a fixed slot, before the owner's greyed buttons for staff.
- Person sheet: a "Leave" row, always drawn, greyed with its reason when the seat may not read.
- One policy read per page, shared; a failure is not remembered.

## Which view (asked only on press: the owner's queue read is logged)
GET /requests first. 200: paint Requests, then GET /leave: 200 adds "My leave", 404 adds nothing. 403 with code LEAVE_SEAT: GET /leave. 409 PAYROLL_SUITE_OFF or LEAVE_UNAVAILABLE: the sentence. Anything else: the refusal and "Try again". Never fall through.

## Screens
1. My leave: the balance first and large, one line per type; "9 h 57 min left if approved" when something waits; one main button "Ask for leave"; then the requests with a state word. Take back on own waiting ones, asked first.
2. Ask: type (GET /types, in use), first day, last day (follows the first until changed), hours and minutes. No day length is prefilled. On a person's sheet: "Ask for them" for seats that may read others.
3. Requests: name, type label (from GET /types, switched-off ones too), days, length, oldest first. Opening one reads GET /leave?person_id= and shows balance and what is left beside Approve. Approve and Decline follow `may.decide`, greyed with its `why`. Approve asks first (name, days, length). Decline's note step is its confirm. LEAVE_BALANCE_SHORT: the sentence and "Approve anyway". After a yes: the balance (not for unpaid leave) and the open jobs (nothing at 0, singular at 1).
4. A person's leave: balances, requests, Cancel on approved and taken leave (asked first; the days come back). Never Take back on another person's sheet.
5. Add or take off time: the present balance on the form; "Add time" or "Take off time" as a choice, never a typed minus; day, note. A later day says "Counts from <day>". client_ref is made once per opened form. LEAVE_ADJUST_REPEAT: already saved. LEAVE_REF_USED: read again, show the sentence, close the form, never a new reference by itself. Always read again after a save.

## Rules
- A ticket per open: an answer that arrives after the sheet closed or another person was opened is dropped.
- Every page of a list is read (CBList.every).
- LEAVE_ALREADY_DECIDED: read the list again. An Ask that times out: read again before inviting a retry.
- An unknown state gets a neutral word, never a blank. The figures are the api's; the screen computes none.

## Registers and guards
EMP001 codes from B27, I21, S05 (rows for SCREENS.json listed in the PR for the docs owner), then the register snapshot. data-cbdate on every date box, data-sheet-save on save buttons, required on needed boxes. Both tests named in ci.yml. Module header CARD 17-people-employees-hr-and-payroll/leave. All words through tx. ui-copy agent on the new strings. guard-refusal-path already fails on untouched develop: not raised.

## Tests, red first
- e2e/leave-words.test.cjs: 1053, 597, 456, 60, 59, 0, -456, missing; boxes to 456; empty, text, 60 minutes and a fraction refused.
- e2e/leave-no-figure-logic.test.cjs: no arithmetic on a balance; the doors for on, off, missing and failed policy; each state word; the view choice for 200, 403 LEAVE_SEAT, another 403, 409, 500, no network.
- e2e/walk-leave.cjs (stubbed answers, 390 and 1366, light and dark): the hand figures; decline with a note; short balance; self-approval shows the server's sentence; bookkeeper greyed, also on their own request; a late answer for Ana never paints on Bo's sheet; 51 requests; switched off draws nothing.
- The same against my local api if the browser runs here.

## Left out
Team calendar (S16), the avatar item (S18), a screen for leave types, accrual, half days, notifications.

## Reviews (23 Dec 2026)
- cb-critic, v1: CHANGE, eight findings, all taken in this plan.
- cb-ux-locale: the length helpers in shop-time.js are signed. The screens were CHANGE and the three blocking findings are fixed: a greyed button now looks greyed (and the walk measures the look), leave is "called off" so the question never shows Cancel beside "Cancel the leave", and the lists use this page's own rows. The wording table was taken whole.
- Open, for Athi: the waiting list is drawn with the page's sheet row (`emp-duty-row`), not the list-ctl table that CLAUDE.md rule 5 asks for. No search or sort. Accepted by cb-ux-locale for this dark slice only.
