/* app/place-newentry.js — NEW ENTRY, first version, the word "newentry": today's sheet with all of one kind's questions on one screen, the server's lines under them, one Save.
 * OWNS      the one-screen layout of the entry sheet (it wraps enOpen · enPaint · enPaint2 · enBack · enPaintTitle and watches the row of presses): "+ Entry" with nothing chosen opens the two-line journal, with the other kinds in one dropdown on the title line
 * CALLED BY accounts.html and finance.html (a written journal is always this one screen) · app/books-places.js (every other kind, only when the word "newentry" is on)
 * FLOW      enOpen(nothing, or only { after }) ──▶ the journal's two lines at once (Back still shows the kind grid)
 *           enOpen(only { kind, after }) or a kind from the grid or the dropdown ──▶ the sheet's own fields, all together ──▶ all answered: the sheet's preview ──▶ its Save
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
  /* the sheet's row of presses now watched */
  var watched = null;
  var title = root.enPaintTitle;
  /* the sheet was opened with nothing chosen: the dropdown of kinds stands on its title line */
  var direct = false;
  /* what the form held when its kind was chosen, to tell whether something was typed since */
  var picked = '';
  var out = 0; /* previews asked and not yet answered */
  var pause = null;
  if (typeof open !== 'function' || typeof paint !== 'function') return;

  /** a caller this layout serves: no preset, or one that names no more than the kind and what to do after */
  function serves(preset) {
    return Object.keys(preset || {}).every(function (key) { return key === 'kind' || key === 'after'; });
  }
  /** this layout serves the kind: a written journal always, any other kind for a caller it serves while the word is on */
  function ours() {
    return root.ENTRY_SHEET.ev.kind === 'journal' || (framed && (typeof placeOn !== 'function' || placeOn('newentry')));
  }
  /** a kind is chosen and the sheet is on its questions (not saved, refused or still reading) */
  function onQuestions() {
    return !!root.ENTRY_SHEET.ev && ours() && !root.ENTRY_SHEET.saved && !root.ENTRY_SHEET.denied && !root.ENTRY_SHEET.err && !!root.ENTRY_SHEET.events;
  }
  function answered() {
    return [1, 2, 3, 4].every(function (step) { return enStepReady(step); });
  }
  /** the server's answer under the questions, and the buttons; nothing is shown as checked before it is */
  function answerPaint() {
    var box = document.getElementById('enx_answer');
    if (!box) return;
    if (!fresh) root.ENTRY_SHEET.pv = null; /* an answer that lands after the form changed is not shown, and Save stays off */
    box.innerHTML = root.ENTRY_SHEET.pv || root.ENTRY_SHEET.pvBusy ? enPreviewHTML() : '<div class="en-why" data-testid="enx-wait">' + esc(waitWords()) + '</div>';
    /* the refusal under the date box was about the date it was asked for: once the whole entry has been asked, the answer below speaks */
    var under = document.getElementById('en_dateref');
    if (under && (root.ENTRY_SHEET.pv || root.ENTRY_SHEET.pvBusy)) under.innerHTML = '';
    enActs();
  }
  /** why nothing is checked yet and Save is off: a journal says what it still lacks */
  function waitWords() {
    if (root.ENTRY_SHEET.ev.kind !== 'journal') return tx('Answer the questions to see what goes into the books.');
    return journalWaits(String((root.ENTRY_SHEET.v || {}).narration || '').trim(), root.ENTRY_SHEET.lines || []);
  }
  /** nothing on an empty form; then what the two lines and the note still lack */
  function journalWaits(note, lines) {
    if (!note && !lines.some(function (line) { return line.code || line.amt; })) return '';
    if (typeof enSidesDiffer === 'function' && enSidesDiffer()) return tx('Debit and credit must be equal.');
    if (lines.filter(function (line) { return line.code && line.amt; }).length < 2) return tx('Choose an account and type an amount on two lines.'); /* sum-ok: a count of filled lines on the form, not money */
    return note ? '' : tx('Write what this journal is for.');
  }
  /** all the questions of the chosen kind, in the sheet's own order */
  function questionsPaint(body) {
    enPaintTitle();
    document.getElementById('en_dots').innerHTML = '';
    root.ENTRY_SHEET.step = 4;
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
  /** what was asked no longer fits the form. ENTRY_SHEET.seq is left alone: the date box's own check may be out, and it must still land */
  function drop() {
    fresh = false;
    root.ENTRY_SHEET.pv = null;
    root.ENTRY_SHEET.pvBusy = false;
    answerPaint();
  }
  /** a box is being typed in: the older lines go at once, and the server is asked again after a short pause */
  function typing() {
    if (!onQuestions()) return;
    drop();
    later();
  }
  /** ask after a pause in typing, by the same path as a box that is left; never while a request is out */
  function later() {
    if (typeof setTimeout !== 'function') return;
    clearTimeout(pause);
    pause = setTimeout(function () {
      if (out) return later();
      left();
    }, 700);
  }
  /** a box left as it was found sends no change: ask again for the lines that typing took away */
  function left() {
    if (onQuestions() && !fresh && !root.ENTRY_SHEET.pvBusy && answered()) enPreview();
  }
  root.enPreview = function () {
    fresh = true;
    out += 1; /* sum-ok: a count of previews on their way, not money */
    var done = function () { out -= 1; }; /* sum-ok: the same count of previews */
    return Promise.resolve(preview()).then(done, function (failure) { done(); throw failure; });
  };
  root.enOpen = function (preset) {
    framed = serves(preset);
    direct = !!root.CBTopRow && !(preset && (preset.kind || preset.v || preset.ref));
    var opened = open(preset);
    return direct ? Promise.resolve(opened).then(journalFirst) : opened;
  };
  /** nothing chosen: the two lines stand at once (a seat the server refuses keeps its refusal) */
  function journalFirst() {
    if (root.ENTRY_SHEET.events && !root.ENTRY_SHEET.ev && !root.ENTRY_SHEET.denied && !root.ENTRY_SHEET.err) choose('journal');
  }
  function choose(id) {
    root.enPick(id);
    picked = held();
  }
  /** what the chosen kind's form holds (a journal's lines stay in EN after another kind is chosen, so they count for a journal only) */
  function held() {
    var ev = root.ENTRY_SHEET.ev;
    return ev ? JSON.stringify([root.ENTRY_SHEET.v, ev.kind === 'journal' ? root.ENTRY_SHEET.lines : [], root.ENTRY_SHEET.items, !!root.ENTRY_SHEET.photo]) : '';
  }
  /** another kind from the dropdown: something typed is asked about before it goes */
  function change(key, id) {
    var go = function () { choose(id); };
    if (held() !== picked && root.CBUnsaved) return root.CBUnsaved.askDiscard(go, kindMenu);
    go();
  }
  /** the other kinds, under the headings of the kind grid; the journal first, so two lines can be come back to */
  function kinds() {
    var model = enGridModel(), list = model.last ? [[model.last.id, tx(model.last.label)]] : [];
    model.groups.forEach(function (group) {
      if (!model.by[group].length) return;
      list.push({ group: group ? tx(group) : tx('Your own journal') });
      model.by[group].forEach(function (entry) { list.push([entry.id, tx(entry.label)]); });
    });
    return list;
  }
  /** the dropdown on the sheet's title line; gone for a sheet opened at a kind, a saved one and a refused one */
  function kindMenu() {
    var close = document.querySelector('#entrysheet [data-testid="en-close"]');
    if (!close) return;
    var box = close.parentNode.querySelector('.enx-kind');
    if (!box) {
      box = document.createElement('div');
      box.className = 'enx-kind';
      close.parentNode.insertBefore(box, close);
      root.CBTopRow.bind(box, { pick: change, remove: function () {} });
    }
    var show = direct && !!root.ENTRY_SHEET.ev && !root.ENTRY_SHEET.saved && !root.ENTRY_SHEET.denied && !root.ENTRY_SHEET.err;
    box.innerHTML = show ? root.CBTopRow.html({ testid: 'enx-kind-row', menus: [{ key: 'enx_kind', label: tx('Kind'), value: root.ENTRY_SHEET.ev.id, options: kinds(), testid: 'enx-kind', plain: true }] }) : '';
  }
  if (typeof title === 'function') root.enPaintTitle = function () {
    title();
    if (root.CBTopRow) kindMenu();
  };
  /** the row of presses is mended whenever anything writes into it: the sheet's own presses, the journal's after them, a late answer. Watched, not wrapped: that name has one owner */
  function watchActs() {
    var row = document.getElementById('en_acts');
    var mend = function () { tuckReverse(); noBackOnTheLines(); };
    if (row && row !== watched && typeof MutationObserver === 'function') {
      watched = row;
      new MutationObserver(mend).observe(row, { childList: true, subtree: true });
    }
    mend();
  }
  /** "+ Entry" opened the two lines: there is nothing behind them, so no Back (the cross closes, and asks when something is typed) */
  function noBackOnTheLines() {
    if (!direct || !root.ENTRY_SHEET.ev || root.ENTRY_SHEET.ev.kind !== 'journal') return;
    var button = document.querySelector && document.querySelector('#en_acts [data-testid="en-back"]');
    if (button) button.remove();
  }
  /** "Reverse on" is rarely wanted: it stands small under "More", open while it holds a day */
  function tuckReverse() {
    var dateBox = document.querySelector && document.querySelector('#en_acts [data-testid="en-reverse-on"]');
    var label = dateBox && dateBox.closest && dateBox.closest('label');
    if (!label || label.parentNode.tagName === 'DETAILS') return;
    var more = document.createElement('details');
    var summary = document.createElement('summary');
    summary.textContent = tx('More');
    more.style.cssText = 'order:-2;flex:1 0 100%';
    more.open = !!dateBox.value;
    label.parentNode.insertBefore(more, label);
    more.appendChild(summary);
    more.appendChild(label);
  }
  root.enPaint = function () {
    var body = document.getElementById('en_body');
    if (!body || !onQuestions()) paint();
    else questionsPaint(body);
    watchActs();
  };
  root.enPaint2 = function () {
    if (!onQuestions()) paintPreview();
    else answerPaint();
    watchActs();
  };
  /* after another kind was chosen from the dropdown, Back returns to the two lines; a stepped form steps back to its first step before that */
  function cameFromTheLines() {
    if (!direct || !root.ENTRY_SHEET.ev || root.ENTRY_SHEET.ev.kind === 'journal' || root.ENTRY_SHEET.saved) return false;
    return onQuestions() || root.ENTRY_SHEET.step === enSteps()[1];
  }
  /* Back from the questions of a sheet opened another way goes to "What happened?": there are no steps between */
  root.enBack = function () {
    if (cameFromTheLines()) return change('', 'journal');
    if (!onQuestions()) return back();
    root.ENTRY_SHEET.ev = null;
    root.ENTRY_SHEET.step = 1;
    root.ENTRY_SHEET.pv = null;
    paint();
  };
})(window);
