/* public/app/cap-settings-lock.js — CB Settings › Account › Lock PIN: set, change and remove the owner's screen-lock PIN, and the idle minutes (GOV flag screen_lock_idle).
 * ID        ACC002
 * OWNER     cb-security
 * RISK      security (every proof is checked by the api; this card only asks)
 * OWNS      the Lock PIN card: a first PIN typed twice, a change (current PIN or an e-mailed code), a removal, the idle choice, and the plain sentence on what a lock is
 * CALLED BY public/app/cap-settings-provider.js (CBSettingsLock.mount, in the Account section); loaded by public/app/avatar.js beside cb-lock.js
 * FLOW      mount(ctx) ──▶ GET /api/session/lock + GET /api/entities/policy ──▶ the card ──▶ POST/PUT /api/session/pin · POST /api/session/pin/remove · PATCH /api/entities/policy ──▶ CBLock.start (re-reads the facts)
 * CARD      28-platform-and-operations/settings
 * Host globals: CBLock (public/app/cb-lock.js) for the calls and the facts · tx for the string layer.
 */
'use strict';
(function (root) {
  var IDLE_CHOICES = [['off', 'Never'], ['1', '1 minute'], ['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes']];
  var STATE = { codeAsked: false };
  var CARD_ID = 'sx_lock_card';

  /** the string layer: the words through tx when the page has it */
  function words(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  /** html-safe text */
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function byId(id) {
    return root.document.getElementById(id);
  }
  function valueOf(id) {
    return (byId(id) || {}).value || '';
  }
  /** the line under the card: what happened, in words */
  function sayOut(text, isBad) {
    var out = byId('sx_lock_out');
    if (!out) return;
    out.textContent = text ? words(text) : '';
    out.style.color = isBad ? 'var(--danger,#b00020)' : '';
  }
  /** a call outside /api/session (the policy flag, the code door) with the owner's own token, the same way CBLock calls */
  function callOther(method, path, body) {
    var lockOpts = root.CBLock.state.opts;
    var init = { method: method, headers: { Authorization: 'Bearer ' + lockOpts.token(), 'Content-Type': 'application/json' } };
    if (body) init.body = JSON.stringify(body);
    return Promise.resolve(root.fetch((lockOpts.apiBase || '') + path, init)).then(
      function (reply) {
        return reply.json().then(
          function (json) {
            return { status: reply.status, body: json || {} };
          },
          function () {
            return { status: reply.status, body: {} };
          }
        );
      },
      function (failure) {
        if (root.cbQuiet) root.cbQuiet('settings-lock:call', failure);
        return { status: 0, body: {} };
      }
    );
  }
  /** one PIN box */
  function pinBox(id, label, testid, size) {
    return '<label class="sx-field" for="' + id + '"><span>' + escapeHtml(words(label)) + '</span> <input data-cbsid="ACC002-I31" id="' + id + '" data-testid="' + testid + '" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="' + size + '" autocomplete="off"></label>';
  }
  /** the idle choice: Off, 1, 5, 15 or 30 minutes (greyed while no PIN exists) */
  function idleHtml(found, idle) {
    var options = IDLE_CHOICES.map(function (pair) {
      return '<option value="' + pair[0] + '"' + (String(idle) === pair[0] ? ' selected' : '') + '>' + escapeHtml(words(pair[1])) + '</option>';
    }).join('');
    return '<div class="sx-row"><label for="sx_lock_idle"><span>' + escapeHtml(words('Lock the screen after')) + '</span> <select data-cbsid="ACC002-S05" id="sx_lock_idle" data-testid="sx-lock-idle"' + (found.has_pin ? '' : ' disabled') + '>' + options + '</select></label></div>';
  }
  /** how a person with a PIN proves it is them: the current PIN, or a code sent to their own address */
  function proofHtml(found) {
    if (!found.has_pin) return '';
    var codeBox = STATE.codeAsked ? ' <label class="sx-field" for="sx_lock_code"><span>' + escapeHtml(words('The code we sent')) + '</span> <input data-cbsid="ACC002-I33" id="sx_lock_code" data-testid="sx-lock-code" type="text" inputmode="numeric" maxlength="8" autocomplete="one-time-code"></label>' : '';
    return pinBox('sx_lock_cur', 'Current PIN', 'sx-lock-current', found.pin_length) +
      ' <button data-cbsid="ACC002-B14" type="button" class="btn quiet" id="sx_lock_ask" data-testid="sx-lock-ask">' + escapeHtml(words('Send me a code instead')) + '</button>' + codeBox;
  }
  /** the whole card */
  function cardHtml(found, idle) {
    var size = found.pin_length;
    return (
      '<p class="sx-count" data-testid="sx-lock-state">' + escapeHtml(words(found.has_pin ? 'A lock PIN is set.' : 'No lock PIN yet.')) + '</p>' +
      '<p class="sx-help">' + escapeHtml(words('The lock PIN covers this screen when you step away. It does not sign you in, and it does not protect a copied browser: only signing out does. Five wrong tries sign you out. Forgot it? Sign out and sign in again with Google or the code we e-mail you.')) + '</p>' +
      proofHtml(found) +
      pinBox('sx_lock_new', found.has_pin ? 'New PIN' : 'Choose a ' + size + '-digit PIN', 'sx-lock-new', size) +
      pinBox('sx_lock_again', 'Type it again', 'sx-lock-again', size) +
      ' <button data-cbsid="ACC002-B14" type="button" class="btn gold" id="sx_lock_save" data-testid="sx-lock-save">' + escapeHtml(words(found.has_pin ? 'Change PIN' : 'Set PIN')) + '</button>' +
      (found.has_pin ? ' <button data-cbsid="ACC002-B14" type="button" class="btn quiet" id="sx_lock_off" data-testid="sx-lock-remove">' + escapeHtml(words('Remove PIN')) + '</button>' : '') +
      idleHtml(found, idle)
    );
  }
  /** the proof the api takes: the current PIN when one was typed, else the e-mailed code */
  function proofBody() {
    var current = valueOf('sx_lock_cur');
    return current ? { current_pin: current } : { otp: valueOf('sx_lock_code') };
  }
  /** the sentence for a refused call: the api's own words when it gave them */
  function refusalWords(reply) {
    if (reply.status === 401 && reply.body.code === 'LIMIT') return 'Too many wrong PINs. You have been signed out.';
    if (reply.status === 400 || reply.status === 401) return reply.body.detail || 'That did not work. Check the PIN or code.';
    return 'Could not do that. Try again.';
  }
  /** what follows a call: done → the card is read again and the lock re-reads its facts; the limit → signed out; else the sentence */
  function afterCall(reply, doneWords) {
    if (reply.status === 200) {
      sayOut(doneWords);
      return root.CBLock.start().then(paintCard);
    }
    if (reply.status === 401 && reply.body.code === 'LIMIT') return root.CBLock.ended(words(refusalWords(reply)));
    return sayOut(refusalWords(reply), true);
  }
  /** Set PIN (a first one) or Change PIN (proved) */
  function onSave(found) {
    var fresh = valueOf('sx_lock_new'),
      again = valueOf('sx_lock_again');
    if (fresh !== again) return sayOut('The two PINs do not match.', true);
    var job = found.has_pin ? root.CBLock.call('PUT', '/pin', Object.assign({ new_pin: fresh, confirm_pin: again }, proofBody())) : root.CBLock.call('POST', '/pin', { pin: fresh, confirm_pin: again });
    return job.then(function (reply) {
      return afterCall(reply, found.has_pin ? 'PIN changed.' : 'PIN set. The screen locks after the time you choose.');
    });
  }
  /** Send me a code instead: the same blind code door the sign-in page uses, to the owner's own address */
  function onAskCode() {
    return callOther('GET', '/api/signin/provider/links').then(function (links) {
      var contact = links.body.contact || '';
      if (!contact) return sayOut('There is no e-mail on this account to send a code to.', true);
      return callOther('POST', '/api/signin/ask', { mode: 'login', id: contact }).then(function () {
        STATE.codeAsked = true;
        sayOut('If that address is on file, a code is on its way. Type it above.');
        return paintCard();
      });
    });
  }
  /** the idle choice is saved to the one policy flag, owner only */
  function onIdleChosen() {
    return callOther('PATCH', '/api/entities/policy', { screen_lock_idle: valueOf('sx_lock_idle') }).then(function (reply) {
      if (reply.status !== 200) return sayOut('Could not save that. Try again.', true);
      sayOut('Saved.');
      return root.CBLock.start();
    });
  }
  /** wire the card's buttons */
  function wire(found) {
    byId('sx_lock_save').onclick = function () {
      onSave(found);
    };
    byId('sx_lock_idle').onchange = onIdleChosen;
    if (byId('sx_lock_off')) byId('sx_lock_off').onclick = function () {
      root.CBLock.call('POST', '/pin/remove', proofBody()).then(function (reply) {
        return afterCall(reply, 'PIN removed.');
      });
    };
    if (byId('sx_lock_ask')) byId('sx_lock_ask').onclick = onAskCode;
  }
  /** read the lock facts and the shop's idle flag, then draw the card */
  function paintCard() {
    var host = byId(CARD_ID);
    if (!host || !root.CBLock || !root.CBLock.state.opts) return Promise.resolve();
    return Promise.all([root.CBLock.call('GET', '/lock'), callOther('GET', '/api/entities/policy')]).then(function (pair) {
      if (pair[0].status !== 200) {
        host.innerHTML = '';
        return;
      }
      var flags = pair[1].body.flags || pair[1].body;
      host.innerHTML = cardHtml(pair[0].body, flags.screen_lock_idle == null ? '5' : flags.screen_lock_idle);
      wire(pair[0].body);
    });
  }
  /** put the card under the Google row of the Account section (once per paint of the section), then fill it */
  function mount() {
    var anchor = byId('sx_prov_out');
    if (!anchor || byId(CARD_ID) || !root.CBLock) return Promise.resolve();
    anchor.insertAdjacentHTML(
      'afterend',
      '<h2 class="sx-h2">' + escapeHtml(words('Lock PIN')) + '</h2><div id="' + CARD_ID + '" data-testid="sx-lock-card"></div><div class="sx-out" id="sx_lock_out" role="status"></div>'
    );
    return paintCard();
  }
  root.CBSettingsLock = { mount: mount };
})(window);
