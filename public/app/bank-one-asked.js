/* app/bank-one-asked.js — what the statement itself asks, above the lines of the one-screen Bank page: the earlier month still open, the statement check's questions, the opening balance, cash or accrual.
 * ID        BKS014
 * OWNS      bnoSameHtml() · bnoEarlier() · bnoAskedHtml(rows) · bnoAskedPress(at) · bnoOwed()
 * CALLED BY bank-one.js (the page, the presses) · bank-one-line.js (no Post while an answer is owed)
 * FLOW      the sheet's controller and the Bank's own opening facts ──▶ the questions in words with their presses ──▶ the old page's own answers
 * ⭐ NOTHING IS DECIDED HERE: which questions there are is the engine's statement check and the Bank page's opening facts.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (an answer lets lines be posted)
 */
'use strict';
/** this statement, for an answer that must stay: the account and the file's own fingerprint */
const bnoMatterKey = () => bankPageNow().acct + ':' + ((bankPageNow().file && bankPageNow().file.hash) || '');
/** the statements the person said to go on with, on this visit */
const BNO_WENT = {};
/** the codes of the answers still owed before any line may be posted: the engine's own list, and the Bank's opening question while it stands */
const bnoOwed = () => {
  const codes = bkshNow().ctl && typeof CBBankPreviewCheck !== 'undefined' ? CBBankPreviewCheck.pendingCodes(bkshNow().ctl.view().check) : [];
  return codes.length || typeof bankOpeningFacts !== 'function' || !bankOpeningFacts() ? codes : ['opening'];
};
/** what the person already answered stays when the statement is read again: "go on" is given again, and the ledger picked on the open line is laid again */
function bnoHeld() {
  if (!bkshNow().ctl) return;
  if (BNO_WENT[bnoMatterKey()]) {
    bankPageNow().openingOk = true;
    brOpeningCodes(CBBankPreviewCheck.pendingCodes(bkshNow().ctl.view().check)).forEach((code) => bkshNow().ctl.confirmCheck(code));
  }
  if (BANK_ONE.pick && BANK_ONE.pick.said && BANK_ONE.pickCtl !== bkshNow().ctl) bkshNow().ctl.resolveLine(BANK_ONE.pick.key, BANK_ONE.pick.said);
  BANK_ONE.pickCtl = bkshNow().ctl;
}
/** a sentence of the statement's questions without the currency before its figures: this page's figures carry none */
const bnoBare = (words) => String(words || '').replace(/(?:[A-Z]{1,3})?[$\u20b9]\s?(?=\d)|\bAED\s(?=\d)/g, '');
/** the earliest month before this one whose kept statement still has lines to answer (the server's own count), or null */
function bnoEarlier() {
  const at = bnoAt(), account = at && bkhAccountByCode(at.code);
  if (!account) return null;
  const open = bkhKept(bkstNow().data).filter((file) => file.account_id === account.account_id && String(file.period_to || '').slice(0, 7) < at.month && file.open_lines > 0)
    .sort((a, b) => String(a.period_from).localeCompare(String(b.period_from)));
  return open.length ? { code: at.code, month: String(open[0].period_to).slice(0, 7), lines: open[0].open_lines } : null;
}
/** above the lists: the bank made this payment more than once and the books hold it fewer times (the second stands in an earlier statement too, so it is not offered here); '' once the books hold them all */
function bnoSameHtml() {
  const recon = bankPageNow().brs;
  /* a file that starts mid-day cannot be signed off however its lines are answered: the way on is a file with the whole day */
  if (bankPageNow().midDay && recon && recon.difference_minor) return '<p class="bno-why" role="status" data-testid="bno-midday">' + bkbE(tx('This statement starts in the middle of a day, so it cannot be signed off. Add one that holds the whole day.')) + '</p>';
  const booked = (one) => (bankPageNow().ledger || []).filter((entry) => String(entry.date).slice(0, 10) === one.date && (one.amount < 0 ? entry.cr_minor === -one.amount : entry.dr_minor === one.amount)).length; /* sum-ok: a count of entries */
  const open = (bankPageNow().paidAgain || []).filter((one) => booked(one) < one.paid);
  if (!open.length) return '';
  const when = open[0].from === open[0].to ? bkDate(open[0].from) : txf('{from} to {to}', { from: bkDate(open[0].from), to: bkDate(open[0].to) });
  const words = txn('{n} line here also stands in the statement of {when} and is in the books.', '{n} lines here also stand in the statement of {when} and are in the books.', open.length, { n: open.length, when }) + ' ' + tx('If the bank paid it twice, enter the second one with + Entry in the Day book.');
  return '<p class="bno-why" role="status" data-testid="bno-same">' + bkbE(words.replace('+ ', '+\u00a0')) + '</p>'; /* the press's name stays on one line */
}
/** beside "To post": how the list's figure is made ("2 here, 8 in 3 other statements"); a press opens the next statement with lines, oldest first; '' when nothing is left elsewhere */
function bnoLeftHtml() {
  const at = bnoAt(), account = bkhAccountByCode(at.code), month = at.month;
  const left = bhcSpread(bkstNow().data, account, BANK_ONE.chosen.id);
  if (!left.others.length) return '';
  const next = left.others[0], there = bnoFiles(account, month).some((file) => file.id === next.id) ? '' : String(next.period_to || '').slice(0, 7);
  const words = txn('{here} here, {n} in {count} other statement', '{here} here, {n} in {count} other statements', left.others.length, { here: left.here, n: left.elsewhere }) + (there ? ' \u00b7 ' + txf('next in {month}', { month: bnoMonth(there) }) : '');
  return '<button type="button" data-cbsid="CMP005" class="btn" data-bno-left="' + bkbE(next.id) + '" data-testid="bno-left">' + bkbE(words) + '</button>';
}
/** open that statement: in this month by the dropdown's own change, else at its month's address with it chosen */
function bnoGoLeft(id) {
  const at = bnoAt(), account = bkhAccountByCode(at.code);
  if (bnoFiles(account, at.month).some((file) => file.id === id)) return bnoChoose(id);
  const month = String(bkhKept(bkstNow().data).filter((file) => file.id === id)[0].period_to).slice(0, 7);
  BANK_ONE.chosen = { key: account.account_id + '/' + month, id };
  location.hash = '#bank-one/' + encodeURIComponent(at.code) + '/' + month;
}
/** ONE line for the one matter "this statement does not start where the books stand": the earlier month when it explains it, else the question of the account; one press answers every code of it */
function bnoMatterHtml(earlier, facts, codes, button) {
  if (BNO_WENT[bnoMatterKey()] || bankPageNow().openingOk === true || !(earlier || facts || codes.length)) return '';
  const said = earlier ? bnoEarlierMatter(earlier, facts, button) : bnoOpeningMatter(facts, codes, button);
  return cbOpenLine('bno-matter', { head: said.head, soft: said.soft, body: '<p>' + said.words + '</p>' + said.presses, warn: true });
}
/** the matter when an earlier month still has lines open */
function bnoEarlierMatter(earlier, facts, button) {
  const month = bnoMonth(earlier.month).split(' ')[0];
  const words = facts ? txn('{month} has {n} line open, {amount}.', '{month} has {n} lines open, {amount}.', earlier.lines, { month, n: earlier.lines, amount: facts.apart }) : txn('{month} has {n} line open.', '{month} has {n} lines open.', earlier.lines, { month, n: earlier.lines });
  return { head: txf('{month} has lines open', { month }), soft: txn('{n} line', '{n} lines', earlier.lines, { n: earlier.lines }), words: bkbE(words), presses: button('month:' + earlier.month, txf('Open {month}', { month })) + ' ' + button('go', tx('Go on without it')) };
}
/** the matter when the statement's opening and the books differ: is it the right account */
function bnoOpeningMatter(facts, codes, button) {
  const rest = typeof bankSoRemainderWords === 'function' && facts ? ' ' + bkbE(bankSoRemainderWords()) : '';
  if (!facts) return { head: tx('This statement does not follow the last one'), words: bkbE(String(codes[0].why).replace(/\s*Say why before going on\.$/, '')) + rest, presses: button('go', tx('Go on')) };
  const words = bkbE(tx('Is it the right bank account?')) + rest;
  const own = typeof bankOpeningAnswer === 'function' ? bankOpeningAnswer(facts) + ' ' : '';
  return { head: txf('Opening balance differs by {d}', { d: facts.apart }), soft: txf('statement {s}, books {b}', { s: facts.statement, b: facts.books }), words, presses: own + button('account', tx('Choose another account')) + ' ' + button('go', tx('It is right, go on')) };
}
/** the questions the file raised and any check still to be answered, as boxes with their answer buttons */
function bnoAskedHtml(rows) {
  const button = (at, words) => '<button type="button" data-cbsid="CMP005" class="btn" data-bno-asked="' + bkbE(at) + '" data-testid="bno-asked-' + bkbE(at.split(':')[0]) + '">' + bkbE(words) + '</button>';
  const box = (id, testid, head, soft, inner) => cbOpenLine(id, { head, soft, body: inner, warn: true, testid: 'bno-' + testid });
  const facts = typeof bankOpeningFacts === 'function' ? bankOpeningFacts() : null;
  const check = bkshNow().ctl.view().check, items = ((check && check.items) || []).filter((one) => !one.confirmed && (one.level === 'confirm' || one.level === 'refuse'));
  let html = bnoMatterHtml(bnoEarlier(), facts, items.filter((one) => BR_SAME_QUESTION.indexOf(one.code) >= 0), button);
  html += items.filter((one) => BR_SAME_QUESTION.indexOf(one.code) < 0).map((one) => box('bno-check-' + one.code, 'check', tx('The statement asks'), one.why, 
    (one.level === 'confirm' ? button('yes:' + one.code, tx('Yes, go on')) : one.override ? button('yes:' + one.code, tx('Use it anyway')) : '') +
    ((one.choose_from || []).length ? ' <select data-cbsid="CMP005" class="inp" data-bno-account data-testid="bno-asked-account" aria-label="' + bkbE(tx('Which account')) + '"><option value="">' + bkbE(tx('Choose')) + '</option>' + one.choose_from.map((choice) => '<option value="' + bkbE(choice.id) + '">' + bkbE(choice.name + (choice.masked ? ' ' + choice.masked : '')) + '</option>').join('') + '</select>' : ''))).join('');
  if (rows.some((row) => row.item && row.item.needs === 'gst_basis' && !row.item.tillAsked)) html += box('bno-basis', 'basis', tx('Cash or accrual?'), '', '<p>' + bkbE(txf('Is your {tax} on a cash or an accrual basis?', { tax: packWord('taxName') })) + '</p>' + button('basis:cash', tx('Cash')) + button('basis:accrual', tx('Accrual')));
  return bnoBare(html);
}
/** one answer button: another month, another account, the GST basis, or a check confirmed */
function bnoAskedPress(at) {
  const [what, value] = at.split(':');
  if (what === 'month') { location.hash = '#bank-one/' + encodeURIComponent(bnoAt().code) + '/' + value; return; }
  if (what === 'account') { bnoLeave(); bankChangeOpen(); return; }
  if (what === 'basis') bkshNow().ctl.answer('gst_basis', value);
  else if (what === 'yes') bkshNow().ctl.confirmCheck(value);
  else if (what === 'go') {
    BNO_WENT[bnoMatterKey()] = true;
    try { bankRightAnswer(); /* the Bank's own answer, kept on this device */ } catch (failure) { bkQuiet('bank-one-right', failure); /* the old page's repaint; the answer itself stands */ }
    bnoHeld();
  }
  BANK_ONE.refused = '';
}
