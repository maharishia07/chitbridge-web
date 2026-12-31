/**
 * cap-journal-more.js — the journal form's further acts: open a kept or sent-back journal in the form, "Reverse on", and a paper on the posted screen.
 * OWNS      CBJournalMore.chooser · choose · taken · send (the paper chosen before posting) · reading ?draft= / ?returned= into the form, the "Reverse on" date with its second (reversing) draft, the Attach button after a journal is posted.
 * DECIDES   nothing: who may change a draft, who approves and what is posted are the server's answers, shown in its words.
 * OWNER     cb-accounting
 * CARD      16-finance/cb-finance
 * RISK      money
 * ID        SCR022
 * CALLED BY cap-entry-journal.js (CBJournalMore.ready once the drafts are switched on · decorate after its buttons · reversal before a send).
 * FLOW      open: ?draft → the drafts list → the form filled, Save writes the SAME draft · ?returned → that action's body → a NEW draft on save (the returned one stays as it is).
 *           reverse on: a date → the journal is kept, then a second draft with debit and credit exchanged on that date → only then anything is sent. It is approved like any journal, never by itself.
 * REUSE     CBJournalDraft (cap-entry-journal.js) · api() + EP · CBBooksGrantApi.registerIn (books-grant-api.js, the actionsGet row) · bkMinorText · bkAttachToEntry (cap-books.js, the Day book's "Attach receipt").
 */
(function (root) {
  'use strict';
  if (!root.CBJournalDraft || typeof EP === 'undefined') return;
  if (root.CBBooksGrantApi) root.CBBooksGrantApi.registerIn(EP, ['actionsGet']); /* the one row is books-grant-api.js's (loaded before), never a copy */
  var sheet = root.CBJournalDraft;
  var asked = false; /* the address is read once: closing the form does not open it again */
  var back = { ref: null, date: '', id: null, at: null }; /* "Reverse on" of the open sheet, and its draft once saved */

  function words(s) { return tx(s); }
  var LATER = 'The reversing draft waits in the list and is approved when the day comes. It is not posted by itself.';
  function mine() { if (back.ref !== root.ENTRY_SHEET.ref) back = { ref: root.ENTRY_SHEET.ref, date: '', id: null, at: null }; return back; }

  /** a stored line (amounts in minor units, or major text) as the form holds it */
  function formLine(line, currency) {
    var side = line.cr_minor != null || (line.cr != null && line.cr !== '') ? 'cr' : 'dr';
    var minor = line[side + '_minor'];
    return { code: line.code || line.account || '', side: side, amt: minor != null ? bkMinorText(minor, currency) : String(line[side] == null ? '' : line[side]), note: line.note || undefined };
  }

  /** a line's party or tax rate (lib/books-manual.js keeps both): this form has no box for them, so saving from it would lose them */
  function carriesMore(line) {
    return ['party', 'party_id', 'rate'].some(function (key) { return line[key] != null && line[key] !== ''; });
  }

  /** what was kept, put into the open form; false = not opened, and why is said */
  function fill(body, currency) {
    if ((body.lines || []).some(carriesMore)) {
      sheet.tell(words('This journal names a customer, a supplier or a tax rate on a line, which this form cannot keep, so it is not opened here. Nothing was changed.'), true);
      return false;
    }
    root.ENTRY_SHEET.v = Object.assign({}, root.ENTRY_SHEET.v, { narration: body.narration || '', date: body.date || root.ENTRY_SHEET.v.date });
    var lines = (body.lines || []).map(function (line) { return formLine(line, currency); });
    while (lines.length < 2) lines.push({ code: '', side: lines.length && lines[0].side === 'dr' ? 'cr' : 'dr', amt: '' }); /* the empty line is the other side of the first */
    if (body.clears_suspense) root.ENTRY_SHEET.clears = { ref: root.ENTRY_SHEET.ref, no: body.clears_suspense }; /* a kept journal that clears a Suspense item still does */
    root.ENTRY_SHEET.lines = lines;
    root.ENTRY_SHEET.pv = null;
    root.ENTRY_SHEET.step = enSteps()[1];
    enPaint();
    return true;
  }

  async function openDraft(id) {
    var list = await api('booksDrafts', { query: { limit: 200 } });
    var kept = (list.drafts || []).filter(function (row) { return row.draft_id === id; })[0];
    if (!kept) return sheet.tell(words('That draft is no longer there.'), true);
    if (!fill(kept, kept.currency)) return;
    sheet.hold(kept.draft_id, kept.updated_at);
    sheet.tell(words('Saving writes this draft again.'));
  }

  async function openReturned(id) {
    var action = await api('actionsGet', { params: { id: id } });
    if (!fill(action.body || {}, action.currency)) return;
    var reason = (action.steps || []).filter(function (step) { return step.step === 'returned'; }).map(function (step) { return step.reason; })[0];
    sheet.tell((reason ? words('Sent back:') + ' ' + reason + ' ' : '') + words('Saving makes a new draft. The one sent back stays as it is.'));
  }

  /** the form was opened from a list to change a journal: fill it once */
  function ready() {
    if (asked) return;
    asked = true;
    var query = new root.URLSearchParams(root.location.search);
    var run = query.get('draft') ? openDraft(query.get('draft')) : query.get('returned') ? openReturned(query.get('returned')) : null;
    if (run) run.catch(function (failure) { sheet.tell(bkWhy(failure, words('Could not open that journal. Nothing was changed.')), true); });
  }

  /** the same journal with debit and credit exchanged, on the chosen day */
  function reversed(body, date) {
    var lines = body.lines.map(function (line) {
      var out = Object.assign({}, line); /* whatever else a line carries stays with it */
      delete out.dr_minor;
      delete out.cr_minor;
      if (line.cr_minor != null) out.dr_minor = line.cr_minor;
      if (line.dr_minor != null) out.cr_minor = line.dr_minor;
      return out;
    });
    var of = body.narration || body.date || '';
    var again = Object.assign({}, body);
    delete again.clears_suspense; /* the reversing journal clears nothing */
    return Object.assign(again, { date: date, lines: lines, narration: (words('Reversal of') + ' ' + of).slice(0, 500) });
  }

  /** after the journal is kept: keep its reversing draft too; the same one again on a second press. Throws the sentence that says which of the two is kept. */
  async function reversal() {
    var held = mine();
    if (!held.date) return false;
    var body = sheet.typed();
    if (held.date <= body.date) /* sum-ok: two calendar days, not money */ throw new Error(words('Your journal is kept as a draft. "Reverse on" must be a later day than the journal, so no reversing draft was made.'));
    try {
      var second = reversed(body, held.date);
      var saved = held.id ? await api('booksDraftSave', { params: { id: held.id }, body: Object.assign({ updated_at: held.at }, second) }) : await sheet.create(held, second);
      held.id = saved.draft_id;
      held.at = saved.updated_at;
    } catch (failure) {
      throw new Error(words(failure.unanswered ? 'Your journal is kept as a draft.' : 'Your journal is kept as a draft. The reversing draft was not saved.') + ' ' + bkWhy(failure, ''));
    }
    return true;
  }

  /** the "Reverse on" date under the buttons of step 4; with a date, the one-press Save is put away: the two drafts go by Save as draft or Send for approval */
  function decorate(acts) {
    var save = acts.querySelector('[data-testid="en-save"]');
    if (root.ENTRY_SHEET.step !== 4 || acts.querySelector('[data-testid="en-reverse-on"]')) return;
    var box = document.createElement('label');
    box.className = 'en-f';
    box.style.cssText = 'order:-2;flex:1 0 100%;margin:0';
    var name = document.createElement('span');
    name.textContent = words('Reverse on (leave empty for none)');
    var date = document.createElement('input');
    date.type = 'date';
    date.setAttribute('data-cbsid', 'SCR022-I12');
    date.setAttribute('data-testid', 'en-reverse-on');
    date.setAttribute('data-cbdate', ''); /* the same date box as the journal's own date (ui-date-face.js): the day in the shop's words */
    date.setAttribute('value', mine().date);
    date.value = mine().date;
    var said = document.createElement('div');
    said.textContent = words(LATER);
    var show = function () {
      said.style.display = date.value ? '' : 'none';
      if (save) save.style.display = date.value ? 'none' : '';
    };
    date.onchange = date.oninput = function () { mine().date = date.value; show(); };
    box.appendChild(name);
    box.appendChild(date);
    box.appendChild(said);
    acts.appendChild(box);
    show();
  }

  /** the posted screen's way to put a paper on the entry: the Day book's own */
  function paper(acts, entryId) {
    if (!entryId || typeof bkAttachToEntry !== 'function') return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'en-btn';
    button.setAttribute('data-testid', 'en-journal-paper');
    button.setAttribute('data-cbsid', 'SCR022-U01-B06');
    button.textContent = words('Attach a paper');
    button.onclick = function () {
      bkAttachToEntry({ entry_id: entryId }).then(function (done) { if (done) toast(words('Paper attached.')); }, function (failure) { toast(bkWhy(failure, words('Could not attach the paper. The journal stays posted.'))); });
    };
    acts.insertBefore(button, acts.firstChild);
  }

  /* the paper chosen before posting: held for this sheet, sent through the Day book's own door once the entry is in the books */
  var chosen = { ref: null, file: null };
  function taken() { return chosen.ref === root.ENTRY_SHEET.ref ? chosen.file : null; }
  function choose(input) {
    chosen = { ref: root.ENTRY_SHEET.ref, file: (input.files && input.files[0]) || null };
    enPaint();
  }
  function chooser() {
    var file = taken();
    return '<label class="en-f"><span>' + esc(words('Attach a paper')) + '</span><input data-cbsid="SCR022-I05" data-testid="en-journal-paper-first" type="file" accept="image/*,application/pdf" onchange="CBJournalMore.choose(this)"></label>' +
      (file ? '<div class="en-why" data-testid="en-journal-paper-name">' + cbAttachClip({ count: 1 }) + ' ' + esc(file.name) + '</div>' : '') +
      '<div class="en-why" style="border:0">' + esc(words('The paper goes with the journal when it is posted here. It is not kept with a draft.')) + '</div>';
  }
  function send(file, entryId) {
    if (!entryId || typeof bkAttachToEntry !== 'function') return toast(words('The paper was not attached. Attach it once the journal is posted.'));
    bkAttachToEntry({ entry_id: entryId }, file).then(function (done) { if (done) toast(words('Paper attached.')); }, function (failure) { toast(bkWhy(failure, words('Could not attach the paper. The journal stays posted.'))); });
  }

  root.CBJournalMore = { LATER: LATER, fill: fill, ready: ready, decorate: decorate, reversal: reversal, paper: paper, chooser: chooser, choose: choose, taken: taken, send: send };
})(typeof window !== 'undefined' ? window : globalThis);
