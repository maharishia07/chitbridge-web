/* app/bank-groups.js — the statement read BY GROUP: lines that carry the same bank words are one group, so a person answers a payee once, not forty times (the auditor's complaint, 23 Dec 2026)
 * OWNS      bgpGroup (items -> groups, biggest first, a one-line payee goes into "Not grouped yet") · bgpGuessOf (the controller's own proposal when it is the same on every line, else null = mixed) · bgpWordsOf (the one words key of a line)
 * CALLED BY bank-group-board.js (the board and its window); tests e2e/bank-groups.test.cjs
 * FLOW      controller items ──▶ bulkEligible (money out, open month) ──▶ words key (CBBankRecon.phrase, the engine's own reader) ──▶ group
 * ⭐ NOTHING IS WORKED OUT HERE: the words key is the engine's phrase, the total is CBMoney.sumMinor over the lines' own minor amounts, the guess is the controller's own proposal (item.event.class) read, never made.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (a total shown beside an Accept)
 */
'use strict';
const BGP_LONE = 'Not grouped yet';
const bgpMoney = () => (typeof CBMoney !== 'undefined' ? CBMoney : require('../engine/money.js'));
const bgpPhrase = (text) => (typeof CBBankRecon !== 'undefined' ? String(CBBankRecon.phrase(String(text || '')) || '') : String(text || '').toUpperCase());
/** the words key of one line: the engine's phrase of its narration ('' when it has none) */
const bgpWordsOf = (item) => bgpPhrase(item && item.line ? item.line.narration : '');
/** the controller's own proposal for a group: the ledger every line proposes, or null when the lines do not agree (the board says "mixed") */
function bgpGuessOf(items) {
  const ledgers = new Set(items.map((item) => (item.event && item.event.class) || ''));
  return ledgers.size === 1 && !ledgers.has('') ? [...ledgers][0] : null;
}
/** one group, its figures read from its own lines */
function bgpShape(key, items, currency) {
  const total = bgpMoney().sumMinor(items, currency, (item) => item.line.debit_minor); /* sum-ok: the lines' own minor amounts added once through the money unit */
  return { key, label: key || BGP_LONE, items, count: items.length, total_minor: total, guess: bgpGuessOf(items) };
}
/**
 * the groups of the lines given (the caller passes the lines a person may answer together): a group is two or more lines with the same words key;
 * every other line goes to ONE "Not grouped yet" group, last. Biggest total first, ties by words, so the board never reorders on a repaint.
 */
function bgpGroup(items, currency) {
  const byKey = new Map();
  items.forEach((item) => { const key = bgpWordsOf(item); byKey.set(key, (byKey.get(key) || []).concat(item)); });
  const groups = [], lone = [];
  byKey.forEach((lines, key) => { if (key && lines.length > 1) groups.push(bgpShape(key, lines, currency)); else lone.push(...lines); });
  groups.sort((one, two) => two.total_minor - one.total_minor || one.key.localeCompare(two.key)); /* sum-ok: ordering by the groups' own totals, nothing is added */
  return lone.length ? groups.concat(bgpShape('', lone, currency)) : groups;
}
if (typeof module !== 'undefined') module.exports = { bgpGroup, bgpGuessOf, bgpWordsOf, BGP_LONE };
