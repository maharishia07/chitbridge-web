/**
 * raida-words.js — the register's words: the six KINDS of entry and the six ENDINGS, ONE list for every screen that reads them.
 *
 * OWNS      RAIDA_KINDS (risk · assumption · issue · dependency · action · decision: icon, label, hint) and RAIDA_ENDINGS (resolved · action · carried_forward · accepted · constraint · waived: label, hint)
 * CALLED BY app/cap-register.js (the register screen) · app/cap-worklist-raida.js (the register section of a Work list line); app.html loads this in its head, before any capability
 * FLOW      app.html head ──▶ this file ──▶ the two global lists ──▶ the screens print labels and hints from them; nothing here reads the server or decides anything
 * ID        RAL002
 * CARD      03-operations-and-procurement/register
 * OWNER     cb-operations
 * RISK      plain
 *
 * Moved out of the inline script of app.html (22 Dec 2026, cov-06-1222), code and comments verbatim, so a test can load the real words instead of stubbing them.
 */
'use strict';
/**
 * ⭐⭐ THE SIX REGISTER KINDS (b182) — in the SHELL, not in a capability, because two screens read them and one
 * of them is lazily loaded. The report first read this list from cap-worklist.js, so opening Insight → Register
 * without having visited the worklist printed a bullet and the raw key: correct data, unreadable labels, and a
 * defect that only appears in the order a person happens to click.
 *
 * ⚠️ THE KEYS MATCH MTYPES ABOVE ON PURPOSE — same words, same .mtype CSS classes, so a risk looks like a risk
 * whether it was tagged on a message or recorded in the register. What differs is what they ARE: MTYPES tags a
 * thing somebody SAID; these name a thing that is TRUE until closed.
 */
const RAIDA_KINDS = {
  risk: { icon: '⚠️', label: 'Risk', hint: 'might happen' },
  assumption: { icon: '📌', label: 'Assumption', hint: 'taken as true, unproven' },
  issue: { icon: '🔴', label: 'Issue', hint: 'has happened' },
  dependency: { icon: '🔗', label: 'Dependency', hint: 'we need something' },
  action: { icon: '➡️', label: 'Action', hint: 'someone must do it' },
  decision: { icon: '✅', label: 'Decision', hint: 'settled, recorded' }
};
/**
 * ⭐⭐ THE SIX ENDINGS (b185). Only some of them are ACTIONS, and the two silent ones are why this list exists.
 * `accepted` and `constraint` produce nothing that will ever nag anybody again — an accepted residual risk and
 * an operating limitation are invisible by construction — so the register is the only thing that will raise them
 * later. Folding them into "closed" would report a campaign as clean when it shipped carrying four things
 * nobody fixed.
 *
 * ⚠️ IN THE SHELL, beside RAIDA_KINDS, for the reason that list moved here: two screens read them and one is
 * lazily loaded, so a copy in a capability prints raw keys depending on the order somebody clicks.
 */
const RAIDA_ENDINGS = {
  resolved: { label: 'Resolved', hint: 'fixed, and the fix was verified' },
  action: { label: 'Action', hint: 'work still to do, with an owner and a date' },
  carried_forward: { label: 'Carried', hint: 'it belongs to the next stage — name where it went' },
  accepted: { label: 'Accepted', hint: 'residual risk, carried knowingly — needs a signature' },
  constraint: { label: 'Constraint', hint: 'no fix; the operating limits narrow instead' },
  waived: { label: 'Waived', hint: 'formally waived against a stated requirement' }
};
