/* app/books-doc-save.js — WHAT THE INVOICE / BILL FORM ASKS AND SAYS AROUND SAVE: the server's check of the body, the one same-number question, and the saved entry's box.
 * OWNS      CBDocSave: checked(body) (a refusal thrown) · agreed(reply, kind) (the duplicate question) · tell(info, reply, after, again) (waiting for the owner, or saved: number, note, Reverse)
 * CALLED BY app/books-doc.js save() · loaded by app/books-start.js
 * FLOW      Save -> checked (CBDocLines) -> agreed (enDoubledQuestion for a bill) -> the form posts -> tell
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
var CBDocSave = (function () {
  /** go to where the first one is listed: asked first, because what is typed here is not kept. No = back on the form as typed */
  async function openFirst(kind) {
    var no = document.querySelector('[data-testid="confirm-cancel"]'); /* the question on screen: this file draws no box of its own */
    if (no) no.click();
    var leave = await CBAction.ask({ title: tx('Leave this one?'), body: esc(tx('What you typed here is not saved.')), yes: tx('Leave and look'), danger: false });
    if (leave !== true) return;
    closeModal();
    if (typeof bkTab === 'function') bkTab(kind === 'supplier_bill' ? 'dues' : 'receivables');
  }
  /** the question before a save when the server says the document seems duplicated. false = the person answered No, everything typed stays */
  async function agreed(reply, kind) {
    var said = CBDocLines.sentences(reply && reply.flags).filter(function (text) { return /^Seems duplicated/.test(text); })[0];
    if (!said || typeof CBAction === 'undefined') return true;
    /* a supplier's bill asks in the entry sheet's own words (enDoubledQuestion): one question, both doors */
    var question = kind === 'supplier_bill' && typeof enDoubledQuestion === 'function' ? enDoubledQuestion(said) : { title: tx('This seems duplicated.'), yes: tx('It is another one, save it'), danger: false };
    question.body = esc(said) + '<div style="margin-top:10px">' + ui.action('command', { mount: 'ACC002-U31', label: 'Open the first one', verb: 'OPEN', effect: 'none', testid: 'doc-dup-open', onPress: function () { openFirst(kind); } }) + '</div>';
    return (await CBAction.ask(question)) === true;
  }
  /** the server's check of exactly what Save will send; a refusal in it is thrown like the write's own, so one place says it */
  async function checked(body) {
    var reply = await CBDocLines.checked(body);
    var first = CBDocLines.sentences(reply && reply.refusals)[0];
    if (first) throw Object.assign(new Error(first), { data: { needs: reply.needs, code: reply.code } });
    return reply || {};
  }
  /** the counts on the page's to-do list are read again; a failure is logged, the save stands */
  function countAgain() {
    if (typeof bkHealthLoad !== 'function') return;
    bkHealthLoad().catch(function (failure) { if (typeof cbQuiet === 'function') cbQuiet('books-doc: saved, the to-do count was not refreshed', failure); });
  }
  /** what is said after the server answered: held for the owner's OK (nothing is in the books yet), or saved with its entry number and what the server says about it */
  function tell(info, reply, after, again) {
    countAgain();
    if (reply.state === 'waiting_accept' && reply.action_id && !reply.entry_no) return toast(tx('Sent to the owner for OK'));
    toast(tx(info.saved) + (reply.entry_no ? ' ' + reply.entry_no : ''));
    if (typeof BK !== 'undefined' && BK.onEntrySaved) BK.onEntrySaved(reply);
    if (after) after(reply);
    if (reply.entry_id || reply.note) savedBox(info, reply, again);
  }
  /** the saved entry, with the server's note and Reverse (the entry sheet's own question and reversal) */
  function savedBox(info, reply, again) {
    var undo = reply.entry_id && typeof enReverse === 'function';
    var actions = undo ? [{ name: 'command', options: { mount: 'ACC002-U32', label: tx('Reverse this entry'), verb: 'CHANGE', effect: 'none', testid: 'doc-reverse', onPress: function () { closeModal(); enReverse(reply.entry_id, reply.entry_no || '', false, again); } } }] : [];
    ui.dialog({
      mount: 'ACC002-U33', pop: 'POP220', titleText: tx(info.saved), testid: 'books-doc-saved',
      body: '<div data-testid="doc-saved-no">' + esc(reply.entry_no || '') + '</div>' + (reply.note ? '<div class="pe-note" data-testid="doc-saved-note">' + esc(reply.note) + '</div>' : ''),
      actions: actions.concat({ name: 'done', options: { mount: 'ACC002-U34' } })
    });
  }
  return { checked: checked, agreed: agreed, tell: tell };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CBDocSave;
