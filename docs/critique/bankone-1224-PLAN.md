# Critique/plan · bankone-1224 (cb-finance, 25 Dec 2026) · written from a box run, before the change

Box: sit-x5, web aafb1171 / api 73c1d62e, demo5 round bk1, a 5-line December statement (3 lines already in the books, 2 open).

(a) What the brief assumes, checked
- "Three readers disagree" (FIN-26/143/154): mostly FALSE now. Fresh statement: tabs, summary, list, To do all say 2. After one line is answered (not added): summary and list "1 of 5 lines to answer" + "Add 1 line"; sheet "2 lines to add · 1 ready · 1 need an answer"; Home chart and To do "2" (the count written when the statement was read, `bkshTodo`, is not written again after an answer).
- "The server's count is the gate's": the api keeps no count of its own; the page sends `unmatched_lines` = engine `counts.needs_you` (cap-bank-store.js:155-167), which is lines NOT IN THE BOOKS (2 here), not lines without an answer.
- FIN-155: TRUE. All lines page: "Add to your books" disabled + a sentence; the way in is a row caret.
- FW24-R16: FALSE (walk artifact). The walk set the FIRST file input, `#bk_file` = "Just read a file" (kept nothing). Through "Add a statement > Keep it" (`#bka_file`) December shows its chip and the head reads "Dec kept". R08 is the same.
- FW24-R18: TRUE. bank-lock.js closedBy cuts the UTC day and writes "closed by"; Month lock reads the shop day through CBLockWords.
- calshow points 3, 4: already built by #1495 (bgbBarStays, bgbStayWords, the "no picked line will be added" return).

(b) Conflicts: none with DECISIONS. Nothing posts; the gate, `unmatched_lines` and every api are untouched.

(c) Changes (display and words only)
1. One set of words: the band/summary sentence adds the ready lines: "1 of 5 lines to answer. 1 line ready to add." so the 2 that Home and the sign-off count are both said.
2. FIN-155: on the lines page, when no line is ready and lines need an answer (seat may post, nothing holds Add), the ONE primary is "Answer the N lines" (bankTraverseAnswer + bankSummaryNextWords, reused). A refused seat keeps the greyed button.
3. FW24-R18: the lock's day is the shop's day; the sentence says "Locked by X · day" (CBLockWords.eventWords), the press says "Open {month} again".
4. FW24-R07: "1 no longer hold (the books changed)" -> "1 signed month no longer agrees: sign it again" (the count also covers a month signed with a difference, so no cause is claimed). The "unbroken run" half stays open.

PARKED (after Sunday): the Home count following answers before Add (answers are not saved, so another device would read a stale 1; needs a server rule) · one number for gate and pages (changes what the gate is sent) · "none in an unbroken run" (api NO_RUN_WORDS, two repos) · ACC-506 (codes show only with ?ids=1; a new screen code needs the docs register and shared screen-id.js) · ACC-509b layout beyond what (2) frees (cb-ux-locale).

(d) Risks: (2) a press that navigates, posts nothing. (3) words only, the lock state stays the server's. Stored tests pin the old words and move with them.

(e) VERDICT: BUILD WITH CHANGES (the four above).

cb-critic, 25 Dec: CHANGE, two word points (R07 cause claim; banklock-live assert), both applied; the lock sentence says "locked" once. FIN-26/143/154 are PARTLY met: the Home count stays stale after an answer until the lines are added or read again. ACC-506 is deferred (lane plan had it before the freeze).
