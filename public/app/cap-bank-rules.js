/* app/cap-bank-rules.js — the SERVER STORE of a book's payee rules (REQ-BANK-PAYEE-MEMORY B3, B8, B9; api: GET and POST /api/books/bank/rules, b949).
 * OWNS      bkrLoad (read the book's rules, newest answer per payee, into BANK_PAGE.rules) · bkrTeach (a taught or raised rule → the server) · bkrForget · bkrServerRule / bkrEngineRule (the two shapes, pure)
 * CALLED BY cap-bank.js (bankRun reads them; bkbKeepRule teaches), cap-bank-rows.js (bankForget), cap-bank-sheet.js (bkshKeepTaught raises the largest amount of the rule that decided a line)
 * FLOW      bankRun → bkrLoad → GET /bank/rules → engine rules on BANK_PAGE.rules (and the device cache) · Add on a taught line → bkbKeepRule → bkrTeach → POST /bank/rules
 * ⭐ ONE KEY: the rule's words are CBBankRecon.keyOf's (the engine made them when it learned the rule); this file never forms or compares a key.
 * ⭐ KEY WORDS AND ANSWER IDS ONLY: a rule goes up as { act, side, key, answer (flat: the entry's kind words and ids), pack, max_minor }; the narration, the typed name and the label never leave the device. An answer that is not flat stays on the device.
 * ⭐ ONE BOOK ONLY: the api reads the book the request is made for (the acting client for a firm seat, CBBooksActing); rules already on a device are NEVER copied up (B8), only the one being taught now.
 * ⚠️ UNTIL b949 RUNS the api answers kept:false (a read) and 503 (a write): the rules stay on this device as before, nothing is lost and nothing is said.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS017
 * OWNER     cb-finance
 * RISK      money (a rule only PROPOSES; posting still needs the owner's Yes)
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksBankRules: { m: 'GET', p: '/api/books/bank/rules' }, booksBankRulesSave: { m: 'POST', p: '/api/books/bank/rules' } });
const BANK_RULES = { server: false, rows: [], said: '', failed: false, refused: false, sent: [], pending: {} }; /* server: the book's rules came from the server (else the device's own are used); rows: every rule row the server holds, switched-off ones too */
const BANK_RULES_PAGE = 200;
/** the answer of an engine rule as flat ids and kind words (the event's fields, and the party id), or null when it holds a number or a nested value */
function bkrFlatAnswer(rule) {
  const answer = rule.event ? Object.assign({}, rule.event) : {};
  if (rule.party) answer.party = rule.party;
  if (rule.tax_invoice) answer.tax_invoice = rule.tax_invoice; /* FW3-01: the owner's word on the tax invoice is part of the answer ('held' or 'none'), a flat kind word the api already keeps */
  const names = Object.keys(answer);
  return names.length && !names.some((name) => typeof answer[name] === 'number' || (answer[name] !== null && typeof answer[name] === 'object')) ? answer : null;
}
/** the engine's rule → the row the server keeps, or null when its answer cannot go up (not flat, an amount, no side or key) */
function bkrServerRule(rule, pack) {
  const answer = rule && rule.has && rule.side ? bkrFlatAnswer(rule) : null;
  if (!answer) return null;
  const largest = rule.max_minor != null ? rule.max_minor : rule.amount_minor;
  return { act: 'teach', side: rule.side, key: rule.has, answer, pack, max_minor: Number.isSafeInteger(largest) && largest >= 0 ? largest : 0 };
}
/** the event of a stored answer: its own fields without the tax invoice word (that one is the rule's), null when the answer names no entry kind */
function bkrEventOf(answer) {
  if (!answer.type) return null;
  const event = Object.assign({}, answer);
  delete event.tax_invoice;
  return event;
}
/** a server row → the rule the engine reads (id as the engine's learn() makes it, who and when as its source) */
function bkrEngineRule(row) {
  const answer = row.answer || {}, event = bkrEventOf(answer);
  return {
    id: row.side + ':' + row.key.replace(/\s+/g, '_'),
    has: row.key,
    side: row.side,
    max_minor: row.max_minor,
    party: answer.party || null,
    event,
    tax_invoice: answer.tax_invoice || null,
    source: { date: (row.at && bankStoreDayOf(row.at)) || null, /* the shop's day of that moment, not the UTC cut */ narration: '', at: row.at || null, by: row.by_name || row.by || null },
    from_server: true
  };
}
/** the pack stamp a rule is taught under: the country and its pack version, '' when the engine cannot say */
function bkrPackStamp() {
  const pack = typeof CBRegulation !== 'undefined' && bkbCountry() ? CBRegulation.resolve({ country: bkbCountry() }) : null;
  return pack && pack.version ? bkbCountry() + '@' + pack.version : '';
}
/** the written rules the same reply carries, and whether this book keeps them */
function bkrKeepWritten(reply) {
  BANK_RULES.conditionsKept = !!reply.conditions_kept;
  BANK_RULES.conditions = reply.conditions || [];
  BANK_RULES.mayShare = reply.may_share; /* a firm seat only: true for its owner or manager, false for its other people */
  BANK_RULES.clients = reply.clients || 0;
  BANK_RULES.ordered = !!reply.ordered; /* the book keeps the person's order */
  BANK_RULES.posting = !!reply.posting; /* this server lets a switched-on rule post */
}
/** the largest amount a rule has decided, when it keeps one */
const bkrLargestOf = (rule) => (rule.max_minor != null ? rule.max_minor : rule.amount_minor) || 0;
/** every page of the book's rule rows, or null when the record is not set up (kept:false) */
async function bkrReadPages() {
  let page = 1, rows = [], reply;
  do {
    reply = (await api('booksBankRules', { query: { page, limit: BANK_RULES_PAGE }, fresh: true })) || {};
    bkrKeepWritten(reply);
    if (reply.kept === false) return null; /* the server's own "not set up": the one answer that may say the book keeps no rules */
    if (!reply.kept) throw new Error('the rules were not answered');
    rows = rows.concat(reply.rules || []);
    page += 1;
  } while (rows.length < (reply.total || 0) && (reply.rules || []).length && page < 100);
  return rows;
}
/** the book's rules: every page of GET /bank/rules; the switched-off ones are kept in BANK_RULES.rows and left out of what the engine reads. Falls back to the device's own when the record is not set up (kept:false) or unreachable. */
async function bkrLoad() {
  BANK_RULES.server = false;
  BANK_RULES.failed = false;
  BANK_RULES.refused = false;
  await bkrSettle();
  if (typeof bkbReadOnly === 'function' && bkbReadOnly()) return null; /* the read-only seat (auditor) never answers a line and the api refuses it the rules (matrix: auditor deny): the page does not ask, so no 403 is made */
  try {
    const rows = await bkrReadPages();
    if (!rows) return null;
    BANK_RULES.server = true;
    BANK_RULES.rows = rows;
    const live = bkrLive(rows);
    bkbSave('rules', live); /* the device copy is overwritten from the server (B9) */
    return live;
  } catch (failure) {
    BANK_RULES.status = failure && failure.status;
    if (BANK_RULES.status === 403) bkrRefused(failure); /* a refusal is not a failed read: asking again cannot help */
    else {
      BANK_RULES.failed = true;
      BANK_RULES.said = cbRefusalSaid(failure, tx('The rules kept for this book could not be read; this device\'s own are used.'));
    }
    bkQuiet('bank-rules-read', failure);
    return null;
  }
}
/** this login may not read the book's rules: none are kept from another book, and the server's own words are what is said */
function bkrRefused(failure) {
  BANK_RULES.refused = true;
  BANK_RULES.conditionsKept = false;
  BANK_RULES.conditions = [];
  const data = failure.data || {};
  BANK_RULES.said = cbRefusalSaid(failure, data.why || data.message || data.detail || failure.message || '');
}
/** Try again on an unread card: the page's own function, named on the button, never built into the handler */
const BKR_AGAIN = { bflRulesAgain: () => bflRulesAgain(), bkwAgain: () => bkwAgain() };
function bkrRetry(button) {
  const again = BKR_AGAIN[button.dataset.again];
  if (again) again();
}
/** the sentence and the way to try again when the rules could not be read; one quiet line when this login is refused them; '' when they were read, or the server says it keeps none. `again` names the page's own function */
const bkrUnreadHtml = (testid, again) => (BANK_RULES.refused ? '<p class="pe-note" data-testid="' + testid + '-refused">' + esc(BANK_RULES.said) + '</p>' : !BANK_RULES.failed ? '' : '<p class="pe-bad" data-testid="' + testid + '">' + esc(tx('The rules of this book could not be read.')) +
  ' ' + bkrBtn(testid + '-retry', tx('Try again'), (b) => bkrRetry(b), { verb: 'RELOAD', data: { again } }) + '</p>');
/** what a failed request of the rules says: a refusal (403) in the server's own words, anything else in the screen's */
function bkrFailureSaid(failure, words) {
  const data = (failure && failure.data) || {};
  return cbRefusalSaid(failure, (failure && failure.status === 403 && (data.why || data.message || data.detail || failure.message)) || words);
}
/** the rules' buttons, drawn by the shared button: one kind per test id, what it stands for on the button itself (data-*) */
const bkrBtn = (testid, words, press, more) => ui.action('command', Object.assign({ mount: 'BKS029-U04', key: testid, label: words, verb: 'OPEN', effect: 'none', testid, onPress: press }, more));
/** a change to a rule the book did not take: one sentence, said by the line's window and by the Bank rules page */
const bkrNotKeptWords = (failure) => bkrFailureSaid(failure, tx('The book could not keep this rule.'));
/** send these acts; a failure is kept for the caller: a press on the Bank rules page says it, a rule taught by answering a line stays quiet (the device copy stays and the next load shows what the server holds) */
async function bkrSend(rules) {
  BANK_RULES.failure = null; /* this send's own failure only: a send that is not made has none */
  if (!BANK_RULES.server || !rules.length) return false;
  try {
    await api('booksBankRulesSave', { body: { rules } });
    return true;
  } catch (failure) {
    BANK_RULES.failure = failure;
    BANK_RULES.said = cbRefusalSaid(failure, tx('This rule is kept on this device only; the book could not take it.'));
    bkQuiet('bank-rules-save', failure);
    return false;
  }
}
/** a rule the person taught or whose largest amount rose → the server (a rule with no flat answer stays on the device) */
function bkrTeach(rule) {
  const row = bkrServerRule(rule, bkrPackStamp());
  if (!row || !row.pack) return Promise.resolve(false);
  BANK_RULES.pending[rule.id] = rule;
  const sent = bkrSend([row]).then((ok) => { if (ok) delete BANK_RULES.pending[rule.id]; return ok; });
  BANK_RULES.sent.push(sent);
  return sent;
}
/** a rule still on its way up is waited for, so the read after it cannot overwrite it (FW3-01 A) */
const bkrSettle = () => Promise.all(BANK_RULES.sent.splice(0));
/** the engine's rules of the server's rows that are on, and the ones taught here that the server does not hold yet */
const bkrLive = (rows) => rows.filter((row) => row.on).map(bkrEngineRule).concat(bkrUnsent(rows), (BANK_RULES.conditions || []).filter((row) => row.on).map(bkwEngineRule)).filter((rule) => !rule.event || typeof bkaKindLive !== 'function' || bkaKindLive(rule.event.tax_kind));
/** FW3-01 A: the rules taught here that the server does not hold yet (the send failed or is late): kept on the page so the next read does not lose them */
function bkrUnsent(rows) {
  const held = rows.filter((row) => row.on).map(bkrEngineRule).map((rule) => rule.id);
  return Object.keys(BANK_RULES.pending).filter((id) => !held.includes(id)).map((id) => BANK_RULES.pending[id]);
}
/** Forget → the server forgets that payee and side */
function bkrForget(rule) {
  if (rule && rule.when) return bkwForget(rule.id); /* a written rule is deleted by its id */
  return rule && rule.has && rule.side ? bkrSend([{ act: 'forget', side: rule.side, key: rule.has }]) : Promise.resolve(false);
}
/** REQ-BANK-PAYEE-MEMORY B3: a line a rule decided and the owner added raises the rule's largest amount when it was bigger, and the book keeps the new figure (the next line asks past 5 times it) */
function bkrRaise(item) {
  const rule = bkbRules().filter((one) => one.id === item.learned_id)[0],
    line = item.line || {},
    amount = Math.max(+line.debit_minor || 0, +line.credit_minor || 0);
  if (rule && !rule.when && amount > bkrLargestOf(rule)) bkbKeepRule(Object.assign({}, rule, { max_minor: amount }));
}
