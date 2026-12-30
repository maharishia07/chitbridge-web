/* app/bank-flow-pick.js — step 2 of the Bank flow: every line that is ready to go into the books, with a tick, "Select all", money in and money out of the ticked ones, and one Accept (FIN-264, the auditor's words 27 Dec).
 * ID        BKS014
 * OWNS      bflPickHtml (the block) · bflAfter / bflAfterHtml (books after the ticked lines, and what is left) · bflRest / bflRestHtml (what is true of a month with no line left to tick) · bflPickRows (which lines) · bflInApart (money in that is answered on its own) · bflMountPick (the lines of the choice on the one list control) · bflPickSums (in and out of the ticked) · bflTick · bflTickAll · bflHolds · bflCommon · bflOwn (the payee window's account and tax lists) · bflAccept
 * CALLED BY bank-flow.js (step 2); tests e2e/bank-flow-live.cjs
 * FLOW      the statement's ready lines ──▶ ticks ──▶ Accept n ──▶ the same confirm and run as the Needs you tab (bank-bulk.js bulkRun) ──▶ the books are read again
 * ⭐ NOTHING NEW IS WORKED OUT OR POSTED HERE: ready = bulkWillPost, suspicious = the payee window's own flags (never ticked here), posting = bulkRun. The two totals are sums of the ticked lines' own minor amounts.
 *   Books and difference are NOT projected: they are read again after Accept.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (adds entries through the existing run)
 */
'use strict';
const BFL_PICK = { key: '', on: {}, own: {}, all: {}, in: {}, asked: false, holds: false, find: '' };
/** the lines of the month not in the books yet: { item, ready, unsaid (it would post but the page has no words for what: not ready, never ticked), held } — held = the payee window would hold it back (same amount twice in a day, or far above usual) */
function bflPickRows(month) {
  const sheet = typeof bulkSheet === 'function' ? bulkSheet() : null;
  if (!sheet || !sheet.ctl) return [];
  /* the page's ONE grouping says which lines are still open (a line the books hold is 'done' and is never offered again) */
  const groups = bghGroups(), open = [].concat(...[].concat(groups.sure, groups.likely, groups.needs).map((group) => group.items)).filter((item) => item && item.line);
  const out = open.filter((item) => item.line.debit_minor > 0), latest = out.map((item) => String(item.line.date || '')).sort().pop() || ''; /* sum-ok: picks the money-out lines of the statement; a zero test */
  const whole = typeof bgcAllLines === 'function' ? bgcAllLines(out) : out; /* every money-out line, the booked ones too, as the payee window reads: a payee's usual amount must not change when its neighbours are accepted */
  const flags = typeof bgpFlags === 'function' ? bgpFlags(out, latest, whole) : {};
  return open.filter((item) => String(item.line.date || '').startsWith(month))
    .map((item) => ({ item, ready: bulkWillPost(item) && !!bflSaid(item), unsaid: (bulkWillPost(item) || item.needs === 'tax_invoice') && !bflSaid(item), owner: bflFirmNo(item), held: (flags[item.key] || []).some((flag) => BGW_HOLDS.indexOf(flag.code) >= 0) }))
    .map((row) => Object.assign(row, { apart: row.ready ? '' : bflInApart(row.item) }))
    .sort((a, b) => String(a.item.line.date).localeCompare(String(b.item.line.date)));
}
/** the adapter's own words when this seat may not add the line ('' otherwise): such a line is never ticked, so never sent */
const bflFirmNo = (item) => (item.event && typeof CBBankPost !== 'undefined' && CBBankPost.firmRefusal(bkshSignedIn(), CBBankPost.typeOf(item.event))) || '';
const bflPickable = (row) => !row.held && !row.owner && !row.unsaid && !row.apart;
/** the line is money in; and the answer chosen for the ticked lines of its side */
const bflIsIn = (row) => row.item.line.credit_minor > 0; /* sum-ok: a zero test: did the money come in */
const bflPickedFor = (row) => (bflIsIn(row) ? BFL_PICK.in : BFL_PICK.all) || {};
/** the statement or the engine says these are card takings */
const bflIsCardTakings = (item, event) => (!!item.what && item.what.kind === 'card_settlement') || event.from === 'card';
/** an open customer invoice explains the money: the same figure, or the bank's words name a customer who owes */
function bflOwedSays(item, minor) {
  const owed = (typeof bkbOpenItems === 'function' ? bkbOpenItems() : []).filter((doc) => doc.side === 'customer' && doc.open_minor > 0); /* sum-ok: a zero test on an open figure */
  if (owed.some((doc) => doc.open_minor === minor)) return true;
  const books = typeof BANK_PAGE !== 'undefined' && BANK_PAGE.rail && BANK_PAGE.rail.books, owing = new Set(owed.map((doc) => String(doc.party)));
  const said = ' ' + String(item.line.narration || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
  const named = ((books && books.parties) || []).some((party) => owing.has(String(party.id)) && String(party.name).toUpperCase().split(/[^A-Z0-9]+/).some((word) => word.length >= 4 && said.includes(' ' + word + ' ')));
  return named;
}
/**
 * ⭐ Money in that one account for several lines must not take, or the income is counted twice: card takings (the sales are in the books already) and money an open invoice explains (its figure, its customer's name,
 * or a match the engine names), and money that an entry of the same amount already in this bank's books may be (the engine's "near": so a receipt for an invoice already marked paid).
 * → 'card' | 'invoice' | 'books' | ''. A paid invoice's receipt booked to cash or another account is not seen here.
 */
function bflInApart(item) {
  const minor = item.line.credit_minor || 0, event = item.event || {};
  if (!minor) return '';
  if (bflIsCardTakings(item, event)) return 'card';
  if ([item.against, item.open_bills, event.against].some((found) => found && found.length)) return 'invoice';
  if ((item.near || []).length) return 'books';
  return bflOwedSays(item, minor) ? 'invoice' : '';
}
/** the line has its account and waits for the tax invoice answer (the engine's own question) */
const bflAsksInvoice = (row) => !row.ready && !row.unsaid && row.item.needs === 'tax_invoice';
/** a remembered payee: the engine adds it with the credit waiting ('not_asked'); an invoice of last month proves nothing for this one, so the bar asks again */
const bflAsksAgain = (row) => row.ready && !!row.item.tax && row.item.tax.invoice_answer === 'not_asked' && row.item.tax.tax_minor > 0; /* sum-ok: a zero test: is there a tax figure on the line */
/** money in and money out of the lines given (their own minor amounts, one statement = one currency) */
function bflPickSums(rows) {
  return rows.reduce((sum, row) => ({ in: sum.in + (row.item.line.credit_minor || 0), out: sum.out + (row.item.line.debit_minor || 0) }), { in: 0, out: 0 }); /* sum-ok: the ticked statement lines' own amounts */
}
/**
 * ⭐ Before Accept: the books with the ticked lines in them, and what the statement would still hold that the books do not. From the head's own statement (bankPageNow().brs, the engine's figures): books + ticked,
 * and the unexplained figure plus the statement lines still out of the books. Items not yet at the bank are explained, as everywhere on the page. null when the statement is not worked.
 */
function bflAfter(worked, sums) {
  if (!worked || !worked.ok) return null;
  const net = sums.in - sums.out; /* sum-ok: the ticked lines' own net, from bflPickSums */
  return { books: worked.book_balance_minor + net, left: worked.difference_minor + worked.totals.bank_credits_not_in_books_minor - worked.totals.bank_debits_not_in_books_minor - net }; /* sum-ok: the engine's own totals, less the ticked net */
}
/** those two in words, over the Accept button; nothing when nothing is ticked */
function bflAfterHtml(after) {
  if (!after) return '';
  const booksFigure = (minor) => bkbFig(minor, undefined), books = after.books < 0 ? booksFigure(-after.books) + ' ' + tx('overdrawn') : booksFigure(after.books);
  const left = after.left === 0 ? tx('Left to explain: nothing') : txf('Left to explain {d}', { d: booksFigure(Math.abs(after.left)) });
  return '<p class="bfl-figures" data-testid="bank-flow-after">' + bkstE(txf('Books after this {b}', { b: books }) + ' · ' + left) + '</p>';
}
/** a line the payee window's one answer can be laid on: money out, not answered yet (an answered line is never overwritten) */
const bflTakesPick = (row) => !row.ready && bflPickable(row) && !bflAsksInvoice(row) && (row.item.line.debit_minor > 0 || (bflIsIn(row) && !['transfer', 'cash', 'loan_taken', 'tax_payment'].includes((row.item.what || {}).kind))); /* sum-ok: a zero test: which side */
/** does a line answer the Find box: words of the bank transaction, or its amount (in or out) */
function bflMatches(row, find, plain) {
  const sought = String(find || '').trim().toLowerCase();
  if (!sought) return true;
  if (String(row.item.line.narration || '').toLowerCase().indexOf(sought) >= 0) return true;
  const figure = sought.replace(/,/g, '');
  return [row.item.line.credit_minor, row.item.line.debit_minor].some((minor) => minor > 0 && [figure, figure + '.00'].indexOf(plain(minor)) >= 0);
}
/** the rows on the screen: what the Find box leaves, by date (the list's own head sorts them) */
function bflShown(rows) {
  return BFL_PICK.find ? rows.filter((row) => bflMatches(row, BFL_PICK.find, (minor) => bkMinorText(minor, bulkCurrency()))) : rows;
}
/** the words typed into Find */
function bflFind(value) {
  BFL_PICK.find = value;
  bankStmtPaint();
  const box = document.querySelector('[data-testid="bank-flow-find"]');
  if (box) {
    box.focus();
    box.setSelectionRange(value.length, value.length);
  }
}
const bflTicked = (rows) => rows.filter((row) => bflPickable(row) && BFL_PICK.on[row.item.key]);
/** an account's ledger number in this business's books, '' when the page holds none; and the number with its name, the way the profit and loss says it */
const bflNumber = (role) => String(((bankPageNow().accts || []).filter((one) => one.role === role || one.code === role)[0] || {}).code || '');
const bflNamed = (role, name) => [bflNumber(role), name].filter(Boolean).join(' · ');
/** is a tax kind asked at all: always, registered or not, for the engine asks it of every expense it builds (bank-entry.js taxKindMissing_); hiding it left the line unable to be added */
const bflAsksKind = () => true;
/** the accounts money that is not a sale may go to, from the engine's own list */
function bflInAccounts() {
  const said = typeof CBBankEntry !== 'undefined' && typeof bkwEngineOpts === 'function' ? CBBankEntry.whatIsThis(bkwEngineOpts()).items || [] : [];
  return ((said.filter((one) => one.id === 'other_income')[0] || {}).accounts || []).map((one) => ({ role: one.role || one.code, name: one.name }));
}
/** the payee window's own two lists (account, tax kind), for the bar and for one line; money in has its own accounts */
function bflSelects(testid, picked, call, key, moneyIn) {
  const chart = bulkChart();
  const select = (field, label, list, valueOf, nameOf) => '<select data-cbsid="CMP005" class="inp bfl-sel" data-testid="' + testid + '-' + field + '" data-key="' + bkstE(key || '') + '" aria-label="' + bkstE(label) + '" data-call="' + call + '" data-field="' + field + '" onchange="window[this.dataset.call](this.dataset.field,this.value,this.dataset.key)">' +
    '<option value="">' + bkstE(label) + '</option>' + list.map((one) => '<option value="' + bkstE(valueOf(one)) + '"' + (picked[field] === valueOf(one) ? ' selected' : '') + '>' + bkstE(nameOf(one)) + '</option>').join('') + '</select>';
  const byNumber = (moneyIn ? bflInAccounts() : chart.expense).slice().sort((a, b) => bflNumber(a.role).localeCompare(bflNumber(b.role), undefined, { numeric: true }));
  return select('account', tx('Account'), byNumber, (one) => one.role, (one) => bflNamed(one.role, one.name)) + (picked.account && bflAsksKind() ? ' ' + select('tax_kind', bulkTaxName(), chart.taxKinds, (one) => one.id, (one) => one.name) : '');
}
/** the bank, the books and the difference as the page read them from the server */
function bflFiguresHtml() {
  const figures = typeof bankFigures === 'function' ? bankFigures() : null;
  return figures ? '<p class="bfl-figures" data-testid="bank-flow-figures">' + bkstE(txf('Statement {s} · Your books {b}', { s: figures.statement, b: figures.books })) + ' · ' + bkstE(figures.dir || txf('Difference {d}', { d: figures.gap })) + '</p>' : '';
}
/** the account a ready line, or one waiting for its tax invoice, goes to */
function bflFixedName(row) {
  if (row.ready) return bkstE(bflSaid(row.item)) + (bflAsksAgain(row) && !BFL_PICK.holds ? ' <small>' + bkstE(tx('Tax credit waits for the invoice')) + '</small>' : '');
  return bkstE(bflSaid(row.item)) + (BFL_PICK.holds ? '' : ' <small>' + bkstE(tx('Tax invoice?')) + '</small>');
}
/** what stands in a line's Account cell: why not, the account it goes to, or the choice */
function bflNameHtml(row) {
  if (row.apart) return '<small data-testid="bank-flow-apart">' + bkstE(tx({ card: 'Card takings: answer it on its own', invoice: 'Fits an open invoice: answer it on its own', books: 'May already be in your books: answer it on its own' }[row.apart])) + '</small>';
  if (row.owner) return '<span data-testid="bank-flow-owner-only">' + bkstE(row.owner) + '</span>';
  if (row.held) return bkstE(tx('Please look: open the payee'));
  if (row.ready || bflAsksInvoice(row)) return bflFixedName(row);
  const item = row.item, key = item.key;
  return (bflTakesPick(row) ? bflSelects('bank-flow-own', BFL_PICK.own[key] || {}, 'bflOwn', key, bflIsIn(row)) : '') + (item.resolveWhy ? '<small>' + bkstE(item.resolveWhy) + '</small>' : '');
}
/** the notes after it: another tax named by its words, the Answer button, put off for later */
function bflNotesHtml(row, later, rule) {
  const key = row.item.key;
  let account = '';
  if (bflTakesPick(row) && bflPickedFor(row).account && BFL_PICK.on[key] && bflUnsafe(row, bflPickedFor(row).tax_kind)) account += ' <small data-testid="bank-flow-own-why">' + bkstE(tx('Its words point at another tax: choose here')) + '</small>';
  if (!row.owner) account += ' <button type="button" data-cbsid="CMP005" class="' + (row.ready ? 'bks-link' : 'bks-btn') + '" data-testid="bank-flow-' + (row.ready ? 'change' : 'answer') + '" data-key="' + bkstE(key) + '" onclick="bflAnswerPress(this.dataset.key)">' + bkstE(tx(row.ready ? 'Change' : 'Answer')) + '</button>';
  if (later) account += ' <small>' + bkstE(tx('Later')) + '</small>';
  return account + rule.said;
}
/** Answer: the card opens and its line comes to the top, under the page's heading, so the card is in view. Step 2 and "Add this line" open a card themselves: the first Answer on that line keeps it open, the next press shuts it */
function bflAnswerPress(key) {
  if (bankRowNow().key === key && bankRowNow().self) bankRowNow().self = false; else bgrToggle(key);
  const card = document.querySelector('.bfl-lines .bfl-card-row');
  const change = card && card.querySelector && card.querySelector('[data-testid="bd-guess-change"]'); if (change) change.click(); /* the row's Change opens the choice itself, not the card with the same guess */
  const line = card && card.closest('.cbl-next');
  if (line && line.previousElementSibling && line.previousElementSibling.scrollIntoView) line.previousElementSibling.scrollIntoView({ block: 'start' });
}
/** the answer card under the line it was opened on */
function bflCardHtml(row, later, rule) {
  const item = row.item, key = item.key;
  return typeof bgrOpenHtml === 'function' && bankRowNow().key === key ? '<div class="bfl-card-row">' + bgrOpenHtml() + rule.button + '<button type="button" data-cbsid="CMP005" class="bks-btn" data-testid="bank-line-later" data-ref="' + bkstE(item.ref) + '" onclick="bghLaterPress(this)">' + bkstE(tx(later ? 'Put back on the list' : 'Ask me later')) + '</button></div>' : '';
}
/** one line of the list, with its tick */
function bflTickHtml(row, words) {
  const key = row.item.key, may = bflPickable(row);
  return '<input type="checkbox" data-cbsid="CMP005" data-testid="bank-flow-tick" data-key="' + bkstE(key) + '" aria-label="' + words + '"' + (may ? '' : ' disabled') + (may && BFL_PICK.on[key] ? ' checked' : '') + ' onchange="bflTick(this.dataset.key,this.checked)">';
}
/** an amount of a line as its cell shows it: no sign of money (the currency is in the column head); a narrow card, which has no head, says in or out before it */
const bflAmountCell = (minor, way) => (minor > 0 ? '<small class="cbl-way">' + bkstE(tx(way)) + ' </small>' + bkstE(bflFigure(minor, bulkCurrency())) : ''); /* sum-ok: a zero test on the line's own amount */
/** what one line shows, part by part: its tick, date, bank words, the two amounts, its account with the notes, and the open card ('' when shut) */
function bflLineParts(row) {
  const item = row.item, key = item.key, words = bkstE(item.line.narration || '');
  const hub = typeof bhtAccount === 'function' ? bhtAccount() : null, later = !!hub && typeof bghLater === 'function' && bghLater(hub).has(item.ref);
  const rule = bflRuleParts(item);
  return {
    tick: bflTickHtml(row, words), date: bkstE(bkDate(item.line.date)), words, moneyIn: bflAmountCell(item.line.credit_minor, 'in'), moneyOut: bflAmountCell(item.line.debit_minor, 'out'),
    account: bflNameHtml(row) + bflNotesHtml(row, later, rule), open: bflCardHtml(row, later, rule),
    asked: !!(BFL_PICK.asked && BFL_PICK.on[key] && !row.ready)
  };
}
/** the columns of the lines of step 2, the same for all three choices; the bank's words sort by payer */
function bflLineColumns() {
  const part = (key, label, more) => Object.assign({ key, label, keep: true, html: true, nl: true, cl: 1, cell: (row) => row.parts[key] }, more); /* nl: a phone card shows the value without the column's name */
  const inCurrency = (words) => tx(words) + (bulkCurrency() ? ', ' + bulkCurrency() : '');
  /* widths: the tick as narrow as its box, the amounts as wide as their widest figure (tight: the heading wraps, a figure is never cut), the account wide enough for its box and its press side by side */
  return [
    part('tick', ' ', { headName: tx('Select'), tight: true, minw: 44, maxw: 44 }),
    part('date', tx('Date'), { minw: 108 }),
    part('words', tx('Bank transaction'), { wrap: true, stretch: true, minw: 130, sort: (row) => String(row.item.line.narration || '') }),
    part('moneyIn', inCurrency('Money in'), { num: true, tight: true, maxw: 140 }), /* 140: "MONEY OUT, AUD" stands whole on one line */
    part('moneyOut', inCurrency('Money out'), { num: true, tight: true, maxw: 140 }),
    part('account', tx('Account'), { wrap: true, cl: 2, minw: 270, maxw: 320 })
  ];
}
/** an open line as the list's row */
function bflOpenRow(row) {
  return { id: row.item.key, item: row.item, parts: bflLineParts(row) };
}
/** every line of the month, by date: the open ones with their ticks, the booked ones as under Answered */
function bflEveryRows(account, month) {
  const booked = bflShown(bflDoneRows(account, month)).map((row) => Object.assign({ done: true }, row));
  return bflShown(bflViewRows(month)).map(bflOpenRow).concat(booked).sort((a, b) => String(a.item.line.date).localeCompare(String(b.item.line.date)));
}
/** the month's lines of the choice on screen on the one list control; the open line's card stands under it */
function bflMountPick(host, account, month) {
  const node = host.querySelector && host.querySelector('#bfl_lines');
  if (!node) return;
  const done = bflViewNow() === 'answered';
  const rows = done ? bflDoneRows(account, month) : bflViewNow() === 'all' ? bflEveryRows(account, month) : bflShown(bflViewRows(month)).map(bflOpenRow);
  const opened = rows.filter((row) => row.parts.open)[0];
  const list = bflList(node, {
    key: done ? 'bankflow-done' : 'bankflow-lines',
    phone: 'lines',
    rows: () => rows,
    rowTid: (row) => (done || row.done ? 'bank-flow-done' : 'bank-flow-line'),
    rowClass: (row) => (row.parts.asked ? 'is-asked' : ''),
    columns: bflLineColumns(),
    defaultCols: bflLineColumns().map((column) => column.key), /* every one: the unit's own default is three */
    next: opened ? (row) => row.parts.open : undefined,
    fill: false
  });
  if (opened && list) list.open(opened.id, true);
}
/** what the ticked lines still lack, by its own name: the account, or (every one has its account) the tax kind */
function bflNeedHtml(needs) {
  if (!needs.length) return '';
  const picked = (row) => !!((BFL_PICK.own[row.item.key] || {}).account || (bflTakesPick(row) && bflPickedFor(row).account));
  const words = bflAsksKind() && needs.every(picked) ? txf('Choose the {tax} kind', { tax: bulkTaxName() }) : txn('{count} line needs an account', '{count} lines need an account', needs.length, {});
  return '<b data-testid="bank-flow-need">' + bkstE(words) + '</b>';
}
/** the lines that go without a tax invoice, said in the question before they are added */
function bflWaitWords(count) {
  return count ? '<p data-testid="bank-flow-waits">' + bkstE(txn('{count} line without a tax invoice: its {tax} waits.', '{count} lines without a tax invoice: their {tax} waits.', count, { tax: bulkTaxName() })) + '</p>' : '';
}
/** the account (and its tax kind) for the ticked lines without one; on a phone it stays shut until its button is pressed */
function bflCommonHtml(count, moneyIn) {
  if (!count) return '';
  const side = moneyIn ? { testid: 'bank-flow-in-common', call: 'bflCommonIn', picked: BFL_PICK.in || {}, words: tx('Account for the ticked money in without one') }
    : { testid: 'bank-flow-common', call: 'bflCommon', picked: BFL_PICK.all, words: tx('Account for the ticked lines without one') };
  return '<div class="bfl-common' + (BFL_PICK.commonOpen ? ' is-open' : '') + '" data-testid="' + side.testid + '"><span>' + bkstE(side.words) + '</span> ' + bflSelects(side.testid, side.picked, side.call, '', moneyIn) + '</div>';
}
/** the money in that stands apart, said with its reason: it is answered line by line */
function bflApartHtml(rows) {
  const count = (why) => rows.filter((row) => row.apart === why).length, invoices = count('invoice'), cards = count('card'), books = count('books'); /* sum-ok: counts of lines, no money */
  const words = [invoices ? txn('{count} line fits an open invoice: answer it on its own', '{count} lines fit an open invoice: answer them one by one', invoices, {}) : '',
    cards ? txn('{count} line is card takings: answer it on its own', '{count} lines are card takings: answer them one by one', cards, {}) : '',
    books ? txn('{count} line may already be in your books: answer it on its own', '{count} lines may already be in your books: answer them one by one', books, {}) : ''].filter(Boolean).join(' · ');
  return words ? '<p class="bfl-money-in" data-testid="bank-flow-money-apart">' + bkstE(words) + '</p>' : '';
}
/** the phone's button for it (the wide page draws the choice itself and hides this) */
function bflCommonPressHtml(count) {
  return count ? '<button type="button" data-cbsid="CMP005" class="bks-btn bfl-common-press" data-testid="bank-flow-common-press" aria-expanded="' + !!BFL_PICK.commonOpen + '" onclick="bflCommonPress()">' + bkstE(tx('Choose account')) + '</button>' : '';
}
/* the phone's account choice shuts on Escape, through the one helper every box uses */
var bflExit = null;
function bflOfferEscape() {
  if (bflExit || typeof CBSheetKeys === 'undefined') return;
  bflExit = CBSheetKeys.exit(null, {
    open: () => BFL_PICK.commonOpen && !!document.querySelector('.bfl-common.is-open'),
    close: () => { BFL_PICK.commonOpen = false; bankStmtPaint(); },
    opener: () => null
  });
}
function bflCommonPress() {
  BFL_PICK.commonOpen = !BFL_PICK.commonOpen;
  bflOfferEscape();
  bankStmtPaint();
}
/** the one tick for the tax invoices of the ticked lines that need one; '' when none does */
function bflInvoiceHtml(count) {
  if (!count) return '';
  return '<label class="bulk-held"><input type="checkbox" data-cbsid="CMP005" data-testid="bank-flow-invoice"' + (BFL_PICK.holds ? ' checked' : '') + ' onchange="bflHolds(this.checked)"> ' + bkstE(txn('I hold a tax invoice for this line. Without one its {tax} waits.', 'I hold a tax invoice for each of these {count} lines. Without one their {tax} waits.', count, { tax: bulkTaxName() })) + '</label>';
}
/** the bar over the list: what is ticked, and the buttons on it */
function bflBarHtml(rows, shown) {
  const ticked = bflTicked(rows), sums = bflPickSums(ticked), needs = ticked.filter((row) => !row.ready && !bflAsksInvoice(row)), asks = ticked.filter((row) => bflAsksInvoice(row) || bflAsksAgain(row)), moneyIn = ticked.filter((row) => !row.ready && bflIsIn(row) && !bflTakesPick(row)).length, takes = needs.filter(bflTakesPick), held = rows.filter((row) => row.held).length, money = (minor) => bkstE(bkMoney(minor, bulkCurrency())); /* sum-ok: counts of the lines the person has ticked just now */
  const hidden = ticked.filter((row) => shown && shown.indexOf(row) < 0).length; /* sum-ok: a count of ticked lines the find box hides */
  const words = [txf('{n} of {total} selected', { n: ticked.length, total: rows.length }), hidden ? txf('{n} more selected, not shown', { n: hidden }) : '', held ? txf('{n} held: please look', { n: held }) : ''].filter(Boolean).join(' · ');
  const need = bflNeedHtml(needs);
  const inTakes = takes.filter(bflIsIn).length, common = bflCommonHtml(takes.length - inTakes, false) + bflCommonHtml(inTakes, true); /* sum-ok: counts of ticked lines */
  const invoice = bflInvoiceHtml(asks.length);
  const inWords = moneyIn ? '<p class="bfl-money-in" data-testid="bank-flow-money-in">' + bkstE(tx('Money in: answer on the line')) + '</p>' : '';
  const blocker = typeof bankAddBlocker === 'function' ? bankAddBlocker() : null; /* a question about the statement is open: greyed, with its words, never a press that only answers with a toast */
  const after = ticked.length ? bflAfterHtml(bflAfter(typeof bankPageNow === 'function' ? bankPageNow().brs : null, sums)) : '';
  return '<div class="bfl-bar" data-testid="bank-flow-bar">' + inWords + bflApartHtml(rows) + common + invoice + after + '<div class="bfl-foot"><span data-testid="bank-flow-picked">' + bkstE(words) + '</span><span data-testid="bank-flow-in">' + bkstE(tx('Money in')) + ' <b>' + money(sums.in) + '</b></span><span data-testid="bank-flow-out">' + bkstE(tx('Money out')) + ' <b>' + money(sums.out) + '</b></span>' + need + bflCommonPressHtml(takes.length) + bflAcceptHtml(ticked, needs, blocker) + '</div></div>';
}
/** the bar's one Accept: greyed when nothing is ticked, while posting and while a question about the statement is open; the main press once nothing still needs an answer */
function bflAcceptHtml(ticked, needs, blocker) {
  const ready = ticked.length && !needs.length && !blocker;
  return '<button type="button" data-cbsid="CMP005" class="' + (ready ? 'bkp-pri' : 'bks-btn') + '" data-testid="bank-flow-accept"' + (ticked.length && !bulkSheet().posting && !blocker ? '' : ' disabled') + (blocker ? ' title="' + bkstE(blocker.words) + '"' : '') + ' onclick="bflAccept()">' + bkstE(ticked.length ? txf('Accept {count}', { count: ticked.length }) : tx('Accept')) + '</button>';
}
/** the server's note on the last lines added (a tax invoice word it did not keep): it stays on that month until the next Accept */
function bflNoteHtml(key) {
  const note = typeof window !== 'undefined' && BFL_PICK.key === key && window.bkPostNote;
  return note ? '<p class="pe-warn" role="status" data-testid="bank-flow-note">' + bkstE(note) + '</p>' : '';
}
/** step 2 of the flow: before THIS account's lines are read the old list reads them; after, the table is the only list (an open line's card is a row of it) */
function bflStepHtml(account, month) {
  const sheet = typeof bulkSheet === 'function' ? bulkSheet() : null;
  return bflNoteHtml(account.code + '|' + month) + (sheet && sheet.ctl && (typeof bghPrimed !== 'function' || bghPrimed(account)) ? bflPickHtml(account, month) : bhtLinesHtml(account));
}
/** no line is left to answer: whether the two balances meet, in words */
function bflNoneLeft(facts) {
  if (facts.others) return tx('No line of this statement is left to answer.'); /* another statement of the month waits: nothing is said of the month */
  if (facts.apart === null || facts.left === null) return tx('No line is left to answer. The difference is not known.');
  if (facts.left !== 0) return txf('No line is left to answer, but {d} is not explained.', { d: facts.money(Math.abs(facts.left)) });
  if (facts.apart !== 0) return txf('No line is left to answer. The {d} apart is items not yet at the bank.', { d: facts.money(Math.abs(facts.apart)) });
  return tx('Every line of this month is in your books.');
}
/**
 * No line is left to tick: what is TRUE of the month, from the page's own standings (bankLineCounts) and the statement's two differences. "Every line is in your books" only when every line is and nothing is apart.
 * facts: { total (statement lines of the month the page holds), inBooks, waiting, opening, start (the books' first day, said), apart, left (the engine's gap and unexplained, null = not known), money(minor) }
 * → { words, door: 'opening' | '' }
 */
function bflRest(facts) {
  if (!facts.total) return { words: tx('The lines of this month are not read yet.'), door: '' };
  const said = [], other = facts.total - facts.inBooks - facts.waiting - facts.opening; /* sum-ok: a count of lines */
  if (facts.opening > 0) said.push(txn('{count} line is from before your books start ({date}).', '{count} lines are from before your books start ({date}).', facts.opening, { date: facts.start }));
  if (facts.waiting > 0) said.push(txn('{count} line waits for the owner.', '{count} lines wait for the owner.', facts.waiting, {}));
  if (other > 0) said.push(txn('{count} line is not in your books.', '{count} lines are not in your books.', other, {}));
  if (!said.length) said.push(bflNoneLeft(facts));
  return { words: said.join(' '), door: facts.opening > 0 ? 'opening' : '' };
}
function bflRestHtml(month) {
  const counts = bankLineCounts(month), worked = bankPageNow().brs && bankPageNow().brs.ok ? bankPageNow().brs : null;
  const rest = bflRest({ total: bankPageNow().rows.map(bkbLineRow).filter((row) => String(row.date).slice(0, 7) === month && row.status !== 'books').length, inBooks: counts.inBooks, waiting: counts.waiting, opening: counts.opening, /* sum-ok: a count of the month's statement lines read on this device and not in the books */
    start: bkDate(booksStartOf()), apart: worked ? worked.gap_minor : null, left: worked ? worked.difference_minor : null, money: (minor) => bkbFig(minor, undefined), others: typeof bflOthers === 'function' ? bflOthers().length : 0 });
  return '<p class="pe-note" data-testid="bank-flow-all-in">' + bkstE(rest.words) + '</p>' + (rest.door && !bkbReadOnly() ? bankReviewButton('bank-flow-before-door', 'Enter the opening balance', 'bkp-pri', 'door') : '');
}
/**
 * What still holds Add for the statement on the page, asked once under the steps of step 2 and step 3: the opening-balance question, else the statement check's own question with its Confirm; both are the page's
 * own blocks, no new question. '' when nothing is pending, for a seat that may not write, and before the month's statement is read.
 */
function bflGateHtml(account, month, tab) {
  if (['statements', 'months'].includes(tab) || bkbReadOnly() || !bkbMayAct() || BFL_SIGHT.blind) return '';
  if (typeof bghPrimed !== 'function' || !bghPrimed(account) || !bflPageHolds(month)) return '';
  const asked = bankOpeningHtml() || bankAddBlockerButton('bank-flow-gate');
  return asked ? '<div data-testid="bank-flow-gate">' + asked + '</div>' : '';
}
/** a press that answers on the spot draws the flow again (the reader's own repaint does not reach the account's page); Record asks first and comes back through bflGateRecorded */
function bflGateAnswered(event) {
  if (event.composedPath().some((el) => el.dataset && el.dataset.testid === 'bank-flow-gate') && event.target.closest('[data-testid="bank-opening-go"], [data-testid="bank-flow-gate-confirm"]')) bankStmtPaint();
}
/* one listener on the page for the gate's two buttons, after their own press: the wrapper carries no handler of its own */
typeof document !== 'undefined' && document.addEventListener && document.addEventListener('click', bflGateAnswered);
/** the opening balance was recorded from the flow: the statement is read again, then the page comes back to the same step (the order of Add this line) */
async function bflGateRecorded(read) {
  if (typeof bflOn !== 'function' || !bflOn()) return read;
  try {
    await read;
    await bghReadSettled(bhtAccount());
    bgrBackToPage();
    bankStmtPaint();
  } catch (failure) {
    bkQuiet('bank-flow-recorded', failure);
  }
}
/** step 2: the whole list with its ticks and the bar */
function bflPickHtml(account, month) {
  const key = account.code + '|' + month;
  if (BFL_PICK.key !== key) Object.assign(BFL_PICK, { key, on: {}, own: {}, all: {}, in: {}, asked: false, holds: false, find: '', commonOpen: false, show: '' });
  const views = bflViews(month), choice = bflViewSelect(views), rows = bflViewNow() === 'answered' ? [] : views[bflViewNow()] || [];
  const booked = bflViewNow() === 'all' ? views.answered.length : 0; /* all transactions: the booked lines stand in the same list */
  if (!rows.length && !booked) return bflViewWithoutList(account, month, views, choice);
  const shown = bflShown(rows), find = '<input type="search" data-cbsid="CMP005" class="inp bfl-find" data-testid="bank-flow-find" placeholder="' + bkstE(tx('Find a name or an amount')) + '" aria-label="' + bkstE(tx('Find a name or an amount')) + '" value="' + bkstE(BFL_PICK.find) + '" oninput="bflFind(this.value)">';
  const press = (on, testid, words) => '<button type="button" data-cbsid="CMP005" class="bks-btn" data-testid="' + testid + '" data-on="' + on + '" onclick="bflTickAll(this.dataset.on === \'true\')">' + bkstE(words) + '</button>';
  return '<section class="bfl-pick" data-testid="bank-flow-pick">' + bflFiguresHtml() + bflRulesUnread() + bflSwitchHtml() + (booked ? (bflSigned(account, month) ? bflSignedHtml(account, month) : bflLockedHtml(month, views.answered)) : '') + '<div class="bfl-tools">' + choice + find + press(true, 'bank-flow-all', tx('Select all')) + press(false, 'bank-flow-none', tx('Select none')) + '</div>' + bflTieHtml(month, views) + bflOtherHtml() +
    '<div class="bfl-lines bfl-cbl" id="bfl_lines" data-testid="bank-flow-lines"></div>' + bflBarHtml(rows, shown) + '</section>';
}
function bflHolds(on) {
  BFL_PICK.holds = on;
  bankStmtPaint();
}
/** lines ticked and not yet added are work in hand: the menu, Back and reload ask first (the one unsaved question) */
function bflHeldTicks() {
  if (typeof CBUnsaved === 'undefined') return;
  CBUnsaved.form({ key: 'bank-flow-ticks', dirty: () => typeof BK !== 'undefined' && BK.tab === 'bank' && Object.keys(BFL_PICK.on).length > 0, discard: () => { BFL_PICK.on = {}; } });
}
function bflTick(key, on) {
  bflHeldTicks();
  if (on) BFL_PICK.on[key] = true;
  else delete BFL_PICK.on[key];
  bankStmtPaint();
}
function bflTickAll(on) {
  /* only the lines shown are ticked or cleared: a tick on a line the Find box hides stays, and the bar says it */
  bflHeldTicks();
  bflShown(bflViewRows(bankHubNow().month)).filter(bflPickable).forEach((row) => (on ? (BFL_PICK.on[row.item.key] = true) : delete BFL_PICK.on[row.item.key]));
  BFL_PICK.asked = false;
  bankStmtPaint();
}
/** the tax kind follows the account (the payee window's usual kind) until the person picks a kind; both account and kind, else nothing is laid */
function bflAnswer(held, field, value) {
  const next = Object.assign({}, held, { [field]: value });
  if (field === 'tax_kind') next.byPerson = !!value;
  else if (!next.byPerson) next.tax_kind = bflAsksKind() ? bgbUsualKind(value, bulkChart()) : '';
  return next;
}
/** the tax kind the line's own words point at, '' when they say nothing */
const bflOwnKind = (row) => (typeof bgpLineSuggestion === 'function' ? bgpLineSuggestion(row.item, bgbPack(), bgbEntry()).kind : '');
/** the common pick is not laid on a line whose words point at another tax kind: it asks for itself */
const bflUnsafe = (row, kind) => bflAsksKind() && !!bflOwnKind(row) && bflOwnKind(row) !== kind;
/** laid on the lines that have no answer, by the payee window's own door (ctl.resolveMany) */
function bflLay(rows, answer) {
  if (answer.account && (answer.tax_kind || !bflAsksKind()) && rows.length) bulkSheet().ctl.resolveMany(rows.map((row) => row.item.key), { account: answer.account, tax_kind: answer.tax_kind || undefined });
  bankStmtPaint();
}
function bflCommon(field, value) {
  BFL_PICK.all = bflAnswer(BFL_PICK.all, field, value);
  bflLay(bflTicked(bflViewRows(bankHubNow().month)).filter((row) => !bflIsIn(row) && bflTakesPick(row) && !bflUnsafe(row, BFL_PICK.all.tax_kind)), BFL_PICK.all);
}
/** the same for the ticked money in: each line its own entry, never one sum */
function bflCommonIn(field, value) {
  BFL_PICK.in = bflAnswer(BFL_PICK.in || {}, field, value);
  bflLay(bflTicked(bflViewRows(bankHubNow().month)).filter((row) => bflIsIn(row) && bflTakesPick(row) && !bflUnsafe(row, BFL_PICK.in.tax_kind)), BFL_PICK.in);
}
function bflOwn(field, value, key) {
  const rows = bflPickRows(bankHubNow().month).filter((row) => row.item.key === key && bflTakesPick(row)), answer = bflAnswer(BFL_PICK.own[key], field, value);
  if (!answer.byPerson && rows.some((row) => bflUnsafe(row, answer.tax_kind))) answer.tax_kind = ''; /* the account's usual kind is not filled in against the line's own words: the person picks */
  BFL_PICK.own[key] = answer;
  bflLay(rows, answer);
}
/** the same question and the same run as the Needs you tab's Add, only when every ticked line has its account; the books are read again when the run ends */
/** Accept with a line still unanswered: the lines are marked and the first is brought into sight */
function bflShowUnanswered() {
  BFL_PICK.asked = true;
  bankStmtPaint();
  const first = document.querySelector('.bfl-lines .is-asked');
  if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center' });
}
/** the money in and the money out of the ticked lines, said in the question */
const bflSumsWords = (sums) => '<p data-testid="bank-flow-confirm-sums">' + bkstE(tx('Money in') + ' ' + bkMoney(sums.in, bulkCurrency()) + ' · ' + tx('Money out') + ' ' + bkMoney(sums.out, bulkCurrency())) + '</p>';
/** add the ticked lines, after one question */
function bflAccept() {
  const ticked = bflTicked(bflViewRows(bankHubNow().month)), keys = ticked.map((row) => row.item.key);
  if (!keys.length || bulkSheet().posting || (typeof bghMayAct === 'function' && !bghMayAct()) || typeof confirmAsk !== 'function') return;
  if (ticked.some((row) => !row.ready && !bflAsksInvoice(row))) return bflShowUnanswered();
  if (bulkAskFirst(bflAccept)) return;
  delete window.bkPostNote; /* cap-bank-post.js owns the note; this run has said it */
  if (bankRowNow().key) bgrToggle(bankRowNow().key); /* an open card is closed first: the run is for the ticked lines, not the one */
  const invoiced = ticked.filter((row) => bflAsksInvoice(row) || bflAsksAgain(row));
  invoiced.forEach((row) => bulkSheet().ctl.invoice(row.item.key, BFL_PICK.holds ? 'held' : 'waits')); /* an empty tick is an answer too: the tax waits */
  const body = '<p>' + bkstE(txn('Adds {count} line, each as its own entry.', 'Adds {count} lines, each as its own entry.', keys.length, {})) + '</p>' + bflWaitWords(BFL_PICK.holds ? 0 : invoiced.length) + bflSumsWords(bflPickSums(ticked));
  confirmAsk(tx('Add these lines?'), body, tx('Yes, add them'), () => {
    BFL_PICK.on = {};
    return bulkRun(keys);
  });
}
if (typeof module !== 'undefined') module.exports = { bflPickSums, bflPickable, bflRest, bflMatches, bflInApart };
