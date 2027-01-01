/* app/bank-guess-tabs.js — the bodies of Guessed, Needs you and All lines on a bank account's page (bank flow slice 2, 17 Dec 2026)
 * OWNS      bghTabHtml (one tab's body) · bghAllActions (All lines: a line's existing actions) · bghCountOf (the number on a tab) · bghLoad (read the newest file into the page's controller, then come back) · bghYesPress / bghYesSure (the Yes buttons) · bghLaterPress (Ask me later) · bghAnswerPress (opens the existing answer dialog)
 * CALLED BY bank-hub-tabs.js (bhtLinesHtml and bhtTabsHtml, one line each); tests e2e/bank-guess-tabs.test.cjs
 * FLOW      BKSH.ctl (the controller the Bank page runs for the file read) -> bgtGroupsOf (bank-guess-tiers.js) -> rows. A tab with no controller for this account offers "Read the lines" and shows NO count (a stale count is never shown)
 * ⭐ READS ONLY: nothing is posted here; Yes goes to bank-guess-yes.js, an answer goes to the existing dialog (bankSheetOpen) with its searchable own-ledger picker and its "use this for N similar" press
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS020
 * OWNER     cb-finance
 * RISK      money (reads; it offers the Yes)
 */
'use strict';
const BANK_GUESS_GROUPS = { groups: {} };
/** the page's shared BKSH object, read through one door */
const bghSheet = () => BKSH;
/** the open row of the Needs you tab (bank-guess-row.js), read through one door */
const bghRow = () => BANK_ROW;
/** the controller holds the lines of THIS account's page */
const bghPrimed = (account) => !!(typeof BKSH !== 'undefined' && bghSheet().ctl && bghSheet().key === bkshKey() && String(bkshStatementAccount().code || '') === String(account.code));
/** the page's groups, made from the controller once per paint */
function bghGroups() {
  if (BGH_HELD) return BGH_HELD.groups || (BGH_HELD.groups = bghGroupsMade());
  return bghGroupsMade();
}
/** SPD-1223: within ONE page paint the lines cannot change, yet the tab counts and the body each made the groups again (4 times, 0.3 s at 2,000 lines): the paint holds the groups it made and lets them go when it ends */
let BGH_HELD = null;
function bghHold(paint) {
  if (BGH_HELD) return paint();
  BGH_HELD = { words: new Map() };
  try {
    return paint();
  } finally {
    BGH_HELD = null;
  }
}
function bghGroupsMade() {
  const model = bghSheet().ctl.view();
  return bgtGroupsOf(model.items, model.results, (words) => (typeof bulkPhrase === 'function' ? bulkPhrase(words) : typeof CBBankRecon !== 'undefined' && CBBankRecon.phrase ? CBBankRecon.phrase(words) : String(words || '')), CBBankPreviewUIAsks.sureOf, bghNotToAnswer());
}
/** SPD-1223: the words of a day or an amount, written once per paint (2,000 lines carry ~365 days, 0.9 ms each); outside a paint they are written as before, so a changed language or zone is never stale */
function bghWords(kind, value, write) {
  if (!BGH_HELD) return write();
  const key = kind + '|' + value;
  if (!BGH_HELD.words.has(key)) BGH_HELD.words.set(key, write());
  return BGH_HELD.words.get(key);
}
/** the number on a tab, or '' when the lines are not on the page */
function bghCountOf(account, tabName) {
  if (!bghPrimed(account) || !{ guessed: 1, needs: 1, all: 1 }[tabName]) return '';
  const counts = bgtCountsOf(bghGroups());
  return counts[tabName === 'all' ? 'all' : tabName];
}
const bghPlace = (account) => String(account.code);
const bghLater = (account) => bgtLaterSet(window.localStorage, bghPlace(account));
/** the ledger's name from the chart the page holds, else its code */
const bghLedgerName = (code) => { const hit = (BANK_PAGE.accts || []).filter((one) => String(one.code) === String(code))[0], party = /^party:/.test(String(code)) ? bkshParties().filter((one) => one.id === String(code).slice(6))[0] : null; return hit ? hit.name : party ? partyNameOf(party) : bghUnnamed(code); }; /* BANK-YES-UUID-1: a party is named by the one party-name helper, never by its id */
/** a party the page cannot name: never its id (a uuid), else the words after party: */
const bghUnnamed = (code) => { const rest = String(code).replace(/^party:/, ''); return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(rest) ? tx('the customer or supplier') : rest; };
/** the small print of a line: its carried amount, the tax it carries, the reason */
function bghSmallPrint(item) {
  const line = item.line || {}, minor = line.debit_minor > 0 ? line.debit_minor : line.credit_minor, hasTax = item.tax && item.tax.tax_minor > 0; /* sum-ok: signs of carried figures, nothing is added */
  return [bghWords('m', minor, () => bkbFig(minor)), hasTax ? txf('{t} {n}', { t: packWord('taxName'), n: bghWords('m', item.tax.tax_minor, () => bkbFig(item.tax.tax_minor)) }) : '', bgtReasonOf(item) ? tx(bgtReasonOf(item)) : ''].filter(Boolean).join(' · ');
}
/** one line of a group or a list: date, words, the small print, and what the caller adds (a button or a tier word) */
function bghLineHtml(item, extra, lead) {
  const line = item.line || {};
  return '<div class="bht-row" data-testid="bank-line-' + bkstE(item.key) + '">' + (lead || '') + '<span class="grow"><b>' + bkstE(bghWords('d', line.date, () => bkDate(line.date)) + ' · ' + String(line.narration || '').slice(0, 80)) + '</b><br><small>' + bkstE(bghSmallPrint(item)) + '</small></span>' + (extra || '') + '</div>';
}
/** where a group's lines go, in words: the party's name for a party's ledger, else the ledger's name; '' with no ledger */
function bghGoesTo(group) {
  const party = group.items[0].party && group.items[0].party.name;
  if (!group.ledger) return '';
  return /^party:/.test(group.ledger) && party ? party : bghLedgerName(group.ledger);
}
/** a group of lines: its words, how many, where they go, a tick box (Sure tier) and its own Yes */
function bghGroupHtml(group, tick) {
  const may = bghMayAct();
  BANK_GUESS_GROUPS.groups[group.id] = group;
  const id = bkstE(group.id), label = bghGoesTo(group), head = '<b>' + bkstE(group.phrase || tx('Lines without words')) + '</b> · ' + bkstE(txn('{count} line', '{count} lines', group.keys.length) + (label ? ' → ' + label : ''));
  group.label = group.phrase + (label ? ' → ' + label : '');
  return '<div class="bht-group" data-testid="bank-group"><div class="bht-row">' + (tick && may ? '<input data-cbsid="BKS014-I32" type="checkbox" checked data-g="' + id + '" data-testid="bank-group-tick" aria-label="' + bkstE(tx('Include this group')) + '">' : '') + '<span class="grow">' + head + '</span>' +
    (may ? '<button data-cbsid="BKS014-B38" type="button" class="bks-btn" data-testid="bank-group-yes" data-g="' + id + '" onclick="bghYesPress(this)">' + bkstE(tx('Yes')) + '</button>' : '') + '</div>' + group.items.map((item) => bghLineHtml(item)).join('') + '</div>';
}
/** the Guessed tab: Sure, then Likely, each with its groups; the Sure tier has ONE Yes over the ticked groups */
function bghGuessedHtml(groups) {
  const sure = groups.sure.length ? '<h4>' + bkstE(tx('Sure')) + '</h4><div class="pe-note">' + bkstE(tx('The amount is exactly one open invoice or bill of the party the words name.')) + '</div>' + (bghMayAct() ? '<button data-cbsid="BKS014-B39" type="button" class="bks-btn" data-testid="bank-sure-yes" onclick="bghYesSure()">' + bkstE(tx('Yes to every ticked group')) + '</button>' : '') + groups.sure.map((one) => bghGroupHtml(one, true)).join('') : '';
  const likely = groups.likely.length ? '<h4>' + bkstE(tx('Likely')) + '</h4><div class="pe-note">' + bkstE(tx('Guessed from words you or your books have used before. A Yes adds the line as it is shown.')) + '</div>' + groups.likely.map((one) => bghGroupHtml(one, false)).join('') : '';
  const board = bghMayAct() && typeof bgbBoardHtml === 'function' ? bgbBoardHtml([].concat(...groups.likely.map((one) => one.items)), 'guessed') : ''; /* the same group board as Needs you, over the likely guesses */
  return board + sure + likely || '<div class="pe-note" data-testid="bank-guess-none">' + bkstE(tx('Nothing is guessed on this statement.')) + '</div>';
}
/** may this seat answer or add a line: the Bank page's one rule (cap-bank.js bkbMayAct). A reader sees the lines and draws no Answer, Yes or tick */
const bghMayAct = () => typeof bkbMayAct !== 'function' || bkbMayAct();
/** the Answer button of a line: the ONE button, drawn on Needs you and on All lines (it opens the answer in the row) */
const bghAnswerButton = (item) => !bghMayAct() ? '' : '<button data-cbsid="BKS014-B30" type="button" class="bks-btn" data-testid="bank-line-answer" data-key="' + bkstE(item.key) + '" onclick="bghAnswerPress(this)">' + bkstE(tx('Answer')) + '</button>';
/** the buttons of a Needs you line: Answer, and Ask me later (or Put back on the list for a line already asked later) */
function bghNeedButtons(item, asked) {
  const ref = bkstE(item.ref);
  return '<span class="bht-btns">' + bghAnswerButton(item) +
    (asked
      ? '<button data-cbsid="BKS014-B32" type="button" class="bks-btn" data-testid="bank-line-later" data-ref="' + ref + '" onclick="bghLaterPress(this)">' + bkstE(tx('Put back on the list')) + '</button>'
      : '<button data-cbsid="BKS014-B31" type="button" class="bks-btn" data-testid="bank-line-later" data-ref="' + ref + '" onclick="bghLaterPress(this)">' + bkstE(tx('Ask me later')) + '</button>') + '</span>';
}
/** SPD-1223: a statement of 10,000 lines drew 10,000 rows (86,000 nodes, 3.7 s); the tab draws a page of them and says "Show 300 more" with the shared control (CBList.moreControl). The filters, the counts and Select all read the WHOLE list, never the drawn rows; the open row is always drawn. */
const BGH_PAGE = 300, BGH_DRAWN = { needs: BGH_PAGE, all: BGH_PAGE };
function bghWindow(list, tab) {
  const open = bghRow().key ? list.findIndex((item) => item.key === bghRow().key) : -1, cut = Math.max(BGH_DRAWN[tab], open + 1);
  if (list.length <= cut) return { list, more: '' };
  return { list: list.slice(0, cut), more: '<div data-testid="bank-lines-more" data-bgh-tab="' + tab + '">' + CBList.moreControl(txf, 'bank-' + tab, cut, list.length, BGH_PAGE) + '</div>' }; /* the one shared "Show n more" control (list-ctl.js), driving this tab's own window */
}
/** a press on the shared "Show n more" control under a tab's rows asks that tab for another page (one listener for the page) */
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', (press) => { const box = press.target.closest && press.target.closest('[data-bgh-tab]'); if (box && press.target.closest('[data-cbl-more]')) bghMore(box.dataset.bghTab); });
/** "Show 300 more": the tab draws another page of its lines */
function bghMore(tab) {
  BGH_DRAWN[tab] += BGH_PAGE;
  bankStmtPaint();
}
/** switch bankwin: with a board, the groups only, the lines one press away */
function bghWindowed(board) {
  return !!board && typeof bwnOn === 'function' && bwnOn();
}
const bghBulkBar = (now) => (typeof bulkBarHtml === 'function' ? bulkBarHtml(now) : '');
/** the lines waiting (or that nothing does), then the ones asked about later, folded */
function bghListHtml(drawn, checking, held, row) {
  return (drawn.list.map((item) => row(item, false)).join('') + drawn.more || (checking ? '' : '<div class="pe-note" data-testid="bank-needs-none">' + bkstE(tx('Nothing waits for you on this statement.')) + '</div>')) +
    (held.length ? '<details data-testid="bank-later"><summary>' + bkstE(txn('{count} line for later', '{count} lines for later', held.length)) + '</summary>' + held.map((item) => row(item, true)).join('') + '</details>' : '');
}
/** the Needs you tab: each line with its reason, Answer (the existing dialog) and Ask me later; the lines asked about later are folded below */
function bghNeedsHtml(account, groups) {
  const later = bghLater(account), items = bgtByDate([].concat(...groups.needs.map((one) => one.items))), now = items.filter((item) => !later.has(item.ref)), held = items.filter((item) => later.has(item.ref));
  const row = (item, asked) => bghLineHtml(item, bghNeedButtons(item, asked) + (item.key === bghRow().key ? bgrOpenHtml() : ''), typeof bulkTickHtml === 'function' ? bulkTickHtml(item) : '');
  const shownNow = typeof bulkRows === 'function' ? bulkRows(now) : now, checking = typeof bulkReviewing === 'function' && bulkReviewing();
  const drawn = bghWindow(shownNow, 'needs');
  const board = bghMayAct() && typeof bgbBoardHtml === 'function' ? bgbBoardHtml(now) : '', windowed = bghWindowed(board);
  if (windowed && bwnListOnly() && !checking) return bwnMonthHtml() + board + bwnOneHtml(now);
  return (windowed ? bwnMonthHtml() + bwnOneHtml(now) : '') + board + bghBulkBar(now) + bghListHtml(drawn, checking, held, row);
}
/** the Bank page's own row of every controller item, read once per paint (the pairing bkbRawOfKey reads for one key: the row the reconciliation list draws, with its entry and its accept) */
const bghPageRows = () => new Map((BANK_PAGE.rows || []).filter((row) => row.i !== undefined).map((row) => [bkshItemOf(row), row]));
/** walk 24 Dec: what a line on All lines offers, the actions it already has elsewhere and no new one. A line that waits or is guessed: Answer (it opens in the row). A line in the books: the entry's number and, where the row's own rule offers it (bankMayUndo), the row's own Undo (bkbLineAct: the function the row's button runs) */
function bghAllActions(item, tier, rows) {
  if (tier !== 'done') return '<span class="bht-btns">' + bghAnswerButton(item) + '</span>' + (item.key === bghRow().key ? bgrOpenHtml() : '');
  const row = rows.get(item), numbers = row ? (row.books || []).map((one) => one.entry_no).filter(Boolean) : [];
  if (!numbers.length) return '';
  return '<span class="bht-btns"><span class="mono" data-testid="bank-line-entry">' + bkstE(numbers.join(', ')) + '</span>' +
    (bankMayUndo(row) && !bkbReadOnly() ? '<button data-cbsid="BKS014-B37" type="button" class="bks-btn" data-testid="bank-line-undo" data-key="' + bkstE(item.key) + '" onclick="bkbLineAct(this.getAttribute(\'data-key\'), \'undo\')">↶ ' + bkstE(tx('Undo')) + '</button>' : '') + '</span>';
}
/** All lines: every line with where it stands and what can be done with it */
function bghAllHtml(groups) {
  const names = { sure: 'Sure', likely: 'Likely', needs: 'Needs you', done: 'Already in your books' };
  const tierOf = new Map(), standing = bghStanding(), held = bghNotToAnswer(standing);
  ['sure', 'likely', 'needs', 'done'].forEach((tier) => groups[tier].forEach((group) => group.items.forEach((item) => tierOf.set(item, tier))));
  const drawn = bghWindow(bgtByDate([...tierOf.keys()]), 'all'), rows = bghPageRows();
  const lines = drawn.list.map((item) => bghLineHtml(item, '<span class="bht-tier" data-testid="bank-line-tier">' + bkstE(tx(held(item) ? CBBankLines.STATUS[bghStandingOf(standing, item)] : names[tierOf.get(item)])) + '</span>' + (bghStandingOf(standing, item) === 'waiting' ? '<span class="bht-btns">' + CBBankWaiting.doorHtml() + '</span>' : bghAllActions(item, tierOf.get(item), rows)))).join('') + drawn.more; /* FW3-01 (g): every line oldest first, its tier named beside it */
  return lines || '<div class="pe-note">' + bkstE(tx('No lines on this statement.')) + '</div>';
}
/** the body of one line tab, or the way to read the lines when the page has none */
function bghTabHtml(account, file, tabName) {
  if (!bghPrimed(account)) return '<div class="pe-note" data-testid="bank-hub-lines-say">' + bkstE(tx('Read the lines to see them here.')) + '</div>';
  const groups = bghGroups();
  const question = typeof bulkQuestionHtml === 'function' ? bulkQuestionHtml() : '';
  return question + (tabName === 'guessed' ? bghGuessedHtml(groups) : tabName === 'needs' ? bghNeedsHtml(account, groups) : bghAllHtml(groups));
}
/** the reader paints its lines in more than one step (the books' side arrives after the file); come back to the account page only once the lines are ready and have had a moment to finish painting, else a late paint takes the page over again */
async function bghReadSettled(account) {
  const tick = () => new Promise((done) => setTimeout(() => done(false), 100));
  let waited = 0, painted = false;
  for (; waited < 8000 && !bghPrimed(account); waited += 100) await tick();
  const primed = typeof BANK_PAGE !== 'undefined' ? BANK_PAGE.primed : null; /* the last paint of this reading (cap-bank.js bankRun) */
  if (!primed) return new Promise((done) => setTimeout(done, 400));
  for (; waited < 8400 && !painted; waited += 100) painted = await Promise.race([primed.then(() => true), tick()]); /* a read that never answers holds the page no longer than this */
}
/** read a kept file into the page, then come back to the account's page with the lines on it (a failed read says so on the reader and leaves the page as it was) */
async function bghReadFile(file, account) {
  BGH_DRAWN.needs = BGH_DRAWN.all = BGH_PAGE; /* a file read again starts at its first page */
  bankHubQuiet(true); /* the reader is not painted while its file is read for these tabs (cap-bank.js bankPaint) */
  try {
    await bankStmtReadFile(file.id, { code: account.code, name: file.name, to: file.period_to });
    await bghReadSettled(account);
    if (typeof CBBankWaiting !== 'undefined') await CBBankWaiting.load(); /* FIN-231: the lines are painted after the waiting list is read */
  } finally {
    bankHubQuiet(false);
  }
  const place = bhtPlace();
  if (!place.acct) return;
  bankHomeShow();
  bhtKeepAddress(); /* the reader wrote its own month address on the way: the page is the account's again, so is its address */
}
/** the "Read the lines" button: the same read, pressed by hand */
async function bghLoad(button) {
  const file = (typeof bkhKept === 'function' ? bkhKept(BKST.data) : BKST.data.files).filter((one) => one.id === button.getAttribute('data-file'))[0], account = bhtAccount();
  if (file && account) await bghReadFile(file, account);
}
/** the Yes of one group */
function bghYesPress(button) {
  const group = BANK_GUESS_GROUPS.groups[button.getAttribute('data-g')];
  if (group) bghYesGroups([group]);
}
/** the one Yes of the Sure tier: the groups whose box is still ticked */
function bghYesSure() {
  const boxes = Array.prototype.slice.call(document.querySelectorAll('[data-testid="bank-group-tick"]')).filter((box) => box.checked);
  bghYesGroups(boxes.map((box) => BANK_GUESS_GROUPS.groups[box.getAttribute('data-g')]).filter(Boolean));
}
/** Ask me later / Ask me now on a line: kept on this device, nothing is posted or answered */
function bghLaterPress(button) {
  const account = bhtAccount();
  if (account) bgtLaterToggle(window.localStorage, bghPlace(account), button.getAttribute('data-ref'));
  bankStmtPaint();
}
/** the line's answer dialog: the page's own (own-ledger picker with search, "use this for N similar") */
function bghAnswerPress(button) {
  const key = button.getAttribute('data-key');
  if (bkshGuessItem(key).item) bgrToggle(key); /* FW3-01 D: the answer opens in the row, no dialog */
}
/** "Add this and the N like it" (bank redesign 1218, mock 06 fee proposal): the group the open line is in on the Guessed tab (same words by the engine's own phrase, same side, same ledger: bgtGroupsOf), this line first; keys is [] unless it is a guess with others like it. Nothing is counted on the screen */
function bghLikeGroup(key) {
  const none = { keys: [], label: '' };
  if (typeof BKSH === 'undefined' || !bghSheet().ctl) return none;
  const groups = bghGroups(), mine = groups.sure.concat(groups.likely).filter((one) => one.keys.includes(key))[0];
  return mine && mine.keys.length > 1 ? { keys: [key].concat(mine.keys.filter((other) => other !== key)), label: mine.phrase } : none;
}
/** the press on "Add this and the N like it": the Guessed tab's one Yes (asks with the count, then each line through the one post), then the line page reads again */
function bghLikePress(key, after) {
  bghYesGroups([bghLikeGroup(key)], after);
}
if (typeof module !== 'undefined') module.exports = { bghLedgerName, bghLikeGroup };
