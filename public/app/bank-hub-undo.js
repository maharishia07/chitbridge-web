/* app/bank-hub-undo.js — "Undo this statement": the press on a kept file of the Statements tab, the sheet that names what it will take back, and the one POST (bank flow slice 3, 17 Dec 2026)
 * OWNS      bhuListHtml (pure: the dry run → the sheet's list, amounts through the one amount reader) · bhuRefusal (pure: a refusal code → what the person does next) · bankHubUndo (the press: reads the dry run, opens the sheet) · bankHubUndoGo (the confirm: POST with the dry run's list as it came) · UNDO_STATE (the guard)
 * CALLED BY bank-hub-tabs.js bhtStatementsHtml (the Undo button of each kept file); test e2e/bank-hub-undo.test.cjs
 * FLOW      press ──▶ GET /bank/statements/:file_id/undo (the api's dry run: live entries, those it cannot take back, may + why) ──▶ sheet (all or nothing; Reason) ──▶ POST { entry_ids: the dry run's list unchanged, reason } ──▶ the box and the books are read again.
 * ⭐ NO SECOND MATCHER, NO SUM: which entries belong to the file, which are undoable and every refusal are the api's; the list sent is the one the api returned, never built or filtered here; nothing is added up here. A refused undo changes nothing (one transaction).
 *   UNDO_NOTHING_LEFT reads "already undone" (no red); UNDO_LIST_CHANGED opens the sheet again with the new list (never resent by itself). The button is always drawn; a seat that may not undo is told in the api's words when the sheet opens.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reverses entries; every number shown is the api's)
 */
'use strict';
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    booksStmtUndoPlan: { m: 'GET', p: '/api/books/bank/statements/:file_id/undo' },
    booksStmtUndo: { m: 'POST', p: '/api/books/bank/statements/:file_id/undo' }
  });
}
const UNDO_STATE = { reading: false, writing: false, plan: null, signedAsked: false };
const BHU_NOT_LINKED = { payment: 'a receipt or payment', bill: 'a bill raised from a line', before_undo: 'made before Undo, or by a path Undo does not cover yet' };
/** where a receipt or payment the sheet leaves is undone: the Finance page (Collections lists the receipts; Payables the payments) */
const BHU_RECEIPTS_HREF = '/finance.html#/collections';
/** what the person does after a refusal, by its code; '' when the api's own words already say it */
const BHU_NEXT = { UNDO_ENTRY_SETTLED: 'Take back the later entry first.', UNDO_APPROVAL_HELD: 'Approve or withdraw the waiting entry first.', UNDO_ENTRY_FROM_CHIT: 'Reverse it from the bill.' };
const bhuRefusal = (why, say, signed) => (why ? (why.code === 'UNDO_MONTH_SIGNED' ? signed || say('This month is signed off. Re-open it first.') : why.words + (BHU_NEXT[why.code] ? ' ' + say(BHU_NEXT[why.code]) : '')) : '');
/** a signed month in the way of an undo, or of a correction: the account's newest sign-off is the one that can be re-opened, and `covering` is the one over `month`. null when the month is not signed */
function bhuSignedOver(accountId, month) {
  const account = typeof bkhAccountById === 'function' && accountId && month ? bkhAccountById(accountId) : null;
  const covering = account && bkhNewestCovering(account, month), newest = account && bkhNewestSignOff(account);
  return covering && newest ? { account, covering, newest, month: String(newest.period_to).slice(0, 7), asked: month } : null;
}
/** the one line: which month is signed, and which comes first when it is not the newest */
function bhuSignedWords(over) {
  if (!over) return '';
  const said = { m: bkhMonthLong(over.asked), later: bkhMonthLong(over.month) };
  return over.month === over.asked ? txf('{m} is signed off. Re-open it first.', said) : txf('{m} is signed off. Re-open {later} first.', said);
}
/** Re-open pressed from the undo box or from More: the ONE re-open (bankHomeReopen: a reason asked, the server decides who may) */
function bhuReopen(over) {
  const press = document.createElement('button');
  Object.entries({ 'data-acct': over.account.account_id, 'data-seq': String(over.newest.seq), 'data-month': over.month }).forEach(([name, value]) => press.setAttribute(name, value));
  bankHomeReopen(press);
}
/** the signed month of a kept statement, by its file */
function bhuOverOfFile(fileId) {
  const file = typeof bkhKept === 'function' && BKST.data ? bkhKept(BKST.data).filter((one) => one.id === fileId)[0] : null;
  return file ? bhuSignedOver(file.account_id, String(file.period_to || '').slice(0, 7)) : null;
}
/** the press in the box: the box goes, the reason is asked */
function bhuBoxReopen(fileId) {
  const over = bhuOverOfFile(fileId);
  if (!over) return;
  closeModal();
  bhuReopen(over);
}
/** the way to the receipts the sheet leaves (a receipt or payment is undone on its own page): a link, only when one of the entries left is one */
function bhuReceiptsLink(plan, say, esc) {
  return (plan.not_linked || []).some((row) => row.why === 'payment') ? '<p><a data-cbsid="BKS014-B36" data-testid="bank-undo-receipts" href="' + BHU_RECEIPTS_HREF + '" target="_blank" rel="noopener">' + esc(say('Open receipts and payments')) + '</a></p>' : '';
}
/** the sheet's list: one row per entry the undo takes back (amount through `money`), then the entries it leaves with why; every figure as the api sent it */
function bhuListHtml(plan, money, say, esc, day) {
  const rows = (plan.live || []).map((row) => '<li data-testid="bank-undo-row"><b>' + esc(row.entry_no) + '</b> · ' + esc(day(String(row.date).slice(0, 10))) + ' · ' + esc(money(row.total_minor)) + (row.narration ? ' · ' + esc(row.narration) : '') + '</li>').join('');
  const left = (plan.not_linked || []).map((row) => '<li data-testid="bank-undo-left">' + esc(row.entry_no) + ' · ' + esc(say(BHU_NOT_LINKED[row.why] || row.why)) + '</li>').join('');
  const takes = rows ? '<p data-testid="bank-undo-all">' + esc(say('All or nothing: if one entry cannot be taken back, none is. Nothing is deleted; each is reversed on its own day.')) + '</p><ul class="bhu-list" data-testid="bank-undo-list">' + rows + '</ul>' : '';
  return takes +
    (left ? '<p data-testid="bank-undo-stay">' + esc(say('These stay in your books. Undo these yourself:')) + '</p><ul class="bhu-list">' + left + '</ul>' + bhuReceiptsLink(plan, say, esc) : '');
}
/** the press on a kept file: the api's dry run, then the sheet (a greyed confirm with the api's sentence when it may not) */
async function bankHubUndo(fileId) {
  if (UNDO_STATE.reading || UNDO_STATE.writing) return;
  UNDO_STATE.reading = true;
  try {
    UNDO_STATE.plan = await api('booksStmtUndoPlan', { params: { file_id: fileId } });
  } catch (failure) {
    UNDO_STATE.reading = false;
    return peBad('bks_out', failure, tx('Undo could not be read. Nothing was changed.'));
  }
  if (UNDO_STATE.plan.why && UNDO_STATE.plan.why.code === 'UNDO_MONTH_SIGNED' && typeof bankHomeSigned === 'function' && !bhuOverOfFile(fileId)) await bankHomeSigned();
  UNDO_STATE.reading = false;
  bhuSheet(UNDO_STATE.plan, fileId);
}
/** the sheet of one dry run: what goes, what stays, and the confirm (greyed when the api said no or nothing is live) */
function bhuSheet(plan, fileId) {
  const count = (plan.live || []).length, mayUndo = plan.may === true && count > 0, money = (minor) => bkMinorText(minor, bkCur());
  ui.dialog({
    mount: 'BKS014-U06', pop: 'POP092', titleText: tx('Undo this statement?'), bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: bhuListHtml(plan, money, tx, bkbE, bkDate) + bhuTailHtml(plan, mayUndo, fileId),
    footerHtml: '<button data-cbsid="BKS014-B34" type="button" onclick="closeModal()">' + bkbE(tx('Cancel')) + '</button><button data-cbsid="BKS014-B35" type="button" class="pri" data-testid="bank-undo-go"' + (mayUndo ? '' : ' disabled') + ' data-file="' + bkbE(fileId) + '" onclick="bankHubUndoGo(this.dataset.file)">' + bkbE(count ? txf('Undo these {n} entries', { n: count }) : tx('Undo')) + '</button>'
  });
}
/** under the list: when the api says no, its sentence (no Reason box: nothing can be undone); when it says yes, the Reason box; and the slot a refusal is said in */
function bhuTailHtml(plan, mayUndo, fileId) {
  const over = plan.why && plan.why.code === 'UNDO_MONTH_SIGNED' ? bhuOverOfFile(fileId) : null;
  const open = over && typeof bkhMayReopen === 'function' && bkhMayReopen() ? '<p><button data-cbsid="BKS014-B66" type="button" class="act" data-testid="bank-undo-reopen" data-file="' + bkbE(fileId) + '" onclick="bhuBoxReopen(this.dataset.file)">' + bkbE(txf('Re-open {m}', { m: bkhMonthLong(over.month) })) + '</button></p>' : '';
  const refused = '<div class="pe-warn" data-testid="bank-undo-why" role="note">' + bkbE(bhuRefusal(plan.why, tx, bhuSignedWords(over)) || tx('Nothing of this statement can be undone.')) + '</div>' + open;
  const reason = peField('bhu_why', 'Reason', peInput('bhu_why', '', tx('Why is this statement being undone?'), 'text', ' maxlength="200" autocomplete="off"'));
  return (mayUndo ? reason : refused) + '<div id="bhu_out" class="pe-slot" role="alert"></div>';
}
/** the confirm: the reason typed, the dry run's own list sent as it came, one press at a time */
async function bankHubUndoGo(fileId) {
  const out = bkbEl('bhu_out'), reason = String(peVal('bhu_why') || '').trim();
  if (UNDO_STATE.writing || !UNDO_STATE.plan) return;
  if (reason.length < 3) return void (out && (out.textContent = tx('Say why (at least 3 letters): the reason is kept with the reversals.')));
  UNDO_STATE.writing = true;
  try {
    const done = await api('booksStmtUndo', { params: { file_id: fileId }, body: { entry_ids: UNDO_STATE.plan.live.map((row) => row.entry_id), reason } });
    closeModal();
    toast(done.words);
  } catch (failure) {
    UNDO_STATE.writing = false;
    return bhuFailed(failure, fileId, out);
  }
  UNDO_STATE.writing = false;
  await bhuReread();
}
/** a refusal: already undone (calm), a changed list (the sheet again with the new list), or the api's words in the sheet */
async function bhuFailed(failure, fileId, out) {
  const code = failure && failure.code;
  if (code === 'UNDO_NOTHING_LEFT') {
    closeModal();
    toast(tx('Already undone. Nothing more to take back.'));
    return bhuReread();
  }
  if (code === 'UNDO_LIST_CHANGED') {
    closeModal();
    await bankHubUndo(fileId);
    return void toast(tx('The statement changed while you looked. Check the list and press Undo again.'));
  }
  if (out) out.textContent = code === 'BOOKS_NOT_MIGRATED' ? tx('Undo is not switched on yet. Nothing was changed.') : bhuRefusal({ code, words: cbRefusalSaid(failure, (failure && failure.message) || tx('Undo was refused. Nothing was changed.')) }, tx);
}
/** after an undo: the books and the box are read again so the lines show as not yet in the books */
async function bhuReread() {
  await bankRun();
  if (typeof BKSH !== 'undefined' && BKSH.ctl) BKSH.ctl.answer('ledger_read', Date.now());
  await bankStmtLoad();
}
if (typeof module !== 'undefined') module.exports = { bhuReceiptsLink, BHU_RECEIPTS_HREF, bhuListHtml, bhuRefusal, BHU_NEXT, BHU_NOT_LINKED };
/** the signed month on the page, for a seat that may re-open it; the sign-offs are read once where the page has not yet */
function bnoSignedOver() {
  const at = bnoAt(), account = at && bkhAccountByCode(at.code);
  if (!account || typeof bkhMayReopen !== 'function' || !bkhMayReopen()) return null;
  if (!BANK_HOME.signed[account.account_id] && !UNDO_STATE.signedAsked) { UNDO_STATE.signedAsked = true; bankHomeSigned().then(() => { if (!BANK_HOME.known) setTimeout(() => { UNDO_STATE.signedAsked = false; }, 30000); /* not read: asked again later */ bnoAgain(); }, (failure) => bkQuiet('bank-one-signed', failure)); }
  return bhuSignedOver(account.account_id, at.month);
}
/** More's press: the newest sign-off first, as the undo box's button does */
function bnoReopen() {
  const over = bnoSignedOver();
  if (!over) return;
  bhuReopen(over); /* the reason box names the month it opens, the newest one first */
}
/** More's own choices that take back: the whole posting (a phone, where it has no button) and the signed month */
const bnoUndoChoices = (narrow) => (narrow && bnoUndoAllMay() ? [['undoall', tx('Undo this statement')]] : []).concat(bnoSignedOver() ? [['reopen', tx('Re-open sign-off')]] : []);
/** may the whole statement's posting be taken back from here: on the Posted view, with something posted. A button beside the views; on a phone, a choice under More */
const bnoUndoAllMay = () => bnoNow().tab === 'books' && !!bnoNow().file && !bkbReadOnly() && bkbLineRows().some((row) => BNO_TODO.indexOf(row.status) < 0);
