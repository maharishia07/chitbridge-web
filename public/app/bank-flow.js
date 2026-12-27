/* app/bank-flow.js — the Bank page as one flow (Athi, 27 Dec 2026; drawing shots/walk-1225/bank-flow.html), switch `bankflow`, off by default.
 * ID        BKS014
 * OWNS      bflOn() · bflDrawn(host) (the four pages: Bank list · one account · one month in four steps · statements by month) · bflPrimaryHtml (the title button) · bflGo (a press)
 * CALLED BY bank-hub-tabs.js bankHubDrawn / bhtPrimaryPaint; bank-window.js bwnOn (the payee window is part of the flow)
 * FLOW      the place is BANK_HUB's (account, tab, month), so the address, Back and every existing door stay: tab 'statements' with no month = the account; with a month = step 1;
 *           'needs' / 'guessed' = step 2 · 'all' = step 3 · 'months' = step 4. Year = the list's own second view.
 * ⭐ NOTHING IS WORKED OUT HERE: month states are bhcRows / bkcKindOf, lines to answer bkcToAnswer (the server's count), the next thing bhcNextOf, the books figure bkcFigures (one reader),
 *   the bank's balance a file's own kept closing (closing_minor, carried), sign off and re-open the existing month row (bhtMonthRow).
 * NOT YET   step 3 and step 4's signing open the statement's own summary page; To answer / For later / Answered switch; between your accounts; the paged list for many accounts.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (reads only; every write is an existing door)
 */
'use strict';
const BFL_PAGE = { year: false, box: 0 };
const bflOn = () => typeof bookForm === 'function' && bookForm('bankflow');
const BFL_STEPS = [['statements', '1 Statement'], ['needs', '2 Answer the lines'], ['all', '3 Check the balance'], ['months', '4 Sign off']];
const bflStepOf = (tab) => (tab === 'guessed' ? 'needs' : tab);
const bflData = () => bhtBankState().data;
const bflFiles = (data, account) => data.files.filter((file) => file.account_id === account.account_id);
/** the account's files that touch a month */
const bflFilesOf = (data, account, month) => bflFiles(data, account).filter((file) => String(file.period_from || '').slice(0, 7) <= month && month <= String(file.period_to || '').slice(0, 7));
/** month -> the bank's own balance at the end of the newest statement that ends in it (carried by the file, never added up) */
function bflEnds(data, account) {
  const ends = {};
  bflFiles(data, account).filter((file) => file.closing_minor != null).sort((a, b) => String(a.period_to).localeCompare(String(b.period_to))).forEach((file) => {
    ends[String(file.period_to).slice(0, 7)] = { minor: file.closing_minor, currency: file.currency, day: file.period_to };
  });
  return ends;
}
/** a line through the carried balances; `wide` draws the month names and figures too */
function bflLine(data, account, wide) {
  const ends = bflEnds(data, account), keys = data.months.filter((month) => ends[month]);
  if (!keys.length) return '';
  const values = keys.map((month) => ends[month].minor), low = Math.min(0, ...values), high = Math.max(0, ...values), span = high - low || 1;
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
  if (what === 'year' || what === 'list') {
    BFL_PAGE.year = what === 'year';
    return bankStmtPaint();
  }
  if (what === 'account') return bankHubShow(code, 'statements', '');
  if (what === 'month') return bflGoMonth(code, month);
  return bflStep(code, what, month);
}
/** a press on a month opens the step it is at: lines that wait, else signed off, else the balance check */
function bflGoMonth(code, month) {
  const account = bkhAccountByCode(code);
  if (!account) return bflStep(code, 'all', month);
  const waits = bkcToAnswer(account, month) > 0 || (typeof bkcHeldOf === 'function' && !!bkcHeldOf(account, month).open); /* never counted waits too: reading it answers */
  return bflStep(code, waits ? 'needs' : bkcSigned(account, month) ? 'months' : 'all', month);
}
/** a step of the month page; step 2 reads that month's statement first when the page holds another */
function bflStep(code, tabName, month) {
  if (tabName === 'needs') return bankHubOpen(code, 'needs', month);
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
/** a difference as it is said everywhere in the flow: the figure without a sign, then who shows more (the Bank page's own words, bank-band.js) */
function bflApartWords(apart, currency) {
  return CBBankBand.differenceWords(apart, bkMoney(Math.abs(apart), currency)); /* the figure once, with who shows more */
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
/** a count never taken is not "not known" for good: one press opens step 2 of the month the row's figures belong to (the newest statement; bflFill moves it when that day agrees) */
function bflToRead(data, account, testid) {
  const month = String(bflFiles(data, account).map((file) => file.period_to).sort().pop() || '').slice(0, 7);
  return bflPress('needs', account, month, bkstE(tx('press to read')), testid, 'bks-btn');
}
/** the newest day agrees: the oldest month not signed off with a difference or lines to answer, else the oldest never counted; '' when there is none */
function bflOldestOpen(data, account, books) {
  const ends = bflEnds(data, account), months = data.months.filter((month) => bflFilesOf(data, account, month).length && !bkcSigned(account, month));
  const apart = (month) => !!ends[month] && books[month] !== undefined && books[month] !== null && ends[month].minor !== books[month];
  const waits = (month) => bkcToAnswer(account, month) > 0 || (typeof bkcHeldOf === 'function' && !!bkcHeldOf(account, month).open);
  return months.find((month) => apart(month) || waits(month)) || months.find((month) => bflFilesOf(data, account, month).some((file) => file.open_lines === null)) || '';
}
/** the row's and the tile's "press to read" of an account that agrees on the newest day */
function bflReadAt(data, account, books) {
  const month = bflOldestOpen(data, account, books);
  if (!month) return;
  document.querySelectorAll('[data-testid="bank-flow-read-' + account.account_id + '"],[data-testid="bank-flow-tile-read"][data-code="' + account.code + '"]').forEach((button) => button.setAttribute('data-month', month));
}
const bflSay = (testid, words) => {
  const cell = document.querySelector('[data-testid="' + testid + '"]');
  if (cell) cell.textContent = words;
};
/** the column's words on the cell itself: a phone has no header row (bank-flow.css) */
const bflLabel = (words) => 'data-label="' + bkstE(tx(words)) + '"';
function bflRowHtml(data, account) {
  const id = bkstE(account.account_id), bank = bflBankOf(data, account), open = bflOpen(data, account);
  return '<tr data-testid="bank-flow-row-' + id + '"><td>' + bflPress('account', account, '', '<b>' + bkstE(bkstAccountName(account)) + '</b>', 'bank-flow-open-' + id) + '</td><td class="bfl-graph">' + bflLine(data, account, false) +
    '</td><td class="num" ' + bflLabel('Books on that day') + ' data-testid="bank-flow-books-' + id + '">…</td><td class="num" ' + bflLabel('Bank') + ' data-testid="bank-flow-bank-' + id + '">' + (bank ? bkstE(bkMoney(bank.minor, bank.currency)) + '<small>' + bkstE(bkDate(bank.day)) + '</small>' : bkstE(tx('No statement'))) +
    '</td><td class="num" ' + bflLabel('Difference') + ' data-testid="bank-flow-diff-' + id + '">' + (bank ? '…' : '') + '</td><td class="num" ' + bflLabel('Unreconciled') + ' data-testid="bank-flow-todo-' + id + '">' + (open === null ? bflToRead(data, account, 'bank-flow-read-' + id) : bkstE(open ? String(open) : tx('none'))) + '</td></tr>';
}
const BFL_TILES = [['accounts', 'bank accounts'], ['books', 'in your books today'], ['bank', 'at the bank'], ['open', 'lines to answer']];
function bflHomeHtml(data) {
  return '<div class="bfl" data-testid="bank-flow-home"><div class="bfl-tiles">' + BFL_TILES.map((tile) => '<div><b data-testid="bank-flow-tile-' + tile[0] + '">…</b><span data-testid="bank-flow-label-' + tile[0] + '">' + bkstE(tx(tile[1])) + '</span></div>').join('') + '</div>' +
    '<div class="bfl-tools">' + bflPress('year', null, '', bkstE(tx('Statements by month')), 'bank-flow-year', 'bks-btn') + (typeof bankNewButton === 'function' ? bankNewButton('bks-btn') : '') + '</div>' +
    '<div class="bfl-scroll"><table class="bfl-table bfl-accounts"><thead><tr><th>' + bkstE(tx('Account')) + '</th><th></th><th class="num">' + bkstE(tx('Books on that day')) + '</th><th class="num">' + bkstE(tx('Bank')) + '</th><th class="num">' + bkstE(tx('Difference')) + '</th><th class="num">' + bkstE(tx('Unreconciled')) + '</th></tr></thead><tbody>' +
    data.accounts.map((account) => bflRowHtml(data, account)).join('') + '</tbody></table></div></div>';
}
/** the books figures, by the one ledger reader: today's (the tile), and on the day of the bank's balance (the row and the difference) */
function bflFill(data) {
  const box = ++BFL_PAGE.box, asked = bflAsked(data), opens = asked.map((account) => bflOpen(data, account));
  bflSay('bank-flow-tile-accounts', String(asked.length));
  bflSay('bank-flow-label-accounts', txn('bank account', 'bank accounts', asked.length, {}));
  const unread = asked[opens.indexOf(null)], tile = document.querySelector('[data-testid="bank-flow-tile-open"]');
  if (unread && tile) tile.innerHTML = bflToRead(data, unread, 'bank-flow-tile-read');
  else bflSay('bank-flow-tile-open', String(opens.reduce((sum, one) => sum + one, 0))); /* sum-ok: a count of lines */
  const bankTotal = bflTotal(asked.map((account) => bflBankOf(data, account)));
  bflSay('bank-flow-tile-bank', bankTotal ? bkMoney(bankTotal.minor, bankTotal.currency) : tx('not known'));
  const read = async (account) => {
    const bank = bflBankOf(data, account), day = bank ? String(bank.day).slice(0, 10) : bkcToday(), from = day.slice(0, 7) + '-01';
    const [figures, reply] = await Promise.all([bkcFigures(account, data.months, bkcToday()), bkcRead(account, from, day)]);
    const then = { minor: bkcBalanceAt(reply, from, day), currency: reply.currency || figures.currency }, apart = bflApart(bank, then), id = account.account_id;
    if (box !== BFL_PAGE.box) return null;
    bflSay('bank-flow-books-' + id, then.minor === null ? tx('Could not read your books') : bkMoney(then.minor, then.currency));
    if (bank) bflSay('bank-flow-diff-' + id, apart === null ? tx('not known') : apart ? bflApartWords(apart, then.currency) : tx('agrees'));
    if (apart === 0) bflReadAt(data, account, figures.values || {});
    return { minor: figures.now, currency: figures.currency };
  };
  Promise.all(data.accounts.map((account) => read(account).catch((failure) => {
    bflSay('bank-flow-books-' + account.account_id, tx('Could not read your books'));
    bflSay('bank-flow-diff-' + account.account_id, tx('not known'));
    bkQuiet('bank-flow-figure', failure);
    return null;
  }))).then((now) => {
    if (box !== BFL_PAGE.box) return;
    const total = bflTotal(now.filter((one, at) => asked.includes(data.accounts[at])));
    bflSay('bank-flow-tile-books', total ? bkMoney(total.minor, total.currency) : tx('not known'));
  });
}
/* ── page 4: statements by month ── */
function bflCellHtml(data, account, month) {
  if (month > String(data.today || '').slice(0, 7)) return '<td></td>';
  const id = 'bank-flow-cell-' + bkstE(account.account_id) + '-' + month, waits = bkcToAnswer(account, month), name = bkstAccountName(account) + ' · ' + bkhMonthLong(month);
  const look = bkcSigned(account, month) ? ['done', '✓', tx('Signed off')] : waits > 0 ? ['due', String(waits), txn('{count} line to answer', '{count} lines to answer', waits, {})] : bflFilesOf(data, account, month).length ? ['open', '·', tx('Not signed off')] : ['gap', tx('Add'), tx('No statement')];
  return '<td>' + bflPress(look[0] === 'gap' ? 'add' : 'month', account, month, '<span aria-hidden="true">' + bkstE(look[1]) + '</span><span class="sr-only">' + bkstE(name + ': ' + look[2]) + '</span>', id, 'bfl-cell is-' + look[0]) + '</td>';
}
function bflYearHtml(data) {
  return '<div class="bfl" data-testid="bank-flow-year-page"><div class="bfl-tools">' + bflPress('list', null, '', bkstE(tx('Accounts')), 'bank-flow-accounts', 'bks-btn') + '</div><div class="bfl-scroll"><table class="bfl-table bfl-year"><thead><tr><th>' + bkstE(tx('Account')) + '</th>' +
    data.months.map((month) => '<th>' + bkstE(bkstMonth(month)) + '</th>').join('') + '</tr></thead><tbody>' +
    data.accounts.map((account) => '<tr><td>' + bkstE(bkstAccountName(account)) + '</td>' + data.months.map((month) => bflCellHtml(data, account, month)).join('') + '</tr>').join('') + '</tbody></table></div></div>';
}
/* ── page 2: one account ── */
function bflAccountHtml(data, account) {
  const strip = bhnStrip(bhcRows(data, account), tx).filter((chip) => chip.kind), ends = bflEnds(data, account);
  const end = (month) => (ends[month] ? '<span data-testid="bank-flow-point-' + month + '">' + bkstE(bkMoney(ends[month].minor, ends[month].currency)) + '</span>' : '');
  return '<div class="bfl" data-testid="bank-flow-account"><h3>' + bkstE(bkstAccountName(account)) + '</h3><p class="pe-note">' + bkstE(tx('The balance at the end of each statement. Press a month.')) + '</p>' + bflLine(data, account, true) +
    '<div class="bfl-months">' + strip.map((chip) => bflPress('month', account, chip.month, '<b>' + bkstE(bkstMonth(chip.month)) + '</b>' + end(chip.month) + '<span>' + bkstE(chip.words) + '</span>', 'bank-flow-month-' + chip.month)).join('') + '</div>' +
    '<details data-testid="bank-flow-statements"><summary>' + bkstE(tx('Earlier statements')) + '</summary>' + bhtStatementsHtml(account) + '</details></div>';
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
  if (tab === 'all') return '<div data-testid="bank-flow-check">' + bankSummaryFiguresHtml(figures) + bankSoOnTheWayHtml() + '</div>';
  return bflSignHtml();
}
/** the statement page in hand covers this month */
const bflPageHolds = (month) => String(BANK_PAGE.from || '').slice(0, 7) <= month && month <= String(BANK_PAGE.to || '').slice(0, 7);
/** step 4: the sign-off button, or the one sentence why there is none or it is shut */
function bflSignHtml() {
  const refused = typeof bkbActRefusal === 'function' ? bkbActRefusal() : '', drawn = refused ? '' : bankStoreSignButton();
  const held = /data-testid="bank-signoff" disabled[^>]*? title="([^"]*)"/.exec(drawn), why = held && drawn.indexOf('bank-signoff-why') < 0 ? held[1] : ''; /* the greyed button's own reason, said as a sentence (already escaped) */
  return '<div data-testid="bank-flow-sign">' + (drawn || '<p class="pe-note">' + bkstE(refused || tx('Only the owner can sign off.')) + '</p>') + (why ? '<p class="pe-note" data-testid="bank-flow-sign-why">' + why + '</p>' : '') + '</div>';
}
/** step 1: the statements that touch the month */
function bflFilesHtml(files) {
  return '<div data-testid="bank-flow-files">' + (files.length ? files.map((file) => '<p>' + bkstE(txf('Statement {from} to {to}', { from: bkDate(file.period_from), to: bkDate(file.period_to) })) + '</p>').join('') : '<p class="pe-note">' + bkstE(tx('No statement')) + '</p>') + bhtStatementsHtml(account) + '</div>';
}
function bflStepBody(data, account, month, tab) {
  if (tab === 'statements') return bflFilesHtml(bflFilesOf(data, account, month));
  if (tab === 'needs' || tab === 'guessed') return typeof bflStepHtml === 'function' ? bflStepHtml(account, month) : bhtLinesHtml(account);
  const row = bhcRows(data, account).filter((one) => one.month === month)[0], read = bflReadHtml(account, month, tab);
  if (read) return read + (tab === 'months' && row && bkcSigned(account, month) ? bhtMonthRow(account, row) : '') ;
  return row ?'<div data-testid="bank-flow-month-row">' + bhtMonthRow(account, row) + '</div>' : '<p class="pe-note">' + bkstE(tx('No statement')) + '</p>';
}
/** the months before and after that have a statement, so nobody is held on one month */
function bflBesideHtml(data, account, month) {
  const has = data.months.filter((one) => bflFilesOf(data, account, one).length), before = has.filter((one) => one < month).pop(), after = has.find((one) => one > month);
  const press = (target, words, testid, mark) => bflPress('month', account, target, bkstE(words), testid, 'bks-btn').replace('<button ', '<button ' + mark + ' ');
  return '<div class="bfl-tools" data-testid="bank-flow-beside">' + (before ? press(before, '‹ ' + bkstMonth(before), 'bank-flow-before', 'data-step="month"') : '') + (after ? press(after, bkstMonth(after) + ' ›', 'bank-flow-after', 'data-step="month"') : '') + '</div>';
}
function bflMonthHtml(data, account) {
  const month = BANK_HUB.month, tab = bflStepOf(BANK_HUB.tab);
  return '<div class="bfl" data-testid="bank-flow-month"><h3>' + bkstE(bkhMonthLong(month) + ' · ' + bkstAccountName(account)) + '</h3>' + bflBesideHtml(data, account, month) + bflStepsHtml(account, month, tab) + bflStepBody(data, account, month, BANK_HUB.tab) + '</div>';
}
/* ── the page ── */
/** draw the flow into the Bank host: false when the switch is off or the box has not answered */
/** a door that names no month: the newest statement's */
function bflNameMonth(data, account) {
  if (BANK_HUB.month || BANK_HUB.tab === 'statements') return;
  BANK_HUB.month = String((bhtNewestFile(account) || {}).period_to || data.today || '').slice(0, 7);
}
/** one account's page: the month when one is named, else the account */
function bflAccountPage(data, account) {
  if (typeof bghHold !== 'function') return '';
  return bghHold(() => (BANK_HUB.month ? bflMonthHtml(data, account) : bflAccountHtml(data, account)));
}
/** the flow's page into the host, when the switch is on; false = the old page draws */
function bflDrawn(host) {
  const data = bflOn() && typeof bhtBankState === 'function' ? bflData() : null;
  if (!data) return false;
  const account = bhtAccount();
  host.style.display = '';
  if (account) bflAccountDrawn(host, data, account);
  else bflListDrawn(host, data);
  return true;
}
/** one account drawn, its month named first */
function bflAccountDrawn(host, data, account) {
  bflNameMonth(data, account);
  host.innerHTML = bflAccountPage(data, account);
  if (typeof bgrMount === 'function') bgrMount();
}
/** the Bank list, or its statements by month */
function bflListDrawn(host, data) {
  if (BFL_PAGE.year) {
    host.innerHTML = bflYearHtml(data);
    return;
  }
  host.innerHTML = bflHomeHtml(data);
  bflFill(data);
}
/** the title row's one button: add a statement, wherever the person stands */
const bflPrimaryHtml = () => (typeof bkaMay === 'function' && bkaMay() ? '<button type="button" data-cbsid="CMP005" class="bkp-pri" data-testid="bank-flow-add" onclick="bankAddOpen()">' + bkstE(tx('Add a statement')) + '</button>' : '');
/** the menu's Bank always opens the Bank home, from wherever the person stands */
function bflMenuHome(event) {
  if (!bflOn() || !event.target.closest || !event.target.closest('#nav .nav-btn[data-view="bank"]')) return;
  Object.assign(BANK_HUB, { acct: null, tab: 'statements', month: '' });
  BFL_PAGE.year = false;
  if (/^#bank\//.test(location.hash)) history.replaceState(null, '', '#bank');
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', bflMenuHome, true);
if (typeof module !== 'undefined') module.exports = { bflOn, bflEnds, bflStepOf, bflApart, bflTotal };
