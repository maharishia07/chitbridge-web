/* app/bank-near-rule.js — a line over a rule's "up to": which rule would have taken it, so the line is filled in and waits for a person's yes. It never posts.
 * ID        BKS029
 * OWNS      CBBankNear: all(line, rules, account) · of(line, rules, account) · learned(line, rules, account) · words(limitMinor)
 * CALLED BY bank-preview-line.js (the rules a line is read by) · bank-one.js and bank-one-press.js (the line's words and its Yes) · cap-bank-rules-list.js (which rule speaks) · cap-bank-rules-try.js (Try)
 * FLOW      line + the engine's rules ──▶ CBBankReconMatch.overLimit (fits in all but its upper amount) and .explain (which set, its figure) ──▶ one answer agreed, or none
 * ⭐ NOTHING IS WORKED OUT HERE: whether a rule fits but for its upper amount is the engine's answer. A rule with a "between" set is left out whole.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (fills a line's ledger and tax; the person posts it)
 */
'use strict';
(function (root) {
  const match = () => root.CBBankReconMatch;
  const setsOf = (when) => [when].concat(when.any_of || []);
  /** a rule with a "between" set, or with no "up to" at all, is never near: only "up to" fills a line in above it */
  const upToOnly = (when) => setsOf(when).some((set) => set.amount_to != null) && !setsOf(when).some((set) => set.amount_to != null && set.amount_from != null);
  /** the rule as handed to the engine's suggest: the same conditions with the upper amounts off (the engine has already said it fits but for them) */
  function opened(rule) {
    const lift = (set) => Object.assign({}, set, { amount_to: undefined });
    return Object.assign({}, rule, { when: Object.assign(lift(rule.when), rule.when.any_of ? { any_of: rule.when.any_of.map(lift) } : {}) });
  }
  /** the highest "up to" among the sets whose other conditions all hold: the engine's explain() says which hold */
  function limitOf(when, line, account) {
    const said = match().explain(when, line, account);
    return Math.max.apply(null, setsOf(when).filter((set, at) => set.amount_to != null && said[at].conditions.every((one) => one.holds || one.what === 'amount')).map((set) => set.amount_to));
  }
  /** the written rules of this book that take the line in all but their "up to" (the matcher's overLimit, asked one rule at a time), newest first: { rule, opened, limit_minor } */
  function all(line, rules, account) {
    const side = +line.debit_minor ? 'out' : 'in';
    return (rules || []).filter((rule) => rule && rule.when && !rule.general && upToOnly(rule.when) && match().overLimit(line, [rule], side, account, rule.event || {}))
      .map((rule) => ({ rule, opened: opened(rule), limit_minor: limitOf(rule.when, line, account) }))
      .sort((first, second) => String((second.rule.source || {}).at || '').localeCompare(String((first.rule.source || {}).at || '')));
  }
  /** where a rule posts, as one string: two rules agree when these are the same */
  function answer(rule) {
    const event = rule.event || {};
    return JSON.stringify([rule.party || null].concat(Object.keys(event).sort().map((name) => [name, event[name]])));
  }
  /** the words under such a line */
  const words = (limitMinor) => root.txf('above {amount}, press Yes', { amount: root.bkMoney(limitMinor, root.bkCur()) });
  /** the one near rule of a line → { rule, opened, limit_minor, words } | null: none while a written rule of the client takes the line, or when two near rules post differently */
  function of(line, rules, account) {
    const won = match().ruled(line, rules, +line.debit_minor ? 'out' : 'in', account);
    if (won && !won.general && !won.over) return null;
    const near = all(line, rules, account);
    if (!near.length || near.some((one) => answer(one.rule) !== answer(near[0].rule))) return null;
    const limit = Math.max.apply(null, near.map((one) => one.limit_minor));
    return { rule: near[0].rule, opened: near[0].opened, limit_minor: limit, words: words(limit) };
  }
  /** the rules a line is read by: the near rule stands with its "up to" lifted and says why it waits (the engine holds such a line for its own press) */
  function learned(line, rules, account) {
    const near = of(line, rules, account);
    if (!near) return rules;
    return [Object.assign({}, near.opened, { clash: near.words })].concat((rules || []).filter((rule) => rule !== near.rule));
  }
  const EXPORTS = { all, of, learned, words };
  root.CBBankNear = EXPORTS;
  if (typeof module !== 'undefined' && module.exports) module.exports = EXPORTS;
})(typeof window !== 'undefined' ? window : globalThis);
