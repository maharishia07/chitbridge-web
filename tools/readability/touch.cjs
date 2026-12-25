/* tools/readability/touch.cjs — the TOUCH RULE: a change that touches a file leaves it better or at 0 readability failures (MNT-30, the owner 25 Oct).
 *
 * OWNS      the verdict per touched file (zero · better · same · worse), the mode (warn or fail) and the one-line summary the §6 checklist prints.
 *           It measures nothing: the score before (base) and after (head) come from ratchet.score, the one number per file.
 * CALLED BY tools/readability/guard.cjs (judgeFile adds the finding, judgeChange the summary, markdown the line), e2e/readability-guard.cjs (the fixtures).
 * FLOW      score before · score after · mode ──▶ verdict ──▶ finding (better or 0 passes; same or a new file not at 0 fails) ──▶ summary line
 * CARD      qa/readability-guard
 *
 * THE RATCHET (the owner, 2 Dec 2026, replaces the 0-only switch): a touched EXISTING file passes at 0 or strictly lower than its base (better); same or worse fails;
 * a NEW file must be at 0.
 * THE FINDING WAIVER (ATHI-DECISIONS 13, 18 Dec 2026): a PR whose BODY names the finding it fixes (walk row FW-/W-/AW-<n>, "FINDINGS row <n>", SEC-<n>, "cb-security finding", or accounting row ACC-<n>: Athi, 25 Dec 2026, 10:53) may touch an EXISTING
 * file that stays the same (not higher: the ratchet check still fails a rise). Any other touch still needs better or 0. The body is read by ONE regex match (findingNamed), never run, never a label or branch name. The date FAIL_FROM (already past) decides only whether a miss is red; an old --today in a fixture reads warn. api tools/touched-routes.cjs reads the date from here too.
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
function ruleTouch(file, before, after, mode, waived) {
  const verdict = verdictOf(before, after);
  if (verdict === 'zero' || verdict === 'better' || verdict === 'worse') return null;
  if (waived && before) return null; // decision 13: a named finding keeps an existing file at its score; a rise is failed by the ratchet
  const history = before ? 'was ' + before.score + ', now ' + after.score : 'new file, now ' + after.score;
  const shortfall = before ? 'not better' : 'a new file must be at 0';
  return { level: mode === 'fail' ? 'fail' : 'warn', rule: 'touch', text: `${file}: touch rule — ${shortfall} (${history}); a touched file ends better or at 0 readability failures${mode === 'warn' ? ' (warn mode until ' + FAIL_FROM + ')' : ''}`, verdict };
}

/** the finding ids a PR body names; ONE regex match, no eval, no parse: the body is user-written text (cb-security) */
const FINDING_RE = /(?:\b(?:FW|AW|W|SEC|ACC)-\d{1,5}\b|\bW-RH\d{1,3}-P\d-\w{1,12}\b|\bFW\d{1,3}-[A-Z]?\d{1,3}\b|\bFINDINGS row \d{1,5}\b|\bcb-security finding\b)/;
function findingNamed(body) {
  return typeof body === 'string' && FINDING_RE.test(body.slice(0, 200000));
}

/** the verdict count over the judged files: [{ touchVerdict }] */
function summary(files, mode, waived) {
  const count = (verdict) => files.filter((file) => file.touchVerdict === verdict).length;
  const kept = waived ? files.filter((file) => file.touchVerdict === 'same' && file.status !== 'added').length : 0;
  return { mode, files: files.length, zero: count('zero'), better: count('better'), same: count('same') - kept, waived: kept, worse: count('worse') };
}

/** the §6 checklist line (a report: always ticked, the guard line below it carries pass or fail) */
function line(sum) {
  const bad = sum.same + sum.worse;
  const kept = sum.waived ? ` · held by a named finding ${sum.waived} (decision 13)` : '';
  return `- [x] Touch rule (ratchet): touched files better or at 0 ${sum.zero + sum.better + (sum.waived || 0)}/${sum.files} · at 0 ${sum.zero} · better ${sum.better}${kept} · not better ${bad}${bad ? ' — each file a PR touches must get better or reach 0' : ''}`;
}

module.exports = { findingNamed, FAIL_FROM, modeFor, verdictOf, ruleTouch, summary, line };
