/* app/accounts-shell-unsaved.js — the UNSAVED-CHANGES GUARD capability: a screen registers how it knows it moved and how it saves, and the page's router asks before it paints the next screen (Save · Discard · Stay); the browser's own leave while something moved. Split out of accounts-shell.js, code moved verbatim; no money, no calls to the server of its own.
 * OWNS      CBUnsaved (form · watch · settle · reset · leave · isDirty · domDirty · backWhen · askDiscard) · the browser Back inside the page while something moved (UNSAVED-LEAVE-2)
 * CALLED BY every page that loads accounts-shell.js (script tag, right before it); cap-country.js, cap-print.js, sheet-dialog.js and the Settings screens call it at run time; it asks through CBConfirm and tx / esc, which are there by then
 * FLOW      a screen: CBUnsaved.form({ dirty, save }) (or, for a plain form, CBUnsaved.watch(hostId, { save, skip }) once per mount) → the router: CBUnsaved.leave(go) → nothing moved → go() · moved → CBConfirm Save then go / Discard / Stay · beforeunload while dirty
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ID        CMP069
 * OWNER     cb-ux-locale
 * RISK      plain
 */
'use strict';
/**
 * ⭐ SET-WALK1 · W24 (2026-10-15) — NEVER LOSE IN-PROGRESS WORK: leaving a screen with unsaved edits asks "Save or discard?" — ONE helper
 * for every form of every small app (the legal-name edit vanished when the tab moved to Account; DISCIPLINES §3 "never lose in-progress work").
 *   CBUnsaved.form({ dirty: fn → bool, save: fn → Promise })   a screen registers how it knows it moved and how it saves (a screen that keeps a
 *                                                           model: its own test; a plain form: CBUnsaved.domDirty(host) — any input whose value
 *                                                           left its defaultValue). mount() of the next screen calls CBUnsaved.reset().
 *   CBUnsaved.leave(go)                                     the page's router calls it BEFORE painting the next screen: nothing moved → go();
 *                                                           moved → CBConfirm "Unsaved changes" · Save → save() then go() · Discard → go()
 *                                                           (✕ / Escape = Discard, as the standard modal's Cancel). With no save fn: Discard · Stay.
 * Also the browser's own leave (beforeunload) while something moved — the browser's sentence, since ours cannot be shown there.
 */
var CBUnsaved = (function () {
  var CONFIRM_SETTLE_MS = 150;
  var pending = { forms: [] };
  var IGNORED_TYPES = ['hidden', 'button', 'submit'];
  function reset() {
    pending.forms = [];
    touchedHosts = [];
  }
  /** registration.key (optional): a second registration with the same key replaces the first, so a screen that registers on every paint still stands once */
  function form(registration) {
    if (!registration || typeof registration.dirty !== 'function') return registration;
    if (registration.key) pending.forms = pending.forms.filter(function (item) { return item.key !== registration.key; });
    pending.forms.push(registration);
    return registration;
  }
  /** a person's own typing or choosing (a script's `.value =` fires no such event), noted per watched host: the screen is "moved" only when a field the person touched left what was painted (a field the page filled by script is never counted) */
  var touchedHosts = [];
  var hostCount = 0;
  function hostNode(item) {
    return typeof item.host === 'string' ? document.getElementById(item.host) : item.host;
  }
  function noteTouch(event) {
    if (!event.isTrusted || !event.target) return;
    touchedHosts.forEach(function (item) {
      var node = hostNode(item);
      if (node && node.contains(event.target)) item.touched.push(event.target);
    });
  }
  if (typeof document !== 'undefined' && document.addEventListener) ['input', 'change'].forEach(function (name) { document.addEventListener(name, noteTouch, true); });
  /** a Save that keeps the same fields on screen: what stands there now is the saved state (a repaint after Save does this by itself) */
  function settle(host) {
    var node = typeof host === 'string' ? document.getElementById(host) : host;
    touchedHosts.forEach(function (item) { if (item.host === host) item.touched = []; });
    if (!node) return;
    Array.prototype.forEach.call(node.querySelectorAll('input,textarea,select'), function (input) {
      if (input.tagName === 'SELECT') { Array.prototype.forEach.call(input.options, function (option) { option.defaultSelected = option.selected; }); input._cbUnsavedBase = input.selectedIndex; }
      else if (input.type === 'checkbox' || input.type === 'radio') input.defaultChecked = input.checked;
      else input.defaultValue = input.value;
    });
  }
  /**
   * watch(host, { save, skip }): the ONE registration for a plain form painted inside host (an element, or its id). Once per mount: watching the same host again replaces the earlier
   * registration (a repaint of the same screen never stacks a second question). It counts as moved when a person typed or chose in it and a field now differs from what was painted;
   * a Save that repaints leaves nothing moved (a Save that does not repaint calls settle(host)). skip(input) leaves a search or filter box out. save is optional (none: the question is Discard or Stay).
   */
  function watch(host, options) {
    var settings = options || {};
    var key = typeof host === 'string' ? host : host.id || host._cbWatchKey || (host._cbWatchKey = 'node' + ++hostCount);
    touchedHosts = touchedHosts.filter(function (item) { return item.key !== key; });
    var entry = { key: key, host: host, touched: [] };
    entry.registration = form({ key: 'watch:' + key, dirty: function () { var node = hostNode(entry); return !!node && entry.touched.some(function (input) { return node.contains(input) && !(settings.skip && settings.skip(input)) && inputMoved(input); }); }, save: settings.save });
    touchedHosts.push(entry);
    return entry.registration;
  }
  /** what a select is measured against: the choice recorded AFTER the page's own script had set it (selectRemember, on first idle or on the person's first touch), else the option the screen painted. A select set by script after paint is therefore not "unsaved". */
  function selectBase(select) {
    if (select._cbUnsavedBase != null) return select._cbUnsavedBase;
    var painted = 0; /* the option marked selected, else the first (what a browser shows for a select with none marked) */
    Array.prototype.some.call(select.options, function (option, index) { if (option.defaultSelected) { painted = index; return true; } return false; });
    return painted;
  }
  /** record a select's choice once, as it stands now */
  function selectRemember(select) {
    if (select && select.tagName === 'SELECT' && !select.multiple && select._cbUnsavedBase == null) select._cbUnsavedBase = select.selectedIndex;
  }
  /** every select under a node that has no record yet */
  function selectsRemember(node) {
    Array.prototype.forEach.call((node || document).querySelectorAll('select'), selectRemember);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    /* first idle after a paint: the page's own script has run; and the person's first touch (before any change of theirs) */
    var idle = null;
    var later = function () { if (!idle) idle = setTimeout(function () { idle = null; selectsRemember(document); }, 300); };
    ['focusin', 'pointerdown', 'keydown'].forEach(function (name) { document.addEventListener(name, function (event) { selectRemember(event.target); }, true); });
    if (typeof MutationObserver === 'function') new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
    later();
  }
  /** has this one input, select or textarea moved from what the screen painted? */
  function inputMoved(input) {
    if (input.disabled || IGNORED_TYPES.indexOf(input.type) >= 0 || input.hasAttribute('data-unsaved-ignore')) return false;
    if (input.tagName === 'SELECT') {
      if (input.multiple) return Array.prototype.some.call(input.options, function (option) { return option.selected !== option.defaultSelected; });
      return input.selectedIndex !== selectBase(input);
    }
    if (input.type === 'checkbox' || input.type === 'radio') return input.checked !== input.defaultChecked;
    return input.value !== input.defaultValue;
  }
  /** any input, select or textarea under host whose value left what the screen painted (a repaint after Save paints the saved values) */
  function domDirty(host, skip) {
    var container = typeof host === 'string' ? document.getElementById(host) : host;
    return !!container && Array.prototype.some.call(container.querySelectorAll('input,textarea,select'), function (input) {
      return !(skip && skip(input)) && inputMoved(input); /* skip: a search or filter box is not work to save */
    });
  }
  /** does this registered form say it moved? a dirty test that throws counts as "did not move" and is logged, never silent */
  function formMoved(registration) {
    try {
      return !!registration.dirty();
    } catch (err) {
      if (typeof cblog === 'function') cblog('error', 'unsaved: a dirty test threw: ' + ((err && err.message) || err));
      return false;
    }
  }
  function dirtyForms() {
    return pending.forms.filter(formMoved);
  }
  function isDirty() {
    return dirtyForms().length > 0;
  }
  /** Save or discard: Save runs every form's save() then goes on; the dialog's Cancel button is relabelled Discard */
  function askSaveOrDiscard(savers, body, goOn, stay, drop) {
    CBConfirm(
      tx('Unsaved changes'),
      body,
      tx('Save'),
      function () {
        Promise.all(
          savers.map(function (registration) {
            return Promise.resolve().then(registration.save);
          })
        ).then(
          function () {
            reset();
            goOn();
          },
          function (err) {
            if (typeof toast === 'function') toast(CBAction.words(err, tx('Could not save')));
            if (stay) stay();
          }
        );
      },
      false,
      function () {
        drop();
        reset();
        /* the question gives its history entry back on this answer (cbConfirmHoldBack): going on in the same tick would be undone by that step */
        setTimeout(goOn, CONFIRM_SETTLE_MS);
      }
    );
    var cancel = document.querySelector('#cb_confirm [data-testid="confirm-cancel"]');
    if (cancel) {
      cancel.textContent = tx('Discard');
      cancel.setAttribute('data-testid', 'confirm-discard');
    }
  }
  var DISCARD_WORDS = 'What you typed here is not saved. Discard it?';
  /** a popup that holds typed words: Discard goes on, Stay (the dialog's Cancel button) keeps it; no registered form of the screen behind it is touched */
  function askDiscard(goOn, stay) {
    CBConfirm(tx('Unsaved changes'), '<p style="margin:0">' + esc(tx(DISCARD_WORDS)) + '</p>', tx('Discard'), goOn, true, stay);
    var stayButton = document.querySelector('#cb_confirm [data-testid="confirm-cancel"]');
    if (stayButton) stayButton.textContent = tx('Stay');
  }
  /** nothing can save it: Discard or Stay (the dialog's Cancel button reads Stay) */
  function askDiscardOrStay(body, goOn, stay, drop) {
    CBConfirm(
      tx('Unsaved changes'),
      body,
      tx('Discard'),
      function () {
        drop();
        reset();
        goOn();
      },
      true,
      function () {
        if (stay) stay();
      }
    );
    var stayButton = document.querySelector('#cb_confirm [data-testid="confirm-cancel"]');
    if (stayButton) stayButton.textContent = tx('Stay');
  }
  /** ask about what is still not saved: Save or Discard when a form can save on demand; else Discard or Stay, in the form's own words when it has them (which field) */
  function askAbout(moved, goOn, stay) {
    var savers = moved.filter(function (registration) {
      return typeof registration.save === 'function' && !registration.flush; /* a form that sends by itself has already tried */
    });
    var own = moved.map(function (registration) { return registration.words ? registration.words() : ''; }).filter(Boolean)[0];
    var body = esc(own || tx(savers.length ? 'Save or discard what you typed?' : DISCARD_WORDS));
    var drop = function () { moved.forEach(function (registration) { if (registration.discard) registration.discard(); }); };
    if (savers.length) askSaveOrDiscard(savers, body, goOn, stay, drop);
    else askDiscardOrStay(body, goOn, stay, drop);
  }
  /** nothing moved → goOn(); a form that saves by itself (flush) sends what waits first and is not asked about when that worked (UX-270); else ask */
  function leave(goOn, stay) {
    var moved = dirtyForms();
    if (!moved.length) return goOn();
    var sending = moved.filter(function (registration) { return typeof registration.flush === 'function'; });
    if (!sending.length) return askAbout(moved, goOn, stay);
    var sent = function () {
      var still = dirtyForms();
      if (still.length) return askAbout(still, goOn, stay);
      reset();
      goOn();
    };
    Promise.all(sending.map(function (registration) { return Promise.resolve().then(registration.flush); })).then(sent, sent);
  }
  if (typeof window !== 'undefined')
    window.addEventListener('beforeunload', function (event) {
      if (isDirty()) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
  /**
   * UNSAVED-LEAVE-2 (17 Dec 2026): the browser BACK inside the page (the hash moves) asks too. The first popstate puts the person back where they were (history.go(1)) and keeps the
   * page's own router from painting the screen they asked for (a capturing hashchange listener, for HOLD_MS), then asks once; Discard goes back again, Stay does nothing.
   * A Back that leaves the page is the browser's own question (beforeunload above). A popup that holds typed words answers its own Back (sheet-dialog.js), so this stands aside.
   */
  var HOLD_MS = 400;
  var held = { until: 0, asking: false, returning: false };
  var backGuards = [{ moved: function () { return isDirty() && !document.querySelector('dialog[open]'); }, ask: function (goOn, stay) { leave(goOn, stay); } }];
  /** another holder of typed words (the div popups of app.html, modal-leave.js) asks for the same Back: moved() says it holds something, ask(goOn, stay) asks */
  function backWhen(moved, ask, staysOnPage) {
    backGuards.push({ moved: moved, ask: ask, staysOnPage: !!staysOnPage }); /* staysOnPage: Discard closes a popup, the page is not left */
  }
  /** the question of CBConfirm keeps one history entry while it is open (cbConfirmHoldBack) and gives it back when it is answered: that popstate is no Back of the person's */
  var lastAnswerAt = 0;
  ['click', 'cancel', 'close'].forEach(function (name) {
    if (typeof document !== 'undefined') document.addEventListener(name, function (event) { if (event.target && event.target.closest && event.target.closest('#cb_confirm')) lastAnswerAt = Date.now(); }, true);
  });
  function onBackPress(event) {
    if (held.returning) { held.returning = false; event.stopImmediatePropagation(); return; } /* the put-back popstate is no Back: a page's own popstate router (the bank pages) must not repaint the screen on it either */
    if (document.getElementById('cb_confirm') || Date.now() - lastAnswerAt < 800) return;
    var guard = held.asking ? null : backGuards.filter(function (item) { return item.moved(); })[0];
    if (!guard) return;
    held.until = Date.now() + HOLD_MS; event.stopImmediatePropagation(); /* UNS-REAL-3: this helper's listener is first on the page; the bank pages route on popstate and painted the screen behind the question, dropping the typed choice */
    held.asking = true;
    held.returning = true;
    window.history.go(1);
    setTimeout(function () {
      guard.ask(
        function () { /* Discard or a saved form: now the screen they asked for may paint (CBConfirm leaves its own history entry when the answer was Yes: one step more) */
          held.until = 0;
          setTimeout(function () {
            held.asking = false;
            if (!guard.staysOnPage) window.history.go(window.history.state && window.history.state.cbConfirm ? -2 : -1);
          }, 150);
        },
        function () { held.asking = false; }
      );
    }, HOLD_MS / 2);
  }
  /** while the Back is being answered the page's router must not paint the screen the person was sent to */
  function holdRouter(event) {
    if (Date.now() < held.until) event.stopImmediatePropagation();
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onBackPress);
    window.addEventListener('hashchange', holdRouter, true);
  }
  /** links that leave the page (a breadcrumb): a filled form asks in the page's own words before one is followed */
  function holdLinks(links) {
    Array.prototype.forEach.call(links, function (link) {
      link.onclick = function (event) {
        if (!isDirty()) return;
        event.preventDefault();
        leave(function () { window.location.assign(link.getAttribute('href')); });
      };
    });
  }
  return { form: form, watch: watch, settle: settle, reset: reset, leave: leave, holdLinks: holdLinks, isDirty: isDirty, domDirty: domDirty, backWhen: backWhen, askDiscard: askDiscard };
})();
