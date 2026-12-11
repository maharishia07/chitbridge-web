/* public/app/cb-lock.js — CBLock: the owner's SCREEN LOCK. A 6-digit PIN covers an open screen after a quiet spell or on one tap; it is a lock, never a way in.
 * ID        LCK001
 * OWNER     cb-security
 * RISK      security (the api checks the PIN against THIS token's owner; the page covers the screen and nothing more)
 * OWNS      the lock overlay (dots, keypad, tries left), the idle timer (shared across tabs), the lock flag (device-wide, like the session), and the calls to /api/session/*
 * CALLED BY public/app/avatar.js (loads it for an owner, "Lock now") · public/app/cap-settings-lock.js (CBLock.call, CBLock.start)
 * FLOW      start({ apiBase, token }) ──▶ GET /api/session/lock ──▶ has a PIN? ──▶ idle timer / lockNow ──▶ overlay ──▶ POST /api/session/unlock ──▶ uncover | tries left | session ended
 * CARD      18-identity-sign-in-and-access/sign-in
 * The lock stops a person walking past an open screen. It does not protect a copied browser profile: only signing out, expiry and revoking do (said in Settings).
 * An unlock never returns a token, so nothing here stores or replaces one. Offline or unreachable: the screen stays covered and says so.
 */
'use strict';
(function (root) {
  var FLAG_KEY = 'cb_lock'; /* device-wide, as the session is: a new tab of a locked browser opens locked */
  var ACTIVITY_KEY = 'cb_lock_act'; /* the last time anybody used any tab of this browser */
  var TICK_MS = 5000;
  var WRITE_MS = 4000;
  var lockState = { opts: null, hasPin: false, length: 6, idleMs: 0, locked: false, overlay: null, typed: '', busy: false, left: null, said: '', timer: null, wrote: 0, before: null, sealed: [] };
  var WATCHED = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
  var ENDED_WORDS = 'Too many wrong PINs, so you were signed out. Sign in again.';
  var SIGNED_OUT_WORDS = 'Signed out. Sign in again with Google or the code we e-mail you.';

  /** the string layer: the words through tx when the page has it */
  function words(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  /** a storage or browser fault is recorded for the developer; the lock simply keeps what it has */
  function quiet(where, failure) {
    if (typeof root.cbQuiet === 'function') root.cbQuiet(where, failure);
  }
  /** keep (or, with null, drop) a value in this browser's storage */
  function keep(key, value) {
    try {
      if (value === null) root.localStorage.removeItem(key);
      else root.localStorage.setItem(key, value);
    } catch (failure) {
      quiet('cb-lock:keep', failure);
    }
  }
  /** a kept value, or null */
  function kept(key) {
    try {
      return root.localStorage.getItem(key);
    } catch (failure) {
      quiet('cb-lock:read', failure);
      return null;
    }
  }
  /** the end of this session's token: the flag belongs to ONE session, so a fresh sign-in never inherits a lock */
  function tokenTail() {
    var give = lockState.opts && lockState.opts.token;
    return String((give && give()) || '').slice(-12);
  }
  /** the answer of one fetch as { status, body } (a body that is not JSON is empty) */
  /** a refused answer keeps its code, hint and request id on the page's one last-refusal slot (laneRefusalShown), then the { status, body } the caller reads */
  function answerOf(reply) {
    return reply.json().then(
      function (json) {
        var refusal = json || {};
        if (reply.status >= 400 && typeof root.refusalFacts === 'function') root.refusalFacts(new Error(String(refusal.message || refusal.error || 'refused')), refusal, refusal.request_id || '');
        return { status: reply.status, body: refusal };
      },
      function () {
        return { status: reply.status, body: {} };
      }
    );
  }
  /** one call to the api with the owner's own token: { status, body } (a network fault is status 0, so the screen stays covered) */
  function callApi(method, path, body) {
    var token = lockState.opts && lockState.opts.token ? lockState.opts.token() : '';
    var init = { method: method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } };
    if (body) init.body = JSON.stringify(body);
    return Promise.resolve(root.fetch(((lockState.opts && lockState.opts.apiBase) || '') + path, init)).then(answerOf, function (failure) {
      quiet('cb-lock:call', failure);
      return { status: 0, body: {} };
    });
  }
  /** one call to the lock routes under /api/session */
  function call(method, path, body) {
    return callApi(method, '/api/session' + path, body);
  }

  /* ── the idle clock: one shared "last used" time, so a busy second tab keeps this one uncovered ── */
  /** somebody used the page: the shared clock moves (at most every few seconds) */
  function touch() {
    var now = Date.now();
    if (lockState.locked || now - lockState.wrote < WRITE_MS) return;
    lockState.wrote = now;
    keep(ACTIVITY_KEY, String(now));
  }
  /** how long nobody has used any tab */
  function idleFor() {
    var last = Number(kept(ACTIVITY_KEY)) || lockState.wrote || Date.now();
    return Date.now() - last;
  }
  /** another tab locked or unlocked: this one follows; else the idle time decides */
  function tick() {
    if (!lockState.hasPin || !tokenTail()) return;
    var flagged = kept(FLAG_KEY) === tokenTail();
    if (flagged && !lockState.locked) return lock();
    if (!flagged && lockState.locked) return uncover();
    if (!lockState.locked && lockState.idleMs > 0 && idleFor() >= lockState.idleMs) lock();
  }
  /** begin or stop watching use of the page and the clock */
  function watch(on) {
    var method = on ? 'addEventListener' : 'removeEventListener';
    WATCHED.forEach(function (name) {
      root.document[method](name, touch, true);
    });
    root[method]('storage', tick);
    root.document[method]('visibilitychange', tick);
    if (on) lockState.timer = root.setInterval(tick, TICK_MS);
    else root.clearInterval(lockState.timer);
  }

  /* ── the overlay ── */
  /** the dots: one per digit, filled as they are typed */
  function dotsHtml() {
    var out = '';
    for (var index = 0; index < lockState.length; index++) out += '<span class="cbl-dot' + (index < lockState.typed.length ? ' on' : '') + '"></span>';
    return out;
  }
  /** the on-screen keypad: 1-9, 0 and delete */
  function keypadHtml() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
    return keys
      .map(function (key) {
        if (key === '') return '<span></span>';
        var label = key === 'del' ? words('Delete') : key;
        return '<button data-cbsid="CMP033-M01" type="button" class="cbl-key" data-testid="lock-key-' + key + '" data-k="' + key + '" aria-label="' + root.esc(label) + '"' + (lockState.busy ? ' disabled' : '') + '>' + (key === 'del' ? '⌫' : key) + '</button>';
      })
      .join('');
  }
  /** the line under the dots: what went wrong, and how many tries are left */
  function saidHtml() {
    if (!lockState.said) return '';
    var left = lockState.left === null ? '' : ' ' + words(lockState.left === 1 ? '1 try left.' : lockState.left + ' tries left.');
    return root.esc(words(lockState.said) + left);
  }
  /** the whole overlay card */
  function paint() {
    if (!lockState.overlay) return;
    lockState.overlay.innerHTML =
      '<div class="cbl-box" role="document">' +
      '<h2 id="cbl-title" data-testid="lock-title">' + root.esc(words('Screen locked')) + '</h2>' +
      '<p class="cbl-sub">' + root.esc(words('Type your ' + lockState.length + '-digit lock PIN. It only uncovers this screen. It is not how you sign in.')) + '</p>' +
      '<div class="cbl-dots" data-testid="lock-dots" aria-hidden="true">' + dotsHtml() + '</div>' +
      '<input data-cbsid="CMP033-M01" id="cbl-input" data-testid="lock-pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="' + lockState.length + '" aria-label="' + root.esc(words('Lock PIN')) + '"' + (lockState.busy ? ' disabled' : '') + '>' +
      '<div class="cbl-said" data-testid="lock-said" role="alert">' + saidHtml() + '</div>' +
      '<div class="cbl-pad">' + keypadHtml() + '</div>' +
      '<button data-cbsid="CMP033-M01" type="button" class="cbl-forgot" data-testid="lock-forgot">' + root.esc(words('Forgot your PIN? Sign out')) + '</button>' +
      '<p class="cbl-note">' + root.esc(words('Signing out costs nothing: sign in again with Google or the code we e-mail you.')) + '</p>' +
      '</div>';
    var input = root.document.getElementById('cbl-input');
    if (input && !lockState.busy) input.focus();
  }
  /** the overlay's style, from the page's own theme tokens (light, dark and the other themes), once */
  function addStyle() {
    if (root.document.getElementById('cbl-style')) return;
    var sheet = root.document.createElement('style');
    sheet.id = 'cbl-style';
    sheet.textContent =
      '#cbl{position:fixed;inset:0;z-index:2147483000;background:var(--bg,#fff);color:var(--ink-2,#111);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto}' +
      '#cbl .cbl-box{width:100%;max-width:340px;text-align:center;font-family:var(--font-ui,system-ui,sans-serif)}' +
      '#cbl h2{margin:0 0 8px;font-size:22px}#cbl .cbl-sub{margin:0 0 16px;font-size:15px;line-height:1.4}' +
      '#cbl .cbl-dots{display:flex;gap:12px;justify-content:center;margin:0 0 12px}' +
      '#cbl .cbl-dot{width:16px;height:16px;border-radius:50%;border:2px solid currentColor}#cbl .cbl-dot.on{background:currentColor}' +
      '#cbl #cbl-input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}' +
      '#cbl .cbl-said{min-height:22px;margin:0 0 8px;font-size:15px;color:var(--danger,#b00020)}' +
      '#cbl .cbl-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 16px}' +
      '#cbl .cbl-key{min-height:52px;font-size:22px;border-radius:var(--r-sm,8px);border:1px solid var(--line-soft,#bbb);background:var(--panel,#f4f4f4);color:inherit;cursor:pointer}' +
      '#cbl .cbl-key:disabled{opacity:.5}#cbl .cbl-key:focus-visible,#cbl .cbl-forgot:focus-visible{outline:3px solid var(--accent,#1a56db);outline-offset:2px}' +
      '#cbl .cbl-forgot{background:none;border:0;color:inherit;text-decoration:underline;font-size:15px;min-height:44px;cursor:pointer}' +
      '#cbl .cbl-note{margin:4px 0 0;font-size:13px;color:var(--muted,#555)}';
    root.document.head.appendChild(sheet);
  }
  /** nothing behind the overlay can be reached or read: every other child of body is inert while it covers */
  function seal(on) {
    if (!on) {
      lockState.sealed.forEach(function (pair) {
        pair[0].inert = false;
        if (pair[1] === null) pair[0].removeAttribute('aria-hidden');
        else pair[0].setAttribute('aria-hidden', pair[1]);
      });
      lockState.sealed = [];
      return;
    }
    lockState.sealed = [];
    Array.prototype.forEach.call(root.document.body.children, function (child) {
      if (child === lockState.overlay || child.tagName === 'SCRIPT' || child.tagName === 'STYLE') return;
      lockState.sealed.push([child, child.getAttribute('aria-hidden')]);
      child.setAttribute('aria-hidden', 'true');
      child.inert = true;
    });
  }
  /** cover the screen now */
  function lock() {
    if (lockState.locked || !lockState.hasPin || !tokenTail()) return;
    lockState.locked = true;
    lockState.typed = '';
    lockState.left = null;
    lockState.said = '';
    lockState.before = root.document.activeElement;
    keep(FLAG_KEY, tokenTail());
    addStyle();
    var overlay = root.document.createElement('div');
    overlay.id = 'cbl';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'cbl-title');
    overlay.setAttribute('data-testid', 'lock-overlay');
    lockState.overlay = overlay;
    root.document.body.appendChild(overlay);
    seal(true);
    paint();
  }
  /** take the overlay off and make the page live again (no reload: the same session, the same tab state) */
  function removeOverlay() {
    seal(false);
    if (lockState.overlay && lockState.overlay.parentNode) lockState.overlay.parentNode.removeChild(lockState.overlay);
    lockState.overlay = null;
    lockState.locked = false;
    lockState.typed = '';
  }
  /** the right PIN: uncover and put focus back where it was */
  function uncover() {
    removeOverlay();
    lockState.wrote = Date.now();
    keep(ACTIVITY_KEY, String(lockState.wrote));
    if (lockState.before && lockState.before.focus) lockState.before.focus();
  }
  /** the host's way out: the app's own sign-out and its sign-in page with one sentence, or the avatar's sign-out and the front page */
  function leave(sentence) {
    if (typeof root.logoutNow === 'function') {
      root.logoutNow();
      if (typeof LOGIN !== 'undefined') LOGIN.gone = sentence;
      if (typeof root.renderLogin === 'function') root.renderLogin();
      return;
    }
    var after = function () {
      root.location.href = (lockState.opts && lockState.opts.signInHref) || '/';
    };
    if (root.CBAvatar && root.CBAvatar.endSession) root.CBAvatar.endSession({ token: lockState.opts.token(), apiBase: lockState.opts.apiBase }).then(after, after);
    else after();
  }
  /** the session is over (the limit, or the person chose to sign out): the flag goes and the host shows its sign-in with one sentence */
  function end(sentence) {
    keep(FLAG_KEY, null);
    removeOverlay();
    lockState.hasPin = false;
    watch(false);
    leave(sentence);
  }
  /** what a refused try says: the wrong PIN with the tries left, no PIN any more, or the server not reached */
  function refusedWords(reply) {
    if (reply.status === 400) {
      lockState.left = typeof reply.body.left === 'number' ? reply.body.left : null;
      return 'That PIN is not right.';
    }
    if (reply.status === 409) return 'There is no lock PIN set any more. Sign out and sign in again.';
    return 'Could not reach ChitBridge. The screen stays locked. Try again.';
  }
  /** the six digits are in: ask the api to check them against this token's owner */
  function submit() {
    if (lockState.busy || lockState.typed.length !== lockState.length) return;
    lockState.busy = true;
    lockState.said = '';
    paint();
    call('POST', '/unlock', { pin: lockState.typed }).then(function (reply) {
      lockState.busy = false;
      if (reply.status === 200 && reply.body.ok === true) {
        keep(FLAG_KEY, null);
        return uncover();
      }
      lockState.typed = '';
      if (reply.status === 401) return end(words(ENDED_WORDS));
      lockState.said = refusedWords(reply);
      paint();
    });
  }
  /** one more digit; the last one sends */
  function addDigit(digit) {
    if (lockState.busy) return;
    if (lockState.typed.length < lockState.length) lockState.typed += digit;
    paint();
    if (lockState.typed.length === lockState.length) submit();
  }
  /** a tap on the keypad or on "Forgot your PIN? Sign out" */
  function onClick(event) {
    if (!event.target || !event.target.closest) return;
    if (!lockState.locked) return event.target.closest('[data-av="lock"]') ? lock() : undefined; /* the menu's Lock now: this file owns its own press */
    var key = event.target.closest('[data-k]');
    if (key && key.getAttribute('data-k') === 'del') {
      lockState.typed = lockState.typed.slice(0, -1);
      return paint();
    }
    if (key) return addDigit(key.getAttribute('data-k'));
    if (event.target.closest('[data-testid="lock-forgot"]')) end(words(SIGNED_OUT_WORDS));
  }
  /** Tab kept inside the overlay (focus is trapped) */
  function trapTab(event) {
    var items = lockState.overlay ? lockState.overlay.querySelectorAll('button:not([disabled])') : [];
    if (!items.length) return event.preventDefault();
    var first = items[0],
      last = items[items.length - 1],
      here = root.document.activeElement;
    if (event.shiftKey && here === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && here === last) {
      event.preventDefault();
      first.focus();
    }
  }
  /** the overlay's own keys: digits, Backspace, and Tab */
  function onKey(event) {
    if (!lockState.locked) return;
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      return addDigit(event.key);
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      lockState.typed = lockState.typed.slice(0, -1);
      return paint();
    }
    if (event.key === 'Escape') {
      event.preventDefault(); /* a lock is not dismissed: Escape only clears what was typed; the way out is "Forgot your PIN? Sign out" */
      lockState.typed = '';
      return paint();
    }
    if (event.key === 'Tab') trapTab(event);
  }
  /** a phone keyboard that sends input events instead of keys */
  function onInput(event) {
    if (!lockState.locked || !event.target || event.target.id !== 'cbl-input') return;
    var digits = String(event.target.value || '').replace(/[^0-9]/g, '').slice(0, lockState.length);
    if (digits.length > lockState.typed.length) addDigit(digits.charAt(lockState.typed.length));
  }

  /** the lock facts of this owner → { has_pin, pin_length, idle_minutes } or null (a non-owner, a fault: no lock is offered) */
  function facts() {
    return call('GET', '/lock').then(function (reply) {
      return reply.status === 200 ? reply.body : null;
    });
  }
  /** begin the watch and the page-wide listeners, once, when a PIN first exists */
  function begin() {
    watch(true);
    root.document.addEventListener('click', onClick);
    root.document.addEventListener('keydown', onKey, true);
    root.document.addEventListener('input', onInput);
    lockState.wrote = Date.now();
    keep(ACTIVITY_KEY, String(lockState.wrote));
  }
  /** a reload or a new tab of a locked browser stays locked; the flag of an older session never locks a fresh sign-in */
  function resumeFlag() {
    if (kept(FLAG_KEY) === tokenTail() && tokenTail()) lock();
    else if (kept(FLAG_KEY)) keep(FLAG_KEY, null);
  }
  /** the Settings card is a second script, added once, after the lock itself is running */
  function loadSettingsCard() {
    if (root.CBSettingsLock || !root.document) return;
    var tag = root.document.createElement('script');
    tag.src = '/app/cap-settings-lock.js';
    root.document.head.appendChild(tag);
  }
  /** the avatar menu's Lock now item (L4), one tap, only while a lock PIN is held; mount is the avatar's own mount attribute */
  function menuItems(mount) {
    return lockState.hasPin ? ['<button type="button" data-cbsid="CMP033-M01"' + mount + ' data-testid="nav-lock" data-av="lock">Lock now</button>'] : [];
  }
  /** start for a signed-in OWNER; a second call re-reads the facts (after the PIN or the idle time changed in Settings) */
  function start(opts) {
    if (opts) lockState.opts = opts;
    if (!lockState.opts) return Promise.resolve(false);
    loadSettingsCard();
    return facts().then(function (found) {
      if (!found) return false;
      var hadPin = lockState.hasPin;
      lockState.hasPin = !!found.has_pin;
      lockState.length = found.pin_length || 6;
      lockState.idleMs = (Number(found.idle_minutes) || 0) * 60000;
      if (lockState.hasPin && !hadPin) begin();
      if (!lockState.hasPin && hadPin) {
        watch(false);
        removeOverlay();
        keep(FLAG_KEY, null);
      }
      if (lockState.hasPin) resumeFlag();
      return lockState.hasPin;
    });
  }
  root.CBLock = {
    start: start,
    call: call,
    callApi: callApi,
    available: function () {
      return !!lockState.hasPin;
    },
    lockNow: lock,
    menuItems: menuItems,
    ended: end,
    locked: function () {
      return lockState.locked;
    },
    state: lockState
  };
})(window);
