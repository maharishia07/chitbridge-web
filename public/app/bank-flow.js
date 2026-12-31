/* app/bank-flow.js — the Bank page as one flow (the owner, 27 Dec 2026; drawing shots/walk-1225/bank-flow.html), switch `bankflow`, off by default.
 * ID        BKS014
 * OWNS      bflOn() · bflDrawn(host) (the four pages: Bank list · one account · one month in four steps · statements by month) · bflPrimaryHtml (the title button) · bflGo (a press)
 * CALLED BY bank-hub-tabs.js bankHubDrawn / bhtPrimaryPaint; bank-window.js bwnOn (the payee window is part of the flow)
 * FLOW      the place is BANK_HUB's (account, tab, month), so the address, Back and every existing door stay: tab 'statements' with no month = the account; with a month = step 1; 'needs' / 'guessed' = step 2 · 'all' = step 3 · 'months' = step 4. Year = the list's own second view.
 * ⭐ NOTHING IS WORKED OUT HERE: month states are bhcRows / bkcKindOf, lines to answer bkcToAnswer (the server's count), the next thing bhcNextOf, the books figure bkcFigures (one reader),
 *   the bank's balance the server's counting figure (counting_minor), sign off and re-open the existing month row (bhtMonthRow).
 * NOT YET   step 3 and step 4's signing open the statement's own summary page; To answer / For later / Answered switch; between your accounts; the paged list for many accounts.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (reads only; every write is an existing door)
 */
'use strict';
const BFL_PAGE = { year: false, box: 0, figures: {} };
const BFL_LISTS = {}; /* the lists this page has mounted, by key, so a new paint lets the old one go */
const bflOn = () => typeof bookForm === 'function' && bookForm('bankflow');
const BFL_STEPS = [['statements', '1 Statement'], ['needs', '2 Answer the lines'], ['all', '3 Check the balance'], ['months', '4 Sign off']];
const BFL_SIGHT = { data: null, blind: false, said: '' }; /* requirement 21: an accountant without sight of costs reads the bank record, and the api refuses them the answers and the rules (403) */
/** why the answers to the lines could not be read, in the api's words; nothing where they were */
const bflUnreadHtml = () => (BFL_SIGHT.said ? '<p class="pe-note" role="alert" data-testid="bank-flow-unread">' + bkstE(BFL_SIGHT.said) + '</p>' : '');
const bflBlindHtml = () => '<p class="pe-note" data-testid="bank-flow-blind">' + bkstE(tx('The lines are answered by someone who may see costs.')) + '</p>';
/** there is an account to ask about, a way to ask, and the seat is not the read-only one (the api refuses it these doors anyway) */
const bflMayAsk = (account) => !!account && typeof api === 'function' && !(typeof bkbReadOnly === 'function' && bkbReadOnly());
/** asked once per reading of the bank: the answers of one account. That refusal closes the answering steps; any other failure is said on the page and the page stays as it was */
async function bflSight(data, again) {
  const account = bflAsked(data)[0];
  if (BFL_SIGHT.data === data || !bflMayAsk(account)) return;
  BFL_SIGHT.data = data;
  BFL_SIGHT.said = '';
  try {
    await api('booksBankAnswers', { query: { account: account.code } });
    BFL_SIGHT.blind = false;
  } catch (failure) {
    BFL_SIGHT.blind = bksCostBlind(failure);
    if (!BFL_SIGHT.blind) {
      BFL_SIGHT.said = cbRefusalSaid(failure, tx('The answers to the lines could not be loaded.'));
      bkQuiet('bank-flow-sight', failure);
    }
    again();
  }
}
const bflStepOf = (tab) => (tab === 'guessed' ? 'needs' : tab);
const bflData = () => bhtBankState().data;
const bflFiles = (data, account) => (typeof bkhKept === 'function' ? bkhKept(data) : data.files).filter((file) => file.account_id === account.account_id);
/** the account's files that touch a month */
const bflFilesOf = (data, account, month) => bflFiles(data, account).filter((file) => String(file.period_from || '').slice(0, 7) <= month && month <= String(file.period_to || '').slice(0, 7));
/** month -> the bank's own balance at the end of the newest statement that ends in it (the SERVER's figure, never added up and never chosen here): it sends counting_minor on the one statement that counts for its day, and same_day when another closing stands there */
function bflEnds(data, account) {
  const ends = {};
  bflFiles(data, account).filter((file) => file.counting_minor != null).sort((a, b) => String(a.period_to).localeCompare(String(b.period_to))).forEach((file) => {
    ends[String(file.period_to).slice(0, 7)] = { minor: file.counting_minor, currency: file.currency, day: file.period_to, same: file.same_day };
  });
  return ends;
}
/** the ends of the value axis: the shared one (from nil, round ends), else nil to the furthest figure */
function bflRange(values) {
  const made = typeof CBDraw !== 'undefined' && CBDraw.axis ? CBDraw.axis.scale(values, true) : null;
  const low = made ? made.low : Math.min(0, ...values), high = made ? made.high : Math.max(0, ...values);
  return { low, span: high - low || 1 };
}
/** a line through the carried balances; `wide` draws the month names and figures too */
function bflLine(data, account, wide) {
  const ends = bflEnds(data, account), keys = data.months.filter((month) => ends[month]);
  if (!keys.length) return '';
  const values = keys.map((month) => ends[month].minor), { low, span } = bflRange(values);
  const w = wide ? 100 * keys.length : 160, h = wide ? 180 : 40, x = (i) => (keys.length === 1 ? w / 2 : 6 + (i * (w - 12)) / (keys.length - 1)), y = (v) => h - 6 - ((v - low) / span) * (h - 12);
  const path = '<svg class="bfl-svg' + (wide ? ' bfl-wide' : '') + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' + (low < 0 ? '<line class="bfl-zero" x1="0" x2="' + w + '" y1="' + y(0) + '" y2="' + y(0) + '"/>' : '') +
    '<polyline points="' + values.map((v, i) => x(i) + ',' + y(v)).join(' ') + '"/></svg>';
  return path;
}
const bflPress = (what, account, month, inner, testid, cls) => '<button type="button" data-cbsid="CMP005" class="' + (cls || 'bfl-press') + '" data-testid="' + testid + '" data-what="' + what + '" data-code="' + bkstE(account ? account.code : '') + '" data-month="' + bkstE(month || '') + '" onclick="bflGo(this)">' + inner + '</button>';
/** a press inside the flow */
function bflGo(button) {
  const what = button.getAttribute('data-what'), code = button.getAttribute('data-code'), month = button.getAttribute('data-month');
  if (typeof bulkSummarySet === 'function' && typeof BULK !== 'undefined' && BULK.summary) bulkSummarySet(null); /* the run's notice goes when the page changes */
  if (what === 'year' || what === 'list') return (BFL_PAGE.year = what === 'year'), bankStmtPaint();
  if (what === 'account') return bflAccount(code);
  if (what === 'month') return bflGoMonth(code, month);
  return bflStep(code, what, month);
}
/** an account's own page: the one-screen page where its switch is on (bank-one.js), else its statements */
const bflAccount = (code) => (typeof bnoOpenFromList === 'function' && bnoOpenFromList(code) ? undefined : bankHubShow(code, 'statements', ''));
/** a press on a month opens the step it is at: lines that wait, else signed off, else the balance check */
function bflGoMonth(code, month) {
  const account = bkhAccountByCode(code);
  if (!account) return bflStep(code, 'all', month);
  const waits = bkcToAnswer(account, month) > 0 || (typeof bkcHeldOf === 'function' && !!bkcHeldOf(account, month).open); /* never counted waits too: reading it answers */
  return bflStep(code, waits ? 'needs' : bkcSigned(account, month) ? 'months' : 'all', month);
}
/** a step of the month page: the one-screen page where its switch is on; else step 2 reads that month's statement first when the page holds another */
function bflStep(code, tabName, month) {
  if (typeof bnoOpenFromList === 'function' && bnoOpenFromList(code, month)) return undefined;
  if (tabName === 'needs' && !BFL_SIGHT.blind) return bankHubOpen(code, 'needs', month);
  return bankHubShow(code, tabName, month);
}
/* ── page 1: the list ── */
/** the bank side of an account: the newest statement that carries its own closing balance, or null */
function bflBankOf(data, account) {
  const ends = bflEnds(data, account), month = Object.keys(ends).sort().pop();
  return month ? ends[month] : null;
}
/** bank less books on the bank's own day; null when either is not known or they are not one currency (never 0 for "not known") */
function bflApart(bank, books) {
  if (!bank || !books || books.minor === null || String(bank.currency) !== String(books.currency)) return null;
  return bank.minor - books.minor; /* sum-ok: two carried balances of one currency, the same day */
}
/** a total over the accounts: every one known and in one currency, else null */
function bflTotal(list) {
  if (!list.length || list.some((one) => !one || one.minor === null) || new Set(list.map((one) => String(one.currency))).size > 1) return null;
  return { minor: list.reduce((sum, one) => sum + one.minor, 0), currency: list[0].currency }; /* sum-ok: carried balances of one currency */
}
const bflAsked = (data) => data.accounts.filter((account) => !bkhNotAsked(account));
/** lines still to answer on the account's statements, by the server's own counts; null when one was never counted */
function bflOpen(data, account) {
  if (!bflFiles(data, account).length) return 0;
  const found = bhcServerOpen(data, account);
  return !found ? (bflFiles(data, account).every((file) => bkhFileSigned(account, file)) ? 0 : null) : found.unknown ? null : found.open;
}
/** the newest day agrees: the oldest month not signed off with a difference or lines to answer, else the oldest never counted; '' when there is none */
function bflOldestOpen(data, account, books) {
  const ends = bflEnds(data, account), months = data.months.filter((month) => bflFilesOf(data, account, month).length && !bkcSigned(account, month));
  const apart = (month) => !!ends[month] && books[month] !== undefined && books[month] !== null && ends[month].minor !== books[month];
  const waits = (month) => bkcToAnswer(account, month) > 0 || (typeof bkcHeldOf === 'function' && !!bkcHeldOf(account, month).open);
  return months.find((month) => apart(month) || waits(month)) || months.find((month) => bflFilesOf(data, account, month).some((file) => file.open_lines === null)) || '';
}
const bflSay = (testid, words) => {
  const cell = document.querySelector('[data-testid="' + testid + '"]');
  if (cell) cell.textContent = words;
};
/** the last four digits of an account as written after its name: the server's, else those just typed on this device (bhdHeld); '' when none */
function bflDigits(account) {
  const last4 = typeof bhdHeld === 'function' ? bhdHeld(account.code) : '';
  return last4 ? ' <span class="bfl-of bfl-digits">•• ' + bkstE(last4) + '</span>' : '';
}
/** a figure as the books pages write it: no sign of money in the cell, the currency said once in the column head */
const bflFigure = (minor, currency) => (typeof CBDayView !== 'undefined' && CBDayView.plain ? CBDayView.plain(minor, currency) : bkMoney(minor, currency));
/** a difference in a cell: bank less books, the amount alone; "agrees" when nil */
const bflDiffWords = (apart, currency) => (apart === null ? tx('not known') : apart ? bflFigure(apart, currency) : tx('agrees'));
/** the digits the server answered with, written over those beside the name on screen */
function bflDigitsSaid(account) {
  const press = document.querySelector('[data-testid="bank-flow-open-' + account.account_id + '"]');
  if (!press) return;
  const shown = press.parentNode.querySelector('.bfl-digits');
  if (shown) shown.remove();
  press.insertAdjacentHTML('afterend', bflDigits(account));
}
function bflNameCell(data, account) {
  return bflPress('account', account, '', '<b>' + bkstE(bkstAccountName(account)) + '</b>', 'bank-flow-open-' + bkstE(account.account_id)) + bflDigits(account) + bflSignedIn(data, account);
}
function bflToCell(data, account) {
  const day = bflFiles(data, account).map((file) => String(file.period_to)).sort().pop();
  return bkstE(day ? bkDate(day) : tx('No statement'));
}
function bflBankCell(data, account) {
  const bank = bflBankOf(data, account);
  return !bank ? bkstE('—') : bkstE(bflFigure(bank.minor, bank.currency)) + (bank.same ? ' ' + bflPress('account', account, '', bkstE(bank.same.words), 'bank-flow-same-day-' + bkstE(account.account_id), 'bks-btn') : '');
}
/** what has been read of an account's books for the list on the screen */
const bflRead = (account) => (BFL_PAGE.figures || {})[account.account_id] || {};
/** what is left to do on the account: the lines to answer as the button, or done; nothing without a statement */
function bflTodoCell(data, account) {
  if (!bflFiles(data, account).length) return '';
  const open = bflOpen(data, account);
  if (open === 0) return bflSettledCell(data, account, bflRead(account).apart);
  const putOff = typeof bghLater === 'function' && bghLater(account).size > 0; /* the count is the statement's: it holds the lines put off for later, and says so */
  return bflTodoPress(data, account, open === null ? tx('Count the lines') : txn('{count} line to answer', '{count} lines to answer', open, {}) + bhcOverSaid(data, account) + (putOff ? ' · ' + tx('put off ones included') : ''));
}
/** a warning: what keeps an account with no line open from being finished (a line in Suspense is answered; Suspense has its own list) */
const bflAttends = (data, account) => bflWarnMonths(data, account).length > 0;
/** words in the row's last cell that press nothing */
const bflQuietCell = (words) => '<span class="bfl-waits">' + bkstE(words) + '</span>';
/** months with a warning: the way back to the first of them; said, not pressed, for a login that may not see the books */
function bflWarnedCell(data, account, warned) {
  const words = warned.every((month) => (bkhCellOf(account, month) || {}).overlaps === true && !bankHomeLapsed(data, account, month)) ? tx('two statements cover this month') : tx('sign again');
  return BFL_SIGHT.blind ? bflQuietCell(words) : bflPress('month', account, warned[0], bkstE(words), 'bank-flow-again-' + bkstE(account.account_id), 'bks-btn');
}
/** no line is open: "done" only when nothing at all waits. In this order: a month with a warning, the bank's balance not known, then the difference (`apart`: undefined until the books are read, null when it cannot be worked out, else the minor units) */
function bflSettledCell(data, account, apart) {
  const quiet = bflQuietCell, warned = bflWarnMonths(data, account);
  if (warned.length) return bflWarnedCell(data, account, warned);
  if (!bflBankOf(data, account) || apart === null || bankHomeSaid()) return quiet(tx('not known'));
  if (apart === undefined) return '';
  return apart ? bflTodoPress(data, account, tx('look at the difference')) : '<span class="bfl-done">✓ ' + bkstE(tx('done')) + '</span>';
}
/** does the account still wait for someone: lines, lines never counted, a month with a warning */
const bflWaits = (data, account) => bflOpen(data, account) !== 0 || bflAttends(data, account);
/** the row's button: it opens the oldest month with something open, else the newest statement's */
function bflTodoPress(data, account, words) {
  if (BFL_SIGHT.blind) return '<span class="bfl-waits">' + bkstE(words) + '</span>'; /* said, not a button: this login cannot answer them */
  const month = bflOldestOpen(data, account, {}) || String(bflFiles(data, account).map((file) => file.period_to).sort().pop() || '').slice(0, 7);
  return bflPress('needs', account, month, bkstE(words), 'bank-flow-answer-' + bkstE(account.account_id), 'bks-btn');
}
/** the books are read: the last cell of a row with no line open is said again, with the difference now known */
function bflSayToLook(data, account, apart) {
  const cell = document.querySelector('[data-testid="bank-flow-todo-' + account.account_id + '"]');
  if (cell && bflFiles(data, account).length && bflOpen(data, account) === 0) cell.innerHTML = bflSettledCell(data, account, apart);
}
/** accounts with something to do come first, then the others with a statement, then those with none */
function bflInOrder(data) {
  const rank = (account) => (!bflFiles(data, account).length ? 2 : bflWaits(data, account) ? 0 : 1);
  return bflAsked(data).slice().sort((first, second) => rank(first) - rank(second));
}
/** the Bank list's columns, in the order they are drawn: one list, so a column is added or taken in one place */
const BFL_COLUMNS = [
  { key: 'account', words: 'Account', cls: '', cell: bflNameCell, stretch: true, minw: 220 /* the name takes the free width, on one line */ },
  { key: 'to', words: 'Statement to', cls: 'bfl-day', minw: 116, tight: true /* sized by what it holds, the heading may wrap: the list fits 1138 wide */, cell: bflToCell },
  { key: 'books', words: 'Books say', money: true, minw: 96, tight: true, cls: 'num', cell: (data, account) => bkstE(bflRead(account).books || '…') },
  { key: 'bank', words: 'Bank says', money: true, minw: 96, tight: true, cls: 'num', cell: bflBankCell },
  { key: 'diff', words: 'Difference', money: true, minw: 100, tight: true, cls: 'num', cell: (data, account) => bkstE(bflRead(account).diff || (bflBankOf(data, account) ? '…' : '—')) },
  { key: 'todo', words: '', cls: 'bfl-todo', tight: true, minw: 180, cell: (data, account) => '<span data-testid="bank-flow-todo-' + bkstE(account.account_id) + '">' + bflTodoCell(data, account) + '</span>' + bflMonthPresses(data, account) }
];
/** the total row's last cell: the lines still to answer, and the accounts with no statement */
function bflLeftWords(data) {
  const accounts = bflAsked(data), missing = accounts.filter((account) => !bflFiles(data, account).length).length; /* sum-ok: a count of the accounts with no statement */
  const counted = accounts.map((account) => bflOpen(data, account)), opens = counted.filter((open) => open !== null), unread = counted.length - opens.length;
  const lines = opens.reduce((sum, one) => sum + one, 0); /* sum-ok: a count of lines */
  const warned = accounts.filter((account) => bflFiles(data, account).length && bflOpen(data, account) === 0 && bflAttends(data, account)).length; /* sum-ok: a count of accounts with no line open that still wait */
  const unknown = accounts.some((account) => bflFiles(data, account).length && bflOpen(data, account) === 0 && (!bflBankOf(data, account) || bankHomeSaid())); /* a row that says "not known" takes "0 to answer" with it */
  return [lines || (!unread && !warned && !unknown) ? txf('{n} to answer', { n: lines }) : '',warned ? txn('{count} account to look at', '{count} accounts to look at', warned, {}) : '', unread ? txn('{count} not opened yet', '{count} not opened yet', unread, {}) : '', missing ? txn('{count} without a statement', '{count} without a statement', missing, {}) : ''].filter(Boolean).join(' · ');
}
/** the accounts the total adds up: those with a statement, so books, bank and difference are of the same accounts */
const bflSummed = (data) => bflAsked(data).filter((account) => bflFiles(data, account).length);
/** the total row's words and figures, column by column: a figure only when every account summed has one, in one currency; the books figures arrive as each account is read */
function bflTotalCell(data, key) {
  const figures = (BFL_PAGE.figures || {}).total || {};
  if (key === 'account') return bkstE(txn('{count} account', '{count} accounts', bflAsked(data).length, {}));
  if (key === 'bank') {
    const bank = bflTotal(bflSummed(data).map((account) => bflBankOf(data, account)));
    return bkstE(bank ? bflFigure(bank.minor, bank.currency) : '—');
  }
  if (key === 'todo') return bkstE(bflLeftWords(data));
  return key === 'to' ? '' : bkstE(figures[key] || '…');
}
/** one cell of the Bank list, under the same test id for an account and for the total */
function bflListCell(data, column, row) {
  const key = column.key, testid = row._total ? 'bank-flow-total-' + key : 'bank-flow-' + key + '-' + bkstE(row.id);
  return '<span class="' + column.cls + '"' + (column.money ? ' style="font-family:var(--cl-ui,inherit);font-variant-numeric:tabular-nums"' : '') + ' data-testid="' + testid + '">' + (row._total ? bflTotalCell(data, key) : column.cell(data, row.account)) + '</span>';
}
/** the Bank list on the one list control: the accounts, the total last; the currency is said once, in the column head */
function bflMountHome(host, data) {
  const rows = bflInOrder(data).map((account) => ({ id: account.account_id, account })).concat({ id: 'total', _total: true });
  bflList(host.querySelector('#bfl_accounts'), {
    key: 'bankflow-accounts', defaultCols: BFL_COLUMNS.map((column) => column.key), /* every one: the unit's own default is three */
    phone: 'pairs',
    rows: () => rows,
    rowTid: (row) => (row._total ? 'bank-flow-total' : 'bank-flow-row-' + row.id),
    rowClass: (row) => (row._total ? 'bfl-sum' : ''),
    columns: BFL_COLUMNS.map((column) => ({ key: column.key, label: column.words ? tx(column.words) : ' ', headName: column.words ? undefined : tx('To answer'), nl: !column.words, num: !!column.money,stretch: column.stretch, minw: column.minw, tight: column.tight, keep: true, html: true, cell: (row) => bflListCell(data, column, row) }))
  });
}
/** a list of this page: the control's head of columns and rows, without its toolbar; the one drawn before on this key is let go */
function bflList(node, options) {
  if (!node || typeof CBList === 'undefined') return null;  if (typeof CBOpenBox !== 'undefined') CBOpenBox.injectCss(); /* an opened line of these lists takes its frame from the open box */
  if (BFL_LISTS[options.key]) BFL_LISTS[options.key].destroy();
  BFL_LISTS[options.key] = CBList.mount(node, Object.assign({ t: tx, id: (row) => row.id, tools: { bar: false } }, options));
  return BFL_LISTS[options.key];
}
/** the months of an account a warning is about: signed and no longer agreeing, two statements over one month, or the books moved under its newest sign-off */
function bflWarnMonths(data, account) {
  const months = data.months.filter((month) => bankHomeLapsed(data, account, month) || (bkhCellOf(account, month) || {}).overlaps === true);
  const moved = ((data.unexplained && data.unexplained.accounts) || []).some((one) => one.account_id === account.account_id && one.status !== 'reconciled');
  const newest = moved ? bkhNewestSignOff(account) : null;
  if (newest) months.push(String(newest.period_to).slice(0, 7));
  return Array.from(new Set(months)).sort();
}
/** what the month-end record says of this account, under its name: the sign-off words with their Re-open, and nothing for a login that may not see the books */
function bflSignedIn(data, account) {
  const id = bkstE(account.account_id), said = !bflBlind() && bkhSignedWarns(data, account) ? bkhE(bkhSignedWords(data, account)) : ''; /* the whole sentence, on two lines where it must; Re-open stays in sight */
  return said && '<div class="pe-note bkh-signed bfl-signed" data-testid="bank-home-signed"><span class="bfl-said-all" data-testid="bank-home-signed-' + id + '"><span class="bfl-said" tabindex="0" title="' + said + '">' + said + '</span>' + bkhReopenOf(account) + '</span></div>';
}
/** a press to each month a warning is about: a thing to do, so it stands in the last cell beside the lines to answer */
const bflMonthPresses = (data, account) => (bflBlind() ? [] : bflWarnMonths(data, account)).map((month) => ' ' + bflPress('month', account, month, bkstE(txf('Look at {month}', { month: bkhMonthLong(month) })), 'bank-home-warn-' + bkstE(account.account_id) + '-' + month, 'bks-btn')).join('');
const bflBlind = () => BFL_SIGHT.blind || BANK_HOME.blind; /* no sight of the books, as either read learnt it */
/** where the Bank's messages land (peBad · peOk · a refused sign-off): ONE slot on every page of the flow, under its title or steps; empty it takes no height */
const BFL_SLOT = '<div id="bks_out" class="pe-slot" data-testid="bank-stmts-out"></div>';
/** under the list, only when there is something: what the month-end record warns of, in the old Bank home's own words (cap-bank-home.js). A failed read of the sign-offs is said, never shown as no warning */
function bflWarnsHtml(data) {
  const hidden = bflBlind(), said = BANK_HOME.said, unread = said && !BFL_SIGHT.blind ? '<p class="pe-note" role="alert" data-testid="bank-home-signoffs-unread">' + bkstE(said) + '</p>' : '';
  const found = unread + bkhStatusHtml(data, hidden) + bkhCardFlagHtml(data, hidden);  return found ? '<div data-testid="bank-home-warnings">' + found + '</div>' : '';
}
function bflHomeHtml(data) {
  return '<div class="bfl" data-testid="bank-flow-home">' + BFL_SLOT + '<div class="bfl-accounts bfl-cbl" id="bfl_accounts"></div>' + (BFL_SIGHT.blind ? bflBlindHtml() : bflUnreadHtml()) + bflWarnsHtml(data) + '</div>';
}
/** one account's books on the day of the bank's balance (today when it has no statement), said in its row → { books, bank } */
async function bflReadRow(data, account, box) {
  const bank = bflBankOf(data, account), asOfDay = bank ? String(bank.day).slice(0, 10) : bkcToday(), from = asOfDay.slice(0, 7) + '-01';
  const reply = await bkcRead(account, from, asOfDay);
  const books = { minor: bkcBalanceAt(reply, from, asOfDay), currency: reply.currency || (bank && bank.currency) }, id = account.account_id;
  if (box !== BFL_PAGE.box) return null;
  if (reply.cost_hidden) return bflRowHidden(account); /* the read answered with its figures taken off: never worked out as 0 */
  bflKeep(id, books, bank);
  if (bank) bflSayToLook(data, account, bflApart(bank, books));
  return { books, bank };
}
/** what was read, said in the account's row and kept for a repaint of the list */
function bflKeep(id, books, bank) {
  const apart = bank ? bflApart(bank, books) : null;
  const words = books.minor === null ? CBBankWords.say('booksUnread') : bflFigure(books.minor, books.currency);
  BFL_PAGE.figures[id] = { books: words, diff: bank ? bflDiffWords(apart, books.currency) : '', apart };
  bflSay('bank-flow-books-' + id, words);
  if (bank) bflSay('bank-flow-diff-' + id, BFL_PAGE.figures[id].diff);
}
/** an account whose books this person may not see: both cells say so, and the total is not added up without it */
function bflRowHidden(account) {
  BFL_PAGE.figures[account.account_id] = { books: tx('hidden'), diff: tx('hidden') };
  bflSay('bank-flow-books-' + account.account_id, tx('hidden'));
  bflSay('bank-flow-diff-' + account.account_id, tx('hidden'));
  return { hidden: true };
}
/** an account whose books could not be read says so; the others are still drawn */
function bflRowFailed(account, failure) {
  if (BFL_SIGHT.blind || failure.code === 'COST_BLIND') return bflRowHidden(account);
  BFL_PAGE.figures[account.account_id] = { books: CBBankWords.say('booksUnread'), diff: tx('not known') };
  bflSay('bank-flow-books-' + account.account_id, CBBankWords.say('booksUnread'));
  bflSay('bank-flow-diff-' + account.account_id, tx('not known'));
  bkQuiet('bank-flow-figure', failure);
  return null;
}
/** every account read, a few at a time: a shop with a hundred accounts does not ask a hundred things at once */
async function bflReadAll(data, box) {
  const accounts = bflAsked(data), rows = [], step = 6;
  for (let at = 0; at < accounts.length && box === BFL_PAGE.box; at += step) {
    rows.push(...(await Promise.all(accounts.slice(at, at + step).map((account) => bflReadRow(data, account, box).catch((failure) => bflRowFailed(account, failure))))));
  }
  return rows;
}
/** the books figures into the rows and the total, by the one ledger reader */
function bflFill(data) {
  const box = ++BFL_PAGE.box;
  /* the words of the total's difference; a dash when either side of it has no total */
  const totalDiffWords = (books, bank, summed) => {
    if (!books || !bank) return '—';
    const apart = bflApart(bank, books);
    const cancel = apart === 0 && summed.some((row) => bflApart(row.bank, row.books) !== 0); /* one over, one under: the sum is nil and the rows are not */
    return cancel ? tx('look at the difference') : bflDiffWords(apart, books.currency);
  };
  bflReadAll(data, box).then((rows) => {
    if (box !== BFL_PAGE.box) return;
    const summed = rows.filter((row) => row && row.bank);
    const books = bflTotal(summed.map((row) => row.books)), bank = bflTotal(summed.map((row) => row.bank));
    const hidden = rows.some((row) => row && row.hidden) ? tx('hidden') : '';
    BFL_PAGE.figures.total = { books: hidden || (books ? bflFigure(books.minor, books.currency) : '—'), diff: hidden || totalDiffWords(books, bank, summed) };
    bflSay('bank-flow-total-books', BFL_PAGE.figures.total.books);
    bflSay('bank-flow-total-diff', BFL_PAGE.figures.total.diff);
  });
}
/* ── page 4: statements by month ── */
function bflCellHtml(data, account, month) {
  if (month > bkhThisMonth()) return '<td></td>';
  const id = 'bank-flow-cell-' + bkstE(account.account_id) + '-' + month, waits = bkcToAnswer(account, month), name = bkstAccountName(account) + ' · ' + bkhMonthLong(month);
  const look = bkcSigned(account, month) ? ['done', '✓', typeof bkhSignedSaid === 'function' ? bkhSignedSaid(account, month, tx('Signed off')) : tx('Signed off')] : waits > 0 ? ['due', String(waits), txn('{count} line to answer', '{count} lines to answer', waits, {})] : bflFilesOf(data, account, month).length ? ['open', '·', tx('Not signed off')] : ['gap', tx('Add'), tx('No statement')];
  return '<td>' + bflPress(look[0] === 'gap' ? 'add' : 'month', account, month, '<span aria-hidden="true" title="' + bkstE(look[2]) + '">' + bkstE(look[1]) + '</span><span class="sr-only">' + bkstE(name + ': ' + look[2]) + '</span>', id, 'bfl-cell is-' + look[0]) + '</td>';
}
function bflYearHtml(data) {
  return '<div class="bfl" data-testid="bank-flow-year-page"><div class="bfl-tools">' + bflPress('list', null, '', bkstE(tx('Accounts')), 'bank-flow-accounts', 'bks-btn') + '</div>' + BFL_SLOT + '<div class="bfl-scroll"><table class="bfl-table bfl-year"><thead><tr><th>' + bkstE(tx('Account')) + '</th>' +
    data.months.map((month) => '<th>' + bkstE(bkstMonth(month)) + '</th>').join('') + '</tr></thead><tbody>' +
    data.accounts.map((account) => '<tr><td>' + bkstE(bkstAccountName(account)) + '</td>' + data.months.map((month) => bflCellHtml(data, account, month)).join('') + '</tr>').join('') + '</tbody></table></div></div>';
}
/* ── page 2: one account ── (bflSameDays: the server's sentence for each day on which two statements disagree; the statements themselves are listed right below) */
const bflSameDays = (ends) => Object.values(ends).filter((one) => one.same).map((one) => '<p class="pe-note" role="status" data-testid="bank-flow-same-day">' + bkstE(one.same.words) + '</p>').join('');
function bflAccountHtml(data, account) {
  const strip = bhnStrip(bhcRows(data, account), tx).filter((chip) => chip.kind), ends = bflEnds(data, account), end = (month) => (ends[month] ? '<span data-testid="bank-flow-point-' + month + '">' + bkstE(bkMoney(ends[month].minor, ends[month].currency)) + '</span>' : '');
  return '<div class="bfl" data-testid="bank-flow-account"><h3>' + bkstE(bkstAccountName(account)) + '</h3>' + BFL_SLOT + '<p class="pe-note">' + bkstE(tx('The balance at the end of each statement. Press a month.')) + '</p>' + bflLine(data, account, true) +
    '<div class="bfl-months">' + strip.map((chip) => bflPress('month', account, chip.month, '<b>' + bkstE(bkstMonth(chip.month)) + '</b>' + end(chip.month) + '<span>' + bkstE(chip.words) + '</span>', 'bank-flow-month-' + chip.month)).join('') + '</div>' +
    bflSameDays(ends) + '<details data-testid="bank-flow-statements"' + (Object.values(ends).some((one) => one.same) ? ' open' : '') + '><summary>' + bkstE(tx('Earlier statements')) + '</summary>' + bhtStatementsHtml(account) + '</details></div>';
}
/* ── page 3: one month ── */
function bflStepsHtml(account, month, tab) {
  return '<nav class="bfl-steps" data-testid="bank-flow-steps">' + BFL_STEPS.map((step) => bflPress(step[0], account, month, bkstE(tx(step[1])), 'bank-flow-step-' + step[0], 'bfl-step' + (tab === step[0] ? ' is-on' : ''))).join('') + '</nav>';
}
/** steps 3 and 4 of a month whose statement is on the page: the check itself (the summary's own figures and what is on the way), and the sign-off with its button or the one sentence why not; '' until it is read */
function bflReadHtml(account, month, tab) {
  const read = (tab === 'all' || tab === 'months') && typeof bghPrimed === 'function' && bghPrimed(account) && bflPageHolds(month);
  const figures = read && typeof bankFigures === 'function' ? bankFigures() : null;
  if (!figures) return '';
  if (tab === 'all') return '<div data-testid="bank-flow-check">' + bankSummaryFiguresHtml(figures) + bankSoOnTheWayHtml() + bflOpeningMissingHtml() + '</div>';
  return bflSignHtml();
}
/** step 3: the sign-off's own sentence when what is left is the opening balance (bankOpeningMissingWords); '' otherwise */
function bflOpeningMissingHtml() {
  const said = typeof bankStoreDifferenceWords === 'function' && typeof bankOpeningMissingWords === 'function' ? bankStoreDifferenceWords() : '';
  const gap = said && bankPageNow().brs ? Math.abs(Number(bankPageNow().brs.difference_minor) || 0) : 0;
  return gap && said === bankOpeningMissingWords(gap) ? '<p class="pe-note" data-testid="bank-flow-opening-missing">' + bkstE(said) + '</p>' : '';
}
/** the statement page in hand covers this month */
const bflPageHolds = (month) => String(bankPageNow().from || '').slice(0, 7) <= month && month <= String(bankPageNow().to || '').slice(0, 7);
/** step 4: above a button that can be pressed, that bank and books agree (accepted drawing), with the balance when both have the same one (items not yet at the bank leave two, so none is named); '' otherwise */
function bflAgreeHtml(drawn) {
  const worked = typeof bankStoreState !== 'undefined' && bankStoreState.view ? bankStoreState.view.brs : null;
  if (!worked || !worked.ok || worked.difference_minor !== 0 || !/data-testid="bank-signoff"(?! disabled)/.test(drawn)) return ''; /* sum-ok: two zero tests of figures the reconciliation engine already worked out (cap-bank.js does the same for the sign-off); nothing is added up or counted, and no verdict field carries them */
  const balance = worked.gap_minor === 0 ? ' ' + bkbFig(worked.bank_balance_minor, (bankStoreState.view.ledgerRaw || {}).currency) : '';
  return '<p class="pe-note" data-testid="bank-flow-agree">' + bkstE(tx('Bank and books agree.') + balance) + '</p>';
}
/** step 4 of a signed month says so first (accepted drawing), above the existing line with who and when */
const bflSignedSaid = (month) => '<p class="pe-note" data-testid="bank-flow-signed">' + bkstE(txf('{month} is signed off.', { month: bkhMonthLong(month) })) + '</p>';
/** step 4: the sign-off button, or the one sentence why there is none or it is shut */
function bflSignHtml() {
  const refused = typeof bkbActRefusal === 'function' ? bkbActRefusal() : '', drawn = refused ? '' : bankStoreSignButton();
  const held = /data-testid="bank-signoff" disabled[^>]*? title="([^"]*)"/.exec(drawn), why = held && drawn.indexOf('bank-signoff-why') < 0 ? held[1] : ''; /* the greyed button's own reason, said as a sentence (already escaped) */
  const signed = drawn.indexOf('data-testid="bank-signed-line"') >= 0 && drawn.indexOf('data-testid="bank-signoff"') < 0; /* a sign-off the books moved under is offered again, so it is not called signed */
  return '<div data-testid="bank-flow-sign">' + (signed ? bflSignedSaid(bankHubNow().month) : bflAgreeHtml(drawn)) + (drawn || '<p class="pe-note">' + bkstE(refused || tx('Only the owner can sign off.')) + '</p>') + (why ? '<p class="pe-note" data-testid="bank-flow-sign-why">' + why + '</p>' : '') + '</div>';
}
function bflStepBody(data, account, month, tab) {
  if (tab === 'statements') return bflFilesHtml(bflFilesOf(data, account, month), account);
  if (BFL_SIGHT.blind) return bflBlindHtml(); /* no list of lines, no check and no sign-off button: each asks what this login is refused */
  if (tab === 'needs' || tab === 'guessed') return typeof bflStepHtml === 'function' ? bflStepHtml(account, month) : bhtLinesHtml(account);
  return bflCheckBody(data, account, month, tab);
}
/** steps 3 and 4: the figures or the sign-off once the statement is read, else the month's own row */
function bflCheckBody(data, account, month, tab) {
  const row = bhcRows(data, account).filter((one) => one.month === month)[0], read = bflReadHtml(account, month, tab);
  if (read) return read + (tab === 'months' && row && (typeof bflSigned === 'function' ? bflSigned(account, month) : bkcSigned(account, month)) ? bhtMonthRow(account, row) : ''); /* a sign-off the books moved under still has its Re-open here */
  return row ? '<div data-testid="bank-flow-month-row">' + (tab === 'months' && typeof bkcSigned === 'function' && bkcSigned(account, month) ? bflSignedSaid(month) : '') + bhtMonthRow(account, row) + '</div>' : '<p class="pe-note">' + bkstE(tx('No statement')) + '</p>';
}
/** the months before and after that have a statement, so nobody is held on one month */
function bflBesideHtml(data, account, month) {
  const has = data.months.filter((one) => bflFilesOf(data, account, one).length), before = has.filter((one) => one < month).pop(), after = has.find((one) => one > month);
  const press = (target, words, testid, mark) => bflPress('month', account, target, bkstE(words), testid, 'bks-btn').replace(/^<(button) /, '<$1 ' + mark + ' ');
  return '<div class="bfl-tools" data-testid="bank-flow-beside">' + (before ? press(before, '‹ ' + bkstMonth(before), 'bank-flow-before', 'data-step="month"') : '') + (after ? press(after, bkstMonth(after) + ' ›', 'bank-flow-after', 'data-step="month"') : '') + '</div>';
}
function bflMonthHtml(data, account) {
  const month = bankHubNow().month, tab = bflStepOf(bankHubNow().tab);
  return '<div class="bfl" data-testid="bank-flow-month"><h3>' + bkstE(bkhMonthLong(month) + ' · ' + bkstAccountName(account)) + '</h3>' + bflBesideHtml(data, account, month) + bflStepsHtml(account, month, tab) + BFL_SLOT + (typeof bflGateHtml === 'function' ? bflGateHtml(account, month, tab) : '') + bflStepBody(data, account, month, bankHubNow().tab) + '</div>';
}
/* ── the page ── */
/** draw the flow into the Bank host: false when the switch is off or the box has not answered */
/** a door that names no month: the newest statement's */
function bflNameMonth(data, account) {
  if (bankHubNow().month || bankHubNow().tab === 'statements') return;
  bhtSetMonth(String((bhtNewestFile(account) || {}).period_to || bkhThisMonth()).slice(0, 7));
}
/** one account's page: the month when one is named, else the account */
function bflAccountPage(data, account) {
  if (typeof bghHold !== 'function') return '';
  return bghHold(() => (bankHubNow().month ? bflMonthHtml(data, account) : bflAccountHtml(data, account)));
}
/** the flow's page into the host, when the switch is on; false = the old page draws */
function bflDrawn(host) {
  const data = bflOn() && typeof bhtBankState === 'function' ? bflData() : null;
  if (!data) return false;
  const account = bhtAccount();
  host.style.display = '';
  bflSight(data, () => bankStmtPaint());
  const old = host.querySelector && host.querySelector('#bks_out'), said = old ? old.innerHTML : '';
  if (account) bflAccountDrawn(host, data, account);
  else bflListDrawn(host, data);
  bflSaidKeep(host, said);
  return true;
}
/** the words said on this page outlive a repaint of the SAME page (the box read again); another page starts clean. Words that arrive are brought into sight */
function bflSaidKeep(host, said) {
  const place = [bankHubNow().acct, bankHubNow().month, bankHubNow().tab, BFL_PAGE.year].join('|'), same = host.bflPlace === place;
  host.bflPlace = place;
  const slot = host.querySelector && host.querySelector('#bks_out');
  if (!slot) return;
  if (typeof MutationObserver !== 'undefined') new MutationObserver(() => { if (slot.firstChild) slot.scrollIntoView({ block: 'nearest' }); }).observe(slot, { childList: true });
  if (same && said) slot.innerHTML = said;
}
/** the next press on the page takes the last words away (a press inside them is theirs) */
function bflSaidDone(event) {
  const slot = document.getElementById('bks_out');
  if (slot && slot.closest && slot.closest('.bfl') && event.target.closest && event.target.closest('button, summary, a') && !slot.contains(event.target)) slot.innerHTML = '';
}
/** one account drawn, its month named first */
function bflAccountDrawn(host, data, account) {
  bflNameMonth(data, account);
  host.innerHTML = bflAccountPage(data, account);
  if (typeof bflMountPick === 'function') bghHold(() => bflMountPick(host, account, bankHubNow().month)); /* the lines' groups and day words made once (SPD-1223) */
  if (typeof bgrMount === 'function') bgrMount();
}
/** the Bank list, or its statements by month */
function bflListDrawn(host, data) {
  if (BFL_PAGE.year) return void (host.innerHTML = bflYearHtml(data));
  BFL_PAGE.figures = {};
  host.innerHTML = bflHomeHtml(data);
  bflMountHome(host, data);
  bflFill(data);
  if (typeof bhdSendHeld === 'function') bhdSendHeld();
}
/** an icon of the title row, its name shown on hover and focus */
const bflIcon = (testid, words, press, paths, box) => '<button type="button" data-cbsid="CMP005" class="bfl-ic" data-testid="' + testid + '" aria-label="' + bkstE(tx(words)) + '" ' + press + '><svg viewBox="0 0 ' + box + ' 24" aria-hidden="true"><path d="' + paths + '"/></svg><span aria-hidden="true">' + bkstE(tx(words)) + '</span></button>';
/** the icons of the Bank list: statements by month, money in and out by month, and (the owner's) add a bank account */
function bflIconsHtml() {
  if ((typeof bhtAccount === 'function' && bhtAccount()) || BFL_PAGE.year) return '';
  const year = bflIcon('bank-flow-year', 'Statements by month', 'data-what="year" data-code="" data-month="" onclick="bflGo(this)"', 'M6 3h9l4 4v14H6V3Zm3 7h7M9 14h7M9 18h4', 24);
  const add = typeof bankNewPlace === 'function' ? bankNewPlace('bank-flow-new-account', () => bflIcon('bank-flow-new-account', 'Add a bank account', 'onclick="bankNewOpen()"', 'M3 10 12 4l9 6H3Zm2 2v6m4.7-6v6m4.6-6v6M19 12v6M3 20h18M26 5v7M22.5 8.5h7', 30)) : '';
  const moves = window.CBCompare && window.CBBankOver ? bflIcon('bank-flow-moves', 'Money in and out by month', "onclick=\"CBCompare.choose('pl', 'report', 'bank')\"", 'M8 20V5M4.5 8.5 8 5l3.5 3.5M16 4v15M12.5 15.5 16 19l3.5-3.5', 24) : ''; /* the bank's money by period (books-bank-over.js): it stood inside Compare on the reports */
  return year + moves + add;
}
/** the title row: the icons, then the one button, the same words wherever the person stands */
const bflPrimaryHtml = () => bflIconsHtml() + (!BFL_SIGHT.blind && typeof bkaMay === 'function' && bkaMay() ? '<button type="button" data-cbsid="CMP005" class="bkp-pri" data-testid="bank-flow-add" onclick="bankAddOpen()">' + bkstE(tx('Add a statement')) + '</button>' : '');
/** the menu's Bank always opens the Bank home, from wherever the person stands */
function bflMenuHome(event) {
  if (!bflOn() || !event.target.closest || !event.target.closest('#nav .nav-btn[data-view="bank"]')) return;
  Object.assign(bankHubNow(), { acct: null, tab: 'statements', month: '' });
  BFL_PAGE.year = false;
  if (bankAddress().inside) history.replaceState(null, '', '#bank');
}
if (typeof document !== 'undefined' && document.addEventListener) for (const heard of [bflMenuHome, bflSaidDone]) document.addEventListener('click', heard, true);
if (typeof module !== 'undefined') module.exports = { bflOn, bflEnds, bflStepOf, bflApart, bflTotal };
