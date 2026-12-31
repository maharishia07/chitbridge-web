/* app/bank-answers.js — what the BOOKS already hold, turned into the Bank line's pre-selected answer (bank flow row 41a, 16 Dec 2026)
 * OWNS      bkaRulesOf (pure: the books' answer rows -> suggestion rules) · bkaLoad (one GET /api/books/bank/answers per account, kept on the page) · bkaRules (the rules of the open statement's account)
 * CALLED BY cap-bank-sheet.js (bkshController: learned = the device's rules + these; bkshPrime/open: bkaLoad before the controller is made); tests e2e/bank-answers-row41.test.cjs
 * FLOW      the api returns, per narration and ledger, how many entries the books hold (the statement never leaves the device) -> the words are cut with the engine's ONE phrase function (CBBankRecon.phrase) -> the words seen 2+ times with ONE ledger on 80%+ of them become a rule the engine tries like a learned one -> a words seen once is only a hint (never pre-selected)
 * RULES     (17 Dec) the api now reads ALL entries of the account, each row with its `source` ('bank_line' | 'history'); the engine marks a from_books rule low and basis words, so it waits for the owner's tick = a LIKELY guess, never in the one-Yes Sure group; the reason says how much of it is moved-in history;
 *           expense/income ledgers only (the api already drops receipts, transfers, reversed entries, groups); a rule only PROPOSES, nothing posts itself
 *           (bank P1, 17 Dec) TAX KIND from the SAME answer: each api row carries `tax_rate`, the rate of the tax line of those very entries; the leader ledger's entries that share ONE rate (80%+) give the rule its `tax_kind` (the pack's own kind of that rate, the engine's list, only when exactly one kind has it) and `tax_invoice: 'held'` (a credit was claimed, so the invoice was held). A rate no kind names, or entries that disagree, carry none: the line is asked. Never a kind from the ledger's name. A kind with no tax line (gst free, input taxed) is not in the books, so it is asked.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS016
 * OWNER     cb-finance
 * RISK      money (a suggestion; posting still needs the owner's Yes)
 */
'use strict';
const BKA_MIN_N = 2, BKA_MIN_SHARE = 0.8;
if (typeof EP !== 'undefined') Object.assign(EP, { booksBankAnswers: { m: 'GET', p: '/api/books/bank/answers' } });
/** the event a rule carries for one books answer: money out is a cost on that ledger, money in is income on it; `kind` is the tax kind of the SAME past answer ('' = none was recorded, so the line is asked it) */
function bkaEventOf(side, code, kind) {
  const event = side === 'out' ? { type: 'expense', class: code, paid_from: 'bank' } : { type: 'other_income', class: code, into: 'bank' };
  if (kind) event.tax_kind = kind;
  return event;
}
/** the answer rows grouped by the words of the narration and the side: { phrase, side, total, ledgers: { code: { n, name, last } } } */
function bkaGroupsOf(rows, phraseOf) {
  const groups = {};
  (rows || []).forEach((row) => {
    const words = phraseOf(row.narration), key = words + '|' + row.side;
    if (!words) return;
    const group = groups[key] || (groups[key] = { phrase: words, side: row.side, total: 0, ledgers: {} }), seen = group.ledgers[row.account_code] || (group.ledgers[row.account_code] = { n: 0, hist: 0, name: row.account_name, last: '', rates: {} });
    group.total += Number(row.n); seen.n += Number(row.n); /* sum-ok: a count of entries, not money */
    const rate = row.tax_rate == null ? 'none' : String(Number(row.tax_rate));
    seen.rates[rate] = (seen.rates[rate] || 0) + Number(row.n); /* sum-ok: a count of entries, not money */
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
/** the rate the leader ledger's entries share (80%+ of them), as a number, or null when they carry none or disagree */
function bkaRateOf(leader) {
  const rates = leader.rates || {}, best = Object.keys(rates).filter((key) => key !== 'none').sort((a, b) => rates[b] - rates[a])[0]; /* sum-ok: counts of entries, not money */
  return best && rates[best] / leader.n >= BKA_MIN_SHARE && Number(best) > 0 ? Number(best) : null; /* sum-ok: a share of entry counts, not money */
}
/** the rule one books answer makes: the ledger, the tax kind of the SAME entries (when one kind fits) and, with a claimed credit, the held tax invoice */
function bkaRuleOf(group, leader, kindOf) {
  const rate = bkaRateOf(leader), kind = rate && kindOf ? String(kindOf(rate) || '') : '';
  const rule = { id: group.side + ':books:' + group.phrase.replace(/\s+/g, '_'), has: group.phrase, phrase: group.phrase, side: group.side, party: null, party_name: null, label: leader.name, event: bkaEventOf(group.side, leader.code, kind),
      source: { date: leader.last || null, narration: 'your books: ' + leader.n + ' of ' + group.total + ' entries with these words are in ' + leader.name + (leader.hist ? ' (' + leader.hist + ' from your moved-in history)' : '') + (kind ? ', with the same tax kind' : ''), at: null, by: null }, from_books: true };
  if (kind && group.side === 'out') rule.tax_invoice = 'held'; /* the tax was claimed on those entries, so the invoice was held */
  return rule;
}
/** the answer rows -> suggestion rules (the shape bank-recon learn() makes): only words seen 2+ times with one clear ledger; a words seen once is left out (a hint, never a pre-selection) */
function bkaRulesOf(rows, phraseOf, kindOf) {
  return bkaGroupsOf(rows, phraseOf).map((group) => ({ group, leader: group.total >= BKA_MIN_N ? bkaLeaderOf(group) : null })).filter((one) => one.leader).map((one) => bkaRuleOf(one.group, one.leader, kindOf));
}
const BANK_ANSWERS = { rows: {}, said: '' };
/** what is said when the books' answers did not come: a refusal in the server's own words, never as a read that failed */
function bkaUnreadWords(failure) {
  const refused = failure && failure.status === 403;
  return (refused && failure.message) || tx('Past answers could not be read; guesses from them are off.');
}
/** the books' answers of the open statement's account, read once per account on this page; a failed read leaves none (the page works as before) */
async function bkaLoad(account) {
  if (typeof bkbReadOnly === 'function' && bkbReadOnly()) return BANK_ANSWERS.said; /* the read-only seat (auditor) never answers a line and the api refuses it these reads: the page does not ask */
  const code = String(account || bkshStatementAccount().code || ''); /* account: a page with no statement open names the bank it asks for */
  if (!code || BANK_ANSWERS.rows[code] !== undefined) return BANK_ANSWERS.said;
  BANK_ANSWERS.rows[code] = [];
  try {
    const reply = await api('booksBankAnswers', { query: { account: code } });
    BANK_ANSWERS.rows[code] = (reply && reply.answers) || [];
    BANK_ANSWERS.said = '';
  } catch (failure) {
    BANK_ANSWERS.said = cbRefusalSaid(failure, bkaUnreadWords(failure)); /* the sheet's first words say it, with the api's code */
    bkQuiet('bank-answers', failure);
    BANK_ANSWERS.rows[code] = []; /* the page works from the device's own rules */
  }
  return BANK_ANSWERS.said; /* '' when read, else the quiet line the sheet shows */
}
/** the pack's tax kind of a rate, from the engine's ONE list (CBBankEntry.taxKinds): the id when exactly one kind has that rate, else '' (never a guess) */
function bkaKindOf(rate) {
  const pack = typeof CBRegulation !== 'undefined' && CBRegulation.resolve({ country: bkbCountry() }), entry = typeof CBBankEntry !== 'undefined' ? CBBankEntry : null;
  const list = pack && entry && typeof entry.taxKinds === 'function' ? entry.taxKinds(pack, typeof bkToday === 'function' ? bkToday() : '') : [];
  const hits = list.filter((one) => Number(one.rate) === Number(rate)); /* sum-ok: a tax rate in percent, not money */
  return hits.length === 1 ? hits[0].id : '';
}
/** is this tax kind still on the open pack's list? true when the page cannot say (then nothing is dropped); a rule whose kind left the pack is dropped and its line is asked again (FW3-01, critic) */
function bkaKindLive(kind) {
  const pack = typeof CBRegulation !== 'undefined' && CBRegulation.resolve({ country: bkbCountry() }), entry = typeof CBBankEntry !== 'undefined' ? CBBankEntry : null;
  if (!kind || !pack || !entry || typeof entry.taxKinds !== 'function') return true;
  return entry.taxKinds(pack, typeof bkToday === 'function' ? bkToday() : '').some((one) => one.id === kind);
}
/** the rules the books' answers give the open statement's account */
function bkaRules() {
  const rows = BANK_ANSWERS.rows[String(bkshStatementAccount().code || '')] || [];
  return rows.length && typeof CBBankRecon !== 'undefined' && CBBankRecon.phrase ? bkaRulesOf(rows, CBBankRecon.phrase, bkaKindOf) : [];
}
/** does a rule the owner taught (or the book keeps) already name this payee? its words are the start of the books phrase, same side: then the books' own guess stands aside, because the engine prefers the LONGER words and would otherwise beat the owner's answer (FW3-01, critic) */
function bkaCovered(own, books) {
  const mine = String(own.has || '').toUpperCase().split(/\s+/).filter(Boolean), theirs = String(books.phrase || '').toUpperCase().split(/\s+/);
  return !!mine.length && own.side === books.side && mine.every((word, at) => theirs[at] === word);
}
/** ONE remembering rule: the owner's answers first; the books' counted guess only for payees no answer covers */
function bkaRulesBeside(taught) {
  const own = taught || [];
  return own.concat(bkaRules().filter((books) => !own.some((rule) => bkaCovered(rule, books))));
}
if (typeof module !== 'undefined') module.exports = { bkaKindLive, bkaRulesBeside, bkaCovered, bkaLoad, BANK_ANSWERS, bkaRulesOf, bkaGroupsOf, bkaLeaderOf, bkaEventOf, bkaRateOf, bkaKindOf, BKA_MIN_N, BKA_MIN_SHARE };
