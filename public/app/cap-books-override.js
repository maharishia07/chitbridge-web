/* app/cap-books-override.js — CB ACCOUNTS · THE OWNER'S OVERRIDE OF A HOLD (FIN-126, DECISIONS 16 Nov): the owner ends a hold the auditor put on a bill, with a reason; the auditor then accepts it or raises it again.
 * OWNS      bkAskOverride (Release pressed by a seat that may not take the hold off: the question, or the server's words) · bkSendOverride (the one write) · bkMayAccept · bkOpenAccept (the auditor's side)
 * CALLED BY cap-books.js at run time (bkAskRelease, bkNeedAction, bkNeedDo) · loaded by public/accounts.html only (script tag right after cap-books-needs.js): the one page of the books that loads the mark control (cap-mark.js), and cap-books.js comes here only when that control is there; its functions are global
 * FLOW      Release → marks.mayCheck no → bkAskOverride → the mark's own actions.set_kinds.overridden → yes: bkReasonDialog → marks.set(entry, 'overridden', reason) → the bills are read again · no: its `why` is said
 *           the auditor: a bill whose reason is `overridden` → Check → the mark's sheet (Mark checked · Put on hold · Ask a question) → the bills are read again
 * CARD      16-finance/cb-finance
 * ID        BKS010
 * OWNER     cb-finance
 * RISK      plain
 *
 * Decides nothing: who may override, and why not, is the server's verdict per word (api lib/review-mark.js setKindsOf). A hold is advisory: nothing here posts, pays or changes an amount.
 */
'use strict';
/** the bills of the party and the Dues list, read again after a mark moved */
function bkBillsAgain(pid) {
  bkPbSet(pid, {}, true);
  return booksDuesLoad(true);
}
/** the server's verdict on the override for this entry: { ok, why }; an older api sends none, which is a no without words */
function bkOverrideVerdict(marks, row) {
  var mark = marks.row(row.entry_id) || row.mark || {};
  return ((mark.actions || {}).set_kinds || {}).overridden || { ok: false, why: '' };
}
/** Release, pressed by a seat that may not take the hold off: the owner is asked for the reason of an override; anyone else is told who holds it and the server's own words */
function bkAskOverride(pid, row, marks) {
  var verdict = bkOverrideVerdict(marks, row);
  if (!verdict.ok) {
    if (typeof toast === 'function') toast([bkHeldBy(row.mark), verdict.why].filter(Boolean).join(' '));
    return bkPbSet(pid, {}, true);
  }
  bkReasonDialog({
    title: txf('Override the hold on {bill}?', { bill: bkBillTitle(row) }),
    caution: txf('{who} put it on hold. The hold ends, and your reason stays on the entry. The auditor can accept it or raise it again.', { who: (row.mark || {}).by_name || tx('The auditor') }),
    ask: 'Why do you override it?',
    hint: 'The auditor reads this',
    yes: 'Override',
    go: function (reason) { return bkSendOverride(pid, row, marks, reason); }
  });
}
/** the one write, through the one mark control (it says a refusal or a mark somebody changed meanwhile); then the bills are read again */
function bkSendOverride(pid, row, marks, reason) {
  return marks.set(row.entry_id, 'overridden', reason, null).then(function () { return bkBillsAgain(pid); });
}
/** may this seat accept an override (set Checked)? The button is offered only then; every other seat reads that it waits for the auditor */
function bkMayAccept(row) {
  var marks = bkMarkControl();
  return !!(marks && row.entry_id && marks.mayCheck(row.entry_id));
}
/** the auditor's answer to an override: the mark's own sheet, with the owner's reason in it; the bills are read again only when the mark moved */
function bkOpenAccept(pid, row, button) {
  if (!bkMayAccept(row)) return;
  var marks = bkMarkControl(), before = JSON.stringify(marks.row(row.entry_id));
  var sheet = marks.sheet(row.entry_id, { opener: button, title: bkBillTitle(row) });
  sheet.el.addEventListener('close', function () {
    if (JSON.stringify(marks.row(row.entry_id)) !== before) bkBillsAgain(pid);
  });
}
