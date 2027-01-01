/* cap-entry-preview.js — ＋ ENTRY: the preview round trip (ask the server to preview the journal, read its answer, check the date).
 * OWNS      the refusal and warning lists with their fix buttons (enRefusalHTML · enWarnHTML, moved from cap-entry.js 20 Nov, file-size ratchet) · the field's label and value (enFieldLabel, enValueOf) · the question before a debit note (enAskWords, enAsk) · the preview body (enBody) · the server's refusals and warnings as the sheet shows them (enWords, enSeen) · enPreview, enPaint2, enCheckDate, enFixGo; moved out of cap-entry.js (2026-11-17, size ratchet; behaviour unchanged)
 * CALLED BY accounts.html and finance.html (<script src>, after cap-entry.js: it reads ENTRY_SHEET and the en* painters declared there) · cap-entry.js (enNext, enPick, enSave call enPreview; enSaveWrite calls enSavedFollowUp once the server has answered)
 * FLOW      a field changes → enPreview → enBody → enAsk (POST /api/books/preview) → enSeen → enPaint2 draws step 4; Save (cap-entry.js) is enabled only when the server said balanced and refused nothing
 * CARD      16-finance/manual-entry
 * THE PAGE HOLDS NO RULES AND COMPUTES NO MONEY: every figure, refusal and warning is the server's.
 */
/** what the sheet holds for a field now ('' when nothing yet) */
function enValueOf(key) {
  return ENTRY_SHEET.v[key] == null ? '' : ENTRY_SHEET.v[key];
}
/** the label a field is asked with: its own, the shared one, or the plain word for its kind (the key when none) */
function enFieldLabel(field) {
  var k = field.key;
  return tx(
        field.label ||
          EN_LABEL[k] ||
          {
            party: 'Who',
            ledger: 'Which ledger',
            bank: 'Which bank',
            asset_class: 'What kind',
            loan: 'Which loan',
            amount: 'How much',
            date: 'Date',
            paid_by: 'Paid by',
            doc_no: 'Bill / receipt no.',
            photo: 'Photo of the paper',
            narration: 'Note',
            text: k
          }[field.kind] ||
          k
      );
}
/** the preview's party line: books-manual preview names it `party` (the id) and its golden type is personal */
function enPartyLine() {
  return ((ENTRY_SHEET.pv && ENTRY_SHEET.pv.lines) || []).filter(function (line) {
    return (line.party || line.party_id || line.type === 'personal') && Number(line.dr_minor) > 0;
  })[0];
}
/**
 * R106: the question before a debit note is saved — the party line of the SERVER's preview (its dr_minor is the note's ₹; never summed here), the bill
 * and the supplier as the row names them. null when this event does not ask.
 */
function enAskWords() {
  var question = ENTRY_SHEET.ev && EN_ASK[ENTRY_SHEET.ev.kind];
  if (!question) return null;
  var partyLine = enPartyLine();
  var amount = partyLine ? bkMoney(partyLine.dr_minor, ENTRY_SHEET.pv.currency) : tx('this difference'),
    supplierName = (typeof bkPartyLabel === 'function' ? bkPartyLabel(ENTRY_SHEET.v.supplier || ENTRY_SHEET.v.party, '') : '') || tx('the supplier');
  return {
    title: txf(question.title, { amt: amount, ref: ENTRY_SHEET.v.against_ref || '', who: supplierName }),
    body: esc(txf(question.body, { amt: amount, who: supplierName })),
    yes: tx(question.yes),
    danger: false
  };
}

/** the question before saving a bill the server says seems duplicated; null when it says nothing of the kind */
function enDoubledAsk() {
  var said = ((ENTRY_SHEET.pv && ENTRY_SHEET.pv.warnings) || []).filter(function (item) { return /^Seems duplicated/.test(item.message); })[0];
  return said ? enDoubledQuestion(said.message) : null;
}
/** the one question both doors for a supplier's bill ask (the entry sheet and the New bill form): the server's words, "Open the first one", and the two answers */
function enDoubledQuestion(words) {
  return {
    title: tx('This seems duplicated.'),
    body: esc(words) + '<div style="margin-top:10px"><button data-cbsid="CMP005" type="button" class="btn" data-testid="en-dup-open" onclick="enOpenFirst(this)">' + esc(tx('Open the first one')) + '</button></div>',
    yes: tx('It is another bill, save it'),
    danger: false
  };
}
/** the questions before a save, in turn: a bill that seems duplicated, then the money promise (R106: asked first, inside the busy guard, so a second press while a
 *  question is open is dropped) or an adviser's post; false = the person answered No, and the sheet stays open with everything typed */
async function enSaveAgreed() {
  var doubled = enDoubledAsk();
  var goOn = !doubled || typeof CBAction === 'undefined' || (await CBAction.ask(doubled)) === true;
  var question = goOn ? enAskWords() || (enActingAdviser() && CBBooksActing.posts() ? CBBooksActing.postAsk(ENTRY_SHEET.pv) : null) : null;
  return goOn && (!question || typeof CBAction === 'undefined' || (await CBAction.ask(question)) === true);
}
/** leave the new bill unsaved and go to the supplier's bills */
function enOpenFirst(node) {
  var no = node.ownerDocument.querySelector('[data-testid="confirm-cancel"]'); /* the question on screen: this file draws no box of its own */
  if (no) no.click();
  enClose();
  if (node.ownerDocument.querySelector('[data-testid="books-doc"]') && typeof closeModal === 'function') closeModal(); /* asked from the New bill form: that form goes too */
  if (typeof bkTab === 'function') bkTab('dues');
}

/* ── the server's journal ── */
/* the app's api() refuses a second POST to the same route while one is out, so the page asks one preview at a time and the newest answer wins (ENTRY_SHEET.seq) */
function enAsk(body) {
  var queued = (ENTRY_SHEET.q || Promise.resolve()).then(function () { return enRead(body); }); /* ENTRY_SHEET.q never rejects (enSettled), so a failed ask never blocks the next one */
  ENTRY_SHEET.q = enSettled(queued);
  return queued;
}
/** the one preview read (its failure goes to the asker: enPreview and enCheckDate paint it) */
function enRead(body) { return api('booksPreview', { body: body }); }
/** the queue only waits for a turn: the asker (enPreview, enCheckDate) paints the failure of its own ask */
function enSettled(ask) { return ask.then(null, function () { return null; }); }
/** the keys of this event's money boxes: the plain `amount` plus every field the server declares kind 'amount' (a pay run's gross, withheld, super) */
function enMoneyKeys() {
  return ['amount'].concat((ENTRY_SHEET.ev.fields || []).filter(function (field) { return field.kind === 'amount' && field.key !== 'amount'; }).map(function (field) { return field.key; }));
}
/** the POST body for preview and save: the typed fields, with every money box parsed to minor units */
function enBody() {
  /* the sheet's ONE client_ref (bkRef, minted at open) rides the preview too: the server's debit/credit-note preview refuses a call without it, and the save sends the same one */
  var previewBody = { event: ENTRY_SHEET.ev.kind || ENTRY_SHEET.ev.id, client_ref: ENTRY_SHEET.ref };
  Object.keys(ENTRY_SHEET.v).forEach(function (item) {
    if (ENTRY_SHEET.v[item] !== '' && ENTRY_SHEET.v[item] != null) previewBody[item] = ENTRY_SHEET.v[item];
  });
  enMoneyKeys().forEach(function (key) {
    /* every money box (amount, and a pay run's gross, withheld, super) leaves as minor units through the ONE reader, never as typed text: the server refuses text (majorOnly) */
    if (ENTRY_SHEET.v[key] != null && ENTRY_SHEET.v[key] !== '') {
      previewBody[key + '_minor'] = bkMoneyMinor(ENTRY_SHEET.v[key]);
      delete previewBody[key];
    }
  });
  if (ENTRY_SHEET.ev.kind === 'journal')
    previewBody.lines = ENTRY_SHEET.lines.map(function (item) {
      var journalLine = { code: item.code };
      journalLine[item.side === 'cr' ? 'cr_minor' : 'dr_minor'] = bkMoneyMinor(item.amt);
      if (item.note && item.note.trim()) journalLine.note = item.note.trim();
      return journalLine;
    });
  else if (ENTRY_SHEET.items.length) previewBody.lines = enItemsBody(); /* R106: the item lines, as typed */
  return previewBody;
}
/** the button back to the form that goes with one refusal: another date for a locked period, the box the server says it lacks, else the first step */
function enFixOf(firstCode, index, dateStep, needs) {
  if (firstCode === 'PERIOD_LOCKED') return { label: tx('Pick another date'), step: dateStep || 3, focus: 'date' };
  if (index === 0 && needs && enFieldStep(needs)) return { label: tx('Add it'), step: enFieldStep(needs), focus: needs }; /* C-F-06: the server names the box it lacks; the button goes to that box */
  return { label: tx('Change it'), step: enSteps()[1] };
}
/** the server's refusals are plain sentences (and `code` for the first); give each a button back to the form. Nothing here decides anything. */
function enWords(list, code, dateStep, needs) {
  return (list || []).map(function (item, index) {
    var firstCode = index === 0 && code ? code : null,
      msg = typeof item === 'object' && item ? item.message : item;
    return { code: firstCode || (typeof item === 'object' && item && item.code) || 'R' + index, message: String(msg), fix: enFixOf(firstCode, index, dateStep, needs) };
  });
}
/** the step a field of the open event sits on (0 when this event has no such field) */
function enFieldStep(key) {
  for (var step = 1; step <= 4; step++)
    if (enFields(step).some(function (item) { return item.key === key; })) return step;
  return 0;
}
/** the preview answer reduced to what the sheet compares and saves against */
function enSeen(reply) {
  reply = reply || {};
  return {
    balanced: reply.balanced === true,
    voucher: reply.voucher ? { series: reply.voucher.series, kind: reply.voucher.type } : null,
    narration: (ENTRY_SHEET.v && ENTRY_SHEET.v.narration) || '' /* the API's preview echoes no note and no currency: the note is the one the person typed */,
    lines: (reply.lines || []).map(function (item) {
      return Object.assign({}, item, { name: item.ledger || item.name });
    }),
    refusals: enWords(typeof CBBooksActing !== 'undefined' ? CBBooksActing.refusals(reply.refusals) : reply.refusals, reply.code, null, reply.needs),
    warnings: enWords(reply.flags || reply.warnings, null).map(function (item, index) {
      return Object.assign(item, { code: 'FLAG' + index });
    })
  };
}
/** ask the server to preview the journal for the typed fields; a later call supersedes an earlier one */
async function enPreview() {
  var ticket = ++ENTRY_SHEET.seq;
  ENTRY_SHEET.pvBusy = true;
  ENTRY_SHEET.err = null;
  enPaint2();
  try {
    var seen = await enAsk(enBody());
    if (ticket !== ENTRY_SHEET.seq) return;
    ENTRY_SHEET.pv = enSeen(seen);
  } catch (e) {
    if (ticket !== ENTRY_SHEET.seq) return;
    ENTRY_SHEET.pv = {
      balanced: false,
      refusals: [{ code: 'READ', message: bkWhy(e, tx('Could not check this entry')), fix: { label: tx('Try again'), retry: true } }],
      lines: []
    };
  }
  ENTRY_SHEET.pvBusy = false;
  enPaint2();
}
function enPaint2() {
  var node = document.getElementById('en_body');
  if (!node) return;
  if (ENTRY_SHEET.step === 4) {
    node.innerHTML = '<h3 data-testid="en-step-4">' + esc(tx(enStepWord(4))) + '</h3>' + enPreviewHTML();
    enActs();
  }
}
/* a locked month is refused the moment the date is picked: the server's answer, shown under the date */
async function enCheckDate() {
  var ticket = ++ENTRY_SHEET.seq,
    typedDate = ENTRY_SHEET.v.date;
  ENTRY_SHEET.dateRef = null;
  if (!ENTRY_SHEET.ev || !typedDate) return;
  /* the server has no date-only question: it is asked with what is filled in so far, and only its "month is locked" answer is read here */
  try {
    var answer = await enAsk(enBody());
    if (ticket !== ENTRY_SHEET.seq) return;
    ENTRY_SHEET.dateRef = answer && answer.code === 'PERIOD_LOCKED' ? enWords(answer.refusals, answer.code).slice(0, 1) : [];
  } catch (e) {
    if (ticket !== ENTRY_SHEET.seq) return;
    ENTRY_SHEET.dateRef = [{ code: 'READ', message: bkWhy(e, tx('Could not check this date')), fix: { label: tx('Try again'), retry: true } }];
  }
  var el = document.getElementById('en_dateref');
  if (el) el.innerHTML = enRefusalHTML(ENTRY_SHEET.dateRef);
  var node = document.getElementById('en_next');
  if (node) node.disabled = !enStepReady(ENTRY_SHEET.step);
}
/** run the fix a warning or refusal offers (retry, go to a step or field) */
function enFixGo(index, listKey) {
  var list = listKey === 'date' ? ENTRY_SHEET.dateRef : ENTRY_SHEET.pv && ENTRY_SHEET.pv[listKey];
  var item = list && list[index];
  var node = (item && item.fix) || {};
  if (node.retry) {
    if (ENTRY_SHEET.step === 4) return enPreview();
    return enCheckDate();
  }
  ENTRY_SHEET.pv = null;
  ENTRY_SHEET.step = Number(node.step || 3);
  enPaint();
  if (node.focus) enFocusField(node.focus);
}
/** puts the cursor in the form box a fix points at, when it is on the sheet */
function enFocusField(key) {
  var box = document.querySelector('[data-testid="en-f-' + key + '"]');
  if (box) box.focus();
}
/* every refusal and every warning carries a button that takes the person to the fix */
function enRefusalHTML(list, listKey) {
  listKey = listKey || 'date';
  return (list || [])
    .map(function (refusal, index) {
      return (
        '<div class="en-bad" data-testid="en-refusal-' +
        esc(refusal.code || index) +
        '">' +
        esc(refusal.message) +
        '<button data-cbsid="SCR022-B05" type="button" data-testid="en-fix-' +
        esc(refusal.code || index) +
        '" onclick="enFixGo(' +
        index +
        ",'" +
        listKey +
        '\')">' +
        esc((refusal.fix && refusal.fix.label) || tx('Change it')) +
        '</button></div>'
      );
    })
    .join('');
}
/** the server's warnings and refusals as a list, each with its fix button */
function enWarnHTML(list) {
  return (list || [])
    .map(function (x, index) {
      return (
        '<div class="en-warn" data-testid="en-warning-' +
        esc(x.code || index) +
        '">' +
        esc(x.message) +
        '<button data-cbsid="SCR022-B06" type="button" data-testid="en-wfix-' +
        esc(x.code || index) +
        '" onclick="enFixGo(' +
        index +
        ",'warnings')\">" +
        esc((x.fix && x.fix.label) || tx('Change it')) +
        '</button></div>'
      );
    })
    .join('');
}
/** the Paid by pick for a field, and the cheque number and date it asks for when the answer is cheque (wrap puts the label round the control) */
function enPaidByField(field, controlId, value, wrap) { /* unsaved-popup-in: public/app/cap-entry.js::enShowDialog (this field sits in the entry sheet, a native dialog[data-pop] whose Esc, X, Back and reload ask through sheet-dialog.js) */
  var methods = field.options && field.options.length ? enOptions(field) : enPaidByFallback();
  var cheque = value === 'cheque';
  return (
    wrap(enSelect(controlId, methods, value, "enSet('paid_by',this.value);enPaintKeep()")) +
    (cheque
      ? '<label class="en-f"><span>' +
        esc(tx('Cheque no.')) +
        '</span><input data-cbsid="SCR022-I03" data-testid="en-f-cheque_no" value="' +
        esc(ENTRY_SHEET.v.cheque_no || '') +
        '" oninput="enSet(\'cheque_no\',this.value)"></label><label class="en-f"><span>' +
        esc(tx('Cheque date')) + /* unsaved-blur-ok: books-entry-sheet */
        '</span><input data-cbsid="SCR022-I04" data-testid="en-f-cheque_date" type="date" data-cbdate value="' +
        esc(ENTRY_SHEET.v.cheque_date || '') +
        '" onchange="enSet(\'cheque_date\',this.value)"></label>'
      : '')
  );
}
/** the two fields a server-driven sheet may ask beyond the plain ones: a pasted table (kind paste) and a day (kind day) */
function enTypedField(field, controlId, value, onChange, wrap) {
  if (field.kind === 'paste')
    return wrap('<textarea data-cbsid="SCR022-I09" data-testid="' + controlId + '" rows="7" placeholder="' + esc(tx('Name, Gross, Withheld, Super: paste the rows from your payroll tool')) + '" oninput="' + onChange + '">' + esc(value) + '</textarea>');
  return wrap('<input data-cbsid="CMP040-I01" data-testid="' + controlId + '" type="date" data-cbdate value="' + esc(value) + '" onchange="' + onChange + '">');
}
/** after the server answered: a held or a posted entry is told (a prepared one waits) */
function enSavedFollowUp() {
  if (ENTRY_SHEET.saved.state === 'waiting_accept' && ENTRY_SHEET.saved.action_id && !ENTRY_SHEET.saved.entry_no) enSavedHeld(ENTRY_SHEET.saved);
  else if (!ENTRY_SHEET.saved.prepared || ENTRY_SHEET.saved.posted) enSavedTell(ENTRY_SHEET.saved);
}
