# Critique · calshow2-1224 (cb-finance, 24 Dec 2026) · the run's progress, and what a run leaves

Asked (Athi, 24 Dec): "when the post is happening in the background, are we not showcasing the progress?" and "whatever is left after a bulk run must stay visible on screen."

(a) What was asked, checked against the code before building
- "25 lines to a request": measured on sit-in (one Accept, api at develop with the faster batch door): 152 lines took 4.4 s at 100 to a call, 4.2 s at 50, 6.8 s at 25 (57% more); 300 lines 13.7 s, 10.3 s, 12.3 s (one run each, box load 1.2 to 4.2). The brief's own rule (over 30% extra: use 50) gives 50.
- "Squares turn to an in-the-books style": the calendar is drawn by the shared drawing library (CBDraw.calendar) and has no such cell state. Not changed here (design's file). Instead the board keeps a run's lines until each is added, so the open group's calendar and list EMPTY as the work is done (153, then 103, then 53). The fill-in style is queued for cb-ux-locale.
- "A link to the Day book": a plain anchor (`href="#daybook"`), the form the To-do page already uses; the ui census counts buttons, inputs and click chips as controls, not anchors, so no new ui code.
- "Leftovers stay visible with reasons": mostly there already (the board's "Left for you" block and the words beside each line, bulkLeft). Three gaps found: a line the BOOKS refused was counted as failed but had no reason on the board; a run that broke said nothing per line; the next run forgot the earlier run's reasons.

(b) Conflicts: none with DECISIONS. One runner (bghRunYes), one post (bkshPostLine); core.js and the batch door's ceiling of 100 untouched.

(c) Figures: nothing new is computed. One helper, bulkSums (the lines' own amounts and the engine's own tax through CBMoney.sumMinor), now serves the checked picture, the strip's "so far" and the summary; the entry numbers are the batch answer's own.

(d) Risks: the board is drawn again after each call (3 to 6 times a run); skipped while the owner is inside a box of the page so an open list is not closed. On a 300-line group the longest page task measured was 0.66 s at 50 to a call (0.90 s at 100 before this change).

(e) VERDICT: BUILD WITH CHANGES (50 not 25; the calendar empties, it does not fill; anchor, no new control).
