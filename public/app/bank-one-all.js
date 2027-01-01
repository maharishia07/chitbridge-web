/* app/bank-one-all.js — "To post" on the one-screen Bank page holds EVERY open line of the account: the statement on the page and all its other unsigned statements, in one list (Athi, 31 Dec 2026: "it has to be together so the count matches").
 * ID        BKS014
 * OWNS      bnoElsewhere() (the open lines of the other statements) · bnoMerged(todo, elsewhere) (one list, by date) · bnoThereHtml(row) · bnoThere(value) / bnoWanted() / bnoSeen(frame) / bnoOpening(at) (a line of another statement is opened, the page standing still)
 *           bnoKeepCounts(todo, elsewhere) (each statement's count is kept from this list) · bnoAllSaid() · bnoAllWords(n) (what "Post all" takes)
 * CALLED BY bank-one.js (the figures, the tab, the list, the paint) · bank-one-line.js bnoOnScreen · bank-one-press.js bnoAllHtml · bank-one-choices.js (the press)
 * FLOW      cap-bank-others-open.js reads and pairs the other statements (the ONE reader the difference uses) ──▶ their open lines, each with its statement ──▶ merged with the page's rows ──▶ each statement's count is kept from the same list
 * ⭐ NO MERGED FILE: every statement is read on its own and its lines keep their own refs; a line of another statement is answered by opening its statement, where it is posted as any line is
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which lines are offered; never posts)
 */
'use strict';
const BNO_ALL = { kept: {} };
/** which of the month's statements is shown; how many lines are left is the "To post" count, said once */
function bnoFilesSaid(files) {
  const which = txf('Statement {i} of {n}', { i: files.length - files.findIndex((file) => file.id === BANK_ONE.chosen.id), n: files.length }); /* the dropdown lists the oldest first */
  return '<small data-testid="bno-files-said">' + bkbE(which) + '</small>';
}
/** the account on the page and its unsigned kept files: the set the account's own number is added over */
function bnoUnsigned() {
  const at = bnoAt(), account = at && bkhAccountByCode(at.code);
  return account ? bhcUnsigned(bkstNow().data, account) : [];
}
/** the open lines of the other unsigned statements, each with its statement (file_id); none while they are being read. A line the statement on the page holds is not listed twice */
function bnoElsewhere() {
  const others = bankOthers();
  if (!others.complete) return [];
  const unsigned = new Set(bnoUnsigned().map((file) => file.id));
  const here = new Set(bkbLineRows().map((row) => row.item && row.item.ref).filter(Boolean));
  return bankOthersSides(bankPageNow().ledger, [], others, '9999-12-31').unmatched_stmt.filter((line) => unsigned.has(line.file_id) && !here.has(line.ref_key));
}
/** the lines of another statement as items, for the one adder of lines' amounts (bulkSums) */
const bnoFarItems = (far) => far.map((line) => ({ line }));
/** one list: the page's rows and the other statements' lines, the oldest first */
function bnoMerged(todo, elsewhere) {
  const there = elsewhere.map((line) => ({ item: null, raw: line, date: line.date, narration: line.narration || '', there: line.file_id + '|' + line.ref_key }));
  if (!there.length) return todo; /* one statement: the page's own order stands */
  return todo.concat(there).sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
/** a line of another statement: the bank's words and amounts; its press reads its statement and opens it */
function bnoThereHtml(row) {
  const line = row.raw, amount = (side, minor) => '<td class="r" data-side="' + bkbE(side) + '">' + (minor ? bkbE(bnoMoney(minor)) : '') + '</td>'; /* a phone says the side before the amount, as on any line */
  return '<tr class="bno-row" data-bno-there="' + bkbE(row.there) + '" data-testid="bno-there"><td>' + bkbE(bnoDay(row.date)) + '</td><td>' + bkbE(row.narration) + '</td>' + amount(tx('In'), line.credit_minor) + amount(tx('Out'), line.debit_minor) + '<td>' +
    '<button type="button" data-cbsid="CMP005" class="btn" data-testid="bno-there-answer">' + bkbE(tx('Answer')) + '</button></td></tr>';
}
/** the press on such a line: its statement is read and the line opened. The address takes its month without leaving the page, so the find box and the list's place stay */
function bnoThere(value) {
  const cut = value.indexOf('|'), id = value.slice(0, cut), at = bnoAt(), account = bkhAccountByCode(at.code);
  const month = bnoFiles(account, at.month).some((file) => file.id === id) ? at.month : String(bkhKept(bkstNow().data).filter((file) => file.id === id)[0].period_to).slice(0, 7);
  BANK_ONE.want = value.slice(cut + 1);
  Object.assign(BANK_ONE, { chosen: { key: account.account_id + '/' + month, id }, open: '', pick: null, refused: '', said: '', ticked: {}, tab: 'todo' });
  history.replaceState(history.state, '', '#bank-one/' + encodeURIComponent(at.code) + '/' + month);
  bnoAgain();
}
/** true while a pressed line's statement is being read: the page on screen stands as it is until the whole list can be drawn again */
const bnoOpening = (at) => !!BANK_ONE.want && !(bnoRows(at) && bankOthers().complete);
/** the line that was pressed, now that its statement's rows are on the page */
function bnoWanted() {
  const row = BANK_ONE.want && bkbLineRows().filter((one) => one.item && one.item.ref === BANK_ONE.want)[0];
  BANK_ONE.want = '';
  if (row) { BANK_ONE.open = row.item.key; BNO_ALL.seek = Date.now() + 1500; }
}
/** a phone scrolls as a page: the line just opened from another statement is brought on screen, only when it is not already */
function bnoSeen(frame) {
  if (!(Date.now() < BNO_ALL.seek)) return; /* the paints that follow the opening (holds, counts) move the page again */
  setTimeout(() => { const row = frame.querySelector('.bno-row.on'), box = row && row.getBoundingClientRect(); if (box && (box.top < 60 || box.bottom > window.innerHeight)) row.scrollIntoView({ block: 'center' }); }, 250);
}
/** every unsigned statement's count is kept from the list just shown, so the account's number is the number of lines listed; written again when the books moved */
function bnoKeepCounts(todo, elsewhere) {
  const others = bankOthers();
  if (!others.complete || typeof bkbMayAct !== 'function' || !bkbMayAct()) return;
  const read = new Set(others.files.map((file) => file.id)), shown = BANK_ONE.chosen.id, books = (bankPageNow().ledger || []).length;
  bnoUnsigned().forEach((file) => {
    /* a second copy of the statement on the page is not read: it holds no line of its own */
    if (file.id !== shown && !read.has(file.id) && bankOthersFiles().some((one) => one.id === file.id)) return;
    if (file.id !== shown && !read.has(file.id) && file.open_lines === 0) return;
    const open = file.id === shown ? todo.length : elsewhere.filter((line) => line.file_id === file.id).length; /* sum-ok: a count of lines */
    const stamp = open + '@' + books;
    if (BNO_ALL.kept[file.id] === stamp && file.open_lines === open) return;
    BNO_ALL.kept[file.id] = stamp;
    bkstKeepCountOf(file, open, true);
  });
}
/** said under the tabs while the other statements are not in the list: being read, or one could not be */
function bnoAllSaid() {
  const others = bankOthers();
  if (others.complete || !bankOthersFiles().length) return '';
  return others.done ? tx('A statement could not be read: its lines are not listed.') : tx('Reading the other statements…');
}
/** what "Post all" takes, in its own words: beside a list of several statements it names the one it posts from */
function bnoAllWords(n) {
  if (!bnoElsewhere().length) return txf('Post all {n} filled lines', { n });
  const file = bnoUnsigned().filter((one) => one.id === BANK_ONE.chosen.id)[0] || {};
  const days = file.period_from === file.period_to ? bnoDay(file.period_to) : bnoDay(file.period_from) + ' – ' + bnoDay(file.period_to);
  return txf('Post {n} from the statement {days}', { n, days });
}
