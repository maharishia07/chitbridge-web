/* app/cap-bank-rules-when.js — what a written rule asks of a line: the form's condition rows and the rule's `when`, each way, and in words.
 * ID        BKS029
 * OWNS      bkwWhen() / bkwWhenOf(match) (rows → when) · bkwCondsOf(when) (a kept rule → rows) · bkwWhenWords(when) · bkwWider(when) · bkwUncounted(when)
 * CALLED BY cap-bank-written-rules.js (the form) · cap-bank-rules-list.js, cap-bank-rules-page.js, cap-bank-rules-post.js (the words)
 * FLOW      rows: { what, how, v, w, set } ──▶ { match, text[], amount_from, amount_to, month_total_to_minor, day_from, day_to, account, any_of[] } (C:/dev/shots/accounting-1225/RULES-SERVER.md) and back
 * ⭐ NOTHING IS LOST ON A RE-SAVE: several words (`values`), every "or when" set (`any_of`) and the month total come back into the rows.
 * ⭐ NOTHING IS MATCHED HERE: which line fits is the engine's answer alone.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which lines a rule takes)
 */
'use strict';
/** more places than the currency has is no amount: it is never rounded into one */
const bkwMinorOf = (typed) => {
  const text = String(typed).replace(/,/g, '').trim(), places = (text.split('.')[1] || '').replace(/0+$/, '').length;
  return places > CBMoney.decimals(bkCur()) ? null : CBMoney.toMinor(text, bkCur());
};
const bkwMajorOf = (minor) => String(bkMoney(minor, bkCur())).replace(/^\D+|\D+$/g, '');
/** one amount row into the set's two ends; a figure that is no number is left as typed so the server refuses it in words */
function bkwAmountInto(when, cond) {
  const upper = { to: cond.v, between: cond.w }[cond.how];
  if (cond.how === 'exact' && cond.v) { when.amount_from = when.amount_to = bkwMinorOf(cond.v); return; }
  if (cond.how !== 'to' && cond.v) when.amount_from = bkwMinorOf(cond.v);
  if (upper) when.amount_to = bkwMinorOf(upper);
}
function bkwMonthInto(when, cond) {
  if (cond.v) when.month_total_to_minor = bkwMinorOf(cond.v);
}
function bkwDayInto(when, cond) {
  if (cond.v) when.day_from = Number(cond.v);
  if (cond.w) when.day_to = Number(cond.w);
}
/** the bank account chosen in the row, never the one that happens to be open */
function bkwAccountInto(when, cond) {
  if (cond.v) when.account = cond.v;
}
const BKW_INTO = { account: bkwAccountInto, amount: bkwAmountInto, day: bkwDayInto, month: bkwMonthInto }; /* a named function: an arrow under the key took the name of one elsewhere, and the unsaved check lost two forms by it */
/** the words typed, commas between several; a word in "double quotes" keeps its comma */
const bkwSplitWords = (text) => (String(text || '').match(/"[^"]*"|[^,]+/g) || []).map((one) => one.trim().replace(/^"(.*)"$/, '$1').trim()).filter(Boolean);
const bkwJoinWords = (words) => words.map((word) => (word.includes(',') ? '"' + word + '"' : word)).join(', ');
/** the words typed, commas between several: one is `value`, more are `values` (any of them) */
function bkwTextTest(cond) {
  const words = bkwSplitWords(cond.v);
  return words.length > 1 ? { field: cond.what, op: cond.how, values: words } : { field: cond.what, op: cond.how, value: words[0] || '' };
}
/** one set's own conditions: words, amount, month total */
function bkwSetOf(set) {
  const mine = WRITTEN.conds.filter((cond) => !bkwIsGiven(cond) && (cond.set || 0) === set);
  const out = { text: mine.filter((cond) => !BKW_INTO[cond.what] && cond.v).map(bkwTextTest) };
  mine.filter((cond) => BKW_INTO[cond.what]).forEach((cond) => BKW_INTO[cond.what](out, cond));
  const cap = mine.map((cond) => cond.post).find(Boolean); /* a figure that is no number is left to the server, which refuses it in words */
  if (cap) out.post_to_minor = bkwMinorOf(cap);
  return out;
}
/** the conditions as typed → { when } or { why } */
function bkwWhen() {
  bkwRead();
  return bkwWhenOf(bkwField('bkw_match'));
}
/** the same, from the conditions already read. "any" reads one amount, one day, one account: two such rows would be read as one range, so they are refused */
function bkwWhenOf(match) {
  const sets = bkwSets(), others = WRITTEN.conds.filter((cond) => BKW_INTO[cond.what]);
  if (match === 'any' && new Set(others.map((cond) => cond.what)).size < others.length) return { why: tx('With "any condition", use one line for the amount, the day and the bank account.'), at: 'bkw_match' };
  if (others.some((cond) => cond.what === 'account' && !cond.v)) return { why: tx('Choose the bank account this rule is for.'), at: 'bkw_value' + (WRITTEN.conds.findIndex((cond) => cond.what === 'account') + 1) };
  const when = Object.assign({ match: match || 'all' }, bkwSetOf(0));
  WRITTEN.conds.filter(bkwIsGiven).forEach((cond) => BKW_INTO[cond.what](when, cond));
  const further = Array.from({ length: sets - 1 }, (_, at) => bkwSetOf(at + 1)).filter((one) => one.text.length || Object.keys(one).length > 1);
  if (further.length) when.any_of = further;
  return { when };
}
/** which of the wider parts a rule uses */
function bkwWider(when) {
  const sets = [when || {}].concat((when || {}).any_of || []);
  return { words: sets.some((set) => (set.text || []).some((test) => test.values)), or: sets.length > 1, month: sets.some((set) => set.month_total_to_minor !== undefined) };
}
/** true when the engine on this page cannot yet say which lines such a rule fits (it knows `blockOf` once it reads the wider parts) */
const bkwUncounted = (when) => !CBBankReconMatch.blockOf && Object.values(bkwWider(when)).some(Boolean);
/** in a sentence a kind is said in one or two words; the menu says it in full */
const bkwSaidHow = (op) => ({ has: tx('has'), not: tx('has not') })[op] || bkwTextHows().filter((one) => one[0] === op)[0][1];
/** one set in words */
function bkwSetWords(when) {
  const currency = bkCur();
  const parts = (when.text || []).map((test) => (test.field === 'reference' ? tx('Reference') : tx('Description')) + ' ' + bkwSaidHow(test.op) + ' "' + (test.values ? test.values.join('" ' + (test.op === 'not' ? tx('nor') : tx('or')) + ' "') : test.value) + '"');
  if (when.amount_from != null && when.amount_to != null) parts.push(tx('Amount') + ' ' + bkMoney(when.amount_from, currency) + ' – ' + bkMoney(when.amount_to, currency));
  else if (when.amount_from != null) parts.push(tx('Amount from') + ' ' + bkMoney(when.amount_from, currency));
  else if (when.amount_to != null) parts.push(tx('Amount up to') + ' ' + bkMoney(when.amount_to, currency));
  if (when.month_total_to_minor != null) parts.push(tx('Total this month up to') + ' ' + bkMoney(when.month_total_to_minor, currency));
  return parts;
}
/** what a kept rule asks for, in words */
function bkwWhenWords(when) {
  const bracketed = bkwBracketed(when), own = bracketed ? [bkwOccasions(when)] : bkwSetWords(when);
  if (when.day_from != null && when.day_to != null) own.push(txf('Day of month {from} to {to}', { from: when.day_from, to: when.day_to }));
  else if (when.day_from != null) own.push(tx('Day of month from') + ' ' + when.day_from);
  else if (when.day_to != null) own.push(tx('Day of month up to') + ' ' + when.day_to);
  if (when.account) own.push(txf('only {account}', { account: bkwBankName(when.account) }));
  return own.join(when.match === 'any' && !bracketed ? ' ' + tx('or') + ' ' : ' · '); /* a bracketed sentence holds its own joints */
}
/** the amount condition of a kept set, as one row of the form; none when it names no amount */
function bkwAmountCond(low, high) {
  if (low != null && low === high) return [{ what: 'amount', how: 'exact', v: bkwMajorOf(low), w: '' }];
  if (low != null && high != null) return [{ what: 'amount', how: 'between', v: bkwMajorOf(low), w: bkwMajorOf(high) }];
  if (low != null) return [{ what: 'amount', how: 'from', v: bkwMajorOf(low), w: '' }];
  return high != null ? [{ what: 'amount', how: 'to', v: bkwMajorOf(high), w: '' }] : [];
}
/** one kept set, as rows of the form */
function bkwSetConds(when, set) {
  const post = when.post_to_minor != null ? bkwMajorOf(when.post_to_minor) : '';
  const rows = (when.text || []).map((test) => ({ what: test.field, how: test.op, v: bkwJoinWords(test.values || [test.value]), w: '' }));
  rows.push(...bkwAmountCond(when.amount_from, when.amount_to));
  if (when.month_total_to_minor != null) rows.push({ what: 'month', how: 'to', v: bkwMajorOf(when.month_total_to_minor), w: '' });
  return rows.map((row) => Object.assign(row, { set, post }));
}
/** a kept rule's conditions, as the rows of the form: every set, then the day and the account */
function bkwCondsOf(when) {
  const rows = [when].concat(when.any_of || []).flatMap(bkwSetConds);
  if (when.day_from != null || when.day_to != null) rows.push({ what: 'day', how: 'between', v: String(when.day_from || ''), w: String(when.day_to || '') });
  if (when.account) rows.push({ what: 'account', how: 'this', v: String(when.account), w: '' });
  return rows;
}
