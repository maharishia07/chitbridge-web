/* cap-bank-store.js — the SERVER STORE of the Bank view's marks (FIN-70, web half; api: POST /bank/marks, POST /bank/statements, GET /bank/log).
 * OWNS      bankStoreLoad (read the log, replay the marks through the SAME CBBankRecon.step, newest wins) · bankStoreAppend (one mark per step action, in order) ·
 *           the sign-off ("Sign off this reconciliation": the BRS figures the page already shows, carried, behind one confirm) · bankStorePanel (one line saying where the
 *           marks are kept, the signed statements, the posted lines no accept names) · bankStoreNoteWords · bankStoreSignedClosing · the line's action list (bkbRowActions) and the rule that Ask · Add missing · Note leave the row while the answer flow draws the line (W-116b: bkbFoldIntoFlow · bkbLineActions · bkbLineAct).
 * CALLED BY cap-bank.js (bankRun · bkbStep · bankPaint · the note box), loaded after it by public/accounts.html. Is handed cap-bank.js's BANK_PAGE at load (bankStoreState.view) and reads its bkb* helpers by name.
 * FLOW      bankRun → bankStoreLoad → GET /bank/log → replay → bankStoreState.view.rec · a step → bkbStep → bankStoreAppend → POST /bank/marks · Sign off → confirm → POST /bank/statements
 * ⭐ ONE CALCULATION: nothing is worked out here. The replay is CBBankRecon.step, the sign-off carries CBBankRecon.brs's own figures (bankStoreState.view.brs), the server stamps who and when.
 * ⭐ UNTIL THE SQL RUNS (api b864) every door answers 503 "arrives after the next update": the marks stay in localStorage as today, one line says so, and nothing is lost.
 *    localStorage is ALWAYS kept as the offline cache; marks made before the server store existed are NOT copied up (trial data is mock; ask the owner if ever wanted).
 * ⚠️ A statement line, a narration and the file name are never sent: a mark carries a line fingerprint, ids, the owner's note text; the statement carries figures and the hash.
 * IDS       BKS014-B08 (Sign off this reconciliation). The confirm is the page's one popup (CBAction.ask). CARD 16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    booksBankLog: { m: 'GET', p: '/api/books/bank/log' },
    booksBankMarks: { m: 'POST', p: '/api/books/bank/marks' },
    booksBankStatements: { m: 'POST', p: '/api/books/bank/statements' },
    booksBankReopen: { m: 'POST', p: '/api/books/bank/statements/:seq/reopen' }
  });
}

/** where the marks are kept: mode 'server' (shared record) · 'device' (the record is not set up yet) · 'error' (could not reach it); the rest is what the log said */
var bankStoreState = { view: null, mode: 'device', acct: '', statements: [], exceptions: [], posted: [], chain: Promise.resolve(), say: '', blind: false, signing: false, held: null, caveat: null };
const bankStoreState_SHOWN = 4;
const bksE = (text) => (typeof bkbE === 'function' ? bkbE(text) : String(text)); /** a string made safe to put into the panel */
/** true when the server says the shared record is not set up yet (503) */
const bksNotSetUp = (failure) => !!failure && failure.status === 503;
/** "this login may not read the bank record": OWNER_ONLY (requirement 21) or COST_BLIND (the older api, B3). ONE test for every bank read; the server's own sentence is kept */
const BKS_REFUSED = { codes: ['OWNER_ONLY', 'COST_BLIND'], said: '' };
const bksKeepSaid = (data) => BKS_REFUSED.codes.includes(data.code || (data.error && data.error.code)) && ((BKS_REFUSED.said = data.why || data.message || data.detail || ''), true);
const bksCostBlind = (failure) => !!(failure && failure.status === 403 && failure.data && bksKeepSaid(failure.data));
const bksCostBlindSay = () => BKS_REFUSED.said || (typeof CBRoles !== 'undefined' ? CBRoles.refusal('bank') : '');
/** why a bank read failed, in words: the cost-blind sentence, else the server's own message */
const bksWhy = (failure) => (bksCostBlind(failure) ? bksCostBlindSay() : (failure && failure.message) || '');

/** BE-F-04: the ledger lines the matcher may offer a statement line. An entry the books reversed and the reversal that undid it net to nothing, so both leave the list and the live re-post alone is matched (Accept, never Add); the pair stays in the ledger itself. */
const bksLiveLines = (lines) => (lines || []).filter((item) => !item.reversed_by && !item.reverses_entry_id);

/** the log's marks, oldest first, through the engine's own step; a mark the engine refuses is skipped, never invented */
function bankStoreReplay(marks) {
  let state = {};
  (marks || []).forEach((row) => {
    const next = CBBankRecon.step(state, {
      act: row.act,
      key: row.line_key,
      how: row.how,
      chits: row.chit_ids,
      ledger: row.entry_ids,
      text: row.note,
      name: row.attach_ref,
      ref: row.attach_ref,
      at: row.at,
      by: row.by_name || row.by /* W15-71: the name the log carries for the person, else the id as before */
    });
    if (!next.why) state = next;
    if (!next.why && row.act === 'accept' && row.file_hash) (state.markFile = state.markFile || {})[row.line_key] = row.file_hash; /* FIN-195: which file the answer was given in */
  });
  return state;
}
/** REQ-1133b: AN EXPLICIT WHOLE-RANGE ASK, with its reason: the replay needs every mark and the api answers the exceptions only on a complete first page, so this asks the ceiling and follows next. FIRST SCREEN TO MOVE ONTO THE PAGE BAR (coordinator, 3 Dec). The log is read a PAGE at a time. The first page asks the server's own ceiling (marks_limit 5000, the newest marks) so the exceptions stay known (the api answers them only on a complete first page); a shop with more marks follows marks_next to the older pages, prepended, until none is left. Never one unbounded read. */
async function bankStoreReadLog(view) {
  const base = { account: view.acct, from: view.from, to: view.to };
  const log = (await api('booksBankLog', { query: Object.assign({ marks_limit: BANK_STORE_MARKS }, base), fresh: true })) || {};
  let older = log.next || log.marks_next, marks = log.marks || [], guard = 0;
  while (older && guard++ < 50) {
    const more = (await api('booksBankLog', { query: Object.assign({ marks_limit: BANK_STORE_MARKS, marks_before: older }, base), fresh: true })) || {};
    marks = (more.marks || []).concat(marks);
    older = more.next || more.marks_next;
  }
  return Object.assign({}, log, { marks: marks, marks_next: null });
}
const BANK_STORE_MARKS = 5000; /* the api's own marks ceiling (lib/bank-rec-log MAX_LOG) */
/** the marks of the picked account: the shared record when it answers, else this device's own copy (and the line says which) */
async function bankStoreLoad(view) {
  bankStoreState = Object.assign(bankStoreState, { view: view, acct: view.acct, statements: [], posted: [], postedUnknown: true, postedFailed: false, exceptions: [], caveat: null, say: '', blind: false, chain: Promise.resolve() });
  try {
    const log = (await bankStoreReadLog(bankStoreState.view)) || {};
    bankStoreState.mode = 'server';
    bankStoreState.statements = log.statements || [];
    bankStoreState.posted = log.posted || []; /* api #1350: the bank-line entries posted, who and when (the statement check reads them) */
    bankStoreState.exceptions = log.exceptions || []; bankStoreState.postedUnknown = false; /* until here no line is known to be unposted: nothing of another statement is judged */
    bankStoreState.caveat = log.suspense_caveat || null; bankStoreState.notTransfer = typeof CBBankTransfersPair !== 'undefined' ? CBBankTransfersPair.kept(log.marks) : []; /* api: what sat in Suspense (2900) from this account at the newest sign-off's end, read from the ledger */
    const state = bankStoreReplay(log.marks);
    bkbSave('marks:' + bankStoreState.view.acct, state);
    return state;
  } catch (failure) {
    bankStoreState.postedFailed = true;
    bankStoreState.mode = bksNotSetUp(failure) ? 'device' : 'error';
    bankStoreState.say = bksNotSetUp(failure) ? '' : bksWhy(failure);
    bankStoreState.blind = bksCostBlind(failure);
    return bkbLoad('marks:' + bankStoreState.view.acct, {});
  }
}
/** the line, ready for the server: the engine's action keys only; at and by are the server's */
function bankStoreMark(action) {
  const ids = (list) => (list || []).map(String);
  const mark = { act: action.act, key: String(action.key) };
  if (action.how) mark.how = String(action.how).slice(0, 40);
  if (action.chits) mark.chits = ids(action.chits);
  if (action.ledger) mark.ledger = ids(action.ledger);
  if (action.text) mark.text = String(action.text);
  if (action.ref) mark.ref = String(action.ref);
  return mark;
}
/** one step → one mark, sent in the order made; a failure is said on the line and the device copy stays. Inside bankStoreBatch the mark is held and sent with the others. */
function bankStoreAppend(action) {
  if (bankStoreState.mode === 'device') return;
  if (bankStoreState.held) return void bankStoreState.held.push(action);
  bankStoreSend([action]);
}
/** SPEED (1129): many steps, ONE request (the api takes up to 200 marks in one insert); run `fn`, then send what it held, in the order made */
function bankStoreBatch(fn) {
  bankStoreState.held = [];
  try {
    fn();
  } finally {
    const held = bankStoreState.held;
    bankStoreState.held = null;
    for (let from = 0; from < held.length; from += 200) bankStoreSend(held.slice(from, from + 200));
  }
}
/** send these steps as marks in ONE request, chained after the one before so the order made is the order kept; a failure is said on the line and the device copy stays */
function bankStoreSend(actions) {
  const acct = bankStoreState.view.stmtAcct || bankStoreState.view.acct /* B5-07: the account the statement was read for, never the dropdown's */,
    body = { account: acct, file_hash: (bankStoreState.view.file && bankStoreState.view.file.hash) || undefined, marks: actions.map(bankStoreMark) };
  bankStoreState.chain = bankStoreState.chain
    .then(() => api('booksBankMarks', { body }))
    .then(() => {
      bankStoreState.mode = 'server';
      bankStoreState.say = '';
      bankStoreState.blind = false;
    })
    .catch((failure) => {
      bankStoreState.mode = bksNotSetUp(failure) ? 'device' : 'error';
      bankStoreState.say = bksNotSetUp(failure) ? '' : bksWhy(failure);
      bankStoreState.blind = bksCostBlind(failure);
    })
    .then(bankStorePaintLine);
}
/** the sentence under the note box: where the note is kept */
const bankStoreNoteWords = () =>
  bankStoreState.mode === 'server' ? tx('Kept for you and your accountant on the shared record. A note never stops you accepting.') : tx('Kept on this device. A note never stops you accepting.');
/** the one line saying where the marks are kept */
const bankStoreLine = () =>
  bankStoreState.blind
    ? bksCostBlindSay() /* the api's refusal: said, not the "could not reach" line (silence is the bug) */
    : bankStoreState.mode === 'server'
    ? (typeof bkbReadOnly === 'function' && bkbReadOnly() ? '' : tx('Marks and notes are kept for your accountant too.')) /* R3-3: the read-only auditor makes no marks, so the line is not said to them */
    : bankStoreState.mode === 'device'
      ? tx('Saved on this device until the next update')
      : tx('Could not reach the shared record. Saved on this device for now.'); /* FIN-118: never the server's raw sentence (it named a route); the words are ours */

/* ── the sign-off: the figures the Statement tab shows, carried, never worked out again ── */
/** walk A06: how many statement lines are not in the books yet (FIN-143: bankLineCounts().open, the same count the page says); 0 when the page holds no statement. A month is signed off only when it is 0 (the api refuses above it: 409 BANK_LINES_UNMATCHED) */
function bankStoreOpenLines() {
  return typeof BANK_PAGE !== 'undefined' && BANK_PAGE && BANK_PAGE.counts ? (typeof bankLineCounts === 'function' ? bankLineCounts().open : Number(BANK_PAGE.counts.needs_you) || 0) : 0; /* no page rows (a unit test): the engine's count */
}
/** the lines of this statement are not read on this page yet (BANK_PAGE.counts is set when the engine has explained them): 0 "needs you" would then be a guess, and a month could be signed whose lines nobody read (BNK-new-8) */
const bankStoreLinesUnread = () => typeof BANK_PAGE !== 'undefined' && !!BANK_PAGE && !BANK_PAGE.counts;
const bankStoreUnreadWords = () => tx('The lines are not read on this page yet. Sign off opens once they are.');
/** walk AU-R5: the statement's own last day, YYYY-MM-DD */
function bankStoreStatementEnd() {
  return String((bankStoreState.view.parsed && bankStoreState.view.parsed.to) || bankStoreState.view.to || '').slice(0, 10);
}
/** walk A06: the open-lines count the sign-off carries; undefined when the lines cannot be counted */
function bankStoreUnmatchedCount() {
  return typeof bankStoreOpenLines === 'function' && !bankStoreLinesUnread() ? bankStoreOpenLines() : undefined; /* MSC-030: lines not counted = not known: the key is left out of the body (never 0), and the sign-off is closed on the same word */
}
/** the file's own closing for the server (the stated row, else the last line's balance: the same two readings as bkbBankClosing), or null; a typed figure is NEVER sent as a file's closing */
function bankStoreFileClosing(parsed) {
  const last = parsed.lines[parsed.lines.length - 1] || {};
  return parsed.closing_minor != null ? parsed.closing_minor : last.balance_minor != null ? last.balance_minor : null;
}
/** did the owner TYPE the closing being signed? false = it came from the file, true = the typed figure stood in, null = the signed month record (nothing to say); the api stores it as closing_source */
function bankStoreTypedClosing(parsed) {
  if (bankStoreFileClosing(parsed) != null) return false;
  return bankStoreState.view.bal !== '' && !isNaN(bkToMinor(bankStoreState.view.bal)) ? true : null;
}
/** true when the owner typed the closing, false when the file stated it, undefined when neither is known (the key is then left out of the body) */
function bankStoreClosingTyped() {
  const typed = bankStoreState.view.parsed ? bankStoreTypedClosing(bankStoreState.view.parsed) : null;
  return typed == null ? undefined : typed;
}
/** MSC-030: the words why the sign-off is closed while listed lines have no amount (brs().exceptions_missing), '' when none; the lines are named, the figure is never worked as if they were 0 */
const bankStoreMissingWords = (missing = ((bankStoreState.view && bankStoreState.view.brs) || {}).exceptions_missing || []) => (missing.length ? txf('{n} listed lines have no amount ({names}): give the amount first, then sign off', { n: missing.length, names: missing.map((item) => item.name || item.id || item.date).join(', ') }) : typeof bankSoUnnamedWords === 'function' ? bankSoUnnamedWords() : '');
/** the statement the page carries: the BRS figures as the Statement tab shows them */
function bankStoreBody() {
  const worked = bankStoreState.view.brs, ledger = bankStoreState.view.ledgerRaw || {};
  return {
    account: bankStoreState.view.stmtAcct || bankStoreState.view.acct, /* B5-07: bound to the statement, not the dropdown */
    period_from: bankStoreState.view.from,
    period_to: bankStoreState.view.to,
    opening_minor: Number((ledger.asat || {}).opening_minor) || 0, /* R7-02: the day before the statement */
    closing_bank_minor: worked.bank_balance_minor,
    closing_books_minor: worked.book_balance_minor,
    statement_end: bankStoreStatementEnd(), /* walk AU-R5: the statement's OWN last day (the one parser's `to`), so the api refuses a sign-off that claims a later day */
    unmatched_lines: bankStoreUnmatchedCount(), /* walk A06: equal and opposite unmatched lines cancel in the figures; the count says so, the api refuses a month above 0 */
    exceptions_minor: bankStoreListedItems(worked).minor, /* BA-F-07 / MSC-030: the engine's own net of the listed items (brs().exceptions_minor), sent as returned; left out when it is not known, and the server then asks for it */
    timing_items: bankSoTimingItems(), /* BNK-new-4: always sent, empty too; cap-bank-brs.js */
    difference_minor: worked.difference_minor,
    currency: String(ledger.currency || bkCur() || '').toUpperCase(),
    file_hash: bankStoreState.view.file && bankStoreState.view.file.hash,
    closing_typed: bankStoreClosingTyped() /* REQ-STATEMENT-CLOSING: how the closing was got (typed or the file's own); null = not said (the signed month record), left out */
  };
}
/** the confirm names its reach: which account, which period, what difference; and that it is kept and cannot be edited */
function bankStoreAsk(body) {
  const acct = (bankStoreState.view.accts || []).filter((item) => String(item.code) === String(bankStoreState.view.acct))[0];
  return {
    title: tx('Sign off this reconciliation?'),
    body:
      '<div data-testid="bank-signoff-reach">' +
      bksE(txf('{account}, {from} to {to}.', { account: (acct && acct.name) || bankStoreState.view.acct, from: bkDate(bankStoreState.view.from), to: bkDate(bankStoreState.view.to) })) +
      '<br>' +
      bksE(txf('Difference {amount}.', { amount: bkbFig(Math.abs(body.difference_minor), body.currency) })) +
      '<br>' +
      bksE(typeof bkbActing === 'function' && bkbActing() ? tx('It is kept with your name. Only the owner can take it back.') : tx('It is kept for your accountant and cannot be edited. Signing again adds a new record.')) +
      '</div>',
    yes: tx('Sign off'),
    danger: false
  };
}
/** Sign off: confirm, then one POST /bank/statements; the signed list grows */
function bankStoreSignOff(btn) {
  if (!bkbBound() || !bankStoreState.view.brs?.ok || bankStoreState.mode !== 'server') return toast(tx('Signing off starts after the next update')); /* P-N: a press that cannot start says so (the button is drawn greyed with this sentence, but a repaint can leave a press behind) */
  if (bankStoreLinesUnread()) return toast(bankStoreUnreadWords()); /* a press that survives a repaint is refused too: the lines were never read (BNK-new-8) */
  if (typeof bkbActRefusal === 'function' && bkbActRefusal()) return toast(bkbActRefusal());
  if (bankStoreDifferenceWords()) return toast(bankStoreDifferenceWords()); if (typeof bankOtherWords === 'function' && bankOtherWords()) return toast(bankOtherWords()); /* RW-04: a press that survives a repaint (the second statement of a month) is refused on the LIVE view's difference, the same words the greyed button carries */
  const body = bankStoreBody(); bankStoreState.refused = null;
  return CBAction.run(btn, () => api('booksBankStatements', { body }), {
    key: 'bank-signoff:' + bankStoreState.view.acct,
    confirm: bankStoreAsk(body),
    failed: tx('Could not sign off'),
    onFail: (words, failure) => bswFailed(body.account, body.period_to, failure) || (typeof bankSignRefused === 'function' ? bankSignRefused(btn, body, words, failure) : toast(words)), /* control g: the Months row AND the press say the api's Suspense words; anything else is said in the usual message, never silent */
    outcome: (reply) => {
      if (typeof bswForget === 'function') bswForget(body.account, body.period_to);
      bankStoreState.statements = [Object.assign({ account: body.account }, (reply && reply.statement) || body)].concat(bankStoreState.statements); /* the server's row names the account by id only: the code the page asked with goes with it, or nothing repaints (the hub finds the account by that code) */
      bankStoreState.caveat = (reply && reply.suspense_caveat) || null;
      bankStorePaintLine(); if (typeof bankPaint === 'function') bankPaint(); /* FINDINGS row 15: the summary and the title-row button read the sign-off now, not after a reload */
      toast(tx('Signed off.')); if (typeof bnoAgain === 'function') bnoAgain(); /* the one-screen page says it too */
    }
  });
}

/* ── what is drawn ── */
/** one row of a list: what on the left, the amount or state on the right */
const bksRow = (testId, left, right) => '<div class="pe-row" data-testid="' + testId + '"><span>' + bksE(left) + '</span><span class="mono">' + bksE(right) + '</span></div>';
/** "and n more" when a list shows only its first few rows */
const bksMore = (count) => (count > bankStoreState_SHOWN ? '<div class="pe-note">' + bksE(txf('and {n} more', { n: count - bankStoreState_SHOWN })) + '</div>' : '');
/** who signed, in words: the record carries the login's id, so the name is the one on this login (or the record's own by_name); an id nobody can name is left out, never printed */
function bankStoreSigner(item) {
  if (item && item.by_name) return item.by_name; /* the api's own word for who, whoever signed: never the viewer's name for another person */
  const by = String((item && item.by) || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(by)) return by;
  return bankStoreIsMine(by) && typeof bkbBy === 'function' ? bkbBy() || '' : ''; /* an id of someone else with no name is left out; only this login's own id falls back to its name */
}
/** this login's own id (core.js cbMeId); an unknown own id on the owner's own page still reads as the owner's, never while acting for a client */
function bankStoreIsMine(by) {
  const me = (typeof cbMeId === 'function' && cbMeId()) || '';
  if (me) return String(me) === by;
  return !(typeof CBBooksActing !== 'undefined' && CBBooksActing.current());
}
/** the name of the client an adviser is acting for, '' when it has none; null when the person is not an adviser acting for a client */
function bankStoreAdviserClient() {
  if (typeof CBBooksActing === 'undefined' || !CBBooksActing.isAdviser()) return null;
  return (CBBooksActing.current().store || {}).name || '';
}
/** who made a line, for the posted feed: an adviser's own page reads "Pat Lee for <client>", the owner reads "Pat Lee, <firm>"; a row with no by_name keeps the plain name the api sent (made_by) */
function bankStoreMadeBy(row) {
  const name = (row && (row.by_name || row.made_by)) || '';
  if (!row || !row.by_name) return name;
  const client = bankStoreAdviserClient();
  if (client !== null) return txf('{name} for {client}', { name, client });
  return row.by_firm ? name + ', ' + row.by_firm : name;
}
/** the signer with the firm when an adviser made it: "Pat Lee, Bayside Bookkeeping - demo" */
function bankStoreSignerFull(item) {
  const who = bankStoreSigner(item);
  if (who && !(item && item.by_firm) && bankStoreIsShopName(who)) return who + ' ' + tx('(owner)'); /* R8-06: a company name is no preparer: the sign-off says it was the owner's seat, as every entry's "made by" does */
  return who && item && item.by_firm && item.by_firm !== who ? who + ', ' + item.by_firm : who; /* a firm that signs as itself is said once */
}
/** R7-14: when a sign-off was made — the day AND the time of day (an audit trail needs both), the server's stamp worded in the shop's zone; the day alone for a record whose stamp carries no time */
function bankStoreStamp(at) {
  const text = String(at || ''),
    time = text.indexOf('T') > 0 && typeof bkTime === 'function' ? bkTime(text) : '';
  return (time && typeof shopDay === 'function' ? shopDay(text) : bkDate(text.slice(0, 10))) + (time ? ' ' + time : ''); /* a moment's DAY is the shop's day (shopDay, the shop's zone), never the UTC cut: 04:58 am Sydney is the day before in UTC */
}
/** R8-06: is this name the shop's own? ONE test, CBBooksActing.isShopName (the client's name while acting, the session's, the signed-in token's): the Day book's "made by" asks the same */
function bankStoreIsShopName(name) {
  return typeof CBBooksActing !== 'undefined' && CBBooksActing.isShopName(name, '');
}
/** the sign-off of THIS statement's period, newest first, or null */
/** the SHOP's day of the moment a sign-off was saved (the one reader, CBShopTime.today): the UTC slice of the stamp read 28 Nov for a sign-off made at 00:06 on 29 Nov Sydney time (walk AU-R5) */
const bankStoreDayOf = (moment) => (moment && typeof CBShopTime !== 'undefined' ? CBShopTime.today(moment) : String(moment || '').slice(0, 10) /* utc-ok: the shop clock is not loaded */);
/** signed belongs to what was signed: the statement on the page was kept no later than the sign-off (cap-bank-home's one rule) */
const bankStoreSigns = (item) => {
  const shown = typeof BKST !== 'undefined' && BKST.data && typeof BANK_PAGE !== 'undefined' ? bkhKept(BKST.data).filter((file) => file.id === BANK_PAGE.fileId)[0] : null;
  const hash = bankStoreState.view && bankStoreState.view.file && bankStoreState.view.file.hash;
  return typeof bkhSignsFile !== 'function' || bkhSignsFile(item, shown && Object.assign({ hash }, shown));
};
const bankStoreSignedNow = () => {
  const view = bankStoreState.view;
  if (!view) return null;
  const hash = view.file && view.file.hash;
  /* R6-12: a sign-off holds the page's month when it is of the file shown, ends the same day, or spans the whole of it (a statement to 25 Sept inside a month signed to 30 Sept is signed) */
  return bankStoreState.statements.filter((item) => item.period_to && bankStoreSigns(item) && ((hash && item.file_hash === hash) || item.period_to === view.to || (view.to && view.from && item.period_to >= view.to && (item.period_from || item.period_to) <= view.from))).sort(bkhSignOffOrder)[0] || null; /* BANK HARD (29 Nov): the api's ONE order of sign-offs (cap-bank-home.js bkhSignOffOrder), never the list's own seq-DESC order: an old Oct-only sign-off made later must not beat the Oct-Nov 28 statement that ties */
};
/** W4-11: a month that IS signed off already holds the bank's closing balance on its record, so it is never asked for again; null when the page has no sign-off or its record holds none */
function bankStoreSignedClosing() {
  const signed = bankStoreSignedNow();
  return signed && signed.closing_bank_minor != null ? Number(signed.closing_bank_minor) : null;
}
/** R6-12: the SERVER's word that the books moved since this sign-off (signed_as_at line: stale, from the api re-reading the books at the period end); false when the page holds no such line. Never a web guess */
function bankStoreSignedStale() {
  const signed = bankStoreSignedNow();
  return !!(signed && bankStoreStaleNow(signed));
}
/** "Signed off by <name> on <date>", the one sentence the lines view and the statement both print; '' while the period is not signed */
function bankStoreSignedWords() {
  const item = bankStoreSignedNow();
  if (!item) return '';
  const who = bankStoreSignerFull(item),
    date = bankStoreStamp(item.at);
  const said = who && item.by_firm ? txf('Reconciled by {who} on {date}', { who, date }) /* W15-75: a bookkeeper signs as the preparer, the firm named; the owner or auditor reviews */
    : who ? txf('Signed off by {who} on {date}', { who, date }) : txf('Signed off on {date}', { date });
  return said + bankStoreOpenWords(item) + bankStoreMovedWords(item);
}
/** walk AU-R5: a stored sign-off never repeats a claim the live lines contradict. Lines still needing a decision NOW (the page holds them) are said first; a row signed before the count was kept says so. '' when clean. */
function bankStoreOpenWords(item) {
  const live = bankStoreOpenLines();
  if (live > 0) return ' · ' + txf(live === 1 ? '{n} statement line is not in your books yet' : '{n} statement lines are not in your books yet', { n: live });
  return item && item.open_lines == null && 'open_lines' in item ? ' · ' + tx('lines still open were not counted') : '';
}
/** W4-11: a sign-off record names the two balances it was signed on (as carried, never recomputed): "Bank A$1,000.00 · Books A$645.68 · "; '' for a record that carries neither */
function bankStoreBalancesWords(item) {
  if (item.closing_bank_minor == null || item.closing_books_minor == null) return '';
  return txf('Bank {a} · Books {b}', { a: bkMoney(item.closing_bank_minor, item.currency), b: bkMoney(item.closing_books_minor, item.currency) }) + ' · ';
}
/** R8 (AU R5 #1b): a sign-off row says "Tied" only while the server says the books still read what they read at sign-off; once signed_as_at says stale the row says so with the books' figure now (the server's, never added here) */
function bankStoreStaleNow(item) {
  const lines = (typeof BKST !== 'undefined' && BKST && BKST.data && BKST.data.signed_as_at && BKST.data.signed_as_at.accounts) || [],
    acct = String((bankStoreState.view || {}).acct || '');
  const own = (line) => acct && (String(line.code) === acct || String(line.account_id) === acct); /* no account on the page: no line is its own */
  return lines.filter((line) => line.stale === true && line.period_to === item.period_to && own(line))[0] || null;
}
/** R8-07: ' · the books have changed since: now <figure>' when the server says so, else '' (the sheet and the list say it the same way) */
function bankStoreMovedWords(item) {
  const moved = bankStoreStaleNow(item);
  return moved && moved.books_now_minor != null ? ' · ' + txf('the books have changed since: now {a}', { a: bkMoney(moved.books_now_minor, item.currency) }) : '';
}
/** the tail of a signed row: Tied, a difference, or the books-changed words */
function bankStoreRowTail(item) {
  const moved = bankStoreMovedWords(item);
  if (moved) return moved.slice(3);
  return CBBankTbLine.rowWords(item, { tx, txf, money: bkMoney }).words; /* bank4: the api's ONE status word, never the as-signed difference alone */
}
/** the signed statements, newest first, the first few */
function bankStoreSigned() {
  if (!bankStoreState.statements.length) return '';
  return (
    '<div class="pe-sub">' +
    bksE(tx('Signed off')) +
    '</div><div class="pe-rows" data-testid="bank-signed">' +
    bankStoreState.statements
      .slice(0, bankStoreState_SHOWN)
      .map((item) =>
        bksRow(
          'bank-signed-row',
          bankStoreStamp(item.at) + (bankStoreSignerFull(item) ? ' · ' + bankStoreSignerFull(item) : '') + ' · ' + tx('as at') + ' ' + bkDate(item.period_to),
          bankStoreBalancesWords(item) + bankStoreRowTail(item)
        )
      )
      .join('') +
    '</div>' +
    bksMore(bankStoreState.statements.length)
  );
}
/** the posted-not-accepted lines the log read named, the first few */
function bankStoreExceptions() {
  if (!bankStoreState.exceptions.length) return '';
  return (
    '<div class="pe-sub">' +
    bksE(tx('Posted from a bank line, not yet accepted')) +
    '</div><div class="pe-rows" data-testid="bank-exceptions">' +
    bankStoreState.exceptions
      .slice(0, bankStoreState_SHOWN)
      .map((item) => bksRow('bank-exception-row', txf('Entry {no}', { no: item.entry_no }) + ' · ' + bkDate(item.posting_date), bkMoney(item.amount_minor, item.currency)))
      .join('') +
    '</div>' +
    bksMore(bankStoreState.exceptions.length)
  );
}
/** the "✓ signed off …" line, drawn on every tab but the reconciliation's own; '' when nothing is signed */
function bankStoreSignedLine(signed) {
  if (!signed || bankStoreState.view.tab === 'brs') return '';
  const open = bankStoreOpenLines(); /* walk A06: never "signed off" over lines still unmatched on this page: said, in the same line */
  return '<span class="bk-signed" data-testid="bank-signed-line">' + (open ? '' : '✓ ') + bksE(signed) + bankStoreUnmatchedWords(open) + '</span>' + (typeof bkbActing === 'function' && bkbActing() ? ' <small data-testid="bank-flow-takeback">' + bksE(tx('Only the owner can take this back.')) + '</small>' : ''); /* what is in Suspense is not said here: the printed reconciliation keeps it */ /* FIN-142: a firm signs, only the owner takes back */
}
/**
 * SUSPENSE: a month signed with items parked in Suspense says so, in the server's own words ("Includes A$75.00 of unreconciled items in suspense (2900): 1 item, oldest 2026-10-02. Not yet classified; ..."),
 * under the signed line and on the reconciliation. Nothing is worked out here: the api reads the ledger as at the period end. '' when nothing of this account is parked. The server's sentence is shown as it is.
 */
function bankStoreCaveatHtml() {
  const caveat = bankStoreState.caveat, view = bankStoreState.view || {};
  if (!caveat || !caveat.words) return '';
  const cur = String(caveat.currency || view.currency || (typeof bkCur === 'function' ? bkCur() : '') || '').toUpperCase();
  if (typeof CBBankTbLine === 'undefined') return '<div class="pe-note bk-caveat" data-cbsid="BKS014-N30" data-testid="bank-signoff-caveat">' + bksE(caveat.words) + '</div>'; /* the page without the shared drawing says the server's words */
  return CBBankTbLine.caveatHtml(caveat, { money: bkMoney, tx: tx, txf: txf, esc: bksE, currency: cur, code: 'BKS014-N30', testid: 'bank-signoff-caveat' });
}
/** walk A06: ' · N lines still unmatched' after the signed words; '' when none are open */
function bankStoreUnmatchedWords(open) {
  return open ? ' · ' + bksE(txf(open === 1 ? '{n} line still unmatched' : '{n} lines still unmatched', { n: open })) : '';
}
const bksLeftWords = () => (typeof BANK_OTHERS !== 'undefined' && BANK_OTHERS.complete ? '{amount} is left that no open line explains' : '{amount} unexplained: explain the lines before signing off'); /* complete: the other statements' open lines are counted already */
const bksOpeningMissing = (difference) => (difference && typeof bankOpeningMissingWords === 'function' ? bankOpeningMissingWords(difference) : ''); /* the opening's own sentence, else '' */
/** RULEQ-4 (Athi 29 Nov 2026): a bank/books difference blocks the sign-off; these are its words, or '' when the month agrees. The api's own figure as carried (brs.difference_minor); the server refuses the same (409 BANK_SIGNOFF_DIFFERENCE). */
function bankStoreDifferenceWords() {
  const worked = bankStoreState.view && bankStoreState.view.brs,
    gap = worked && worked.ok ? Math.abs(Number(worked.difference_minor) || 0) : 0;
  const opening = bksOpeningMissing(gap); if (opening) return opening; /* no line open and the gap is the opening's own: say that, not "explain the lines" */
  return gap ? txf(bksLeftWords(), { amount: bkbFig(gap, String((bankStoreState.view.ledgerRaw || {}).currency || bkCur() || '').toUpperCase()) }) : '';
}
/** RULEQ-4: beside Add (a month that differs has lines still to add), the Sign off button GREYED with why; '' when the difference is nil, the seat reads only, or the record is not set up */
const bankStoreGreySign = (fig) => (fig && !fig.nil && !(typeof bkbReadOnly === 'function' && bkbReadOnly()) && bankStoreDifferenceWords() ? bankStoreSignButton() : '');
const bksOpenWords = (open) => (open === 1 ? tx('1 statement line is neither matched nor explained: match, add or explain it first') : txf('{n} statement lines are neither matched nor explained: match, add or explain them first', { n: open })); /* why Sign off is shut while statement lines are open */
/** the Sign off button's disabled attribute: why it cannot be pressed yet, or '' */
function bankStoreSignDisabled(notReady, signed) {
  if (notReady) return ' disabled title="' + bksE(tx('Signing off starts after the next update')) + '"';
  const differenceWords = bankStoreDifferenceWords();
  if (differenceWords) return ' disabled aria-disabled="true" title="' + bksE(differenceWords) + '"';
  if (signed && !bankStoreSignedStale()) return ' disabled title="' + bksE(tx('This month is already signed off')) + '"'; /* R6-12: a signed month is not offered again unless the books moved */
  if (bankStoreLinesUnread()) return ' disabled aria-disabled="true" title="' + bksE(bankStoreUnreadWords()) + '"';
  const unread = bankStoreMissingWords() || (typeof bankOtherWords === 'function' ? bankOtherWords() : ''); /* or another statement of the month still has lines (bank-signoff-other.js) */
  if (unread) return ' disabled aria-disabled="true" title="' + bksE(unread) + '"'; /* MSC-030: a listed line with no amount is not agreed, whatever the figures say */
  const open = bankStoreOpenLines();
  return open ? ' disabled title="' + bksE(bksOpenWords(open)) + '"' : '';
}
/** the signed line, the button and why it is greyed, as one block */
function bankStoreSignControl(signed, notReady) {
  return (
    bankStoreSignedLine(signed) +
    '<button data-cbsid="BKS014-B08" type="button" class="' + (signed ? 'act' : 'pri bk-primary') + '" data-testid="bank-signoff"' +
    bankStoreSignDisabled(notReady, signed) +
    ' onclick="bankStoreSignOff(this)">' +
    bksE(tx(signed ? 'Sign off again — the books changed since' : 'Sign off this reconciliation')) /* signed here means the books moved: the unmoved case returned above */ +
    '</button>' +
    (bankStoreDifferenceWords() && !notReady && !(typeof bankOpeningFacts === 'function' && bankOpeningFacts()) ? /* W-50: the opening question above says the mismatch; not again here */ '<span class="pe-note" data-testid="bank-signoff-why">' + bksE(bankStoreDifferenceWords()) + '</span>' : '') + (typeof bankSignExtraHtml === 'function' ? bankSignExtraHtml() : '')
  );
}
/** the Sign off button, drawn only when the difference is nil (the band asks for it then); greyed with the reason while the record is not set up. Its slot is repainted after a sign-off */
function bankStoreSignButton() {
  const worked = bankStoreState.view.brs;
  if (typeof bkbReadOnly === 'function' && bkbReadOnly()) return bankStoreSignedLine(bankStoreSignedWords()); /* W15-71: the sign-off is said, never offered */
  if (!worked || !worked.ok) return '';
  const notReady = bankStoreState.mode !== 'server',
    signed = bankStoreSignedWords();
  if (signed && !bankStoreSignedStale()) return bankStoreSignedLine(signed); /* R8 (AU R6 #12): a signed month the books have not moved since is not offered again (a greyed button is still an offer); re-opening it is the one way back (api #1503, web #873) */
  return bankStoreSignControl(signed, notReady);
}
/** the whole panel: the line, the signed list, the exceptions */
const bankStorePanel = () =>
  '<div id="bk_store" data-testid="bank-store"><div class="pe-note" id="bk_store_line" data-testid="bank-store-line" data-mode="' +
  bankStoreState.mode +
  '">' +
  bksE(bankStoreLine()) +
  '</div>' +
  bankStoreSigned() +
  bankStoreExceptions() +
  '</div>';
/** a step or an answer changed the line or the lists: redraw the panel where it is, nothing else */
function bankStorePaintLine() {
  if (typeof bhtSignedNow === 'function') bhtSignedNow(); /* the hub shows the sign-off at once (bank-hub-tabs.js) */
  const host = document.getElementById('bk_store'), slot = document.getElementById('bk_primary');
  const quiet = document.getElementById('bk_store_line');
  if (host) host.outerHTML = bankStorePanel();
  else if (quiet) {
    quiet.textContent = bankStoreLine();
    quiet.setAttribute('data-mode', bankStoreState.mode);
  }
  if (slot && typeof bankPrimaryHtml === 'function') slot.innerHTML = bankPrimaryHtml(bankFigures());
}
/** every action a line can have, in one list (the row's buttons and the flow's "Something else…" both read it) */
const bkbRowActions = (mayAct, askRight) => bkbRailActionsFor(askRight).concat(bkbBookActions(mayAct));
/** W-116b: Ask the party · Add missing · Note belong to the answer flow while the flow draws the line (one question per step); the row keeps its own buttons for the lines the flow does not draw */
const bkbFlowOwns = ['ask', 'add', 'note', 'paystaff'];
const bkbFoldIntoFlow = (item) =>
  bkbFlowOwns.indexOf(item.id) < 0 ? item : Object.assign({}, item, { when: (row) => !(BANK_PAGE.ui && row.item && BANK_PAGE.ui.flowDraws(row.item, row.result)) && (!item.when || item.when(row)) });
/** a line's actions by name (the ones its row would show, with the server's reason when one is held), by the line's key in the answers controller: the flow's own unless a page names others */
function bkbLineActions(key, wanted = bkbFlowOwns) {
  const raw = bkbRawOfKey(key);
  if (!raw || bkbReadOnly()) return [];
  const mayAct = bkbMayAct() && !bkbSeatNoPost(), askRight = bkbAskRight();
  return bkbRowActions(mayAct, askRight)
    .filter((item) => wanted.indexOf(item.id) >= 0 && (!item.when || item.when(raw)))
    .map((item) => ({ id: item.id, label: tx(item.label), tid: item.tid, why: item.why ? item.why(raw) : '' }));
}
/** a flow action pressed: the same function the row's button ran */
function bkbLineAct(key, id) {
  const raw = bkbRawOfKey(key), found = raw && bkbRowActions(true, { ok: true }).filter((item) => item.id === id)[0];
  if (found) found.run(raw);
}
/** the statement row (raw) of an answers key */
const bkbRawOfKey = (key) => BANK_PAGE.rows.filter((found) => { const item = typeof bkshItemOf === 'function' ? bkshItemOf(found) : null; return item && item.key === key; })[0] || null;
/** may this seat ask a party about a line: the server's answer, or "after an update" until the rail has answered (the one place the sentence is written) */
const bkbAskRight = () => (BANK_PAGE.rail && BANK_PAGE.rail.may && BANK_PAGE.rail.may.ask) || { ok: false, say: tx('Asking starts after an update') };
