# Critique: group calendar (CALENDAR-1224)
Reviewer: cb-critic on the spec, 24 Dec 2026. Verdict: CHANGE, nine points, all taken before the PR.
Spec: docs repo `docs/26-reporting-mis-and-bi/SPEC-group-calendar.md`.
| point | answer |
|---|---|
| a painted string has no mount step | one document listener; focus returns to the day after a repaint |
| week start and closed days | from CBLocale (ISO 1..7); closed only where the shop set working days |
| holidays | the pack's dated list, only days every jurisdiction holds |
| late script order | the board waits on CBLate and repaints |
| month totals picture | static columns (`CBDraw.bars`); `series` columns are buttons inside an image and fail axe |
| short figure, phone limit, phone layout | spec section 4; one month a row under 520 px |
| pressed day after the group changes | cleared with the group |
Standard: WAI-ARIA 1.2 grid pattern, WCAG 2.2 AA.
