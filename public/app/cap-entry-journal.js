/**
 * cap-entry-journal.js — ACC-676: "Save as draft" and "Send for approval" on the journal form (cap-entry.js, which may not grow).
 * OWNS      the two buttons in the entry sheet's button row, and the draft this open sheet has saved.
 * DECIDES   nothing: the server keeps the draft, checks it when it is sent, says who may approve it and posts it.
 * OWNER     cb-accounting
 * CARD      16-finance/cb-finance
 * RISK      money
 * ID        SCR022
 * CALLED BY public/accounts.html (script tag, after cap-entry.js, whose button row it adds to)
 * SWITCH    the server's: the draft list answering 404 (CB_JOURNALS off) or refusing leaves the sheet exactly as it was.
 * FLOW      the sheet's buttons are painted (enActs) → on a journal, ours are added → Save as draft: POST or PUT /api/books-actions/drafts → Send for approval: save, then …/send
 *           → a firm that may post, or a client with such a firm, waits for a second person; a client alone posts it (the answer says which).
 * REUSE     api() + EP (the page's one caller, which carries the acting headers) · CBBooksActing.body (the store id) · bkMoneyMinor · bkWhy.
 */
(function (root) {
  'use strict';
  /* the journal is one page: date, narration, lines, paper */
  var ORDER = ['date', 'narration', 'lines'];
  root.CBJournalSheet = {
    /** the fields of one step: what a later step would ask stands with the lines on the third, in ORDER */
    page: function (fields, step, stepOf) {
      return fields.filter(function (item) { var own = stepOf(item); return (own === 2 ? 3 : own) === step; })
        .sort(function (a, b) { return ORDER.indexOf(a.key) - ORDER.indexOf(b.key); });
    },
    /** whose books the journal goes into (a firm in a client's books) above the fields, the paper below */
    around: function (fields) {
      if (!root.enIsJournal()) return fields;
      var client = typeof CBBooksActing !== 'undefined' && CBBooksActing.isFirm() ? '<div class="en-why" data-testid="en-journal-client">' + esc(tx('Client')) + ': <b>' + esc(CBBooksActing.booksName()) + '</b></div>' : '';
      return client + fields + (typeof CBJournalMore !== 'undefined' ? CBJournalMore.chooser() : '');
    },
    /** opened from the journals list, the one way back (way-back.js) stands before Save and closing returns to the list; '' otherwise */
    back: function () {
      if (!root.enIsJournal() || typeof location === 'undefined' || !/[?&]back=journals/.test(location.search)) return '';
      return root.CBBack ? root.CBBack.out(tx('Manual journals'), 'enClose') : '';
    }
  };
  if (typeof root.enActs !== 'function' || typeof EP === 'undefined') return;
  Object.assign(EP, {
    booksDrafts: { m: 'GET', p: '/api/books-actions/drafts' },
    booksDraftNew: { m: 'POST', p: '/api/books-actions/drafts', idem: 'attempt' },
    booksDraftSave: { m: 'PUT', p: '/api/books-actions/drafts/:id' },
    booksDraftSend: { m: 'POST', p: '/api/books-actions/drafts/:id/send', idem: 'attempt' }
  });
  var on = null; /* null = not asked yet */
  var draft = { ref: null, id: null, at: null };
  var plainActs = root.enActs;

  function words(s) { return tx(s); }
  function more() { return root.CBJournalMore; }
  function isJournal() { return !!(ENTRY_SHEET.ev && ENTRY_SHEET.ev.kind === 'journal'); }
  function storeBody(fields) { return typeof CBBooksActing !== 'undefined' && CBBooksActing.current() ? CBBooksActing.body(fields) : fields; }

  /** a journal opened from a Suspense item names it (books-suspense-list.js bkSuspenseEnter); only for the sheet it was opened in */
  function clearing(body) { return isJournal() && ENTRY_SHEET.clears && ENTRY_SHEET.clears.ref === ENTRY_SHEET.ref ? Object.assign(body, { clears_suspense: ENTRY_SHEET.clears.no }) : body; }
  var plainBody = root.enBody;
  root.enBody = function () { return clearing(plainBody.apply(this, arguments)); };

  /** what is typed so far: an unfinished line goes with what it has */
  function typed() {
    var lines = ENTRY_SHEET.lines.filter(function (line) { return line.code || line.amt; }).map(function (line) {
      var out = { code: line.code };
      if (line.amt) out[line.side === 'cr' ? 'cr_minor' : 'dr_minor'] = bkMoneyMinor(line.amt);
      if (line.note && line.note.trim()) out.note = line.note.trim(); /* the line's description, as the posting sends it (cap-entry-preview.js) */
      return out;
    });
    return storeBody(clearing({ narration: ENTRY_SHEET.v.narration || '', date: ENTRY_SHEET.v.date || '', lines: lines }));
  }

  var last = null; /* what was last said, and about which typed lines */
  function tell(text, failed) {
    last = { of: JSON.stringify([ENTRY_SHEET.ref, typed()]), text: text, failed: failed };
    var at = document.getElementById('en_journal_said');
    if (!at) return;
    at.textContent = text;
    at.setAttribute('data-tone', failed ? 'error' : 'ok');
  }

  /** the one way a NEW draft is asked for. While no answer has come the first attempt is kept, and the next press repeats exactly that (same body, so the same once-only key)
   *  to learn the first draft's id; what is typed now is then saved over it. An answer under 500 ends the attempt. */
  async function newDraft(holder, body) {
    var first = holder.unanswered || body;
    var made;
    try {
      made = await api('booksDraftNew', { body: first });
    } catch (failure) {
      var lost = noAnswer(failure);
      holder.unanswered = lost ? first : null;
      throw lost ? Object.assign(new Error(words('It is not known whether the draft was kept. Press Save as draft again: it makes no second one.')), { unanswered: true }) : failure;
    }
    holder.unanswered = null;
    holder.id = made.draft_id;
    holder.at = made.updated_at;
    if (JSON.stringify(first) === JSON.stringify(body)) return made;
    return api('booksDraftSave', { params: { id: holder.id }, body: Object.assign({ updated_at: holder.at }, body) });
  }

  async function keepDraft() {
    if (draft.ref !== ENTRY_SHEET.ref) draft = { ref: ENTRY_SHEET.ref, id: null, at: null };
    var body = typed();
    var saved = draft.id ? await api('booksDraftSave', { params: { id: draft.id }, body: Object.assign({ updated_at: draft.at }, body) }) : await newDraft(draft, body);
    draft.id = saved.draft_id;
    draft.at = saved.updated_at;
    return saved;
  }

  async function saveDraft(button) {
    await bkOnce('journal-draft', button, async function () {
      try {
        await keepDraft();
        var both = more() ? await more().reversal() : false;
        tell(words(both ? 'Saved as two drafts: the journal and its reversal. Nothing is posted.' : 'Saved as a draft. Nothing is posted.'));
      } catch (failure) {
        tell(bkWhy(failure, words('Could not save the draft. Nothing was changed.')), true);
      }
    });
  }

  /** the sheet after a send: sent for approval, or already in the books */
  function showSent(made, both) {
    var posted = made.state === 'accepted';
    document.getElementById('en_body').innerHTML = '<h3 data-testid="en-journal-' + (posted ? 'posted' : 'sent') + '"><span class="en-ok">✓</span> ' + esc(words(posted ? 'Posted' : 'Sent for approval')) + '</h3><div class="en-why" style="border:0;margin-top:10px">' +
      esc(words(posted ? 'It is now in the books.' : 'Another person approves it. It is not posted until then.')) + '</div>' +
      (both ? '<div class="en-why" data-testid="en-journal-reversal" style="border:0">' + esc(words(more().LATER)) + '</div>' : '');
    document.getElementById('en_acts').innerHTML = '<button data-cbsid="SCR022-U01-B04" type="button" class="en-btn pri" data-testid="en-done" onclick="enClose()">' + esc(words('Done')) + '</button>';
    paperAfter(made, posted);
  }
  /** the paper chosen before posting goes with the posted entry; none chosen, the posted screen offers one */
  function paperAfter(made, posted) {
    var at = made.entry_id || (made.entry && made.entry.entry_id), held = more() && more().taken();
    if (posted && held) more().send(held, at); else if (posted && more()) more().paper(document.getElementById('en_acts'), at);
  }

  function mayBeSent() {
    return new Error(words('It may already be sent for approval. Look at the list before you enter it again.'));
  }

  /** asks for approval. The send is noted with the text it was sent with until an answer comes (sendOn drops the note on a refusal). */
  async function askSend(both) {
    draft.sending = { both: both, text: JSON.stringify(typed()) };
    var made = await api('booksDraftSend', { params: { id: draft.id }, body: storeBody({}) });
    draft = { ref: null, id: null, at: null };
    showSent(made, both);
  }

  /** keeps the journal, then sends it. After a send without answer a draft that is gone was sent (or removed): the same send, same once-only key, is repeated and the server's
   *  answer shown. Text changed since then is never claimed as sent. */
  async function keepThenSend() {
    var lost = draft.ref === ENTRY_SHEET.ref && draft.sending;
    try {
      await keepDraft();
    } catch (failure) {
      if (!lost || failure.status !== 404) throw failure;
      if (lost.text !== JSON.stringify(typed())) throw mayBeSent();
      draft.replaying = true;
      return askSend(lost.both);
    }
    var both = more() ? await more().reversal() : false; /* the second draft first: if it cannot be kept, nothing is sent */
    await askSend(both);
  }

  async function sendOn(button) {
    await bkOnce('journal-send', button, async function () {
      try {
        await keepThenSend();
      } catch (failure) {
        var said = draft.replaying ? mayBeSent() : failure; /* a repeated send that was refused: the draft is gone, so it is never called not sent */
        draft.replaying = false;
        if (!noAnswer(said)) draft.sending = null;
        tell(bkWhy(said, words('Could not send the journal. Nothing was posted.')), true);
      }
    });
  }

  function button(label, testid, primary, disabled, run) {
    var made = document.createElement('button');
    made.type = 'button';
    made.className = 'en-btn' + (primary ? ' pri' : '');
    made.setAttribute('data-testid', testid);
    made.textContent = words(label);
    made.disabled = disabled;
    made.onclick = function () { run(made); };
    return made;
  }

  function addButtons() {
    var acts = document.getElementById('en_acts');
    if (!on || !acts || !isJournal() || ENTRY_SHEET.step < 2 || acts.querySelector('[data-testid="en-draft"]')) return;
    addKeeping(acts);
    addSaid(acts);
  }

  function addKeeping(acts) {
    var save = acts.querySelector('[data-testid="en-save"]');
    var firm = typeof enActingAdviser === 'function' && enActingAdviser();
    acts.appendChild(button('Save as draft', 'en-draft', false, false, saveDraft));
    if (ENTRY_SHEET.step === 4) {
      acts.appendChild(button('Send for approval', 'en-send', firm, !enCanSave(), sendOn));
      if (firm && save) save.remove(); /* a firm's journal waits for a second person: one button says so */
    }
  }

  function addSaid(acts) {
    var said = document.createElement('div');
    said.id = 'en_journal_said';
    said.className = 'sub';
    said.setAttribute('role', 'status');
    said.style.cssText = 'order:-1;flex:1 0 100%';
    acts.appendChild(said);
    acts.style.flexWrap = 'wrap';
    [].forEach.call(acts.querySelectorAll('button'), function (one) { one.style.whiteSpace = 'nowrap'; });
    if (more()) more().decorate(acts);
    if (last && last.of === JSON.stringify([ENTRY_SHEET.ref, typed()])) tell(last.text, last.failed); /* the preview redraws the buttons when it arrives: what was said about these lines stays said */
  }

  /* what cap-journal-more.js works with: the one draft of the open sheet */
  root.CBJournalDraft = {
    typed: typed,
    tell: tell,
    create: newDraft,
    hold: function (id, at) { draft = { ref: ENTRY_SHEET.ref, id: id, at: at }; }
  };

  root.enActs = function () {
    plainActs.apply(this, arguments);
    if (!isJournal()) return;
    if (on === null) {
      on = false;
      api('booksDrafts', { query: { limit: 1 } }).then(function () { on = true; addButtons(); if (more()) more().ready(); }, function (failure) { on = false; if (failure.status !== 404 && failure.status !== 403) toast(cbRefusalSaid(failure, words('Could not be read'))); /* 404 · 403 = switched off or not this seat: the sheet stays as it was */ });
      return;
    }
    addButtons();
  };
})(typeof window !== 'undefined' ? window : globalThis);
