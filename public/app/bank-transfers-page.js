/* app/bank-transfers-page.js — TRANSFERS BETWEEN OWN ACCOUNTS, under Bank (requirement 5 step 1; drawing firm-transfers.html accepted by the owner).
 * ID        BKS038
 * OWNS      bxtView(body) (the view 'banktransfers') · bxtRead · bxtDraw · bxtSend (the press)
 * CALLED BY accounts-page-views.js (BK.views.banktransfers)
 * FLOW      GET /bank/transfers + the kept statement files of each own bank account + the posted bank lines + what waits for the owner → bank-transfers-pair rows → figures that filter, the list → tick or open → Post → POST /bank/transfers/accept → read again
 * ⭐ ONE AMOUNT FORM: grouped figures, the money once in the column head. A count never stands beside an amount.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (what is ticked here is posted)
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksBankTransfers: { m: 'GET', p: '/api/books/bank/transfers' }, booksBankTransfersAccept: { m: 'POST', p: '/api/books/bank/transfers/accept', idem: 'attempt' } });

const TRANSFERS_SCREEN = { rows: [], names: {}, currency: '', from: '', to: '', back: 4, tab: 'all', find: '', ticks: new Set(), busy: false, said: '', body: null };
/** one side only: two different things to do. The other account's statement covers the day → wait; none does → add it */
const bxtStateKey = (one) => (one.state === 'one' && !bxtCovered(one.to && one.out ? one.to : one.from, one.date) ? 'missing' : one.state);
/** is a kept statement of this account covering the day */
const bxtCovered = (code, day) => (TRANSFERS_SCREEN.covered || []).some((file) => file.code === code && file.from <= day && file.to >= day);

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
    const read = CBBankPreviewCheck.parse(CBBankRecon, await res.text(), { format: 'auto', preset: blPresetFor(BANK_PAGE, TRANSFERS_SCREEN.box, account.code), mapping: blMappingFor(BANK_PAGE, TRANSFERS_SCREEN.box, account.code), country: bkbCountry() });
    if (!read || !read.ok) continue;
    const refs = engine.project.refsOf(read.lines, String(read.account ? account.code : account.account_id), read.lines);
    read.lines.forEach((line, at) => {
      const out = line.debit_minor > 0; /* sum-ok: a zero test: did the money go out */
      if (line.date >= TRANSFERS_SCREEN.from && refs[at]) byRef.set(refs[at], { ref: refs[at], date: line.date, amount_minor: out ? line.debit_minor : line.credit_minor, out, words: String(line.narration || '') }); /* sum-ok: days compared, no money */
    });
  }
  return Array.from(byRef.values());
}
/** the lines already posted, by account (GET /bank/log) */
async function bxtPosted(accounts) {
  const all = [];
  for (const account of accounts) {
    const log = (await api('booksBankLog', { query: { account: account.code, from: TRANSFERS_SCREEN.from, to: TRANSFERS_SCREEN.to }, fresh: true })) || {};
    (log.posted || []).forEach((one) => all.push(one.ref));
  }
  return all;
}
/** the code of the other own account a line's own words name, or '' */
function bxtNamed(accounts) {
  const known = accounts.map((one) => ({ code: one.code, name: one.name, last4: String((bkbLoad('acctdetails:' + one.code, {}) || {}).last4 || '') }));
  return (line) => {
    const hit = boTransferHints([{ narration: line.words }], known, line.code)[0];
    return hit ? (known.filter((one) => (one.name || String(one.code)) === hit.account)[0] || {}).code || '' : '';
  };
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
  TRANSFERS_SCREEN.rows = CBBankTransfersPair.rows({ currency: TRANSFERS_SCREEN.currency, accounts, moves: moves.moves, posted: await bxtPosted(accounts), waiting: (ref) => CBBankWaiting.holdsRef(ref), namedIn: bxtNamed(moves.accounts) });
  TRANSFERS_SCREEN.accounts = moves.accounts;
  TRANSFERS_SCREEN.more = moves.more;
  TRANSFERS_SCREEN.covered = (box.files || []).map((file) => ({ code: (accounts.filter((one) => one.account_id === file.account_id)[0] || {}).code, from: file.period_from, to: file.period_to }));
  TRANSFERS_SCREEN.unread = moves.accounts.filter((mine) => !accounts.some((one) => one.code === mine.code && one.lines.length)).map((one) => one.name);
}
/** an account with no statement read here shows as "one side only": said, so that nobody takes it for money that has not arrived */
const bxtUnread = () => ((TRANSFERS_SCREEN.unread || []).length ? '<p class="pe-note" data-testid="bxt-unread">' + esc(txf('No statement for: {names}', { names: TRANSFERS_SCREEN.unread.join(', ') })) + '</p>' : '');
/** the figures of the page, each with the rows it stands for; one with no rows is not shown, but for the first two */
const BXT_FIGS = [['all', 'All', () => true], ['open', 'ready to post', (one) => CBBankTransfersPair.tickable(one)], ['wait', 'other side missing', (one) => one.state === 'one'], ['waits', 'waits for the owner', (one) => one.state === 'waits'], ['done', 'in your books', (one) => one.state === 'books']];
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
  if (one.state === 'one') return '<span class="cbpt-warn">' + esc(one.arrived || bxtStateKey(one) === 'missing' ? tx('Other side missing') : tx('On the way')) + '</span>';
  return '<span class="cbpt-soft">' + esc(one.state === 'waits' ? tx('Waits for the owner') : tx('In your books')) + '</span>';
}
function bxtRowHtml(one, at) {
  const tick = bxtMayAccept() && CBBankTransfersPair.tickable(one);
  return '<tr class="cbpt-r' + (at % 2 ? ' z' : '') + '" data-testid="bxt-row" data-id="' + esc(one.id) + '" onclick="bxtRowPress(event, this)"><td>' + esc(bkDate(one.date)) + '</td>' +
    '<td>' + (tick ? '<input type="checkbox" data-cbsid="CMP005" data-testid="bxt-tick" aria-label="' + esc(tx('Choose')) + '"' + (TRANSFERS_SCREEN.ticks.has(one.id) ? ' checked' : '') + ' onchange="bxtTick(this)">' : '') + '</td>' +
    '<td>' + esc(bxtName(one.from)) + ' <span class="cbpt-soft">→</span> ' + esc(bxtName(one.to)) + '</td><td class="r">' + esc(bxtFigure(one.amount_minor)) + '</td><td>' + bxtStands(one) + '</td></tr>';
}
/** the opened transfer: both sides beside each other, then what can be done */
function bxtInside(one) {
  const missing = one.state === 'one';
  const side = (head, day, minor) => '<div><h4>' + esc(head) + '</h4>' + (day ? esc(bkDate(day) + ' · ' + bxtFigure(minor)) : '<span class="cbpt-warn">' + esc(tx('Not on a statement we have')) + '</span>') + '</div>';
  const ready = CBBankTransfersPair.tickable(one);
  const left = side(txf('Left {account}', { account: bxtName(one.from) }), bxtLeftDay(one, missing), one.amount_minor);
  const came = side(txf('Came into {account}', { account: bxtName(one.to) }), one.state === 'books' && !one.arrived ? one.date : one.arrived, one.arrived_minor || one.amount_minor);
  return '<div class="cbpt-two">' + left + came + '</div>' + (ready ? bxtFeeTax([one]) : '') + '<div class="cbpt-act">' + bxtActHtml(one, ready, missing) + '</div>';
}
/** the day money left, '' when the statement that would show it is not held */
function bxtLeftDay(one, missing) {
  if (!missing) return one.date;
  return !one.from || one.arrived ? '' : one.date;
}
/** one press of a transfer's box */
function bxtButton(testid, words, press, of, main) {
  return '<button type="button" data-cbsid="CMP005" class="btn' + (main ? ' pri' : '') + '" data-testid="' + testid + '" data-press="' + press + '" data-of="' + esc(of) + '" onclick="bxtPress(this)">' + esc(words) + '</button>';
}
/** a press on such a button: only one of these three */
function bxtPress(button) {
  const ways = { bxtAddStatement, bxtUndo, bxtPostOne };
  return ways[button.dataset.press](button.dataset.of);
}
/** what can be done with a transfer: post it, add the missing statement, undo it, or its entry number */
function bxtActHtml(one, ready, missing) {
  if (ready && bxtMayAccept()) return bxtPostHtml(one);
  if (missing) {
    const lacks = one.arrived ? one.from : one.to;
    return bxtButton('bxt-add-statement', txf('Add the statement of {account}', { account: bxtName(lacks) }), 'bxtAddStatement', lacks);
  }
  if (one.entry_no && one.same_entry) return bxtButton('bxt-undo', tx('Undo'), 'bxtUndo', one.id) + '<span class="cbpt-soft">' + esc(one.entry_no) + '</span>';
  return '<span class="cbpt-soft">' + esc(one.entry_no || '') + '</span>';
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
function bxtAddStatement(code) {
  BANK_PAGE.acct = code;
  location.hash = '#bank/add';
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
    ? '<table class="cbpt-tb" data-testid="bxt-list">' + '<thead><tr><th>' + esc(tx('Date')) + ' ↓</th><th></th><th>' + esc(tx('From')) + ' → ' + esc(tx('To')) + '</th><th class="r">' + esc(txf('Amount, {currency}', { currency: TRANSFERS_SCREEN.currency })) + '</th><th>' + esc(tx('Where it stands')) + '</th></tr></thead><tbody>' + rows.map(bxtRowHtml).join('') + '</tbody></table>'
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
    const send = (pairs) => api('booksBankTransfersAccept', { body: { currency: TRANSFERS_SCREEN.currency, pairs } });
    TRANSFERS_SCREEN.said = bxtSaid(await CBBankTransfersPair.sendInParts(ticked.map(CBBankTransfersPair.pair), CBBankPreviewPost.BATCH_MAX, send), ticked.length); /* one request takes the Bank Add's own BATCH_MAX */
  } finally {
    TRANSFERS_SCREEN.busy = false;
  }
  TRANSFERS_SCREEN.ticks.clear();
  if (CBBankWaiting.reset) CBBankWaiting.reset();
  await bxtView(TRANSFERS_SCREEN.body);
}
