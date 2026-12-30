/* app/bank-flow-views.js — step 2 of the Bank flow, the one choice above the list: To answer · For later · Answered, so a line put off or added by mistake is always found again.
 * ID        BKS014
 * OWNS      bflSaid (what Accept will post for a line, in words) · bflViews (the lines of each choice) · bflViewRows (the ones a tick and Accept reach) · bflViewSelect (the drop-down with the counts) · bflViewWithoutList · bflTieHtml (the lines the three do not hold) · bflShow · bflDoneRows · bflAnsweredHtml (the lines already in the books: what did it, and Undo)
 * CALLED BY bank-flow-pick.js (bflPickHtml, bflTickAll, bflCommon, bflAccept)
 * FLOW      the page's ONE grouping (bghGroups) ──▶ open lines (bflPickRows), less or only the ones put off (bghLater) · 'done' lines ──▶ a table; Undo is the old page's own (bankMayUndo, bkbLineAct)
 * ⭐ NOTHING IS WORKED OUT OR POSTED HERE: every amount is the statement line's own, the account is the books entry's own words.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which lines the Accept can reach; the door to Undo)
 */
'use strict';
/** who the money is from or to, in words */
const bflFromOrTo = (isIn, name) => txf(isIn ? 'Received from {name}' : 'Paid to {name}', { name });
/** the name of the customer or supplier a proposal names; '' when the page holds none */
function bflPartyName(item) {
  const id = item.event && item.event.party, known = id && typeof bkshParties === 'function' ? bkshParties().find((one) => one.id === id) : null;
  return (item.party && item.party.name) || item.partyName || (known ? partyNameOf(known) : '');
}
/** the other end of a transfer: the page's own words for cash, else the ledger's name; '' when the page holds no name */
function bflTransferWords(event, out) {
  const fixed = bkbWords['contra:' + event.from + '>' + event.to];
  if (fixed) return tx(fixed);
  const code = String((out ? event.to : event.from) || ''), hit = (BANK_PAGE.accts || []).find((one) => String(one.code) === code || one.role === code);
  return hit ? txf(out ? 'Transfer to {name}' : 'Transfer from {name}', { name: hit.name }) : '';
}
/** kinds that are whole in their own words */
const BFL_KIND_SAID = { loan_taken: 'Loan received', loan_repaid: 'Loan repaid', walkin_day: 'Sales paid into the bank' };
/** the kinds that need the name of who */
const BFL_PARTY_KINDS = { payment_received: 'Invoice {no}', payment_made: 'Bill {no}', sale_bill: '', return: '', cheque_dishonoured: '' };
/** who the money of this line is from or to, a new customer or supplier said as new; '' when the proposal names nobody */
function bflPartyWords(item) {
  const name = bflPartyName(item);
  if (!name) return '';
  const fresh = item.party && item.party.status === 'new' ? ' (' + tx(item.party.kind === 'supplier' ? 'new supplier' : 'new customer') + ')' : '';
  return bflFromOrTo(!(item.line.debit_minor > 0), name) + fresh; /* sum-ok: a zero test: is the line money out */
}
/** a line that names an account: the account's name, then from or to whom */
function bflSaidAccount(item) {
  const event = item.event;
  const account = typeof bgbAccountName === 'function' ? bflNamed(event.class, bgbAccountName(bulkChart(), event.class) || event.class) : '';
  return [account, bflPartyWords(item)].filter(Boolean).join(' · ');
}
/** what a party line is, when the name alone does not say it */
const BFL_PARTY_WHAT = { cheque_dishonoured: () => tx('Returned cheque'), return: () => tx('Refund of a sale'), sale_bill: () => tx('A sale') };
/** a line between the shop and a customer or supplier: what it is, the name, the bills it settles; '' without a name */
function bflSaidParty(item) {
  const type = item.event.type, partyWords = bflPartyWords(item);
  if (!partyWords) return '';
  const bills = (item.against || []).map((one) => one.bill_no).filter(Boolean).join(', ');
  const what = BFL_PARTY_WHAT[type] ? BFL_PARTY_WHAT[type]() : '';
  return [what, partyWords, bills && BFL_PARTY_KINDS[type] ? txf(BFL_PARTY_KINDS[type], { no: bills }) : ''].filter(Boolean).join(' · ');
}
/** a transfer between two of the shop's own places: the other end */
const bflSaidTransfer = (item) => bflTransferWords(item.event, item.line.debit_minor > 0); /* sum-ok: a zero test */
/** an entry written by hand has words only when it is the owner's drawings */
const bflSaidByHand = (item) => (item.event.drawings ? tx('Drawings') : '');
/** a kind's fixed words: tax paid is said as the Bank lines say it */
const bflKindSaid = (type) => (type === 'tax_payment' ? CBBankLines.KIND_WORDS.tax_payment : BFL_KIND_SAID[type]);
/** every other kind: its fixed words, or nothing */
function bflSaidFixed(item) {
  const said = bflKindSaid(item.event.type);
  return said ? tx(said) : '';
}
/** which of the above says a kind of line */
const BFL_SAID_BY = { payment_received: bflSaidParty, payment_made: bflSaidParty, sale_bill: bflSaidParty, return: bflSaidParty, cheque_dishonoured: bflSaidParty, contra: bflSaidTransfer, manual: bflSaidByHand };
/** WHAT Accept will post for a line, in the page's words; '' = nothing to show, and a line with nothing to show is never ready */
function bflSaid(item) {
  const event = item.event;
  if (!event) return '';
  if (event.class) return bflSaidAccount(item);
  return (Object.prototype.hasOwnProperty.call(BFL_SAID_BY, event.type) ? BFL_SAID_BY[event.type] : bflSaidFixed)(item);
}
/** the month's lines the books already hold */
function bflDoneItems(month) {
  return [].concat(...(bghGroups().done || []).map((group) => group.items)).filter((item) => item && item.line && String(item.line.date || '').startsWith(month))
    .sort((a, b) => String(a.line.date).localeCompare(String(b.line.date)));
}
/** the month's lines by choice: { answer: rows, later: rows, answered: items } */
function bflViews(month) {
  const hub = typeof bhtAccount === 'function' ? bhtAccount() : null, later = hub && typeof bghLater === 'function' ? bghLater(hub) : new Set();
  const rows = bflPickRows(month);
  return { answer: rows.filter((row) => !later.has(row.item.ref)), later: rows.filter((row) => later.has(row.item.ref)), answered: bflDoneItems(month), all: rows };
}
/** the choice in force: the one pressed on this month, else To answer */
const bflViewNow = () => BFL_PICK.show || 'answer';
/** the lines a tick, "Select all" and Accept can reach: only those of the choice on screen, never a hidden one */
const bflViewRows = (month) => (bflViewNow() === 'answered' ? [] : bflViews(month)[bflViewNow()]);
/** the switch over the list: the lines still to reconcile (the choice beside it), or every line of the month with the booked ones among them */
function bflSwitchHtml() {
  const all = bflViewNow() === 'all';
  const press = (on, which, testid, words) => '<button type="button" data-cbsid="CMP005" class="bks-btn" data-testid="' + testid + '" aria-pressed="' + on + '" data-which="' + which + '" onclick="bflShow(this.dataset.which)">' + bkstE(words) + '</button>';
  return '<div class="bfl-switch">' + press(!all, 'answer', 'bank-flow-open', tx('Unreconciled')) + press(all, 'all', 'bank-flow-every', tx('All transactions')) + '</div>';
}
function bflShow(which) {
  Object.assign(BFL_PICK, { show: which, on: {}, asked: false, find: '' });
  if (bankRowNow().key) bgrToggle(bankRowNow().key); /* an open card belongs to the list being left; the toggle paints */
  else bankStmtPaint();
}
const BFL_CHOICES = [['answer', 'To answer'], ['later', 'For later'], ['answered', 'Answered']];
/** the month's OTHER kept statements that still have lines to answer, or were never counted: the step shows one statement at a time; '' read id = the page cannot tell which is shown, so nothing is said */
function bflOthers() {
  const account = typeof bhtAccount === 'function' ? bhtAccount() : null, now = account && typeof bankHubNow === 'function' ? bankHubNow() : null;
  if (!now || !now.readId || typeof bkcFilesOver !== 'function') return [];
  return bkcFilesOver(account, now.month).filter((file) => file.id !== now.readId && bflFileWaits(file));
}
/** a kept statement with lines to answer, or never counted: the one test of "not all in the books" */
const bflFileWaits = (file) => file.open_lines > 0 || file.open_lines === null;
/**
 * The oldest kept statement of this account that ends before `from` and is not all in the books (waits, and is not signed off); one that ends before the books start is in the opening already. null when none, or
 * when the page has not read the list of kept statements (then nothing is said).
 */
function bflEarlierWaiting(account, from, start) {
  const data = typeof bhtBankState === 'function' ? bhtBankState().data : null;
  if (!account || !data || !from) return null;
  const files = typeof bkhKept === 'function' ? bkhKept(data) : data.files;
  const waits = files.filter((file) => file.account_id === account.account_id && String(file.period_to || '') && String(file.period_to) < String(from) && !(start && String(file.period_to) < String(start)) && bflFileWaits(file) && !(typeof bkhFileSigned === 'function' && bkhFileSigned(account, file)));
  return waits.sort((a, b) => String(a.period_to).localeCompare(String(b.period_to)))[0] || null;
}
/** each of them said, with the one press that reads it */
function bflOtherHtml() {
  return bflOthers().map((file) => {
    const span = { from: bkDate(file.period_from), to: bkDate(file.period_to) };
    const words = file.open_lines === null ? txf('Another statement of this month is not counted yet: {from} to {to}.', span)
      : txn('Another statement of this month has {count} line to answer: {from} to {to}.', 'Another statement of this month has {count} lines to answer: {from} to {to}.', file.open_lines, span);
    return '<p class="pe-warn" role="status" data-testid="bank-flow-other">' + bkstE(words) + ' <button type="button" data-cbsid="CMP005" class="bks-btn" data-testid="bank-flow-other-read" data-file="' + bkstE(file.id) + '" onclick="bflReadOther(this)">' + bkstE(tx('Answer that statement')) + '</button></p>';
  }).join('');
}
/** read a named statement through the one reader, keep to it and go to its lines; unsent answers on the shown one ask first */
function bflReadOther(button) {
  const account = bhtAccount(), now = bankHubNow(), data = account && bhtBankState().data, file = data && (typeof bkhKept === 'function' ? bkhKept(data) : data.files).filter((one) => one.account_id === account.account_id && one.id === button.getAttribute('data-file'))[0];
  if (!file) return;
  const read = () => {
    now.pick = file.id;
    const first = String(file.period_from || '').slice(0, 7), last = String(file.period_to || '').slice(0, 7);
    if (now.month < first || now.month > last) bhtSetMonth(last); /* a statement of another month of the shown one: its own month */
    BFL_PICK.key = ''; /* ticks and answers laid on the other statement's lines do not carry over */
    return bghReadFile(file, account).then(() => (now.tab !== 'needs' && typeof bflStep === 'function' ? bflStep(account.code, 'needs', now.month) : undefined)).catch((failure) => bkQuiet('bank-flow-other', failure));
  };
  return typeof CBUnsaved !== 'undefined' && CBUnsaved.leave ? CBUnsaved.leave(read) : read();
}
function bflViewSelect(views) {
  if (bflViewNow() === 'all') return '';
  return '<select data-cbsid="CMP005" class="inp bfl-sel" data-testid="bank-flow-show" aria-label="' + bkstE(tx('Show')) + '" onchange="bflShow(this.value)">' +
    BFL_CHOICES.map((choice) => '<option value="' + choice[0] + '"' + (bflViewNow() === choice[0] ? ' selected' : '') + '>' + bkstE(tx(choice[0] === 'answer' && bflOthers().length ? 'To answer on this statement' : choice[1]) + ' (' + views[choice[0]].length + ')') + '</option>').join('') + '</select>';
}
/** how the line came into the books: accepted here, added from the line, or matched to an entry made elsewhere; and the rule or payee words, when there are any */
function bflWhatDidIt(item, row) {
  const words = typeof bgtReasonOf === 'function' ? bgtReasonOf(item) : '';
  const made = bankLineEntries(row).some((entry) => bankEntryMadeHere(entry.entry_no) === true);
  const matched = row.how && typeof BKB_HOW !== 'undefined' && BKB_HOW[row.how] ? tx('Matched by') + ' ' + tx(BKB_HOW[row.how]) : tx('Already in your books');
  const how = row.status === 'accepted' ? tx('You accepted it') : made ? tx('Added from this line') : matched;
  return [how, words].filter(Boolean).join(' · ');
}
/** an entry with a customer or supplier: the same words as before Accept, then the other account when it says more */
function bflDoneParty(line, isIn) {
  const other = line.other && line.other.name !== line.party_name ? line.other.name : '';
  return [bflFromOrTo(isIn, line.party_name), other].filter(Boolean).join(' · ');
}
/** an entry with no customer or supplier: the other account in the books' own words */
function bflDoneOther(line) {
  return typeof bkLgOtherWords === 'function' ? bkLgOtherWords(line) : [line.other && line.other.name, line.party_name].filter(Boolean).join(' · ');
}
/** the account the line's entry went to, by the books' own words; said in words when the page holds none, never an empty space */
function bflDoneAccount(row, isIn) {
  const entry = row ? bankLineEntries(row)[0] : null, line = entry ? bankLedgerRowOf(entry.entry_id) : null;
  if (line && line.party_name) return bflDoneParty(line, isIn);
  return (line && bflDoneOther(line)) || tx('Account not shown here: see the Day book');
}
/** what one booked line shows, under the same columns as the open ones: no tick; the account, what did it and Undo */
function bflDoneParts(item, rows, signed) {
  const row = rows.get(item);
  const undo = !signed && row && bankMayUndo(row) && !bkbReadOnly() ? ' <button type="button" data-cbsid="BKS014-B37" class="bks-btn" data-testid="bank-line-undo" data-key="' + bkstE(item.key) + '" onclick="bkbLineAct(this.dataset.key,\'undo\')">↶ ' + bkstE(tx('Undo')) + '</button>' : '';
  const account = '<span data-testid="bank-flow-done-account">' + bkstE(bflDoneAccount(row, item.line.credit_minor > 0)) + '</span>' + (row ? '<small data-testid="bank-flow-did">' + bkstE(bflWhatDidIt(item, row)) + '</small>' : ''); /* sum-ok: a zero test: did the money come in */
  return { tick: '', date: bkstE(bkDate(item.line.date)), words: bkstE(item.line.narration || ''), moneyIn: bflAmountCell(item.line.credit_minor, 'in'), moneyOut: bflAmountCell(item.line.debit_minor, 'out'), account: '<div class="bfl-done"><div>' + account + '</div>' + undo + '</div>', open: '', asked: false };
}
/** the booked lines of the month as the list's rows */
function bflDoneRows(account, month) {
  const signed = bflSigned(account, month), rows = bghPageRows();
  return bflViews(month).answered.map((item) => ({ id: item.key, item, parts: bflDoneParts(item, rows, signed) }));
}
/** is the month signed off (a sign-off that no longer agrees with the books still counts) */
function bflSigned(account, month) {
  return (typeof bkcSigned === 'function' && !!bkcSigned(account, month)) || (typeof bkhNewestCovering === 'function' && !!bkhNewestCovering(account, month));
}
/** a signed month: no line is undone here until the sign-off is re-opened (as "Undo this statement", api lib/bank-statement-undo.js); step 4 holds the Re-open */
function bflSignedHtml(account, month) {
  /* only the newest sign-off can be re-opened: with a later month signed, the words and the press go there first */
  const newest = typeof bkhNewestSignOff === 'function' ? String((bkhNewestSignOff(account) || {}).period_to || '').slice(0, 7) : '', first = newest > month ? newest : month;
  const words = first === month ? tx('This month is signed off. Re-open the sign-off first, then undo a line.') : txf('This month is signed off. Re-open the sign-off of {m} first: only the newest can be re-opened.', { m: bkhMonthLong(first) });
  return '<p class="pe-warn" role="status" data-testid="bank-flow-shut">' + bkstE(words) + ' ' + bflPress('months', account, first, bkstE(tx('4 Sign off')), 'bank-flow-go-signoff', 'bks-link') + '</p>';
}
/** a locked month says before the press where the reversal will be dated (api lib/books-reversal-date.js: the first open day), so Undo stays */
function bflLockedHtml(month, items) {
  const lock = typeof CBBankLock !== 'undefined' && items.length ? CBBankLock.lockedOf(typeof bkshMonthRows === 'function' ? bkshMonthRows() : [], items[0].line.date) : null;
  return lock ? '<p class="pe-warn" role="status" data-testid="bank-flow-locked">' + bkstE(txf('{m} is locked: a reversal is dated in the next open month.', { m: bkhMonthLong(month) })) + '</p>' : '';
}
function bflAnsweredHtml(account, month, items) {
  if (!items.length) return '<p class="pe-note" data-testid="bank-flow-none-done">' + bkstE(tx('No line of this month is in your books yet.')) + '</p>';
  return (bflSigned(account, month) ? bflSignedHtml(account, month) : bflLockedHtml(month, items)) + '<div class="bfl-lines bfl-cbl" id="bfl_lines" data-testid="bank-flow-lines"></div>';
}
/** the month's statement lines the three choices do not hold, named by their reason, so the counts tie; nothing when there is no rest */
function bflTieHtml(month, views) {
  const said = [];
  if (typeof bankPageNow === 'function' && typeof bkbLineRow === 'function') {
    const total = (bankPageNow().rows || []).map(bkbLineRow).filter((row) => String(row.date).slice(0, 7) === month && row.status !== 'books').length; /* sum-ok: a count of the month's statement lines */
    const counts = bankLineCounts(month);
    let left = total - views.answer.length - views.later.length - views.answered.length; /* sum-ok: a count of lines */
    const before = Math.max(0, Math.min(counts.opening, left));
    if (before) said.push(txn('{count} line is from before your books start ({date}).', '{count} lines are from before your books start ({date}).', before, { date: bkDate(booksStartOf()) }));
    left -= before; /* sum-ok: a count of lines */
    const waits = Math.max(0, Math.min(counts.waiting, left));
    if (waits) said.push(txn('{count} line waits for the owner.', '{count} lines wait for the owner.', waits, {}));
    left -= waits; /* sum-ok: a count of lines */
    if (left > 0) said.push(txn('{count} line is not in your books.', '{count} lines are not in your books.', left, {}));
  }
  return said.length ? '<p class="pe-note" data-testid="bank-flow-tie">' + bkstE(said.join(' ')) + '</p>' : '';
}
/** the choices with no tick list: Answered (the table), or a choice that has no line now */
function bflViewWithoutList(account, month, views, choice) {
  const note = (words, testid) => '<p class="pe-note" data-testid="' + testid + '">' + bkstE(tx(words)) + '</p>';
  const body = bflViewNow() === 'all' ? bflRestHtml(month)
    : bflViewNow() === 'answered' ? bflAnsweredHtml(account, month, views.answered)
    : bflViewNow() === 'later' ? note('No line is put off for later.', 'bank-flow-none-later')
      : views.later.length ? note('Only lines put off for later are left.', 'bank-flow-only-later') : bflRestHtml(month);
  return '<section class="bfl-pick" data-testid="bank-flow-pick">' + bflFiguresHtml() + bflSwitchHtml() + '<div class="bfl-tools">' + choice + '</div>' + bflTieHtml(month, views) + bflOtherHtml() + body + '</section>';
}
/** a statement by its days; with more than one in the month each name is the press that reads it (bank-flow-views.js bflReadOther) */
function bflFileName(file, press) {
  const words = bkstE(txf('Statement {from} to {to}', { from: bkDate(file.period_from), to: bkDate(file.period_to) }));
  return press ? '<button type="button" data-cbsid="CMP005" class="bks-link" data-testid="bank-flow-file" data-file="' + bkstE(file.id) + '" onclick="bflReadOther(this)">' + words + '</button>' : words;
}
/** the server's count of a kept statement's lines to answer; a file never counted says so (never 0); a server that sends no count says nothing */
function bflFileCount(file) {
  if (file.open_lines === undefined) return '';
  const words = file.open_lines === null ? tx('not counted yet') : file.open_lines > 0 ? txn('{count} line to answer', '{count} lines to answer', file.open_lines, {}) : tx('nothing to answer');
  return ' <small data-testid="bank-flow-file-count">· ' + bkstE(words) + '</small>';
}
/** step 1: the statements that touch the month */
function bflFilesHtml(files, account) {
  return '<div data-testid="bank-flow-files">' + (files.length ? files.map((file) => '<p>' + bflFileName(file, files.length > 1) + bflFileCount(file) + '</p>').join('') : '<p class="pe-note">' + bkstE(tx('No statement')) + '</p>') + bhtStatementsHtml(account) + '</div>';
}
if (typeof module !== 'undefined') module.exports = { bflViews, bflViewRows, bflOthers, bflOtherHtml, bflReadOther };
