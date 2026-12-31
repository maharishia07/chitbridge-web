/**
 * sheet-dialog.js - THE KEYBOARD CONTRACT OF A NATIVE <dialog class="sheet"> (WAI-ARIA APG modal dialog + our keyboard rules 1b 2c 4 5 8).
 * The small apps (Catalogue, CRM, Employees, Finance, Tasks) each draw their sheet into a native <dialog class="sheet"> and open it with showModal(). The browser already
 * gives Escape, a Tab that stays inside and a focus return; this adds what it does not: a first focus on a field, a focus return that survives a repaint, Enter that saves,
 * a save with a missing field that says which one, and Esc that asks before it throws away what was typed. One document-level listener set, so a page needs no code of its own.
 *
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      1b  a sheet opens with the focus on [autofocus], else its first field, else its first action - never the corner Close (X).
 *           2c  a sheet closes with the focus back on the control that opened it (looked up again by id or code when a repaint replaced it).
 *           4   Enter in a one-line field presses the sheet's save button: the button marked data-sheet-save (a textarea keeps its Enter; a <form> keeps its own).
 *           5   the save button (data-sheet-save) with a [required] field empty does not run: the focus goes to the first empty field, marked aria-invalid, with its sentence
 *               in the line under it (aria-describedby) through ui.field.error; the sentence is the field's data-required-msg, else "Required".
 *           8   Escape on a sheet whose fields moved from what was painted asks "Unsaved changes ... Discard / Stay" (CBConfirm; CBUnsaved.domDirty is the test); no moved field, no question. The corner X, a click on the backdrop, the browser Back and a refresh ask the same way (an untouched popup + Back just closes it and keeps the page, 14 Dec row 25) (UNSAVED-LEAVE-1, 15 Dec; the red test is e2e/walk-leave-sweep.cjs); CBSheetPop.set names a small page's popup from modal(html, wide, {pop}).
 * CALLED BY catalogue.html, crm.html, employees.html, finance.html, tasks.html (one script tag, after accounts-shell.js and ui-field.js). A sheet with no data-sheet-save and no [required] gets 1b 2c 8 only.
 * FLOW      UX-6 (14 Nov 2026), docs PM/PROOF-RUNS/sit-grund-2026-11-14/FAILS.md. Pairs with sheet-keys.js (the same contract for a sheet drawn into a host div, shop.html).
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var SHEET = 'dialog.sheet,dialog[data-pop]';
  var FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color]),textarea,select';
  var ACTION = 'button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  var CLOSE_WORDS = /close|✕|×/i;
  var ONE_LINE = /^(text|search|email|tel|url|number|password)$/i;
  var opener = null;
  var repaintWatch = null;
  var confirmed = false;

  /** the words the page gave for this control, so it can be found again after a repaint */
  function describe(node) { return { node: node, id: node.id || '', code: node.getAttribute('data-cbsid') || '' }; }
  /** is this node really on screen (a hidden or collapsed control is no target) */
  function shown(node) { return !!node && node.isConnected && node.getClientRects().length > 0; }
  /** the opener, or what replaced it: the same id, else the first control with the same register code */
  function findOpener(saved) {
    if (!saved) return null;
    if (shown(saved.node)) return saved.node;
    var byId = saved.id ? document.getElementById(saved.id) : null;
    if (shown(byId)) return byId;
    var byCode = saved.code ? document.querySelector('[data-cbsid="' + saved.code + '"]') : null;
    return shown(byCode) ? byCode : null;
  }
  /** remember the last control outside every dialog that took the focus or a click: that is who opens the next sheet */
  function trackOpener(event) {
    var node = event.target;
    if (!node || node.nodeType !== 1 || node === document.body || node.closest('dialog')) return;
    opener = describe(node.closest('button,a,[role=button],[tabindex]') || node);
  }
  /** a control that only closes the sheet (the corner X) */
  function isCloser(node) { return node.classList.contains('mx') || CLOSE_WORDS.test(String(node.getAttribute('aria-label') || node.textContent || '')); }
  /** the first field a person can type in, or null */
  function firstFieldOf(dialog) {
    return Array.prototype.filter.call(dialog.querySelectorAll(FIELD), function (node) {
      return shown(node) && !node.readOnly && !node.disabled;
    })[0] || null;
  }
  /** 1b: where a new sheet puts the focus - [autofocus], else the first field, else the first action that is not the X */
  function firstTarget(dialog) {
    var mark = dialog.querySelector('[autofocus]');
    if (shown(mark)) return mark;
    var fields = Array.prototype.filter.call(dialog.querySelectorAll(FIELD), function (node) {
      return shown(node) && !node.readOnly && !node.disabled;
    });
    if (fields.length) return fields[0];
    var actions = Array.prototype.filter.call(dialog.querySelectorAll(ACTION), function (node) {
      return shown(node) && !isCloser(node);
    });
    return actions[0] || null;
  }
  /** the page already put the focus where it wants it: on a field, or (for a question with no field) on its own primary button; the X never counts */
  function pageChoseFocus(dialog, active) {
    if (!active || !dialog.contains(active) || active === dialog) return false;
    if (active.matches(FIELD)) return true;
    return active.matches(ACTION) && !isCloser(active) && !firstFieldOf(dialog);
  }
  /** 1b: move the focus unless the page already chose it */
  function placeFocus(dialog) {
    if (pageChoseFocus(dialog, document.activeElement)) return;
    var target = firstTarget(dialog);
    if (target) target.focus();
  }
  /** a sheet drawn again while open loses its focus to the page: bring it back to the first target; focus still inside is never touched */
  function watchRepaint(dialog) {
    if (repaintWatch) repaintWatch.disconnect();
    repaintWatch = new MutationObserver(function () {
      var active = document.activeElement;
      if (!active || active === document.body || active === dialog) placeFocus(dialog);
    });
    repaintWatch.observe(dialog, { childList: true });
  }
  /** a sheet went from closed to open */
  function onOpened(dialog) {
    dialog._cbHref = root.location.href; /* where the page stood when it opened: a Back that closes it puts the page back here */
    dialog.__opener = opener; dialog._cbWas = dialog._cbKeys = null; /* one dialog element is reused (CBConfirm): what an earlier opening touched is not this one's */
    placeFocus(dialog);
    watchRepaint(dialog);
  }
  /** 2c: put the focus back on the opener when the browser's own return found nothing (the page repainted the opener, or closed through a handler) */
  function giveBack(dialog) {
    var active = document.activeElement;
    if (active && active !== document.body && !dialog.contains(active)) return;
    var back = findOpener(dialog.__opener);
    if (back) back.focus();
  }
  /** a sheet went from open to closed */
  function onClosed(dialog) {
    if (repaintWatch) repaintWatch.disconnect();
    repaintWatch = null;
    giveBack(dialog);
    setTimeout(function () {
      giveBack(dialog);
    }, 0);
  }
  /** the open attribute of any sheet changed */
  function onOpenChange(records) {
    records.forEach(function (record) {
      var dialog = record.target;
      if (!dialog.matches || !dialog.matches(SHEET)) return;
      if (dialog.hasAttribute('open') && record.oldValue === null) onOpened(dialog);
      else if (!dialog.hasAttribute('open') && record.oldValue !== null) onClosed(dialog);
    });
  }

  /** the sentence for a missing field: the page's own (data-required-msg), else the catalogue's "Required" */
  function missingWords(field) {
    var own = field.getAttribute('data-required-msg');
    if (own) return own;
    return typeof tx === 'function' ? tx('Required') : 'Required';
  }
  /** has the person left this required field empty (a tick box that must be ticked counts) */
  function isEmpty(field) {
    /* EL-19 M14: a radio group is answered when ANY radio of its name is ticked */
    if (field.type === 'radio' && field.name) return !(field.closest('dialog, form') || document).querySelector('input[type=radio][name="' + String(field.name).replace(/["\\]/g, '') + '"]:checked');
    if (field.type === 'checkbox' || field.type === 'radio') return !field.checked;
    return !String(field.value || '').trim();
  }
  /** the first required, visible, enabled field of the sheet that is still empty */
  function firstMissing(dialog) {
    var required = Array.prototype.slice.call(dialog.querySelectorAll('[required]'));
    return required.filter(function (field) {
      return shown(field) && !field.disabled && isEmpty(field);
    })[0] || null;
  }
  /** 5: say which field is missing in the library's way (aria-invalid, the line under it, aria-describedby) and put the focus there */
  function refuse(field) {
    if (root.ui && root.ui.field && root.ui.field.error) root.ui.field.error(field, missingWords(field));
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }
  /** 5b: a refusal of the whole form stands in the sheet's foot, above its buttons, always in view; the field it is about (when known) is marked, its folded part opened, the cursor put there.
   * node: the form's own role="alert" line, moved there once. field: an element or null. */
  function standInFoot(node, field) {
    var dialog = node.closest ? node.closest('dialog, #modalhost') : null, foot = dialog && dialog.querySelector('.mfoot');
    if (!foot) return;
    if (node.parentNode !== foot) foot.insertBefore(node, foot.firstChild);
    dialog.querySelectorAll('[aria-invalid="true"]').forEach(function (marked) { marked.removeAttribute('aria-invalid'); });
    if (!field) return;
    var fold = field.closest('details');
    if (fold) fold.open = true;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }
  /** 5: the save button pressed with a required field empty does not run */
  function onSavePress(event) {
    var button = event.target.closest ? event.target.closest('[data-sheet-save]') : null, dialog = button && button.closest(SHEET);
    if (!dialog) return;
    var missing = firstMissing(dialog);
    if (!missing) { dialog._cbWas = dialog._cbKeys = null; return; } /* saving: what was chosen is the saved state */
    event.preventDefault(); event.stopImmediatePropagation(); refuse(missing);
  }
  /** a field marked invalid is typed in: the mark and its line go away */
  function onType(event) {
    var field = event.target, sheet = field.closest && field.closest('dialog');
    if (sheet) { sheet._cbTouched = true; touchKey(sheet, field, event.isTrusted); }
    if (!field.matches || field.getAttribute('aria-invalid') !== 'true' || !field.closest(SHEET)) return;
    if (root.ui && root.ui.field && root.ui.field.error) root.ui.field.error(field, null);
    field.removeAttribute('aria-invalid');
  }

  /** 4: a bare Enter key (no Shift, Ctrl, Alt or Meta, not part of an input-method composition, nobody has handled it yet) */
  function isPlainEnter(event) {
    var plain = !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;
    return event.key === 'Enter' && plain && !event.isComposing && !event.defaultPrevented;
  }
  /** 4: a one-line field whose Enter is ours: not a textarea, select or button, and not a <form> that has its own submit button */
  function isOneLineField(field) { return field.tagName === 'INPUT' && ONE_LINE.test(field.type) && !(field.form && field.form.querySelector('[type=submit]')); }
  /** 4: Enter in a one-line field of a sheet presses its save button */
  function onEnter(event) {
    var field = event.target;
    var dialog = isPlainEnter(event) && field.closest ? field.closest(SHEET) : null;
    if (!dialog || !isOneLineField(field)) return;
    var save = dialog.querySelector('[data-sheet-save]:not([disabled])');
    if (!save || !shown(save)) return;
    event.preventDefault();
    save.click();
  }

  /** 8: leave the sheet after the person agreed to throw away what was typed (the page's own cancel handler runs, so its clean-up runs too) */
  function discard(dialog) {
    confirmed = true;
    var cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    confirmed = false;
    if (!cancel.defaultPrevented && dialog.open) dialog.close();
  }
  /** 8: the question, in the words CBUnsaved already uses; its Cancel button reads Stay */
  function askDiscard(dialog) {
    CBConfirm(
      tx('Unsaved changes'),
      '<p style="margin:0">' + (typeof esc === 'function' ? esc(tx('What you typed here is not saved. Discard it?')) : tx('What you typed here is not saved. Discard it?')) + '</p>',
      tx('Discard'),
      function () {
        discard(dialog);
      },
      true
    );
    var stay = document.querySelector('#cb_confirm [data-testid="confirm-cancel"]');
    if (stay) stay.textContent = tx('Stay');
  }
  /** 8: a question (CBConfirm) holding a typed box: the first way out other than its own buttons stays open and says so; the next one closes it as No (the question cannot ask itself, it would replace the box the person typed in) */
  function holdTyped(event, dialog) {
    if (!hasMoved(dialog) || dialog._cbHinted) return false;
    dialog._cbHinted = true; event.preventDefault(); event.stopImmediatePropagation();
    var line = dialog.querySelector('[data-testid="confirm-typed"]') || dialog.querySelector('form').insertBefore(document.createElement('p'), dialog.querySelector('form').lastElementChild);
    line.setAttribute('data-testid', 'confirm-typed'); line.setAttribute('role', 'alert'); line.style.margin = '0'; line.textContent = tx('What you typed here is not kept if this closes. Press Cancel to close it, or keep typing.'); return true;
  }
  /** 8: has a field of this sheet moved from what was painted (the same test CBUnsaved gives every small app), AND has the person typed or chosen in it: a value the page's own script filled in after painting (a prefilled amount) is not typed words */
  function hasMoved(dialog) { if (typeof dialog._cbMoved === 'function') return dialog._cbMoved(); /* a popup that holds answers no box shows (hidden fields) says itself */ return !!dialog._cbTouched && !!root.CBUnsaved && (root.CBUnsaved.domDirty(dialog) || choiceMoved(dialog)); }
  /** UNS-REAL-6: a sheet that repaints on a choice (bank Add missing) paints the chosen option as its default, so domDirty reads clean: a field touched by the person is also measured against the value it had before they first reached it (_cbWas, taken on focus / press / key, kept per sheet, cleared on Save and on close) */
  function keyOf(field) { var d = field.closest && field.closest('dialog'); return (field.getAttribute && (field.getAttribute('data-testid') || field.name || field.id)) || (d ? '#' + Array.prototype.indexOf.call(d.querySelectorAll('input,select,textarea'), field) : ''); } /* a control with no name is told by its place in the sheet */
  function wasKey(f) { return /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) && f.type !== 'checkbox' ? keyOf(f) : ''; }
  function touchKey(sheet, field, trusted) { var k = trusted && keyOf(field); if (k && sheet._cbWas && k in sheet._cbWas) (sheet._cbKeys = sheet._cbKeys || {})[k] = 1; }
  function noteWas(event) { var f = event.target, d = f.closest && f.closest('dialog'), k = d && wasKey(f); if (!k) return; d._cbWas = d._cbWas || {}; if (!(k in d._cbWas)) d._cbWas[k] = f.value; }
  function choiceMoved(d) { var all = Array.prototype.slice.call(d.querySelectorAll('input,select,textarea')); return Object.keys(d._cbKeys || {}).some(function (k) { var hit = all.filter(function (f) { return keyOf(f) === k; }); return !hit.length || hit.some(function (f) { return f.value !== d._cbWas[k]; }); }); } /* a touched field the sheet replaced by its answer counts as moved */
  /** 8: Escape on a sheet - ask first when something was typed, otherwise let the page close it as before */
  function onCancel(event) {
    var dialog = event.target;
    if (confirmed || !dialog.matches || !dialog.matches(SHEET) || typeof CBConfirm !== 'function') return;
    if (dialog.id === 'cb_confirm') return void holdTyped(event, dialog);
    if (!hasMoved(dialog)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    askDiscard(dialog);
  }

  document.addEventListener('focusin', trackOpener, true);
  document.addEventListener('click', trackOpener, true);
  document.addEventListener('click', onSavePress, true);
  ['input', 'change'].forEach(function (name) { document.addEventListener(name, onType, true); }); /* capture: a sheet that repaints on the change (bank Add missing) detaches the field before a bubbling listener runs */ ['focusin', 'pointerdown', 'keydown'].forEach(function (name) { document.addEventListener(name, noteWas, true); }); document.addEventListener('click', function (event) { var b = event.target.closest && event.target.closest('button,a'), d = b && b.closest('dialog'); if (d) d._cbKeys = null; }); /* a press inside the sheet (Save, Use this) settles what was chosen: the page's handlers have run first */
  document.addEventListener('keydown', onEnter);
  document.addEventListener('cancel', onCancel, true);
  new MutationObserver(onOpenChange).observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['open'], attributeOldValue: true });
  /* ── UNSAVED-LEAVE-1 (15 Dec 2026): the other ways out of a popup ask through the same door ── */
  var POPUP = 'dialog.sheet,dialog[data-pop]'; /* the same pair as SHEET */
  var CLOSE_BUTTON = '.mx,[aria-label="Close"],[data-testid$="-close"],[data-close]';
  /** the open popup whose fields moved, or null: the one question every way out shares */
  function movedPopup() {
    var open = document.querySelectorAll('dialog[open]');
    for (var index = 0; index < open.length; index += 1) {
      if (open[index].matches(POPUP) && hasMoved(open[index])) return open[index];
    }
    return null;
  }
  /** hold the page's own close and ask, when this popup holds typed words; false when nothing was asked */
  function holdAndAsk(event, dialog) {
    if (!dialog || !dialog.matches(POPUP) || !hasMoved(dialog) || typeof CBConfirm !== 'function') return false;
    if (dialog.id === 'cb_confirm') return holdTyped(event, dialog);
    event.preventDefault();
    event.stopImmediatePropagation();
    askDiscard(dialog);
    return true;
  }
  /** the X or a Close button of a popup: ask first when it moved */
  function onClosePress(event) {
    var button = event.target && event.target.closest ? event.target.closest(CLOSE_BUTTON) : null;
    if (button) holdAndAsk(event, button.closest('dialog[open]'));
  }
  /** a click on the dimmed area: the dialog element itself, outside its box */
  function onBackdropPress(event) {
    var dialog = event.target;
    if (dialog && dialog.tagName === 'DIALOG' && dialog.open) holdAndAsk(event, dialog);
  }
  /** a refresh or a closed tab: the browser's own question, only while a popup holds typed words */
  function onLeavePage(event) {
    if (movedPopup()) { event.preventDefault(); event.returnValue = ''; }
  }
  var lastNavType = 'traverse'; /* the Navigation API says whether a popstate was a Back/Forward (traverse) or a new address; a browser without it is treated as a Back, as before */
  if (root.navigation && root.navigation.addEventListener) root.navigation.addEventListener('navigate', function (event) { lastNavType = event.navigationType; });
  /** the open popup nothing was typed in (not the question itself), or null */
  function untouchedPopup() {
    var open = document.querySelectorAll('dialog[open]');
    for (var index = 0; index < open.length; index += 1) {
      if (open[index].matches(POPUP) && open[index].id !== 'cb_confirm') return open[index];
    }
    return null;
  }
  /** 14 Dec row 25: the browser Back with a popup open and nothing typed closes the popup and keeps the page, as Esc does (it used to leave the page) */
  function closeUntouched(event) {
    var dialog = untouchedPopup();
    if (!dialog || lastNavType !== 'traverse') return; /* a link or a typed #hash (the Accounts door, #books) is a push, not a Back: it goes on to the page */
    event.stopImmediatePropagation(); routerHeldUntil = Date.now() + 400;
    root.history.pushState(root.history.state, '', dialog._cbHref || root.location.href);
    dialog.close();
  }
  /** the browser Back: put the page back where it was and ask once (a popup with nothing typed just closes) */
  function onBack(event) {
    var dialog = movedPopup(), question = !!dialog && dialog.id === 'cb_confirm';
    if (!dialog) return void closeUntouched(event);
    if (question && !holdTyped(event, dialog)) return; event.stopImmediatePropagation(); routerHeldUntil = Date.now() + 400; /* UNS-REAL-4: the page's own popstate router (CRM) must not repaint behind the question: Stay would find the popup gone */
    root.history.pushState(question ? { cbConfirm: true } : root.history.state, '', question ? root.location.href : dialog._cbHref || root.location.href);
    if (!question) askDiscard(dialog);
  }
  /** the one place a small page's modal(html, wide, {pop}) names its popup: the option when given, else the sheet's own code (kept once in data-pop-base) */
  function setPop(node, options) {
    if (!node.hasAttribute('data-pop-base')) node.setAttribute('data-pop-base', node.getAttribute('data-pop') || '');
    var code = (options && options.pop) || node.getAttribute('data-pop-base');
    if (code) node.setAttribute('data-pop', code);
  }
  document.addEventListener('close', function (event) { event.target._cbTouched = false; event.target._cbWas = event.target._cbKeys = null; if (event.target.hasAttribute && event.target.hasAttribute('data-pop-base')) setPop(event.target); }, true); /* a closed sheet is its own popup again */
  document.addEventListener('click', onClosePress, true);
  document.addEventListener('click', onBackdropPress, true);
  root.addEventListener('beforeunload', onLeavePage);
  var routerHeldUntil = 0; root.addEventListener('hashchange', function (event) { if (Date.now() < routerHeldUntil) event.stopImmediatePropagation(); }, true); root.addEventListener('popstate', onBack); /* the Back the popup answered must not reach the page's hashchange router (CRM) either */
  root.CBSheetPop = { set: setPop };
  root.CBSheetDialog = { firstTarget: firstTarget, refuse: refuse, standInFoot: standInFoot };
})(typeof window !== 'undefined' ? window : this);
