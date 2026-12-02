/* tools/readability/touch.cjs — the TOUCH RULE: a change that touches a file leaves it better or at 0 readability failures (MNT-30, Athi 25 Oct).
 *
 * OWNS      the verdict per touched file (zero · better · same · worse), the mode (warn or fail) and the one-line summary the §6 checklist prints.
 *           It measures nothing: the score before (base) and after (head) come from ratchet.score, the one number per file.
 * CALLED BY tools/readability/guard.cjs (judgeFile adds the finding, judgeChange the summary, markdown the line), e2e/readability-guard.cjs (the fixtures).
 * FLOW      score before · score after · mode ──▶ verdict ──▶ finding (better or 0 passes; same or a new file not at 0 fails) ──▶ summary line
 * CARD      qa/readability-guard
 *
 * THE RATCHET (Athi, 2 Dec 2026, replaces the 0-only switch): a touched EXISTING file passes at 0 or strictly lower than its base (better); same or worse fails;
 * a NEW file must be at 0. The date FAIL_FROM (already past) decides only whether a miss is red; an old --today in a fixture reads warn. api tools/touched-routes.cjs reads the date from here too.
 */
'use strict';

/** from this day a touched file that is not at 0 fails the guard (no flag needed) */
const FAIL_FROM = '2026-12-01';

/** warn or fail: an explicit option wins, else the date decides (the ratchet below is what is judged either way; the date only says whether a miss is red) */
function modeFor(today, option) {
  if (option === 'warn' || option === 'fail') return option;
  return today >= FAIL_FROM ? 'fail' : 'warn';
}

/** zero (the rule is met) · better (lower than the base, not 0) · same · worse (the ratchet rule already fails it); a new file has no base: it must be 0 */
function verdictOf(before, after) {
  if (after.score === 0) return 'zero';
  if (!before) return 'same';
  if (after.score < before.score) return 'better';
  return after.score === before.score ? 'same' : 'worse';
}

/** the finding of one touched file; null when it is at 0, got better, or the ratchet rule already speaks (worse) */
function ruleTouch(file, before, after, mode) {
  const verdict = verdictOf(before, after);
  if (verdict === 'zero' || verdict === 'better' || verdict === 'worse') return null;
  const history = before ? 'was ' + before.score + ', now ' + after.score : 'new file, now ' + after.score;
  const shortfall = before ? 'not better' : 'a new file must be at 0';
  return { level: mode === 'fail' ? 'fail' : 'warn', rule: 'touch', text: `${file}: touch rule — ${shortfall} (${history}); a touched file ends better or at 0 readability failures${mode === 'warn' ? ' (warn mode until ' + FAIL_FROM + ')' : ''}`, verdict };
}

/** the verdict count over the judged files: [{ touchVerdict }] */
function summary(files, mode) {
  const count = (verdict) => files.filter((file) => file.touchVerdict === verdict).length;
  return { mode, files: files.length, zero: count('zero'), better: count('better'), same: count('same'), worse: count('worse') };
}

/** the §6 checklist line (a report: always ticked, the guard line below it carries pass or fail) */
function line(sum) {
  const bad = sum.same + sum.worse;
  return `- [x] Touch rule (ratchet): touched files better or at 0 ${sum.zero + sum.better}/${sum.files} · at 0 ${sum.zero} · better ${sum.better} · not better ${bad}${bad ? ' — each file a PR touches must get better or reach 0' : ''}`;
}

module.exports = { FAIL_FROM, modeFor, verdictOf, ruleTouch, summary, line };
