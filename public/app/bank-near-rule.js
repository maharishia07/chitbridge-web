/* app/bank-near-rule.js — a line over a rule's "up to": which rule would have taken it, so the line is filled in and waits for a person's yes. It never posts.
 * ID        BKS029
 * OWNS      CBBankNear: all(line, rules, account) · of(line, rules, account) · learned(line, rules, account) · words(limitMinor)
 * CALLED BY bank-preview-line.js (the rules a line is read by) · bank-one.js (the line's words and its Yes) · cap-bank-rules-list.js (which rule speaks) · cap-bank-rules-try.js (Try)
 * FLOW      line + the engine's rules ──▶ each written rule's "up to" lifted ──▶ CBBankReconMatch.blockOf (does it fit now) ──▶ one answer agreed, or none
 * ⭐ NOTHING IS WORKED OUT HERE: whether a rule fits is the engine's answer; this asks it once more with the upper amount taken off. "From" and "between" are not lifted.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (fills a line's ledger and tax; the person posts it)
 */
'use strict';
(function (root) {
  const match = () => root.CBBankReconMatch;
  const setsOf = (when) => [when].concat(when.any_of || []);
  const upToOnly = (set) => set.amount_to != null && set.amount_from == null;
  const lifted = (set) => (upToOnly(set) ? Object.assign({}, set, { amount_to: undefined }) : set);
  /** the rule's conditions with every "up to" taken off; null when it has none */
  function open(when) {
    if (!when || !setsOf(when).some(upToOnly)) return null;
    return Object.assign({}, lifted(when), when.any_of ? { any_of: when.any_of.map(lifted) } : {});
  }
  /** the written rules of this book that take the line in all but their "up to", newest first: { rule, opened, limit_minor } */
  function all(line, rules, account) {
    const side = +line.debit_minor ? 'out' : 'in';
    return (rules || []).filter((rule) => rule && rule.when && !rule.general && rule.side === side && !match().blockOf(rule.when, line, account)).map((rule) => {
      const when = open(rule.when);
      if (!when || !match().blockOf(when, line, account)) return null;
      const limits = match().explain(when, line, account).map((set, at) => (set.fits ? setsOf(rule.when)[at].amount_to : null)).filter((limit) => limit != null);
      return { rule, opened: Object.assign({}, rule, { when }), limit_minor: Math.max.apply(null, limits) };
    }).filter(Boolean).sort((first, second) => String((second.rule.source || {}).at || '').localeCompare(String((first.rule.source || {}).at || '')));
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
