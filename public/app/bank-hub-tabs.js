/* app/bank-hub-tabs.js — one bank account's page: the tabs Statements · Guessed · Needs you · All lines · Months (bank flow slice 1, item E)
 * OWNS      bankHubDrawn (the host takes the page) · BANK_HUB (the place: account, tab, month) · bankHubShow / bankHubBack (open and leave the page; "← Bank" keeps the place) · bankHubPageHtml (the page) · bhtStatementsHtml (history, gaps in amber, Read, Download) · bhtMonthsHtml (sign-off state per month, Re-open with a reason) · bhtLinesHtml (the line tabs)
 * CALLED BY cap-bank-statements.js bankStmtPaint (one line: a page open on an account is drawn instead of the home); bank-hub-card.js bankHubOpen; tests e2e/bank-hub-next.test.cjs, e2e/bank-hub-wiring.test.cjs
 * FLOW      BKST.data (GET /bank/statement-files: the files and the month cells) + BANK_HOME.signed (GET /bank/log: the sign-offs) ──▶ words here. Sign-off and Re-open are the EXISTING doors (the reader's Sign off with its difference rule, bankHomeReopen with a reason, the api's 409 in its own words); a file is read or downloaded by the existing presses.
 * ⭐ READS ONLY: a gap is the api's missing cell, signed is the log's; nothing is summed or compared here. The line tabs open the account's newest kept statement in the existing reader (bankStmtReadFile), whose line list is the one place lines are answered; the tab bodies and counts come from bank-guess-tabs.js once the controller holds the lines (a stale count is never shown).
 * NOT YET   Undo this statement (slice 2: needs the entry-to-line link and a reverse route).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads; the sign-off itself stays in the reader)
 */
'use strict';
const BANK_HUB = { acct: null, tab: 'statements', month: '' }; /** the one way another file reads it */ function bankHubNow() { return BANK_HUB; }
const BHT_TABS = [['statements', 'Statements'], ['guessed', 'Guessed'], ['needs', 'Needs you'], ['all', 'All lines'], ['months', 'Months']];
/** the open account page's address: account, tab, and the month when one is open, so a reload, Back and a copied link come back to that month */
const bhtAddress = () => '#bank/acct/' + encodeURIComponent(BANK_HUB.acct) + '/' + BANK_HUB.tab + (BANK_HUB.month ? '/' + BANK_HUB.month : '');
/** the month an address names when the account has it; '' for a malformed one or one it does not have */
const bhtMonthNamed = (account, named) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(named) && !(bkhCellOf(account, named) || { missing: true }).missing ? named : '');
/** bring the address of the open account page in step, in place (no history entry); nothing once the account page or the Bank is left, so a late answer writes nothing */
function bhtKeepAddress() {
  if (!BANK_HUB.acct || (typeof bnoAt === 'function' && bnoAt())) return; /* #bank-one is its own page: its address is not this one's to write */
  try {
    if (bankAddress(location.hash || '#bank').top) history.replaceState(null, '', bhtAddress());
  } catch (failure) {
    bkQuiet('bank-hub-history', failure);
  }
}
/** set the month of the open account page, the address with it */
function bhtSetMonth(month) {
  BANK_HUB.month = month;
  bhtKeepAddress();
}
/** lines that wait are answered on the one screen where its switch is on (bank-one.js): the older two tabs that offered them hand over; #bank-old stays the way back */
const bhtOneScreen = (code, tabName, month) => (tabName === 'needs' || tabName === 'guessed') && typeof bnoOpenFromList === 'function' && bnoOpenFromList(code, month);
/** open an account's page at a tab (and a month), with a browser history entry of its own */
function bankHubShow(code, tabName, month) {
  if (bhtOneScreen(code, tabName, month)) return Promise.resolve();
  BANK_HUB.acct = String(code);
  BANK_HUB.tab = BHT_TABS.some((one) => one[0] === tabName) ? tabName : 'statements';
  BANK_HUB.month = month || '';
  try {
    history.pushState({ bh: 1 }, '', bhtAddress());
  } catch (failure) {
    bkQuiet('bank-hub-history', failure);
  }
  bankStmtPaint();
  return bhtAutoRead() || Promise.resolve();
}
/** the lines are read and nothing is guessed: the person is taken on to Needs you, in place (no history entry of its own) */
function bankHubNoGuess(code) {
  const account = bhtAccount();
  if (!account || BANK_HUB.acct !== String(code) || BANK_HUB.tab !== 'guessed' || bghCountOf(account, 'guessed') !== 0) return;
  bhtMoveTo('needs');
}
/** the mirror of it: the lines are read, nothing needs an answer and there are guesses to check, so the person is taken on to Guessed */
function bankHubNoNeeds(code) {
  const account = bhtAccount();
  if (!account || BANK_HUB.acct !== String(code) || BANK_HUB.tab !== 'needs' || bghCountOf(account, 'needs') !== 0 || !bghCountOf(account, 'guessed')) return;
  bhtMoveTo('guessed');
}
/** the open account page changes tab in place */
function bhtMoveTo(tabName) {
  BANK_HUB.tab = tabName;
  bhtKeepAddress();
  bankStmtPaint();
}
/** a press on a tab of the page already open */
function bankHubTab(tab) {
  bankHubShow(BANK_HUB.acct, tab, typeof bwnOn === 'function' && bwnOn() ? BANK_HUB.month : '');
}
/** "← Bank": the page is left and the hub is drawn again (the place stays: the box is not read again) */
function bankHubBack() {
  BANK_HUB.acct = null;
  try {
    if (bankAddress().part === 'acct') history.replaceState(null, '', '#bank');
  } catch (failure) {
    bkQuiet('bank-hub-history', failure);
  }
  bankStmtPaint();
}
/** a saved address of one of those two tabs: the one screen takes it, and Back must not come to the saved address again */
function bhtSavedHandsOver(route) {
  if ((route.tab === 'needs' || route.tab === 'guessed') && typeof bnoSwitchOn === 'function' && bnoSwitchOn()) history.replaceState(null, '', '#bank');
  return bhtOneScreen(decodeURIComponent(route.code), route.tab, route.month);
}
/** the browser's Back and Forward over the page's own addresses */
function bankHubRoute() {
  const route = bankAddress().acct;
  const account = route && bkhAccountByCode(decodeURIComponent(route.code));
  if (account) {
    if (bhtSavedHandsOver(route)) return;
    BANK_HUB.acct = decodeURIComponent(route.code);
    BANK_HUB.month = route.month ? bhtMonthNamed(account, route.month) : '';
    BANK_HUB.tab = route.month !== undefined && !BANK_HUB.month ? 'statements' : route.tab; /* a month that cannot be opened: the month choice, never another month */
    bankStmtPaint();
    if ({ guessed: 1, needs: 1, all: 1 }[BANK_HUB.tab]) bhtAutoRead(); /* FW3-02 a (walk 22 Dec): a reload on a lines tab reads the newest file once, as opening the page does; bghReadFile gives the address back to the account page, so the reader's own address no longer takes it over */
    return;
  }
  if (BANK_HUB.acct && !bankAddress().inside) bankHubBack();
}
window.addEventListener('popstate', bankHubRoute);
/** the account and tab the page is open on (read by the guessed-lines reader, which does not own BANK_HUB) */
const bhtPlace = () => ({ acct: BANK_HUB.acct, tab: BANK_HUB.tab });
/** the page's shared BKST object, read through one door */
const bhtBankState = () => BKST;
/** the account the page is open on, or null when it is not on the box's list (then the hub is drawn) */
const bhtAccount = () => (BANK_HUB.acct && bhtBankState().data ? bkhAccountByCode(BANK_HUB.acct) : null);
/** the mark on the tab the card named as next: a labelled pill AFTER the tab's words (a bare lowercase word glued before them read as an icon name leaking into the label) */
const bhtNextMark = () => ' <span class="bht-next" data-testid="bank-hub-next-mark" title="' + bkstE(tx('The card on the Bank page says do this next')) + '">' + bkstE(tx('Next')) + '</span>';
/** a tab's count in brackets, '' where it is not known; the Needs you count is left out when the title row's button says the same number (not while that button reads "Read the lines") */
function bhtCountWords(account, tab, once, owed) {
  const known = bghCountOf(account, tab), count = known === '' && tab === 'needs' && owed ? owed : known;
  const said = tab === 'needs' && once && count === owed && (bghPrimed(account) || !{ guessed: 1, needs: 1, all: 1 }[BANK_HUB.tab]);
  return count === '' || said ? '' : ' (' + count + ')';
}
/** the tabs: the one the card named as next carries the word "next"; counts only where they are known */
function bhtTabsHtml(account) {
  const step = bhcNextOf(bhtBankState().data, account), next = step.tab, owed = bhcOwed(bhtBankState().data, account);
  return '<div class="bht-tabs" role="tablist">' + BHT_TABS.map((one) => {
    const on = BANK_HUB.tab === one[0], count = bhtCountWords(account, one[0], step.once, owed);
    return '<button data-cbsid="BKS014-B93" type="button" role="tab" aria-selected="' + on + '" class="bht-tab' + (on ? ' on' : '') + '" data-testid="bank-hub-tab-' + one[0] + '" data-tab="' + one[0] + '" onclick="bankHubTab(this.dataset.tab)">' + bkstE(tx(one[1]) + count) + (next === one[0] || (next === 'add' && one[0] === 'statements') ? bhtNextMark() : '') + '</button>';
  }).join('') + '</div>';
}
/** Statements: every kept file, newest first, and where a month has no statement an amber row with its "Add it" */
function bhtStatementsHtml(account) {
  const data = bhtBankState().data, files = (typeof bkhKept === 'function' ? bkhKept(data) : data.files).filter((file) => file.account_id === account.account_id).map((file) => ({ at: String(file.period_to), file }));
  const gaps = bhcRows(data, account).filter((row) => bhnKind(row) === 'none').map((row) => ({ at: row.month + '-99', gap: row.month }));
  const rows = files.concat(gaps).sort((a, b) => b.at.localeCompare(a.at)).map((row) => {
    if (row.gap) return '<div class="bht-row gap" data-testid="bank-hub-gap-' + row.gap + '"><span class="grow">' + bkstE(txf('No statement for {m}', { m: bkhMonthLong(row.gap) })) + '</span>' + (bankHomeMayAdd() ? '<button data-cbsid="BKS014-B94" type="button" class="bks-btn" data-testid="bank-hub-gap-add-' + row.gap + '" data-code="' + bkstE(account.code) + '" onclick="bankHubOpen(this.dataset.code,\'add\',\'\')">' + bkstE(tx('Add it')) + '</button>' : '') + '</div>';
    const file = row.file, id = bkstE(file.id);
    return '<div class="bht-row" data-testid="bank-hub-file-' + id + '"><span class="grow"><b>' + bkstE(bkhStatementName(file.period_from, file.period_to)) + '</b><br><small>' + bkstE(bkstFileBy(file)) + (file.overlaps ? ' · ' + bkstE(tx('crosses another statement')) : '') + '</small></span>' +
      '<button data-cbsid="BKS014-B42" type="button" class="bks-btn" data-testid="bank-hub-read-' + id + '" data-file="' + id + '" onclick="bankStmtRead(this)">' + bkstE(tx('Read')) + '</button>' +
      '<button data-cbsid="BKS014-B43" type="button" class="bks-btn" data-testid="bank-hub-download-' + id + '" data-file="' + id + '" onclick="bankStmtDownload(this)">' + bkstE(tx('Download')) + '</button>' + (bankHomeMayAdd() ? '<button data-cbsid="BKS014-B33" type="button" class="bks-btn" data-testid="bank-hub-undo-' + id + '" data-file="' + id + '" onclick="bankHubUndo(this.dataset.file)">' + bkstE(tx('Undo')) + '</button>' : '') + '</div>';
  }).join('');
  return (rows || '<div class="pe-note" data-testid="bank-hub-nofiles">' + bkstE(tx('No statement yet.')) + '</div>') + bhtOlderHtml(data) + (data.kept_capped ? '<div class="bht-row" data-testid="bank-hub-capped">' + bkstE(tx('Only the newest 2000 kept statements are counted.')) + '</div>' : '');
}
/** statements kept outside the months shown (the box lists a year at a time): said, with the one press that steps toward them, never left looking as if "Kept." lost the file */
function bhtOlderHtml(data) {
  const outside = Number(data.older) || 0, state = bhtBankState(), back = state.fy >= state.cur;
  return outside ? '<div class="bht-row" data-testid="bank-hub-older"><span class="grow">' + bkstE(txf(outside === 1 ? '{n} statement is kept outside the months shown' : '{n} statements are kept outside the months shown', { n: outside })) + '</span><button data-cbsid="BKS014-B97" type="button" class="bks-btn" data-testid="bank-hub-older-go" onclick="bankHubOlder()">' + bkstE(back ? tx('Show older') : tx('Show newer')) + '</button></div>' : '';
}
/** "Show older" (or "Show newer" once the shown year is an old one): the shown year steps one and the box is read again */
function bankHubOlder() {
  const state = bhtBankState();
  bankHomePickFy(state.fy >= state.cur ? state.fy - 1 : state.fy + 1);
}
/** the newest kept file of the account (the box lists newest first), or null */
const bhtNewestFile = (account) => { const files = (typeof bkhKept === 'function' ? bkhKept(bhtBankState().data) : bhtBankState().data.files).filter((file) => file.account_id === account.account_id), picked = files.filter((file) => file.id === BANK_HUB.pick && String(file.period_from || '').slice(0, 7) <= BANK_HUB.month && BANK_HUB.month <= String(file.period_to || '').slice(0, 7))[0]; /* the other statement of the month the person asked for stays */ return picked || (typeof bwnFileOf === 'function' ? bwnFileOf(files, BANK_HUB.month) : files[0] || null); }; /* switch bankwin: the month pressed decides */
const BHT_TRIED = {};
/** another month's statement is on the page: this one is to be read */
function bhtOtherRead(file) {
  return !!file && typeof bwnOn === 'function' && bwnOn() && !!BANK_HUB.readId && BANK_HUB.readId !== file.id;
}
/** FW-03: an account page whose lines the device has not read yet reads the newest file ONCE by itself, so the tabs show the lines and the one button names the real next step ("Answer the 8 lines" before "Sign off"); a failed read is not retried (the "Read the lines" button stays for that) */
function bhtAutoRead() {
  const account = bhtAccount(), file = account ? bhtNewestFile(account) : null, tried = file ? account.code + ':' + file.id : '';
  const other = bhtOtherRead(file);
  if (!file || (!other && (bghPrimed(account) || BHT_TRIED[tried]))) return;
  BHT_TRIED[tried] = true;
  return bghReadFile(file, account).catch((failure) => bkQuiet('bank-hub-autoread', failure));
}
/** Guessed, Needs you, All lines: the tiers and groups from the page's controller (bank-guess-tabs.js); before the lines are read, one press reads the newest file */
function bhtLinesHtml(account) {
  const file = bhtNewestFile(account);
  return file ? bghTabHtml(account, file, BANK_HUB.tab) : '<div class="pe-note">' + bkstE(tx('No statement yet, so no lines.')) + '</div>';
}
/** the mark of a month's look, silent to a screen reader (the word beside it says the state) */
const bhtMarkHtml = (look) => (look.mark ? '<i class="bhc-mark t-' + look.tone + '" aria-hidden="true">' + look.mark + '</i> ' : '');
/** the month's Open press; 'Open and sign off' only when no line of its kept file waits */
function bhtOpenHtml(account, row, kind, cell) {
  const waits = typeof bkcHeldOf === 'function' && !!bkcHeldOf(account, row.month).open; /* lines wait, or were never counted: nothing to sign yet */
  return cell && !cell.missing ? '<button data-cbsid="BKS014-B96" type="button" class="bks-btn" data-testid="bank-hub-month-open-' + row.month + '" data-code="' + bkstE(account.code) + '" data-month="' + row.month + '" onclick="bankHomeOpen(bkhAccountByCode(this.dataset.code),this.dataset.month)">' + bkstE(kind === 'signed' || kind === 'kept' || waits ? tx('Open') : tx('Open and sign off')) + '</button>' : '';
}
/** one month of the Months tab: its state in words, Open (the reader, where the sign-off is made with its difference rule) and Re-open (with a reason) */
function bhtMonthRow(account, row) {
  const kind = bhnKind(row), words = { signed: 'Signed', statement: 'Not signed', kept: 'Statement', none: 'No statement', check: 'Books changed after signing' }[kind];
  if (!words) return '';
  const cell = bkhCellOf(account, row.month), mine = BANK_HUB.month === row.month;
  const look = bhnMonthLook(kind, row.month < bkhThisMonth()), open = bhtOpenHtml(account, row, kind, cell);
  return '<div class="bht-row' + (kind === 'none' || kind === 'check' ? ' gap' : '') + '" data-testid="bank-hub-month-' + row.month + '"' + (mine ? ' aria-current="true"' : '') + '><span class="grow">' + bhtMarkHtml(look) + '<b>' + bkstE(bkhMonthLong(row.month)) + '</b> · ' + bkstE(kind === 'signed' && typeof bkhSignedSaid === 'function' ? bkhSignedSaid(account, row.month, tx(words)) : tx(words)) + (typeof bswHtml === 'function' ? bswHtml(account.code, row.month, bkstE) : '') + '</span>' + open + bkhReopenHtml(account, row.month, bkstE(account.account_id) + '-' + row.month) + '</div>';
}
/** the press that hands the signed months over as a file, drawn only when the account has a sign-off */
const bhtDownloadHtml = (account) => ((BANK_HOME.signed[account.account_id] || []).length ? '<button data-cbsid="BKS014-B97" type="button" class="bks-btn" data-testid="bank-hub-recon-download" onclick="bankHubDownloadRecon()">' + bkstE(tx('Download the reconciliation')) + '</button>' : '');
/** Months: one row per month with what is owed on it */
const bhtMonthsHtml = (account) => bhtDownloadHtml(account) + bhcRows(bhtBankState().data, account).map((row) => bhtMonthRow(account, row)).join('') || '<div class="pe-note">' + bkstE(tx('No months to show yet.')) + '</div>';
/** draw the account page into the host when one is open: true when it did (the home is then not drawn) */
function bankHubDrawn(host) {
  if (bankAddress().suspense) { history.replaceState(null, '', '#bank'); bkSuspenseOpen(); } /* the old address: opened once, on the Suspense ledger; the Bank is drawn as usual */
  if (typeof bankAddDrawn === 'function' && bankAddDrawn(host)) return true; /* bank-redesign-1218 step 3: Add a statement is its own page (#bank/add) */
  if (typeof bnoDrawn === 'function' && bnoDrawn(host)) return true; /* the one-screen page at #bank-one (bank-one.js) */
  if (typeof bflDrawn === 'function' && bflDrawn(host)) return true; /* switch bankflow: the four pages (bank-flow.js) */
  const html = bankHubPageHtml();
  if (html) {
    host.style.display = '';
    host.innerHTML = html;
    if (typeof bgrMount === 'function') bgrMount(); /* FW3-01 D: the open row's answer card */
  }
  return !!html;
}
/** the title row's ONE primary on an account page: the same next action the card shows (its words are the button), nothing when all is done or the seat may not act; empty when no account page is open */
function bhtPrimaryPaint() {
  const slot = document.getElementById('title_act'), account = bhtAccount();
  if (slot && typeof BANK_ADD !== 'undefined' && BANK_ADD.on) return void (slot.innerHTML = ''); /* Add a statement is on screen: its button is not offered again */
  if (slot) slot.innerHTML = typeof bflOn === 'function' && bflOn() && bhtBankState().data ? bflPrimaryHtml() : account ? bhtPrimaryHtml(account) : typeof bankSummaryPrimaryHtml === 'function' ? bankSummaryPrimaryHtml() : '';
}
/** the one button: Read the lines when a lines tab has none read yet, else the card's own next action (nothing when all is done or the seat may not act) */
function bhtPrimaryHtml(account) {
  const reading = BANK_HUB.tab !== 'statements' && BANK_HUB.tab !== 'months' && !bghPrimed(account) ? bhtNewestFile(account) : null, said = bhcNextOf(bhtBankState().data, account), next = typeof bwnNext === 'function' ? bwnNext(account, said) : said;
  if (reading) return '<button data-cbsid="BKS014-B95" type="button" class="bkp-pri" data-testid="bank-hub-lines-open" data-file="' + bkstE(reading.id) + '" onclick="bghLoad(this)">' + bkstE(tx('Read the lines')) + '</button>';
  return next.done || !next.go ? '' : '<button data-cbsid="BKS014-B90" type="button" class="bkp-pri" data-testid="bank-hub-primary" title="' + bkstE(next.words) + '" data-code="' + bkstE(account.code) + '" data-tab="' + bkstE(next.tab) + '" data-month="' + bkstE(next.month) + '" onclick="bankHubOpen(this.dataset.code,this.dataset.tab,this.dataset.month)">' + bkstE(next.go) + '</button>';
}
/** the page: ← Bank, the account's name, the tabs, the open tab, and the slot every message of the existing doors is said in */
function bankHubPageHtml() {
  return typeof bghHold === 'function' ? bghHold(bhtPageHtml) : bhtPageHtml(); /* the page's groups are made once for the whole paint (bank-guess-tabs.js bghHold) */
}
function bhtPageHtml() {
  const account = bhtAccount();
  if (!account) return '';
  const body = BANK_HUB.tab === 'statements' ? bhtStatementsHtml(account) : BANK_HUB.tab === 'months' ? bhtMonthsHtml(account) : bhtLinesHtml(account);
  return '<nav class="bkh-trail" data-testid="bank-hub-trail"><h3 class="bkh-acct" data-testid="bank-hub-account">' + bkstE(bkstAccountName(account)) + '</h3>' + (typeof bhlLinksHtml === 'function' ? bhlLinksHtml() : '') + '</nav>' +
    bhtTabsHtml(account) + '<div id="bks_out" class="pe-slot" data-testid="bank-stmts-out"></div><div data-testid="bank-hub-tab-body">' + body + '</div>';
}
/** P1 (walk bank-fable-1217 row 15): a sign-off just made is on the Months tab and the card AT ONCE, not after the next read: the reply's own statement joins BANK_HOME.signed (the log's shape), then the hub paints again. Nothing is written or worked out here: the writer is bankStoreSignOff, this is only what the screen shows after it. */
function bhtSignedNow() {
  const latest = bankStoreState.statements && bankStoreState.statements[0], account = latest && !latest.hubSeen ? bkhAccountByCode(latest.account) : null;
  if (!account) return;
  latest.hubSeen = true;
  bkhSignedAdd(account, latest);
  if (typeof bankStmtPaint === 'function') bankStmtPaint();
}
