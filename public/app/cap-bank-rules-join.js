/* app/cap-bank-rules-join.js — a new name for the same ledger and tax: "Add this name to that rule?" instead of a second line in the list (the owner, 31 Dec 2026)
 * ID        BKS029
 * OWNS      bkwJoinWhen(kept, added) (the two sets of conditions as one) · bkwJoinFind(draft) (the rule it could join) · bkwJoinAsks() (the question at Save) · bkwJoinAdd(id) / bkwJoinKeep()
 * CALLED BY cap-bank-written-rules.js (bkwStopped)
 * ⭐ AN OFFER, NEVER BY ITSELF, and nothing is kept until Save is pressed again. ⭐ AMOUNTS NEVER CHANGE SILENTLY: other figures make a box of their own.
 * ⭐ NEVER JOINED when the two differ in ledger, tax, bank account, day, or suggest against post.
 * FLOW      the rule being written ──▶ a kept rule with the same answer is found ──▶ asked ──▶ added as a chip or a box, or kept as its own
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which lines a rule takes)
 */
'use strict';
const BKW_JOIN = { declined: false };
/** the names of a rule: every word its lines must have, box by box */
const bkwNames = (when) => [].concat.apply([], [when].concat(when.any_of || []).map((set) => [].concat.apply([], (set.text || []).filter((test) => test.op !== 'not').map((test) => test.values || [test.value]))));
/** a set asks one thing of the words, "has", on the description: the only kind a name is added to */
const bkwOneName = (set) => (set.text || []).length === 1 && set.text[0].field === 'description' && set.text[0].op === 'has';
const bkwSameAsk = (a, b) => ['amount_from', 'amount_to', 'month_total_to_minor', 'post_to_minor'].every((key) => a[key] === b[key]);
/** true when the added rule is one plain name that can stand beside the kept conditions */
const bkwJoinable = (kept, added) => kept.match !== 'any' && added.match !== 'any' && !(added.any_of || []).length && !!bkwOneName(added);
/** the kept conditions with the added rule's name in them: into the box that asks the same figures, else as a box of its own; null when they cannot be joined */
function bkwJoinWhen(kept, added) {
  if (!bkwJoinable(kept, added)) return null;
  const sets = [kept].concat(kept.any_of || []).map((set) => Object.assign({}, set, { any_of: undefined }));
  const names = bkwNames(added), box = sets.findIndex((set) => bkwOneName(set) && bkwSameAsk(set, added));
  if (box >= 0) {
    const test = sets[box].text[0], words = (test.values || [test.value]).concat(names);
    sets[box] = Object.assign({}, sets[box], { text: [{ field: 'description', op: 'has', values: Array.from(new Set(words)) }] });
  } else if (sets.length < 6) sets.push({ match: 'all', text: added.text, amount_from: added.amount_from, amount_to: added.amount_to, month_total_to_minor: added.month_total_to_minor });
  else return null;
  const further = sets.slice(1);
  return Object.assign({}, sets[0], further.length ? { any_of: further } : {});
}
/** the rule this one could be added to: same ledger and tax (the engine's "same answer"), same account, days and way; with several, the one with the most names */
function bkwJoinFind(draft, among, strict) {
  const posting = bkwField('bkw_auto') === 'post', limit = posting ? bkwTyped(bkwField('bkw_limit')) : 0;
  /* sum-ok: the same posting limit or not: two stored figures matched, none is judged or added */
  const fits = (rule) => !!rule.posts === posting && (!posting || rule.posts.limit_minor === limit) && ['account', 'day_from', 'day_to'].every((key) => rule.when[key] === draft.when[key]) && bkwJoinFits(rule, draft, strict) &&
    bkwThereAmong(Object.assign({}, draft, { when: rule.when }), [rule]).some((found) => found.kind === 'same');
  return (among || BANK_RULES.conditions || []).filter((rule) => !rule.general && rule.on !== false && rule.side === draft.side && fits(rule))
    .sort((a, b) => bkwNames(b.when).length - bkwNames(a.when).length)[0] || null; /* sum-ok: an order by how many names */
}
/** can the name stand in that rule? strict: only beside names held to the very same figures, and never where a total is counted for the rule as a whole */
function bkwJoinFits(rule, draft, strict) {
  const merged = bkwJoinWhen(rule.when, draft.when);
  if (!merged || !strict) return !!merged;
  return !(rule.when.any_of || []).concat(rule.when).some((set) => set.month_total_to_minor != null) && (merged.any_of || []).length === (rule.when.any_of || []).length;
}
/** at Save, for a new rule in the rules page's popup → true when the question is asked and nothing is saved yet */
function bkwJoinAsks() {
  const box = document.getElementById('bkw_there'), draft = WRITTEN.id || BKW_JOIN.declined ? null : bkwThereDraft();
  if (!box || !draft || draft.untaxed || !document.querySelector('[data-testid="bkp-pop"]') || !window.CBBankRuleCompare) return false;
  const rule = bkwJoinFind(draft);
  if (!rule) return false;
  box.innerHTML = '<div class="bkw-there" role="alert" data-testid="bkw-join"><b>' + esc(tx('Add this name to that rule?')) + '</b><p class="pe-note">' + esc(bkwWhenWords(rule.when)) + ' → ' + esc(bkwAnswerWords(rule)) + '</p><div class="bkw-row">' +
    bkrBtn('bkw-join-add', tx('Add it to that rule'), (b) => bkwJoinAdd(b.dataset.id), { verb: 'ADD', tone: 'primary', data: { id: rule.id } }) +
    bkrBtn('bkw-join-keep', tx('Keep it as its own rule'), () => bkwJoinKeep()) + '</div></div>';
  bkwThereSeen(box);
  box.querySelector('button').focus();
  return true;
}
/** that rule in the form, with the new name in it; not saved until Save is pressed */
function bkwJoinAdd(id) {
  const rule = bkwKept(id), merged = bkwJoinWhen(rule.when, bkwThereDraft().when);
  RULES_UI.was = null; /* the typed words go with it: nothing is left behind to ask about */
  bkpForm(rule.side, rule);
  WRITTEN.conds = bkwCondsOf(merged);
  bkwDrawRows();
}
function bkwJoinKeep() {
  BKW_JOIN.declined = true;
  return bkwSave();
}
