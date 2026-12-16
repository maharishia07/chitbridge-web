/* app/bank-hub-next.js — the Bank hub's ONE next action per account and its month strip, from the months' states the page already holds (bank flow slice 1, items D and E, 16 Dec 2026)
 * OWNS      bhnStrip (the words under each month) · bhnNext (the ONE next action and the tab it opens) · bhnWhere (which account a statement is for, from the file's number, else the books' balance, else one question)
 * CALLED BY bank-hub-card.js (the card), bank-hub-tabs.js (the Statements and Months tabs); tests e2e/bank-hub-next.test.cjs
 * FLOW      the page's own months (bankHomeStateOf, the api's cells and the sign-off log) ──▶ words here ──▶ the card and the tabs. NOTHING is summed, subtracted or re-derived: a gap is the api's 'missing' cell, a signed month the log's.
 * ONE ORDER the leaders' order (Xero: bank accounts, then what needs doing): nothing kept · a month with no statement · lines that need you · a month to sign off · all done. Same sentence on the card and in the tab.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads only: nothing posts from here)
 */
'use strict';
/** the strip's word for a month state of bankHomeState: signed (and unfiled) · statement (kept, not signed) · none (no statement, due) · '' (before the books, not begun, not asked: nothing is said) */
function bhnKind(row) {
  if (row.lapsed) return 'check';
  if (row.state === 'signed' || row.state === 'unfiled') return 'signed';
  if (row.state === 'open' || row.state === 'kept') return 'statement';
  return row.state === 'missing' ? 'none' : '';
}
const BHN_WORDS = { signed: 'Signed', statement: 'Statement', none: 'No statement', check: 'Check' };
/** rows [{ month, state, lapsed }] → [{ month, kind, words }] in month order */
function bhnStrip(rows, say) {
  const word = say || ((text) => text);
  return (rows || []).map((row) => ({ month: row.month, kind: bhnKind(row), words: bhnKind(row) ? word(BHN_WORDS[bhnKind(row)]) : '' }));
}
/**
 * the ONE next action: input { rows, files (kept files of the account, a count), toAnswer (lines to answer when counted, else 0), mayAdd, monthName(month) → 'September 2026' }
 * → { tab: 'add' | 'needs' | 'months' | 'statements', words, month, done }. `tab` is where the card sends the person.
 */
function bhnNext(input) {
  const rows = input.rows || [], name = input.monthName || String, say = input.say || ((text) => text), fill = input.fill || ((text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]));
  const due = rows.filter((row) => bhnKind(row) !== '');
  const missing = due.filter((row) => bhnKind(row) === 'none')[0], check = due.filter((row) => bhnKind(row) === 'check')[0], open = due.filter((row) => bhnKind(row) === 'statement')[0];
  if (!input.files && !open && !due.some((row) => bhnKind(row) === 'signed')) return { tab: input.mayAdd ? 'add' : 'statements', words: say(input.mayAdd ? 'Waiting for its first statement: use "Add a statement"' : 'Waiting for its first statement'), month: missing ? missing.month : '', done: false };
  if (missing) return { tab: input.mayAdd ? 'add' : 'statements', words: fill(say(input.mayAdd ? 'Add the {month} statement' : 'Waiting for the {month} statement'), { month: name(missing.month) }), month: missing.month, done: false };
  if (input.toAnswer > 0) return { tab: 'needs', words: fill(say(input.toAnswer === 1 ? '{n} line needs you' : '{n} lines need you'), { n: input.toAnswer }), month: '', done: false };
  if (check) return { tab: 'months', words: fill(say('Check {month}: the books changed after it was signed'), { month: name(check.month) }), month: check.month, done: false };
  if (open) return { tab: 'months', words: fill(say('Sign off {month}'), { month: name(open.month) }), month: open.month, done: false };
  return { tab: 'statements', words: say('All up to date'), month: '', done: true };
}
/**
 * which of the shop's bank accounts a file is for → { how: 'number' | 'books' | 'only' | 'ask', code, options }.
 * input { number (the file's account number, may be ''), opening (the file's opening in minor units or null), accounts: [{ code, name, held (the last four the device holds, or '') }], checkAccount (the engine's check, injected), booksAt(code) → minor|null (the books' balance the day before the file starts) }
 * The number is compared by the ENGINE's own check (CBBankStatementCheck.check: masked numbers meet by their last four); continuity is an equality of the file's opening with the books' own balance; one match decides, none or several ask. Never a guess.
 */
async function bhnWhere(input) {
  const accounts = input.accounts || [], ask = { how: 'ask', code: '', options: accounts };
  if (!accounts.length) return ask;
  if (input.number && accounts.some((one) => one.held)) {
    const got = input.checkAccount(input.number, accounts.filter((one) => one.held));
    if (got && got.how === 'matched') return { how: 'number', code: String(got.id), options: accounts };
    if (accounts.every((one) => one.held)) return ask; /* a number that none of the shop's numbered accounts holds is a different account: never settled by the books' balance */
  }
  if (accounts.length === 1) return { how: 'only', code: String(accounts[0].code), options: accounts };
  if (input.opening !== null && input.opening !== undefined && input.booksAt) {
    const hits = [];
    for (const one of accounts) if ((await input.booksAt(one.code)) === input.opening) hits.push(one);
    if (hits.length === 1) return { how: 'books', code: String(hits[0].code), options: accounts };
  }
  return ask;
}
if (typeof module !== 'undefined') module.exports = { bhnKind, bhnStrip, bhnNext, bhnWhere, BHN_WORDS };
