/* app/place-newentry.js — NEW ENTRY, first version, the word "newentry": today's sheet with all of one kind's questions on one screen, the server's lines under them, one Save.
 * OWNS      the one-screen layout of the entry sheet (it wraps enOpen · enPaint · enPaint2 · enBack)
 * CALLED BY accounts.html and finance.html (a written journal is always this one screen) · app/books-places.js (every other kind, only when the word "newentry" is on)
 * FLOW      enOpen(nothing, or only { kind, after }) ──▶ the sheet's own kind grid ──▶ the sheet's own fields, all together ──▶ all answered: the sheet's preview ──▶ its Save
 *           Any preset with values or a reference (Bank, a credit or debit note) ──▶ today's steps, unchanged.
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 * ⭐ NO SECOND FORM AND NO RULE HERE: the fields, the line editor, the receipt photo, the preview, when Save is allowed and every answer to Save are app/cap-entry*.js's.
 */
'use strict';
(function (root) {
  if (root.CBNewEntry) return; /* the page and books-places may both ask for this file */
  root.CBNewEntry = true;
  var open = root.enOpen;
  var paint = root.enPaint;
  var paintPreview = root.enPaint2;
  var back = root.enBack;
  var framed = false;
  /* true only while what is shown, or on its way, was asked of the answers now on the form */
  var fresh = false;
  var preview = root.enPreview;
  if (typeof open !== 'function' || typeof paint !== 'function') return;

  /** a caller this layout serves: no preset, or one that names no more than the kind and what to do after */
  function serves(preset) {
    return Object.keys(preset || {}).every(function (key) { return key === 'kind' || key === 'after'; });
  }
  /** this layout serves the kind: a written journal always, any other kind for a caller it serves while the word is on */
  function ours() {
    return root.EN.ev.kind === 'journal' || (framed && (typeof placeOn !== 'function' || placeOn('newentry')));
  }
  /** a kind is chosen and the sheet is on its questions (not saved, refused or still reading) */
  function onQuestions() {
    return !!root.EN.ev && ours() && !root.EN.saved && !root.EN.denied && !root.EN.err && !!root.EN.events;
  }
  function answered() {
    return [1, 2, 3, 4].every(function (step) { return enStepReady(step); });
  }
  /** the server's answer under the questions, and the buttons; nothing is shown as checked before it is */
  function answerPaint() {
    var box = document.getElementById('enx_answer');
    if (!box) return;
    if (!fresh) root.EN.pv = null; /* an answer that lands after the form changed is not shown, and Save stays off */
    box.innerHTML = root.EN.pv || root.EN.pvBusy ? enPreviewHTML() : '<div class="en-why" data-testid="enx-wait">' + esc(tx('Answer the questions to see what goes into the books.')) + '</div>';
    /* the refusal under the date box was about the date it was asked for: once the whole entry has been asked, the answer below speaks */
    var under = document.getElementById('en_dateref');
    if (under && (root.EN.pv || root.EN.pvBusy)) under.innerHTML = '';
    enActs();
  }
  /** all the questions of the chosen kind, in the sheet's own order */
  function questionsPaint(body) {
    enPaintTitle();
    document.getElementById('en_dots').innerHTML = '';
    root.EN.step = 4;
    body.innerHTML = '<div class="enx" data-testid="enx"><div class="enx-ask">' + (typeof enJournalHTML === 'function' ? enJournalHTML : String)([2, 3].map(function (step) { return enFields(step).map(enFieldHTML).join(''); }).join('')) +
      '</div><div class="enx-answer" id="enx_answer" aria-live="polite"></div></div>';
    body.onchange = askAgain;
    if (!body.enxBound) { body.enxBound = true; body.addEventListener('input', typing); body.addEventListener('focusout', left); }
    /* a repaint can follow a line added or removed, or a new bank account put in a box: what is shown is asked again, never kept from before the change */
    askAgain();
  }
  /** an answer changed: ask the server again once everything it needs is there */
  function askAgain() {
    if (!onQuestions()) return;
    if (answered()) return enPreview();
    drop();
  }
  /** what was asked no longer fits the form. EN.seq is left alone: the date box's own check may be out, and it must still land */
  function drop() {
    fresh = false;
    root.EN.pv = null;
    root.EN.pvBusy = false;
    answerPaint();
  }
  /** a box is being typed in: the older lines go at once, not when the box is left */
  function typing() {
    if (onQuestions()) drop();
  }
  /** a box left as it was found sends no change: ask again for the lines that typing took away */
  function left() {
    if (onQuestions() && !fresh && !root.EN.pvBusy && answered()) enPreview();
  }
  root.enPreview = function () {
    fresh = true;
    return preview();
  };
  root.enOpen = function (preset) {
    framed = serves(preset);
    return open(preset);
  };
  root.enPaint = function () {
    var body = document.getElementById('en_body');
    if (!body || !onQuestions()) return paint();
    questionsPaint(body);
  };
  root.enPaint2 = function () {
    if (!onQuestions()) return paintPreview();
    answerPaint();
  };
  /* Back from the questions goes to "What happened?": there are no steps between */
  root.enBack = function () {
    if (!onQuestions()) return back();
    root.EN.ev = null;
    root.EN.step = 1;
    root.EN.pv = null;
    paint();
  };
})(window);
