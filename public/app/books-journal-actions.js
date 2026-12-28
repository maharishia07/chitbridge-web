/**
 * books-journal-actions.js — what may be done with a row of the firm's journal list: Change, Reverse, Attach a paper.
 * OWNS      the three presses and the question Reverse asks.
 * DECIDES   nothing: who may change, reverse or attach, and whether a reversal posts at once or waits, are the server's answers.
 * OWNER     cb-accounting
 * CARD      16-finance/cb-finance
 * RISK      money
 * ID        SCR022
 * CALLED BY books-journals-all.js (its list's row actions and its draft card)
 * FLOW      Change → the client's own journal form on that draft, or on the lines of a journal sent back.
 *           Reverse → a reason is asked → the server's reversal action (kind "reverse": it reads the entry's amounts itself, one reversal per entry, approval as its grant says).
 *           Attach a paper → the books' own upload (CBEvidence.upload) in that client's books.
 * REUSE     CBConfirm (the product's question box) · CBEvidence.upload · the page's own write (grant headers) and form address, both given in.
 */
(function (root) {
  'use strict';
  var refs = {}; /* one reference per entry until the server takes it: a second press asks for the same reversal, never another */

  function words(s) { return typeof root.tx === 'function' ? root.tx(s) : s; }

  /** the client's journal form, on a kept draft or on the lines of a journal sent back */
  function change(row, page) {
    var what = row.state === 'draft' ? '&draft=' + encodeURIComponent(row.draft_id) : '&returned=' + encodeURIComponent(row.action_id);
    var address = page.formAddress(row.client.entity_id);
    var at = address.indexOf('#');
    root.location.assign(at < 0 ? address + what : address.slice(0, at) + what + address.slice(at));
  }

  function question(row, page) {
    return '<p style="margin:0"><b>' + root.esc(row.client.name) + '</b><br>' + root.esc(row.journal_no || '') + ' ' + root.esc(row.narration || '') + '<br><b>' + root.esc(page.figure(row)) + '</b></p>' +
      '<p>' + root.esc(words('The journal stays as it is. A reversal cancels it, and it is approved like any journal.')) + '</p>' +
      '<input data-cbsid="SCR022-I08" type="text" id="jn_reason" data-testid="jn-reverse-why" maxlength="120" aria-label="' + root.esc(words('Reason')) + '" placeholder="' + root.esc(words('Reason')) + '" style="width:100%;box-sizing:border-box;min-height:44px">';
  }

  function sendReversal(row, reason, page) {
    var id = row.entry_id;
    refs[id] = refs[id] || 'rv-' + id.slice(0, 8) + '-' + Date.now().toString(36);
    page.write(row, 'POST', '', { kind: 'reverse', body: { entry_id: id, reason: reason }, client_ref: refs[id] }, refs[id]).then(function (made) {
      delete refs[id];
      page.done(words(made.state === 'accepted' ? 'Reversed. The reversal is in the books.' : 'The reversal waits for approval, under Actions in the client\'s books. Nothing is posted yet.'));
    }, function (failure) { page.refused(failure.message); });
  }

  function reverse(row, page) {
    root.CBConfirm(words('Reverse this journal?'), question(row, page), words('Reverse'), function (values) {
      var reason = String(values.jn_reason || '').trim();
      if (!reason) return page.refused(words('Say why you are reversing it: a reversal needs a reason.'));
      sendReversal(row, reason, page);
    }, true);
  }

  function attach(row, page) {
    root.CBEvidence.upload({ entry_id: row.entry_id }, function (body) { return page.write(row, 'POST', '/api/books/evidence', body, 'paper-' + Date.now()); }).then(function (done) {
      if (done) page.done(words('Paper attached.'));
    }, function (failure) { page.refused(failure.message); });
  }

  /** the list's row actions; `page` = { write, formAddress, figure, mayWrite(row), done(sentence), refused(sentence) } */
  function rowActions(page) {
    var posted = function (row) { return row.state === 'posted' && !!row.entry_id && page.mayWrite(row); };
    return [
      { id: 'jn-change', tid: 'jn-change', label: 'Change', when: function (row) { return row.state === 'returned' && page.mayWrite(row); }, run: function (row) { change(row, page); } },
      { id: 'jn-reverse', tid: 'jn-reverse', label: 'Reverse', when: posted, run: function (row) { reverse(row, page); } },
      { id: 'jn-paper', tid: 'jn-paper', label: 'Attach a paper', when: function (row) { return posted(row) && !!root.CBEvidence; }, run: function (row) { attach(row, page); } }
    ];
  }

  root.CBJournalActions = { rowActions: rowActions, change: change };
})(typeof window !== 'undefined' ? window : globalThis);
