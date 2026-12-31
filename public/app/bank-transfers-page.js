/* app/bank-transfers-page.js — TRANSFERS BETWEEN OWN ACCOUNTS, under Bank (requirement 5 step 1; drawing firm-transfers.html accepted by the owner).
 * ID        BKS038
 * OWNS      bxtView(body) (the view 'banktransfers') · bxtRead · bxtDraw · bxtSend (the press) · bxtRefuse ("It is not a transfer", and taking it back)
 * CALLED BY accounts-page-views.js (BK.views.banktransfers)
 * FLOW      GET /bank/transfers + the kept statement files of each own bank account + the posted bank lines + what waits for the owner → bank-transfers-pair rows → figures that filter, the list → tick or open → Post → POST /bank/transfers/accept → read again
 * ⭐ "IT IS NOT A TRANSFER" is one mark of the ONE bank log (POST /bank/marks, key 'not-transfer:<out ref>|<in ref>', how not_transfer; taken back with how transfer_again; newest wins). No list of its own; no entry, no claim on either line.
 * ⭐ ONE AMOUNT FORM: grouped figures, the money once in the column head. A count never stands beside an amount.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (what is ticked here is posted)
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksBankTransfers: { m: 'GET', p: '/api/books/bank/transfers' }, booksBankTransfersAccept: { m: 'POST', p: '/api/books/bank/transfers/accept', idem: 'attempt' } });

const TRANSFERS_SCREEN = { rows: [], names: {}, currency: '', from: '', to: '', back: 4, tab: 'all', find: '', ticks: new Set(), busy: false, said: '', body: null };
/** one side only: two different things to do. The other account's statement covers the day → wait; none does → add it */
const bxtStateKey = (one) => (one.state === 'one' && !one.elsewhere && !bxtCovered(CBBankTransfersPair.lacks(one), one.date) ? 'missing' : one.state);
/** the kept statement of this account that covers the day (the latest one), or undefined */
const bxtCovered = (code, day) => (TRANSFERS_SCREEN.covered || []).filter((file) => file.code === code && file.from <= day && file.to >= day).sort((a, b) => String(b.to).localeCompare(String(a.to)))[0];

/** an amount as the page writes it; nothing for none */
const bxtFigure = (minor) => (minor ? CBUiMoney.groupedText(minor, TRANSFERS_SCREEN.currency) : '');
/** an account's own name, else its code */
const bxtName = (code) => (code ? TRANSFERS_SCREEN.names[code] || code : tx('Not known'));
/** the first day read: the months back from the last */
const bxtFrom = (to) => {
  const [year, month] = String(to).split('-').map(Number), first = new Date(Date.UTC(year, month - 1 - TRANSFERS_SCREEN.back, 1));
  return first.toISOString().slice(0, 10);
};
/** the lines of one account from its kept statement files of the period; the key of each is the same the Bank page makes (the statement's own number, else the account) */
async function bxtLines(account, files, engine) {
  const byRef = new Map();
  for (const file of files.filter((one) => one.account_id === account.account_id && one.period_from <= TRANSFERS_SCREEN.to && one.period_to >= TRANSFERS_SCREEN.from)) { /* sum-ok: days compared, no money */
    const res = await bkstFetchFile(file.id, 'read');
    if (!res.ok) continue;
    const read = CBBankPreviewCheck.parse(CBBankRecon, await res.text(), { format: 'auto', preset: blPresetFor(bkhPage(), TRANSFERS_SCREEN.box, account.code), mapping: blMappingFor(bkhPage(), TRANSFERS_SCREEN.box, account.code), country: bkbCountry() });
    if (!read || !read.ok) continue;
    const refs = engine.project.refsOf(read.lines, String(read.account ? account.code : account.account_id), read.lines);
    read.lines.forEach((line, at) => {
      const out = line.debit_minor > 0; /* sum-ok: a zero test: did the money go out */
      if (line.date >= TRANSFERS_SCREEN.from && refs[at]) byRef.set(refs[at], { ref: refs[at], date: line.date, amount_minor: out ? line.debit_minor : line.credit_minor, out, words: String(line.narration || '') }); /* sum-ok: days compared, no money */
    });
  }
  return Array.from(byRef.values());
}
/** one account's log, every page of its marks: a refusal made long ago still holds */
async function bxtLog(code) {
  const query = { account: code, from: TRANSFERS_SCREEN.from, to: TRANSFERS_SCREEN.to, marks_limit: BANK_STORE_MARKS }, marks = [];
  let posted = [], before;
  do {
    const log = (await api('booksBankLog', { query: before ? Object.assign({ marks_before: before }, query) : query, fresh: true })) || {};
    if (!before) posted = log.posted || [];
    marks.push(...(log.marks || []));
    before = log.marks_next;
  } while (before);
  return { posted, marks };
}
/** by account: the lines already posted, and the pairs a person said are not a transfer (the newest word on each stands) */
async function bxtKept(accounts) {
  const posted = [], marks = [], entries = {};
  for (const account of accounts) {
    const log = await bxtLog(account.code);
    log.posted.forEach((one) => { posted.push(one.ref); entries[one.ref] = one; });
    marks.push(...log.marks);
  }
  return { posted, entries, refused: CBBankTransfersPair.kept(marks) };
}
/** the code of the other own account a line's own words name, or '' */
function bxtNamed(accounts) {
  const known = accounts.map((one) => ({ code: one.code, name: one.name, last4: String((bkbLoad('acctdetails:' + one.code, {}) || {}).last4 || '') }));
  return (line) => {
    const hit = boTransferHints([{ narration: line.words }], known, line.code)[0];
    return hit ? (known.filter((one) => (one.name || String(one.code)) === hit.account)[0] || {}).code || '' : '';
  };
}
/** where each side that reads as missing was posted: the entry's day in the Day book, its ledger that is no bank account; unread, the entry's number is said */
async function bxtWhereAll(entries) {
  for (const row of TRANSFERS_SCREEN.rows.filter((one) => one.elsewhere)) await bxtWhere(row.elsewhere, entries[row.elsewhere.ref] || {});
}
async function bxtWhere(found, entry) {
  found.entry_no = entry.entry_no || '';
  found.posting_date = entry.posting_date || found.date;
  found.ledger = await bxtLedgerOf(found.posting_date, found.entry_no);
}
/** the ledger of an entry that is no bank account; a failed read is said on the page */
async function bxtLedgerOf(postedOn, entryNo) {
  const banks = new Set(TRANSFERS_SCREEN.accounts.map((one) => one.code));
  try {
    const book = await api('booksDaybook', { query: { from: postedOn, to: postedOn } });
    const made = ((book && book.entries) || []).filter((one) => one.entry_no === entryNo)[0];
    return ((made && made.lines) || []).filter((one) => !banks.has(one.code))[0] || null;
  } catch (failure) {
    TRANSFERS_SCREEN.said = cbRefusalSaid(failure, tx('Could not read where it was posted.'));
    bkQuiet('bank-transfer-where', failure);
    return null;
  }
}
/** everything the page shows, read once: moves, statements, posted and waiting lines */
async function bxtRead() {
  TRANSFERS_SCREEN.to = bkToday();
  TRANSFERS_SCREEN.from = bxtFrom(TRANSFERS_SCREEN.to);
  const moves = await api('booksBankTransfers', { query: { from: TRANSFERS_SCREEN.from, to: TRANSFERS_SCREEN.to }, fresh: true });
  if (!Array.isArray(moves && moves.accounts)) throw new Error(tx('The transfers could not be read: the answer named no bank accounts.'));
  const box = await api('booksStmtList', { query: { accounts: moves.accounts.map((one) => one.code).join(','), months: 6, to: TRANSFERS_SCREEN.to.slice(0, 7), limit: 100 }, fresh: true });
  const accounts = (box.accounts || []).filter((one) => moves.accounts.some((mine) => mine.code === one.code));
  TRANSFERS_SCREEN.box = box;
  TRANSFERS_SCREEN.currency = String(bkCur() || '').toUpperCase();
  TRANSFERS_SCREEN.names = {};
  moves.accounts.forEach((one) => { TRANSFERS_SCREEN.names[one.code] = one.name; });
  const engine = bkshEngine();
  for (const account of accounts) account.lines = engine ? await bxtLines(account, box.files || [], engine) : [];
  await CBBankWaiting.load();
  const kept = await bxtKept(accounts);
  TRANSFERS_SCREEN.rows = CBBankTransfersPair.rows({ currency: TRANSFERS_SCREEN.currency, accounts, moves: moves.moves, posted: kept.posted, refused: kept.refused, waiting: (ref) => CBBankWaiting.holdsRef(ref), namedIn: bxtNamed(moves.accounts) });
  TRANSFERS_SCREEN.accounts = moves.accounts;
  await bxtWhereAll(kept.entries);
  await bxtUnreadList(moves, accounts);
  TRANSFERS_SCREEN.more = moves.more;
  TRANSFERS_SCREEN.covered = (box.files || []).map((file) => ({ id: file.id, account_id: file.account_id, code: (accounts.filter((one) => one.account_id === file.account_id)[0] || {}).code, from: file.period_from, to: file.period_to }));
}
/** the chart, for which ledger is a bank account; unread, a clearing ledger is named in the note as before */
async function bxtChart() {
  try {
    bkhPage().accts = ((await api('booksAccounts')) || {}).accounts || [];
  } catch (failure) {
    TRANSFERS_SCREEN.said = cbRefusalSaid(failure, tx('Could not read the accounts.'));
    bkQuiet('bank-transfer-chart', failure);
  }
}
/** the bank accounts with no statement read: a clearing ledger is no bank account and is not named */
async function bxtUnreadList(moves, accounts) {
  if (!(bkhPage().accts || []).length) await bxtChart();
  TRANSFERS_SCREEN.unread = moves.accounts.filter((mine) => mine.statement_asked !== false && !bkhClearingLedger(mine) && !accounts.some((one) => one.code === mine.code && one.lines.length)).map((one) => one.name);
}
/** an account with no statement read here shows as "one side only": said, so that nobody takes it for money that has not arrived */
const bxtUnread = () => ((TRANSFERS_SCREEN.unread || []).length ? '<p class="pe-note" data-testid="bxt-unread">' + esc(txf('No statement for: {names}', { names: TRANSFERS_SCREEN.unread.join(', ') })) + '</p>' : '');
/** the figures of the page, each with the rows it stands for; one with no rows is not shown, but for the first two */
const BXT_FIGS = [['all', 'All', (one) => one.state !== 'refused'], ['open', 'ready to post', (one) => CBBankTransfersPair.tickable(one)], ['wait', 'other side missing', (one) => one.state === 'one'], ['waits', 'waits for the owner', (one) => one.state === 'waits'], ['done', 'in your books', (one) => one.state === 'books'], ['refused', 'not a transfer', (one) => one.state === 'refused']];
const bxtFig = (key) => BXT_FIGS.filter((one) => one[0] === key)[0];
const bxtSum = (rows, pick) => bxtFigure(CBUiMoney.sumMinor(rows.map(pick), TRANSFERS_SCREEN.currency)) || '0.00';
/** the rows the list shows: the chosen figure's, narrowed by Find */
function bxtShown() {
  const find = TRANSFERS_SCREEN.find.trim().toLowerCase();
  return TRANSFERS_SCREEN.rows.filter(bxtFig(TRANSFERS_SCREEN.tab)[2]).filter((one) => !find || [bkDate(one.date), bxtName(one.from), bxtName(one.to), bxtFigure(one.amount_minor), one.entry_no].join(' ').toLowerCase().includes(find));
}
const bxtFee = (one) => (one.state === 'fee' ? CBUiMoney.sumMinor([one.amount_minor, -one.arrived_minor], TRANSFERS_SCREEN.currency) : 0);
/** where a transfer stands, in the colour of what is left to do */
function bxtStands(one) {
  const fee = bxtFee(one);
  if (CBBankTransfersPair.tickable(one)) return '<span class="cbpt-good">' + esc(one.state === 'join' ? tx('In your books, other line found') : tx('Both sides found, ready to post')) + '</span>' + (fee ? ' <b data-testid="bxt-fee">· ' + esc(txf('fee {amount}', { amount: bxtFigure(fee) })) + '</b>' : '');
  if (one.state === 'one') return '<span class="cbpt-warn">' + esc(bxtOneStands(one)) + '</span>';
  const words = { waits: tx('Waits for the owner'), refused: tx('Not between my accounts') };
  return '<span class="cbpt-soft">' + esc(words[one.state] || tx('In your books')) + '</span>';
}
/** where a move with one side stands, naming the account that does not show it */
function bxtOneStands(one) {
  if (one.elsewhere) return txf('Posted to {ledger}', { ledger: bxtWhereName(one) });
  if (one.arrived || one.arrived_minor || bxtStateKey(one) === 'missing') return txf('Not found in {account}', { account: bxtName(CBBankTransfersPair.lacks(one)) });
  return tx('On the way');
}
/** the ledger the missing side's line went to, else its entry */
const bxtWhereName = (one) => (one.elsewhere.ledger && one.elsewhere.ledger.name) || txf('entry {no}', { no: one.elsewhere.entry_no });
/** the one sentence on top of an opened move with one side: what we have, and what we cannot find */
function bxtSentence(one) {
  if (!bxtHalfSeen(one)) return '';
  const has = bxtHas(one);
  return '<p class="bxt-is" data-testid="bxt-is"><b>' + esc(txf(has.came ? '{amount} came into {account} on {date}.' : '{amount} left {account} on {date}.', has) + ' ' + bxtCannot(one, has)) + '</b></p>';
}
/** a move not yet in the books with only one side seen; one that waits for the owner may have both */
const bxtHalfSeen = (one) => !!(one.from && one.to) && (one.state === 'one' || (one.state === 'waits' && !one.arrived));
/** the words of the side we have */
function bxtHas(one) {
  const lacks = CBBankTransfersPair.lacks(one), came = lacks === one.from;
  return { came, amount: bxtFigure((came && one.arrived_minor) || one.amount_minor), account: bxtName(came ? one.to : one.from), date: bkDate((came && one.arrived) || one.date), other: bxtName(lacks) };
}
function bxtCannot(one, has) {
  if (one.elsewhere) return txf('In {other} it is already posted to {ledger}.', Object.assign({ ledger: bxtWhereName(one) }, has));
  return txf(has.came ? 'We cannot find it leaving {other}.' : 'We cannot find it arriving in {other}.', has);
}
function bxtRowHtml(one, at) {
  const tick = bxtMayAccept() && CBBankTransfersPair.tickable(one);
  const named = (code) => '<span class="bxt-n" title="' + esc(bxtName(code)) + '">' + esc(bxtName(code)) + '</span>';
  return '<tr class="cbpt-r' + (at % 2 ? ' z' : '') + '" data-testid="bxt-row" data-id="' + esc(one.id) + '" onclick="bxtRowPress(event, this)"><td class="bxt-d">' + esc(bkDate(one.date)) + '</td>' +
    '<td class="bxt-k">' + (tick ? '<input type="checkbox" data-cbsid="CMP005" data-testid="bxt-tick" aria-label="' + esc(tx('Choose')) + '"' + (TRANSFERS_SCREEN.ticks.has(one.id) ? ' checked' : '') + ' onchange="bxtTick(this)">' : '') + '</td>' +
    '<td class="bxt-w">' + named(one.from) + ' <span class="cbpt-soft">→</span> ' + named(one.to) + '</td><td class="r">' + esc(bxtFigure(one.amount_minor)) + '</td><td class="bxt-st">' + bxtStands(one) + '</td></tr>';
}
/** the opened transfer: what it is in one sentence, both sides beside each other, then what can be done */
function bxtInside(one) {
  const missing = one.state === 'one', ready = CBBankTransfersPair.tickable(one);
  const left = bxtSide(one, txf('Left {account}', { account: bxtName(one.from) }), bxtLeftDay(one, missing), one.amount_minor, one.from);
  const came = bxtSide(one, txf('Came into {account}', { account: bxtName(one.to) }), one.state === 'books' && !one.arrived ? one.date : one.arrived, one.arrived_minor || one.amount_minor, one.to);
  return bxtSentence(one) + '<div class="cbpt-two">' + left + came + '</div>' + (ready ? bxtFeeTax([one]) : '') + '<div class="cbpt-act">' + bxtActHtml(one, ready, missing) + '</div>';
}
/** one side of it: the day and amount of its line, the line posted elsewhere, or why none is shown */
function bxtSide(one, head, seenOn, minor, code) {
  const posted = !seenOn && one.elsewhere && code === CBBankTransfersPair.lacks(one) ? one.elsewhere : null;
  const shown = posted ? esc(bkDate(posted.date) + ' · ' + bxtFigure(posted.amount_minor)) : seenOn && esc(bkDate(seenOn) + ' · ' + bxtFigure(minor));
  return '<div><h4>' + esc(head) + '</h4>' + (shown || '<span class="cbpt-warn">' + esc(bxtNotOn(code, one.date)) + '</span>') + '</div>';
}
/** why a side shows no line: the statement kept for those days does not have it, or none is kept */
function bxtNotOn(code, day) {
  const file = bxtCovered(code, day);
  return file ? txf('Not on the statement of {from} to {to}', { from: bkDate(file.from), to: bkDate(file.to) }) : tx('Not on a statement we have');
}
/** the day money left, '' when the statement that would show it is not held */
function bxtLeftDay(one, missing) {
  if (one.state === 'refused') return one.out ? one.out.date : '';
  if (!missing) return one.date;
  return !one.from || one.arrived ? '' : one.date;
}
/** one press of a transfer's box */
function bxtButton(testid, words, press, of, main) {
  return '<button type="button" data-cbsid="CMP005" class="btn' + (main ? ' pri' : '') + '" data-testid="' + testid + '" data-press="' + press + '" data-of="' + esc(of) + '" onclick="bxtPress(this)">' + esc(words) + '</button>';
}
/** a press on such a button: only one of these, each named here (a press not named does nothing: walk-r12 reads the list) */
function bxtPress(button) {
  const ways = { bxtAddStatement, bxtUndo, bxtPostOne, bxtNot, bxtAgain, bxtOpenStatement, bxtOpenLedger };
  return ways[button.dataset.press](button.dataset.of);
}
/** what can be done with a transfer: post it, open or add the statement for the missing side, undo it, or its entry number; a proposal can also be refused, and a refusal taken back */
function bxtActHtml(move, ready, missing) {
  const no = bxtNotHtml(move);
  if (move.state === 'refused') return bxtMayAccept() ? bxtButton('bxt-again', tx('It is a transfer after all'), 'bxtAgain', move.id) : '';
  if (ready && bxtMayAccept()) return bxtPostHtml(move) + no;
  if (missing) return bxtMissingHtml(move) + no;
  return bxtBookedHtml(move);
}
/** a proposal can be refused; a move already in the books is not a proposal */
function bxtNotHtml(move) {
  if (!move.not || move.state === 'refused' || move.entry_no || !bxtMayAccept()) return '';
  const after = move.not[0] && move.not[1] ? tx('Each line then goes back to the Bank page to be answered there. Nothing is posted.') : tx('It then goes back to the Bank page to be answered there. Nothing is posted.');
  return bxtButton('bxt-not', tx('Not between my accounts'), 'bxtNot', move.id) + '<span class="cbpt-soft" data-testid="bxt-not-then">' + esc(after) + '</span>';
}
/** a move in the books: its entry number, with Undo where the one entry holds both sides */
function bxtBookedHtml(move) {
  if (move.entry_no && move.same_entry) return bxtButton('bxt-undo', tx('Undo'), 'bxtUndo', move.id) + '<span class="cbpt-soft">' + esc(move.entry_no) + '</span>';
  return '<span class="cbpt-soft">' + esc(move.entry_no || '') + '</span>';
}
/** the side with no line yet: see where it was posted, else look in its statement where the day is covered, else add it */
function bxtMissingHtml(move) {
  const lacks = CBBankTransfersPair.lacks(move), where = move.elsewhere && move.elsewhere.ledger;
  if (where) return bxtButton('bxt-open-ledger', txf('Open {ledger}', { ledger: where.name }), 'bxtOpenLedger', move.id);
  if (bxtCovered(lacks, move.date)) return bxtButton('bxt-open-statement', txf('Look in the {account} statement', { account: bxtName(lacks) }), 'bxtOpenStatement', move.id);
  return bxtButton('bxt-add-statement', txf('Add the statement of {account}', { account: bxtName(lacks) }), 'bxtAddStatement', lacks);
}
/** the ledger's own window on the day the line was posted; its file comes late, a failure to load is said on the page */
async function bxtOpenLedger(id) {
  const found = bxtById(id).elsewhere;
  try {
    if (!window.CBLedgerWindow) await CBLate.file('books-ledger-window.js', 'CBLedgerWindow');
    window.CBLedgerWindow.open(found.ledger.code, found.posting_date, found.posting_date);
  } catch (failure) {
    bkQuiet('bank-transfer-ledger', failure);
    TRANSFERS_SCREEN.said = tx('Could not open the ledger. Reload the page.');
    bxtDraw();
  }
}
/** Post, with what the one entry will be */
function bxtPostHtml(one) {
  const fee = bxtFee(one);
  return bxtButton('bxt-post-one', tx('Post'), 'bxtPostOne', one.id, true) + '<span class="cbpt-soft">' + esc(fee ? txf('The bank kept {amount}: it goes to bank fees.', { amount: bxtFigure(fee) }) : tx('One entry. No income, no expense, no tax.')) + '</span>';
}
const bxtById = (id) => TRANSFERS_SCREEN.rows.filter((one) => one.id === id)[0];
function bxtRowPress(event, line) {
  if (event.target.closest('input,button:not([data-cbo-press])')) return;
  const open = TRANSFERS_SCREEN.body.querySelector('tr.cbo-head');
  if (open && open !== line) CBOpenBox.close(open);
  CBOpenBox.toggle(line, bxtInside(bxtById(line.dataset.id)));
  CBOpenBox.reveal(line);
}
/** the ticked rows that can be posted */
const bxtTicked = () => TRANSFERS_SCREEN.rows.filter((one) => TRANSFERS_SCREEN.ticks.has(one.id) && CBBankTransfersPair.tickable(one));
function bxtTick(box) {
  const id = box.closest('tr').dataset.id;
  if (box.checked) TRANSFERS_SCREEN.ticks.add(id); else TRANSFERS_SCREEN.ticks.delete(id);
  bxtPostPaint();
}
/** the green button at the top right: shown only with a tick, saying how many and how much */
function bxtPostPaint() {
  const button = document.querySelector('[data-testid=bxt-post]'), ticked = bxtTicked();
  if (!button) return;
  button.hidden = !ticked.length;
  button.textContent = txf('Post {n} · {amount}', { n: ticked.length, amount: bxtSum(ticked, (one) => (one.state === 'join' ? 0 : one.amount_minor)) });
}
const bxtPostOne = (id) => bxtSend([bxtById(id)]);
const bxtNot = (id) => bxtRefuse(bxtById(id), 'not_transfer');
const bxtAgain = (id) => bxtRefuse(bxtById(id), 'transfer_again');
/** the person's word on a proposal, kept in the bank log of the account whose line it is; then the page is read again */
async function bxtRefuse(move, verdict) {
  if (!move || TRANSFERS_SCREEN.busy) return;
  TRANSFERS_SCREEN.busy = true;
  try {
    const mark = { act: 'undo', how: verdict, key: CBBankTransfersPair.key(move.not) };
    /* kept on each account whose line it names, so that each one's Bank page knows it */
    for (const account of [move.not[0] && move.from, move.not[1] && move.to].filter(Boolean)) await api('booksBankMarks', { body: { account, marks: [mark] } });
    TRANSFERS_SCREEN.said = verdict === 'not_transfer' ? tx('Kept: not between your accounts. Each line stays on the Bank page to be answered.') : '';
    TRANSFERS_SCREEN.ticks.clear();
  } catch (failure) {
    TRANSFERS_SCREEN.said = cbRefusalSaid(failure, tx('Could not keep that. Nothing was changed.'));
    bkQuiet('bank-not-transfer', failure);
  } finally {
    TRANSFERS_SCREEN.busy = false;
  }
  await bxtView(TRANSFERS_SCREEN.body);
}
/** a question the books ask about a move: it stands on the row under that move, never in a window */
function bxtAskRow(ref, html) {
  const line = [...document.querySelectorAll('[data-testid=bxt-row]')].filter((one) => one.dataset.id === String(ref))[0];
  if (!line) return false;
  line.insertAdjacentHTML('afterend', '<tr class="bxt-ask" data-testid="bxt-ask-row"><td colspan="5">' + html + '</td></tr>');
  return true;
}
function bxtAskGone() {
  document.querySelectorAll('tr.bxt-ask').forEach((row) => row.remove());
}
function bxtAddStatement(code) {
  bkhPage().acct = code;
  location.hash = '#bank/add';
}
/** the kept statement that should show the missing side, opened on the Bank's one screen */
function bxtOpenStatement(id) {
  const one = bxtById(id), code = CBBankTransfersPair.lacks(one), file = bxtCovered(code, one.date), month = one.date.slice(0, 7);
  BANK_ONE.chosen = { key: file.account_id + '/' + month, id: file.id };
  location.hash = '#bank-one/' + encodeURIComponent(code) + '/' + month;
}
/** the entry taken back through the one reversal door (its own reason and day), then the page read again */
function bxtUndo(id) {
  const one = bxtById(id);
  enReverse(one.same_entry, one.entry_no, false, () => { TRANSFERS_SCREEN.said = ''; bxtView(TRANSFERS_SCREEN.body); });
}
/** Accept is offered only to a seat the server will take it from: the Bank page's own two answers (may this seat act; does an acting firm post straight) */
const bxtMayAccept = () => !(typeof bkbReadOnly === 'function' && bkbReadOnly()) && !(typeof bkbMayAct === 'function' && !bkbMayAct()) && !(typeof bkbActRefusal === 'function' && bkbActRefusal());
/** a firm that may not post here is told why the page offers it no Accept */
function bxtNotYours() {
  if (typeof bkbActing !== 'function' || !bkbActing() || !bkbActRefusal()) return '';
  return '<p class="pe-note" data-testid="bxt-owner-waits">' + esc(CBBooksActing.proposes() ? tx('Waits for the owner: the owner accepts transfers on this page.') : bkbActRefusal()) + '</p>';
}
/** what the page has to say beside its list: only what is so today, each on one line */
function bxtNotes() {
  return bxtNotYours() + bxtUnread() + (TRANSFERS_SCREEN.said ? '<p class="pe-note" role="status" data-testid="bxt-said">' + esc(TRANSFERS_SCREEN.said) + '</p>' : '') + (TRANSFERS_SCREEN.more ? '<p class="pe-bad">' + esc(tx('More moves than one page holds. Only the first are shown.')) + '</p>' : '');
}
/** the page: the one top (CBPageTop), the figures, the list */
function bxtDraw() {
  const body = TRANSFERS_SCREEN.body, several = TRANSFERS_SCREEN.accounts.length > 1;
  if (!body.querySelector('.cbpt')) { TRANSFERS_SCREEN.find = ''; TRANSFERS_SCREEN.tab = 'all'; }
  const page = CBPageTop.draw(body, { id: 'bxt', large: tx('Transfers'), find: { said: tx('Find an account or amount'), value: TRANSFERS_SCREEN.find, typed: (value) => { TRANSFERS_SCREEN.find = value; bxtDraw(); } },
    menus: [{ key: 'period', label: tx('Dates'), value: String(TRANSFERS_SCREEN.back), options: [['0', tx('This month')], ['4', tx('Last 5 months')], ['11', tx('Last 12 months')]], testid: 'bxt-period', plain: true }],
    pick: (key, value) => { TRANSFERS_SCREEN.back = Number(value); body.innerHTML = ''; bxtView(body); }, add: { words: tx('Post'), testid: 'bxt-post', hidden: true, press: () => bxtSend(bxtTicked()) } });
  if (!several) {
    page.list.innerHTML = '<p class="pe-note" style="padding:16px" data-testid="bxt-one">' + esc(tx('A transfer needs two bank accounts of the business. These books have one.')) + '</p>';
    return;
  }
  const figs = BXT_FIGS.map(([key, words, mine], at) => ({ key, words: tx(words), rows: TRANSFERS_SCREEN.rows.filter(mine), at })).filter((one) => one.at < 2 || one.rows.length || one.key === TRANSFERS_SCREEN.tab);
  CBPageTop.figures(page.figures, figs.map((one) => ({ key: one.key, n: one.rows.length, words: one.words, amount: bxtSum(one.rows, (row) => row.amount_minor) })), TRANSFERS_SCREEN.tab, (key) => { TRANSFERS_SCREEN.tab = key; bxtDraw(); });
  const rows = bxtShown(), notes = bxtNotes();
  page.list.innerHTML = (notes ? '<div class="cbpt-notes">' + notes + '</div>' : '') + (rows.length
    ? '<table class="cbpt-tb bxt-tb" data-testid="bxt-list">' + '<thead><tr><th>' + esc(tx('Date')) + ' ↓</th><th></th><th>' + esc(tx('From')) + ' → ' + esc(tx('To')) + '</th><th class="r">' + esc(txf('Amount, {currency}', { currency: TRANSFERS_SCREEN.currency })) + '</th><th>' + esc(tx('Where it stands')) + '</th></tr></thead><tbody>' + rows.map(bxtRowHtml).join('') + '</tbody></table>'
    : '<p class="pe-note" style="padding:16px">' + esc(TRANSFERS_SCREEN.rows.length ? tx('Nothing here.') : tx('No transfer between your own accounts in these days')) + '</p>');
  bxtPostPaint();
}
/** read, then draw; a failed read is said */
async function bxtView(body) {
  TRANSFERS_SCREEN.body = body;
  try {
    await bxtRead();
  } catch (failure) {
    body.innerHTML = '<div class="pe-bad" data-testid="bxt-failed">' + bkErr(failure) + '</div><button type="button" class="btn" data-cbsid="CMP009" data-testid="bxt-again">' + esc(tx('Try again')) + '</button>';
    body.querySelector('[data-testid="bxt-again"]').onclick = () => bxtView(body);
    return;
  }
  bxtDraw();
}
/** where a fee is ticked: no tax on it is claimed from here, said with the country's own word for the tax, as the Bank page says it */
function bxtFeeTax(ticked) {
  if (!ticked.some((one) => one.state === 'fee')) return '';
  const meta = typeof CBCountries !== 'undefined' && CBCountries.meta && CBCountries.meta(bkbCountry());
  const tax = (meta && meta.words && meta.words.taxName) || 'tax';
  return '<p class="pe-note" data-testid="bxt-fee-tax">' + esc(txf('The fee is recorded with No {tax}. If there is {tax} on it, record that line on the Bank page.', { tax })) + '</p>';
}
/** what the server did, in words; a refusal keeps its own */
function bxtSaid(reply, ticked) {
  const parts = [txf('{done} of {ticked} ticked recorded.', { done: (reply.done || []).length, ticked })];
  if ((reply.held || []).length) parts.push(txf('{n} waiting for the owner to approve: nothing posted for these yet.', { n: reply.held.length }));
  [...new Set((reply.refused || []).map((one) => one.why))].forEach((why) => parts.push(why));
  return parts.join(' ');
}
/** the press: sent in parts, what happened is said, the page read again. No second question: Undo stands in the opened line */
async function bxtSend(ticked) {
  if (!ticked.length || TRANSFERS_SCREEN.busy) return;
  TRANSFERS_SCREEN.busy = true;
  try {
    const post = (pairs) => api('booksBankTransfersAccept', { body: { currency: TRANSFERS_SCREEN.currency, pairs } });
    const made = ticked.map(CBBankTransfersPair.pair), idOf = new Map(made.map((pair, at) => [pair, ticked[at].id]));
    const send = typeof bktPairs === 'function' ? (part) => bktPairs(post, part, (pair) => idOf.get(pair)) : post;
    TRANSFERS_SCREEN.said = bxtSaid(await CBBankTransfersPair.sendInParts(made, CBBankPreviewPost.BATCH_MAX, send), ticked.length); /* one request takes the Bank Add's own BATCH_MAX */
  } finally {
    TRANSFERS_SCREEN.busy = false;
  }
  TRANSFERS_SCREEN.ticks.clear();
  if (CBBankWaiting.reset) CBBankWaiting.reset();
  await bxtView(TRANSFERS_SCREEN.body);
}
