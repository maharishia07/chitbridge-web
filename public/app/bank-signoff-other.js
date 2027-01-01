/* app/bank-signoff-other.js — Sign off and the statements that are not on the page: another kept statement of the account, of an earlier or same start, with lines to answer holds the sign-off, and a refused sign-off stays readable.
 * ID        BKS014
 * OWNS      bankOtherFiles · bankOtherWords (why Sign off is held) · bankSignExtraHtml (those words with the press that reads that statement, and a refusal the server sent) · bankSignRefused
 * CALLED BY cap-bank-store.js (bankStoreSignDisabled · bankStoreSignControl · bankStoreSignOff), each asking typeof first
 * FLOW      the account's unsigned kept files (the server's open_lines) ──▶ the other statements with lines to answer ──▶ Sign off greyed with words; a refused POST stays on the page
 * ⭐ NOTHING IS COUNTED HERE: the lines are the server's own count of each kept file (open_lines); which files run over a month is bkcFilesOver (cap-bank-chart.js).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (a month signed over lines nobody answered)
 */
'use strict';
/** the first day a line of the account can be booked, as the server says it (accounts[].lines_count_from, the sign-off's own helper); '' when it says none */
function bankLinesFrom(account) {
  const data = (typeof BKST !== 'undefined' && BKST.data) || {};
  const own = (data.accounts || []).filter((one) => one.account_id === account.account_id)[0] || {};
  return String(own.lines_count_from || '').slice(0, 10);
}
/** THE SERVER'S RULE (api lib/bank-rec-signoff otherStatementsAnswered): every unsigned statement of the account of an earlier or same start, of any month, with lines to answer (a later one waits its turn), that ends no earlier than the first day a line can be booked. The page also holds on a file never counted: it asks for the count */
function bankOtherFiles() {
  const view = bankStoreState.view || {}, code = view.stmtAcct || view.acct;
  const account = code && typeof bkhAccountByCode === 'function' && typeof bkcUnsigned === 'function' ? bkhAccountByCode(code) : null;
  if (!account) return [];
  const shown = typeof BANK_HUB !== 'undefined' ? BANK_HUB.readId : '', from = bankLinesFrom(account), start = String(view.from || '').slice(0, 10);
  return bkcUnsigned(account).filter((file) => {
    const onPage = shown ? file.id === shown : file.period_from === view.from && file.period_to === view.to; /* the dates tell it only when the page holds no id: a twin with other lines still holds */
    const notLater = String(file.period_from || '').slice(0, 10) <= start;
    return !onPage && notLater && (file.open_lines > 0 || file.open_lines === null) && String(file.period_to || '').slice(0, 10) >= from;
  }).sort((a, b) => String(a.period_from).localeCompare(String(b.period_from)));
}
/** does the file touch a month of the statement on the page (the words then say "this month") */
function bankSameMonth(file) {
  const view = (typeof bankStoreState !== 'undefined' && bankStoreState.view) || {}; /* the Bank flow page draws the same line with no store state: its files are of the shown month */
  return String(file.period_to || '').slice(0, 7) >= String(view.from || view.to || '').slice(0, 7);
}
/** one of them, in the answer step's own words */
function bankOtherSaid(file) {
  const span = { from: bkDate(file.period_from), to: bkDate(file.period_to) };
  if (!bankSameMonth(file)) return file.open_lines === null ? txf('An earlier statement is not counted yet: {from} to {to}.', span)
    : txn('An earlier statement has {count} line to answer: {from} to {to}.', 'An earlier statement has {count} lines to answer: {from} to {to}.', file.open_lines, span);
  return file.open_lines === null ? txf('Another statement of this month is not counted yet: {from} to {to}.', span)
    : txn('Another statement of this month has {count} line to answer: {from} to {to}.', 'Another statement of this month has {count} lines to answer: {from} to {to}.', file.open_lines, span);
}
const bankOtherWords = () => bankOtherFiles().map(bankOtherSaid).join(' ');
/** a sign-off the server refused, for the account and period still on the page; '' when none */
function bankRefusedHtml() {
  const held = bankStoreState.refused, view = bankStoreState.view || {};
  if (!held || held.account !== (view.stmtAcct || view.acct) || held.to !== view.to) return '';
  return '<p class="pe-bad" role="alert" data-testid="bank-signoff-refused"' + (held.code ? ' data-cb-error-code="' + bksE(held.code) + '"' : '') + '>' + (held.unknown ? '' : '<b>' + bksE(CBBankWords.say('notSignedOff')) + '</b> ') + bksE(held.words) + '</p>';
}
/** a file's own count, in words */
const bankOtherCount = (file) => (file.open_lines === null ? tx('not counted yet') : txn('{n} line', '{n} lines', file.open_lines, { n: file.open_lines }));
/** ONE line for every other statement with lines to answer, opened: a row each with its dates, its count and Open. `ids` are the two data-testid words of the page that draws it */
function bankOtherLine(files, ids, press) {
  if (!files.length) return '';
  const known = files.filter((file) => file.open_lines !== null), lines = bhcOpenOf(known); /* the one adder of the server's counts (bank-hub-card.js) */
  const month = files.every(bankSameMonth);
  const row = (file) => '<p class="cbol-row" data-testid="' + ids.row + '"><span>' + bksE(file.period_from === file.period_to ? bkDate(file.period_to) : txf('{from} to {to}', { from: bkDate(file.period_from), to: bkDate(file.period_to) })) + '</span><span>' +
    bksE(bankOtherCount(file)) + '</span>' +
    (file.closing_minor == null ? '' : '<span class="cbpt-soft">' + bksE(txf('closes at {amount}', { amount: bkbFig(file.closing_minor, undefined) })) + '</span>') + /* two statements of one day are told apart by where they close */
    (press ? '<button type="button" data-cbsid="CMP005" class="bks-btn" data-testid="' + ids.press + '" data-file="' + bksE(file.id) + '" onclick="bflReadOther(this)">' + bksE(tx('Open')) + '</button>' : '') + '</p>';
  return cbOpenLine(ids.row, {
    testid: ids.row + '-line',
    head: (typeof bankOthersHead === 'function' && bankOthersHead(files)) || txn('{n} other statement', '{n} other statements', files.length, { n: files.length }),
    soft: !lines ? (month ? tx('this month, not counted yet') : tx('not counted yet'))
      : month ? txn('this month, {n} line to answer', 'this month, {n} lines to answer', lines, { n: lines }) : txn('{n} line to answer', '{n} lines to answer', lines, { n: lines }),
    body: files.map(row).join('')
  });
}
/** under the Sign off button: why another statement holds it, with the press that reads it, and the last refusal */
const bankSignExtraHtml = () => bankOtherLine(bankOtherFiles(), { row: 'bank-signoff-why-other', press: 'bank-signoff-other-read' }, typeof bflReadOther === 'function') + bankRefusedHtml();
/** the server said no: kept, put under the button that was pressed (the short message lies under an open window and goes away), and said as before */
function bankSignRefused(btn, body, words, failure) {
  const unknown = typeof noAnswer === 'function' && noAnswer(failure); /* no answer: it may be signed, so the line never says it was not */
  bankStoreState.refused = { account: body.account, to: body.period_to, unknown, words: unknown ? noAnswerWords() : String((failure && failure.message) || words), code: (failure && failure.code) || '' };
  if (btn && btn.isConnected && btn.getAttribute('role') !== 'menuitem') {
    Array.from(btn.parentNode.querySelectorAll('[data-testid="bank-signoff-refused"]')).forEach((node) => node.remove());
    btn.insertAdjacentHTML('afterend', bankRefusedHtml());
  } else bankStorePaintLine(); /* pressed from the More menu: the menu is shut, the words go under the button on the page */
  toast(words);
}
