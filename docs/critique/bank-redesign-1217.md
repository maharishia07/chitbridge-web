# Critique · bank-redesign-1217 (steps 1-2: frame + skeleton, remove the Statements box) · 17 Dec 2026 · cb-finance

Brief: DESIGN-REVIEW.md §6 steps 1-8, 10 (docs master docs/walks/bank-design-1217/); this PR = steps 1-2. Paint and order only, no money logic.

(a) Assumptions checked against the code
- The Statements box is the page: `#bk_stmts` is a `pe-card` with a bar (name, summary, Hide) and `.bkh-body{overflow:auto}` under `max-height:calc(100dvh - 200px)` — TRUE (accounts-page.css:282-283, cap-bank-statements.js `bkstBarInner`/`bkstHomeHtml`).
- Cards draw only when the read ends (`ready`); the first paint is the one-line "Reading what is kept" bar — TRUE (`bankStmtMount`: line 46; `bkstHomeHtml` guard on `ready`).
- The chart slots (`.bkc`) are empty divs filled by an async mount: they have no reserved height — TRUE (cap-bank-chart.js `bkcSlotsHtml`).
- The page title is the Accounts shell's `#title` (accounts.html:48); there is NO slot for a page action in it — TRUE, so one additive empty slot is needed there (shared shell, see risk).
- No skeleton/CLS helper exists — TRUE (seams.cjs layout/skeleton: only `.bk-skel` in accounts-page.css:87, a generic shimmer; reused for the look).

(b) Conflicts: none with DECISIONS. Keeps the seat rule (server's may/why: the greyed button carries the sentence), one Add door (the same `bankStmtToggle`, same testid `bank-stmts-toggle`), tokens only.

(c) Simpler way: do the title-row button as an absolutely-placed slot inside the existing `.titlebar` (no flex change, so no other page moves).

(d) Risks: `accounts.html` / `accounts-page.css` are the shared Accounts shell (additive empty slot, cleared in `chrome()`); e2e specs pin `bank-stmts-sum`, `bank-stmts-toggle` (both kept); the focus-pop square floated over the box corner (now over the page corner: checked by bank-home.cjs focusClash).

(e) VERDICT: BUILD WITH CHANGES: slot in the shell titlebar; keep both testids; skeleton heights taken from the measured loaded heights, with a layout-shift probe as the check.
