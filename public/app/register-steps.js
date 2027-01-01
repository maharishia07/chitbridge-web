/* register-steps.js — REGISTERING IN THREE STEPS: the details, then ONLY the e-mailed code, then the setup and terms (the owner 1 Jan 2027: the code is proven first, only then may anything be set up).
 * ID        SCR053
 * OWNER     cb-network
 * RISK      security
 * OWNS      the draft of this tab (regSaveDraft · regLoadDraft · regClearDraft) · step 2 (regCodeStep: code, send again, change the e-mail) · step 3 (regSetupStep: User ID, setup, country check, terms) · the three sends (regSendDetails · regSendCode · regFinish) · the faults written at their fields (regDetailFaults)
 * CALLED BY public/app/register-form.js (renderRegister paints these; doRegister hands on by step) — loaded after register-country.js by settings.html
 * FLOW      details ──▶ POST register { claim:'at_proof' } ──▶ code ──▶ POST verify ──▶ finish_registration + ticket ──▶ setup and terms ──▶ POST register/finish ──▶ signed in ──▶ register-form.js regAfterProof
 * CARD      28-platform-and-operations/register-form
 *
 * The ticket is the server's proof that the mailbox was confirmed (30 minutes). It is kept for this tab only and cleared when the shop is finished. Signing in with the same e-mail gives a new one.
 */
'use strict';
var REG_DRAFT = 'cb_reg_draft';
var REG_KEPT = ['step', 'shop', 'name', 'email', 'country', 'zone', 'constitution', 'code', 'ticket', 'sentAt'];
var REG_RESEND_MS = 30000;

/** keep what was typed for this tab: a reload, or Back to the page, shows it again */
function regSaveDraft(state) {
  if (['form', 'otp', 'setup'].indexOf(state.step) < 0) return;
  var out = {};
  REG_KEPT.forEach(function (key) { if (state[key] !== undefined && state[key] !== '') out[key] = state[key]; });
  regKeepDraft(JSON.stringify(out));
}
/** this tab's draft through the ONE storage helpers (app/device-id.js); null takes it away */
function regKeepDraft(text) {
  if (typeof cbStoreWrite === 'function') cbStoreWrite(REG_DRAFT, text, { session: true });
}
/** what this tab kept, or null */
function regLoadDraft() {
  var held = typeof cbStoreRead === 'function' ? cbStoreRead(REG_DRAFT, null, { session: true, json: true }) : null;
  return held && typeof held === 'object' ? held : null;
}
/** the shop is finished, or New shop is opened: nothing is kept */
function regClearDraft() {
  regKeepDraft(null);
}

/** every missing or wrong detail, each under the id of its own field; {} when the step can be sent */
function regDetailFaults(state) {
  var faults = {};
  var country = regCountryWhy(state);
  if (country) faults.r_country = country;
  if ((state.shop || '').length < 2) faults.r_shop = tx('Type your business name (2 letters or more).');
  var userId = String(state.name || '').trim().toLowerCase();
  if (!userId) faults.r_name = tx('Type a User ID.');
  else if (regUserIdWhy(userId)) faults.r_name = regUserIdWhy(userId);
  if (!String(state.email || '').trim()) faults.r_email = tx('Type your e-mail address.');
  else if (ui.field.emailWhy(state.email)) faults.r_email = ui.field.emailWhy(state.email);
  return faults;
}

/** an error line for a part that is not a ui.field (the country list) */
function regFaultLine(state, id) {
  var words = (state.faults || {})[id];
  return words ? '<div class="cbf-e" id="' + id + '-e" data-testid="' + id + '-error"><span aria-hidden="true">⚠ </span>' + esc(words) + '</div>' : '';
}
/** the step's refusal in words, announced */
function regErrLine(state) {
  return state.err ? '<div class="err" role="alert">' + esc(state.err) + '</div>' : '';
}
/** the one main button of a step: pressable whenever the page is not busy, so a press can say what is missing */
function regGoButton(state, words, busyWords) {
  return '<button data-cbsid="SCR053-B02" class="btn gold" id="r_go" data-testid="reg-submit" ' + (state.busy ? 'disabled' : '') + '>' +
    (state.busy ? '<span class="spin"></span> ' + esc(tx(busyWords)) : esc(tx(words))) + '</button>';
}
/** step 2's two links, written out: no handler is built from a value */
function regCodeLinks() {
  return '<div class="reg-links">' +
    '<a data-cbsid="SCR053-C06" data-testid="reg-resend" role="button" tabindex="0" class="reg-link" onclick="regSendAgain()" onkeydown="if(event.key===\'Enter\')regSendAgain()">' + esc(tx('Send the code again')) + '</a>' +
    '<a data-cbsid="SCR053-C01" data-testid="reg-back" role="button" tabindex="0" onclick="regBack()" class="reg-link" onkeydown="if(event.key===\'Enter\')regBack()">' + esc(tx('Change the e-mail')) + '</a></div>';
}

/** step 2: only the code, send it again, change the e-mail. One sentence for every address, known or not. */
function regCodeStep(state) {
  /* unsaved-exempt: only the mailed code is typed here and a new one can be sent; the step's details are kept by this tab's draft */
  var said = tx('If {e} can receive mail, a code is on its way.').replace('{e}', state.email);
  return '<p class="reg-said" role="status" data-testid="reg-code-said">' + esc(said) + '</p>' +
    ui.field({ mount: 'SCR053-U04', kind: 'text', id: 'r_otp', testid: 'reg-otp', value: state.code || '', label: '6-digit code', autocomplete: 'one-time-code', inputmode: 'text', maxlength: 320, error: (state.faults || {}).r_otp }) +
    '<p class="reg-note">' + esc(tx('The code works 10 minutes. After too many tries, wait 10 minutes.')) + '</p>' +
    regErrLine(state) + regGoButton(state, 'Verify', 'Verifying…') +
    regCodeLinks() +
    (state.resent ? '<p class="reg-note" role="status" data-testid="reg-resent">' + esc(state.resent) + '</p>' : '');
}

/** step 3: the mailbox is proven; who the shop is, what sets its tax, and the terms */
function regSetupStep(state) {
  var who = '<p class="reg-said" role="status" data-testid="reg-proven">' + esc(tx('Your e-mail is confirmed: {e}').replace('{e}', state.email)) + '<br><b>' + esc(state.shop || '') + '</b></p>';
  return who +
    ui.field({ mount: 'SCR053-U02', kind: 'text', id: 'r_name', testid: 'reg-name', label: 'User ID', autocomplete: 'username', value: state.name, hint: 'You sign in with it. It cannot be changed later.', error: (state.faults || {}).r_name, attrs: { autocapitalize: 'off', spellcheck: 'false' } }) +
    regVerticalChooser() +
    (state.country ? '' : regCountryField(state) + regFaultLine(state, 'r_country')) +
    govPanel() +
    ui.field({ mount: 'SCR053-U01', kind: 'checkbox', id: 'r_agree', testid: 'reg-agree', label: 'I accept the terms of use.', value: !!state.agreed, onChange: regAgreeChanged, error: (state.faults || {}).r_agree }) +
    regErrLine(state) + regGoButton(state, 'Finish', 'Finishing…');
}

/** step 1's send: the code is asked for; the User ID is only noted until the code is proven */
async function regAskForCode(state) {
  var response = await api('register', {
    body: { user_id: state.name, display_name: state.shop || state.name, email: state.email, country: state.country, claim: 'at_proof', context: window.CBGov ? CBGov.payload(govCtx()) : undefined }
  });
  state.email = (response && response.email) || state.email;
  state.sentAt = Date.now();
}
/** step 1's press: say every fault at its field, else ask for the code */
async function regSendDetails(state) {
  state.shop = String(state.shop || '').trim();
  state.faults = regDetailFaults(state);
  if (Object.keys(state.faults).length) return renderRegister();
  state.name = state.name.trim().toLowerCase();
  state.email = state.email.trim();
  await regBusy(state, async function () {
    await regAskForCode(state);
    state.step = 'otp';
    state.code = '';
  });
}
/** "Send the code again": after a short wait, the same send; the answer reads the same for every address */
async function regSendAgain() {
  var state = REG, wait = Math.ceil((REG_RESEND_MS - (Date.now() - (state.sentAt || 0))) / 1000);
  if (state.busy) return;
  if (wait > 0) {
    state.resent = tx('You can send it again in {n} seconds.').replace('{n}', String(wait));
    return renderRegister();
  }
  await regBusy(state, async function () {
    await regAskForCode(state);
    state.resent = tx('Sent again. Use the newest code.');
  });
}
/** step 2's send: the code alone. An address with a finished business signs in as before; a new one is answered with the ticket for step 3 */
async function regSendCode(state) {
  var code = String(val('r_otp') || '').trim();
  state.code = code;
  state.resent = '';
  state.faults = code ? {} : { r_otp: tx('Type the code we sent to your e-mail.') };
  if (!code) return renderRegister();
  await regBusy(state, async function () {
    var reply = await api('ownerVerify', { body: { email: state.email, otp: code } });
    if (!reply || reply.finish_registration !== true) return regAfterProof(state, reply);
    regTakeTicket(state, reply);
  });
}
/** the server says the mailbox is proven and the shop is not finished → step 3 */
function regTakeTicket(state, reply) {
  Object.assign(state, { step: 'setup', ticket: reply.registration_token, code: '', faults: {}, err: '', agreed: false });
  state.email = reply.email || state.email;
  state.shop = reply.business_name || state.shop;
  state.name = reply.user_id || state.name;
}
/** step 3's missing details, each under its field */
function regSetupFaults(state) {
  var faults = {};
  var userId = String(state.name || '').trim().toLowerCase();
  if (!userId) faults.r_name = tx('Type a User ID.');
  else if (regUserIdWhy(userId)) faults.r_name = regUserIdWhy(userId);
  if (!state.country) faults.r_country = tx('Pick your country first.');
  if (!state.agreed) faults.r_agree = tx('Tick this to accept the terms.');
  return faults;
}
/** step 3's send: the ticket, the User ID, the setup, the country details and the time the terms were accepted */
async function regFinish(state) {
  state.faults = regSetupFaults(state);
  if (Object.keys(state.faults).length) return renderRegister();
  state.name = state.name.trim().toLowerCase();
  await regBusy(state, async function () {
    var reply = await api('registerFinish', {
      body: { registration_token: state.ticket, user_id: state.name, constitution: state.constitution || undefined, context: regPayload(), agreed_at: new Date().toISOString() }
    });
    regClearDraft();
    return regAfterProof(state, reply);
  });
}
/** one send at a time, the button says so, and a refusal is shown in words where it belongs */
async function regBusy(state, work) {
  state.busy = true;
  state.err = '';
  renderRegister();
  try {
    await work();
    state.busy = false;
  } catch (failure) {
    state.busy = false;
    var words = failWords(failure, tx('Try again in a moment.'));
    if (/User ID/.test(words)) state.faults = { r_name: words };
    else state.err = words;
  }
  renderRegister();
}
