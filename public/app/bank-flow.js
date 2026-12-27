/* app/bank-flow.js — the Bank page as one flow (Athi, 27 Dec 2026; drawing shots/walk-1225/bank-flow.html), switch `bankflow`, off by default.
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
const BFL = { year: false, box: 0 };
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
  if (!wide) return path;
  return path + '<div class="bfl-points">' + keys.map((month) => bflPress('month', account, month, '<b>' + bkstE(bkMoney(ends[month].minor, ends[month].currency)) + '</b><span>' + bkstE(bkstMonth(month)) + '</span>', 'bank-flow-point-' + month)).join('') + '</div>';
}
const bflPress = (what, account, month, inner, testid, cls) => '<button type="button" data-cbsid="CMP005" class="' + (cls || 'bfl-press') + '" data-testid="' + testid + '" data-what="' + what + '" data-code="' + bkstE(account ? account.code : '') + '" data-month="' + bkstE(month || '') + '" onclick="bflGo(this)">' + inner + '</button>';
/** a press inside the flow */
function bflGo(button) {
  const what = button.getAttribute('data-what'), code = button.getAttribute('data-code'), month = button.getAttribute('data-month');
  if (what === 'year' || what === 'list') {
    BFL.year = what === 'year';
    return bankStmtPaint();
  }
  if (what === 'account') return bankHubShow(code, 'statements', '');
  if (what === 'month') {
    const account = bkhAccountByCode(code), waits = account && bkcToAnswer(account, month) > 0;
    return bflStep(code, waits ? 'needs' : account && bkcSigned(account, month) ? 'months' : 'all', month);
  }
  return bflStep(code, what, month);
}
/** a step of the month page; step 2 reads that month's statement first when the page holds another */
function bflStep(code, tabName, month) {
  if (tabName === 'needs') return bankHubOpen(code, 'needs', month);
  return bankHubShow(code, tabName, month);
}
/* ── page 1: the list ── */
function bflRowHtml(data, account) {
  const files = bflFiles(data, account), last = files.map((file) => String(file.period_to)).sort().pop(), next = bhcNextOf(data, account), id = bkstE(account.account_id);
  return '<tr data-testid="bank-flow-row-' + id + '"><td>' + bflPress('account', account, '', '<b>' + bkstE(bkstAccountName(account)) + '</b>', 'bank-flow-open-' + id) + '</td><td class="bfl-graph">' + bflLine(data, account, false) + '</td><td>' + bkstE(last ? bkDate(last) : '—') +
    '</td><td>' + bkstE(next.words) + '</td><td class="num" data-testid="bank-flow-books-' + id + '">…</td></tr>';
}
function bflHomeHtml(data) {
  return '<div class="bfl" data-testid="bank-flow-home"><div class="bfl-tools">' + bflPress('year', null, '', bkstE(tx('Statements by month')), 'bank-flow-year', 'bks-btn') + (typeof bankNewButton === 'function' ? bankNewButton('bank-flow-new-account') : '') + '</div>' +
    '<div class="bfl-scroll"><table class="bfl-table"><thead><tr><th>' + bkstE(tx('Account')) + '</th><th></th><th>' + bkstE(tx('Last statement')) + '</th><th>' + bkstE(tx('To do')) + '</th><th class="num">' + bkstE(tx('In your books')) + '</th></tr></thead><tbody>' +
    data.accounts.map((account) => bflRowHtml(data, account)).join('') + '</tbody></table></div></div>';
}
/** the books figure of each row, by the home page's one reader */
function bflFill(data) {
  const box = ++BFL.box;
  data.accounts.forEach((account) => {
    const say = (words) => {
      const cell = document.querySelector('[data-testid="bank-flow-books-' + account.account_id + '"]');
      if (cell && box === BFL.box) cell.textContent = words;
    };
    bkcFigures(account, data.months, bkcToday()).then((figures) => say(figures.now === null ? tx('Could not read your books') : bkMoney(figures.now, figures.currency))).catch((failure) => {
      say(tx('Could not read your books'));
      bkQuiet('bank-flow-figure', failure);
    });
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
  const strip = bhnStrip(bhcRows(data, account), tx).filter((chip) => chip.kind);
  return '<div class="bfl" data-testid="bank-flow-account"><h3>' + bkstE(bkstAccountName(account)) + '</h3><p class="pe-note">' + bkstE(tx('The balance at the end of each statement. Press a month.')) + '</p>' + bflLine(data, account, true) +
    '<div class="bfl-months">' + strip.map((chip) => bflPress('month', account, chip.month, '<b>' + bkstE(bkstMonth(chip.month)) + '</b><span>' + bkstE(chip.words) + '</span>', 'bank-flow-month-' + chip.month)).join('') + '</div>' +
    '<details data-testid="bank-flow-statements"><summary>' + bkstE(tx('Earlier statements')) + '</summary>' + bhtStatementsHtml(account) + '</details></div>';
}
/* ── page 3: one month ── */
function bflStepsHtml(account, month, tab) {
  return '<nav class="bfl-steps" data-testid="bank-flow-steps">' + BFL_STEPS.map((step) => bflPress(step[0], account, month, bkstE(tx(step[1])), 'bank-flow-step-' + step[0], 'bfl-step' + (tab === step[0] ? ' is-on' : ''))).join('') + '</nav>';
}
function bflStepBody(data, account, month, tab) {
  if (tab === 'statements') {
    const files = bflFilesOf(data, account, month);
    return '<div data-testid="bank-flow-files">' + (files.length ? files.map((file) => '<p>' + bkstE(txf('Statement {from} to {to}', { from: bkDate(file.period_from), to: bkDate(file.period_to) })) + '</p>').join('') : '<p class="pe-note">' + bkstE(tx('No statement')) + '</p>') + bhtStatementsHtml(account) + '</div>';
  }
  if (tab === 'needs' || tab === 'guessed') return bhtLinesHtml(account);
  const row = bhcRows(data, account).filter((one) => one.month === month)[0];
  return row ? '<div data-testid="bank-flow-month-row">' + bhtMonthRow(account, row) + '</div>' : '<p class="pe-note">' + bkstE(tx('No statement')) + '</p>';
}
function bflMonthHtml(data, account) {
  const month = BANK_HUB.month, tab = bflStepOf(BANK_HUB.tab);
  return '<div class="bfl" data-testid="bank-flow-month"><h3>' + bkstE(bkhMonthLong(month) + ' · ' + bkstAccountName(account)) + '</h3>' + bflStepsHtml(account, month, tab) + bflStepBody(data, account, month, BANK_HUB.tab) + '</div>';
}
/* ── the page ── */
/** draw the flow into the Bank host: false when the switch is off or the box has not answered */
function bflDrawn(host) {
  const data = bflOn() && typeof bhtBankState === 'function' ? bflData() : null;
  if (!data) return false;
  const account = bhtAccount();
  if (account && !BANK_HUB.month && BANK_HUB.tab !== 'statements') BANK_HUB.month = String((bhtNewestFile(account) || {}).period_to || data.today || '').slice(0, 7); /* a door that names no month: the newest statement's */
  host.style.display = '';
  if (account) host.innerHTML = typeof bghHold === 'function' ? bghHold(() => (BANK_HUB.month ? bflMonthHtml(data, account) : bflAccountHtml(data, account))) : '';
  else host.innerHTML = BFL.year ? bflYearHtml(data) : bflHomeHtml(data);
  if (!account && !BFL.year) bflFill(data);
  if (account && typeof bgrMount === 'function') bgrMount();
  return true;
}
/** the title row's one button: add a statement, wherever the person stands */
const bflPrimaryHtml = () => (typeof bkaMay === 'function' && bkaMay() ? '<button type="button" data-cbsid="CMP005" class="bkp-pri" data-testid="bank-flow-add" onclick="bankAddOpen()">' + bkstE(tx('Add a statement')) + '</button>' : '');
if (typeof module !== 'undefined') module.exports = { bflOn, bflEnds, bflStepOf };
