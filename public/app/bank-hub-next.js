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
/** the strip's word for a month state of bankHomeState: signed (and unfiled) · statement (kept, not signed) · kept (the sign-off record not read) · none (no statement, due) · '' (before the books, not begun, not asked: nothing is said) */
function bhnKind(row) {
  if (row.lapsed) return 'check';
  if (row.state === 'signed' || row.state === 'unfiled') return 'signed';
  if (row.state === 'open') return 'statement';
  if (row.state === 'kept') return 'kept'; /* the sign-off record was not read: nothing is claimed, signed or not */
  return row.state === 'missing' ? 'none' : '';
}
const BHN_WORDS = { signed: 'Signed', statement: 'Statement', kept: 'Statement', none: 'No statement', check: 'Check' };
/** the ONE look of a month's state, for the card's chips, the chart and the Months tab: a month over and not signed is due (red, a mark), signed is done (green, a tick), the running month and those to come are neither; the word is always said too */
function bhnMonthLook(kind, over) {
  if (kind === 'signed') return { tone: 'done', mark: '\u2713' };
  if (kind === 'check') return { tone: 'due', mark: '!' };
  if (over && kind === 'statement') return { tone: 'due', mark: '\u25CB' };
  return over && kind === 'none' ? { tone: 'due', mark: '\u2013' } : { tone: '', mark: '' };
}
/** rows [{ month, state, lapsed }] → [{ month, kind, words }] in month order */
function bhnStrip(rows, say) {
  const word = say || ((text) => text);
  return (rows || []).map((row) => ({ month: row.month, kind: bhnKind(row), words: bhnKind(row) ? word(BHN_WORDS[bhnKind(row)]) : '' }));
}
/** the first row of a kind, or undefined */
const bhnFirst = (rows, kind) => rows.filter((row) => bhnKind(row) === kind)[0];
/** the page's words for one sentence: { say, fill, name } with plain defaults, so the same rules run in a test */
const bhnTools = (input) => ({ say: input.say || ((text) => text), fill: input.fill || ((text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key])), name: (month) => (input.rangeOf && input.rangeOf(month)) || (input.monthName || String)(month) });
/** one answer of the next action */
const bhnAnswer = (tab, words, month, go, once) => ({ tab, words, month: month || '', done: false, go: go || '', once: !!once }); /* once: the button says all the sentence says, its count too */
/** the sentence for the lines still open: "to answer" while the page has not read them (the count then holds the guessed ones too), else "need you" */
const bhnOwedWords = (input) => (input.unsorted ? (input.toAnswer === 1 ? '{n} line to answer' : '{n} lines to answer') : input.toAnswer === 1 ? '{n} line needs you' : '{n} lines need you');
/** the rules in THE ONE ORDER; each answers or says nothing (null) and the next is tried */
const BHN_RULES = [
  /* FW2-02 (19 Dec): a clearing ledger (card or UPI settlements) takes NO statement: its lines come from the settlements and clear to the bank. It says what it is and asks for nothing (Xero: clearing / undeposited accounts are not bank accounts and take no feed) */
  (input, tools) => (input.clearing ? { tab: 'statements', words: tools.say('Settlements clear to the bank. No statement needed.'), month: '', done: true, go: '' } : null),
  (input, tools, rows) => (!input.files && !bhnFirst(rows, 'statement') && !bhnFirst(rows, 'kept') && !bhnFirst(rows, 'signed') ? bhnAnswer(input.mayAdd ? 'add' : 'statements', tools.say(input.mayAdd ? 'No statement yet' : 'Waiting for its first statement'), (bhnFirst(rows, 'none') || {}).month, input.mayAdd ? tools.say('Add statement') : '') : null),
  (input, tools, rows) => { const gap = bhnFirst(rows, 'none'); return gap ? bhnAnswer(input.mayAdd ? 'add' : 'statements', tools.fill(tools.say(input.mayAdd ? 'Add the {month} statement' : 'Waiting for the {month} statement'), { month: tools.name(gap.month) }), gap.month, input.mayAdd ? tools.fill(tools.say('Add {month}'), { month: tools.name(gap.month) }) : '') : null; },
  (input, tools) => (input.guessed > 0 ? bhnAnswer('guessed', tools.fill(tools.say(input.guessed === 1 ? '{n} guess to check' : '{n} guesses to check'), { n: input.guessed }), '', tools.say('Check the guesses')) : null),
  (input, tools) => (input.toAnswer > 0 ? bhnAnswer('needs', tools.fill(tools.say(bhnOwedWords(input)), { n: input.toAnswer }), '', tools.fill(tools.say(input.toAnswer === 1 ? 'Answer {n} line' : 'Answer {n} lines'), { n: input.toAnswer }), true) : null),
  (input, tools) => (input.parked > 0 ? bhnAnswer('suspense', tools.fill(tools.say(input.parked === 1 ? '{n} line is parked: say what it is' : '{n} lines are parked: say what they are'), { n: input.parked }), '', tools.say('Say what it is')) : null), /* FW6-09/10: a parked line blocks the sign-off, so it is asked before Sign off */
  (input, tools, rows) => { const lapsed = bhnFirst(rows, 'check'); return lapsed ? bhnAnswer('months', tools.fill(tools.say('Check {month}: the books changed after it was signed'), { month: tools.name(lapsed.month) }), lapsed.month, tools.fill(tools.say('Check {month}'), { month: tools.name(lapsed.month) })) : null; },
  (input, tools, rows) => { const kept = bhnFirst(rows, 'statement'); return kept && input.unread ? bhnAnswer('needs', tools.fill(tools.say(input.mayAdd === false ? '{month} is not signed off' : 'Check the lines of {month} first'), { month: tools.name(kept.month) }), kept.month, tools.say('Check the lines')) : null; }, /* FW2-02: lines this page has not read are not "nothing to answer": never Sign off before they are counted */
  (input, tools, rows) => { const kept = bhnFirst(rows, 'statement'); return kept ? bhnAnswer('months', tools.fill(tools.say(input.mayAdd === false ? '{month} is not signed off' : 'Sign off {month}'), { month: tools.name(kept.month) }), kept.month, tools.fill(tools.say('Sign off {month}'), { month: tools.name(kept.month) })) : null; }
];
/**
 * the ONE next action: input { rows, files (kept files of the account, a count), toAnswer (lines to answer when counted, else 0), mayAdd (may this login act on the bank at all: FIN-245, asked for every step), monthName(month) → 'September 2026', rangeOf(month)? → the days of the one unsigned statement kept for the month, else '' }
 * `unread` (optional): truthy while the page has not read the account's newest kept file (bhcUnreadMonth); a kept month's Sign off waits for that read, which the account page makes by itself.
 * → { tab: 'add' | 'guessed' | 'needs' | 'months' | 'statements', words, month, done }. `tab` is where the card sends the person.
 */
function bhnNext(input) {
  const tools = bhnTools(input), rows = input.rows || [];
  let answer = null;
  BHN_RULES.some((rule) => (answer = rule(input, tools, rows)));
  if (answer && input.mayAdd === false) answer.go = ''; /* FIN-245: a login that may only look reads the state and is offered nothing to press */
  return answer || { tab: 'statements', words: bhnFirst(rows, 'kept') ? '' : tools.say('All up to date'), month: '', done: true };
}
/** the file's number against the accounts that hold one: a match { how: 'number', code }, 'other' when every account is numbered and none is it, else null (nothing to compare) */
function bhnByNumber(input, accounts) {
  const held = accounts.filter((one) => one.held);
  if (!input.number || !held.length) return null;
  const engineAnswer = input.checkAccount(input.number, held);
  if (engineAnswer && engineAnswer.how === 'matched') return { how: 'number', code: String(engineAnswer.id), options: accounts };
  return held.length === accounts.length ? 'other' : null; /* a number that none of the shop's numbered accounts holds is a different account: never settled by the books' balance */
}
/** the file's opening against each account's books the day before: one equal account is the answer, none or several say null */
async function bhnByBooks(input, accounts) {
  if (input.opening === null || input.opening === undefined || !input.booksAt) return null;
  const hits = [];
  for (const one of accounts) if ((await input.booksAt(one.code)) === input.opening) hits.push(one);
  return hits.length === 1 ? { how: 'books', code: String(hits[0].code), options: accounts } : null;
}
/** a file number that no account holds is never taken as "the only one": the only account is confirmed by name once, several are asked (the one whose books fit is offered first) */
async function bhnNewNumber(input, accounts) {
  if (accounts.length === 1) return { how: 'confirm', code: String(accounts[0].code), options: accounts };
  const fits = await bhnByBooks(input, accounts.filter((one) => !one.held));
  return { how: 'ask', code: '', likely: fits ? fits.code : '', options: accounts };
}
/**
 * which of the shop's bank accounts a file is for → { how: 'number' | 'books' | 'only' | 'ask', code, options }.
 * input { number (the file's account number, may be ''), opening (the file's opening in minor units or null), accounts: [{ code, name, held (the last four the device holds, or '') }], checkAccount (the engine's check, injected), booksAt(code) → minor|null (the books' balance the day before the file starts) }
 * The number is compared by the ENGINE's own check (CBBankStatementCheck.check: masked numbers meet by their last four); continuity is an equality of the file's opening with the books' own balance; one match decides, none or several ask. Never a guess.
 */
async function bhnWhere(input) {
  const accounts = input.accounts || [], question = { how: 'ask', code: '', options: accounts };
  if (!accounts.length) return question;
  const byNumber = bhnByNumber(input, accounts);
  if (byNumber === 'other') return question;
  if (byNumber) return byNumber;
  if (input.number) return bhnNewNumber(input, accounts);
  if (accounts.length === 1) return { how: 'only', code: String(accounts[0].code), options: accounts };
  return (await bhnByBooks(input, accounts)) || question;
}
if (typeof module !== 'undefined') module.exports = { bhnMonthLook, bhnKind, bhnStrip, bhnNext, bhnWhere, BHN_WORDS };
