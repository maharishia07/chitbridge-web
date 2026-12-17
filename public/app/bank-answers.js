/* app/bank-answers.js — what the BOOKS already hold, turned into the Bank line's pre-selected answer (bank flow row 41a, 16 Dec 2026)
 * OWNS      bkaRulesOf (pure: the books' answer rows -> suggestion rules) · bkaLoad (one GET /api/books/bank/answers per account, kept on the page) · bkaRules (the rules of the open statement's account)
 * CALLED BY cap-bank-sheet.js (bkshController: learned = the device's rules + these; bkshPrime/open: bkaLoad before the controller is made); tests e2e/bank-answers-row41.test.cjs
 * FLOW      the api returns, per narration and ledger, how many entries the books hold (the statement never leaves the device) -> the words are cut with the engine's ONE phrase function (CBBankRecon.phrase) -> the words seen 2+ times with ONE ledger on 80%+ of them become a rule the engine tries like a learned one -> a words seen once is only a hint (never pre-selected)
 * RULES     (17 Dec) the api now reads ALL entries of the account, each row with its `source` ('bank_line' | 'history'); the engine marks a from_books rule low and basis words, so it waits for the owner's tick = a LIKELY guess, never in the one-Yes Sure group; the reason says how much of it is moved-in history;
 *           expense/income ledgers only (the api already drops receipts, transfers, reversed entries, groups); no tax kind is carried (the owner is still asked it); a rule only PROPOSES, nothing posts itself
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS016
 * OWNER     cb-finance
 * RISK      money (a suggestion; posting still needs the owner's Yes)
 */
'use strict';
const BKA_MIN_N = 2, BKA_MIN_SHARE = 0.8;
if (typeof EP !== 'undefined') Object.assign(EP, { booksBankAnswers: { m: 'GET', p: '/api/books/bank/answers' } });
/** the event a rule carries for one books answer: money out is a cost on that ledger, money in is income on it (no tax kind: the owner is asked it) */
function bkaEventOf(side, code) {
  return side === 'out' ? { type: 'expense', class: code, paid_from: 'bank' } : { type: 'other_income', class: code, into: 'bank' };
}
/** the answer rows grouped by the words of the narration and the side: { phrase, side, total, ledgers: { code: { n, name, last } } } */
function bkaGroupsOf(rows, phraseOf) {
  const groups = {};
  (rows || []).forEach((row) => {
    const words = phraseOf(row.narration), key = words + '|' + row.side;
    if (!words) return;
    const group = groups[key] || (groups[key] = { phrase: words, side: row.side, total: 0, ledgers: {} }), seen = group.ledgers[row.account_code] || (group.ledgers[row.account_code] = { n: 0, hist: 0, name: row.account_name, last: '' });
    group.total += Number(row.n); seen.n += Number(row.n); /* sum-ok: a count of entries, not money */
    if (row.source === 'history') seen.hist += Number(row.n); /* sum-ok: a count of entries, not money; the moved-in history part */
    if (String(row.last_date) > seen.last) seen.last = String(row.last_date);
  });
  return Object.keys(groups).map((key) => groups[key]);
}
/** the ledger that holds 80%+ of a group's entries: { code, name, n, last } or null */
function bkaLeaderOf(group) {
  const best = Object.keys(group.ledgers).sort((a, b) => group.ledgers[b].n - group.ledgers[a].n)[0]; /* sum-ok: a count of entries, not money */
  return best && group.ledgers[best].n / group.total >= BKA_MIN_SHARE ? Object.assign({ code: best }, group.ledgers[best]) : null; /* sum-ok: a share of entry counts, not money */
}
/** the answer rows -> suggestion rules (the shape bank-recon learn() makes): only words seen 2+ times with one clear ledger; a words seen once is left out (a hint, never a pre-selection) */
function bkaRulesOf(rows, phraseOf) {
  const rules = [];
  bkaGroupsOf(rows, phraseOf).forEach((group) => {
    const leader = group.total >= BKA_MIN_N ? bkaLeaderOf(group) : null;
    if (!leader) return;
    rules.push({ id: group.side + ':books:' + group.phrase.replace(/\s+/g, '_'), has: group.phrase, phrase: group.phrase, side: group.side, party: null, party_name: null, label: leader.name, event: bkaEventOf(group.side, leader.code),
      source: { date: leader.last || null, narration: 'your books: ' + leader.n + ' of ' + group.total + ' entries with these words are in ' + leader.name + (leader.hist ? ' (' + leader.hist + ' from your moved-in history)' : ''), at: null, by: null }, from_books: true });
  });
  return rules;
}
const BANK_ANSWERS = { rows: {}, said: '' };
/** the books' answers of the open statement's account, read once per account on this page; a failed read leaves none (the page works as before) */
async function bkaLoad() {
  const code = String(bkshStatementAccount().code || '');
  if (!code || BANK_ANSWERS.rows[code] !== undefined) return BANK_ANSWERS.said;
  BANK_ANSWERS.rows[code] = [];
  try {
    const reply = await api('booksBankAnswers', { query: { account: code } });
    BANK_ANSWERS.rows[code] = (reply && reply.answers) || [];
    BANK_ANSWERS.said = '';
  } catch (failure) {
    BANK_ANSWERS.said = cbRefusalSaid(failure, tx('Past answers could not be read; guesses from them are off.')); /* the sheet's first words say it, with the api's code */
    bkQuiet('bank-answers', failure);
    BANK_ANSWERS.rows[code] = []; /* the page works from the device's own rules */
  }
  return BANK_ANSWERS.said; /* '' when read, else the quiet line the sheet shows */
}
/** the rules the books' answers give the open statement's account */
function bkaRules() {
  const rows = BANK_ANSWERS.rows[String(bkshStatementAccount().code || '')] || [];
  return rows.length && typeof CBBankRecon !== 'undefined' && CBBankRecon.phrase ? bkaRulesOf(rows, CBBankRecon.phrase) : [];
}
if (typeof module !== 'undefined') module.exports = { bkaLoad, BANK_ANSWERS, bkaRulesOf, bkaGroupsOf, bkaLeaderOf, bkaEventOf, BKA_MIN_N, BKA_MIN_SHARE };
